"use client";

/**
 * 데스크톱 경기 장면: 손그림 물결 위에 키캡 캐릭터들이 튜브를 끼고 떠 있다.
 * - 튜브 칸이 많을수록 높이 뜬다(lib/tube/view.ts 의 floatLevel). 맞으면 흔들리고, 탈락하면 물 아래로 풍덩 가라앉는다.
 * - 이름·튜브 칸·공격 단어는 위쪽 고정 줄에(움직이지 않아 읽기 쉽다).
 * - 둥실거림은 CSS(animate-bob)라 움직임 줄이기 설정에서 꺼지고, 높이 변화도 바로 그 자리로.
 */
import { motion, useReducedMotion } from "motion/react";
import { KeycapCharacter } from "@/components/character/keycap-character";
import { PlayerName } from "@/components/duel/player-name";
import { characterById } from "@/lib/characters";
import { isAlive, type TubeGame, type TubePlayer } from "@/lib/tube/engine";
import type { WordMatch } from "@/lib/tube/match";
import { floatLevel, tubeCharacterState } from "@/lib/tube/view";
import { waveFillPath, wavePath } from "@/lib/tube/wave";
import { MatchedWord, TubeCount, TubeGauge, WaveLine, wordCardClass } from "./parts";
import { usePulse } from "./use-pulse";

const SPRING = { type: "spring", stiffness: 90, damping: 14 } as const;
const SINK = { duration: 1.1, ease: [0.5, 0, 0.75, 0] } as const;
const JUMP = { duration: 0 } as const;

/** 물 높이(장면 바닥에서) · 1칸일 때 튜브가 물에 걸치는 바닥 위치 · 칸에 따라 더 뜨는 높이 · 가라앉은 위치(px) */
const WATER = 96;
const BASE = 72;
const LIFT = 100;
const SUNK = -150;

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
      <div className="relative h-[290px]">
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
          <div role="status" aria-live="assertive" className="absolute inset-0 z-30 flex items-center justify-center font-hand text-9xl font-bold tabular-nums">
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
  return (
    <div className="relative">
      <motion.div
        className="absolute left-1/2 w-[88px] -translate-x-1/2"
        initial={false}
        animate={{ bottom, opacity: alive ? 1 : 0.45 }}
        transition={reduced ? JUMP : alive ? SPRING : SINK}
      >
        <div className={alive ? "animate-bob" : ""}>
          <KeycapCharacter state={tubeCharacterState({ alive, winner, hit })} character={player.character} hits={hits} name={name} />
          <TubeRing />
        </div>
      </motion.div>
    </div>
  );
}

/** 구명 튜브(손그림): 미색 바탕에 위험 색 줄무늬 네 칸 */
function TubeRing() {
  return (
    <svg viewBox="0 0 120 40" className="absolute bottom-[14px] left-1/2 w-[120px] -translate-x-1/2 overflow-visible" aria-hidden focusable="false">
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
