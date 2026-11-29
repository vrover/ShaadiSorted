import type {ReactNode} from "react";

// Presentation only: every child and overlay page authorises its own reads.
export default function WeddingLayout({children,overlay}:{children:ReactNode;overlay:ReactNode}){return <>{children}{overlay}</>;}
