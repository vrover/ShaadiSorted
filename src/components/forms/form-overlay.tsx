"use client";

import {createContext,useContext,useEffect,useLayoutEffect,useMemo,useRef,type ReactNode} from "react";
import {usePathname,useRouter} from "next/navigation";
import Link from "next/link";
import styles from "./form-overlay.module.css";
import {overlayRouteLabel,type OverlayEntity} from "./overlay-route";

const OverlayContext=createContext<{registerGuard:(guard:()=>boolean)=>()=>void;finish:()=>void;close:()=>void}|null>(null);

/** Presentation only: the intercepted server page still authorises its own reads. */
export function FormOverlay({children,label,wide=false}:{children:ReactNode;label:string;wide?:boolean}){
 const router=useRouter(),pathname=usePathname(),dialog=useRef<HTMLDialogElement>(null);
 const canLeave=useRef<()=>boolean>(()=>true),didSave=useRef(false),previousPath=useRef(pathname);
 const context=useMemo(()=>({
   registerGuard:(guard:()=>boolean)=>{canLeave.current=guard;return ()=>{canLeave.current=()=>true;};},
   finish:()=>{didSave.current=true;canLeave.current=()=>true;router.back();},
   close:()=>{if(canLeave.current())router.back();},
 }),[router]);
 useLayoutEffect(()=>{
   const element=dialog.current,previous=document.activeElement,overflow=document.body.style.overflow;
   if(element&&!element.open)element.showModal();document.body.style.overflow="hidden";
   return ()=>{element?.close();document.body.style.overflow=overflow;if(previous instanceof HTMLElement)previous.focus({preventScroll:true});if(didSave.current){didSave.current=false;router.refresh();}};
 },[router]);
 useEffect(()=>{
   if(previousPath.current===pathname)return;
   previousPath.current=pathname;
   if(dialog.current)dialog.current.scrollTop=0;
   // A saved Edit may go Back to Details without unmounting this drawer layout.
   if(didSave.current){didSave.current=false;router.refresh();}
 },[pathname,router]);
 function close(){if(canLeave.current())router.back();}
 return <OverlayContext.Provider value={context}><dialog ref={dialog} aria-label={label} className={`${styles.drawer} ${wide?styles.wide:""}`} onCancel={event=>{event.preventDefault();close();}} onClick={event=>{
   if(event.target!==event.currentTarget)return;
   const rect=event.currentTarget.getBoundingClientRect();
   if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)close();
 }}><div className={styles.header}><span>{label}</span><button type="button" onClick={close} aria-label={`Close ${label.toLowerCase()}`}>Close <span aria-hidden="true">×</span></button></div><div className={styles.content}>{children}</div></dialog></OverlayContext.Provider>;
}

/** The intercepted feature layout owns one dialog across loading/details/edit. */
export function RoutedFormOverlay({children,entity,wide=false}:{children:ReactNode;entity:OverlayEntity;wide?:boolean}){
 const pathname=usePathname(),label=overlayRouteLabel(pathname,entity);
 if(!label)return null;
 return <FormOverlay label={label} wide={wide}>{children}</FormOverlay>;
}

/** Preserve the originating route and filters when used inside a drawer. */
export function OverlayBackLink({href,children}:{href:string;children:ReactNode}){
 const overlay=useContext(OverlayContext);
 return overlay?<button type="button" className={`text-link ${styles.back}`} onClick={overlay.close} aria-label="Back to previous view">← Back</button>:<Link className="text-link" href={href}>{children}</Link>;
}

/** Shared by standalone and overlay forms; does not store form data outside React/the DOM. */
export function useFormNavigation(pending:boolean,uncertain:boolean){
 const router=useRouter(),overlay=useContext(OverlayContext),dirty=useRef(false),saved=useRef(false);
 useEffect(()=>{
   let restoringHistory=false;
   const atRisk=()=>!saved.current&&(dirty.current||uncertain||pending);
   function canLeave(){
     if(saved.current)return true;
     if(pending){window.alert("Please wait for this save to finish before closing the form.");return false;}
     return !atRisk()||window.confirm(uncertain?"The save result is still uncertain. Leave this form and check the list before creating another record?":"Discard your unsaved changes?");
   }
   const unregister=overlay?.registerGuard(canLeave);
   function beforeUnload(event:BeforeUnloadEvent){if(atRisk()){event.preventDefault();event.returnValue="";}}
   function click(event:MouseEvent){
     if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
     const link=event.target instanceof Element?event.target.closest("a[href]"):null;
     if(!(link instanceof HTMLAnchorElement)||link.target==="_blank"||link.hasAttribute("download")||link.href===window.location.href)return;
     if(!canLeave()){event.preventDefault();event.stopImmediatePropagation();}
   }
   // popstate cannot be cancelled. Keep Next's current tree when declining Back,
   // then restore the forward entry without letting the router handle that event.
   function pop(event:PopStateEvent){
     if(restoringHistory){restoringHistory=false;event.stopImmediatePropagation();return;}
     if(!canLeave()){event.stopImmediatePropagation();restoringHistory=true;window.history.go(1);}
   }
   window.addEventListener("beforeunload",beforeUnload);
   document.addEventListener("click",click,true);
   window.addEventListener("popstate",pop,true);
   return ()=>{
     window.removeEventListener("beforeunload",beforeUnload);document.removeEventListener("click",click,true);window.removeEventListener("popstate",pop,true);
     unregister?.();
   };
 },[overlay,pending,uncertain]);
 return {
   markDirty:()=>{dirty.current=true;},
   saved:(destination:string)=>{
     saved.current=true;
     if(overlay)overlay.finish();else {router.push(destination);router.refresh();}
   },
 };
}
