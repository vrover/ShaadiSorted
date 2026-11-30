import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {gallery} from "@/modules/gallery/service";
import {mediaId} from "@/modules/gallery/schemas";
import {UploadForm} from "@/modules/gallery/upload-ui";
export const metadata={title:"Upload photos"};
export default async function UploadPage({params,searchParams}:{params:Promise<{weddingId:string}>;searchParams:Promise<{albumId?:string}>}){const {weddingId}=await params,q=await searchParams,options=await planningRead(t=>gallery.options(t,weddingId,"albums"));if(!options)return <AccountUnavailable/>;const selected=mediaId.safeParse(q.albumId);if(q.albumId&&!selected.success)return <><h1>Choose a valid album</h1><p>Reopen uploads from Gallery.</p></>;if(selected.success){const a=await planningRead(t=>gallery.readAlbum(t,weddingId,selected.data));if(!a)return <AccountUnavailable/>;}return <><h1>Upload photos</h1><UploadForm weddingId={weddingId} options={options} initialAlbumId={selected.success?selected.data:undefined}/></>;}
