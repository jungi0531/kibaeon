/**
 * 키캡 캐릭터 부위 그림(정적 SVG). 원화를 손으로 따라 그린 경로로, 일부러 살짝 흔들리게 점을 찍었다.
 * 좌표는 원화 1024px 기준. 움직임은 keycap-character.tsx 가 Motion 으로 붙인다.
 */
import type { ComponentType } from "react";
import type { CharacterId } from "@/lib/characters";
import { spiralPath } from "@/lib/character/spiral";
import { PIVOT } from "./geometry";
import { KEYCAP_PALETTE as C, STROKE } from "./palette";

const line = { stroke: C.ink, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** 기준점을 가운데로 하는 투명 상자: fill-box 의 가운데를 기준점에 맞춘다 */
export function PivotBox({ x, y, r = 420 }: { x: number; y: number; r?: number }) {
  return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} fill="none" stroke="none" pointerEvents="none" />;
}

/* ------------------------------------------------------------------ 몸(키캡) */

const OUTER =
  "M338 257 C450 252 582 255 684 256 C714 258 738 286 749 314 C755 330 757 346 756 362 C758 482 754 602 757 722 C757 748 742 762 716 763 C560 767 430 761 302 764 C278 764 264 750 264 726 C262 600 266 470 263 360 C262 338 267 321 276 306 C292 282 312 260 338 257 Z";
const BOTTOM_BEVEL =
  "M320 646 L266 726 C266 750 280 762 302 763 C430 760 560 766 716 762 C742 761 755 748 755 722 L700 646 Z";
const FACE =
  "M346 264 C450 260 582 263 674 262 C692 263 700 274 700 292 C702 402 698 522 701 644 C701 664 690 675 670 675 C560 678 450 673 350 676 C330 676 318 664 318 646 C316 522 321 402 317 294 C317 275 328 265 346 264 Z";

export function KeycapBody() {
  return (
    <g>
      <path d={OUTER} fill={C.side} />
      <path d={BOTTOM_BEVEL} fill={C.bottom} />
      <path d={FACE} fill={C.face} {...line} strokeWidth={STROKE.detail} />
      {/* 아래 모서리 사선 */}
      <path d="M322 668 L272 744 M697 668 L749 744" fill="none" {...line} strokeWidth={STROKE.detail} />
      <path d={OUTER} fill="none" {...line} strokeWidth={STROKE.outline} />
    </g>
  );
}

/* ------------------------------------------------------------------ 입(글자) */

/** ㅁ: 굵은 둥근 사각 고리. 가운데 구멍은 얼굴색이 비친다(evenodd) */
function MieumMouth() {
  return (
    <path
      fillRule="evenodd"
      fill={C.ink}
      d="M414 432 C470 430 540 433 598 431 C606 431 610 436 610 444 C608 500 611 552 609 594 C609 602 604 606 596 606 C540 604 470 607 414 605 C406 605 402 600 402 592 C404 540 401 490 403 444 C403 436 407 432 414 432 Z M455 477 C490 476 522 478 556 476 L557 556 C522 557 488 555 453 557 Z"
    />
  );
}

/** TODO(ㅇ 캐릭터): 임시 그림. 원화가 나오면 따라 그린다 */
function IeungMouth() {
  return <circle cx={PIVOT.mouth.x} cy={PIVOT.mouth.y} r={64} fill="none" stroke={C.ink} strokeWidth={46} />;
}

/** TODO(ㅅ 캐릭터): 임시 그림. 원화가 나오면 따라 그린다 */
function SiotMouth() {
  return <path d="M505 444 L428 596 M505 470 L586 596" fill="none" {...line} strokeWidth={44} />;
}

/** 캐릭터 id → 입(글자) 그림. 몸·눈·팔다리는 같이 쓴다 */
export const MOUTHS = {
  mieum: MieumMouth,
  ieung: IeungMouth,
  siot: SiotMouth,
} as const satisfies Record<CharacterId, ComponentType>;

/* ------------------------------------------------------------------ 눈 */

const EYE_R = 49;
const EYES = [
  { cx: PIVOT.leftEye.x, cy: PIVOT.leftEye.y, px: 462, py: 347 },
  { cx: PIVOT.rightEye.x, cy: PIVOT.rightEye.y, px: 545, py: 346 },
] as const;

export function OpenEyes() {
  return (
    <g>
      {EYES.map((e) => (
        <g key={e.cx}>
          <circle cx={e.cx} cy={e.cy} r={EYE_R} fill={C.eyeWhite} {...line} strokeWidth={STROKE.detail} />
          <circle cx={e.px} cy={e.py} r={16} fill={C.ink} />
          <circle cx={e.px + 4.5} cy={e.py - 5} r={4.2} fill={C.eyeWhite} />
        </g>
      ))}
    </g>
  );
}

/** 감은 눈: 아래로 휜 선 하나(만화식, 눈꺼풀 없음) */
export function BlinkEyes() {
  return (
    <path
      d="M414 346 C432 364 472 366 490 346 M508 346 C526 364 566 366 584 346"
      fill="none"
      {...line}
      strokeWidth={STROKE.detail}
    />
  );
}

/** 승리: ^ ^ 위로 휜 선 */
export function HappyEyes() {
  return (
    <path
      d="M418 362 C430 330 474 328 486 362 M512 362 C524 330 568 328 580 362"
      fill="none"
      {...line}
      strokeWidth={STROKE.detail + 1}
    />
  );
}

/** 눈꺼풀 선: 원 위 두 점을 잇고 양 끝을 조금 더 뺀다 */
const lidLine = (lx: number, ly: number, rx: number, ry: number, extra = 5): string => {
  const len = Math.hypot(rx - lx, ry - ly);
  const ux = ((rx - lx) / len) * extra;
  const uy = ((ry - ly) / len) * extra;
  return `M${lx - ux} ${ly - uy} L${rx + ux} ${ry + uy}`;
};

/** 패배: 아래를 보는 둥근 눈 + 바깥쪽이 처진 윗눈꺼풀 선 */
export function SadEyes() {
  return (
    <g>
      {EYES.map((e, i) => {
        const outer = i === 0 ? -1 : 1;
        // 바깥쪽 끝(낮게)과 안쪽 끝(높게)을 원 위의 점으로 잡는다
        const ox = e.cx + outer * 45;
        const oy = e.cy - Math.sqrt(EYE_R * EYE_R - 45 * 45);
        const ix = e.cx - outer * 38;
        const iy = e.cy - Math.sqrt(EYE_R * EYE_R - 38 * 38);
        const [lx, ly, rx, ry] = outer < 0 ? [ox, oy, ix, iy] : [ix, iy, ox, oy];
        return (
          <g key={e.cx}>
            <circle cx={e.cx} cy={e.cy} r={EYE_R} fill={C.eyeWhite} {...line} strokeWidth={STROKE.detail} />
            <circle cx={e.cx - outer * 5} cy={e.cy + 22} r={14} fill={C.ink} />
            <circle cx={e.cx - outer * 5 + 4} cy={e.cy + 17} r={3.8} fill={C.eyeWhite} />
            <path d={`M${lx} ${ly} A${EYE_R} ${EYE_R} 0 0 1 ${rx} ${ry} Z`} fill={C.face} />
            <path d={lidLine(lx, ly, rx, ry)} fill="none" {...line} strokeWidth={STROKE.detail} />
          </g>
        );
      })}
    </g>
  );
}

const SPIRALS = EYES.map((e, i) => spiralPath(e.cx, e.cy, 34, i === 0 ? 2.6 : 2.4));

/** 맞음: 소용돌이 눈 하나씩(각자 가운데에서 돈다) */
export function DizzyEye({ index }: { index: 0 | 1 }) {
  return <path d={SPIRALS[index]} fill="none" {...line} strokeWidth={STROKE.detail} />;
}

/* ------------------------------------------------------------------ 눈물 */

export function Tear() {
  const { x, y } = PIVOT.tear;
  return (
    <g>
      <path
        d={`M${x} ${y - 20} C${x + 5} ${y - 10} ${x + 13} ${y - 2} ${x + 13} ${y + 7} A13 13 0 0 1 ${x - 13} ${y + 7} C${x - 13} ${y - 2} ${x - 5} ${y - 10} ${x} ${y - 20} Z`}
        fill={C.tear}
        {...line}
        strokeWidth={STROKE.fine}
      />
      <path d={`M${x - 6} ${y + 4} Q${x - 6} ${y + 11} ${x - 1} ${y + 13}`} fill="none" stroke={C.tearShine} strokeWidth={2.6} strokeLinecap="round" />
    </g>
  );
}

/* ------------------------------------------------------------------ 팔다리(왼쪽 그림, 오른쪽은 반전) */

/** 내린 팔: 몸 뒤에서 나와 바깥 아래로, 끝은 벙어리장갑 손 */
/** 원화보다 살짝 작게 따라 그려서 어깨 기준으로 키운다 */
const ARM_SCALE = 1.18;
const armScale = `matrix(${ARM_SCALE} 0 0 ${ARM_SCALE} ${PIVOT.shoulder.x * (1 - ARM_SCALE)} ${PIVOT.shoulder.y * (1 - ARM_SCALE)})`;

export function Arm() {
  return (
    <g transform={armScale}>
      <path
        d="M276 586 C256 592 236 612 220 640 C206 662 194 680 189 698 C185 712 192 720 201 714 C204 724 216 726 220 714 C226 722 237 718 235 706 C243 708 250 699 244 690 C240 684 234 686 232 690 C238 672 250 652 268 640 C271 639 274 638 276 638 A26 26 0 0 0 276 586 Z"
        fill={C.limb}
        {...line}
        strokeWidth={STROKE.detail / ARM_SCALE}
      />
      <path d="M262 628 C248 642 238 660 232 680" fill="none" stroke={C.limbShade} strokeWidth={8} strokeLinecap="round" />
    </g>
  );
}

/** 타이핑 팔: 몸 앞으로 둥글게 감싸 손이 아래쪽 비탈 위에 온다(입을 가리지 않는다) */
export function TypingArm() {
  return (
    <g>
      <path
        d="M286 540 C252 566 244 618 262 652 C276 678 304 692 334 692 C336 706 344 718 354 716 C358 726 372 726 374 714 C380 722 394 718 392 706 C400 704 405 694 399 685 C393 673 379 669 367 671 C357 665 345 665 337 669 C314 667 296 650 293 622 C291 598 296 578 306 562 C308 552 298 538 286 540 Z"
        fill={C.limb}
        {...line}
        strokeWidth={STROKE.detail}
      />
      <path d="M268 600 C266 626 276 650 296 664" fill="none" stroke={C.limbShade} strokeWidth={8} strokeLinecap="round" />
    </g>
  );
}

/** 다리: 짧은 장화, 발끝은 바깥쪽 */
export function Leg() {
  return (
    <path
      d="M420 744 C419 768 418 792 416 812 C404 818 394 828 396 842 C398 852 412 855 430 853 C448 852 466 851 470 840 C472 828 465 818 463 808 C461 790 462 768 464 744 Z"
      fill={C.limb}
      {...line}
      strokeWidth={STROKE.detail}
    />
  );
}

/* ------------------------------------------------------------------ 맞음 표시(머리 위 소용돌이·반짝) */

export function DizzyMarks() {
  return (
    <g fill="none" {...line} strokeWidth={STROKE.detail - 1}>
      <path d={spiralPath(352, 206, 22, 2.2)} />
      <path d={spiralPath(668, 196, 20, 2)} />
      <path d="M292 270 L292 292 M281 281 L303 281 M728 250 L728 272 M717 261 L739 261 M510 168 L510 186 M501 177 L519 177" />
    </g>
  );
}
