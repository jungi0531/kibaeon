import { renderShareCard } from "@/components/og/share-card";

export const alt = "키배온 대결 초대 · 친구와 1:1 실시간 타자 대결";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function InviteOpengraphImage() {
  return renderShareCard();
}
