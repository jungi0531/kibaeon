/**
 * 키캡 캐릭터 그림 색. 캐릭터 그림(원화)의 색이라 테마 토큰과 별개로 여기 한 곳에만 둔다.
 * 다크 모드에서도 같은 색(칠판 위에 붙인 그림처럼 보인다). 순수 검정 대신 아주 짙은 잉크색.
 */
export const KEYCAP_PALETTE = {
  ink: "#1f1a16",
  face: "#ddd4b0",
  side: "#cbbe98",
  bottom: "#b9a983",
  limb: "#f08a2c",
  limbShade: "#d96d1a",
  eyeWhite: "#fffdf6",
  tear: "#a9dcf5",
  tearShine: "#ffffff",
} as const;

/** 선 굵기(원화 1024px 기준 좌표) */
export const STROKE = { outline: 8, detail: 6, fine: 3.5 } as const;
