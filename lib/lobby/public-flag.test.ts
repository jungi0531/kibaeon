import { describe, expect, it } from "vitest";
import { lobbyPublicKey, parsePublicFlag, serializePublicFlag } from "./public-flag";

describe("로비 공개 여부(방 만든 사람만, sessionStorage)", () => {
  it("방 코드별 키", () => {
    expect(lobbyPublicKey("K7P2QX")).toBe("kibaeon:lobby-public:K7P2QX");
  });

  it("직렬화/해석", () => {
    expect(serializePublicFlag(true)).toBe("1");
    expect(serializePublicFlag(false)).toBe("0");
    expect(parsePublicFlag("1")).toBe(true);
  });

  it("없거나 이상한 값은 공개하지 않음(방 만든 사람이 아님)", () => {
    for (const v of [null, "0", "", "true", "yes", " 1"]) expect(parsePublicFlag(v)).toBe(false);
  });
});
