import Page from "../../../tasks/[taskId]/page";
export {metadata} from "../../../tasks/[taskId]/page";
export default function DetailOverlay(props:Parameters<typeof Page>[0]){return <Page {...props}/>;}
