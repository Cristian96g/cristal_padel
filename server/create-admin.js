import { environment } from "./env.js";
import { connectDatabase } from "./database.js";
import { createAdmin } from "./auth.js";
const config = environment();
if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD)
  throw Error(
    "Definí ADMIN_EMAIL y ADMIN_PASSWORD sólo para este comando. No hay credenciales predeterminadas.",
  );
const { client, db } = await connectDatabase(config.uri, config.database);
try {
  await createAdmin(db, process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
  console.log("Administrador creado. Eliminá ADMIN_PASSWORD del entorno.");
} finally {
  await client.close();
}
