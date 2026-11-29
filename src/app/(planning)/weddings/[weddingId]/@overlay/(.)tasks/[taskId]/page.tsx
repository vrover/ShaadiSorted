import Page from "../../../tasks/[taskId]/page";
import {FormOverlay} from "@/components/forms/form-overlay";
export {metadata} from "../../../tasks/[taskId]/page";
export default function DetailOverlay(props:Parameters<typeof Page>[0]){return <FormOverlay label="Task details"><Page {...props}/></FormOverlay>;}
