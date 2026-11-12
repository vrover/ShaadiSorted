import { ConfigurationError } from "../src/lib/config/server.ts";
import { connectDatabase } from "../src/lib/db/connect.ts";

async function main() {
  let database: Awaited<ReturnType<typeof connectDatabase>> | undefined;

  try {
    database = await connectDatabase();
    if (!database.connection.db) throw new Error("Database unavailable");
    await database.connection.db.command({ ping: 1 });
    console.info("MongoDB connectivity check passed. No collections, indexes, or records were changed.");
  } catch (error) {
    console.error(
      error instanceof ConfigurationError
        ? error.message
        : "MongoDB connectivity check failed. Check credentials, network access, and Atlas availability. Connection details were not logged.",
    );
    process.exitCode = 1;
  } finally {
    // A one-off CLI owns its connection; web requests must never disconnect it.
    if (database) {
      try {
        await database.disconnect();
      } catch {
        console.error("MongoDB connectivity check could not close its connection cleanly.");
        process.exitCode = 1;
      }
    }
  }
}

void main();
