import Page from "../../../../tasks/[taskId]/edit/page";
export {metadata} from "../../../../tasks/[taskId]/edit/page";

export default function OverlayPage(props:Parameters<typeof Page>[0]){return <Page {...props}/>;}
