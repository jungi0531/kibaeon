import type { Metadata } from "next";
import { MeClient } from "./me-client";

export const metadata: Metadata = { title: "내 정보" };

export default function MePage() {
  return <MeClient />;
}
