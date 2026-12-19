/**
 * 벽 전환 때 한글 IME 잔여 방어(순수 상태 머신). components/wall/use-wall-input.ts 가 쓴다.
 *
 * 배경: 벽 뚫기는 조합 중이어도 입력이 문 표기와 정확히 같아지는 순간 확정하고 입력창을 비운다.
 * 키보드를 유지하려고 blur()·readOnly·disabled 를 절대 쓰지 않으므로, IME 는 조합하던 음절을 아직 쥐고 있을 수 있다.
 * - iOS Safari: 다음 키를 누르면 남아 있던 음절이 새 자모와 함께 다시 들어온다("세ㅁ") 또는 받침으로 합쳐진다("셈").
 * - Safari: compositionend 가 확정된 옛 값으로 오고, 같은 값으로 input 을 한 번 더 보낸다(메아리).
 * - 데스크톱 크롬: 비운 뒤 compositionend 가 빈 값으로 온다.
 *
 * 상태
 * - pending "residue": 조합 중 확정함 → 조합이 끝날 때까지 직전 확정 텍스트(residue)의 잔여를 떼어낸다.
 * - pending "discard": 벽이 바뀔 때 조합 중이던 글자가 있었음 → 조합이 끝날 때까지 확정을 막고, 끝나면 통째로 비운다.
 * - echo: 조합이 끝난 상태로 같은 값이 한 번 더 오면 삼킨다(한 번만).
 * - lastWallKey: 같은 벽을 두 번 확정하지 않는다.
 */
import { charToJamo, commonPrefixLength, isHangulSyllable } from "@/lib/hangul";

export interface ImeGuardState {
  pending: "none" | "residue" | "discard";
  residue: string | null;
  echo: string | null;
  lastWallKey: string | null;
}

export const INITIAL_IME_GUARD: ImeGuardState = { pending: "none", residue: null, echo: null, lastWallKey: null };

export interface FilteredInput {
  state: ImeGuardState;
  /** 입력창에 보일 값 */
  value: string;
  /** 이 값으로 확정 판정을 해도 되는지 */
  canResolve: boolean;
}

/** 직전 확정 텍스트의 잔여(전체·꼬리 음절·받침으로 합쳐진 음절)를 앞에서 떼어낸다 */
export const stripResidue = (value: string, residue: string): { rest: string; residue: boolean } => {
  const v = value.trimStart();
  if (!v || !residue) return { rest: value, residue: false };
  const chars = Array.from(residue);
  for (let k = chars.length; k >= 1; k--) {
    const tail = chars.slice(-k).join("");
    if (v.startsWith(tail)) return { rest: v.slice(tail.length), residue: true };
  }
  const first = Array.from(v)[0];
  const lastJamo = charToJamo(chars[chars.length - 1]);
  if (isHangulSyllable(first)) {
    const firstJamo = charToJamo(first);
    if (firstJamo.length > lastJamo.length && commonPrefixLength(firstJamo, lastJamo) === lastJamo.length) {
      return { rest: firstJamo.slice(lastJamo.length).join("") + v.slice(first.length), residue: true };
    }
  }
  return { rest: value, residue: false };
};

/** 벽이 바뀔 때 입력창에 남은 글자: 없음 / 바로 비움 / 조합이 끝난 뒤 비움 */
export const leftoverOnWallChange = (value: string, composing: boolean): "none" | "clear" | "defer" => {
  if (!value.trim()) return "none";
  return composing ? "defer" : "clear";
};

/** 확정했다고 기록. 조합 중 확정이면 잔여 방어를 켠다 */
export const markSubmitted = (
  _state: ImeGuardState,
  { text, wallKey, composing }: { text: string; wallKey: string; composing: boolean },
): ImeGuardState => ({
  pending: composing ? "residue" : "none",
  residue: composing ? text : null,
  echo: text,
  lastWallKey: wallKey,
});

/** 이 벽을 이미 확정했는지 */
export const alreadySubmitted = (state: ImeGuardState, wallKey: string): boolean => state.lastWallKey === wallKey;

/** 벽 전환 때 조합 중이던 글자: 조합이 끝나면 비운다 */
export const deferDiscard = (state: ImeGuardState): ImeGuardState => ({ ...state, pending: "discard", residue: null, echo: null });

const filterDiscard = (state: ImeGuardState, value: string, composing: boolean): FilteredInput => {
  if (composing) return { state, value, canResolve: false };
  const settled = value.trim();
  return { state: { ...state, pending: "none", echo: settled || null }, value: "", canResolve: false };
};

const filterResidue = (state: ImeGuardState, value: string, composing: boolean): FilteredInput => {
  const { rest } = stripResidue(value, state.residue ?? "");
  if (composing) return { state, value: rest, canResolve: true };
  const echo = state.echo !== null && value.trim() === state.echo ? state.echo : null;
  return { state: { ...state, pending: "none", residue: null, echo }, value: rest, canResolve: true };
};

/** 입력 이벤트 하나를 거른다 */
export const filterInput = (state: ImeGuardState, { value, composing }: { value: string; composing: boolean }): FilteredInput => {
  if (state.pending === "discard") return filterDiscard(state, value, composing);
  if (state.pending === "residue") return filterResidue(state, value, composing);
  if (state.echo === null) return { state, value, canResolve: true };
  if (!composing && value.trim() === state.echo) return { state: { ...state, echo: null }, value: "", canResolve: false };
  return { state: { ...state, echo: null }, value, canResolve: true };
};

/**
 * input 이벤트 하나가 조합 중인지. 브라우저의 InputEvent.isComposing·inputType 을 먼저 믿는다.
 * compositionend 없이 일반 입력이 오면(안드로이드 Gboard, 일부 자동화) composition 이벤트로 기억한 상태가 남아
 * Enter·Space 넘기기가 막히지 않도록 그 기억을 버린다. inputType 을 모르는 브라우저만 기억한 상태를 따른다.
 */
export const inputIsComposing = ({
  remembered,
  nativeIsComposing,
  inputType,
}: {
  remembered: boolean;
  nativeIsComposing: boolean;
  inputType: string | undefined;
}): boolean => {
  if (nativeIsComposing || inputType === "insertCompositionText") return true;
  return inputType ? false : remembered;
};
