import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {gallery} from "@/modules/gallery/service";
import {AlbumForm} from "@/modules/gallery/albums-ui";
export const metadata={title:"New album"};
export default async function NewAlbum({params}:{params:Promise<{weddingId:string}>}){const {weddingId}=await params,functions=await planningRead(t=>gallery.options(t,weddingId,"functions"));if(!functions)return <AccountUnavailable/>;return <><h1>New album</h1><AlbumForm weddingId={weddingId} functions={functions}/></>;}
