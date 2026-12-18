/** 사운드팩. 나중에 mechanical / normal 등을 같은 모양으로 추가한다. */
export interface SoundPack {
  id: string;
  /** UI 표시 이름(한국어) */
  label: string;
  /** 키 입력 소리 재생. volume 0~1 */
  play: (volume: number) => void;
  /** 사용자 제스처(포커스·탭) 시점에 미리 불러오기. 선택 */
  prepare?: () => Promise<void>;
  /** 페이지가 열릴 때 미리 받아 디코딩해 두기(사용자 동작 불필요). 선택 */
  preload?: () => Promise<void>;
  /** 잠든(suspended/interrupted) 컨텍스트 깨우기. 선택 */
  unlock?: () => void;
  /** 이 팩이 쓰는 AudioContext(없으면 만든다). 다른 효과음이 같은 컨텍스트를 함께 쓰게 한다. 선택 */
  context?: () => AudioContext | null;
}
