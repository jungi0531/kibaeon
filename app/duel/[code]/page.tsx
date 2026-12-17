import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isValidRoomCode, normalizeRoomCode } from "@/lib/duel/room-code";
import { RoomClient } from "./room-client";

export const metadata: Metadata = { title: "대결방 · 키배온" };

export default async function DuelRoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const normalized = normalizeRoomCode(decodeURIComponent(code));
  if (!isValidRoomCode(normalized)) notFound();
  return <RoomClient code={normalized} />;
}
