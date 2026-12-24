import "dotenv/config";
import { z } from "zod";

const optionalNonEmpty = z
  .string()
  .optional()
  .transform((val) => {
    const trimmed = val?.trim();
    return trimmed ? trimmed : undefined;
  });

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_URL: z.string().default("http://localhost:3000"),
  MONGODB_URI: optionalNonEmpty,
  REDIS_URL: optionalNonEmpty,
  // Email (SMTP) configuration — optional; when unset, enquiries are still saved and email status is recorded as "skipped".
  SMTP_HOST: optionalNonEmpty,
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === "true")),
  SMTP_USER: optionalNonEmpty,
  SMTP_PASS: optionalNonEmpty,
  EMAIL_FROM: optionalNonEmpty,
  FIRM_NOTIFICATION_EMAIL: optionalNonEmpty,
});

export const env = schema.parse(process.env);

export const allowedOrigins = env.CLIENT_URL.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
