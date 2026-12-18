/**
 * 잠든 오디오(AudioContext)를 깨울 문서 이벤트.
 * 브라우저는 "사용자 활성화" 안에서만 resume 을 허락한다. 마우스의 pointerdown·keydown 은 활성화로 인정되지만,
 * 터치의 pointerdown 은 스크롤 시작일 수 있어 인정되지 않는다(iOS Safari·안드로이드 크롬).
 * 그래서 터치가 끝나는 touchend 와 click 에서도 한 번 더 깨운다. 깨우기는 여러 번 불러도 안전하다.
 */
export const AUDIO_UNLOCK_EVENTS = ["pointerdown", "keydown", "touchend", "click"] as const;

export type AudioUnlockEvent = (typeof AUDIO_UNLOCK_EVENTS)[number];
