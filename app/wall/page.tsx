import type { Metadata } from "next";
import { WallClient } from "@/components/wall/wall-client";
import { WALL_COPY } from "@/lib/wall/copy";

export const metadata: Metadata = {
  title: WALL_COPY.title,
  description: WALL_COPY.metaDescription,
  alternates: { canonical: "/wall" },
};

export default function WallPage() {
  return <WallClient />;
}
