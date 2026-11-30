import Link from "next/link";
import {planningRead} from "@/modules/auth/planning-page";
import {gallery} from "@/modules/gallery/service";
import {photoListSchema} from "@/modules/gallery/schemas";
import {GalleryFilters,PhotoGrid,GalleryRecovery} from "@/modules/gallery/gallery-ui";
import styles from "@/modules/gallery/gallery.module.css";
export const metadata={title:"Gallery"};
export default async function GalleryPage({params,searchParams}:{params:Promise<{weddingId:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const {weddingId}=await params,parsed=photoListSchema.safeParse(await searchParams),query=parsed.success?parsed.data:{};
 const options=await planningRead(t=>gallery.options(t,weddingId,"albums"));if(!options)return <><h1>Gallery is temporarily unavailable</h1><p>Please try again shortly.</p></>;
 if(!parsed.success)return <><h1>Check your gallery filters</h1><Link href={`/weddings/${weddingId}/gallery`}>Clear filters</Link></>;
 const photos=await planningRead(t=>gallery.listPhotos(t,weddingId,query)),recovery=await planningRead(t=>gallery.recovery(t,weddingId));
 return <><header className={styles.header}><div><p className="eyebrow">Your wedding</p><h1>Gallery</h1><p>Keep your wedding memories together.</p></div><div className={styles.actions}><Link className="text-link" href={`/weddings/${weddingId}/gallery/albums`}>Manage albums</Link><Link className="button" href={`/weddings/${weddingId}/gallery/upload${query.albumId?`?albumId=${query.albumId}`:""}`}>+ Upload photos</Link></div></header><GalleryFilters key={"filters:"+JSON.stringify(query)} weddingId={weddingId} options={options} albumId={query.albumId} functionId={query.functionId}/>{!options.storageConfigured&&<p role="status">Photo storage is not configured. Albums remain available to manage.</p>}{photos?<PhotoGrid key={"photos:"+JSON.stringify(query)+photos.items.map(p=>p.id+p.version).join()} weddingId={weddingId} initial={photos} options={options} query={query}/>:<p role="alert">Photos could not be loaded. Please try again shortly.</p>}{recovery&&<GalleryRecovery key={"recovery:"+recovery.map(p=>p.id+p.version).join()} weddingId={weddingId} initial={recovery}/>}</>;
}
