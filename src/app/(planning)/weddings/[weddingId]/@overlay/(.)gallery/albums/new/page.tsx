import Page from "../../../../gallery/albums/new/page";
import {FormOverlay} from "@/components/forms/form-overlay";
export {metadata} from "../../../../gallery/albums/new/page";
export default function Overlay(props:Parameters<typeof Page>[0]){return <FormOverlay label="New album" wide><Page {...props}/></FormOverlay>;}
