import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { DuelHeader } from "@/components/duel/page-header";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";

export const metadata: Metadata = {
  title: "개인정보 안내",
  alternates: { canonical: "/privacy" },
  description: "키배온이 어떤 정보를 왜 모으고 어디에 두는지 짧게 적었어요.",
};

const UPDATED = "2026-12-17";

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className={`${titleClass} text-2xl lg:text-3xl`}>{title}</h2>
      <div className="flex flex-col gap-2 text-[15px] leading-relaxed lg:text-base">{children}</div>
    </section>
  );
}

const list = "flex list-disc flex-col gap-1.5 pl-5 marker:text-muted";

export default function PrivacyPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 pt-6 pb-10 lg:max-w-3xl lg:gap-6 lg:px-8 lg:pt-10">
      <DuelHeader title="개인정보 안내" demoNote={false} />
      <SketchPanel className="flex flex-col gap-7 p-5 lg:gap-8 lg:p-10">
        <p className="text-[15px] leading-relaxed lg:text-base">
          키배온은 로그인 없이도 쓸 수 있어요. 게스트는 닉네임만 정하면 연습·대결·초대 링크 입장을 모두 할 수 있어요. 아래는 키배온이
          어떤 정보를 왜 모으고 어디에 두는지 짧게 적은 거예요.
        </p>

        <Part title="모으는 것">
          <ul className={list}>
            <li>
              <b>구글 로그인을 했다면</b>: 구글 계정 식별자(계정 id)와 이메일. 로그인을 확인하는 데만 쓰고, 로그인 서비스(Supabase Auth)에
              저장돼요.
            </li>
            <li>
              구글 이름과 프로필 사진은 로그인 과정에서 기본으로 함께 전달되지만, 키배온은 이걸 쓰거나 화면에 보여 주지 않아요. 다만 로그인
              서비스의 로그인 기록에는 남을 수 있어요.
            </li>
            <li>직접 정한 닉네임, 고른 캐릭터.</li>
            <li>연습·대결 기록: 타수, 정확도, 걸린 시간, 승패.</li>
            <li>
              <b>피드백을 보냈다면</b>: 적은 내용, 남긴 연락처(선택), 보낸 페이지, 브라우저 정보.
            </li>
          </ul>
        </Part>

        <Part title="브라우저에만 두는 것">
          <p>게스트 닉네임, 캐릭터, 소리 설정은 내 브라우저(localStorage)에만 저장돼요. 서버로 보내지 않아요.</p>
        </Part>

        <Part title="왜 쓰나요">
          <ul className={list}>
            <li>로그인을 유지하려고</li>
            <li>내 기록을 보여 주려고</li>
            <li>보내 준 의견을 확인하려고</li>
          </ul>
        </Part>

        <Part title="어디에 두나요">
          <p>
            데이터는 Supabase(서울 리전)에 저장되고, 사이트는 Vercel 에서 호스팅해요. 방문 통계는 Vercel Analytics 로 쿠키 없이 익명으로
            모아서 봐요.
          </p>
          <p>
            사이트에서 오류가 나면 오류 내용(오류 메시지, 페이지 주소, 브라우저 종류)을 Sentry(미국 서버)로 보내 문제를 찾아 고쳐요.
            이때 구글 이름·이메일·프로필 사진은 보내지 않아요.
          </p>
        </Part>

        <Part title="얼마나 두나요">
          <p>계정을 지우거나 삭제를 요청할 때까지 보관해요.</p>
        </Part>

        <Part title="지워 달라고 하려면">
          <p>
            <Link href="/feedback" className="underline underline-offset-4 hover:text-muted">
              피드백 페이지
            </Link>
            로 요청해 주세요. 확인한 뒤 지울게요. 연락처를 남기면 처리 결과를 알려 드릴 수 있어요.
          </p>
        </Part>

        <p className="text-sm text-muted">마지막으로 고친 날: {UPDATED}</p>
      </SketchPanel>
    </main>
  );
}
