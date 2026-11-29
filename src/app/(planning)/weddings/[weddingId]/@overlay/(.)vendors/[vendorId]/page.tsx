import Page from "../../../vendors/[vendorId]/page";
import {FormOverlay} from "@/components/forms/form-overlay";
export {metadata} from "../../../vendors/[vendorId]/page";
export default function DetailOverlay(props:Parameters<typeof Page>[0]){return <FormOverlay label="Vendor details" wide><Page {...props}/></FormOverlay>;}
