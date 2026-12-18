/**
 * 움직이지 않는 키캡 캐릭터(결과 카드용). 움직이는 KeycapCharacter 와 같은 부위 그림·자세 값을 쓰고,
 * Motion 대신 SVG transform 속성으로 자세를 잡는다. 글자가 없어 글꼴 없이도 그대로 그림이 된다.
 */
import type { CharacterId } from "@/lib/characters";
import type { CharacterState, Side } from "@/lib/character/pose";
import { pivotTransform, staticPose } from "@/lib/character/static-pose";
import { MIRROR, PIVOT, VIEWBOX } from "./geometry";
import { Arm, HappyEyes, KeycapBody, Leg, MOUTHS, OpenEyes, SadEyes, Tear, TypingArm } from "./parts";

const SIDES: readonly Side[] = ["left", "right"];

/** 래스터용 기본 크기(뷰박스 비율 그대로) */
export const STATIC_CHARACTER_SIZE = { width: VIEWBOX.width, height: VIEWBOX.height } as const;

export function StaticKeycapCharacter({ state, character = "mieum", ...rest }: { state: CharacterState; character?: CharacterId } & Record<`data-${string}`, string>) {
  const pose = staticPose(state);
  const Mouth = MOUTHS[character];
  const mirrored = (side: Side, node: React.ReactNode) => (side === "right" ? <g transform={MIRROR}>{node}</g> : node);
  const t = (v: Parameters<typeof pivotTransform>[0], p: { x: number; y: number }) => pivotTransform(v, p) || undefined;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.width} ${VIEWBOX.height}`}
      width={STATIC_CHARACTER_SIZE.width}
      height={STATIC_CHARACTER_SIZE.height}
      overflow="visible"
      aria-hidden
      {...rest}
    >
      <g transform={t(pose.body, PIVOT.feet)}>
        {SIDES.map((side) => (
          <g key={`leg-${side}`}>{mirrored(side, <g transform={t({ rotate: pose.legs[side] }, PIVOT.hip)}><Leg /></g>)}</g>
        ))}
        {SIDES.map((side) => {
          const a = pose.arms[side];
          if (!a.visible) return null;
          return <g key={`arm-${side}`}>{mirrored(side, <g transform={t(a, PIVOT.shoulder)}><Arm /></g>)}</g>;
        })}
        <KeycapBody />
        <g transform={t({ y: pose.faceY }, PIVOT.eyes)}>
          <Mouth />
          {pose.eyes === "happy" ? <HappyEyes /> : pose.eyes === "sad" ? <SadEyes /> : <OpenEyes />}
          {pose.tear && <Tear />}
        </g>
        {pose.typingArms && SIDES.map((side) => <g key={`typing-${side}`}>{mirrored(side, <TypingArm />)}</g>)}
      </g>
    </svg>
  );
}
