import Page from "../../../vendors/new/page";
import {FormOverlay} from "@/components/forms/form-overlay";
export {metadata} from "../../../vendors/new/page";
export default function OverlayPage(props:Parameters<typeof Page>[0]){return <FormOverlay label="Add vendor" wide><Page {...props}/></FormOverlay>;}
