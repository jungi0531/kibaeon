import type { Metadata } from "next";
import { MeClient } from "./me-client";

export const metadata: Metadata = { title: "내 기록 · 키배온" };

export default function MePage() {
  return <MeClient />;
}
