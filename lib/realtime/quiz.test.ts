import { describe, expect, it } from "vitest";
import { createDemoQuizChannel } from "./quiz";
import type { QuizEvent } from "@/lib/quiz/protocol";

describe("데모 퀴즈 채널 (BroadcastChannel)", () => {
  it("두 참가자가 같은 코드로 입장해 서로의 presence와 이벤트를 주고받는다", async () => {
    const code = "QZ" + Math.random().toString(36).slice(2, 6).toUpperCase();
    const a = createDemoQuizChannel(code, { playerId: "a", nickname: "준기", ready: false, round: 0, character: "mieum" }, { settleMs: 10 });
    const b = createDemoQuizChannel(code, { playerId: "b", nickname: "민수", ready: false, round: 0, character: "ieung" }, { settleMs: 10 });

    const seenA: string[][] = [];
    const eventsB: QuizEvent[] = [];
    a.onPresence((m) => seenA.push(m.map((x) => x.playerId).sort()));
    b.onEvent((e) => eventsB.push(e));

    await new Promise((r) => setTimeout(r, 60));
    a.send({ type: "sync", playerId: "a" });
    await new Promise((r) => setTimeout(r, 30));

    expect(seenA.some((ids) => ids.join(",") === "a,b")).toBe(true);
    expect(eventsB).toEqual([{ type: "sync", playerId: "a" }]);

    await Promise.all([a.leave(), b.leave()]);
  });
});
