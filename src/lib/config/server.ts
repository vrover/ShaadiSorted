import "server-only";

import { z } from "zod";

const optionalText = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().min(1).optional(),
);

const optionalValue = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema.optional());

const positiveInteger = (fallback: number) =>
  z.preprocess(
    (value) => (value === undefined || value === "" ? fallback : value),
    z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  );

const serverConfigSchema = z.object({
  APP_ORIGIN: optionalValue(
    z.url().refine((value) => {
      const url = new URL(value);
      const validProtocol =
        url.protocol === "https:" ||
        (process.env.VERCEL !== "1" &&
          url.protocol === "http:" &&
          ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname));

      return (
        validProtocol &&
        url.pathname === "/" &&
        !url.search &&
        !url.hash &&
        !url.username &&
        !url.password
      );
    }),
  ),
  MONGODB_URI: optionalValue(z.string().regex(/^mongodb(?:\+srv)?:\/\/\S+$/)),
  MONGODB_DB: optionalValue(z.string().min(1).max(63).regex(/^[^/\\."$*<>:|?\s]+$/)),
  TOKEN_ENCRYPTION_KEY: optionalValue(z.string().regex(/^[a-fA-F0-9]{64}$/)),
  TOKEN_ENCRYPTION_KEY_VERSION: positiveInteger(1),
  RATE_LIMIT_IP_SECRET: optionalValue(z.string().min(32)),
  RATE_LIMIT_MAX: positiveInteger(300),
  RATE_LIMIT_WINDOW_SECONDS: positiveInteger(60).pipe(z.number().max(86400)),
  SESSION_TTL_SECONDS: positiveInteger(604800).pipe(z.number().max(31536000)),
  WEDDING_MEDIA_LIMIT_BYTES: positiveInteger(1073741824),
  R2_TOTAL_MEDIA_LIMIT_BYTES: positiveInteger(2147483648),
  EMAIL_ENABLED: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  RESEND_API_KEY: optionalText,
  EMAIL_FROM: optionalText,
  EMAIL_TEST_RECIPIENT: optionalValue(z.email()),
  EMAIL_DAILY_LIMIT: positiveInteger(100),
  EMAIL_MONTHLY_LIMIT: positiveInteger(3000),
  R2_ACCOUNT_ID: optionalValue(z.string().regex(/^[a-f0-9]{32}$/i)),
  R2_BUCKET: optionalValue(z.string().min(3).max(63).regex(/^[a-z0-9][a-z0-9-]+[a-z0-9]$/)),
  R2_ACCESS_KEY_ID: optionalText,
  R2_SECRET_ACCESS_KEY: optionalText,
  VENDOR_DISCOVERY_ENABLED: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  GOOGLE_PLACES_API_KEY: optionalText,
});

export type ServerConfig = z.infer<typeof serverConfigSchema>;

export class ConfigurationError extends Error {
  public readonly fields: readonly string[];

  constructor(fields: readonly string[]) {
    // Report field names only: Zod input/errors may contain credential values.
    super(`Missing or invalid server configuration: ${fields.join(", ")}.`);
    this.name = "ConfigurationError";
    this.fields = fields;
  }
}

export function getServerConfig(): ServerConfig {
  const result = serverConfigSchema.safeParse({
    APP_ORIGIN: process.env.APP_ORIGIN,
    MONGODB_URI: process.env.MONGODB_URI,
    MONGODB_DB: process.env.MONGODB_DB,
    TOKEN_ENCRYPTION_KEY: process.env.TOKEN_ENCRYPTION_KEY,
    TOKEN_ENCRYPTION_KEY_VERSION: process.env.TOKEN_ENCRYPTION_KEY_VERSION,
    RATE_LIMIT_IP_SECRET: process.env.RATE_LIMIT_IP_SECRET,
    RATE_LIMIT_MAX: process.env.RATE_LIMIT_MAX,
    RATE_LIMIT_WINDOW_SECONDS: process.env.RATE_LIMIT_WINDOW_SECONDS,
    SESSION_TTL_SECONDS: process.env.SESSION_TTL_SECONDS,
    WEDDING_MEDIA_LIMIT_BYTES: process.env.WEDDING_MEDIA_LIMIT_BYTES,
    R2_TOTAL_MEDIA_LIMIT_BYTES: process.env.R2_TOTAL_MEDIA_LIMIT_BYTES,
    EMAIL_ENABLED: process.env.EMAIL_ENABLED,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    EMAIL_TEST_RECIPIENT: process.env.EMAIL_TEST_RECIPIENT,
    EMAIL_DAILY_LIMIT: process.env.EMAIL_DAILY_LIMIT,
    EMAIL_MONTHLY_LIMIT: process.env.EMAIL_MONTHLY_LIMIT,
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_BUCKET: process.env.R2_BUCKET,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    VENDOR_DISCOVERY_ENABLED: process.env.VENDOR_DISCOVERY_ENABLED,
    GOOGLE_PLACES_API_KEY: process.env.GOOGLE_PLACES_API_KEY,
  });

  if (!result.success) {
    throw new ConfigurationError([
      ...new Set(result.error.issues.map((issue) => String(issue.path[0]))),
    ]);
  }

  return result.data;
}
