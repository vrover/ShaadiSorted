import Page from "../../../households/[householdId]/page";
import {FormOverlay} from "@/components/forms/form-overlay";
export {metadata} from "../../../households/[householdId]/page";
export default function HouseholdOverlay(props:Parameters<typeof Page>[0]){return <FormOverlay label="Household details" wide><Page {...props}/></FormOverlay>;}
