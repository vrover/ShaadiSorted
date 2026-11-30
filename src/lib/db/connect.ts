import "server-only";

import mongoose from "mongoose";

import { ConfigurationError, getServerConfig } from "../config/server.ts";

type ConnectionCache = {
  connection: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
};

const processGlobal = globalThis as typeof globalThis & {
  shaadiSortedMongo?: ConnectionCache;
};

const cache = (processGlobal.shaadiSortedMongo ??= {
  connection: null,
  promise: null,
});

export async function connectDatabase(): Promise<typeof mongoose> {
  const config = getServerConfig();
  if (!config.MONGODB_URI || !config.MONGODB_DB) {
    throw new ConfigurationError(["MONGODB_URI", "MONGODB_DB"]);
  }

  if (cache.connection?.connection.readyState === 1) {
    return cache.connection;
  }

  const startedAt = performance.now();
  const pending = (cache.promise ??= mongoose.connect(config.MONGODB_URI, {
    dbName: config.MONGODB_DB,
    autoIndex: false,
    autoCreate: false,
    bufferCommands: false,
    maxPoolSize: 5,
    minPoolSize: 0,
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 5000,
    socketTimeoutMS: 10000,
  }).then((connection) => {
    // One event per newly opened Vercel connection; never log URI, hosts or credentials.
    if (process.env.VERCEL === "1") console.info("shaadisorted.database.ready", {
      database: connection.connection.name,
      region: process.env.VERCEL_REGION ?? "unknown",
      connectionMs: Math.round(performance.now() - startedAt),
    });
    return connection;
  }));

  try {
    cache.connection = await pending;
    return cache.connection;
  } finally {
    // Failed initial connections can retry; connected instances reuse the cache.
    if (cache.promise === pending) cache.promise = null;
  }
}
