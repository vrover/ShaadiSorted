import { WorkspaceLoading } from "@/components/layout/workspace-loading";
import { FormOverlay } from "@/components/forms/form-overlay";

export default function Loading() { return <FormOverlay label="Household details"><WorkspaceLoading variant="details" label="household details" /></FormOverlay>; }
