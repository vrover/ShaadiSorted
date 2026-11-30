import { WorkspaceLoading } from "@/components/layout/workspace-loading";
import { FormOverlay } from "@/components/forms/form-overlay";

export default function Loading() { return <FormOverlay label="Add household"><WorkspaceLoading variant="form" label="household form" /></FormOverlay>; }
