import { describe, expect, it } from "vitest";
import { AUDIO_UNLOCK_EVENTS } from "./unlock-events";

describe("오디오 잠금 해제 이벤트", () => {
  it("터치 기기에서도 사용자 활성화로 인정되는 이벤트(touchend·click)를 포함한다", () => {
    // 터치의 pointerdown 은 스크롤 시작일 수 있어 브라우저가 사용자 활성화로 보지 않는다(iOS Safari·안드로이드 크롬)
    expect(AUDIO_UNLOCK_EVENTS).toEqual(expect.arrayContaining(["pointerdown", "keydown", "touchend", "click"]));
  });

  it("중복이 없다", () => {
    expect(new Set(AUDIO_UNLOCK_EVENTS).size).toBe(AUDIO_UNLOCK_EVENTS.length);
  });
});
