"use client";

import { useEffect, useState } from "react";
import type { AuthState } from "@/lib/auth/state";
import { loadMyRecords } from "@/lib/records/load";
import type { RecordEntry } from "@/lib/records/stats";

/** 로그인했으면 내 기록(/me 와 같은 데이터), 아니면·불러오는 중·실패면 null */
export function useMyRecords(auth: AuthState): RecordEntry[] | null {
  const [loaded, setLoaded] = useState<{ userId: string; records: RecordEntry[] } | null>(null);
  const userId = auth.status === "signedIn" ? auth.userId : null;

  useEffect(() => {
    if (auth.status !== "signedIn") return;
    let alive = true;
    loadMyRecords(auth).then(
      (records) => alive && setLoaded({ userId: auth.userId, records }),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [auth]);

  return loaded && loaded.userId === userId ? loaded.records : null;
}
