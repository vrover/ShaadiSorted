import Page from "../../../households/new/page";
import {FormOverlay} from "@/components/forms/form-overlay";
export {metadata} from "../../../households/new/page";
export default function HouseholdOverlay(props:Parameters<typeof Page>[0]){return <FormOverlay label="Add household" wide><Page {...props}/></FormOverlay>;}
