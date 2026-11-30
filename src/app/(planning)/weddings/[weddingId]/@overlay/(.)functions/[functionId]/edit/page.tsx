import Page from "../../../../functions/[functionId]/edit/page";
export {metadata} from "../../../../functions/[functionId]/edit/page";

export default function OverlayPage(props:Parameters<typeof Page>[0]){return <Page {...props}/>;}
