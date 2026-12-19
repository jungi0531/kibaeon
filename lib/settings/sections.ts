/**
 * 헤더 "설정" 창의 칸 목록. 새 설정은 여기 한 줄 + components/settings/ 의 칸 컴포넌트로 더한다.
 */
export const SETTINGS_SECTIONS = [
  { id: "sound", title: "소리", description: "타건음 종류는 내 정보에서 바꿀 수 있어요." },
  { id: "theme", title: "화면 테마", description: "시스템을 고르면 기기 설정을 따라가요." },
] as const satisfies readonly { id: string; title: string; description?: string }[];

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]["id"];

export const settingsHeadingId = (id: SettingsSectionId): string => `settings-${id}`;
