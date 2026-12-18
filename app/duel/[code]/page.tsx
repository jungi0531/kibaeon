import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SITE_NAME } from "@/lib/site/site";
import { isValidRoomCode, normalizeRoomCode } from "@/lib/duel/room-code";
import { RoomClient } from "./room-client";

/** 초대 링크 미리보기 제목. 방 페이지는 검색에 나오지 않게 한다 */
export const metadata: Metadata = {
  title: "대결 초대",
  robots: { index: false, follow: false },
  // 하위 openGraph 는 루트 값을 통째로 덮으므로 공통 항목도 다시 적는다(이미지는 같은 폴더의 opengraph-image)
  openGraph: {
    type: "website",
    locale: "ko_KR",
    siteName: SITE_NAME,
    title: `대결 초대 · ${SITE_NAME}`,
    description: "친구가 타자 대결에 초대했어요. 닉네임만 정하고 바로 들어와요.",
  },
};

export default async function DuelRoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const normalized = normalizeRoomCode(decodeURIComponent(code));
  if (!isValidRoomCode(normalized)) notFound();
  return <RoomClient code={normalized} />;
}
