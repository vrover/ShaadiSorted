import "server-only";

import type { mongo } from "mongoose";
import type { accessIndexPlan } from "./access-indexes.ts";

type IndexPlan = typeof accessIndexPlan;
const verified = new WeakMap<mongo.Db, Map<string, Promise<void>>>();

/** Cache schema verification only, never sessions, membership or tenant data. */
export async function requireFeatureIndexes(db: mongo.Db, plans: IndexPlan, retainedCollections: string[] = []) {
  const key = JSON.stringify([plans, retainedCollections]);
  let entries = verified.get(db);
  if (!entries) { entries = new Map(); verified.set(db, entries); }
  let pending = entries.get(key);
  if (!pending) {
    pending = (async () => {
      for (const plan of plans) {
        const indexes = await db.collection(plan.collection).indexes();
        if (retainedCollections.includes(plan.collection) && indexes.some(index => index.expireAfterSeconds !== undefined)) {
          throw new Error("Operational records must not expire");
        }
        for (const expected of plan.indexes) {
          if (!indexes.some(actual =>
            JSON.stringify(actual.key) === JSON.stringify(expected.key) &&
            JSON.stringify(actual.partialFilterExpression) === JSON.stringify(expected.partialFilterExpression) &&
            (!expected.unique || actual.unique === true) && !actual.sparse &&
            actual.expireAfterSeconds === expected.expireAfterSeconds
          )) throw new Error("Feature database setup is incomplete");
        }
      }
    })();
    entries.set(key, pending);
  }
  try { await pending; }
  catch (error) { if (entries.get(key) === pending) entries.delete(key); throw error; }
}
