/**
 * 혼자 연습(그리고 대결 입력부)의 순수 로직.
 * 컴포넌트는 입력 이벤트마다 applyInput 을 부르고, 렌더링은 evaluateChars / liveStats 결과만 쓴다.
 */
import { commonPrefixLength, toJamo, typingSpeed } from "./hangul";

export interface PracticeSession {
  target: string;
  targetJamo: string[];
  /** 현재 입력값 */
  value: string;
  /** 현재 입력값의 자모 스트림 */
  jamo: string[];
  /** 첫 자모를 입력한 시각(epoch ms). 아직 안 쳤으면 null */
  startedAt: number | null;
  /** 지금까지 새로 입력된 자모 수(지워도 줄지 않음) */
  keystrokes: number;
  /** 그중 입력 순간 목표와 일치했던 자모 수 */
  correctKeystrokes: number;
}

/** startedAt 을 주면(대결의 시작 시각) 첫 입력 시각 대신 그 시각부터 잰다 */
export const createSession = (target: string, startedAt: number | null = null): PracticeSession => ({
  target,
  targetJamo: toJamo(target),
  value: "",
  jamo: [],
  startedAt,
  keystrokes: 0,
  correctKeystrokes: 0,
});

/**
 * 입력값 변경 반영.
 *
 * 정확도 정의(진행 중 실수 반영): 이전 입력과 새 입력의 자모 스트림을 비교해 공통 접두부 뒤로
 * **새로 생긴 자모를 1타**로 센다. 그 자모가 목표 자모 스트림의 같은 위치와 같으면 정타.
 * 지우기는 타수를 줄이지 않으므로, 틀렸다가 고친 실수도 정확도에 남는다.
 *
 * 한글 IME 조합은 자모 스트림의 접두부를 유지하므로(ㅎ→하→한→하나 = ㅎ|ㅏ|ㄴ|ㅏ)
 * 조합 중간 상태가 오타로 잡히지 않는다.
 */
export const applyInput = (
  session: PracticeSession,
  value: string,
  now: number,
): { session: PracticeSession; added: number } => {
  const jamo = toJamo(value);
  const common = commonPrefixLength(session.jamo, jamo);
  const added = Math.max(0, jamo.length - common);
  let correct = 0;
  for (let i = common; i < jamo.length; i++) {
    if (jamo[i] === session.targetJamo[i]) correct++;
  }
  return {
    added,
    session: {
      ...session,
      value,
      jamo,
      startedAt: session.startedAt ?? (added > 0 ? now : null),
      keystrokes: session.keystrokes + added,
      correctKeystrokes: session.correctKeystrokes + correct,
    },
  };
};

/** 정확도(%) = 정타 / 전체 타. 아직 안 쳤으면 100. */
export const sessionAccuracy = (session: PracticeSession): number =>
  session.keystrokes === 0 ? 100 : Math.round((session.correctKeystrokes / session.keystrokes) * 100);

/** 진행률(0~1) = 목표와 일치하는 앞부분 자모 / 목표 자모 */
export const sessionProgress = (session: PracticeSession): number =>
  session.targetJamo.length === 0
    ? 0
    : Math.min(1, commonPrefixLength(session.jamo, session.targetJamo) / session.targetJamo.length);

export const elapsedMs = (session: PracticeSession, now: number): number =>
  session.startedAt === null ? 0 : Math.max(0, now - session.startedAt);

/** 이보다 짧은 경과 시간에서는 실시간 타수를 0으로 둔다(첫 타에서 수치가 튀는 것 방지) */
export const MIN_LIVE_WPM_MS = 1000;

export interface LiveStats {
  /** 타/분 (현재 입력값의 자모 수 기준) */
  wpm: number;
  accuracy: number;
  progress: number;
  elapsedMs: number;
}

export const liveStats = (session: PracticeSession, now: number): LiveStats => {
  const elapsed = elapsedMs(session, now);
  return {
    wpm: elapsed < MIN_LIVE_WPM_MS ? 0 : typingSpeed(session.jamo.length, elapsed),
    accuracy: sessionAccuracy(session),
    progress: sessionProgress(session),
    elapsedMs: elapsed,
  };
};

/** 실시간 타수를 아직 보여 주지 않을 때(경과 1초 미만) 쓰는 표시 */
export const LIVE_WPM_PLACEHOLDER = "–";

/** 실시간 타수 표시: 경과 MIN_LIVE_WPM_MS 미만이면 –(0타/분처럼 보이지 않게) */
export const formatLiveWpm = (stats: Pick<LiveStats, "wpm" | "elapsedMs">): string =>
  stats.elapsedMs < MIN_LIVE_WPM_MS ? LIVE_WPM_PLACEHOLDER : `${stats.wpm}`;

/** 완료 판정: 조합이 끝났고 입력이 목표와 정확히 같을 때만 */
export const canFinish = (target: string, value: string, composing: boolean): boolean =>
  !composing && target.length > 0 && value === target;

/**
 * 혼자 연습 제출 판정(Enter): 조합이 끝났고 입력 글자 수가 목표 글자 수 이상이면
 * 오타가 있어도 제출할 수 있다(한컴타자 단문 연습처럼 끝까지 쳤으면 Enter 로 다음 문장).
 * 정확히 같으면 기존처럼 자동 완료되므로, 여기서는 Enter 로 넘어가는 경우만 다룬다.
 */
export const canSubmitPractice = (target: string, value: string, composing: boolean): boolean =>
  !composing && target.length > 0 && Array.from(value).length >= Array.from(target).length;

/** 현재 입력 자모 중 목표의 같은 자리와 일치하는 자모 수 */
const correctJamoInPlace = (session: PracticeSession): number => {
  let correct = 0;
  const n = Math.min(session.jamo.length, session.targetJamo.length);
  for (let i = 0; i < n; i++) if (session.jamo[i] === session.targetJamo[i]) correct++;
  return correct;
};

/**
 * 혼자 연습 결과. 정확히 끝냈으면 finishSession 과 같고(목표 자모 수 기준),
 * 오타가 남은 채 제출했으면 맞은 자모만 타수로 센다(맞은 것만 세는 관례).
 */
export const finishPracticeSession = (session: PracticeSession, now: number): PracticeResult => {
  const base = finishSession(session, now);
  if (session.value === session.target) return base;
  return { ...base, wpm: typingSpeed(correctJamoInPlace(session), base.timeMs) };
};

export interface PracticeResult {
  wpm: number;
  accuracy: number;
  timeMs: number;
}

export const finishSession = (session: PracticeSession, now: number): PracticeResult => {
  const timeMs = elapsedMs(session, now);
  return {
    wpm: typingSpeed(session.targetJamo.length, timeMs),
    accuracy: sessionAccuracy(session),
    timeMs,
  };
};

export type CharState = "correct" | "wrong" | "composing" | "pending";

export interface CharView {
  char: string;
  state: CharState;
  /** 지금 입력할(또는 조합 중인) 위치 */
  current: boolean;
}

/** 마지막 입력 글자가 목표의 남은 부분으로 이어질 수 있는 조합 중간 상태인지 (자모 접두부 비교) */
export const isPartialOf = (typedChar: string, targetRest: string): boolean => {
  const typed = toJamo(typedChar);
  const rest = toJamo(targetRest);
  return typed.length > 0 && typed.length <= rest.length && commonPrefixLength(typed, rest) === typed.length;
};

/**
 * 문장 렌더링용 글자별 상태.
 * - 조합 중(composing=true)인 마지막 글자는 판정을 보류하고 "composing".
 * - composition 이벤트가 오지 않는 모바일 IME 대비: 마지막 글자가 목표의 조합 중간 상태(예: 목표 '한'에 'ㅎ','하')이면
 *   역시 "composing"으로 본다.
 * - 목표보다 긴 입력은 extra 로 따로 돌려준다.
 */
export const evaluateChars = (
  target: string,
  typed: string,
  composing: boolean,
): { chars: CharView[]; extra: string } => {
  const targetChars = Array.from(target);
  const typedChars = Array.from(typed);
  const lastIndex = typedChars.length - 1;

  let currentIndex = typedChars.length;
  const chars: CharView[] = targetChars.map((char, i) => {
    if (i > lastIndex) return { char, state: "pending", current: false };
    const typedChar = typedChars[i];
    if (i === lastIndex) {
      const exact = typedChar === char;
      if (composing || (!exact && isPartialOf(typedChar, targetChars.slice(i).join("")))) {
        currentIndex = i;
        return { char, state: "composing", current: false };
      }
    }
    return { char, state: typedChar === char ? "correct" : "wrong", current: false };
  });

  if (currentIndex < chars.length) chars[currentIndex].current = true;

  return { chars, extra: typedChars.slice(targetChars.length).join("") };
};

/** 12345 → "12.3초" */
export const formatSeconds = (ms: number): string => `${(Math.max(0, ms) / 1000).toFixed(1)}초`;

/** 대결 progress 이벤트에 실을 값: 입력 자모 수, 목표와 일치하는 앞부분 자모 수, 진행률 */
export const progressSnapshot = (session: PracticeSession): { typedJamo: number; correctJamo: number; progress: number } => ({
  typedJamo: session.jamo.length,
  correctJamo: commonPrefixLength(session.jamo, session.targetJamo),
  progress: sessionProgress(session),
});
