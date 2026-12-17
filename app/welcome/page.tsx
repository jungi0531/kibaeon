import type { Metadata } from "next";
import { welcomeReturnPath } from "@/lib/auth/welcome";
import { WelcomeClient } from "./welcome-client";

export const metadata: Metadata = { title: "닉네임 정하기 · 키배온" };

export default async function WelcomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { next } = await searchParams;
  return <WelcomeClient next={welcomeReturnPath(typeof next === "string" ? next : null)} />;
}
