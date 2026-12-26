import { describe, expect, it } from "vitest";
import { parsePublicEnv } from "./public";
import { parseServerEnv } from "./server";

const validServerInput = {
  NODE_ENV: "test",
  DATABASE_URL: "postgresql://iudex:secret@localhost:5432/iudex_test",
  AUTH_SECRET: "a".repeat(32),
  SECURITY_HASH_SALT: "b".repeat(32),
  GOOGLE_CLIENT_ID: "google-client-id",
  GOOGLE_CLIENT_SECRET: "google-client-secret",
  MEDIA_ROOT_PATH: "/data/media",
  PDF_TMP_PATH: "/data/tmp-pdf",
  CRON_SECRET: "c".repeat(32),
  TELEGRAM_BOT_TOKEN: "",
  TELEGRAM_STUDENTS_CHAT_ID: "",
  TELEGRAM_TEACHER_CHAT_ID: "",
};

describe("parseServerEnv", () => {
  it("accepts a complete valid server configuration and normalizes empty optional values", () => {
    const parsed = parseServerEnv(validServerInput);

    expect(parsed.DATABASE_URL).toBe(validServerInput.DATABASE_URL);
    expect(parsed.MEDIA_ROOT_PATH).toBe("/data/media");
    expect(parsed.TELEGRAM_BOT_TOKEN).toBeUndefined();
  });

  it("fails fast when DATABASE_URL does not use a PostgreSQL scheme", () => {
    expect(() =>
      parseServerEnv({
        ...validServerInput,
        DATABASE_URL: "mysql://user:pass@localhost:3306/db",
      }),
    ).toThrow(/postgresql/i);
  });

  it("fails fast when secrets are shorter than 32 characters", () => {
    expect(() =>
      parseServerEnv({
        ...validServerInput,
        AUTH_SECRET: "too-short",
      }),
    ).toThrow(/32/);
  });

  it("fails fast when required OAuth credentials are missing", () => {
    expect(() =>
      parseServerEnv({
        ...validServerInput,
        GOOGLE_CLIENT_ID: "",
      }),
    ).toThrow(/GOOGLE_CLIENT_ID/);
  });
});

describe("parsePublicEnv", () => {
  it("applies safe defaults and never leaks server secrets", () => {
    const parsed = parsePublicEnv({
      ...validServerInput,
      NEXT_PUBLIC_APP_URL: "https://aula.iudex.es",
    });

    expect(parsed).toEqual({
      NEXT_PUBLIC_APP_URL: "https://aula.iudex.es",
      NEXT_PUBLIC_ACADEMY_EMAIL: "iudexacademia@gmail.com",
      NEXT_PUBLIC_TELEGRAM_CONTACT: "https://t.me/iudexacademia",
    });
    expect("DATABASE_URL" in parsed).toBe(false);
    expect("AUTH_SECRET" in parsed).toBe(false);
  });

  it("rejects malformed public URLs", () => {
    expect(() =>
      parsePublicEnv({
        NEXT_PUBLIC_APP_URL: "not-a-valid-url",
      }),
    ).toThrow();
  });
});
