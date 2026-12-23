import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(5000),
  CLIENT_URL: z.string().default("http://localhost:3000"),
  MONGODB_URI: z.string().optional(),
  REDIS_URL: z.string().optional(),
});

export const env = schema.parse(process.env);