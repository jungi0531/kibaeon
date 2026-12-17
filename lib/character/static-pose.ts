/**
 * 키캡 캐릭터의 정지 그림(결과 카드용) 자세 (순수).
 * 움직이는 캐릭터와 같은 pose.ts 값을 SVG transform 속성 문자열로 바꾼다.
 * Motion 은 transform-box: fill-box 기준(기준점 = 상자 가운데)으로 CSS 순서(이동 → 회전 → 크기)로 그리므로 같은 순서로 쓴다.
 */
import { armTransform, legTransform, poseForState, type ArmTransform, type BodyPose, type CharacterState, type EyeVariant, type Side } from "./pose";

export interface Transform2D {
  x?: number;
  y?: number;
  rotate?: number;
  scaleX?: number;
  scaleY?: number;
}

const num = (n: number): string => String(Math.round(n * 1000) / 1000);

/** 기준점 둘레의 이동·회전·크기 → SVG transform. 아무 변화가 없으면 빈 문자열 */
export const pivotTransform = (t: Transform2D, pivot: { x: number; y: number }): string => {
  const { x = 0, y = 0, rotate = 0, scaleX = 1, scaleY = 1 } = t;
  const parts: string[] = [];
  if (x !== 0 || y !== 0) parts.push(`translate(${num(x)} ${num(y)})`);
  const turns = rotate !== 0;
  const scales = scaleX !== 1 || scaleY !== 1;
  if (turns || scales) {
    parts.push(`translate(${num(pivot.x)} ${num(pivot.y)})`);
    if (turns) parts.push(`rotate(${num(rotate)})`);
    if (scales) parts.push(`scale(${num(scaleX)} ${num(scaleY)})`);
    parts.push(`translate(${num(-pivot.x)} ${num(-pivot.y)})`);
  }
  return parts.join(" ");
};

export interface StaticPose {
  /** 깜빡임 없는 기본 눈 */
  eyes: Exclude<EyeVariant, "blink">;
  tear: boolean;
  body: BodyPose;
  faceY: number;
  arms: Record<Side, ArmTransform>;
  legs: Record<Side, number>;
  /** 앞쪽 타이핑 팔을 그릴지 */
  typingArms: boolean;
}

export const staticPose = (state: CharacterState): StaticPose => {
  const pose = poseForState(state);
  const eyes = pose.eyes === "blink" ? "open" : pose.eyes;
  return {
    eyes,
    tear: pose.tear,
    body: pose.body,
    faceY: pose.face.y,
    arms: { left: armTransform(pose.arms, "left"), right: armTransform(pose.arms, "right") },
    legs: { left: legTransform(state, "left").rotate, right: legTransform(state, "right").rotate },
    typingArms: pose.arms === "typing",
  };
};
