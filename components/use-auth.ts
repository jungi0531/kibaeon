"use client";

import { useSyncExternalStore } from "react";
import { getAuthState, getServerAuthState, subscribeAuth } from "@/lib/auth/store";

export const useAuth = () => useSyncExternalStore(subscribeAuth, getAuthState, getServerAuthState);
