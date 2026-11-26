import dns from "node:dns";
import dnsPromises from "node:dns/promises";

let configuredServers;

// Configure once, before opening clients: changing resolvers while queries are
// running can interrupt them. An empty setting leaves Node's defaults alone.
export function configureMongoDns(value = process.env.MONGODB_DNS_SERVERS) {
  const servers = (value || "")
    .split(",")
    .map((server) => server.trim())
    .filter(Boolean);
  if (!servers.length) return;
  const signature = JSON.stringify(servers);
  if (signature === configuredServers) return;

  // Validate on an isolated resolver before changing either global API.
  try {
    new dns.Resolver().setServers(servers);
  } catch {
    throw new Error(
      "MONGODB_DNS_SERVERS debe contener direcciones IP DNS válidas separadas por comas.",
    );
  }
  dns.setServers(servers);
  dnsPromises.setServers(servers);
  configuredServers = signature;
}
