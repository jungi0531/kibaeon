/** 방 코드: 6자리 대문자/숫자. 헷갈리는 0·O·1·I 는 쓰지 않는다. */
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ROOM_CODE_LENGTH = 6;
const PATTERN = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);

const randomIndexes = (count: number, max: number): number[] => {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    return Array.from(crypto.getRandomValues(new Uint32Array(count)), (n) => n % max);
  }
  return Array.from({ length: count }, () => Math.floor(Math.random() * max));
};

export const generateRoomCode = (
  pick: (count: number, max: number) => number[] = randomIndexes,
): string =>
  pick(ROOM_CODE_LENGTH, ROOM_CODE_ALPHABET.length)
    .map((i) => ROOM_CODE_ALPHABET[i])
    .join("");

/** 사용자가 입력한 코드 정리: 공백·하이픈 제거, 대문자 */
export const normalizeRoomCode = (input: string): string => input.replace(/[\s-]/g, "").toUpperCase();

export const isValidRoomCode = (code: string): boolean => PATTERN.test(code);
