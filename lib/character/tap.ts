/**
 * 누를 수 있는 캐릭터(로비 "내 캐릭터")의 입력 판정 (순수).
 * 한 번 누를 때마다 말랑 + 키 소리를 딱 한 번 낸다.
 * - 포인터(터치·펜·마우스 왼쪽)는 pointerdown 에서 바로 낸다(키캡과 같다). 뒤따르는 click(detail ≥ 1)은 무시.
 * - 키보드 Enter·Space 는 keydown 에서 내고, 버튼이 이어서 보내는 click(detail 0)은 삼킨다.
 *   꾹 눌러 반복되는 keydown 은 소리 없이 그 click 만 삼킨다.
 * - 키 입력 없이 온 click(detail 0)은 스크린 리더 같은 보조기기 활성화로 보고 낸다.
 */
export type TapInput =
  | { kind: "pointerdown"; pointerType: string; button: number }
  | { kind: "keydown"; key: string; repeat: boolean }
  | { kind: "click"; detail: number }
  | { kind: "blur" };

export interface TapGate {
  /** 키보드로 눌러서, 곧 올 click(detail 0)을 삼켜야 하는지 */
  keyPending: boolean;
}

export const initialTapGate: TapGate = { keyPending: false };

export interface TapStep {
  fire: boolean;
  gate: TapGate;
}

const ACTIVATION_KEYS = new Set(["Enter", " ", "Spacebar"]);

export const tapStep = (gate: TapGate, input: TapInput): TapStep => {
  switch (input.kind) {
    case "pointerdown":
      return { fire: input.button === 0, gate: { keyPending: false } };
    case "keydown":
      if (!ACTIVATION_KEYS.has(input.key)) return { fire: false, gate };
      return { fire: !input.repeat, gate: { keyPending: true } };
    case "click":
      if (input.detail !== 0) return { fire: false, gate };
      return { fire: !gate.keyPending, gate: { keyPending: false } };
    case "blur":
      return { fire: false, gate: { keyPending: false } };
  }
};
