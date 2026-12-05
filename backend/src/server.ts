import { createApp } from "./app";
import { assertProductionConfig, env } from "./config/env";

assertProductionConfig();

const app = createApp();

app.listen(env.port, () => {
  console.log(`BootcampOS backend listening on http://localhost:${env.port}`);
});
