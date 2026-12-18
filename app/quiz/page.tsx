import type { Metadata } from "next";
import { QuizHome } from "./quiz-home";

export const metadata: Metadata = {
  title: "단어 퀴즈전",
  description: "뜻을 보고 4글자 사자성어를 먼저 맞히는 2~4명 실시간 타자 퀴즈.",
};

export default function QuizPage() {
  return <QuizHome />;
}
