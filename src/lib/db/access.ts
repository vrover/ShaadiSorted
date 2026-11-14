import "server-only";

import { ApiError } from "../http/errors.ts";
import { connectDatabase } from "./connect.ts";
import { requireAccessIndexes } from "./access-indexes.ts";

export function unavailable() {
  return new ApiError(503, "SERVICE_UNAVAILABLE", "Account access is temporarily unavailable. Please try again later.", true);
}

export async function accessDatabase() {
  try {
    const connection = await connectDatabase();
    const db = connection.connection.db;
    if (!db) throw new Error("Database unavailable");
    await requireAccessIndexes(db);
    return db;
  } catch { throw unavailable(); }
}

export async function databaseOperation<T>(operation: () => Promise<T>): Promise<T> {
  try { return await operation(); } catch (error) {
    if (error instanceof ApiError) throw error;
    throw unavailable();
  }
}
