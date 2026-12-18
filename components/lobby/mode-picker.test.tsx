import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ModePicker, ROOM_MODES, joinPathFor } from "./mode-picker";

describe("방 모드 선택", () => {
  it("맞대결(5판 3선승·2명)과 배터리 쟁탈전(2~4명)", () => {
    expect(ROOM_MODES.map((m) => m.id)).toEqual(["duel", "battery"]);
    expect(ROOM_MODES[0].label).toBe("맞대결");
    expect(ROOM_MODES[0].detail).toContain("5판 3선승");
    expect(ROOM_MODES[0].detail).not.toContain("3판 2선승");
    expect(ROOM_MODES[1].label).toBe("배터리 쟁탈전");
    expect(JSON.stringify(ROOM_MODES)).not.toMatch(/1\s*:\s*1|1대1/);
  });

  it("라디오 그룹으로 그리고 고른 모드만 checked", () => {
    const html = renderToStaticMarkup(<ModePicker value="battery" onChange={() => {}} name="t" />);
    expect(html).toContain('role="radiogroup"');
    const inputs = html.match(/<input[^>]*type="radio"[^>]*>/g) ?? [];
    expect(inputs).toHaveLength(2);
    expect(inputs[0]).not.toContain("checked");
    expect(inputs[1]).toContain("checked");
    expect(html).toContain("맞대결");
    expect(html).toContain("배터리 쟁탈전");
  });

  it("코드로 참가: 모드에 따라 /duel 또는 /battery 방으로", () => {
    expect(joinPathFor("duel", "K7P2QX")).toBe("/duel/K7P2QX");
    expect(joinPathFor("battery", "K7P2QX")).toBe("/battery/K7P2QX");
  });
});

describe("모바일 좁은 화면(360·390px) 모드 카드 여백", () => {
  const html = renderToStaticMarkup(<ModePicker value="duel" onChange={() => {}} name="t" />);
  const labels = html.match(/<label[^>]*>/g) ?? [];

  it("배터리 설명은 짧게 '파티전 · 2~4명'", () => {
    expect(ROOM_MODES[1].detail).toBe("파티전 · 2~4명");
    expect(html).not.toContain("실시간 파티전");
  });

  it("카드는 min-w-0, 좌우 여백 px-2.5(sm 이상 px-3)", () => {
    expect(labels).toHaveLength(2);
    for (const l of labels) {
      expect(l).toContain("min-w-0");
      expect(l).toContain("px-2.5");
      expect(l).toContain("sm:px-3");
    }
  });

  it("설명 문구는 모바일 11px, sm 이상 12px, 한 줄", () => {
    const details = html.match(/<span class="[^"]*text-\[11px\][^"]*">[^<]*<\/span>/g) ?? [];
    expect(details).toHaveLength(2);
    for (const d of details) {
      expect(d).toContain("sm:text-xs");
      expect(d).toContain("whitespace-nowrap");
    }
  });
});
