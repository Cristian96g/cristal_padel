import { environment } from "./env.js";
import { createRuntime } from "./runtime.js";
const config = environment();
const { client, app } = await createRuntime(config);
const server = app.listen(config.port, "0.0.0.0", () =>
  console.log(`Cristal Pádel API: http://localhost:${config.port}`),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () =>
    server.close(async () => {
      await client.close();
      process.exit(0);
    }),
  );
