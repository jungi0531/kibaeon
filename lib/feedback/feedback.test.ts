import { describe, expect, it } from "vitest";
import {
  CONTACT_MAX,
  COOLDOWN_MS,
  MESSAGE_MAX,
  buildFeedbackRow,
  charCount,
  cooldownMessage,
  cooldownRemaining,
  feedbackHref,
  feedbackUserId,
  pageFromParam,
  pageFromReferrer,
  parseSentAt,
  trimUserAgent,
  validateFeedback,
} from "./feedback";

describe("charCount", () => {
  it("코드 포인트 단위로 센다(DB char_length 와 같게)", () => {
    expect(charCount("")).toBe(0);
    expect(charCount("한글")).toBe(2);
    expect(charCount("𝒜b")).toBe(2);
  });
});

describe("validateFeedback", () => {
  it("빈 내용은 안 된다", () => {
    expect(validateFeedback({ message: "", contact: "" })).toEqual({ ok: false, error: "내용을 적어 주세요." });
  });
  it("공백·줄바꿈만 있으면 안 된다", () => {
    expect(validateFeedback({ message: "  \n\t ", contact: "" }).ok).toBe(false);
  });
  it("앞뒤 공백을 지우고 연락처가 비면 null", () => {
    expect(validateFeedback({ message: "  좋아요 \n", contact: "   " })).toEqual({ ok: true, value: { message: "좋아요", contact: null } });
  });
  it("1000자는 되고 1001자는 안 된다", () => {
    expect(MESSAGE_MAX).toBe(1000);
    expect(validateFeedback({ message: "가".repeat(1000), contact: "" }).ok).toBe(true);
    expect(validateFeedback({ message: "가".repeat(1001), contact: "" })).toEqual({ ok: false, error: "내용은 1000자까지 적을 수 있어요." });
  });
  it("앞뒤 공백 때문에 1000자를 넘는 건 괜찮다", () => {
    expect(validateFeedback({ message: ` ${"가".repeat(1000)} `, contact: "" }).ok).toBe(true);
  });
  it("연락처는 200자까지", () => {
    expect(CONTACT_MAX).toBe(200);
    expect(validateFeedback({ message: "a", contact: "m".repeat(200) })).toEqual({ ok: true, value: { message: "a", contact: "m".repeat(200) } });
    expect(validateFeedback({ message: "a", contact: "m".repeat(201) })).toEqual({ ok: false, error: "연락처는 200자까지 적을 수 있어요." });
  });
  it("연락처도 앞뒤 공백을 지운다", () => {
    expect(validateFeedback({ message: "a", contact: " me@example.com " })).toEqual({ ok: true, value: { message: "a", contact: "me@example.com" } });
  });
});

describe("cooldownRemaining", () => {
  const sent = 1_000_000;
  it("보낸 적 없으면 0", () => {
    expect(cooldownRemaining(null, sent)).toBe(0);
  });
  it("방금 보냈으면 30초 남음", () => {
    expect(COOLDOWN_MS).toBe(30_000);
    expect(cooldownRemaining(sent, sent)).toBe(30_000);
  });
  it("29.999초 뒤에는 1ms 남음", () => {
    expect(cooldownRemaining(sent, sent + 29_999)).toBe(1);
  });
  it("딱 30초 뒤부터 보낼 수 있다", () => {
    expect(cooldownRemaining(sent, sent + 30_000)).toBe(0);
    expect(cooldownRemaining(sent, sent + 60_000)).toBe(0);
  });
  it("기록이 미래(시계가 뒤로 감)여도 30초를 넘게 막지 않는다", () => {
    expect(cooldownRemaining(sent + 10 * 60_000, sent)).toBe(30_000);
  });
});

describe("parseSentAt", () => {
  it("숫자 문자열만 시각으로 읽는다", () => {
    expect(parseSentAt("1700000000000")).toBe(1_700_000_000_000);
  });
  it("없거나 이상한 값은 null", () => {
    expect(parseSentAt(null)).toBeNull();
    expect(parseSentAt(undefined)).toBeNull();
    expect(parseSentAt("")).toBeNull();
    expect(parseSentAt("abc")).toBeNull();
    expect(parseSentAt("-5")).toBeNull();
    expect(parseSentAt("1.5")).toBeNull();
    expect(parseSentAt(123)).toBeNull();
  });
});

describe("pageFromReferrer", () => {
  const origin = "https://kibaeon.vercel.app";
  it("같은 사이트면 경로만", () => {
    expect(pageFromReferrer("https://kibaeon.vercel.app/practice?s=3#x", origin)).toBe("/practice");
  });
  it("다른 사이트·빈 값·잘못된 주소는 null", () => {
    expect(pageFromReferrer("https://example.com/a", origin)).toBeNull();
    expect(pageFromReferrer("", origin)).toBeNull();
    expect(pageFromReferrer("not a url", origin)).toBeNull();
  });
  it("피드백 페이지 자신은 null", () => {
    expect(pageFromReferrer("https://kibaeon.vercel.app/feedback", origin)).toBeNull();
  });
  it("200자로 자른다", () => {
    const long = `/${"a".repeat(300)}`;
    expect(pageFromReferrer(`${origin}${long}`, origin)).toHaveLength(200);
  });
});

describe("trimUserAgent", () => {
  it("300자로 자르고 비면 null", () => {
    expect(trimUserAgent("x".repeat(400))).toHaveLength(300);
    expect(trimUserAgent("Mozilla/5.0")).toBe("Mozilla/5.0");
    expect(trimUserAgent("")).toBeNull();
    expect(trimUserAgent(undefined)).toBeNull();
  });
});

describe("buildFeedbackRow", () => {
  it("로그인했으면 user_id 를 넣는다", () => {
    expect(buildFeedbackRow({ message: "m", contact: null }, { page: "/", userAgent: "ua", userId: "u1" })).toEqual({
      message: "m",
      contact: null,
      page: "/",
      user_agent: "ua",
      user_id: "u1",
    });
  });
  it("게스트는 user_id 가 null", () => {
    expect(buildFeedbackRow({ message: "m", contact: "c" }, { page: null, userAgent: null, userId: null }).user_id).toBeNull();
  });
});

describe("pageFromParam", () => {
  it("사이트 안 경로만 받는다", () => {
    expect(pageFromParam("/practice")).toBe("/practice");
    expect(pageFromParam("/duel/ABCD23")).toBe("/duel/ABCD23");
  });
  it("배열이면 첫 값", () => {
    expect(pageFromParam(["/me", "/x"])).toBe("/me");
  });
  it("바깥 주소·프로토콜 상대 주소·피드백 자신·빈 값은 null", () => {
    expect(pageFromParam("https://example.com")).toBeNull();
    expect(pageFromParam("//example.com/a")).toBeNull();
    expect(pageFromParam("/feedback")).toBeNull();
    expect(pageFromParam("")).toBeNull();
    expect(pageFromParam(undefined)).toBeNull();
    expect(pageFromParam(5)).toBeNull();
  });
  it("쿼리·해시는 버리고 200자로 자른다", () => {
    expect(pageFromParam("/practice?s=1#a")).toBe("/practice");
    expect(pageFromParam(`/${"a".repeat(300)}`)).toHaveLength(200);
  });
});

describe("feedbackHref", () => {
  it("지금 경로를 from 으로 붙인다", () => {
    expect(feedbackHref("/practice")).toBe("/feedback?from=%2Fpractice");
  });
  it("피드백 페이지 자신이나 빈 경로면 붙이지 않는다", () => {
    expect(feedbackHref("/feedback")).toBe("/feedback");
    expect(feedbackHref(null)).toBe("/feedback");
  });
});

describe("feedbackUserId", () => {
  it("실제 로그인만 user_id 를 넣는다", () => {
    const base = { status: "signedIn", userId: "u1", nickname: "키배", profileKnown: true } as const;
    expect(feedbackUserId({ ...base, preview: false })).toBe("u1");
    expect(feedbackUserId({ ...base, nickname: null, preview: false })).toBe("u1");
    expect(feedbackUserId({ ...base, preview: true })).toBeNull();
  });
  it("게스트·데모·불러오는 중은 null", () => {
    expect(feedbackUserId({ status: "signedOut" })).toBeNull();
    expect(feedbackUserId({ status: "disabled" })).toBeNull();
    expect(feedbackUserId({ status: "loading" })).toBeNull();
  });
});

describe("cooldownMessage", () => {
  it("남은 초를 올림해서 알려 준다", () => {
    expect(cooldownMessage(30_000)).toBe("방금 보냈어요. 30초 뒤에 다시 보낼 수 있어요.");
    expect(cooldownMessage(1)).toBe("방금 보냈어요. 1초 뒤에 다시 보낼 수 있어요.");
    expect(cooldownMessage(1_001)).toBe("방금 보냈어요. 2초 뒤에 다시 보낼 수 있어요.");
  });
});
