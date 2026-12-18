/** 피드백 검증·도배 방지·행 만들기 (순수). 길이 제한은 DB check 제약(20261221000000_feedback.sql)과 같다 */
import type { AuthState } from "@/lib/auth/state";

export const MESSAGE_MAX = 1000;
export const CONTACT_MAX = 200;
export const PAGE_MAX = 200;
export const USER_AGENT_MAX = 300;
/** 보낸 뒤 이 시간 안에는 다시 못 보낸다 */
export const COOLDOWN_MS = 30_000;
export const FEEDBACK_SENT_AT_KEY = "kibaeon:feedback-sent-at";
const FEEDBACK_PATH = "/feedback";

/** 글자 수(코드 포인트). Postgres char_length 와 같은 단위 */
export const charCount = (text: string): number => [...text].length;

const cut = (text: string, max: number): string => [...text].slice(0, max).join("");

export interface FeedbackInput {
  message: string;
  contact: string;
}

export interface FeedbackValue {
  message: string;
  contact: string | null;
}

export type FeedbackValidation = { ok: true; value: FeedbackValue } | { ok: false; error: string };

export const validateFeedback = ({ message, contact }: FeedbackInput): FeedbackValidation => {
  const body = message.trim();
  if (body === "") return { ok: false, error: "내용을 적어 주세요." };
  if (charCount(body) > MESSAGE_MAX) return { ok: false, error: `내용은 ${MESSAGE_MAX}자까지 적을 수 있어요.` };
  const reach = contact.trim();
  if (charCount(reach) > CONTACT_MAX) return { ok: false, error: `연락처는 ${CONTACT_MAX}자까지 적을 수 있어요.` };
  return { ok: true, value: { message: body, contact: reach === "" ? null : reach } };
};

/** 다시 보낼 수 있을 때까지 남은 ms. 0 이면 보낼 수 있다. 기록이 미래여도 COOLDOWN_MS 를 넘지 않는다 */
export const cooldownRemaining = (lastSentAt: number | null, now: number): number => {
  if (lastSentAt === null) return 0;
  return Math.min(COOLDOWN_MS, Math.max(0, lastSentAt + COOLDOWN_MS - now));
};

/** localStorage 에 적어 둔 보낸 시각(외부 입력) */
export const parseSentAt = (raw: unknown): number | null => {
  if (typeof raw !== "string" || !/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
};

/** 어느 페이지에서 왔는지: 같은 사이트의 경로만(쿼리·해시는 버림) */
export const pageFromReferrer = (referrer: string, origin: string): string | null => {
  if (referrer === "") return null;
  let url: URL;
  try {
    url = new URL(referrer);
  } catch {
    return null;
  }
  if (url.origin !== origin || url.pathname === FEEDBACK_PATH) return null;
  return cut(url.pathname, PAGE_MAX);
};

/** ?from= 으로 받은 직전 페이지(외부 입력). 사이트 안 경로만, 쿼리·해시는 버림 */
export const pageFromParam = (raw: unknown): string | null => {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return null;
  const path = value.split(/[?#]/)[0];
  return path === FEEDBACK_PATH ? null : cut(path, PAGE_MAX);
};

/** 푸터의 피드백 링크. 클라이언트 이동은 document.referrer 를 바꾸지 않아 지금 경로를 직접 넘긴다 */
export const feedbackHref = (currentPath: string | null): string =>
  currentPath && currentPath !== FEEDBACK_PATH ? `${FEEDBACK_PATH}?from=${encodeURIComponent(currentPath)}` : FEEDBACK_PATH;

/** 실제 로그인(미리보기 아님)일 때만 user_id 를 남긴다 */
export const feedbackUserId = (auth: AuthState): string | null =>
  auth.status === "signedIn" && !auth.preview ? auth.userId : null;

export const trimUserAgent = (userAgent: string | undefined): string | null =>
  userAgent ? cut(userAgent, USER_AGENT_MAX) : null;

export interface FeedbackRow {
  message: string;
  contact: string | null;
  page: string | null;
  user_agent: string | null;
  user_id: string | null;
}

export const buildFeedbackRow = (
  value: FeedbackValue,
  context: { page: string | null; userAgent: string | null; userId: string | null },
): FeedbackRow => ({
  message: value.message,
  contact: value.contact,
  page: context.page,
  user_agent: context.userAgent,
  user_id: context.userId,
});

export const cooldownMessage = (remainingMs: number): string =>
  `방금 보냈어요. ${Math.ceil(remainingMs / 1000)}초 뒤에 다시 보낼 수 있어요.`;
