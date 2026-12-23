import { app } from "./app";
import { env } from "./config/env";
import { connectDB } from "./config/db";
import { logger } from "./utils/logger";

async function start() {
  await connectDB();
  app.listen(env.PORT, () => logger.info(`Server running on port ${env.PORT}`));
}

start().catch((err) => {
  logger.error(err);
  process.exit(1);
});