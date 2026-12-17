import type { Metadata } from "next";
import { DuelHome } from "./duel-home";

export const metadata: Metadata = { title: "친구와 대결 · 키배온" };

export default function DuelPage() {
  return <DuelHome />;
}
