import type { Metadata } from "next";

import { HomePage } from "@/components/home/home-page";

export const metadata: Metadata = {
  title: "ShaadiSorted — Every celebration. Beautifully sorted.",
  description: "A shared space for planning Indian weddings. Discover a calmer way to bring your functions, family, tasks, vendors, and guests together.",
};

export default function Page() {
  return <HomePage />;
}
