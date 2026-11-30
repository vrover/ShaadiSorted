import Page from "../../../functions/[functionId]/page";
export {metadata} from "../../../functions/[functionId]/page";
export default function DetailOverlay(props:Parameters<typeof Page>[0]){return <Page {...props}/>;}
