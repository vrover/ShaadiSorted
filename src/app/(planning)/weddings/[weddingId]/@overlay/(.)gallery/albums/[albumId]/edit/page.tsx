import Page from "../../../../../gallery/albums/[albumId]/edit/page";
export {metadata} from "../../../../../gallery/albums/[albumId]/edit/page";
export default function Overlay(props:Parameters<typeof Page>[0]){return <Page {...props}/>;}
