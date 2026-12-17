import type { Metadata } from "next";
import { CharacterLab } from "./character-lab";

/** 캐릭터 움직임 실험실: 링크·사이트맵에 넣지 않고 검색에도 노출하지 않는다 */
export const metadata: Metadata = {
  title: "캐릭터 실험실",
  description: "키캡 캐릭터 움직임 시제품이에요.",
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

export default function CharacterLabPage() {
  return <CharacterLab />;
}
