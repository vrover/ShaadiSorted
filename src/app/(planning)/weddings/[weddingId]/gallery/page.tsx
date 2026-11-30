import Link from "next/link";
import {planningRead} from "@/modules/auth/planning-page";
import {gallery} from "@/modules/gallery/service";
import {readWeddingContext} from "@/modules/weddings/read-service";
import {photoListSchema} from "@/modules/gallery/schemas";
import {GalleryFilters,PhotoGrid,GalleryRecovery,GalleryRetry} from "@/modules/gallery/gallery-ui";
import styles from "@/modules/gallery/gallery.module.css";

export const metadata={title:"Gallery"};

export default async function GalleryPage({params,searchParams}:{params:Promise<{weddingId:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const {weddingId}=await params,parsed=photoListSchema.safeParse(await searchParams);
 if(!parsed.success){const context=await planningRead(t=>readWeddingContext(t,weddingId));return context?<><h1>Check your gallery filters</h1><Link href={"/weddings/"+weddingId+"/gallery"}>Clear filters</Link></>:<><h1>Gallery is temporarily unavailable</h1><GalleryRetry /></>;}
 const query=parsed.data,base="/weddings/"+weddingId+"/gallery";
 const [options,photos,recovery]=await Promise.all([
  planningRead(t=>gallery.options(t,weddingId,"albums")),
  planningRead(t=>gallery.listPhotos(t,weddingId,query)),
  planningRead(t=>gallery.recovery(t,weddingId)),
 ]);
 if(!options)return <><h1>Gallery is temporarily unavailable</h1><p>Please try again shortly.</p><GalleryRetry /></>;
 const unavailable=photos?.items.filter(p=>p.unavailableReason)??[];
 const storageChanged=unavailable.some(p=>p.unavailableReason==="MEDIA_CONFIGURATION_CHANGED");
 return <>
  <header className={styles.header}><div><p className="eyebrow">Your wedding</p><h1>Gallery</h1><p>Keep your wedding memories together.</p></div><div className={styles.actions}><Link className="text-link" href={base+"/albums"}>Manage albums</Link><Link className="button" href={base+"/upload"+(query.albumId?"?albumId="+query.albumId:"")}>+ Upload photos</Link></div></header>
  <GalleryFilters key={"filters:"+JSON.stringify(query)} weddingId={weddingId} options={options} albumId={query.albumId} functionId={query.functionId}/>
  {!options.storageConfigured&&<p role="status">Photo storage is not configured. Albums remain available to manage.</p>}
  {!!unavailable.length&&<div role="status" className={styles.notice}><p>{storageChanged?"Some photos on this page belong to a different storage configuration. Their files must be migrated or the original configuration restored before they can be viewed here.":"Some photos on this page are temporarily unavailable. Other photos are still available."}</p><GalleryRetry /></div>}
  {photos?<PhotoGrid key={"photos:"+JSON.stringify(query)+photos.items.map(p=>p.id+p.version+p.unavailableReason).join()} weddingId={weddingId} initial={photos} options={options} query={query}/>:<div role="alert"><p>Photos could not be loaded. Please try again shortly.</p><GalleryRetry /></div>}
  {recovery&&<GalleryRecovery key={"recovery:"+recovery.map(p=>p.id+p.version).join()} weddingId={weddingId} initial={recovery}/>}
 </>;
}
