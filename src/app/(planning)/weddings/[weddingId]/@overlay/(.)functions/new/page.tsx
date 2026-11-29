import Page from "../../../functions/new/page";
import {FormOverlay} from "@/components/forms/form-overlay";
export {metadata} from "../../../functions/new/page";

export default function OverlayPage(props:Parameters<typeof Page>[0]){return <FormOverlay label="Add function" wide><Page {...props}/></FormOverlay>;}
