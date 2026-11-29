import Page from "../../../../functions/[functionId]/edit/page";
import {FormOverlay} from "@/components/forms/form-overlay";
export {metadata} from "../../../../functions/[functionId]/edit/page";

export default function OverlayPage(props:Parameters<typeof Page>[0]){return <FormOverlay label="Edit function" wide><Page {...props}/></FormOverlay>;}
