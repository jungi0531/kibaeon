import { describe, expect, it } from "vitest";
import { decideAdmission, hasOtherMembers, shouldRememberJoinedRoom, withNotFound } from "./admission";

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

describe("shouldRememberJoinedRoom (정상 입장한 방만 이 탭에 기억)", () => {
  it("정상 입장(joined)만 기억한다", () => {
    expect(shouldRememberJoinedRoom("joined")).toBe(true);
  });

  it("연결 중·가득 참·없는 방은 기억하지 않는다", () => {
    expect(shouldRememberJoinedRoom("connecting")).toBe(false);
    expect(shouldRememberJoinedRoom("full")).toBe(false);
    expect(shouldRememberJoinedRoom("not-found")).toBe(false);
  });

  it("withNotFound 로 합친 값: 없는 방 판정이 joined 를 덮으면 기억하지 않는다", () => {
    expect(shouldRememberJoinedRoom(withNotFound("joined", true))).toBe(false);
    expect(shouldRememberJoinedRoom(withNotFound("joined", false))).toBe(true);
  });

  it("모르는 값·빈 문자열은 기억하지 않는다", () => {
    expect(shouldRememberJoinedRoom("")).toBe(false);
    expect(shouldRememberJoinedRoom("Joined")).toBe(false);
  });
});
