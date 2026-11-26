import { environment } from "./env.js";
import { createDatabaseClient } from "./database.js";

let client;
try {
  const config = environment();
  client = createDatabaseClient(config.uri);
  await client.connect();
  await client.db(config.database).command({ ping: 1 });
  console.log("Conexión a MongoDB y ping: OK. No se modificaron datos.");
} catch (error) {
  // Do not print the URI, credentials or driver error messages/topology details.
  const code = /^[A-Z0-9_]+$/.test(String(error.code))
    ? ` (${error.code})`
    : "";
  console.error(`No se pudo verificar MongoDB: ${error.name}${code}.`);
  if (
    /bad auth|authentication failed|auth failed|AuthenticationFailed/i.test(
      error.message || "",
    )
  ) {
    console.error(
      "Atlas respondió, pero rechazó la autenticación. Revisá las credenciales del usuario de base de datos y su codificación en MONGODB_URI.",
    );
  }
  process.exitCode = 1;
} finally {
  await client?.close();
}
