import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {gallery} from "@/modules/gallery/service";
import {AlbumForm} from "@/modules/gallery/albums-ui";
export const metadata={title:"Edit album"};
export default async function EditAlbum({params}:{params:Promise<{weddingId:string;albumId:string}>}){const {weddingId,albumId}=await params,[item,functions]=await Promise.all([planningRead(t=>gallery.readAlbum(t,weddingId,albumId)),planningRead(t=>gallery.options(t,weddingId,"functions"))]);if(!item||!functions)return <AccountUnavailable/>;return <><h1>Edit album</h1><AlbumForm key={item.version} weddingId={weddingId} item={item} functions={functions}/></>;}
