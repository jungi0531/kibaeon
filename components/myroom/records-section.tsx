"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Keycap, KeycapLink } from "@/components/paper/keycap";
import { SketchPanel, SketchRule } from "@/components/paper/sketch-panel";
import { GoogleIcon, PencilIcon } from "@/components/paper/icons";
import { cellClass, focus, titleClass } from "@/components/ui";
import { useAuth } from "@/components/use-auth";
import type { AuthState, SignedInState } from "@/lib/auth/state";
import { signInWithGoogle } from "@/lib/auth/store";
import { formatSeconds } from "@/lib/practice";
import { loadMyRecords } from "@/lib/records/load";
import { isPlausibleResult } from "@/lib/records/plausible";
import { formatRecordDate, modeLabel, resultLabel, summarize, type RecordEntry } from "@/lib/records/stats";
import { MyRoomSection } from "./section";

const RECENT_COUNT = 20;

/** 내 기록 탭: 로그인 상태를 읽어 그리기만 하는 RecordsView 에 넘긴다 */
export function RecordsSection() {
  const auth = useAuth();
  return <RecordsView auth={auth} />;
}

/**
 * 내 기록: 로그인 → 요약 + 최근 기록, 로그아웃 → 로그인 안내(벽 아님), 데모 → 안내.
 * 아래에는 오늘의 필사(출석 도장판·필사 보관함)로 가는 길.
 */
export function RecordsView({ auth }: { auth: AuthState }) {
  return (
    <>
      <MyRoomSection id="myroom-records" title="내 기록">
        {auth.status === "disabled" ? (
          <Notice title="데모 모드에서는 로그인 기능이 없어요">
            Supabase를 설정하면 구글 로그인으로 연습·대결 기록을 저장할 수 있어요. 연습과 대결은 지금도 그대로 할 수 있어요.
          </Notice>
        ) : auth.status === "loading" ? (
          <p className="text-muted">불러오는 중…</p>
        ) : auth.status === "signedOut" ? (
          <SignInInvite />
        ) : (
          <SignedInRecords auth={auth} />
        )}
      </MyRoomSection>
      <DailyLink />
    </>
  );
}

/** 비로그인 안내: 로그인은 골라서 하는 것이라 연습·대결로 가는 길도 함께 둔다 */
function SignInInvite() {
  return (
    <div className="flex flex-col items-center gap-4 rounded-lg border-2 border-dashed border-border px-4 py-8 text-center lg:py-10">
      <div className="flex flex-col gap-1">
        <p className="font-semibold lg:text-lg">로그인하면 전적과 기록을 볼 수 있어요</p>
        <p className="text-sm text-muted lg:text-base">최고 타수·평균 정확도·대결 전적을 모아서 보여 드려요.</p>
      </div>
      <Keycap variant="primary" size="lg" onClick={() => void signInWithGoogle("/me?tab=records")} className="w-full sm:w-fit">
        <GoogleIcon className="h-4 w-4" />
        구글로 로그인
      </Keycap>
      <p className="text-sm text-muted">
        로그인하지 않아도{" "}
        <Link href="/practice" className={inlineLinkClass}>
          혼자 연습
        </Link>
        과{" "}
        <Link href="/duel" className={inlineLinkClass}>
          친구와 대결
        </Link>
        은 그대로 할 수 있어요.
      </p>
    </div>
  );
}

const inlineLinkClass = `rounded-sm text-fg underline decoration-border decoration-2 underline-offset-4 hover:decoration-fg ${focus}`;

/** 오늘의 필사로 가는 작은 칸 */
function DailyLink() {
  return (
    <SketchPanel
      tone="soft"
      aria-labelledby="myroom-daily"
      className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-6 lg:px-8"
    >
      <div className="flex flex-col gap-0.5">
        <h2 id="myroom-daily" className={`${titleClass} text-xl lg:text-2xl`}>
          오늘의 필사
        </h2>
        <p className="text-sm text-muted">출석 도장판과 필사 보관함은 오늘의 필사에서 볼 수 있어요.</p>
      </div>
      <KeycapLink href="/daily" size="sm" className="shrink-0 gap-2">
        <PencilIcon className="h-4 w-4" />
        오늘의 필사 가기
      </KeycapLink>
    </SketchPanel>
  );
}

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="font-semibold">{title}</p>
      <div className="flex flex-col gap-2 text-sm text-muted lg:text-base">{children}</div>
    </div>
  );
}

type Load = { status: "loading" } | { status: "ready"; records: RecordEntry[] } | { status: "error" };

function SignedInRecords({ auth }: { auth: SignedInState }) {
  const [load, setLoad] = useState<Load>({ status: "loading" });

  useEffect(() => {
    let alive = true;
    loadMyRecords(auth).then(
      (records) => alive && setLoad({ status: "ready", records }),
      () => alive && setLoad({ status: "error" }),
    );
    return () => {
      alive = false;
    };
  }, [auth]);

  if (load.status === "loading") return <p className="text-muted">기록을 불러오는 중…</p>;
  if (load.status === "error") return <p className="text-danger">기록을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.</p>;
  return (
    <div className="flex flex-col gap-6">
      <Summary records={load.records} />
      <RecentList records={load.records.filter((r) => isPlausibleResult(r.wpm, r.timeMs)).slice(0, RECENT_COUNT)} />
    </div>
  );
}

function Summary({ records }: { records: RecordEntry[] }) {
  const s = summarize(records);
  return (
    <dl className="grid grid-cols-2 gap-2 md:grid-cols-4 lg:gap-3">
      <Stat label="최고 타수" value={s.bestWpm === null ? "—" : `${s.bestWpm}`} unit={s.bestWpm === null ? "" : "타/분"} />
      <Stat label="평균 정확도" value={s.averageAccuracy === null ? "—" : `${s.averageAccuracy}`} unit={s.averageAccuracy === null ? "" : "%"} />
      <Stat label="대결 전적" value={`${s.wins}승 ${s.losses}패`} unit={s.draws ? `${s.draws}무` : ""} />
      <Stat label="기록" value={`${s.total}`} unit={`연습 ${s.practiceCount} · 대결 ${s.duelCount}`} />
    </dl>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className={`flex flex-col gap-1 px-4 py-3 lg:px-5 lg:py-4 ${cellClass}`}>
      <dt className="text-xs text-muted lg:text-sm">{label}</dt>
      <dd className="flex flex-wrap items-baseline gap-x-1">
        <span className="text-xl font-bold whitespace-nowrap tabular-nums lg:text-2xl">{value}</span>
        {unit && <span className="text-xs text-muted lg:text-sm">{unit}</span>}
      </dd>
    </div>
  );
}

function RecentList({ records }: { records: RecordEntry[] }) {
  if (records.length === 0) {
    return (
      <div className="flex flex-col gap-3 rounded-lg border-2 border-dashed border-border p-6 text-center">
        <p className="text-muted">아직 기록이 없어요. 연습이나 대결을 해 보세요!</p>
        <div className="flex justify-center gap-2">
          <KeycapLink href="/practice" variant="primary">
            혼자 연습
          </KeycapLink>
          <KeycapLink href="/duel">친구와 대결</KeycapLink>
        </div>
      </div>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <h3 className={`${titleClass} text-xl lg:text-2xl`}>최근 기록 {records.length}개</h3>
      <SketchRule />

      {/* 모바일: 카드 목록 */}
      <ul className="flex flex-col gap-2 lg:hidden">
        {records.map((r) => (
          <li key={r.id} className={`flex items-center justify-between gap-3 px-4 py-3 ${cellClass}`}>
            <div className="flex min-w-0 flex-col">
              <span className="text-sm">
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
          <tr className="border-b-2 border-fg text-sm text-muted">
            <th className="py-3">날짜</th>
            <th className="py-3">모드</th>
            <th className="py-3 text-right">타수</th>
            <th className="py-3 text-right">정확도</th>
            <th className="py-3 text-right">시간</th>
            <th className="py-3 pl-6">결과</th>
          </tr>
        </thead>
        <tbody>
          {records.map((r) => (
            <tr key={r.id} className="border-b border-dashed border-border tabular-nums">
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
