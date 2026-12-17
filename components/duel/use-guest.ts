"use client";

import { useSyncExternalStore } from "react";
import { getGuest, getServerGuest, subscribeGuest } from "@/lib/duel/guest-store";

/** undefined = 아직 모름(서버 렌더링), null = 닉네임 없음 */
export const useGuest = () => useSyncExternalStore(subscribeGuest, getGuest, getServerGuest);
