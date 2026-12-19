/** 손으로 그린 듯 살짝 삐뚤한 선 아이콘(이모지 대신). 장식이면 aria-hidden, 의미가 있으면 label */
import type { ReactNode } from "react";

function Icon({ label, className = "h-4 w-4", children }: { label?: string; className?: string; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {children}
    </svg>
  );
}

type P = { label?: string; className?: string };

export const PeopleIcon = (p: P) => (
  <Icon {...p}>
    <path d="M8.8 11.2c-1.9.1-3.2-1.5-3.1-3.3.1-1.9 1.6-3.1 3.3-3 1.8.1 3 1.6 2.9 3.4-.1 1.7-1.4 2.9-3.1 2.9Z" />
    <path d="M3.2 19.6c.2-3.3 2.6-5.6 5.7-5.5 3 .1 5.2 2.4 5.3 5.6" />
    <path d="M15.6 4.9c1.6-.2 2.9 1.1 3 2.7.1 1.7-1.1 3-2.7 3.1" />
    <path d="M17.2 14.2c2.1.5 3.5 2.6 3.6 5.2" />
  </Icon>
);

export const HourglassIcon = (p: P) => (
  <Icon {...p}>
    <path d="M6.2 3.4c4 .2 7.8-.1 11.7.1" />
    <path d="M6 20.6c4-.2 7.9.1 11.9-.1" />
    <path d="M7.4 3.6c-.3 3.6 1.5 5.7 4.5 8.3 3-2.4 4.8-4.6 4.6-8.2" />
    <path d="M7.3 20.4c-.1-3.5 1.7-5.8 4.6-8.4 2.9 2.7 4.7 4.8 4.6 8.4" />
    <path d="M10 18.6c1.3-.9 2.8-.9 4 .1" />
  </Icon>
);

export const CrownIcon = (p: P) => (
  <Icon {...p}>
    <path d="M4.2 17.8 3.4 7.6l4.9 4.1 3.8-6.4 3.6 6.5 5-4-1 10.2c-5.2.4-10.3.3-15.5-.2Z" />
    <path d="M4.6 20.6c5 .3 10 .3 14.9-.1" />
  </Icon>
);

export const LockIcon = (p: P) => (
  <Icon {...p}>
    <path d="M5.2 11c4.6-.3 9.1-.2 13.6.1.3 3.1.2 6.1-.1 9.1-4.5.3-9 .2-13.4-.1-.3-3-.3-6 0-9.1Z" />
    <path d="M8.2 10.8c-.3-3.5.9-6.2 3.8-6.3 2.9-.1 4.1 2.6 3.8 6.2" />
    <path d="M12 14.6v2.4" />
  </Icon>
);

/** 게임중: 번개 모양 */
export const BoltIcon = (p: P) => (
  <Icon {...p}>
    <path d="M13.4 2.8 5.6 13.4l5.6.2-1.4 8 8.4-11.1-5.7-.1 1-7.6Z" />
  </Icon>
);

export const DoorIcon = (p: P) => (
  <Icon {...p}>
    <path d="M6.2 20.8c-.2-5.8-.1-11.6.2-17.4 3.8-.2 7.5-.1 11.3.1.2 5.8.2 11.6-.1 17.3" />
    <path d="M3.8 20.9c5.6.1 11.1.1 16.5-.1" />
    <path d="M14.4 12.2h.1" strokeWidth={2.6} />
  </Icon>
);

export const ArrowLeftIcon = (p: P) => (
  <Icon {...p}>
    <path d="M19.6 12.3c-5-.3-9.9-.2-14.9.1" />
    <path d="M10.2 6.4 4.5 12.3l5.9 5.5" />
  </Icon>
);

export const SpeakerIcon = ({ muted, ...p }: P & { muted?: boolean }) => (
  <Icon {...p}>
    <path d="M3.6 9.4c1.5-.1 2.9-.1 4.4 0l4.6-4.3c.4 4.6.4 9.3 0 13.9L8 14.7c-1.5.1-2.9.1-4.4 0-.2-1.8-.2-3.6 0-5.3Z" />
    {muted ? (
      <>
        <path d="m16 9.2 4.6 5.6" />
        <path d="m20.5 9.1-4.4 5.8" />
      </>
    ) : (
      <>
        <path d="M15.8 9.1c1.3 1.8 1.4 4 0 5.9" />
        <path d="M18.4 6.6c2.6 3.1 2.7 7.6.1 10.9" />
      </>
    )}
  </Icon>
);

/** 설정: 손으로 그린 톱니바퀴 */
export const GearIcon = (p: P) => (
  <Icon {...p}>
    <path d="M12 5.7c3.6-.1 6.4 2.8 6.3 6.4-.1 3.5-2.9 6.3-6.4 6.2-3.5 0-6.2-2.9-6.2-6.4.1-3.4 2.9-6.2 6.3-6.2Z" />
    <path d="M12 9.7c1.3 0 2.4 1 2.3 2.4 0 1.3-1.1 2.3-2.4 2.3-1.3-.1-2.3-1.1-2.2-2.4 0-1.3 1-2.3 2.3-2.3Z" />
    <path d="M12 5.6V3.1M12.1 18.4v2.5M5.7 12H3.2M18.3 12.1h2.5M16.5 7.5l1.8-1.8M7.5 7.4 5.7 5.7M16.4 16.5l1.8 1.8M7.6 16.5l-1.8 1.9" strokeWidth={2.6} />
  </Icon>
);

/** 화면 테마 "시스템": 모니터 */
export const MonitorIcon = (p: P) => (
  <Icon {...p}>
    <path d="M3.4 4.9c5.8-.3 11.5-.3 17.2.1.3 3.6.3 7.2-.1 10.7-5.7.3-11.4.3-17-.1-.4-3.5-.4-7.1-.1-10.7Z" />
    <path d="M10.2 16c-.1 1.4-.4 2.6-1 3.6M13.9 16c.1 1.4.4 2.6 1 3.6" />
    <path d="M7.4 20.1c3.1.2 6.1.2 9.2-.1" />
  </Icon>
);

/** 화면 테마 "라이트": 해 */
export const SunIcon = (p: P) => (
  <Icon {...p}>
    <path d="M12 7.6c2.5-.1 4.5 1.9 4.4 4.4 0 2.4-2 4.4-4.5 4.3-2.4 0-4.3-2-4.3-4.4.1-2.4 2-4.3 4.4-4.3Z" />
    <path
      d="M12 2.9v1.9M12.1 19.2v1.9M2.9 12h1.9M19.2 12.1h1.9M5.5 5.6l1.4 1.3M17.1 17.2l1.4 1.3M18.5 5.5l-1.3 1.4M6.9 17.1l-1.4 1.4"
      strokeWidth={2.2}
    />
  </Icon>
);

/** 화면 테마 "다크": 초승달 */
export const MoonIcon = (p: P) => (
  <Icon {...p}>
    <path d="M19.6 14.6c-1.1 3.4-4.3 5.8-7.9 5.7-4.5-.1-8.1-3.8-8-8.4.1-3.6 2.4-6.6 5.7-7.7-.9 1.4-1.3 3-1.2 4.7.2 4.5 4 7.9 8.5 7.6 1-.1 2-.4 2.9-1.9Z" />
    <path d="M16.8 3.6v2.6M15.5 4.9h2.6" strokeWidth={1.6} />
  </Icon>
);

export const PencilIcon = (p: P) => (
  <Icon {...p}>
    <path d="M4.2 19.8 5 15.6 15.8 4.7c1-.9 2.4-.8 3.3.2.9.9.9 2.3 0 3.2L8.3 19c-1.4.4-2.7.6-4.1.8Z" />
    <path d="m13.9 6.7 3.4 3.3" />
  </Icon>
);

export const KeyboardIcon = (p: P) => (
  <Icon {...p}>
    <path d="M3 7.2c6-.3 12-.3 18 .1.3 3.2.3 6.4-.1 9.6-6 .3-12 .3-17.9-.1-.3-3.2-.3-6.4 0-9.6Z" />
    <path d="M6.6 10.4h.1M10 10.3h.1M13.6 10.4h.1M17.2 10.3h.1" strokeWidth={2.4} />
    <path d="M8 14c2.7.2 5.3.2 8-.1" />
  </Icon>
);

/**
 * 구글 G: 색연필로 칠한 듯 살짝 바랜 네 색 선 + 바깥 잉크 테두리(currentColor 라 다크 모드에서도 보인다).
 * 다른 선 아이콘과 같은 24 격자·둥근 끝. 장식용이라 버튼 글자("구글로 로그인")가 이름을 대신한다.
 */
export const GoogleIcon = ({ label, className = "h-4 w-4" }: P) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`shrink-0 ${className}`}
    role={label ? "img" : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : true}
  >
    {/* 잉크 테두리 */}
    <path
      d="M17.5 7.3A7.1 6.9 0 1 0 19.2 12.2H12.6"
      stroke="currentColor"
      strokeWidth={4.6}
    />
    {/* 색 선: 빨강(위) → 노랑(왼쪽) → 초록(아래) → 파랑(오른쪽 + 가로획) */}
    <path d="M17.5 7.3A7.1 6.9 0 0 0 5.9 8.6" stroke="#c95a4b" strokeWidth={2.3} />
    <path d="M5.9 8.6A7 7.1 0 0 0 6 15.6" stroke="#d6a73e" strokeWidth={2.3} />
    <path d="M6 15.6A7.1 6.9 0 0 0 17.4 16.4" stroke="#55965f" strokeWidth={2.3} />
    <path d="M17.4 16.4A7.1 7 0 0 0 19.2 12.2H12.6" stroke="#4d7fbf" strokeWidth={2.3} />
  </svg>
);

export const ShareIcon = (p: P) => (
  <Icon {...p}>
    <path d="M12.1 14.6c-.1-3.4.1-6.9-.1-10.3" />
    <path d="M8.3 7.9c1.3-1.3 2.4-2.6 3.8-3.8 1.3 1.2 2.5 2.5 3.7 3.8" />
    <path d="M7.6 11.1c-1.6 0-2.5.6-2.5 2.2.1 2 0 4 .1 5.9.1 1.1.8 1.6 1.9 1.6 3.4.1 6.6-.1 9.9 0 1.2 0 1.9-.6 1.9-1.8.1-2 0-3.8 0-5.8 0-1.5-.8-2.1-2.4-2.1" />
  </Icon>
);

export const DownloadIcon = (p: P) => (
  <Icon {...p}>
    <path d="M12 3.8c.1 3.6-.1 7.3.1 10.9" />
    <path d="M8 11c1.4 1.3 2.6 2.6 4 3.9 1.3-1.3 2.6-2.6 3.9-3.9" />
    <path d="M4.6 15.6c0 1.4-.1 2.7.1 4 .1.7.6 1 1.3 1 3.9.1 7.9-.1 11.9 0 .8 0 1.4-.4 1.4-1.2.1-1.3 0-2.5 0-3.8" />
  </Icon>
);

export const LinkIcon = (p: P) => (
  <Icon {...p}>
    <path d="M10.3 13.8c1.4 1.5 3.6 1.5 5 .1l2.9-2.9c1.4-1.5 1.3-3.6-.1-5-1.4-1.3-3.5-1.4-4.9 0l-1.1 1.1" />
    <path d="M13.7 10.2c-1.4-1.5-3.6-1.5-5-.1l-2.9 2.9c-1.4 1.5-1.3 3.6.1 5 1.4 1.3 3.5 1.4 4.9 0l1.1-1.1" />
  </Icon>
);

export const QuizIcon = (p: P) => (
  <Icon {...p}>
    <path d="M5.2 4.2c4.5-.2 9.1.1 13.6-.1 1 .1 1.6.7 1.6 1.7-.1 4.1.1 8.3-.1 12.4 0 1-.6 1.6-1.6 1.6-4.5.1-9-.1-13.5.1-1 0-1.6-.6-1.6-1.6.1-4.1-.1-8.3.1-12.5 0-.9.6-1.6 1.5-1.6Z" />
    <path d="M9.6 9.5c.2-1.4 1.3-2.3 2.7-2.2 1.4.1 2.4 1 2.3 2.3-.1 1.1-.8 1.7-1.8 2.2-.6.3-.9.8-.9 1.6" />
    <circle cx="12" cy="16.6" r=".8" fill="currentColor" stroke="none" />
  </Icon>
);

/** 하트(벽 뚫기 목숨). filled 면 속을 칠한다(색은 currentColor) */
export const HeartIcon = ({ filled, ...p }: P & { filled?: boolean }) => (
  <Icon {...p}>
    <path
      d="M12 19.6c-3.6-2.5-7.9-5.6-8.1-9.6-.1-2.6 1.8-4.6 4.2-4.6 1.7 0 3 .9 3.9 2.4.9-1.5 2.3-2.5 4-2.4 2.4.1 4.2 2.1 4.1 4.7-.2 3.9-4.5 7-8.1 9.5Z"
      fill={filled ? "currentColor" : "none"}
    />
  </Icon>
);

export const CheckIcon = (p: P) => (
  <Icon {...p}>
    <path d="M4.6 12.8c1.6 1.4 3 2.9 4.3 4.6 2.9-4.4 6.2-8.3 10.5-11.6" />
  </Icon>
);

export const CrossIcon = (p: P) => (
  <Icon {...p}>
    <path d="M6 6.2c4.1 3.7 8 7.6 11.8 11.7" />
    <path d="M17.9 5.9c-4.2 3.8-8.1 7.8-11.8 12" />
  </Icon>
);

/** 종이 벽 + 가운데 문 */
export const WallIcon = (p: P) => (
  <Icon {...p}>
    <path d="M3.4 5.2c5.8-.3 11.5-.2 17.2.1.2 4.6.2 9.2 0 13.8-5.7.2-11.4.2-17.2-.1-.2-4.6-.2-9.2 0-13.8Z" />
    <path d="M9.6 19.1c-.1-2.9 0-5.6.1-8.2 1.6-.2 3.2-.2 4.8 0 .1 2.7.1 5.4 0 8.1" />
    <path d="M3.6 10.1c1.8-.1 3.6 0 5.4.1M15.2 10.2c1.8-.1 3.6-.1 5.3 0M7 5.4l-.1 4.6M17 5.5l.1 4.6" />
  </Icon>
);
