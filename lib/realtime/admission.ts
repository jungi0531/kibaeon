/**
 * 방 입장 판정(순수 함수). 없는 방 코드로 들어왔을 때 빈 방을 새로 만들지 않으려고 쓴다.
 *
 * - allowCreate(내가 "방 만들기"로 만든 방): 다른 사람이 없어도 바로 입장(방장의 첫 입장·새로고침).
 * - 그 밖(코드 입력·초대 링크·방 목록·직접 URL): 다른 접속자가 보이면 바로 입장,
 *   잠시(notFoundMs) 기다려도 아무도 없으면 "없는 방"으로 본다.
 */
export type Admission = "admit" | "wait" | "not-found";

export interface AdmissionInput {
  allowCreate: boolean;
  /** 나 말고 다른 접속자가 있는지 */
  othersPresent: boolean;
  /** 기다리는 시간이 끝났는지 */
  timedOut: boolean;
}

export const decideAdmission = ({ allowCreate, othersPresent, timedOut }: AdmissionInput): Admission => {
  if (allowCreate || othersPresent) return "admit";
  return timedOut ? "not-found" : "wait";
};

/** 나(playerId) 말고 다른 접속자가 있는지 */
export const hasOtherMembers = (members: readonly { playerId: string }[], myId: string): boolean =>
  members.some((m) => m.playerId !== myId);

/** 방 화면 상태: 상태 머신에서 나온 값 + "없는 방" */
export type RoomEntryStatus<S extends string> = S | "not-found";

/**
 * 이 방에 정상 입장했으면(joined) 이 탭에 "내 방"으로 기억한다.
 * 그래야 방장이 나가 혼자 남은 뒤 새로고침해도(내 presence 도 잠깐 내려가 방이 빈다) 없는 방으로 막히지 않는다.
 * 연결 중·가득 참·없는 방은 기억하지 않는다(들어간 적 없는 코드는 계속 차단).
 */
export const shouldRememberJoinedRoom = (status: string): boolean => status === "joined";

export const withNotFound =<S extends string>(status: S, notFound: boolean): RoomEntryStatus<S> => (notFound ? "not-found" : status);
