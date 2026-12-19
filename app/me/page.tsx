import type { Metadata } from "next";
import { MeClient } from "./me-client";

export const metadata: Metadata = { title: "내 정보" };

// 탭이 주소(?tab=)에 달려 있어 요청 때 그린다: 첫 화면부터 맞는 탭이 나오고, useSearchParams 가 정적 생성에서 화면을 비우지 않는다.
export const dynamic = "force-dynamic";

export default function MePage() {
  return <MeClient />;
}
