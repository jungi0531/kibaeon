# 키배온 리뉴얼 계획

## 1. 단계

### Stage 0 — 정리와 뼈대 (완료)

- 옛 `kibaeon-frontend`, `kibaeon-backend` 삭제 (`legacy/spring-react` 브랜치에 보존).
- 루트에 Next.js(App Router) + TypeScript + Tailwind v4 + ESLint + Vitest 구성.
- 자산 보존: 키캡 캐릭터 → `public/characters/`, 키보드 사운드 → `public/sounds/retro/`.
- 옛 `PracticePage.tsx`의 자모 타수 계산을 `lib/hangul.ts`로 이식·보완하고 테스트 작성.
- 자리만 잡은 홈(`/`)과 준비 중 페이지(`/practice`, `/duel`).
- `CLAUDE.md`, 이 문서, README.

### Stage 1 — 혼자 연습 (`/practice`) (완료)

- 문장 목록은 **코드 안의 정적 목록**(`lib/sentences.ts`, `{ id, text }`, 직접 지은 46문장). 옛 앱은 DB에만 있었고 시드 데이터가 없어서 새로 작성했다. 대결 때도 `sentenceId`로 같은 문장을 가리킨다. id는 배열 순서이므로 새 문장은 끝에만 추가한다. `/practice?s={id}`로 특정 문장을 지정할 수 있다.
- 문장 표시: 목표 문장을 글자별로 칠한다(맞음/틀림/입력 중/아직, 현재 위치 밑줄). 아래 2장 "글자 표시" 참고.
- 입력창은 **숨기지 않고 보이는 `<input>`**으로 했다. iOS에서 숨긴 input의 포커스·키보드 문제를 피하기 위해서다. composition 이벤트 처리, autoComplete/autoCorrect/autoCapitalize/spellCheck 끔, 붙여넣기·끌어놓기 막음.
- Enter: 조합 중이면 IME 확정에 맡기고, 아니면 기본 동작을 막고 완료 조건이면 완료 처리.
- 실시간 타수(타/분)·정확도·시간·진행률 막대 → 결과 화면(타수, 정확도, 걸린 시간 / 다음 문장·다시하기·홈으로). 결과 화면에서는 "다음 문장"에 포커스가 가서 Enter로 바로 넘어간다.
- 모바일은 콘텐츠를 화면 위쪽에 몰아 가상 키보드가 올라와도 문장과 입력창이 보이게 했다.
- 키보드 사운드(`lib/sound`): `SoundPack { id, label, play(volume), prepare? }` 인터페이스. 지금은 `retro` 하나와 끄기. 설정은 `localStorage`의 `kibaeon:sound`(`{ pack, volume }`)에 저장하고, 화면 위쪽 토글로 바꾼다. 재생은 옛 `utils/sound.ts` 방식(Web Audio API, 첫 상호작용 후 `AudioContext` 생성, 버퍼 디코딩 후 매번 새 `BufferSource`+`GainNode`, `localStorage`에 on/off·볼륨) 이식. 파일 경로는 `/sounds/retro/vintage_keyboard_sound.wav`. SSR에서 `document`/`AudioContext`를 건드리지 않도록 클라이언트 전용으로.
- 모바일 390px / 데스크톱 1440px 동시 대응.

### Stage 2 — 1:1 대결 (`/duel`, `/r/[code]`)

- 방 만들기 → 초대 링크 복사/공유(`navigator.share` 지원 시).
- 게스트 닉네임 입장 → 대기실(presence) → 둘 다 준비 → 카운트다운 → 경기(상대 진행도 실시간) → 결과 → 재대결.
- Supabase 실시간 어댑터 + BroadcastChannel 데모 어댑터.
- `rooms` 테이블 + RLS. 선택적으로 `match_results`.

### 이후 (미정)

- 문장 카테고리/길이 선택, 개인 기록(localStorage).
- 관전, 3인 이상 방, 랭킹 등은 필요할 때 검토.
- 범위 밖 유지: 비주얼 컨셉, 새 이미지, 사운드팩, 아이콘/OG.

## 2. 타수·정확도 정의 (`lib/hangul.ts`, `lib/practice.ts`)

- **자모(타)**: 두벌식 키 입력 기준. 완성형 음절 = 초성 1 + 중성 1~2 + 종성 0~2. 겹모음(ㅘ 등)·겹받침(ㄳ 등)은 2타, 된소리(ㄲ 등)는 1타. 한글 외 문자·공백은 1타.
  - 옛 코드는 음절을 2/3타로만 셌다. 보완한 점이므로 옛 기록과 수치가 약간 다를 수 있다.
- **자모 스트림**: 문자열을 위 규칙으로 펼친 자모 배열. 한글 IME 조합은 스트림의 앞부분을 유지한다(ㅎ → 하 → 한 → 하나 = `ㅎ|ㅏ|ㄴ|ㅏ`). 그래서 조합 중간 상태를 따로 다루지 않고도 판정할 수 있다.

### 정확도 (확정): 진행 중 실수 반영, 키 입력 단위

입력값이 바뀔 때마다(`applyInput`):

1. 이전 입력과 새 입력의 자모 스트림에서 **공통 접두부 길이**를 구한다.
2. 그 뒤로 **새로 생긴 자모 하나하나를 1타**로 센다(`keystrokes += 새 자모 수`). 지우기(스트림이 짧아짐)는 타 수를 줄이지 않는다.
3. 새 자모가 **목표 자모 스트림의 같은 위치와 같으면 정타**(`correctKeystrokes += 1`).
4. **정확도(%) = round(정타 / 전체 타 × 100)**. 아직 안 쳤으면 100.

따라서 틀렸다가 지우고 고쳐 쳐도 처음 틀린 타는 정확도에 남는다. 예) 목표 `가나`: ㄱ·가·간·가너(ㅓ 오타)·간(지움)·가나 → 5타 중 4정타 = 80%.
모바일의 단어 단위 입력이나 자동 수정처럼 여러 글자가 한 번에 바뀌어도 바뀐 지점부터 다시 세므로 일관된다.

### 그 밖의 수치

- **타수(타/분)**:
  - 실시간: 현재 입력값의 자모 수 × 60000 / 경과 ms. 경과 1초 미만이면 0으로 표시해 첫 타에서 수치가 튀지 않게 한다.
  - 결과: 목표 문장 자모 수 × 60000 / 걸린 ms.
  - 경과 시간이 0 이하이면 0.
- **시작 시각**: 연습은 첫 자모를 입력한 순간. 대결은 `startAt`.
- **진행률(0~1)** = 목표와 일치하는 앞부분 자모 수 / 목표 자모 수. 대결의 `progress` 페이로드도 이 값을 쓴다. `typedJamo`는 현재 입력 자모 수, `correctJamo`는 일치하는 앞부분 자모 수.
- **완료**: 조합이 끝난 상태(composition 중 아님)에서 입력값이 목표와 정확히 같을 때만. 틀린 글자가 남아 있으면 끝나지 않는다.
  - 문장이 한글로 끝나면 마지막 글자가 조합 중으로 남는다. 이때는 Enter로 확정하거나(`compositionend`에서 판정) 문장부호를 쳐서 끝낸다. 그래서 문장 목록은 모두 문장부호로 끝난다.

### 글자 표시 (`evaluateChars`)

- 확정된 글자는 맞음/틀림으로 칠한다. 공백 오타도 배경색으로 보이게 한다.
- 마지막 글자가 조합 중(composition 이벤트)이면 판정을 보류한다("입력 중" 점선 밑줄).
- composition 이벤트가 없는 모바일 IME에 대비한 보조 규칙: 마지막 글자의 자모가 목표의 남은 자모 스트림의 앞부분이면 "입력 중"으로 본다. 예) 목표 `한`에 `ㅎ`·`하`, 목표 `하나`에 `한`.
- 목표보다 긴 입력은 문장 끝에 취소선으로 따로 표시한다.

## 3. 데이터 모델 (Supabase Postgres)

실시간 진행 상황(타이핑 중 progress 등)은 **테이블에 쓰지 않고 broadcast로만** 주고받는다. DB는 방 존재 확인과 결과 기록 정도만.

### `rooms`

| 컬럼 | 타입 | 설명 |
| --- | --- | --- |
| `code` | `text` PK | 초대 코드(예: 6자리 영숫자, 헷갈리는 문자 0/O/1/I 제외) |
| `created_at` | `timestamptz` default `now()` | |
| `expires_at` | `timestamptz` | 예: 생성 후 24시간. 만료된 방은 입장 불가, 주기적 삭제 |

- RLS: `anon`은 `insert`(code만, 서버 기본값 사용)와 `select`(code로 단건 조회) 허용, `update`/`delete` 불가.
- 정원·호스트 같은 런타임 상태는 DB가 아니라 presence로 관리한다.

### `match_results` (선택)

| 컬럼 | 타입 | 설명 |
| --- | --- | --- |
| `id` | `uuid` PK | |
| `room_code` | `text` FK → rooms | |
| `sentence_id` | `int` | |
| `player_id` | `uuid` | 게스트 uuid |
| `nickname` | `text` | |
| `wpm` | `int` | 타/분 |
| `accuracy` | `int` | % |
| `time_ms` | `int` | |
| `created_at` | `timestamptz` | |

- RLS: `anon` `insert`만 허용(값 범위 check 제약), `select`는 같은 방 코드로만. 신뢰할 수 없는 클라이언트 값이므로 랭킹 용도로 쓰지 않는다.

## 4. 실시간 프로토콜

### 채널

- 채널 이름: **`room:{code}`** (예: `room:K7P2QX`).
- Supabase: `supabase.channel('room:K7P2QX', { config: { presence: { key: playerId }, broadcast: { self: false } } })`.
- 데모 모드: `new BroadcastChannel('kibaeon:room:K7P2QX')` 위에 같은 인터페이스(presence 흉내: 입장 시 `hello`, 주기적 heartbeat, `beforeunload` 시 `bye`)를 구현.

### Presence 페이로드

```ts
type PresenceState = {
  playerId: string;   // 게스트 uuid
  nickname: string;
  ready: boolean;
  joinedAt: number;   // epoch ms, 호스트 결정용
};
```

### Broadcast 이벤트

| 이벤트 | 페이로드 | 보내는 쪽 | 설명 |
| --- | --- | --- | --- |
| `ready` | `{ playerId, ready: boolean }` | 각자 | 준비/취소. presence `ready`도 함께 갱신(늦게 들어온 사람은 presence로 상태를 얻음) |
| `start` | `{ sentenceId, startAt }` | 호스트 | 둘 다 준비되면 호스트가 문장을 고르고 `startAt = Date.now() + 3000`(호스트 기준 epoch ms)을 보낸다. 양쪽 모두 `startAt`까지 카운트다운 후 입력 허용 |
| `progress` | `{ playerId, typedJamo, correctJamo, progress }` | 각자 | `progress`는 0~1. 입력마다 보내되 **최대 10회/초로 스로틀**, 마지막 값은 반드시 전송 |
| `finish` | `{ playerId, wpm, accuracy, timeMs }` | 각자 | 문장 완료 시. `timeMs`는 `startAt` 기준. 둘 다 finish하면 결과 화면(먼저 끝낸 사람 승) |
| `rematch` | `{ playerId }` | 각자 | 재대결 요청. 둘 다 보내면 양쪽 `ready=false`로 초기화 후 대기실로 |

- 모든 페이로드에 `playerId`를 넣어 보낸 사람을 식별한다. 알 수 없는 `playerId`(presence에 없는 사람)의 이벤트는 무시한다.
- **시계 차이**: `startAt`은 호스트 시계 기준이다. 게스트는 수신 시 남은 시간을 계산하는데, 큰 차이가 나면 `max(0, startAt - Date.now())`가 0이 되거나 너무 길어질 수 있으므로, 수신 시각 기준으로 `min(3000, startAt - Date.now())` 범위로 보정한다. 기록 비교는 각자 로컬에서 잰 `timeMs`로 한다.

### 방 정원과 호스트

- **정원 2명.** presence sync 시 `joinedAt` 오름차순(같으면 `playerId` 사전순)으로 정렬해 **앞의 2명만 참가자**로 본다.
- **3번째 입장 거절**: 입장 직후 presence sync에서 자신이 3번째 이후면 "방이 가득 찼어요" 화면을 띄우고 즉시 `untrack`/채널 해제.
- **호스트 = 먼저 들어온 사람**(정렬 1순위). 호스트만 `start`를 보낸다. 호스트가 나가면 남은 사람이 자동으로 호스트가 된다.
- 같은 `playerId`가 탭 두 개로 들어오면 presence key가 같으므로 한 명으로 취급한다(데모 모드 테스트는 탭마다 다른 신원이 필요 → 데모 모드에서는 `sessionStorage`로 탭별 신원을 쓴다).

### 연결 끊김

- presence `leave`로 상대 이탈 감지.
  - 대기실: 상대 슬롯을 비우고 "친구를 기다리는 중" 표시.
  - 경기 중: **10초 유예**. 그동안 돌아오면(presence `join`, 같은 `playerId`) 계속. 넘기면 "상대 연결이 끊겼어요" 표시, 남은 사람은 혼자 끝까지 치거나 대기실로 돌아갈 수 있다(기록은 무효 처리).
- 내 쪽 끊김: 채널 상태가 `CHANNEL_ERROR`/`TIMED_OUT`/`CLOSED`면 "연결이 끊겼어요" 표시하고 재연결 시도. 재연결되면 presence 재 track.
- 탭이 백그라운드로 가면(모바일) 연결이 끊길 수 있으므로 `visibilitychange`로 복귀 시 상태 재동기화.

## 5. 게스트 신원

- 첫 방문 시 `crypto.randomUUID()`로 `playerId` 생성, 닉네임과 함께 **`localStorage`**에 저장(키 예: `kibaeon:guest` → `{ playerId, nickname }`).
- 닉네임: 공백 제거 후 1~12자. 입장 화면에서 수정 가능.
- 회원가입/로그인 없음. Supabase Auth의 익명 로그인은 RLS 강화가 필요할 때 검토.
- 데모 모드: 같은 브라우저 탭끼리 구분해야 하므로 `sessionStorage` 우선.
