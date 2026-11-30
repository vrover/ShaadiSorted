import Page from "../../../gallery/upload/page";
import {FormOverlay} from "@/components/forms/form-overlay";
export {metadata} from "../../../gallery/upload/page";
export default function Overlay(props:Parameters<typeof Page>[0]){return <FormOverlay label="Upload photos" wide><Page {...props}/></FormOverlay>;}
