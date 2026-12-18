"use client";

/**
 * 튜브 대전 경기 화면. 판정·계산은 lib/tube/* 의 순수 함수, 여기서는 그리기만 한다.
 * - 모바일: 위에서부터 침몰 카운트다운 → 상대 카드 한 줄 → 내 튜브 + 회복 단어 → 입력창(가상 키보드 위, 화면 위 340px 안).
 * - 데스크톱: 손그림 물결 위에 키캡 캐릭터들이 튜브 칸수만큼 높이 떠 있고, 아래에 내 회복 단어와 입력창.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { KeycapCharacter } from "@/components/character/keycap-character";
import { PlayerName } from "@/components/duel/player-name";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { characterById } from "@/lib/characters";
import { playKeySound } from "@/lib/sound";
import { isAlive, playerOf, type TubeGame, type TubePlayer } from "@/lib/tube/engine";
import { matchWord, type WordMatch } from "@/lib/tube/match";
import { hostNowOf, myCards, showLate, sinkCountdown, tubePhase } from "@/lib/tube/room";
import { opponentsOf, startCountdownSeconds, tubeChanges, tubeCharacterState, tubeNames } from "@/lib/tube/view";
import { MatchedWord, TubeCount, TubeGauge, wordCardClass } from "./parts";
import type { TubeRoom } from "./use-tube-room";
import { usePulse } from "./use-pulse";
import { useWordInput } from "./use-word-input";
import { WaterScene } from "./water-scene";

const HIT_SHOW_MS = 700;

const subscribeDesktop = (cb: () => void) => {
  const mq = window.matchMedia("(min-width: 1024px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/** lg 이상인지(경기 화면은 한 가지 배치만 그려 같은 식별자가 두 번 나오지 않게 한다) */
function useIsDesktop(): boolean {
  return useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => false,
  );
}

/** 판 상태가 바뀔 때 맞은 사람마다 +1(흔들기), 맞거나 가라앉으면 키캡 소리 */
function useTubeHits(game: TubeGame): Record<string, number> {
  const [prev, setPrev] = useState(game);
  const [hits, setHits] = useState<Record<string, number>>({});
  const [bumps, setBumps] = useState(0);
  if (game !== prev) {
    const changes = tubeChanges(prev, game);
    setPrev(game);
    const struck = [...changes.hit, ...changes.sunk];
    if (struck.length > 0) {
      const next = { ...hits };
      for (const id of struck) next[id] = (next[id] ?? 0) + 1;
      setHits(next);
      setBumps(bumps + 1);
    }
  }
  useEffect(() => {
    if (bumps > 0) playKeySound();
  }, [bumps]);
  return hits;
}

export function TubePlay({ room, now }: { room: TubeRoom; now: number }) {
  const { state } = room;
  const game = state.game;
  if (!game) return null;
  return <PlayArea room={room} game={game} now={now} />;
}

function PlayArea({ room, game, now }: { room: TubeRoom; game: TubeGame; now: number }) {
  const { state } = room;
  const meId = state.meId;
  const hostNow = hostNowOf(state, now);
  const phase = tubePhase(state, hostNow);
  const me = playerOf(game, meId);
  const out = me !== undefined && !isAlive(me);
  const canType = phase === "playing" && me !== undefined && isAlive(me);
  const cards = myCards(state);
  const { value, inputProps } = useWordInput(cards.words, room.claim, !canType);
  const names = tubeNames(game);
  const hits = useTubeHits(game);
  const desktop = useIsDesktop();
  const inputRef = useRef<HTMLInputElement>(null);
  const late = showLate(state, now);

  useEffect(() => {
    if (canType) inputRef.current?.focus();
  }, [canType]);

  const matchOf = (word: string | null): WordMatch | null => (word && canType ? matchWord(value, word) : null);
  const opponents = me ? opponentsOf(game, meId) : game.players;

  const input = (
    <div className="relative">
      <input
        ref={inputRef}
        type="text"
        data-testid="tube-input"
        aria-label="단어 입력"
        placeholder={
          phase === "countdown" ? "곧 시작해요…" : out ? "탈락했어요" : me ? "단어를 치고 Enter" : "구경 중이에요"
        }
        className="paper-field w-full px-4 py-2.5 font-sans text-plain-lg font-normal outline-none read-only:bg-bg lg:px-6 lg:py-4 lg:text-plain-2xl"
        {...inputProps}
      />
      {late && (
        <p
          role="status"
          data-testid="tube-late"
          className="pointer-events-none absolute -top-3 right-3 -rotate-2 rounded-md border-2 border-danger bg-surface px-2 py-0.5 font-hand text-lg text-danger lg:-top-5 lg:text-2xl"
        >
          한 발 늦었어요!
        </p>
      )}
    </div>
  );

  const myRow = me ? (
    out ? (
      <Spectating text="탈락했어요. 남은 대결을 지켜봐요" />
    ) : (
      <MyRow
        player={me}
        name={names.get(meId) ?? me.nickname}
        hits={hits[meId] ?? 0}
        heal={cards.heal}
        match={matchOf(cards.heal)}
        winner={game.winnerId === meId}
        countTestId={!desktop}
      />
    )
  ) : (
    <Spectating text="다음 판부터 함께해요. 지금은 구경 중이에요" />
  );

  return (
    <div className="flex flex-col gap-2 lg:gap-5">
      <SinkBar game={game} hostNow={hostNow} countingDown={phase === "countdown"} />

      {desktop ? (
        <WaterScene
          game={game}
          meId={meId}
          names={names}
          hits={hits}
          matchOf={(p) => (p.playerId === meId ? null : matchOf(p.attackWord))}
          countdown={phase === "countdown" ? startCountdownSeconds(game, hostNow) : null}
        />
      ) : (
        <ul aria-label="상대들" className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(1, opponents.length)}, minmax(0, 1fr))` }}>
          {opponents.map((p) => (
            <OpponentCard
              key={p.playerId}
              player={p}
              name={names.get(p.playerId) ?? p.nickname}
              hits={hits[p.playerId] ?? 0}
              match={matchOf(p.attackWord)}
              winner={game.winnerId === p.playerId}
            />
          ))}
        </ul>
      )}

      {desktop ? (
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-center gap-6">
          {myRow}
          {input}
        </div>
      ) : (
        <>
          {myRow}
          {input}
          {phase === "countdown" && (
            <p role="status" className="text-center font-hand text-2xl">
              {startCountdownSeconds(game, hostNow)}
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** 상단: 다음 침몰까지 남은 시간 */
function SinkBar({ game, hostNow, countingDown }: { game: TubeGame; hostNow: number; countingDown: boolean }) {
  const next = sinkCountdown(game, hostNow);
  const urgent = !countingDown && next.seconds <= 3;
  const label = countingDown
    ? `시작까지 ${startCountdownSeconds(game, hostNow)}초`
    : next.kind === "sink"
      ? `다음 침몰까지 ${next.seconds}초`
      : `끝까지 ${next.seconds}초`;
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border-2 border-border bg-surface px-3 py-1 lg:px-5 lg:py-2">
      <span className="font-hand text-lg lg:text-2xl">튜브 대전</span>
      <p
        role="timer"
        aria-live="off"
        data-testid="tube-sink-countdown"
        data-seconds={countingDown ? undefined : next.seconds}
        className={`font-sans text-plain-sm font-semibold tabular-nums lg:text-plain-lg ${urgent ? "text-danger" : ""}`}
      >
        {label}
      </p>
    </div>
  );
}

function OpponentCard({ player, name, hits, match, winner }: { player: TubePlayer; name: string; hits: number; match: WordMatch | null; winner: boolean }) {
  const hit = usePulse(hits, HIT_SHOW_MS);
  const alive = isAlive(player);
  return (
    <li className={`flex min-w-0 flex-col gap-1 rounded-lg border-2 border-border bg-surface p-1.5 ${alive ? "" : "opacity-60"}`}>
      <div className="flex min-w-0 items-center gap-1">
        <div className="w-7 shrink-0">
          <KeycapCharacter
            state={tubeCharacterState({ alive, winner, hit })}
            character={player.character}
            hits={hits}
            name={characterById(player.character).label}
          />
        </div>
        <div className="flex min-w-0 flex-col leading-tight">
          <PlayerName name={name} isMe={false} className="text-xs" />
          <span className="flex items-center gap-1 text-xs">
            <TubeCount playerId={player.playerId} tubes={player.tubes} />
            <TubeGauge tubes={player.tubes} className="max-[380px]:hidden" />
          </span>
        </div>
      </div>
      {alive && player.attackWord ? (
        <span data-testid="tube-attack-word" data-target={player.playerId} className={`text-center text-plain-base ${wordCardClass(match !== null)}`}>
          <MatchedWord word={player.attackWord} match={match} />
        </span>
      ) : (
        <span className="py-1 text-center font-hand text-base text-muted">풍덩!</span>
      )}
    </li>
  );
}

function MyRow({
  player,
  name,
  hits,
  heal,
  match,
  winner,
  countTestId,
}: {
  player: TubePlayer;
  name: string;
  hits: number;
  heal: string | null;
  match: WordMatch | null;
  winner: boolean;
  /** 데스크톱은 물 위 이름표에 이미 내 튜브 숫자가 있다 */
  countTestId: boolean;
}) {
  const hit = usePulse(hits, HIT_SHOW_MS);
  return (
    <div className="flex items-center gap-2 rounded-lg border-2 border-fg bg-surface px-2 py-1.5 lg:gap-4 lg:px-4 lg:py-3">
      <div className="w-8 shrink-0 lg:hidden">
        <KeycapCharacter state={tubeCharacterState({ alive: true, winner, hit })} character={player.character} hits={hits} name={characterById(player.character).label} />
      </div>
      <div className="flex min-w-0 flex-col leading-tight">
        <PlayerName name={name} isMe className="text-xs lg:text-sm" />
        <span className="flex items-center gap-1.5 text-sm lg:text-lg">
          <TubeCount playerId={player.playerId} tubes={player.tubes} testId={countTestId} />
          <TubeGauge tubes={player.tubes} />
        </span>
      </div>
      <div className="ml-auto flex min-w-0 flex-col items-end gap-0.5">
        <span className="text-[11px] text-muted lg:text-sm">회복 단어</span>
        {heal && (
          <span data-testid="tube-heal-word" className={`text-plain-base lg:text-plain-2xl ${wordCardClass(match !== null)}`}>
            <MatchedWord word={heal} match={match} />
          </span>
        )}
      </div>
    </div>
  );
}

function Spectating({ text }: { text: string }) {
  return (
    <SketchPanel as="div" tone="dashed" double={false} data-testid="tube-spectating" className="px-3 py-2 text-center text-sm text-muted lg:py-4 lg:text-base">
      {text}
    </SketchPanel>
  );
}
