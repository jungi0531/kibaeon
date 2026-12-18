import type { Metadata } from "next";
import { BatteryHome } from "./battery-home";

export const metadata: Metadata = { title: "배터리 쟁탈전", alternates: { canonical: "/battery" } };

export default function BatteryPage() {
  return <BatteryHome />;
}
