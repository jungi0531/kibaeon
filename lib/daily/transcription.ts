/** 필사 카드 표시·소리 고르기 (순수) */
import type { AuthState } from "@/lib/auth/state";
import type { SoundSettings } from "@/lib/sound/settings";

/** 필사 카드의 "연필 소리" 버튼이 쓰는 합성 팩 id */
export const PENCIL_PACK_ID = "pencil";

export interface TranscriptionProgress {
  /** 친 글자 수(목표 글자 수까지만). 조합 중인 글자도 한 글자 */
  typed: number;
  total: number;
  /** 0~100 정수 */
  percent: number;
}

/** 조용한 진행 표시: 글자 수만 센다(타수·시간 없음) */
export const transcriptionProgress = (target: string, value: string): TranscriptionProgress => {
  const total = Array.from(target).length;
  if (total === 0) return { typed: 0, total: 0, percent: 0 };
  const typed = Math.min(Array.from(value).length, total);
  return { typed, total, percent: Math.round((typed / total) * 100) };
};

export type TypingSoundChoice = { kind: "none" } | { kind: "global" } | { kind: "pack"; packId: string; volume: number };

/**
 * 필사 타자 소리 고르기. 전역 설정(localStorage)은 바꾸지 않는다.
 * - 연필 소리 켬: 직접 고른 소리이므로 전역에서 껐어도(OFF) 저장된 음량으로 연필 팩. 음량 0 이면 없음.
 * - 연필 소리 끔: 지금 전역 팩(playKeySound 가 OFF·음량을 따른다).
 */
export const typingSoundChoice = (pencilOn: boolean, settings: SoundSettings): TypingSoundChoice => {
  if (!pencilOn) return { kind: "global" };
  if (!(settings.volume > 0)) return { kind: "none" };
  return { kind: "pack", packId: PENCIL_PACK_ID, volume: settings.volume };
};

/** 붙여넣기·끌어 놓기 입력(InputEvent.inputType)인지. 모바일은 paste 이벤트 없이 beforeinput 만 오기도 한다 */
export const isPasteOrDropInputType = (inputType: unknown): boolean =>
  inputType === "insertFromPaste" || inputType === "insertFromDrop";

/** 필사 칸은 줄바꿈 없이 한 덩어리로 쓴다(Enter 는 막지만 모바일 키보드가 줄바꿈을 넣는 경우 대비) */
export const stripLineBreaks = (value: string): string => value.replace(/[\r\n]+/g, "");

export type CompletionNotice = "saved" | "preview" | "guest" | "demo" | "pending";

/** 필사를 마친 뒤 보여 줄 기록 안내 종류 */
export const completionNotice = (auth: AuthState): CompletionNotice => {
  switch (auth.status) {
    case "signedIn":
      return auth.preview ? "preview" : "saved";
    case "signedOut":
      return "guest";
    case "disabled":
      return "demo";
    default:
      return "pending";
  }
};

/** 출석을 서버에 보낼지: 실제 로그인이고 오늘 도장이 아직 없을 때만(다시 써보기는 중복 저장하지 않는다) */
export const shouldSaveAttendance = (auth: AuthState, alreadyStamped: boolean): boolean =>
  auth.status === "signedIn" && !auth.preview && !alreadyStamped;
