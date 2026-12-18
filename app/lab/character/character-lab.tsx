"use client";

import { useEffect, useReducer, useRef } from "react";
import { KeycapCharacter } from "@/components/character/keycap-character";
import { DuelHeader } from "@/components/duel/page-header";
import { Keycap } from "@/components/paper/keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { textFieldClass, titleClass } from "@/components/ui";
import { HIT_MS, INITIAL_LAB_STATE, labButtonHighlight, labReducer, TYPING_IDLE_MS, type SteadyState } from "@/lib/character/lab-state";
import type { CharacterState } from "@/lib/character/pose";

const STATE_BUTTONS: ReadonlyArray<{ state: SteadyState; label: string }> = [
  { state: "idle", label: "기본" },
  { state: "typing", label: "타이핑" },
  { state: "win", label: "승리" },
  { state: "lose", label: "패배" },
];

const NOW_LABEL: Record<CharacterState, string> = {
  idle: "가만히 숨 쉬고 있어요",
  typing: "열심히 타자 치는 중이에요",
  hit: "아야! 어질어질해요",
  win: "이겼어요! 신나요",
  lose: "졌어요… 눈물이 나요",
};

type Timer = ReturnType<typeof setTimeout>;

/** 타이머 하나를 다시 걸 때마다 앞의 것을 지운다 */
function useRestartableTimer() {
  const timer = useRef<Timer | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return (ms: number, fn: () => void) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(fn, ms);
  };
}

export function CharacterLab() {
  const [lab, dispatch] = useReducer(labReducer, INITIAL_LAB_STATE);
  const highlight = labButtonHighlight(lab);
  const typingTimer = useRestartableTimer();
  const hitTimer = useRestartableTimer();

  // 한글 IME 조합 중에도 input 이벤트마다 한 번씩 반응한다(keydown 의 key 는 보지 않는다)
  const onInput = () => {
    dispatch({ type: "keystroke" });
    typingTimer(TYPING_IDLE_MS, () => dispatch({ type: "typingIdle" }));
  };

  const onHit = () => {
    dispatch({ type: "hit" });
    hitTimer(HIT_MS, () => dispatch({ type: "hitDone" }));
  };

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pt-6 pb-10 lg:max-w-6xl lg:gap-6 lg:px-8 lg:pt-10">
      <DuelHeader title="캐릭터 실험실" demoNote={false} />

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <SketchPanel className="flex flex-col items-center gap-2 p-4 lg:sticky lg:top-6 lg:p-8">
          {/* 모바일은 가상 키보드가 올라와도 캐릭터와 입력창이 같이 보이게 높이를 줄인다 */}
          <div className="w-full max-w-[min(300px,38dvh)] lg:max-w-[540px]">
            <KeycapCharacter state={lab.state} keystrokes={lab.keystrokes} hits={lab.hits} />
          </div>
          <p aria-live="polite" className="font-hand text-xl font-bold text-muted lg:text-2xl">
            {NOW_LABEL[lab.state]}
          </p>
        </SketchPanel>

        <SketchPanel className="flex flex-col gap-5 p-4 lg:gap-6 lg:p-8">
          <div className="flex flex-col gap-2">
            <label htmlFor="lab-typing" className={`${titleClass} text-2xl lg:text-3xl`}>
              타자 반응
            </label>
            <input
              id="lab-typing"
              type="text"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="done"
              placeholder="여기에 타자를 쳐 보세요"
              onChange={onInput}
              className={textFieldClass}
            />
            <p className="text-sm text-muted">글자를 칠 때마다 양손으로 번갈아 두드려요. 1초 쉬면 다시 가만히 있어요.</p>
          </div>

          <div className="flex flex-col gap-2">
            <h2 className={`${titleClass} text-2xl lg:text-3xl`}>상태 바꾸기</h2>
            <div role="group" aria-label="캐릭터 상태" className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2 lg:gap-3">
              {STATE_BUTTONS.map(({ state, label }) => {
                const on = highlight === state;
                return (
                  <Keycap
                    key={state}
                    size="md"
                    variant={on ? "primary" : "default"}
                    aria-pressed={on}
                    onClick={() => dispatch({ type: "select", state })}
                    className="w-full font-medium"
                  >
                    {label}
                  </Keycap>
                );
              })}
            </div>
            <Keycap
              size="md"
              variant={highlight === "hit" ? "primary" : "default"}
              aria-pressed={highlight === "hit"}
              onClick={onHit}
              className="mt-1 w-full font-medium"
            >
              맞기
            </Keycap>
          </div>

          <p className="rounded-md border-2 border-dashed border-border px-3 py-2 text-sm text-muted">
            시제품이에요. 움직임을 맞춰 보는 중이라 실제 게임 화면에는 아직 안 나와요. 기기에서 &lsquo;동작 줄이기&rsquo;를 켜면 움직이지 않고
            자세만 바뀌어요.
          </p>
        </SketchPanel>
      </div>
    </main>
  );
}
