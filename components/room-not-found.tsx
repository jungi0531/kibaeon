"use client";

/** 없는 방 안내(대결·배터리·퀴즈 공통). "방이 가득 찼어요" 화면과 같은 모양 */
import { Keycap, KeycapLink } from "@/components/paper/keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";

/** "다시 시도" 동작: 주입한 onRetry, 없으면 페이지 새로고침(느린 망에서 방장 새로고침 중 오탐일 때 바로 다시 들어가기) */
export const retryAction =
  (onRetry?: () => void): (() => void) =>
  () => {
    if (onRetry) onRetry();
    else window.location.reload();
  };

export function RoomNotFound({
  createHref,
  createLabel,
  onRetry,
}: {
  createHref: string;
  createLabel: string;
  onRetry?: () => void;
}) {
  return (
    <SketchPanel data-testid="room-not-found" className="flex flex-col gap-4 p-6 lg:mx-auto lg:w-full lg:max-w-xl lg:p-10">
      <h2 className={`${titleClass} text-3xl lg:text-4xl`}>없는 방이에요</h2>
      <p className="text-muted">방이 이미 끝났거나, 방 코드·게임 모드가 맞지 않을 수 있어요.</p>
      <p className="text-sm text-muted">방장이 새로고침 중이었다면 잠시 뒤 다시 시도해 보세요.</p>
      <div className="flex flex-col gap-2">
        <Keycap data-testid="room-not-found-retry" variant="primary" size="lg" className="w-full" onClick={retryAction(onRetry)}>
          다시 시도
        </Keycap>
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          <KeycapLink href="/">로비로 돌아가기</KeycapLink>
          <KeycapLink href={createHref}>{createLabel}</KeycapLink>
        </div>
      </div>
    </SketchPanel>
  );
}
