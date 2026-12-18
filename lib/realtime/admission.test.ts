import { describe, expect, it } from "vitest";
import { decideAdmission, hasOtherMembers, withNotFound } from "./admission";

describe("decideAdmission (없는 방이면 만들지 않기)", () => {
  it("내가 만든 방(allowCreate)이면 빈 방이어도 바로 입장", () => {
    expect(decideAdmission({ allowCreate: true, othersPresent: false, timedOut: false })).toBe("admit");
    expect(decideAdmission({ allowCreate: true, othersPresent: false, timedOut: true })).toBe("admit");
  });

  it("다른 접속자가 있으면 바로 입장(기다리는 중이든 끝났든)", () => {
    expect(decideAdmission({ allowCreate: false, othersPresent: true, timedOut: false })).toBe("admit");
    expect(decideAdmission({ allowCreate: false, othersPresent: true, timedOut: true })).toBe("admit");
  });

  it("아무도 없으면 기다리고, 끝까지 없으면 없는 방", () => {
    expect(decideAdmission({ allowCreate: false, othersPresent: false, timedOut: false })).toBe("wait");
    expect(decideAdmission({ allowCreate: false, othersPresent: false, timedOut: true })).toBe("not-found");
  });
});

describe("hasOtherMembers", () => {
  it("나만 있거나 비어 있으면 false, 다른 사람이 있으면 true", () => {
    expect(hasOtherMembers([], "me")).toBe(false);
    expect(hasOtherMembers([{ playerId: "me" }], "me")).toBe(false);
    expect(hasOtherMembers([{ playerId: "me" }, { playerId: "host" }], "me")).toBe(true);
    expect(hasOtherMembers([{ playerId: "host" }], "me")).toBe(true);
  });
});

describe("withNotFound", () => {
  it("없는 방이면 상태 머신 값보다 우선", () => {
    expect(withNotFound("connecting", true)).toBe("not-found");
    expect(withNotFound("joined", true)).toBe("not-found");
    expect(withNotFound("full", false)).toBe("full");
  });
});
