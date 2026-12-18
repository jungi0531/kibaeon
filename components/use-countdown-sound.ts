"use client";

import { useEffect, useState } from "react";
import { createCountdownCueTracker, playCountdownSound, type CountdownCue, type CountdownSnapshot } from "@/lib/sound";

/**
 * 게임 시작 카운트다운 효과음(3·2·1·시작!). 맞대결·배터리 쟁탈전·단어 퀴즈전이 함께 쓴다.
 * 판정은 lib/sound/countdown-track(순수)이 하고, 여기서는 관찰값이 바뀔 때 넘기기만 한다.
 * - 같은 관찰값으로 다시 그려져도 effect 가 돌지 않고, 돌더라도 추적기가 중복을 거른다.
 * - 언마운트되면 더 관찰하지 않으므로 카운트다운 중에 화면을 떠나면 시작! 은 울리지 않는다.
 */
export function useCountdownSound(snap: CountdownSnapshot, play: (cue: CountdownCue) => void = playCountdownSound): void {
  const [tracker] = useState(() => createCountdownCueTracker(play));
  const { key, stage, seconds } = snap;
  useEffect(() => {
    tracker.observe({ key, stage, seconds });
  }, [tracker, key, stage, seconds]);
}
