import type { Metadata } from "next";
import { getSentence, randomSentence } from "@/lib/sentences";
import { PracticeClient } from "./practice-client";

export const metadata: Metadata = { title: "혼자 연습", alternates: { canonical: "/practice" } };

export default async function PracticePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { s } = await searchParams;
  const requested = Number(Array.isArray(s) ? s[0] : s);
  const sentence = getSentence(requested) ?? randomSentence();
  return <PracticeClient initialSentenceId={sentence.id} />;
}
