"use client";

import { useSyncExternalStore } from "react";
import { getCharacter, getServerCharacter, subscribeCharacter } from "@/lib/character-store";

/** 고른 키캡 캐릭터(서버 렌더링 중엔 기본값) */
export const useCharacter = () => useSyncExternalStore(subscribeCharacter, getCharacter, getServerCharacter);
