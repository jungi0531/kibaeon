import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { QuizCountPicker } from "./quiz-count-picker";
import { RevealTiles } from "./reveal-tiles";

describe("단어 퀴즈전 UI 컴포넌트", () => {
  it("QuizCountPicker는 10·20·30문제 라디오 버튼을 렌더링한다", () => {
    const html = renderToStaticMarkup(<QuizCountPicker value={20} onChange={() => {}} />);
    expect(html).toContain("10문제");
    expect(html).toContain("20문제");
    expect(html).toContain("30문제");
    expect(html).toContain('data-testid="quiz-count-20"');
    expect(html).toContain('aria-checked="true"');
  });

  it("RevealTiles는 출제 중 초성만, 공개 중 정답 4글자를 렌더링한다", () => {
    const qHtml = renderToStaticMarkup(
      <RevealTiles word="고진감래" questionKey="1-0" phase="question" elapsedMs={8_000} solved={false} />,
    );
    expect(qHtml).toContain("ㄱ");
    expect(qHtml).toContain("ㅈ");
    expect(qHtml).not.toContain("고");

    const rHtml = renderToStaticMarkup(
      <RevealTiles word="고진감래" questionKey="1-0" phase="reveal" elapsedMs={15_000} solved={true} />,
    );
    expect(rHtml).toContain("고");
    expect(rHtml).toContain("진");
    expect(rHtml).toContain("감");
    expect(rHtml).toContain("래");
  });
});
