/** 시리즈 점수판: 두 사람 이름·점수와 판마다 승·패·무 표시. 경기 중·판 사이·결과에서 같이 쓴다 */
import type { RoundMark } from "@/lib/duel/series";
import { seriesLabel } from "@/lib/duel/series";
import type { ScoreSide } from "@/lib/duel/view";
import { PlayerName } from "./player-name";

const MARK_LABEL: Record<RoundMark, string> = { win: "이김", lose: "짐", draw: "비김" };

/** 손으로 칠한 동그라미(이김), 빈 동그라미(짐), 짧은 줄(비김) */
function Mark({ mark }: { mark: RoundMark }) {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 lg:h-4 lg:w-4" aria-hidden>
      {mark === "draw" ? (
        <path d="M3 8.4 C6 7.6 10 8.6 13 7.8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      ) : (
        <path
          d="M8 2.2 C11.6 2 14 4.6 13.8 8.2 C13.6 11.6 11 14 7.8 13.8 C4.4 13.6 2 11.2 2.2 7.8 C2.4 4.6 4.8 2.4 8.4 2.4"
          className={mark === "win" ? "fill-accent" : "fill-none"}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

function Marks({ marks, align }: { marks: RoundMark[]; align: "start" | "end" }) {
  if (marks.length === 0) return null;
  return (
    <span className={`flex gap-1 ${align === "end" ? "justify-end" : ""}`} aria-label={`판별 결과: ${marks.map((m) => MARK_LABEL[m]).join(", ")}`}>
      {marks.map((m, i) => (
        <Mark key={i} mark={m} />
      ))}
    </span>
  );
}

/**
 * caption: 점수 위 문구(view.scoreCaption — 경기 중 "N라운드", 판 사이 "지금 점수", 끝나면 "최종 점수").
 * dense: 모바일(lg 미만)에서는 "N라운드 · 1 : 0 · 3판 2선승" 한 줄로(경기 중 입력창을 키보드 위에 두려고). 이름은 트랙에 있다
 */
export function ScoreBoard({
  sides,
  caption,
  compact = false,
  dense = false,
}: {
  sides: ScoreSide[];
  caption: string;
  compact?: boolean;
  dense?: boolean;
}) {
  const [me, opp] = sides;
  if (!me) return null;
  const label = `점수 ${me.name} (나) ${me.wins}, ${opp?.name ?? "상대"} ${opp?.wins ?? 0}`;
  return (
    <div className="flex flex-col gap-1">
      {dense && (
        <p className="flex items-baseline justify-between gap-2 text-xs text-muted lg:hidden">
          <span>{caption}</span>
          <span className="font-hand text-2xl leading-none font-bold text-fg tabular-nums" aria-label={label}>
            {me.wins} : {opp?.wins ?? 0}
          </span>
          <span>{seriesLabel()}</span>
        </p>
      )}
      <p className={`items-baseline justify-between gap-2 text-xs text-muted lg:text-sm ${dense ? "hidden lg:flex" : "flex"}`}>
        <span>{caption}</span>
        <span>{seriesLabel()}</span>
      </p>
      <div
        className={`grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 lg:gap-3 ${dense ? "hidden lg:grid" : "grid"}`}
        aria-label={label}
      >
        <div className="flex min-w-0 flex-col gap-1">
          <PlayerName name={me.name} isMe className="text-sm font-semibold lg:text-base" />
          {!compact && <Marks marks={me.marks} align="start" />}
        </div>
        <span className={`font-hand font-bold tabular-nums ${compact ? "text-3xl" : "text-4xl lg:text-5xl"}`} aria-hidden>
          {me.wins} : {opp?.wins ?? 0}
        </span>
        <div className="flex min-w-0 flex-col items-end gap-1">
          <PlayerName name={opp?.name ?? "상대"} isMe={false} className="justify-end text-sm font-semibold lg:text-base" />
          {!compact && opp && <Marks marks={opp.marks} align="end" />}
        </div>
      </div>
    </div>
  );
}
