import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isValidRoomCode, normalizeRoomCode } from "@/lib/duel/room-code";
import { parseQuizCountParam, parseQuizPackParam } from "@/lib/quiz/config";
import { SITE_NAME } from "@/lib/site/site";
import { QuizRoomClient } from "./room-client";

export const metadata: Metadata = {
  title: "단어 퀴즈전 초대",
  robots: { index: false, follow: false },
  openGraph: {
    type: "website",
    locale: "ko_KR",
    siteName: SITE_NAME,
    title: "단어 퀴즈전 초대 · " + SITE_NAME,
    description: "친구가 사자성어 단어 퀴즈전에 초대했어요. 닉네임만 정하고 바로 들어와요.",
  },
};

export default async function QuizRoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ count?: string | string[]; pack?: string | string[] }>;
}) {
  const [{ code }, { count, pack }] = await Promise.all([params, searchParams]);
  const normalized = normalizeRoomCode(decodeURIComponent(code));
  if (!isValidRoomCode(normalized)) notFound();
  const initialCount = parseQuizCountParam(count);
  const initialPack = parseQuizPackParam(pack);
  return <QuizRoomClient code={normalized} initialCount={initialCount} initialPack={initialPack} />;
}
