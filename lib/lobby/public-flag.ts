/**
 * "로비에 공개" 여부. 초대 링크에 넣지 않으려고 방을 만든 사람의 sessionStorage 에만 둔다.
 * 값이 있으면 = 내가 만든 방이고, "1" 이면 로비에 알린다.
 */
export const lobbyPublicKey = (code: string): string => `kibaeon:lobby-public:${code}`;

export const serializePublicFlag = (open: boolean): string => (open ? "1" : "0");

export const parsePublicFlag = (raw: string | null): boolean => raw === "1";
