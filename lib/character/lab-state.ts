/** /lab/character 미리보기 상태 (순수 리듀서). 타이머는 화면이 걸고, 늦게 온 이벤트는 무시한다 */
import type { CharacterState } from "./pose";

export type SteadyState = Exclude<CharacterState, "hit">;

export interface LabState {
  state: CharacterState;
  /** 맞음이 끝나면 돌아갈 상태 */
  resumeTo: SteadyState;
  keystrokes: number;
  /** 맞은 횟수. 맞는 중에 또 맞으면 늘어나서 흔들림을 다시 시작한다 */
  hits: number;
}

export type LabEvent =
  | { type: "select"; state: SteadyState }
  | { type: "keystroke" }
  | { type: "typingIdle" }
  | { type: "hit" }
  | { type: "hitDone" };

/** 마지막 입력 뒤 이만큼 조용하면 기본으로 */
export const TYPING_IDLE_MS = 1000;
/** 맞음 반응 길이 */
export const HIT_MS = 1200;

export const INITIAL_LAB_STATE: LabState = { state: "idle", resumeTo: "idle", keystrokes: 0, hits: 0 };

export const labReducer = (s: LabState, e: LabEvent): LabState => {
  switch (e.type) {
    case "select":
      return { ...s, state: e.state, resumeTo: e.state };
    case "keystroke":
      return s.state === "hit"
        ? { ...s, resumeTo: "typing", keystrokes: s.keystrokes + 1 }
        : { ...s, state: "typing", resumeTo: "typing", keystrokes: s.keystrokes + 1 };
    case "typingIdle":
      if (s.state === "typing") return { ...s, state: "idle", resumeTo: "idle" };
      if (s.state === "hit" && s.resumeTo === "typing") return { ...s, resumeTo: "idle" };
      return s;
    case "hit":
      return s.state === "hit"
        ? { ...s, hits: s.hits + 1 }
        : { ...s, state: "hit", resumeTo: s.state, hits: s.hits + 1 };
    case "hitDone":
      return s.state === "hit" ? { ...s, state: s.resumeTo } : s;
  }
};

/** 실험실 버튼 중 지금 켜져 보이는 것. 맞는 중에는 앞 상태가 아니라 맞기 버튼이 켜진다 */
export const labButtonHighlight = (s: LabState): CharacterState => s.state;
