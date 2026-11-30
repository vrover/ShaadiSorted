import assert from "node:assert/strict";
import { test } from "node:test";
import { overlayRouteLabel, type OverlayEntity } from "../src/components/forms/overlay-route.ts";

const wedding = "a".repeat(24), record = "b".repeat(24), base = `/weddings/${wedding}`;
const entities: OverlayEntity[] = ["function", "task", "vendor", "household", "gallery"];

test("retained drawer layouts stay empty on every sidebar destination", () => {
  for (const pathname of ["/", "/weddings", base, ...["dashboard", "functions", "tasks", "vendors", "households", "gallery", "notifications", "settings", "team", "gallery/albums"].map(route => `${base}/${route}`)]) {
    for (const entity of entities) {
      assert.equal(overlayRouteLabel(pathname, entity), null, `${entity}: ${pathname}`);
      assert.equal(overlayRouteLabel(`${pathname}/`, entity), null, `${entity}: trailing slash`);
    }
  }
});

test("all existing intercepted actions retain their drawer labels", () => {
  for (const [entity, feature] of [["function", "functions"], ["task", "tasks"], ["vendor", "vendors"], ["household", "households"]] as const) {
    const cases = [[`${base}/${feature}/new`, `Add ${entity}`], [`${base}/${feature}/${record}`, `${entity[0].toUpperCase() + entity.slice(1)} details`], [`${base}/${feature}/${record}/edit`, `Edit ${entity}`]];
    for (const [pathname, label] of cases) {
      assert.equal(overlayRouteLabel(pathname, entity), label);
      assert.equal(overlayRouteLabel(`${pathname}/`, entity), label);
      for (const other of entities.filter(value => value !== entity)) assert.equal(overlayRouteLabel(pathname, other), null);
    }
  }
  assert.equal(overlayRouteLabel(`${base}/gallery/upload`, "gallery"), "Upload photos");
  assert.equal(overlayRouteLabel(`${base}/gallery/albums/new`, "gallery"), "New album");
  assert.equal(overlayRouteLabel(`${base}/gallery/albums/${record}/edit`, "gallery"), "Edit album");
});

test("unsupported nested routes and malformed IDs cannot activate a drawer", () => {
  for (const pathname of [`${base}/tasks/new/edit`, `${base}/tasks/not-a-record`, `${base}/tasks/${record}/history`, `/weddings/invalid/tasks/new`, `${base}/gallery/albums/${record}`, `${base}/gallery/upload/edit`]) {
    for (const entity of entities) assert.equal(overlayRouteLabel(pathname, entity), null);
  }
});
