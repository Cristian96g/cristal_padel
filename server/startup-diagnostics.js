const STARTUP_STAGES = new Set([
  "environment",
  "mongo_client",
  "mongo_connect",
  "mongo_initialize",
  "express_create",
]);

export class StartupStageError extends Error {
  constructor(stage, cause) {
    super("API startup failed", { cause });
    this.name = "StartupStageError";
    this.stage = STARTUP_STAGES.has(stage) ? stage : "unknown";
  }
}

export function withStartupStage(stage, error) {
  return error instanceof StartupStageError
    ? error
    : new StartupStageError(stage, error);
}

function read(object, property) {
  try {
    return object?.[property];
  } catch {
    return undefined;
  }
}

function diagnosticNodes(error) {
  const nodes = [];
  const pending = [error];
  const visited = new Set();
  while (pending.length && nodes.length < 24) {
    const node = pending.shift();
    if ((!node || typeof node !== "object") && typeof node !== "function")
      continue;
    if (visited.has(node)) continue;
    visited.add(node);
    nodes.push(node);

    for (const related of [
      read(node, "cause"),
      read(node, "originalError"),
      read(node, "errorResponse"),
      read(read(node, "reason"), "error"),
    ])
      if (related) pending.push(related);

    const aggregateErrors = read(node, "errors");
    if (Array.isArray(aggregateErrors)) pending.push(...aggregateErrors);

    const servers = read(read(node, "reason"), "servers");
    if (servers instanceof Map)
      for (const server of servers.values()) {
        const serverError = read(server, "error");
        if (serverError) pending.push(serverError);
      }
  }
  return nodes;
}

function safeCode(value) {
  if (typeof value === "number" && Number.isSafeInteger(value))
    return String(value);
  if (typeof value !== "string") return null;
  const code = value.trim();
  return /^[A-Za-z0-9_.-]{1,64}$/.test(code) ? code : null;
}

function categoryFor(nodes) {
  const values = nodes.map((node) => ({
    code: String(read(node, "code") ?? "").toUpperCase(),
    codeName: String(read(node, "codeName") ?? "").toUpperCase(),
    name: String(read(node, "name") ?? "").toUpperCase(),
    syscall: String(read(node, "syscall") ?? "").toUpperCase(),
    // Messages are inspected only for classification and are never returned or logged.
    message: String(read(node, "message") ?? "").toUpperCase(),
  }));
  const contains = (property, expression) =>
    values.some((value) => expression.test(value[property]));

  if (
    contains("code", /^(13)$/) ||
    contains("codeName", /^(UNAUTHORIZED|FORBIDDEN)$/) ||
    contains("message", /NOT AUTHORIZED|INSUFFICIENT PERMISSION|FORBIDDEN/)
  )
    return "permissions";
  if (
    contains("code", /^(18)$/) ||
    contains("codeName", /^AUTHENTICATIONFAILED$/) ||
    contains("message", /AUTHENTICATION FAILED|BAD AUTH/)
  )
    return "authentication";
  if (
    contains(
      "code",
      /^(ERR_SSL_|ERR_TLS_|CERT_|UNABLE_TO_|DEPTH_ZERO_|SELF_SIGNED_)/,
    ) ||
    contains("name", /TLS|SSL/) ||
    contains("message", /TLS|SSL|CERTIFICATE/)
  )
    return "tls";
  if (
    contains("syscall", /^(QUERYSRV|QUERYTXT|GETADDRINFO)$/) ||
    contains("code", /^(ENOTFOUND|EAI_AGAIN|ENODATA|ENONAME)$/) ||
    contains("name", /DNS/)
  )
    return "dns";
  if (
    contains(
      "code",
      /^(ECONNREFUSED|ECONNRESET|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|EPIPE)$/,
    ) ||
    contains("name", /MONGOSERVERSELECTION|MONGONETWORK|MONGOTIMEOUT/)
  )
    return "connection";
  return "unknown";
}

export function createStartupDiagnostic(error) {
  const nodes = diagnosticNodes(error);
  const causeCodes = [];
  for (const node of nodes)
    for (const value of [read(node, "code"), read(node, "codeName")]) {
      const code = safeCode(value);
      if (code && !causeCodes.includes(code)) causeCodes.push(code);
    }
  return {
    event: "api_startup_failure",
    stage:
      error instanceof StartupStageError && STARTUP_STAGES.has(error.stage)
        ? error.stage
        : "unknown",
    category: categoryFor(nodes),
    causeCodes: causeCodes.slice(0, 12),
    retryable: true,
  };
}
