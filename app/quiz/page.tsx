import type { Metadata } from "next";
import { QUIZ_META_DESCRIPTION } from "@/lib/quiz/view";
import { QuizHome } from "./quiz-home";

export const metadata: Metadata = {
  title: "단어 퀴즈전",
  description: QUIZ_META_DESCRIPTION,
};

export default function QuizPage() {
  return <QuizHome />;
}
