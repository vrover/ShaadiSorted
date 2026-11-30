import { WorkspaceLoading } from "@/components/layout/workspace-loading";
import { FormOverlay } from "@/components/forms/form-overlay";

export default function Loading() { return <FormOverlay label="Add vendor"><WorkspaceLoading variant="form" label="vendor form" /></FormOverlay>; }
