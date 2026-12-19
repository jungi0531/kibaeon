"use client";

/**
 * 단어 퀴즈전 방 만들기·코드로 들어가기(/quiz 및 로비 시트).
 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useGuest } from "@/components/duel/use-guest";
import { Keycap } from "@/components/paper/keycap";
import { CreateRoomFrame } from "@/components/room-create/create-frame";
import { textFieldBase } from "@/components/ui";
import { useAuth } from "@/components/use-auth";
import { saveNickname } from "@/lib/duel/guest-store";
import { generateRoomCode, isValidRoomCode, normalizeRoomCode, ROOM_CODE_LENGTH } from "@/lib/duel/room-code";
import { createIdentity } from "@/lib/lobby/create-card";
import { DEFAULT_QUIZ_COUNT, DEFAULT_QUIZ_PACK, type QuizPack, type QuizQuestionCount } from "@/lib/quiz/config";
import { quizRoomPath } from "@/lib/quiz/view";
import { rememberCreatedRoom } from "@/lib/realtime/created-room-store";
import { QuizCountPicker } from "./quiz-count-picker";
import { QuizPackPicker } from "./quiz-pack-picker";

function useCreateQuizRoom(count: QuizQuestionCount, pack: QuizPack) {
  const router = useRouter();
  return (nickname: string) => {
    saveNickname(nickname);
    const code = generateRoomCode();
    rememberCreatedRoom("quiz", code);
    router.push(quizRoomPath(code, count, pack));
  };
}

/** 퀴즈 방 만들기. showProfileNickname: 로그인 닉네임·바꾸기 줄(로비는 왼쪽 프로필 카드가 있어 끈다) */
export function QuizCreateForm({ showProfileNickname = true }: { showProfileNickname?: boolean }) {
  const auth = useAuth();
  const guest = useGuest();
  const [count, setCount] = useState<QuizQuestionCount>(DEFAULT_QUIZ_COUNT);
  const [pack, setPack] = useState<QuizPack>(DEFAULT_QUIZ_PACK);
  const create = useCreateQuizRoom(count, pack);

  return (
    <CreateRoomFrame
      mode="quiz"
      identity={createIdentity(auth, guest)}
      options={
        <div data-testid="quiz-create-options" className="flex flex-col gap-2.5">
          <QuizPackPicker value={pack} onChange={setPack} compact />
          <QuizCountPicker value={count} onChange={setCount} />
        </div>
      }
      showProfileNickname={showProfileNickname}
      preview={auth.status === "signedIn" && auth.preview}
      onCreate={create}
    />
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
