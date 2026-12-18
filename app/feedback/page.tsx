import type { Metadata } from "next";
import { pageFromParam } from "@/lib/feedback/feedback";
import { FeedbackClient } from "./feedback-client";

export const metadata: Metadata = {
  title: "피드백",
  alternates: { canonical: "/feedback" },
  description: "키배온을 쓰면서 불편했던 점이나 바라는 점을 알려 주세요.",
};

export default async function FeedbackPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { from } = await searchParams;
  return <FeedbackClient from={pageFromParam(from)} />;
}
