import Page from "../../../functions/[functionId]/page";
import {FormOverlay} from "@/components/forms/form-overlay";
export {metadata} from "../../../functions/[functionId]/page";
export default function DetailOverlay(props:Parameters<typeof Page>[0]){return <FormOverlay label="Function details" wide><Page {...props}/></FormOverlay>;}
