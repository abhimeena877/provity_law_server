import mongoose from "mongoose";
import { env } from "./env";
import { logger } from "../utils/logger";

export async function connectDB() {
  if (!env.MONGODB_URI) {
    logger.warn("MONGODB_URI not set, skipping DB connection");
    return;
  }
  await mongoose.connect(env.MONGODB_URI);
  logger.info("MongoDB connected");
}