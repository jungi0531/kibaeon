import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isValidRoomCode, normalizeRoomCode } from "@/lib/duel/room-code";
import { SITE_NAME } from "@/lib/site/site";
import { TubeRoomClient } from "./room-client";

/** 초대 링크 미리보기 제목. 방 페이지는 검색에 나오지 않게 한다 */
export const metadata: Metadata = {
  title: "튜브 대전 초대",
  robots: { index: false, follow: false },
  openGraph: {
    type: "website",
    locale: "ko_KR",
    siteName: SITE_NAME,
    title: `튜브 대전 초대 · ${SITE_NAME}`,
    description: "친구가 튜브 대전에 초대했어요. 닉네임만 정하고 바로 들어와요.",
  },
};

export default async function TubeRoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const normalized = normalizeRoomCode(decodeURIComponent(code));
  if (!isValidRoomCode(normalized)) notFound();
  return <TubeRoomClient code={normalized} />;
}
