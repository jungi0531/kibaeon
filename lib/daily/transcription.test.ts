import { describe, expect, it } from "vitest";
import {
  PENCIL_PACK_ID,
  completionNotice,
  isPasteOrDropInputType,
  shouldSaveAttendance,
  stripLineBreaks,
  transcriptionProgress,
  typingSoundChoice,
} from "./transcription";

describe("transcriptionProgress", () => {
  it("빈 입력은 0", () => {
    expect(transcriptionProgress("가나다.", "")).toEqual({ typed: 0, total: 4, percent: 0 });
  });

  it("친 글자 수(목표 글자 수까지만)", () => {
    expect(transcriptionProgress("가나다.", "가나")).toEqual({ typed: 2, total: 4, percent: 50 });
    expect(transcriptionProgress("가나다.", "가나다.더")).toEqual({ typed: 4, total: 4, percent: 100 });
  });

  it("조합 중인 글자도 한 글자로 센다(ㅎ → 하 → 한)", () => {
    expect(transcriptionProgress("한글.", "ㅎ").typed).toBe(1);
  });

  it("목표가 비면 0%", () => {
    expect(transcriptionProgress("", "abc")).toEqual({ typed: 0, total: 0, percent: 0 });
  });

  it("반올림한 정수 퍼센트", () => {
    expect(transcriptionProgress("가나다", "가").percent).toBe(33);
  });
});

describe("typingSoundChoice", () => {
  it("연필 소리를 켜면 전역 팩과 상관없이 연필 팩", () => {
    expect(typingSoundChoice(true, { pack: "retro", volume: 0.4 })).toEqual({ kind: "pack", packId: PENCIL_PACK_ID, volume: 0.4 });
  });

  it("연필 소리를 켜면 전역에서 소리를 껐어도(OFF) 직접 고른 연필 소리를 낸다", () => {
    expect(typingSoundChoice(true, { pack: "off", volume: 0.3 })).toEqual({ kind: "pack", packId: PENCIL_PACK_ID, volume: 0.3 });
  });

  it("음량이 0 이면 연필 소리도 내지 않는다", () => {
    expect(typingSoundChoice(true, { pack: "retro", volume: 0 })).toEqual({ kind: "none" });
  });

  it("연필 소리를 끄면 지금 설정한 전역 팩", () => {
    expect(typingSoundChoice(false, { pack: "wood", volume: 0.5 })).toEqual({ kind: "global" });
  });

  it("연필 팩 id 는 합성 팩 목록에 있다", () => {
    expect(PENCIL_PACK_ID).toBe("pencil");
  });
});

describe("stripLineBreaks", () => {
  it("줄바꿈을 지운다(모바일 키보드의 줄바꿈 입력 대비)", () => {
    expect(stripLineBreaks("가나\n다\r\n라")).toBe("가나다라");
  });
  it("줄바꿈이 없으면 그대로", () => {
    expect(stripLineBreaks("가나 다.")).toBe("가나 다.");
    expect(stripLineBreaks("")).toBe("");
  });
});

describe("completionNotice", () => {
  it("실제 로그인이면 저장했다는 안내", () => {
    expect(completionNotice({ status: "signedIn", userId: "u", nickname: null, preview: false, profileKnown: true })).toBe("saved");
  });
  it("미리보기 로그인은 저장하지 않는다는 안내", () => {
    expect(completionNotice({ status: "signedIn", userId: "u", nickname: "a", preview: true, profileKnown: true })).toBe("preview");
  });
  it("로그인 안 했으면 로그인 권유", () => {
    expect(completionNotice({ status: "signedOut" })).toBe("guest");
  });
  it("데모 모드", () => {
    expect(completionNotice({ status: "disabled" })).toBe("demo");
  });
  it("로그인 상태를 아직 모르면 아무 안내도 하지 않는다", () => {
    expect(completionNotice({ status: "loading" })).toBe("pending");
  });
});

describe("shouldSaveAttendance", () => {
  const signedIn = { status: "signedIn", userId: "u", nickname: null, preview: false, profileKnown: true } as const;
  it("실제 로그인이고 오늘 아직 안 찍었으면 저장", () => {
    expect(shouldSaveAttendance(signedIn, false)).toBe(true);
  });
  it("이미 찍었으면(다시 써보기) 다시 보내지 않는다", () => {
    expect(shouldSaveAttendance(signedIn, true)).toBe(false);
  });
  it("미리보기·게스트·데모는 저장하지 않는다", () => {
    expect(shouldSaveAttendance({ ...signedIn, preview: true }, false)).toBe(false);
    expect(shouldSaveAttendance({ status: "signedOut" }, false)).toBe(false);
    expect(shouldSaveAttendance({ status: "disabled" }, false)).toBe(false);
  });
});

describe("isPasteOrDropInputType", () => {
  it("붙여넣기·끌어 놓기 입력은 막을 대상", () => {
    expect(isPasteOrDropInputType("insertFromPaste")).toBe(true);
    expect(isPasteOrDropInputType("insertFromDrop")).toBe(true);
  });

  it("일반 타자·IME 조합·지우기는 막지 않는다", () => {
    for (const t of ["insertText", "insertCompositionText", "insertReplacementText", "deleteContentBackward", "insertLineBreak"]) {
      expect(isPasteOrDropInputType(t)).toBe(false);
    }
  });

  it("값이 없거나 문자열이 아니면 막지 않는다", () => {
    expect(isPasteOrDropInputType(undefined)).toBe(false);
    expect(isPasteOrDropInputType(null)).toBe(false);
    expect(isPasteOrDropInputType("")).toBe(false);
    expect(isPasteOrDropInputType(42)).toBe(false);
  });
});
