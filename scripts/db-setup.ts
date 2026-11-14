import { connectDatabase } from "../src/lib/db/connect.ts";
import { accessIndexPlan } from "../src/lib/db/access-indexes.ts";
import { getServerConfig } from "../src/lib/config/server.ts";

async function main() {
  const apply = process.argv.slice(2).includes("--apply");
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--apply")) throw new Error("Use no arguments for a plan, or --apply to create the reviewed access indexes.");
  if (!apply) {
    console.info(JSON.stringify({ mode: "plan", collections: accessIndexPlan }, null, 2));
    return;
  }
  // The configured database must be an isolated development resource for local work.
  const config = getServerConfig();
  if (!config.MONGODB_DB || !config.MONGODB_URI) throw new Error("Configure a dedicated database before applying setup.");
  let connection: Awaited<ReturnType<typeof connectDatabase>> | undefined;
  try {
    connection = await connectDatabase();
    const db = connection.connection.db;
    if (!db) throw new Error("Database unavailable");
    for (const plan of accessIndexPlan) {
      if (!(await db.listCollections({ name: plan.collection }, { nameOnly: true }).hasNext())) await db.createCollection(plan.collection);
      for (const { key, ...options } of plan.indexes) await db.collection(plan.collection).createIndex(key, options);
    }
    console.info("Access collections and indexes created or verified. Existing indexes were not dropped.");
  } finally { if (connection) await connection.disconnect(); }
}

main().catch(() => {
  console.error("Access database setup failed. Review configuration, connectivity, existing duplicates, and index permissions. Credentials and driver details were not logged.");
  process.exitCode = 1;
});
