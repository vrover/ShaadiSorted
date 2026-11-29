import Page from "../../../tasks/new/page";
import {FormOverlay} from "@/components/forms/form-overlay";
export {metadata} from "../../../tasks/new/page";

export default function OverlayPage(props:Parameters<typeof Page>[0]){return <FormOverlay label="Add task"><Page {...props}/></FormOverlay>;}
