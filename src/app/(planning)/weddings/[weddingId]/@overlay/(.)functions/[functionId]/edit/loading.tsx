import { WorkspaceLoading } from "@/components/layout/workspace-loading";
import { FormOverlay } from "@/components/forms/form-overlay";

export default function Loading() { return <FormOverlay label="Edit function"><WorkspaceLoading variant="form" label="function form" /></FormOverlay>; }
