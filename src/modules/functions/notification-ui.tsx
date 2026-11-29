"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
export function MarkNotificationRead({weddingId,id}:{weddingId:string;id:string}){const [busy,setBusy]=useState(false);const [error,setError]=useState("");const router=useRouter();return <><button disabled={busy} onClick={async()=>{setBusy(true);setError("");try{const r=await fetch(`/api/weddings/${weddingId}/notifications/${id}/read`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({read:true})});if(!r.ok)setError("Couldn’t mark this read. Please try again.");else router.refresh();}catch{setError("Couldn’t reach notifications.");}finally{setBusy(false);}}}>{busy?"Saving…":"Mark read"}</button>{error&&<p role="alert">{error}</p>}</>;}
