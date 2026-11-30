import { WorkspaceLoading } from "@/components/layout/workspace-loading";
import { FormOverlay } from "@/components/forms/form-overlay";

export default function Loading() { return <FormOverlay label="Task details"><WorkspaceLoading variant="details" label="task details" /></FormOverlay>; }
