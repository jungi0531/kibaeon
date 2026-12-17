"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { NicknameForm } from "@/components/duel/nickname-form";
import { buttonClass } from "@/components/ui";
import { useAuth } from "@/components/use-auth";
import { previewRecords } from "@/lib/auth/preview";
import type { AuthState } from "@/lib/auth/state";
import { signInWithGoogle, updateNickname } from "@/lib/auth/store";
import { formatSeconds } from "@/lib/practice";
import { fetchMyRecords } from "@/lib/records/api";
import { formatRecordDate, modeLabel, resultLabel, summarize, type RecordEntry } from "@/lib/records/stats";

const RECENT_COUNT = 20;
const shell = "mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 pt-4 pb-10 lg:max-w-6xl lg:gap-10 lg:px-8 lg:pt-12";

export function MeClient() {
  const auth = useAuth();

  return (
    <main className={shell}>
      <h1 className="text-2xl font-bold lg:text-4xl">내 기록</h1>
      {auth.status === "disabled" ? (
        <Notice title="데모 모드에서는 로그인 기능이 없어요">
          Supabase를 설정하면 구글 로그인으로 연습·대결 기록을 저장할 수 있어요. 연습과 대결은 지금도 그대로 할 수 있어요.
        </Notice>
      ) : auth.status === "loading" ? (
        <p className="text-muted">불러오는 중…</p>
      ) : auth.status === "signedOut" ? (
        <Notice title="로그인하면 기록이 저장돼요">
          구글로 로그인하면 연습과 대결 결과가 쌓이고, 최고 타수와 전적을 볼 수 있어요. 로그인하지 않아도 연습·대결은 그대로 할 수 있어요.
          <button type="button" onClick={() => void signInWithGoogle("/me")} className={buttonClass("primary", "mt-2 w-full lg:w-fit")}>
            구글로 로그인
          </button>
        </Notice>
      ) : (
        <SignedIn auth={auth} />
      )}
    </main>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border p-5 lg:max-w-2xl lg:p-8">
      <h2 className="text-lg font-bold lg:text-xl">{title}</h2>
      <div className="flex flex-col gap-2 text-sm text-muted lg:text-base">{children}</div>
      <Link href="/" className="text-sm underline underline-offset-4">
        처음으로
      </Link>
    </section>
  );
}

type Load = { status: "loading" } | { status: "ready"; records: RecordEntry[] } | { status: "error" };

const loadRecords = async (auth: Extract<AuthState, { status: "signedIn" }>): Promise<RecordEntry[]> =>
  auth.preview ? previewRecords(Date.now()) : fetchMyRecords(auth.userId);

function SignedIn({ auth }: { auth: Extract<AuthState, { status: "signedIn" }> }) {
  const [load, setLoad] = useState<Load>({ status: "loading" });

  useEffect(() => {
    let alive = true;
    loadRecords(auth).then(
      (records) => alive && setLoad({ status: "ready", records }),
      () => alive && setLoad({ status: "error" }),
    );
    return () => {
      alive = false;
    };
  }, [auth]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8">
      <div className="flex flex-col gap-6 lg:gap-8">
        {load.status === "loading" && <p className="text-muted">기록을 불러오는 중…</p>}
        {load.status === "error" && <p className="text-danger">기록을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.</p>}
        {load.status === "ready" && (
          <>
            <Summary records={load.records} />
            <RecentList records={load.records.slice(0, RECENT_COUNT)} />
          </>
        )}
      </div>
      <ProfileCard nickname={auth.nickname} email={auth.email} />
    </div>
  );
}

function Summary({ records }: { records: RecordEntry[] }) {
  const s = summarize(records);
  return (
    <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-4">
      <Stat label="최고 타수" value={s.bestWpm === null ? "—" : `${s.bestWpm}`} unit={s.bestWpm === null ? "" : "타/분"} />
      <Stat label="평균 정확도" value={s.averageAccuracy === null ? "—" : `${s.averageAccuracy}`} unit={s.averageAccuracy === null ? "" : "%"} />
      <Stat label="대결 전적" value={`${s.wins}승 ${s.losses}패`} unit={s.draws ? `${s.draws}무` : ""} />
      <Stat label="기록" value={`${s.total}`} unit={`연습 ${s.practiceCount} · 대결 ${s.duelCount}`} />
    </dl>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-border bg-surface px-4 py-3 lg:px-6 lg:py-5">
      <dt className="text-xs text-muted lg:text-sm">{label}</dt>
      <dd className="flex flex-wrap items-baseline gap-x-1">
        <span className="text-xl font-bold whitespace-nowrap tabular-nums lg:text-3xl">{value}</span>
        {unit && <span className="text-xs text-muted lg:text-sm">{unit}</span>}
      </dd>
    </div>
  );
}

function RecentList({ records }: { records: RecordEntry[] }) {
  if (records.length === 0) {
    return (
      <section className="flex flex-col gap-3 rounded-xl border border-dashed border-border p-6 text-center">
        <p className="text-muted">아직 기록이 없어요. 연습이나 대결을 해 보세요!</p>
        <div className="flex justify-center gap-2">
          <Link href="/practice" className={buttonClass("primary")}>
            혼자 연습
          </Link>
          <Link href="/duel" className={buttonClass()}>
            친구와 대결
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold lg:text-xl">최근 기록 {records.length}개</h2>

      {/* 모바일: 카드 목록 */}
      <ul className="flex flex-col gap-2 lg:hidden">
        {records.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 rounded-lg border border-border px-4 py-3">
            <div className="flex min-w-0 flex-col">
              <span className="text-sm font-medium">
                {modeLabel(r.mode)} <span className="text-muted">· {resultLabel(r)}</span>
              </span>
              <span className="text-xs text-muted">{formatRecordDate(r.createdAt)}</span>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <span className="text-base font-semibold">{r.wpm ?? "—"}</span>
              {r.wpm !== null && <span className="text-xs text-muted"> 타/분</span>}
              <div className="text-xs text-muted">{r.accuracy === null ? "—" : `${r.accuracy}%`}</div>
            </div>
          </li>
        ))}
      </ul>

      {/* 데스크톱: 표 */}
      <table className="hidden w-full border-collapse text-left lg:table">
        <thead>
          <tr className="border-b border-border text-sm text-muted">
            <th className="py-3 font-medium">날짜</th>
            <th className="py-3 font-medium">모드</th>
            <th className="py-3 text-right font-medium">타수</th>
            <th className="py-3 text-right font-medium">정확도</th>
            <th className="py-3 text-right font-medium">시간</th>
            <th className="py-3 pl-6 font-medium">결과</th>
          </tr>
        </thead>
        <tbody>
          {records.map((r) => (
            <tr key={r.id} className="border-b border-border tabular-nums">
              <td className="py-3">{formatRecordDate(r.createdAt)}</td>
              <td className="py-3">{modeLabel(r.mode)}</td>
              <td className="py-3 text-right font-semibold">{r.wpm === null ? "—" : `${r.wpm} 타/분`}</td>
              <td className="py-3 text-right">{r.accuracy === null ? "—" : `${r.accuracy}%`}</td>
              <td className="py-3 text-right text-muted">{r.timeMs === null ? "—" : formatSeconds(r.timeMs)}</td>
              <td className="py-3 pl-6">{resultLabel(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function ProfileCard({ nickname, email }: { nickname: string; email: string | null }) {
  const [message, setMessage] = useState("");
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border p-5 lg:self-start lg:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-bold">프로필</h2>
        {email && <p className="truncate text-sm text-muted">{email}</p>}
      </div>
      <NicknameForm
        key={nickname}
        initial={nickname}
        submitLabel="닉네임 저장"
        onSubmit={(next) => {
          setMessage("");
          void updateNickname(next).then((ok) => setMessage(ok ? "저장했어요." : "저장하지 못했어요. 다시 시도해 주세요."));
        }}
      />
      <p role="status" className="min-h-5 text-sm text-muted">
        {message || "대결과 연습에서 이 닉네임을 써요."}
      </p>
    </section>
  );
}
