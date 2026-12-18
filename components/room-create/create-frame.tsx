"use client";

/**
 * 방 만들기 공통 틀(맞대결·배터리·퀴즈). 위에서부터 모드별 옵션 → (아래로 붙은) 닉네임 영역 + 만들기 버튼.
 * 세 모드가 같은 틀·같은 문구 톤·같은 버튼을 쓰고, 닉네임 영역은 lib/lobby/create-card 의 상태대로 그린다.
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { NicknameField } from "@/components/duel/nickname-form";
import { Keycap, KeycapLink } from "@/components/paper/keycap";
import { withPreview } from "@/lib/auth/preview";
import { welcomeHref } from "@/lib/auth/welcome";
import { normalizeNickname } from "@/lib/duel/identity";
import { createCtaLabel, submittedNickname, type CreateIdentity, type CreateMode } from "@/lib/lobby/create-card";

const NICKNAME_NAME = "nickname";

export function CreateRoomFrame({
  mode,
  identity,
  options,
  showProfileNickname,
  preview = false,
  onCreate,
}: {
  mode: CreateMode;
  identity: CreateIdentity;
  /** 모드별 옵션(공개 설정·단어 모음·문제 수) */
  options: ReactNode;
  /** 로그인 닉네임·바꾸기 줄. 로비는 왼쪽 프로필 카드에 이미 있어서 끈다 */
  showProfileNickname: boolean;
  preview?: boolean;
  onCreate: (nickname: string) => void;
}) {
  const testId = `${mode}-create`;
  const label = createCtaLabel(mode);

  return (
    <form
      data-create-frame={mode}
      className="flex h-full flex-1 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const nickname = submittedNickname(identity, new FormData(e.currentTarget).get(NICKNAME_NAME));
        if (nickname) onCreate(nickname);
      }}
    >
      {identity.kind !== "setup" && options}
      <div data-create-footer className="mt-auto flex flex-col gap-3">
        {identity.kind === "loading" ? (
          <LoadingFooter testId={testId} />
        ) : identity.kind === "setup" ? (
          <SetupFooter mode={mode} />
        ) : identity.kind === "profile" ? (
          <>
            {showProfileNickname && <ProfileLine nickname={identity.nickname} preview={preview} />}
            <SubmitKey testId={testId} label={label} />
          </>
        ) : (
          <GuestFooter key={identity.initial} initial={identity.initial} testId={testId} label={label} />
        )}
      </div>
    </form>
  );
}

function SubmitKey({ testId, label, disabled = false }: { testId: string; label: string; disabled?: boolean }) {
  return (
    <Keycap type="submit" variant="primary" size="lg" disabled={disabled} data-testid={`${testId}-submit`} className="w-full">
      {label}
    </Keycap>
  );
}

function GuestFooter({ initial, testId, label }: { initial: string; testId: string; label: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <NicknameField name={NICKNAME_NAME} value={value} onChange={setValue} testId={`${testId}-input`} />
      <SubmitKey testId={testId} label={label} disabled={!normalizeNickname(value)} />
    </>
  );
}

/** 게스트 입력칸 자리를 미리 잡아 두어(대부분 게스트) 불러온 뒤 버튼이 움직이지 않게 한다 */
function LoadingFooter({ testId }: { testId: string }) {
  return (
    <>
      <div data-reserve aria-hidden inert className="invisible">
        <NicknameField value="" readOnly />
      </div>
      <SubmitKey testId={testId} label="불러오는 중…" disabled />
    </>
  );
}

function SetupFooter({ mode }: { mode: CreateMode }) {
  return (
    <>
      <p className="text-sm">방을 만들기 전에 다른 사람에게 보일 닉네임을 정해요.</p>
      <KeycapLink href={welcomeHref(`/${mode}`)} variant="primary" size="lg" className="w-full">
        닉네임 정하기
      </KeycapLink>
    </>
  );
}

function ProfileLine({ nickname, preview }: { nickname: string; preview: boolean }) {
  return (
    <p className="text-sm text-muted">
      <span className="font-semibold text-fg">{nickname}</span> 닉네임으로 만들어요.{" "}
      <Link href={withPreview("/me", preview)} className="underline underline-offset-4 hover:text-fg">
        바꾸기
      </Link>
    </p>
  );
}
