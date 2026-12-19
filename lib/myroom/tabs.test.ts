import { describe, expect, it } from "vitest";
import {
  DEFAULT_ME_TAB,
  ME_TABS,
  markVisited,
  mePanelDomId,
  meTabDomId,
  meTabSearch,
  parseMeTab,
} from "./tabs";

describe("내 정보 탭 목록", () => {
  it("꾸미기(기본) → 내 기록 순서", () => {
    expect(ME_TABS.map((t) => t.id)).toEqual(["customize", "records"]);
    expect(ME_TABS.map((t) => t.label)).toEqual(["꾸미기", "내 기록"]);
    expect(DEFAULT_ME_TAB).toBe("customize");
  });

  it("탭·패널 DOM id 는 서로 다르고 겹치지 않는다", () => {
    const ids = ME_TABS.flatMap((t) => [meTabDomId(t.id), mePanelDomId(t.id)]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(meTabDomId("records")).toBe("me-tab-records");
    expect(mePanelDomId("records")).toBe("me-panel-records");
  });
});

describe("parseMeTab (?tab= 값 → 탭)", () => {
  it("records 만 내 기록", () => {
    expect(parseMeTab("records")).toBe("records");
    expect(parseMeTab("customize")).toBe("customize");
  });

  it("없거나 빈 값·모르는 값은 꾸미기", () => {
    expect(parseMeTab(null)).toBe("customize");
    expect(parseMeTab(undefined)).toBe("customize");
    expect(parseMeTab("")).toBe("customize");
    expect(parseMeTab("stats")).toBe("customize");
    expect(parseMeTab("RECORDS")).toBe("customize");
    expect(parseMeTab(" records ")).toBe("customize");
    expect(parseMeTab("__proto__")).toBe("customize");
    expect(parseMeTab("toString")).toBe("customize");
  });

  it("문자열이 아니면 꾸미기, 배열(?tab=a&tab=b)은 첫 값", () => {
    expect(parseMeTab(1)).toBe("customize");
    expect(parseMeTab({ tab: "records" })).toBe("customize");
    expect(parseMeTab(["records", "customize"])).toBe("records");
    expect(parseMeTab(["nope", "records"])).toBe("customize");
    expect(parseMeTab([])).toBe("customize");
  });
});

describe("meTabSearch (탭 → 주소의 ?쿼리)", () => {
  it("내 기록은 ?tab=records, 꾸미기는 tab 을 뺀다(기본 주소 /me)", () => {
    expect(meTabSearch("", "records")).toBe("?tab=records");
    expect(meTabSearch("?tab=records", "customize")).toBe("");
    expect(meTabSearch("", "customize")).toBe("");
  });

  it("다른 쿼리(?preview=1 등)는 그대로 둔다", () => {
    expect(meTabSearch("?preview=1", "records")).toBe("?preview=1&tab=records");
    expect(meTabSearch("?preview=1&tab=records", "customize")).toBe("?preview=1");
    expect(meTabSearch("preview=1&tab=oops", "records")).toBe("?preview=1&tab=records");
  });

  it("같은 이름이 여러 번 있으면 하나로 정리한다", () => {
    expect(meTabSearch("?tab=a&tab=b", "records")).toBe("?tab=records");
    expect(meTabSearch("?tab=a&tab=b", "customize")).toBe("");
  });
});

describe("markVisited (한 번 연 탭은 계속 붙여 둔다)", () => {
  it("처음 연 탭을 더한다", () => {
    expect(markVisited(["customize"], "records")).toEqual(["customize", "records"]);
  });

  it("이미 있으면 같은 배열 그대로(불필요한 다시 그리기 없음)", () => {
    const visited = ["customize", "records"] as const;
    expect(markVisited(visited, "records")).toBe(visited);
  });

  it("빈 목록에서도", () => {
    expect(markVisited([], "customize")).toEqual(["customize"]);
  });
});
