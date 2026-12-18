import { describe, expect, it } from "vitest";
import {
  applyInput,
  canFinish,
  canSubmitPractice,
  finishPracticeSession,
  createSession,
  evaluateChars,
  finishSession,
  formatSeconds,
  isPartialOf,
  progressSnapshot,
  liveStats,
  formatLiveWpm,
  LIVE_WPM_PLACEHOLDER,
  sessionAccuracy,
  sessionProgress,
  type PracticeSession,
} from "./practice";

/** 입력값 변화를 차례로 적용 (t 는 1초 간격) */
const typeSequence = (target: string, values: string[], start = 1000) => {
  let session: PracticeSession = createSession(target);
  values.forEach((value, i) => {
    session = applyInput(session, value, start + i * 1000).session;
  });
  return session;
};

describe("applyInput — 키 입력 집계", () => {
  it("IME 조합 단계(ㅎ→하→한→한ㄱ→한그→한글)는 모두 정타", () => {
    const s = typeSequence("한글", ["ㅎ", "하", "한", "한ㄱ", "한그", "한글"]);
    expect(s.keystrokes).toBe(6);
    expect(s.correctKeystrokes).toBe(6);
    expect(sessionAccuracy(s)).toBe(100);
  });

  it("받침이 다음 글자 초성으로 넘어가도(한→하나) 정타", () => {
    const s = typeSequence("하나", ["ㅎ", "하", "한", "하나"]);
    expect(s.keystrokes).toBe(4);
    expect(s.correctKeystrokes).toBe(4);
  });

  it("겹모음·겹받침 조합 중간(고→과, 달→닭)도 정타", () => {
    expect(sessionAccuracy(typeSequence("과", ["ㄱ", "고", "과"]))).toBe(100);
    expect(sessionAccuracy(typeSequence("닭", ["ㄷ", "다", "달", "닭"]))).toBe(100);
  });

  it("진행 중 실수 반영: 틀렸다가 고쳐도 정확도에 남는다", () => {
    // 목표 '가나': ㄱ 가 간 가너(ㅓ 오타) 간(지움) 가나
    const s = typeSequence("가나", ["ㄱ", "가", "간", "가너", "간", "가나"]);
    expect(s.value).toBe("가나");
    expect(s.keystrokes).toBe(5);
    expect(s.correctKeystrokes).toBe(4);
    expect(sessionAccuracy(s)).toBe(80);
  });

  it("지우기만 하면 타 수가 늘지 않는다", () => {
    const s = typeSequence("가나", ["ㄱ", "가", "ㄱ", ""]);
    expect(s.keystrokes).toBe(2);
  });

  it("한 번에 여러 글자가 들어와도(모바일 단어 단위 입력) 자모 수만큼 센다", () => {
    const s = typeSequence("가나", ["가나"]);
    expect(s.keystrokes).toBe(4);
    expect(s.correctKeystrokes).toBe(4);
  });

  it("중간 글자를 바꿔치기(자동 수정)하면 바뀐 지점부터 다시 센다", () => {
    const s = typeSequence("가나다", ["가너다", "가나다"]);
    // 1차: 6타 중 5 정타(ㅓ), 2차: 공통 접두부 [ㄱㅏㄴ] 뒤 ㅏㄷㅏ 3타 정타
    expect(s.keystrokes).toBe(9);
    expect(s.correctKeystrokes).toBe(8);
  });

  it("영어·숫자·공백·문장부호 섞인 문장", () => {
    const s = typeSequence("A 1.", ["A", "A ", "A 1", "A 2"]);
    expect(s.keystrokes).toBe(4);
    expect(s.correctKeystrokes).toBe(3);
  });

  it("목표보다 긴 입력의 넘친 자모는 오타", () => {
    const s = typeSequence("가", ["ㄱ", "가", "가ㄱ"]);
    expect(s.keystrokes).toBe(3);
    expect(s.correctKeystrokes).toBe(2);
  });

  it("시작 시각은 첫 자모 입력 시각, 빈 입력으로는 시작하지 않는다", () => {
    let s = createSession("가");
    s = applyInput(s, "", 500).session;
    expect(s.startedAt).toBeNull();
    s = applyInput(s, "ㄱ", 700).session;
    expect(s.startedAt).toBe(700);
    s = applyInput(s, "가", 900).session;
    expect(s.startedAt).toBe(700);
  });

  it("시작 시각을 정해 두면(대결) 첫 입력 시각으로 바꾸지 않는다", () => {
    const s = applyInput(createSession("가", 500), "ㄱ", 900).session;
    expect(s.startedAt).toBe(500);
    expect(finishSession(applyInput(s, "가", 2500).session, 2500).timeMs).toBe(2000);
  });

  it("added 를 돌려준다(키 소리 재생용)", () => {
    const s = createSession("가");
    expect(applyInput(s, "가", 0).added).toBe(2);
    expect(applyInput(s, "", 0).added).toBe(0);
  });
});

describe("진행률·실시간 통계", () => {
  it("진행률은 목표와 일치하는 앞부분 기준", () => {
    expect(sessionProgress(createSession("가나"))).toBe(0);
    expect(sessionProgress(typeSequence("가나", ["가"]))).toBe(0.5);
    expect(sessionProgress(typeSequence("가나", ["거나"]))).toBe(0.25);
    expect(sessionProgress(typeSequence("가나", ["가나다"]))).toBe(1);
  });

  it("빈 입력: 타수 0, 정확도 100, 시간 0", () => {
    expect(liveStats(createSession("가나"), 99_999)).toEqual({ wpm: 0, accuracy: 100, progress: 0, elapsedMs: 0 });
  });

  it("경과 1초 미만이면 실시간 타수는 0(수치 튐 방지)", () => {
    const s = applyInput(createSession("가나"), "가", 0).session;
    expect(liveStats(s, 999).wpm).toBe(0);
    expect(liveStats(s, 1000).wpm).toBe(120);
  });

  it("경과 시간 0초에서도 타수는 0", () => {
    const s = applyInput(createSession("가나"), "가", 5000).session;
    expect(liveStats(s, 5000)).toMatchObject({ wpm: 0, elapsedMs: 0 });
  });

  it("타/분 = 현재 입력 자모 × 60000 / 경과 ms", () => {
    const s = applyInput(createSession("가나다라"), "가나", 0).session;
    expect(liveStats(s, 3000).wpm).toBe(80); // 4타 / 3초
  });
});

describe("완료", () => {
  it("조합이 끝났고 입력이 목표와 같을 때만 완료", () => {
    expect(canFinish("한", "한", false)).toBe(true);
    expect(canFinish("한", "한", true)).toBe(false);
    expect(canFinish("한", "하", false)).toBe(false);
    expect(canFinish("한", "한 ", false)).toBe(false);
    expect(canFinish("", "", false)).toBe(false);
  });

  it("결과: 목표 자모 수 기준 타수, 정확도, 걸린 시간", () => {
    const s = typeSequence("가나", ["ㄱ", "가", "간", "가너", "간", "가나"], 0);
    // 시작 0ms, 완료 6000ms
    expect(finishSession(s, 6000)).toEqual({ wpm: 40, accuracy: 80, timeMs: 6000 });
  });

  it("formatSeconds", () => {
    expect(formatSeconds(12_345)).toBe("12.3초");
    expect(formatSeconds(0)).toBe("0.0초");
    expect(formatSeconds(-1)).toBe("0.0초");
  });
});

describe("evaluateChars — 글자별 표시 상태", () => {
  const states = (target: string, typed: string, composing = false) =>
    evaluateChars(target, typed, composing).chars.map((c) => c.state);

  it("입력 전: 모두 pending, 첫 글자가 현재 위치", () => {
    const { chars } = evaluateChars("가나", "", false);
    expect(chars.map((c) => c.state)).toEqual(["pending", "pending"]);
    expect(chars.map((c) => c.current)).toEqual([true, false]);
  });

  it("목표 '한'에 'ㅎ','하' 는 조합 중 상태(오타 아님) — composition 이벤트가 없어도", () => {
    expect(states("한", "ㅎ")).toEqual(["composing"]);
    expect(states("한", "하")).toEqual(["composing"]);
    expect(states("한", "한")).toEqual(["correct"]);
  });

  it("받침이 다음 글자로 넘어갈 수 있는 상태(목표 '하나'에 '한')도 오타 아님", () => {
    expect(states("하나", "한")).toEqual(["composing", "pending"]);
    expect(states("달기", "닭")).toEqual(["composing", "pending"]);
  });

  it("composing=true 면 마지막 글자는 틀려 보여도 판정 보류", () => {
    expect(states("한", "허", true)).toEqual(["composing"]);
    expect(states("한", "허", false)).toEqual(["wrong"]);
  });

  it("확정된 글자는 맞음/틀림, 조합 중 글자가 현재 위치", () => {
    const { chars } = evaluateChars("가나다", "거나ㄷ", false);
    expect(chars.map((c) => c.state)).toEqual(["wrong", "correct", "composing"]);
    expect(chars.map((c) => c.current)).toEqual([false, false, true]);
  });

  it("마지막 글자가 확정·정답이면 다음 글자가 현재 위치", () => {
    const { chars } = evaluateChars("가나", "가", false);
    expect(chars.map((c) => c.state)).toEqual(["correct", "pending"]);
    expect(chars.map((c) => c.current)).toEqual([false, true]);
  });

  it("공백·문장부호 오타", () => {
    expect(states("가 나.", "가-나,")).toEqual(["correct", "wrong", "correct", "wrong"]);
  });

  it("목표보다 긴 입력은 extra 로 분리되고 현재 위치 없음", () => {
    const { chars, extra } = evaluateChars("가", "가나다", false);
    expect(chars.map((c) => c.state)).toEqual(["correct"]);
    expect(chars.some((c) => c.current)).toBe(false);
    expect(extra).toBe("나다");
  });

  it("isPartialOf", () => {
    expect(isPartialOf("ㅎ", "한")).toBe(true);
    expect(isPartialOf("고", "과")).toBe(true);
    expect(isPartialOf("허", "한")).toBe(false);
    expect(isPartialOf("가", "")).toBe(false);
  });
});

describe("progressSnapshot (대결 progress 페이로드)", () => {
  it("입력 자모 수, 일치하는 앞부분 자모 수, 진행률", () => {
    expect(progressSnapshot(createSession("가나"))).toEqual({ typedJamo: 0, correctJamo: 0, progress: 0 });
    expect(progressSnapshot(typeSequence("가나", ["가너"]))).toEqual({ typedJamo: 4, correctJamo: 3, progress: 0.75 });
    expect(progressSnapshot(typeSequence("가나", ["가나다"]))).toEqual({ typedJamo: 6, correctJamo: 4, progress: 1 });
  });
});

describe("보강: 연습 로직 엣지", () => {
  it("isPartialOf: 빈 글자는 조합 중이 아니다", () => {
    expect(isPartialOf("", "가")).toBe(false);
  });

  it("evaluateChars: 입력이 비어 있으면 composing 이어도 첫 글자가 현재 위치", () => {
    const { chars, extra } = evaluateChars("가나", "", true);
    expect(chars.map((c) => [c.state, c.current])).toEqual([
      ["pending", true],
      ["pending", false],
    ]);
    expect(extra).toBe("");
  });

  it("evaluateChars: 빈 목표", () => {
    expect(evaluateChars("", "가", false)).toEqual({ chars: [], extra: "가" });
  });

  it("evaluateChars: 마지막 글자가 정답이어도 조합 중이면 판정 보류", () => {
    expect(evaluateChars("가나", "가", true).chars.map((c) => c.state)).toEqual(["composing", "pending"]);
  });

  it("applyInput: 같은 값이 다시 와도(compositionend 등) 타 수가 늘지 않는다", () => {
    const s = typeSequence("가나", ["가", "가", "가"]);
    expect(s.keystrokes).toBe(2);
  });

  it("applyInput: 전부 지웠다 다시 치면 다시 센다", () => {
    const s = typeSequence("가", ["가", "", "가"]);
    expect(s.keystrokes).toBe(4);
    expect(s.correctKeystrokes).toBe(4);
  });

  it("finishSession: 시작 전이면 시간 0, 타수 0", () => {
    expect(finishSession(createSession("가"), 5000)).toEqual({ wpm: 0, accuracy: 100, timeMs: 0 });
  });

  it("canFinish: 공백만 다른 경우·앞뒤 공백은 완료가 아니다", () => {
    expect(canFinish("가 나", "가나", false)).toBe(false);
    expect(canFinish("가나", " 가나", false)).toBe(false);
  });
});

describe("혼자 연습 — 오타가 있어도 Enter 로 제출", () => {
  it("canSubmitPractice: 조합이 끝났고 입력 글자 수가 목표 글자 수 이상이면 제출 가능", () => {
    expect(canSubmitPractice("가나", "가나", false)).toBe(true);
    expect(canSubmitPractice("가나", "가다", false)).toBe(true);
    expect(canSubmitPractice("가나", "가나다", false)).toBe(true);
  });

  it("canSubmitPractice: 아직 덜 쳤거나 조합 중이거나 목표가 비면 제출 불가", () => {
    expect(canSubmitPractice("가나", "가", false)).toBe(false);
    expect(canSubmitPractice("가나", "", false)).toBe(false);
    expect(canSubmitPractice("가나", "가다", true)).toBe(false);
    expect(canSubmitPractice("", "", false)).toBe(false);
  });

  it("연습 결과: 정확히 쳤으면 기존 finishSession 과 같다(고친 실수는 정확도에만 남음)", () => {
    const s = typeSequence("가나", ["ㄱ", "가", "간", "가너", "간", "가나"], 0);
    expect(finishPracticeSession(s, 6000)).toEqual(finishSession(s, 6000));
    expect(finishPracticeSession(s, 6000)).toEqual({ wpm: 40, accuracy: 80, timeMs: 6000 });
  });

  it("연습 결과: 오타가 남은 채 제출하면 목표와 자리가 같은(맞은) 자모만 타수로 센다", () => {
    // 목표 "가나" = ㄱㅏㄴㅏ (4타). "가다" = ㄱㅏㄷㅏ → 맞은 자모 3타
    const s = typeSequence("가나", ["ㄱ", "가", "갇", "가다"], 0);
    const r = finishPracticeSession(s, 6000);
    expect(r.wpm).toBe(30); // 3타 / 6초
    expect(r.accuracy).toBe(75); // 입력 4타 중 3타 정타
    expect(r.timeMs).toBe(6000);
    // 기존 완료 계산은 목표 전체를 세므로 다르다
    expect(finishSession(s, 6000).wpm).toBe(40);
  });

  it("연습 결과: 시작 전이면 시간 0, 타수 0", () => {
    expect(finishPracticeSession(createSession("가"), 5000)).toEqual({ wpm: 0, accuracy: 100, timeMs: 0 });
  });
});

describe("formatLiveWpm: 실시간 타수 표시", () => {
  it("경과 1초 미만이면 숫자 대신 –(시간이 1.0초로 반올림돼 보여도)", () => {
    expect(LIVE_WPM_PLACEHOLDER).toBe("–");
    expect(formatLiveWpm({ wpm: 0, elapsedMs: 0 })).toBe("–");
    expect(formatLiveWpm({ wpm: 0, elapsedMs: 950 })).toBe("–");
    expect(formatLiveWpm({ wpm: 0, elapsedMs: 999 })).toBe("–");
  });

  it("1초부터는 숫자(0타도 0으로)", () => {
    expect(formatLiveWpm({ wpm: 120, elapsedMs: 1000 })).toBe("120");
    expect(formatLiveWpm({ wpm: 0, elapsedMs: 5000 })).toBe("0");
  });

  it("liveStats 결과를 그대로 넣을 수 있다", () => {
    const s = applyInput(createSession("가나"), "가", 0).session;
    expect(formatLiveWpm(liveStats(s, 960))).toBe("–");
    expect(formatLiveWpm(liveStats(s, 1000))).toBe("120");
  });
});
