import Page from "../../../../vendors/[vendorId]/edit/page";
import {FormOverlay} from "@/components/forms/form-overlay";
export {metadata} from "../../../../vendors/[vendorId]/edit/page";
export default function OverlayPage(props:Parameters<typeof Page>[0]){return <FormOverlay label="Edit vendor" wide><Page {...props}/></FormOverlay>;}
