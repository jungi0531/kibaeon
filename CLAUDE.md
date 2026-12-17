# 키배온 (kibaeon) — 작업 지침

## 컨셉

"키배온"은 **친구와 1:1 실시간 한글 타자 대결** 웹앱이다.

- 방을 만들고 **초대 링크**를 보내 친구를 부른다.
- 친구는 **회원가입 없이 닉네임만 입력**하고 들어온다.
- **혼자 연습 모드**도 있다.

옛 앱(React+Vite / Spring Boot+MySQL+Redis)은 `legacy/spring-react` 브랜치에 있다. 이 브랜치(`renewal/nextjs`)는 새로 만드는 앱이다.
단계별 계획과 실시간 프로토콜은 [`docs/plan.md`](docs/plan.md)에 있다.

## 범위

| 단계 | 내용 |
| --- | --- |
| Stage 0 | 저장소 정리, Next.js 뼈대, 문서 (완료) |
| Stage 1 | 혼자 연습 (문장 타이핑, 자모 단위 타수·정확도, 키 소리) (완료) |
| Stage 2 | 1:1 실시간 대결 (초대 링크, 게스트 닉네임, 준비 → 카운트다운 → 경기 → 결과 → 재대결) (완료) |
| Stage 3 | 선택적 구글 로그인 + 기록 저장 + 내 기록(`/me`) (완료) |
| 비주얼 컨셉 | **손그림(색연필) + 빈티지 키보드** 컨셉, `/` 를 온라인 게임 로비로 (진행 중 — 소유자 요청) |

**범위 밖** (요청이 없으면 손대지 않는다): 새 이미지 제작, 사운드팩, 아이콘/OG 이미지.
기존 자산(`public/characters/` 키캡 캐릭터 PNG, `public/sounds/retro/` 키보드 사운드)은 보존만 하고, 쓰더라도 바꾸지 않는다(파일 수정·교체 금지).

## 스택

- **Next.js (App Router) + TypeScript** — `package.json`은 저장소 루트에 있다.
- **Supabase**: Realtime **broadcast**(경기 이벤트) / **presence**(방 참가자, 로비 방 목록 채널 `lobby`), Postgres + **RLS**(방·프로필·기록), Auth(**Google만**, `@supabase/ssr`, 세션 갱신은 `proxy.ts`).
- **Tailwind CSS v4** (`@tailwindcss/postcss`, 테마는 `app/globals.css`의 `@theme`).
- 테스트: **Vitest**. 린트: ESLint (`eslint-config-next`).
- 배포: **Vercel**.

## 명령어

```bash
npm run dev        # 개발 서버
npm run lint       # ESLint
npm run typecheck  # tsc --noEmit
npm test           # vitest run
npm run build      # 프로덕션 빌드
```

**작업을 끝내기 전에 lint / typecheck / test / build 가 모두 통과해야 한다.** 실패한 채로 완료라고 하지 않는다.

## 개발 원칙 (상시)

모든 작업에서 다음을 따른다.

1. **TDD**: 실패하는 테스트를 먼저 쓴다 → 실패를 확인한다 → 통과시키는 최소 구현 → 리팩터. 버그를 고칠 때도 그 버그를 재현하는 테스트부터 쓴다.
2. **순수 로직은 모두 단위 테스트**: 계산·판정·상태 전이·직렬화·시간 계산은 컴포넌트·훅 안에 묻지 말고 `lib/`의 순수 함수로 빼서 테스트한다. 컴포넌트는 그 함수를 부르고 그리기만 한다.
3. **테스트 없는 로직은 머지하지 않는다.** 정상 경로뿐 아니라 경계값·빈 입력·순서가 뒤바뀐 이벤트 같은 엣지 케이스도 넣는다.
4. **함수는 작게, 타입은 명확하게**: 한 함수는 한 가지 일만 한다. `any` 금지(ESLint `no-explicit-any: error`). 외부 입력(네트워크·저장소)은 `unknown`으로 받아 검증한다. 단언(`as`)은 최소한으로만 쓴다.
5. **커밋 전 `lint` / `typecheck` / `test` / `build`가 모두 통과**해야 한다.

## 규칙

### 레이아웃: 모바일과 데스크톱을 처음부터 함께

- 모든 화면은 **모바일(390px)과 데스크톱(1440px)** 레이아웃을 처음부터 같이 만든다. 나중에 반응형을 덧대지 않는다.
- **모바일 우선**: 기본 클래스가 모바일, `lg:` 등으로 데스크톱을 확장한다.
- 모바일에서는 가상 키보드가 화면을 가린다는 점을 고려한다(`dvh` 단위, 입력창/문장이 키보드 위에 보이도록).

### UI 문구

- 모든 UI 문구는 **한국어**. 짧고 친근한 해요체.

### 비밀값

- 비밀값·API 키를 **저장소에 절대 넣지 않는다**. 로컬 값은 `.env.local`(gitignore됨)에, 예시는 `.env.example`에 빈 값으로만.
- 클라이언트에 노출되는 값은 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`뿐이다. service role 키는 클라이언트 코드에 쓰지 않는다. 보안은 RLS로 지킨다.

### 로그인은 선택

- **로그인 벽을 만들지 않는다.** 게스트는 닉네임만으로 연습·대결·초대 링크 입장을 모두 할 수 있어야 한다. 구글 로그인은 기록 저장을 위한 선택 기능이다.
- 로그인 상태에서는 프로필 닉네임을 쓴다(실시간 신원 playerId 는 게스트 uuid 그대로).
- 기록 저장 실패는 조용히 무시한다(게임 흐름을 막지 않는다).
- `?preview=1` 미리보기(가짜 로그인)는 개발 환경에서만 켜진다. 프로덕션에서 켜지는 코드를 만들지 않는다.

### 데모 모드

- Supabase 환경 변수가 없으면 앱은 **데모 모드**로 동작해야 한다: 실시간 계층을 `BroadcastChannel` 기반 로컬 어댑터로 대체해 **같은 브라우저의 탭 두 개**로 대결을 시험할 수 있게 한다.
- 그래서 실시간 기능은 반드시 어댑터 인터페이스(예: `RealtimeRoom` — `join/track/send/on/leave`) 뒤에 두고, Supabase 구현과 BroadcastChannel 구현을 바꿔 끼울 수 있게 한다. 컴포넌트가 Supabase 클라이언트를 직접 부르지 않는다.

### 한글 IME 조합 처리 원칙

옛 코드는 "마지막 글자가 단독 자모(ㄱ-ㅣ)이면 조합 중"이라는 추측에 의존했다. 새 코드는 다음 원칙을 따른다.

1. **조합 상태는 이벤트로 판단한다**: `compositionstart` / `compositionupdate` / `compositionend`와 `InputEvent.isComposing`을 기준으로 한다. 단독 자모 휴리스틱은 보조 수단으로만.
2. **조합 중인 글자는 오타로 판정하지 않는다**. 화면에는 "입력 중" 스타일로만 보여준다. 확정된 글자만 맞음/틀림을 칠한다.
3. **진행도·타수는 자모 단위**(`lib/hangul.ts`)로 계산하므로 조합 중에도 실시간으로 올라간다(ㅎ→하→한).
4. **입력값의 진실은 `<input>`의 실제 value**다. `keydown`의 `key`로 글자를 재구성하지 않는다(모바일·IME에서는 `key`가 `"Process"`/`"Unidentified"`로 온다).
5. **조합 중 Enter/Space 처리 주의**: `keydown`에서 `e.nativeEvent.isComposing`(또는 `keyCode === 229`)이면 단축키로 처리하지 않는다. 마지막 글자 확정 전에 완료 판정을 하지 않는다.
6. **모바일**: 안드로이드 Gboard 등은 `compositionend` 없이 `input`만 오거나 단어 단위로 조합하는 경우가 있다. 이벤트 순서에 의존하지 말고, 매 `input`마다 value 전체를 목표 문장과 다시 비교하는 방식으로 구현한다. iOS Safari에서 input을 `opacity-0`으로 숨길 때도 포커스와 키보드가 유지되는지 확인한다.
7. 완료 판정은 **조합이 끝난 상태에서 value === 목표 문장**일 때만.

### 디자인 (손그림 + 빈티지 키보드)

- **종이**: 따뜻한 미색 바탕 + CSS 인라인 SVG 노이즈 결(이미지 파일 없음). 글자는 잉크 갈색, 순수 검정 금지.
- **손그림 선**: 패널은 `components/paper/sketch-panel.tsx`. 흔들리는 선은 레이아웃의 SVG 필터(`#pencil`)를 **장식 층(.sketch-line)에만** 건다. 글자·내용에는 필터를 걸지 않는다.
- **키캡 버튼**: `components/paper/keycap.tsx`(`Keycap`/`KeycapLink`, 누르면 키 소리) 또는 `components/ui.ts`의 `buttonClass`. 딱딱한 아래 그림자, 누르면 4px 내려간다.
- **글꼴**: 제목·로고 Gaegu(`font-hand`), 본문·타자 문장 Noto Sans KR(`font-sans`), 코드·각인 Nanum Gothic Coding(`font-mono`).
- **그라데이션·글래스모피즘·글로우·흐린 그림자 금지**. 이모지 아이콘 대신 `components/paper/icons.tsx`의 선 아이콘.
- 색은 `app/globals.css`의 테마 토큰(`bg`, `surface`, `border`, `fg`, `muted`, `accent`, `danger`, `key*`)만 쓴다. 다크 모드는 `prefers-color-scheme`(어두운 종이/칠판).
- 움직임(둥실거림·패럴랙스)은 `prefers-reduced-motion`에서 끈다. 패럴랙스는 마우스 포인터에서만.
- 키보드 포커스 표시(`focus-visible`)를 항상 남긴다.

### 코드

- 순수 로직(자모 계산, 프로토콜 직렬화, 방 상태 머신)은 `lib/`에 두고 Vitest로 테스트한다.
- 경로 별칭: `@/*` → 저장소 루트.
- git: 커밋·푸시는 사용자가 직접 한다.
