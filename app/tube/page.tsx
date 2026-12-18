import type { Metadata } from "next";
import { TubeHome } from "./tube-home";

export const metadata: Metadata = { title: "튜브 대전", alternates: { canonical: "/tube" } };

export default function TubePage() {
  return <TubeHome />;
}
