import Page from "../../../../../gallery/albums/[albumId]/edit/page";
import {FormOverlay} from "@/components/forms/form-overlay";
export {metadata} from "../../../../../gallery/albums/[albumId]/edit/page";
export default function Overlay(props:Parameters<typeof Page>[0]){return <FormOverlay label="Edit album" wide><Page {...props}/></FormOverlay>;}
