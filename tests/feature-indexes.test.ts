import assert from "node:assert/strict";
import { test } from "node:test";
import type { mongo } from "mongoose";
import { requireFeatureIndexes } from "../src/lib/db/feature-indexes.ts";

const plans = [{collection:"receipts",indexes:[{name:"request_unique",key:{requestId:1 as const},unique:true}]}];
function database() {
  let calls=0;
  const state: { indexes: mongo.IndexDescriptionInfo[]; failure: boolean } = { indexes:[{name:"request_unique",key:{requestId:1},unique:true}],failure:false };
  const db = {collection(){return {async indexes(){calls++;if(state.failure)throw Error("unavailable");return state.indexes;}};}} as unknown as mongo.Db;
  return {db,state,calls:()=>calls};
}

test("feature setup checks share in-flight and completed verification, scoped to each database",async()=>{
 const a=database(),b=database();
 await Promise.all([requireFeatureIndexes(a.db,plans,["receipts"]),requireFeatureIndexes(a.db,structuredClone(plans),["receipts"])]);
 await requireFeatureIndexes(a.db,plans,["receipts"]);assert.equal(a.calls(),1);
 await requireFeatureIndexes(b.db,plans,["receipts"]);assert.equal(b.calls(),1);
});

test("failed feature setup fails closed and retries after repair",async()=>{
 const {db,state,calls}=database();state.failure=true;
 await assert.rejects(()=>requireFeatureIndexes(db,plans,["receipts"]));state.failure=false;
 await requireFeatureIndexes(db,plans,["receipts"]);assert.equal(calls(),2);
});

test("feature setup refuses TTL receipts and weakened uniqueness or partial indexes",async()=>{
 const cases:mongo.IndexDescriptionInfo[][]=[
  [{name:"request_unique",key:{requestId:1},unique:true,expireAfterSeconds:0}],
  [{name:"request_unique",key:{requestId:1}}],
  [{name:"request_unique",key:{requestId:1},unique:true,partialFilterExpression:{active:true}}],
  [{name:"request_unique",key:{requestId:1},unique:true,sparse:true}],
  [{name:"request_unique",key:{requestId:1},unique:true},{name:"ttl",key:{createdAt:1},expireAfterSeconds:60}],
 ];
 for(const indexes of cases){const {db,state}=database();state.indexes=indexes;await assert.rejects(()=>requireFeatureIndexes(db,plans,["receipts"]));}
});
