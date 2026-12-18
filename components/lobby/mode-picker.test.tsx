import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ModePicker, ROOM_MODES, joinPathFor } from "./mode-picker";

describe("방 모드 선택", () => {
  it("맞대결(3판 2선승·2명)과 배터리 쟁탈전(2~4명)", () => {
    expect(ROOM_MODES.map((m) => m.id)).toEqual(["duel", "battery"]);
    expect(ROOM_MODES[0].label).toBe("맞대결");
    expect(ROOM_MODES[0].detail).toContain("3판 2선승");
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
