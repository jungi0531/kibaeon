import type { Metadata } from "next";
import { DailyClient } from "./daily-client";

export const metadata: Metadata = {
  title: "오늘의 필사",
  description: "하루 한 문장을 천천히 따라 쓰고 출석 도장을 찍어요. 타수도 시간도 재지 않는 조용한 필사예요.",
  alternates: { canonical: "/daily" },
};

export default function DailyPage() {
  return <DailyClient />;
}
