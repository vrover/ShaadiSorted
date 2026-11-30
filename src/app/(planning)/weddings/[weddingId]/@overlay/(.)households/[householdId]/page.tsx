import Page from "../../../households/[householdId]/page";
export {metadata} from "../../../households/[householdId]/page";
export default function HouseholdOverlay(props:Parameters<typeof Page>[0]){return <Page {...props}/>;}
