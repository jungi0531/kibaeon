import { describe, expect, it, vi } from "vitest";
import {
  DAILY_TABLE,
  fetchDailyRecords,
  loadDailyRecords,
  parseDailyRecord,
  saveDailyRecord,
  stampedDateSet,
  withDailyRecord,
  type DailyRecord,
  type DailyRecordsClient,
} from "./records";

const rec = (dateKst: string, quoteId = "q01", completedAt = `${dateKst}T03:00:00Z`): DailyRecord => ({ dateKst, quoteId, completedAt });

describe("parseDailyRecord", () => {
  it("올바른 행", () => {
    expect(parseDailyRecord({ date_kst: "2026-12-19", quote_id: "q07", completed_at: "2026-12-19T01:00:00Z" })).toEqual(
      rec("2026-12-19", "q07", "2026-12-19T01:00:00Z"),
    );
  });

  it("completed_at 이 없으면 빈 문자열", () => {
    expect(parseDailyRecord({ date_kst: "2026-12-19", quote_id: "q07" })?.completedAt).toBe("");
  });

  it("깨진 행은 null", () => {
    for (const bad of [null, undefined, 3, "x", [], {}, { date_kst: "2026-13-01", quote_id: "q01" }, { date_kst: "2026-12-19", quote_id: "" }, { date_kst: "2026-12-19", quote_id: 3 }]) {
      expect(parseDailyRecord(bad)).toBeNull();
    }
  });
});

describe("withDailyRecord", () => {
  it("새 기록을 최신순 자리에 넣는다", () => {
    const next = withDailyRecord([rec("2026-12-18"), rec("2026-12-10")], rec("2026-12-19"));
    expect(next.map((r) => r.dateKst)).toEqual(["2026-12-19", "2026-12-18", "2026-12-10"]);
  });

  it("같은 날 기록이 이미 있으면 그대로(하루 한 번)", () => {
    const records = [rec("2026-12-19", "q01")];
    expect(withDailyRecord(records, rec("2026-12-19", "q02"))).toBe(records);
  });

  it("순서가 뒤섞인 입력도 정렬해 돌려준다", () => {
    const next = withDailyRecord([rec("2026-12-01"), rec("2026-12-18")], rec("2026-12-05"));
    expect(next.map((r) => r.dateKst)).toEqual(["2026-12-18", "2026-12-05", "2026-12-01"]);
  });
});

describe("stampedDateSet", () => {
  it("날짜 집합", () => {
    expect(stampedDateSet([rec("2026-12-19"), rec("2026-12-18")])).toEqual(new Set(["2026-12-19", "2026-12-18"]));
  });
});

/** supabase-js 처럼 생긴 가짜 클라이언트: 호출을 기록하고 정해 둔 결과를 돌려준다 */
const fakeClient = (result: { data?: unknown; error?: unknown }, opts: { throwOn?: "from" | "await" } = {}) => {
  const calls: { method: string; args: unknown[] }[] = [];
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "order", "limit", "upsert"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push({ method, args });
      return builder;
    };
  }
  builder.then = (resolve: (v: unknown) => void, reject: (e: unknown) => void) =>
    opts.throwOn === "await" ? reject(new Error("network")) : resolve({ data: result.data ?? null, error: result.error ?? null });
  const client: DailyRecordsClient = {
    from: vi.fn((table: string) => {
      calls.push({ method: "from", args: [table] });
      if (opts.throwOn === "from") throw new Error("boom");
      return builder as unknown as ReturnType<DailyRecordsClient["from"]>;
    }),
  };
  return { client, calls };
};

describe("fetchDailyRecords", () => {
  it("내 행을 최신순으로 읽어 검증한다", async () => {
    const { client, calls } = fakeClient({
      data: [
        { date_kst: "2026-12-19", quote_id: "q02", completed_at: "2026-12-19T01:00:00Z" },
        { date_kst: "broken", quote_id: "q01" },
        { date_kst: "2026-12-18", quote_id: "q01", completed_at: "2026-12-18T01:00:00Z" },
      ],
    });
    const records = await fetchDailyRecords("user-1", client);
    expect(records.map((r) => r.dateKst)).toEqual(["2026-12-19", "2026-12-18"]);
    expect(calls[0]).toEqual({ method: "from", args: [DAILY_TABLE] });
    expect(calls).toContainEqual({ method: "eq", args: ["user_id", "user-1"] });
    expect(calls).toContainEqual({ method: "order", args: ["date_kst", { ascending: false }] });
  });

  it("클라이언트가 없으면(데모 모드) 빈 배열", async () => {
    expect(await fetchDailyRecords("user-1", null)).toEqual([]);
  });

  it("오류(테이블 없음 등)면 빈 배열", async () => {
    const { client } = fakeClient({ error: { code: "42P01", message: "relation does not exist" } });
    expect(await fetchDailyRecords("user-1", client)).toEqual([]);
  });

  it("예외가 나도 던지지 않는다", async () => {
    expect(await fetchDailyRecords("user-1", fakeClient({}, { throwOn: "from" }).client)).toEqual([]);
    expect(await fetchDailyRecords("user-1", fakeClient({}, { throwOn: "await" }).client)).toEqual([]);
  });

  it("data 가 배열이 아니면 빈 배열", async () => {
    expect(await fetchDailyRecords("user-1", fakeClient({ data: { nope: true } }).client)).toEqual([]);
  });

  it("userId 가 비었으면 부르지 않는다", async () => {
    const { client } = fakeClient({ data: [] });
    expect(await fetchDailyRecords("", client)).toEqual([]);
    expect(client.from).not.toHaveBeenCalled();
  });
});

describe("loadDailyRecords", () => {
  it("fetchDailyRecords 와 같은 쿼리로 읽고 성공을 알려 준다", async () => {
    const { client, calls } = fakeClient({
      data: [
        { date_kst: "2026-12-19", quote_id: "q02", completed_at: "2026-12-19T01:00:00Z" },
        { date_kst: "broken", quote_id: "q01" },
      ],
    });
    expect(await loadDailyRecords("user-1", client)).toEqual({ ok: true, records: [rec("2026-12-19", "q02", "2026-12-19T01:00:00Z")] });
    expect(calls[0]).toEqual({ method: "from", args: [DAILY_TABLE] });
    expect(calls).toContainEqual({ method: "select", args: ["date_kst, quote_id, completed_at"] });
    expect(calls).toContainEqual({ method: "eq", args: ["user_id", "user-1"] });
    expect(calls).toContainEqual({ method: "order", args: ["date_kst", { ascending: false }] });
  });

  it("빈 기록도 성공", async () => {
    expect(await loadDailyRecords("user-1", fakeClient({ data: [] }).client)).toEqual({ ok: true, records: [] });
  });

  it("오류·예외·이상한 data 는 실패로 구분한다(던지지 않는다)", async () => {
    expect(await loadDailyRecords("user-1", fakeClient({ error: { message: "rls" } }).client)).toEqual({ ok: false });
    expect(await loadDailyRecords("user-1", fakeClient({}, { throwOn: "from" }).client)).toEqual({ ok: false });
    expect(await loadDailyRecords("user-1", fakeClient({}, { throwOn: "await" }).client)).toEqual({ ok: false });
    expect(await loadDailyRecords("user-1", fakeClient({ data: { nope: true } }).client)).toEqual({ ok: false });
  });

  it("클라이언트·userId 가 없으면 부르지 않고 실패", async () => {
    expect(await loadDailyRecords("user-1", null)).toEqual({ ok: false });
    const { client } = fakeClient({ data: [] });
    expect(await loadDailyRecords("", client)).toEqual({ ok: false });
    expect(client.from).not.toHaveBeenCalled();
  });
});

describe("saveDailyRecord", () => {
  it("(user_id, date_kst) 충돌은 무시하는 멱등 upsert", async () => {
    const { client, calls } = fakeClient({});
    expect(await saveDailyRecord("user-1", "2026-12-19", "q03", client)).toEqual({ ok: true });
    expect(calls[0]).toEqual({ method: "from", args: [DAILY_TABLE] });
    expect(calls[1]).toEqual({
      method: "upsert",
      args: [{ user_id: "user-1", date_kst: "2026-12-19", quote_id: "q03" }, { onConflict: "user_id,date_kst", ignoreDuplicates: true }],
    });
  });

  it("클라이언트가 없으면 ok: false", async () => {
    expect(await saveDailyRecord("user-1", "2026-12-19", "q03", null)).toEqual({ ok: false });
  });

  it("오류·예외면 ok: false(던지지 않는다)", async () => {
    expect(await saveDailyRecord("user-1", "2026-12-19", "q03", fakeClient({ error: { message: "rls" } }).client)).toEqual({ ok: false });
    expect(await saveDailyRecord("user-1", "2026-12-19", "q03", fakeClient({}, { throwOn: "from" }).client)).toEqual({ ok: false });
    expect(await saveDailyRecord("user-1", "2026-12-19", "q03", fakeClient({}, { throwOn: "await" }).client)).toEqual({ ok: false });
  });

  it("잘못된 입력은 보내지 않는다", async () => {
    const { client } = fakeClient({});
    expect(await saveDailyRecord("", "2026-12-19", "q03", client)).toEqual({ ok: false });
    expect(await saveDailyRecord("user-1", "2026-02-30", "q03", client)).toEqual({ ok: false });
    expect(await saveDailyRecord("user-1", "2026-12-19", "", client)).toEqual({ ok: false });
    expect(await saveDailyRecord("user-1", "2026-12-19", "x".repeat(65), client)).toEqual({ ok: false });
    expect(client.from).not.toHaveBeenCalled();
  });
});
