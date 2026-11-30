export type OverlayEntity = "function" | "task" | "vendor" | "household" | "gallery";

const features: Record<OverlayEntity, string> = {
  function: "functions", task: "tasks", vendor: "vendors", household: "households", gallery: "gallery",
};
const objectId = /^[a-f0-9]{24}$/i;

/** Presentation only. A retained parallel slot must stay empty on ordinary pages. */
export function overlayRouteLabel(pathname: string, entity: OverlayEntity): string | null {
  const parts = pathname.replace(/\/$/, "").split("/");
  if (parts[0] !== "" || parts[1] !== "weddings" || !objectId.test(parts[2] ?? "") || parts[3] !== features[entity]) return null;
  const tail = parts.slice(4);
  if (entity === "gallery") {
    if (tail.length === 1 && tail[0] === "upload") return "Upload photos";
    if (tail.length === 2 && tail[0] === "albums" && tail[1] === "new") return "New album";
    if (tail.length === 3 && tail[0] === "albums" && objectId.test(tail[1]) && tail[2] === "edit") return "Edit album";
    return null;
  }
  if (tail.length === 1 && tail[0] === "new") return `Add ${entity}`;
  if (tail.length === 1 && objectId.test(tail[0])) return `${entity[0].toUpperCase() + entity.slice(1)} details`;
  if (tail.length === 2 && objectId.test(tail[0]) && tail[1] === "edit") return `Edit ${entity}`;
  return null;
}
