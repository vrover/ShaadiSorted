/** Isolated manual browser QA only; never imported by application code. */
import http from "node:http";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { accessIndexPlan } from "../../src/lib/db/access-indexes.ts";
import { connectDatabase } from "../../src/lib/db/connect.ts";

const database = process.env.TEST_MONGODB_DB || "shaadisorted_test";
if (!/^shaadisorted_test(?:_[a-z0-9]+)?$/i.test(database) || database === process.env.MONGODB_DB || !process.env.TEST_MONGODB_URI || process.env.NODE_ENV === "production") {
  throw new Error("Dedicated test database settings are required for browser QA.");
}
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI;
process.env.MONGODB_DB = database;
process.env.APP_ORIGIN = "http://127.0.0.1:3002";
process.env.EMAIL_ENABLED = "false";
delete process.env.VERCEL; delete process.env.VERCEL_ENV;

async function cleanup(email: string) {
  if (!/^onboarding-browser-[a-f0-9-]{36}@example\.test$/.test(email)) throw new Error("Expected a uniquely identified browser test account.");
  const connection = await connectDatabase();
  const db = connection.connection.db!;
  const user = await db.collection("users").findOne({ emailNormalized: email, displayName: "Onboarding Test" });
  if (!user) { console.info("No matching browser fixture remains."); return; }
  const receipts = await db.collection("weddingCreations").find({ createdBy: user._id }, { projection: { weddingId: 1 } }).toArray();
  const ids = receipts.map((receipt) => receipt.weddingId);
  // Delete only this synthetic account's fixtures in the guarded test DB.
  // Real application deletion must preserve creation receipts indefinitely.
  await db.collection("guestLinks").deleteMany({ weddingId: { $in: ids } });
  await db.collection("albums").deleteMany({ weddingId: { $in: ids } });
  await db.collection("memberships").deleteMany({ userId: user._id });
  await db.collection("weddings").deleteMany({ createdBy: user._id });
  await db.collection("weddingCreations").deleteMany({ createdBy: user._id });
  await db.collection("sessions").deleteMany({ userId: user._id });
  await db.collection("users").deleteOne({ _id: user._id, emailNormalized: email });
  console.info(JSON.stringify({ isolatedBrowserFixtureRemoved: true, weddingsRemoved: ids.length }));
}

async function preview() {
  process.env.RATE_LIMIT_IP_SECRET = randomBytes(32).toString("hex");
  process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("hex");
  const email = `onboarding-browser-${randomUUID()}@example.test`;
  const connection = await connectDatabase();
  const db = connection.connection.db!;
  for (const plan of accessIndexPlan) {
    if (!(await db.listCollections({ name: plan.collection }, { nameOnly: true }).hasNext())) await db.createCollection(plan.collection);
    for (const { key, ...options } of plan.indexes) await db.collection(plan.collection).createIndex(key, options);
  }
  let dropped = false, stopping = false;
  const proxy = http.createServer((request, response) => {
    const upstream = http.request({ hostname: "127.0.0.1", port: 3001, path: request.url, method: request.method, headers: { ...request.headers, host: "127.0.0.1:3001" } }, (result) => {
      if (request.method === "POST" && request.url === "/api/weddings" && result.statusCode === 201 && !dropped) {
        dropped = true;
        result.resume();
        result.on("end", () => { console.info("Simulated lost creation response after successful commit."); response.destroy(); });
        return;
      }
      response.writeHead(result.statusCode || 502, result.headers);
      result.pipe(response);
    });
    upstream.on("error", () => { if (!response.headersSent) response.writeHead(502); response.end(); });
    request.pipe(upstream);
  });
  async function stop() {
    if (stopping) return;
    stopping = true;
    proxy.close(); child.kill();
    try { await cleanup(email); } catch { console.error("Scoped QA cleanup failed; run explicit cleanup for the synthetic email."); }
    await mongoose.disconnect(); process.exit();
  }
  process.on("SIGINT", () => { void stop(); });
  process.on("SIGTERM", () => { void stop(); });
  proxy.on("error", () => { console.error("Isolated preview port unavailable."); void stop(); });
  proxy.listen(3002, "127.0.0.1");
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3001"], { env: { ...process.env }, stdio: "inherit", windowsHide: true });
  child.on("error", () => { console.error("Isolated preview failed to start."); void stop(); });
  console.info(JSON.stringify({ isolatedTestPreview: process.env.APP_ORIGIN, syntheticEmail: email }));
}

try {
  if (process.argv[2] === "--cleanup") { await cleanup(process.argv[3] || ""); await mongoose.disconnect(); }
  else if (process.argv.length === 2) await preview();
  else throw new Error("Use no arguments to preview, or --cleanup with its synthetic email.");
} catch {
  console.error("Isolated browser QA failed; connection details withheld.");
  await mongoose.disconnect(); process.exitCode = 1;
}
