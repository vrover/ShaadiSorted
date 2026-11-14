import mongoose from "mongoose";

import { consumeApiLimit } from "../../src/lib/rate-limit/api-limit.ts";

try {
  const now = Number(process.env.LIMIT_TEST_NOW);
  const responses = await Promise.all(Array.from({ length: 10 }, (_, index) => consumeApiLimit(new Request(`http://localhost:3000/api/${index % 2 ? "auth/session" : "weddings/another-tenant"}`), now)));
  process.send?.({ allowed: responses.filter((response) => response.allowed).length });
} catch { process.send?.({ failed: true }); process.exitCode = 1; }
finally { await mongoose.disconnect(); process.disconnect?.(); }
