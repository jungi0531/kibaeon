"use client";

import { useEffect } from "react";

/**
 * 타자 화면인 동안 <html data-typing> 을 켠다. globals.css 의 `typing:` 변형이 이걸 보고
 * 모바일(lg 미만)에서 사이트 머리말·방 제목을 접는다(가상 키보드가 입력창을 가리지 않게).
 * 서버 렌더에는 없고 마운트 뒤에만 붙으므로 하이드레이션과 부딪히지 않는다. 떠나면 지운다.
 */
export function useTypingMode(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    root.dataset.typing = "";
    return () => {
      delete root.dataset.typing;
    };
  }, [active]);
}
