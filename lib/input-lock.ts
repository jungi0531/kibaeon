/**
 * 실시간 게임 입력창 공통 판정(순수).
 * iOS Safari 는 readOnly 입력창을 탭해도 가상 키보드를 띄우지 않고, 제스처 밖의 비동기 focus() 로도 띄우지 않는다.
 * 그래서 카운트다운 중에도 입력창을 열어 두고(readOnly: false) 입력만 시작 뒤로 미룬다. 배터리·맞대결이 같이 쓴다.
 */

/**
 * 시작되는 순간(입력 불가 → 가능) 카운트다운 중 친 글자를 어떻게 할지.
 * 조합 중에 값을 강제로 바꾸면 IME 가 깨지므로 조합이 끝난 뒤로 미룬다.
 */
export const countdownLeftover = (value: string, composing: boolean): "none" | "clear" | "defer" => {
  if (value === "") return "none";
  return composing ? "defer" : "clear";
};

/**
 * 새 입력값을 어디로 보낼지.
 * - apply: 세션에 반영(글자 수·타수·진행도·오타·완료 판정)
 * - draft: 화면(입력창)에만 두고 세션에는 반영하지 않음(카운트다운 중, 또는 시작 순간 조합 중이던 글자)
 * - clear: 시작 순간 조합 중이던 글자가 확정됨 → 반영하지 않고 비움
 */
export const countdownInputRoute = ({
  accepting,
  pendingClear,
  composing,
}: {
  accepting: boolean;
  pendingClear: boolean;
  composing: boolean;
}): "apply" | "draft" | "clear" => {
  if (!accepting) return "draft";
  if (!pendingClear) return "apply";
  return composing ? "draft" : "clear";
};

/**
 * 게임 화면 빈 곳을 눌렀을 때 입력창에 포커스할지(사용자 제스처 안에서 동기 focus → iOS 키보드가 열린다).
 * 입력창·버튼 같은 상호작용 요소 위는 기본 동작 그대로, 마우스는 건드리지 않는다(데스크톱 텍스트 선택 유지).
 */
export const tapFocusesInput = ({ canFocus, pointerType, onInteractive }: { canFocus: boolean; pointerType: string; onInteractive: boolean }): boolean =>
  canFocus && !onInteractive && pointerType !== "mouse";
