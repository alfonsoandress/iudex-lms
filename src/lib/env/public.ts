import { z } from "zod";

const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),
  NEXT_PUBLIC_ACADEMY_EMAIL: z.email().default("iudexacademia@gmail.com"),
  NEXT_PUBLIC_TELEGRAM_CONTACT: z.url().default("https://t.me/iudexacademia"),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

/**
 * Validates and returns public environment variables safe for client bundles.
 */
export function parsePublicEnv(raw: Record<string, string | undefined>): PublicEnv {
  return publicEnvSchema.parse({
    NEXT_PUBLIC_APP_URL: raw.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_ACADEMY_EMAIL: raw.NEXT_PUBLIC_ACADEMY_EMAIL,
    NEXT_PUBLIC_TELEGRAM_CONTACT: raw.NEXT_PUBLIC_TELEGRAM_CONTACT,
  });
}

let cachedPublicEnv: PublicEnv | null = null;

/**
 * Returns memoized public environment variables from process.env.
 */
export function getPublicEnv(): PublicEnv {
  if (!cachedPublicEnv) {
    cachedPublicEnv = parsePublicEnv({
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
      NEXT_PUBLIC_ACADEMY_EMAIL: process.env.NEXT_PUBLIC_ACADEMY_EMAIL,
      NEXT_PUBLIC_TELEGRAM_CONTACT: process.env.NEXT_PUBLIC_TELEGRAM_CONTACT,
    });
  }
  return cachedPublicEnv;
}
