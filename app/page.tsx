import type { Metadata } from "next";
import { LobbyClient } from "@/components/lobby/lobby-client";

export const metadata: Metadata = { alternates: { canonical: "/" } };

/** 처음 화면 = 로비 */
export default function HomePage() {
  return <LobbyClient />;
}
