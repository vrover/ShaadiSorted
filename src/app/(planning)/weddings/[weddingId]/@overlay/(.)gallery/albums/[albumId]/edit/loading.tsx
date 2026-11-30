import { WorkspaceLoading } from "@/components/layout/workspace-loading";
import { FormOverlay } from "@/components/forms/form-overlay";

export default function Loading() { return <FormOverlay label="Edit album" wide><WorkspaceLoading variant="form" label="album form" fieldCount={2} /></FormOverlay>; }
