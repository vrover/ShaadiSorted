import Page from "../../../../households/[householdId]/edit/page";
import {FormOverlay} from "@/components/forms/form-overlay";
export {metadata} from "../../../../households/[householdId]/edit/page";
export default function HouseholdOverlay(props:Parameters<typeof Page>[0]){return <FormOverlay label="Edit household" wide><Page {...props}/></FormOverlay>;}
