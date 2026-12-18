"use client";

/**
 * 데스크톱 경기 장면: 손그림 물결 위에 키캡 캐릭터들이 튜브를 끼고 떠 있다.
 * - 튜브 칸 수만큼 튜브가 층층이 쌓이고, 칸이 많을수록 높이 뜬다(lib/tube/view.ts 의 floatLevel). 맨 아래 튜브는 늘 물에 걸친다.
 *   맞으면 흔들리고, 탈락하면 물 아래로 풍덩 가라앉는다.
 * - 시작 카운트다운은 장면 위쪽 가운데 배지(캐릭터·튜브·물결 위를 덮지 않는다. 카운트다운 동안은 모두 시작 칸이라 낮게 떠 있다).
 * - 이름·튜브 칸·공격 단어는 위쪽 고정 줄에(움직이지 않아 읽기 쉽다).
 * - 둥실거림은 CSS(animate-bob)라 움직임 줄이기 설정에서 꺼지고, 높이 변화도 바로 그 자리로.
 */
import { motion, useReducedMotion } from "motion/react";
import { KeycapCharacter } from "@/components/character/keycap-character";
import { PlayerName } from "@/components/duel/player-name";
import { characterById } from "@/lib/characters";
import { WIN_TUBES, isAlive, type TubeGame, type TubePlayer } from "@/lib/tube/engine";
import type { WordMatch } from "@/lib/tube/match";
import { floatLevel, tubeCharacterState } from "@/lib/tube/view";
import { waveFillPath, wavePath } from "@/lib/tube/wave";
import { MatchedWord, TubeCount, TubeGauge, WaveLine, wordCardClass } from "./parts";
import { usePulse } from "./use-pulse";

const SPRING = { type: "spring", stiffness: 90, damping: 14 } as const;
const SINK = { duration: 1.1, ease: [0.5, 0, 0.75, 0] } as const;
const JUMP = { duration: 0 } as const;

/** 물 높이(장면 바닥에서, px) */
const WATER = 96;
/** 튜브 한 칸의 두께: 한 칸마다 이만큼 더 뜨고, 쌓인 튜브 사이 간격도 같다 */
const TUBE_STEP = 18;
/** 캐릭터 상자 바닥에서 맨 위 튜브 바닥까지 */
const RING_TOP = 18;
/** 0칸일 때 캐릭터 바닥 위치. 맨 아래 튜브 바닥이 늘 BASE + TUBE_STEP + RING_TOP(= 84, 물 높이 바로 아래)에 온다 */
const BASE = 48;
/** 1칸 → 8칸 사이 높이차 */
const LIFT = WIN_TUBES * TUBE_STEP;
/** 탈락해 가라앉은 위치 */
const SUNK = -170;

export function WaterScene({
  game,
  meId,
  names,
  hits,
  matchOf,
  countdown,
}: {
  game: TubeGame;
  meId: string;
  names: ReadonlyMap<string, string>;
  hits: Readonly<Record<string, number>>;
  matchOf: (p: TubePlayer) => WordMatch | null;
  countdown: number | null;
}) {
  const players = [...game.players].sort((a, b) => a.order - b.order);
  const cols = { gridTemplateColumns: `repeat(${players.length}, minmax(0, 1fr))` };

  return (
    <section aria-label="물 위의 튜브들" className="relative overflow-hidden rounded-xl border-2 border-fg bg-surface">
      {/* 이름·튜브·공격 단어 */}
      <ul className="relative z-20 grid gap-4 px-6 pt-4" style={cols}>
        {players.map((p) => (
          <Label key={p.playerId} player={p} name={names.get(p.playerId) ?? p.nickname} isMe={p.playerId === meId} match={matchOf(p)} />
        ))}
      </ul>

      {/* 물과 캐릭터 */}
      <div className="relative h-[330px]">
        <WaveLine seed={3} className="absolute inset-x-0 h-4 w-full text-muted opacity-60" style={{ bottom: WATER + 26 }} />
        <div aria-hidden className="absolute inset-0 grid px-6" style={cols}>
          {players.map((p) => (
            <Floater
              key={p.playerId}
              player={p}
              hits={hits[p.playerId] ?? 0}
              winner={game.winnerId === p.playerId}
              name={characterById(p.character).label}
            />
          ))}
        </div>
        <Water />
        {countdown !== null && (
          <div
            role="status"
            aria-live="assertive"
            data-testid="tube-start-countdown"
            className="absolute left-1/2 top-2 z-30 -translate-x-1/2 rounded-full border-2 border-fg bg-surface/85 px-6 font-hand text-4xl font-bold leading-tight tabular-nums"
          >
            {countdown > 0 ? countdown : "시작!"}
          </div>
        )}
      </div>
    </section>
  );
}

function Label({ player, name, isMe, match }: { player: TubePlayer; name: string; isMe: boolean; match: WordMatch | null }) {
  const alive = isAlive(player);
  return (
    <li className={`flex min-w-0 flex-col items-center gap-1.5 text-center ${alive ? "" : "opacity-60"}`}>
      <PlayerName name={name} isMe={isMe} className="justify-center text-base" />
      <span className="flex items-center gap-2 text-lg">
        <TubeCount playerId={player.playerId} tubes={player.tubes} />
        <TubeGauge tubes={player.tubes} />
      </span>
      {!alive ? (
        <span className="font-hand text-2xl text-muted">풍덩!</span>
      ) : isMe ? (
        <span className="text-sm text-muted">내 튜브</span>
      ) : player.attackWord ? (
        <span data-testid="tube-attack-word" data-target={player.playerId} className={`text-plain-2xl ${wordCardClass(match !== null)}`}>
          <MatchedWord word={player.attackWord} match={match} />
        </span>
      ) : null}
    </li>
  );
}

function Floater({ player, hits, winner, name }: { player: TubePlayer; hits: number; winner: boolean; name: string }) {
  const reduced = useReducedMotion() ?? false;
  const hit = usePulse(hits, 700);
  const alive = isAlive(player);
  const bottom = alive ? BASE + floatLevel(player.tubes) * LIFT : SUNK;
  const rings = alive ? Math.min(player.tubes, WIN_TUBES) : 0;
  return (
    <div className="relative">
      <motion.div
        className="absolute left-1/2 w-[112px] -translate-x-1/2"
        initial={false}
        animate={{ bottom, opacity: alive ? 1 : 0.45 }}
        transition={reduced ? JUMP : alive ? SPRING : SINK}
      >
        <div className={alive ? "animate-bob" : ""}>
          <KeycapCharacter state={tubeCharacterState({ alive, winner, hit })} character={player.character} hits={hits} name={name} />
          {/* 아래 튜브부터 그려 위 튜브가 앞에 오게 */}
          {Array.from({ length: rings }, (_, k) => rings - 1 - k).map((i) => (
            <TubeRing key={i} index={i} />
          ))}
        </div>
      </motion.div>
    </div>
  );
}

/** 구명 튜브(손그림): 미색 바탕에 위험 색 줄무늬 네 칸. index 0 이 맨 위, 아래로 TUBE_STEP 씩 쌓인다(손으로 쌓은 듯 조금씩 어긋나게) */
function TubeRing({ index }: { index: number }) {
  const nudge = index % 2 === 0 ? 0 : index % 4 === 1 ? 3 : -3;
  return (
    <svg
      data-testid="tube-ring"
      viewBox="0 0 120 40"
      className="absolute left-1/2 w-[152px] overflow-visible"
      style={{ bottom: RING_TOP - index * TUBE_STEP, transform: `translateX(calc(-50% + ${nudge}px))` }}
      aria-hidden
      focusable="false"
    >
      <ellipse cx="60" cy="20" rx="56" ry="15" className="fill-surface stroke-fg" strokeWidth="2.4" />
      <ellipse
        cx="60"
        cy="20"
        rx="56"
        ry="15"
        fill="none"
        className="stroke-danger"
        strokeWidth="9"
        strokeDasharray="18 30"
        strokeDashoffset={index * 11}
        opacity="0.8"
      />
      <ellipse cx="60" cy="18" rx="34" ry="6" className="fill-bg stroke-fg" strokeWidth="1.6" />
      <path d="M8 22 C30 37 90 37 112 22" fill="none" className="stroke-fg" strokeWidth="1.2" opacity="0.4" />
    </svg>
  );
}

/** 앞쪽 물: 미색으로 채워 캐릭터 아랫도리를 가리고, 연필 물결 몇 줄 */
function Water() {
  return (
    <div aria-hidden className="absolute inset-x-0 bottom-0 z-10" style={{ height: WATER + 12 }}>
      <svg viewBox="0 0 400 24" preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-6 w-full overflow-visible">
        <path d={waveFillPath(1)} className="fill-bg" />
        <path d={wavePath(1)} fill="none" className="stroke-fg" strokeWidth="2.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="absolute inset-x-0 top-6 bottom-0 bg-bg" />
      <WaveLine seed={5} className="absolute inset-x-8 top-10 h-3 text-muted opacity-70" />
      <WaveLine seed={8} className="absolute inset-x-16 top-[4.5rem] h-3 text-muted opacity-50" />
    </div>
  );
}
