import Page from "../../../vendors/[vendorId]/page";
export {metadata} from "../../../vendors/[vendorId]/page";
export default function DetailOverlay(props:Parameters<typeof Page>[0]){return <Page {...props}/>;}
