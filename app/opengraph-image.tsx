import { renderShareCard } from "@/components/og/share-card";
import { SITE_TITLE } from "@/lib/site/site";

export const alt = SITE_TITLE;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return renderShareCard();
}
