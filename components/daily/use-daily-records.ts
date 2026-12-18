"use client";

import { useCallback, useEffect, useState } from "react";
import type { AuthState } from "@/lib/auth/state";
import { fetchDailyRecords, withDailyRecord, type DailyRecord } from "@/lib/daily/records";

export interface DailyRecordsState {
  /** 로그인 사용자의 출석 기록(최신순). 로그인 안 했거나 불러오는 중이면 null */
  records: readonly DailyRecord[] | null;
  /** 방금 끝낸 필사를 바로 반영(같은 날이 이미 있으면 그대로) */
  addRecord: (record: DailyRecord) => void;
}

interface Loaded {
  userId: string;
  records: readonly DailyRecord[];
}

/**
 * 출석 기록 불러오기. 미리보기(개발용 가짜 로그인)는 서버에 묻지 않고 빈 기록에서 시작한다.
 * 실패는 fetchDailyRecords 가 빈 배열로 바꿔 준다(필사 흐름을 막지 않는다).
 */
export function useDailyRecords(auth: AuthState): DailyRecordsState {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const userId = auth.status === "signedIn" ? auth.userId : null;
  const preview = auth.status === "signedIn" && auth.preview;

  useEffect(() => {
    if (!userId || preview) return;
    let alive = true;
    void fetchDailyRecords(userId).then((records) => {
      if (!alive) return;
      // 불러오는 사이 낙관적으로 넣은 기록이 있으면 합친다
      setLoaded((prev) => {
        const pending = prev && prev.userId === userId ? prev.records : [];
        return { userId, records: pending.reduce<readonly DailyRecord[]>(withDailyRecord, records) };
      });
    });
    return () => {
      alive = false;
    };
  }, [userId, preview]);

  const addRecord = useCallback(
    (record: DailyRecord) => {
      if (!userId) return;
      setLoaded((prev) => {
        const base = prev && prev.userId === userId ? prev.records : [];
        return { userId, records: withDailyRecord(base, record) };
      });
    },
    [userId],
  );

  if (!userId) return { records: null, addRecord };
  if (loaded && loaded.userId === userId) return { records: loaded.records, addRecord };
  return { records: preview ? [] : null, addRecord };
}
