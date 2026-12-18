import Image from "next/image";

/** 손그림 주홍 출석 도장(투명 PNG, 밝은·어두운 종이 모두에서 보인다). 이미지 파일은 바꾸지 않는다 */
export const STAMP_SRC = "/images/daily/attendance-stamp.png";

/**
 * 도장 그림. press 면 위에서 묵직하게 내려와 "쾅" 찍히는 애니메이션(.stamp-press, 움직임 줄이기 설정이면 꺼짐).
 * alt 가 비면 장식(옆 글자가 뜻을 말해 줄 때).
 */
export function StampMark({
  size,
  alt = "",
  press = false,
  className = "",
  priority = false,
}: {
  /** 화면에 그릴 px(정사각형) */
  size: number;
  alt?: string;
  press?: boolean;
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src={STAMP_SRC}
      alt={alt}
      width={size}
      height={size}
      priority={priority}
      draggable={false}
      className={`pointer-events-none select-none ${press ? "stamp-press" : ""} ${className}`}
    />
  );
}
