"use client";

/**
 * 단어 퀴즈전 방 만들기·코드로 들어가기(/quiz 및 로비 시트).
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { NicknameForm } from "@/components/duel/nickname-form";
import { useGuest } from "@/components/duel/use-guest";
import { Keycap, KeycapLink } from "@/components/paper/keycap";
import { textFieldBase } from "@/components/ui";
import { useAuth } from "@/components/use-auth";
import { needsNicknameSetup, signedInProfile } from "@/lib/auth/state";
import { welcomeHref } from "@/lib/auth/welcome";
import { saveNickname } from "@/lib/duel/guest-store";
import { generateRoomCode, isValidRoomCode, normalizeRoomCode, ROOM_CODE_LENGTH } from "@/lib/duel/room-code";
import { DEFAULT_QUIZ_COUNT, serializeQuizCountParam, type QuizQuestionCount } from "@/lib/quiz/config";
import { rememberCreatedRoom } from "@/lib/realtime/created-room-store";
import { QuizCountPicker } from "./quiz-count-picker";

function useCreateQuizRoom(count: QuizQuestionCount) {
  const router = useRouter();
  return (nickname: string) => {
    saveNickname(nickname);
    const code = generateRoomCode();
    rememberCreatedRoom("quiz", code);
    router.push("/quiz/" + code + "?count=" + serializeQuizCountParam(count));
  };
}

export function QuizCreateForm() {
  const auth = useAuth();
  const guest = useGuest();
  const [count, setCount] = useState<QuizQuestionCount>(DEFAULT_QUIZ_COUNT);
  const create = useCreateQuizRoom(count);

  if (auth.status === "loading" || guest === undefined) {
    return (
      <Keycap variant="primary" size="lg" disabled className="w-full">
        불러오는 중…
      </Keycap>
    );
  }

  if (needsNicknameSetup(auth)) {
    return (
      <KeycapLink href={welcomeHref("/quiz")} variant="primary" size="lg" className="w-full">
        닉네임 정하고 퀴즈 방 만들기
      </KeycapLink>
    );
  }

  const profile = signedInProfile(auth);
  const fixedNickname = profile?.nickname ?? null;

  return (
    <div className="flex flex-col gap-3">
      <QuizCountPicker value={count} onChange={setCount} />
      {fixedNickname ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted">
            <span className="font-semibold text-fg">{fixedNickname}</span> 이름으로 사자성어 퀴즈 방을 만들어요.{" "}
            <Link href="/me" className="underline hover:text-fg">
              바꾸기
            </Link>
          </p>
          <Keycap variant="primary" size="lg" data-testid="quiz-create-submit" onClick={() => create(fixedNickname)} className="w-full">
            퀴즈 방 만들기
          </Keycap>
        </div>
      ) : (
        <NicknameForm
          key={guest?.nickname ?? ""}
          initial={guest?.nickname ?? ""}
          submitLabel="퀴즈 방 만들기"
          testId="quiz-create"
          onSubmit={create}
        />
      )}
    </div>
  );
}

export function QuizCodeJoinForm({ autoFocus }: { autoFocus?: boolean }) {
  const router = useRouter();
  const [raw, setRaw] = useState("");
  const normalized = normalizeRoomCode(raw);
  const valid = isValidRoomCode(normalized);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) router.push("/quiz/" + normalized);
      }}
      className="flex flex-col gap-3"
    >
      <label className="flex flex-col gap-2">
        <span className="text-sm">방 코드 {ROOM_CODE_LENGTH}자리</span>
        <input
          type="text"
          value={raw}
          autoFocus={autoFocus}
          maxLength={ROOM_CODE_LENGTH + 2}
          placeholder="예: K7P2QX"
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          data-testid="quiz-code-input"
          onChange={(e) => setRaw(e.target.value)}
          className={textFieldBase + " font-mono uppercase tracking-widest"}
        />
      </label>
      <Keycap type="submit" disabled={!valid} size="lg" data-testid="quiz-code-submit" className="w-full">
        들어가기
      </Keycap>
    </form>
  );
}
