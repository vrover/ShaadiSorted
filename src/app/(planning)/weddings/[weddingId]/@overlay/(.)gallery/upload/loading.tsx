import { WorkspaceLoading } from "@/components/layout/workspace-loading";
import { FormOverlay } from "@/components/forms/form-overlay";

export default function Loading() { return <FormOverlay label="Upload photos" wide><WorkspaceLoading variant="upload" label="photo upload" /></FormOverlay>; }
