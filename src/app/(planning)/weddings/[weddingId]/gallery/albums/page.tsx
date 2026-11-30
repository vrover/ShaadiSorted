import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {gallery} from "@/modules/gallery/service";
import {AlbumManager} from "@/modules/gallery/albums-ui";
export const metadata={title:"Albums"};
export default async function AlbumsPage({params}:{params:Promise<{weddingId:string}>}){const {weddingId}=await params,data=await planningRead(t=>gallery.listAlbums(t,weddingId));if(!data)return <AccountUnavailable/>;return <AlbumManager key={data.items.map(a=>a.id+a.version).join()} weddingId={weddingId} initial={data}/>;}
