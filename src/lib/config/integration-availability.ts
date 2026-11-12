import "server-only";

import { getServerConfig, type ServerConfig } from "./server.ts";

export type IntegrationConfiguration = "NOT_CONFIGURED" | "DISABLED" | "CONFIGURED";

export function getIntegrationAvailability(config: ServerConfig = getServerConfig()) {
  const emailConfigured = Boolean(config.RESEND_API_KEY && config.EMAIL_FROM);
  const storageConfigured = Boolean(
    config.R2_ACCOUNT_ID &&
      config.R2_BUCKET &&
      config.R2_ACCESS_KEY_ID &&
      config.R2_SECRET_ACCESS_KEY,
  );

  const configuration = (configured: boolean, enabled = true): IntegrationConfiguration =>
    !configured ? "NOT_CONFIGURED" : enabled ? "CONFIGURED" : "DISABLED";

  // CONFIGURED is a configuration fact, never a health check or success claim.
  return {
    email: {
      configuration: configuration(emailConfigured, config.EMAIL_ENABLED),
      implementation: "NOT_IMPLEMENTED" as const,
    },
    storage: {
      configuration: configuration(storageConfigured),
      implementation: "NOT_IMPLEMENTED" as const,
    },
    vendorDiscovery: {
      configuration: configuration(Boolean(config.GOOGLE_PLACES_API_KEY), config.VENDOR_DISCOVERY_ENABLED),
      implementation: "NOT_IMPLEMENTED" as const,
    },
  };
}
