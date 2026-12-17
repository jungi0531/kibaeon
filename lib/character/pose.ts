/**
 * 키캡 캐릭터의 상태 → 부위 자세 (순수). 컴포넌트는 이 값을 Motion 으로 그리기만 한다.
 * 각도는 "바깥쪽으로 드는 방향이 +" 규칙: 오른쪽 팔다리는 좌우 반전된 그룹 안에서 같은 값을 쓴다.
 */

export const CHARACTER_STATES = ["idle", "typing", "hit", "win", "lose"] as const;
export type CharacterState = (typeof CHARACTER_STATES)[number];

export type EyeVariant = "open" | "blink" | "happy" | "sad" | "dizzy";
export type ArmPose = "rest" | "typing" | "up" | "limp" | "flail";
export type Side = "left" | "right";

/** 몸 전체(발바닥 가운데 기준) */
export interface BodyPose {
  y: number;
  rotate: number;
  scaleX: number;
  scaleY: number;
}

export interface CharacterPose {
  /** 기본 눈(깜빡임은 eyesToShow 로 겹친다) */
  eyes: EyeVariant;
  arms: ArmPose;
  tear: boolean;
  /** 무작위 깜빡임을 할지 */
  blinks: boolean;
  body: BodyPose;
  /** 얼굴(눈·입) 위치 살짝 옮기기 */
  face: { y: number };
}

const NEUTRAL_BODY: BodyPose = { y: 0, rotate: 0, scaleX: 1, scaleY: 1 };

const POSES: Record<CharacterState, CharacterPose> = {
  idle: { eyes: "open", arms: "rest", tear: false, blinks: true, body: NEUTRAL_BODY, face: { y: 0 } },
  typing: {
    eyes: "open",
    arms: "typing",
    tear: false,
    blinks: true,
    body: { y: 4, rotate: 0, scaleX: 1.01, scaleY: 0.985 },
    face: { y: 4 },
  },
  hit: { eyes: "dizzy", arms: "flail", tear: false, blinks: false, body: { y: 0, rotate: -7, scaleX: 1, scaleY: 1 }, face: { y: 0 } },
  win: { eyes: "happy", arms: "up", tear: false, blinks: false, body: NEUTRAL_BODY, face: { y: -4 } },
  lose: {
    eyes: "sad",
    arms: "limp",
    tear: true,
    blinks: false,
    body: { y: 8, rotate: 0, scaleX: 1.06, scaleY: 0.9 },
    face: { y: 6 },
  },
};

export const poseForState = (state: CharacterState): CharacterPose => POSES[state];

export interface ArmTransform {
  rotate: number;
  x: number;
  y: number;
  /** 뒤쪽 팔을 보일지(타이핑 때는 앞쪽 팔 그림으로 바꾼다) */
  visible: boolean;
}

const ARM: Record<ArmPose, Record<Side, ArmTransform>> = {
  rest: { left: { rotate: 0, x: 0, y: 0, visible: true }, right: { rotate: 0, x: 0, y: 0, visible: true } },
  typing: { left: { rotate: -25, x: 6, y: 10, visible: false }, right: { rotate: -25, x: 6, y: 10, visible: false } },
  up: { left: { rotate: 96, x: -10, y: -130, visible: true }, right: { rotate: 92, x: -10, y: -130, visible: true } },
  limp: { left: { rotate: -14, x: -10, y: 18, visible: true }, right: { rotate: -12, x: -10, y: 18, visible: true } },
  flail: { left: { rotate: 56, x: 0, y: -24, visible: true }, right: { rotate: 34, x: 0, y: -10, visible: true } },
};

export const armTransform = (pose: ArmPose, side: Side): ArmTransform => ARM[pose][side];

const LEG: Record<CharacterState, Record<Side, number>> = {
  idle: { left: 0, right: 0 },
  typing: { left: 0, right: 0 },
  hit: { left: 14, right: -6 },
  win: { left: 9, right: 9 },
  lose: { left: -3, right: -3 },
};

export const legTransform = (state: CharacterState, side: Side): { rotate: number } => ({ rotate: LEG[state][side] });

/** 깜빡이는 중이면 뜬 눈만 감은 선으로 바꾼다 */
export const eyesToShow = (base: EyeVariant, blinking: boolean): EyeVariant => (base === "open" && blinking ? "blink" : base);

export interface MotionPlan {
  /** 숨쉬듯 늘었다 줄기(반복) */
  breathe: boolean;
  blink: boolean;
  /** 키마다 몸이 살짝 눌림 */
  tapBounce: boolean;
  shake: boolean;
  /** 들어올 때 크게 점프 */
  jump: boolean;
  /** 작은 깡충 반복 */
  hopLoop: boolean;
  tearSlide: boolean;
  dizzySpin: boolean;
}

const STILL: MotionPlan = {
  breathe: false,
  blink: false,
  tapBounce: false,
  shake: false,
  jump: false,
  hopLoop: false,
  tearSlide: false,
  dizzySpin: false,
};

/** 동작 줄이기면 아무것도 반복·튀기지 않고 상태의 정지 자세만 보인다 */
export const motionPlan = (state: CharacterState, reducedMotion: boolean): MotionPlan => {
  if (reducedMotion) return STILL;
  const blink = poseForState(state).blinks;
  switch (state) {
    case "idle":
      return { ...STILL, breathe: true, blink };
    case "typing":
      return { ...STILL, breathe: true, blink, tapBounce: true };
    case "hit":
      return { ...STILL, shake: true, dizzySpin: true };
    case "win":
      return { ...STILL, jump: true, hopLoop: true };
    case "lose":
      return { ...STILL, breathe: true, tearSlide: true };
  }
};

export type PoseTransition =
  | { type: "spring"; stiffness: number; damping: number; mass?: number; delay?: number }
  | { type: "tween"; duration: number };

export type TransitionKind = "body" | "limb" | "fade";

const SPRINGS: Record<TransitionKind, PoseTransition> = {
  // 몸: 살짝 넘쳤다 돌아오는 정도
  body: { type: "spring", stiffness: 260, damping: 17 },
  // 팔다리: 덜 감쇠 + 조금 늦게 → 몸을 따라 흔들리며 멈춘다(follow-through)
  limb: { type: "spring", stiffness: 300, damping: 11, delay: 0.04 },
  fade: { type: "spring", stiffness: 500, damping: 30 },
};

export const poseTransition = (kind: TransitionKind, reducedMotion: boolean): PoseTransition => {
  if (!reducedMotion) return SPRINGS[kind];
  return { type: "tween", duration: kind === "fade" ? 0.15 : 0 };
};
