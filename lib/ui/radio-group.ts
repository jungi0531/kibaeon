/**
 * 라디오 그룹 키보드 패턴(WAI-ARIA): 화살표로 앞뒤(끝에서 돌기), Home/End 로 처음·끝.
 * 이동할 칸 번호를 돌려주고, 상관없는 키면 null(기본 동작 유지).
 */
export const radioKeyIndex = (key: string, current: number, count: number): number | null => {
  if (count <= 0) return null;
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return current < 0 ? 0 : (current + 1) % count;
    case "ArrowLeft":
    case "ArrowUp":
      return current < 0 ? count - 1 : (current - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
};
