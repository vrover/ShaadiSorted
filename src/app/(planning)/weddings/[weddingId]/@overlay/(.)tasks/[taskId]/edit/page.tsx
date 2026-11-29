import Page from "../../../../tasks/[taskId]/edit/page";
import {FormOverlay} from "@/components/forms/form-overlay";
export {metadata} from "../../../../tasks/[taskId]/edit/page";

export default function OverlayPage(props:Parameters<typeof Page>[0]){return <FormOverlay label="Edit task"><Page {...props}/></FormOverlay>;}
