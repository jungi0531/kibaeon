/** 없는 방 안내(대결·배터리·퀴즈 공통). "방이 가득 찼어요" 화면과 같은 모양 */
import { KeycapLink } from "@/components/paper/keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";

export function RoomNotFound({ createHref, createLabel }: { createHref: string; createLabel: string }) {
  return (
    <SketchPanel data-testid="room-not-found" className="flex flex-col gap-4 p-6 lg:mx-auto lg:w-full lg:max-w-xl lg:p-10">
      <h2 className={`${titleClass} text-3xl lg:text-4xl`}>없는 방이에요</h2>
      <p className="text-muted">방이 이미 끝났거나, 방 코드·게임 모드가 맞지 않을 수 있어요.</p>
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        <KeycapLink href="/" variant="primary" size="lg">
          로비로 돌아가기
        </KeycapLink>
        <KeycapLink href={createHref} size="lg">
          {createLabel}
        </KeycapLink>
      </div>
    </SketchPanel>
  );
}
