import { z } from "zod";

const optionalNonEmpty = z
  .string()
  .trim()
  .transform((value) => (value.length === 0 ? undefined : value))
  .optional();

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z
    .string()
    .min(1, "DATABASE_URL is required")
    .refine(
      (value) => value.startsWith("postgresql://") || value.startsWith("postgres://"),
      "DATABASE_URL must use a postgresql:// or postgres:// scheme",
    ),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
  SECURITY_HASH_SALT: z
    .string()
    .min(32, "SECURITY_HASH_SALT must be at least 32 characters"),
  GOOGLE_CLIENT_ID: z.string().min(1, "GOOGLE_CLIENT_ID is required"),
  GOOGLE_CLIENT_SECRET: z.string().min(1, "GOOGLE_CLIENT_SECRET is required"),
  MEDIA_ROOT_PATH: z.string().min(1).default("/data/media"),
  PDF_TMP_PATH: z.string().min(1).default("/data/tmp-pdf"),
  CRON_SECRET: z.string().min(32, "CRON_SECRET must be at least 32 characters"),
  TELEGRAM_BOT_TOKEN: optionalNonEmpty,
  TELEGRAM_STUDENTS_CHAT_ID: optionalNonEmpty,
  TELEGRAM_TEACHER_CHAT_ID: optionalNonEmpty,
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

/**
 * Fails fast if any required server-only environment variable is missing or malformed.
 */
export function parseServerEnv(raw: Record<string, string | undefined>): ServerEnv {
  return serverEnvSchema.parse(raw);
}

let cachedServerEnv: ServerEnv | null = null;

/**
 * Returns memoized server-only environment variables. Must never be imported in client components.
 */
export function getServerEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error("getServerEnv() cannot be called in a browser environment");
  }
  if (!cachedServerEnv) {
    cachedServerEnv = parseServerEnv(process.env);
  }
  return cachedServerEnv;
}
