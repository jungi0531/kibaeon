import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ModePicker, ROOM_MODES, joinPathFor } from "./mode-picker";

describe("방 모드 선택", () => {
  it("맞대결(5판 3선승·2명), 배터리 쟁탈전(2~4명), 단어 퀴즈전(혼자 또는 2~4명)", () => {
    expect(ROOM_MODES.map((m) => m.id)).toEqual(["duel", "battery", "quiz"]);
    expect(ROOM_MODES[0].label).toBe("맞대결");
    expect(ROOM_MODES[0].detail).toContain("5판 3선승");
    expect(ROOM_MODES[0].detail).not.toContain("3판 2선승");
    expect(ROOM_MODES[1].label).toBe("배터리 쟁탈전");
    expect(ROOM_MODES[1].detail).toBe("파티전 · 2~4명");
    expect(ROOM_MODES[2].label).toBe("단어 퀴즈전");
    expect(ROOM_MODES[2].detail).toBe("혼자 또는 2~4명");
    expect(ROOM_MODES[2].subtitle).toBe("뜻 보고 사자성어 맞히기");
    expect(JSON.stringify(ROOM_MODES)).not.toMatch(/1\s*:\s*1|1대1/);
  });

  it("라디오 그룹으로 그리고 고른 모드만 checked", () => {
    const html = renderToStaticMarkup(<ModePicker value="quiz" onChange={() => {}} name="t" />);
    expect(html).toContain('role="radiogroup"');
    const inputs = html.match(/<input[^>]*type="radio"[^>]*>/g) ?? [];
    expect(inputs).toHaveLength(3);
    expect(inputs[0]).not.toContain("checked");
    expect(inputs[1]).not.toContain("checked");
    expect(inputs[2]).toContain("checked");
    expect(html).toContain("맞대결");
    expect(html).toContain("배터리 쟁탈전");
    expect(html).toContain("단어 퀴즈전");
  });

  it("코드로 참가: 모드에 따라 /duel, /battery, /quiz 방으로", () => {
    expect(joinPathFor("duel", "K7P2QX")).toBe("/duel/K7P2QX");
    expect(joinPathFor("battery", "K7P2QX")).toBe("/battery/K7P2QX");
    expect(joinPathFor("quiz", "K7P2QX")).toBe("/quiz/K7P2QX");
  });
});

describe("모바일 좁은 화면(360·390px) 모드 카드 레이아웃", () => {
  const html = renderToStaticMarkup(<ModePicker value="duel" onChange={() => {}} name="t" />);
  const labels = html.match(/<label[^>]*>/g) ?? [];

  it("모바일은 1열 가로 행(grid-cols-1), sm 이상은 3열(sm:grid-cols-3)로 깨짐 없이 배치", () => {
    expect(html).toContain("grid-cols-1");
    expect(html).toContain("sm:grid-cols-3");
    expect(labels).toHaveLength(3);
    for (const l of labels) {
      expect(l).toContain("min-w-0");
    }
  });
});
