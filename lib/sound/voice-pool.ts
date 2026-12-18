/**
 * 동시 보이스 제한. 빠른 연타로 소리가 한도(MAX_VOICES)를 넘으면 가장 오래된 보이스부터 멈춘다.
 * 보이스의 stop 은 음원을 멈추고 노드를 정리하는 일까지 맡는다.
 */

export interface Voice {
  stop: () => void;
}

export interface VoicePool {
  add: (voice: Voice) => void;
  remove: (voice: Voice) => void;
  size: () => number;
}

export const createVoicePool = (max: number): VoicePool => {
  const voices: Voice[] = [];

  const remove = (voice: Voice): void => {
    const i = voices.indexOf(voice);
    if (i >= 0) voices.splice(i, 1);
  };

  const add = (voice: Voice): void => {
    voices.push(voice);
    while (voices.length > Math.max(1, max)) {
      const oldest = voices.shift();
      try {
        oldest?.stop();
      } catch {
        // 이미 멈춤 — 다른 보이스 정리는 계속한다
      }
    }
  };

  return { add, remove, size: () => voices.length };
};
