/**
 * 사자성어 단어 퀴즈전 실시간 채널. 대결 어댑터와 같은 공통 채널(presence-channel.ts)이지만 채널·이벤트가 따로다.
 * - Supabase: 채널 `quiz:{code}` 의 presence + broadcast(이벤트 이름 "quiz"). DB 미사용.
 * - 데모(키 없음): BroadcastChannel `kibaeon:quiz:{code}` 로 같은 브라우저 탭끼리 통신.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { QUIZ_BROADCAST_EVENT, parseQuizEvent, quizChannelName, type QuizEvent } from "@/lib/quiz/protocol";
import { getSupabaseClient } from "@/lib/supabase/client";
import {
  createDemoPresenceChannel,
  createSupabasePresenceChannel,
  type DemoChannelOptions,
  type SupabaseChannelOptions,
} from "./presence-channel";
import type { JoinOptions, LocalPresence, PresenceChannel } from "./types";

export type QuizChannel = PresenceChannel<QuizEvent>;

export const createSupabaseQuizChannel = (
  supabase: SupabaseClient,
  code: string,
  initial: LocalPresence,
  options: SupabaseChannelOptions = {},
): QuizChannel =>
  createSupabasePresenceChannel(supabase, { topic: quizChannelName(code), event: QUIZ_BROADCAST_EVENT, parse: parseQuizEvent }, initial, options);

export const createDemoQuizChannel = (code: string, initial: LocalPresence, options: DemoChannelOptions = {}): QuizChannel =>
  createDemoPresenceChannel({ topic: "kibaeon:quiz:" + code, event: QUIZ_BROADCAST_EVENT, parse: parseQuizEvent }, initial, options);

export const joinQuizChannel = (code: string, me: LocalPresence, options: JoinOptions = {}): QuizChannel => {
  const supabase = getSupabaseClient();
  return supabase ? createSupabaseQuizChannel(supabase, code, me, options) : createDemoQuizChannel(code, me, options);
};
