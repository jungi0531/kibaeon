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

### Stage 2 — 실시간 대결 (`/duel`, `/duel/[code]`) (완료)

- `/duel`: 닉네임 입력 → **방 만들기**(코드 생성, `rooms`에 기록 시도 후 이동) 또는 **코드로 들어가기**.
- `/duel/[code]`: 닉네임이 없으면 닉네임만 받고 입장(회원가입 없음). 잘못된 코드는 404.
  - **대기실**: 초대 링크 공유(`navigator.share` 지원 시) / 복사(클립보드), 참가자 2칸(방장·준비 표시), 준비 토글, 닉네임 바꾸기.
  - **경기**: 3·2·1 카운트다운(그동안 입력창 읽기 전용) → 연습 모드와 같은 입력·IME·채점(`components/typing.tsx`의 `useTypingSession`) → 나/상대 진행률 막대. 데스크톱은 왼쪽 내 영역, 오른쪽 진행 상황 패널. 모바일은 진행률 막대를 위에 두고 문장·입력창을 키보드 위에 둔다.
  - **결과**: 승패·무승부·부전승, 두 사람의 타수·정확도·시간(미완주 표시), 다시 하기(재대결) / 홈으로.
  - 세 번째 입장자: "방이 가득 찼어요".
- 코드 구성:
  - `lib/duel/protocol.ts`: 페이로드 타입·검증·상수
  - `lib/duel/machine.ts`: 상태 머신 리듀서·선택자
  - `lib/duel/room-code.ts`, `lib/duel/identity.ts`, `lib/duel/guest-store.ts`
  - `lib/realtime/`: 어댑터 인터페이스, `supabase.ts`, `demo.ts`
  - `lib/duel/records.ts`: 선택적 DB 기록
  - `components/duel/use-duel-room.ts`: 연결과 리듀서를 잇는 훅
- `supabase/migrations/`: `rooms`, `match_results` + RLS.

### Stage 3 — 선택적 구글 로그인·기록 (완료)

- **인증**: Supabase Auth의 Google 프로바이더만 쓴다(이메일·매직 링크·익명 없음).
  - `@supabase/ssr`로 브라우저(`lib/supabase/client.ts`)·서버(`lib/supabase/server.ts`) 클라이언트를 만들고, 세션 갱신은 `proxy.ts`가 맡는다.
  - OAuth 콜백 `app/auth/callback/route.ts`에서 `exchangeCodeForSession`을 하고, `next`는 `safeNextPath`가 같은 사이트 경로만 허용한다.
- **헤더**(`components/site-header.tsx`): 모든 화면 위쪽. 로고 + **설정** 버튼 + 로그인 영역(로그아웃 상태면 "구글로 로그인", 로그인 상태면 "로그아웃"). 데모 모드에서는 로그인 영역을 숨긴다. 내 정보(`/me`) 링크는 헤더에 두지 않고 로비의 내 캐릭터 패널과 설정 창에 둔다.
  - **설정 창**(`components/settings/`): 네이티브 `<dialog>`(`showModal`). 모바일은 아래에 붙는 시트, 데스크톱은 헤더 오른쪽 아래의 작은 창. 열면 창 안으로 포커스, Tab/Shift+Tab 순환(`nextFocusIndex`), Esc·바깥 누르기·"닫기"로 닫고 포커스는 설정 버튼으로 돌아온다. 열린 동안 뒤 화면 스크롤을 막는다.
  - 칸 목록은 `lib/settings/sections.ts`의 `SETTINGS_SECTIONS`. 지금은 **소리**(켜짐/꺼짐 + 음량 슬라이더 `volumePercent`/`withVolumePercent`) 하나, 아래에 "내 정보" 링크. 새 설정은 목록에 한 줄 + 칸 컴포넌트 하나로 더한다.
- **프로필·닉네임 설정**: 구글 실명(`user_metadata`)·이메일은 읽지도 보여 주지도 않는다. 로그인하면 `profiles`의 `nickname`·`character`만 읽고, 행이 없거나 `nickname`이 null이면 "닉네임 없음" 상태(`AuthState.nickname = null`)다. 행을 자동으로 만들지 않는다.
  - 닉네임이 없으면 `NicknameGuard`(루트 레이아웃)가 **`/welcome`**으로 보낸다(`nicknameSetupTarget`, 지금 경로를 `next`로 기억하고 `safeNextPath`로 검증). 키보드 낱말 예시(`randomNickname`, 예: 키캡123)를 미리 채우고 "다른 이름"으로 다시 뽑는다. 저장하면 내 행에 upsert하고 원래 경로로 돌아간다.
  - 로그인 닉네임 규칙(`validateProfileNickname`, DB 제약과 같음): 2~12자, 앞뒤 공백·띄어쓰기 없음, 한글(완성형)·영문·숫자·밑줄만. 게스트 닉네임 규칙은 그대로(1~12자).
  - 고른 키캡 캐릭터는 `profiles.character`에도 저장하고, 로그인할 때 프로필에 캐릭터가 있으면 이 브라우저(localStorage)에 가져온다.
  - 대결·연습에서는 로그인 상태면 프로필 닉네임을 쓴다(`effectiveGuest`). 실시간 신원 `playerId`는 게스트 uuid를 유지하고, 없으면 자동으로 만들어 닉네임 입력 없이 입장한다.
- **기록**(`match_results` 확장):
  - 로그인 상태면 연습 결과와 대결 결과를 저장한다(`practiceRecordRow`, `duelRecordRow`, `duelRowToSave`). 저장 전에 DB 제약과 같은 규칙으로 검증한다(`validateRecordInsert`).
  - 대결은 못 끝내고 진 경기도 패배로 남긴다(수치 없음). 부전승은 `by_forfeit`로 표시한다.
  - 비로그인·데모는 예전처럼 게스트 기록(완주했을 때만), 미리보기는 저장하지 않는다.
- **내 정보**(`/me`, `components/myroom/`): 게스트도 들어온다. 칸마다 `MyRoomSection`(손그림 패널 + 손글씨 제목)이라 꾸미기 칸을 나중에 더하기 쉽다. 데스크톱은 왼쪽(캐릭터·닉네임)·오른쪽(내 기록) 두 줄, 모바일은 위아래로.
  - **내 캐릭터**: 큰 캐릭터 + 키캡 3개 선택기(로비에서 옮김). localStorage에 저장하고, 로그인했으면 `profiles.character`에도 저장한다.
  - **닉네임 바꾸기**: 로그인 → 프로필 닉네임(새 규칙), 게스트 → 이 브라우저의 게스트 닉네임(규칙 그대로). 이메일은 보여 주지 않고 "구글 계정으로 로그인됨"만.
  - 키 소리(켜기·끄기 + 음량)는 헤더의 **설정** 창으로 옮겼다. 사운드팩 고르기는 아직 숨김.
  - **내 기록**: 최근 20개(날짜·모드·타수·정확도·시간·결과), 최고 타수, 평균 정확도(완주 기록만), 대결 승·패·무. 최근 500개를 불러와 집계한다(`summarize`). 비로그인이면 로그인 안내, 데모 모드면 로그인 기능이 없다는 안내를 보여 준다.
- **미리보기**: 개발 환경 + `?preview=1`일 때만 가짜 로그인과 가짜 기록(`lib/auth/preview.ts`).

### 대결 v1 — 시리즈(3판 2선승)·바로 재대결 (진행 중)

- **시리즈**: 한 번의 대결 = 3판 2선승. 설정은 `lib/duel/series.ts` 하나(`ROUNDS_TO_WIN = 2`, `SENTENCES_PER_ROUND = 1`, `BEST_OF = 2×선승−1`). 다른 곳에 판 수를 적지 않는다(`seriesLabel()`).
  - 한 판 = 문장 하나. `SENTENCES_PER_ROUND > 1`은 아직 지원하지 않는다(start 이벤트가 `sentenceId` 하나만 싣는다).
  - 판 승자는 예전 규칙 그대로(완주 시간이 짧은 사람, 나가면 부전패). 두 사람이 같은 `finish` 기록을 비교하므로 양쪽 점수가 같다. 판이 닫힌 뒤 늦게 온 기록은 보여 주기만 하고 승자는 바꾸지 않는다.
  - **비긴 판**: 점수 없이 새 문장으로 다시 한다(판 기록에는 무승부로 남는다).
  - 시리즈 안에서는 같은 문장을 다시 고르지 않는다(`pickSentence(usedIds, rng)`). 재대결 첫 판도 지난 시리즈 문장을 뺀다.
- **판 사이(`between`)**: 판이 끝나면 2.5초(`BETWEEN_ROUNDS_MS`) 동안 판 결과(승자·패자 캐릭터 이김/짐 자세, 두 사람 기록, 점수)를 보여 주고, 호스트가 다음 판 `start`를 보낸다.
- **바로 재대결**: 시리즈 결과에서 둘 다 "다시 하기"를 누르면 대기실·준비를 거치지 않고 호스트가 바로 새 시리즈 `start`를 보낸다(점수·쓴 문장 초기화).
  - 누른 뒤 "상대를 기다리는 중…". 15초(`REMATCH_TIMEOUT_MS`) 안에 상대가 안 누르면 시간 초과 안내 + "대기실로".
  - 상대가 방을 나가면(presence) 결과 화면에서 바로 알리고 "대기실로"를 보여 준다(예전처럼 저절로 대기실로 가지 않는다).
- **이탈**: 판 중이든 판 사이든 상대가 사라지면 10초 재접속 대기 → 넘으면 **시리즈 전체 부전승**. 새 세션으로 들어오면 바로 부전승. 완주하고 나간 상대는 그 판은 기록대로 판정하고 판 사이부터 대기를 센다.
- **기록**: 예전과 같은 모양의 행을 **판마다 하나** 저장한다(`match_results`, 마이그레이션 없음). 그래서 내 기록의 전적(승·패·무)은 **판 수**를 센다. 시리즈 승패는 아직 저장하지 않는다. 판 사이에 상대가 나가 생긴 시리즈 부전승은 새 판이 없으므로 행을 만들지 않는다.
- **presence 캐릭터**: `PresenceMeta.character`(선택, `isCharacterId`로 검증, 이상한 값이면 그 필드만 버림). 판 사이·결과 화면의 캐릭터에 쓴다.
- **오타 명장면**: 시리즈마다 사람별로 "확실한" 오타 하나를 골라 결과 화면에서 나란히 보여 준다(`lib/duel/slips.ts`, 두벌식 변환 `lib/dubeolsik.ts`).
  - 입력 스냅숏(값·조합 중·목표)을 넣는 리듀서. **조합 중 스냅숏은 판정하지 않고**, 끝의 덜 친 글자도 판정하지 않는다(받침 이동 달→닭→달기, 겹받침, 쌍자음 중간 상태는 잡히지 않음).
  - 잡는 것: (a) 띄어쓰기로 확정된 단어가 같은 자리 목표 단어와 다름(띄어쓰기가 어긋나 단어 위치가 안 맞으면 판정 안 함), (b) 그 단어가 로마자이고 두벌식으로 바꾸면 목표와 앞부분이 맞음 → 한영 실수("dkssud → 안녕"), (c) 조합 중이 아닐 때(직전도) 끝을 지웠고 지운 글자에 확실히 틀린 글자가 있음(목표의 조합 중간 상태는 틀림 아님). 이어 지우는 동안은 한 번만.
  - 고르기: 한영 → 가장 긴 틀린 단어 → 지운 글자, 같으면 먼저 것. 판마다 모아 시리즈 단위로 고르고 새 시리즈에서 비운다.
  - 판이 끝날 때마다 `slip` 이벤트로 지금까지 고른 하나(없으면 `kind: "none"`)를 보낸다. 결과 화면은 상대의 마지막 판 것이 올 때까지 "받아 오는 중…", 3초(`SLIP_WAIT_MS`) 뒤엔 받은 것(없으면 "깔끔했어요").
  - **DB·콘솔·Sentry로 보내지 않는다.** 글자는 제어·서식 문자를 빼고 24자까지.
- **결과 카드**: 시리즈 결과 화면(재대결 버튼 아래)에서 공유용 PNG 한 장을 만든다. 무엇을 어디에 쓸지는 `lib/duel/card.ts`(순수·테스트), 그리기는 `components/duel/result-card/`.
  - 1080×1350(4:5 세로): 휴대폰·메신저·피드에서 크게 보이고 두 캐릭터와 두 장면을 위아래로 담기 좋다.
  - **브라우저 캔버스에서만 그린다**(서버·URL로 닉네임·오타를 보내지 않음). 글자는 페이지의 next/font 글꼴로 `ctx.fillText` — 그릴 글자마다 `document.fonts.load` 로 unicode-range 조각을 받고 `document.fonts.ready` 뒤에 그린다(`assets/fonts` 의 OG 서브셋은 글자가 모자라 못 쓴다). 캐릭터는 글자 없는 정지 SVG(`StaticKeycapCharacter`, 자세는 `lib/character/static-pose.ts`)를 이미지로 `drawImage`.
  - 이름·오타는 `cleanCardText`(제어·방향 바꾸기 문자 제거)를 거치고 `ctx.measureText` 로 재서 줄이거나 말줄임(`fitText`). SVG 글자로 쓸 일이 있으면 `escapeXml`.
  - "오타 빼고 공유"를 켜면 오타 글자가 카드에서 빠지고 중립 문구 한 줄. 공유하기는 파일 공유 → 글+주소 공유 → 이미지 저장 순으로, 사용자가 닫으면(AbortError) 조용히. 링크 복사는 사이트 주소.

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

### `match_results` (게스트 결과 + 로그인 사용자 기록)

| 컬럼 | 타입 | 설명 |
| --- | --- | --- |
| `id` | `uuid` PK default `gen_random_uuid()` | |
| `user_id` | `uuid` null → `auth.users` (on delete cascade) | 로그인 사용자 기록이면 본인 id, 게스트면 null |
| `mode` | `text` default `'duel'` | `practice` / `duel` |
| `room_code` | `text` null | 대결이면 필수(방 코드 형식). `rooms` FK는 두지 않는다 |
| `sentence_id` | `int` null | |
| `nickname` | `text` | 1~12자 |
| `wpm` · `accuracy` · `time_ms` | `int` null | 완주했으면 모두 있고, 못 끝낸 대결이면 모두 null |
| `finished` | `boolean` default true | |
| `outcome` | `text` null | `win` / `lose` / `draw`. 로그인 사용자의 대결이면 필수 |
| `by_forfeit` | `boolean` default false | 부전승 |
| `won` | `boolean` null | 예전 게스트 행과의 호환용 |
| `created_at` | `timestamptz` default `now()` | |

- 모양 제약: 연습은 방·승패 없음. 대결은 방 코드 필수. 완주 여부와 수치가 맞아야 한다.
- RLS:
  - 게스트 insert는 `user_id is null`일 때만, 로그인 사용자 insert는 `user_id = auth.uid()`일 때만.
  - select는 로그인 사용자가 자기 행만, 게스트 행은 예전처럼 최근 7일만.
  - update/delete 정책 없음(권한도 회수).
- 신뢰할 수 없는 클라이언트 값이므로 랭킹 용도로 쓰지 않는다.
- **테이블이 없거나 기록이 실패해도 게임은 그대로 동작한다.**

### `profiles`

| 컬럼 | 타입 | 설명 |
| --- | --- | --- |
| `id` | `uuid` PK → `auth.users` (on delete cascade) | |
| `nickname` | `text` null | null = 아직 안 정함. 2~12자, 앞뒤 공백 없음, `^[가-힣a-zA-Z0-9_]+$` |
| `character` | `text` null | 키캡 캐릭터 `mieum`·`ieung`·`siot` |
| `created_at` · `updated_at` | `timestamptz` | `updated_at`은 트리거로 갱신 |

- RLS: 본인 행만 select/insert/update(`auth.uid() = id`), delete 없음. 행은 사용자가 `/welcome`에서 닉네임을 정할 때 upsert한다. 구글 이름을 복사하는 DB 트리거는 없다(`20261220000000_nickname_setup.sql`이 예전에 구글 이름·이메일로 만들어진 닉네임을 null로 지운다).

## 4. 실시간 프로토콜

### 채널

- 채널 이름: **`room:{code}`** (예: `room:K7P2QX`). 방 코드는 6자리 대문자/숫자이고, 헷갈리는 `0 O 1 I`는 쓰지 않는다.
- Supabase: `supabase.channel('room:K7P2QX', { config: { presence: { key: playerId }, broadcast: { self: false } } })`. 모든 경기 이벤트는 broadcast 이벤트 이름 **`duel`** 하나로 보내고, 종류는 `payload.type`으로 구분한다.
- 내가 보낸 이벤트는 돌아오지 않으므로(`self: false`) 보낸 쪽은 같은 이벤트를 자기 리듀서에 직접 넣는다.
- 데모 모드: `new BroadcastChannel('kibaeon:room:K7P2QX')`.
  - presence 흉내: 입장 시 `hello`(받은 쪽은 즉시 자기 presence로 답함), **1초마다 heartbeat**, **3초 동안 소식이 없으면 이탈**, `pagehide`·`leave` 때 `bye`.
- 받은 페이로드는 모두 검증(`parsePresenceMeta`, `parseDuelEvent`)하고, 형식이 틀리면 버린다.

### Presence 페이로드

```ts
type PresenceMeta = {
  playerId: string;   // 게스트 uuid
  nickname: string;
  ready: boolean;     // 이 라운드에 준비했는지
  joinedAt: number;   // epoch ms. 호스트·정원 순서 결정용. 어댑터가 정하고, 같은 페이지에서는 재연결해도 유지
  round: number;      // 지금 있는 라운드(판마다·재대결마다 +1)
  character?: "mieum" | "ieung" | "siot"; // 고른 키캡 캐릭터(선택)
};
```

**입장 시각(`joinedAt`)은 어댑터가 정한다**(`arrivalStamp`). 기기마다 시계가 달라서, 그냥 `Date.now()`를 쓰면 시계가 느린 기기가 나중에 들어와 먼저 온 참가자를 "가득 찼어요"로 밀어낼 수 있다. 그래서:

1. 채널에 붙은 뒤 기존 접속자 목록을 먼저 받는다. Supabase는 첫 presence sync, 최대 1.5초. 데모는 `hello` 응답을 150ms 동안 모은다.
2. `joinedAt = max(내 시계, 기존 접속자 joinedAt 최대값 + 1)`로 정한 뒤 presence에 등록한다.
3. 그 전까지는 나 자신도 목록에 넣지 않는다(잘못된 순서로 잠깐 보이지 않게).

`round`를 둔 이유: 재대결 직후 상대의 presence가 아직 이전 라운드의 `ready: true`이면 바로 시작해 버릴 수 있다. 그래서 **`ready && round === 내 라운드`일 때만 준비한 것으로 본다**. 대기실에서 상대의 라운드가 더 크면(내가 늦게 들어옴) 그 라운드를 따라간다.

### Broadcast 이벤트 (`event: "duel"`, 모든 페이로드에 `playerId`, `round`)

| `type` | 추가 필드 | 보내는 쪽 | 설명 |
| --- | --- | --- | --- |
| `ready` | `ready: boolean` | 각자 | 준비/취소. presence `ready`도 함께 갱신한다(이벤트는 즉시 반영용, presence는 늦게 들어온 사람용) |
| `start` | `sentenceId`, `startAt` | 호스트 | 둘 다 준비되면 호스트가 0.4초 뒤(그 사이 취소하면 보내지 않음) 문장을 고르고(직전 문장 제외) `startAt = Date.now() + 3000`(호스트 시계 기준 epoch ms)을 보낸다 |
| `progress` | `typedJamo`, `correctJamo`, `progress`(0~1) | 각자 | 입력마다, **최대 10회/초로 스로틀**(trailing, 완주 시 flush해서 마지막 값은 반드시 전송) |
| `finish` | `wpm`, `accuracy`, `timeMs` | 각자 | 완주 시. `timeMs`는 내 시계로 보정한 `startAt` 기준 |
| `rematch` | — | 각자 | 재대결 요청. 둘 다 보내면 호스트가 바로 새 시리즈 `start`(`round + 1`) |
| `slip` | `kind`(`none`·`hanyeong`·`word`·`erased`), `typed`, `expected`, `converted`(한영만, 필수) | 각자 | 판이 끝날 때마다 이번 시리즈 내 오타 하나. `round` = 방금 끝난 판. 문자열만, 제어·서식 문자 제거 뒤 1~24자가 아니면 거절. 이번 시리즈 밖의 판 번호는 무시, 사람마다 더 나중 판 것으로 바꾼다 |

- 알 수 없는 `playerId`(presence에 없는 사람)의 이벤트, 다른 라운드의 이벤트, 경기 명단 밖 사람의 `progress`/`finish`는 무시한다.
- **동시 start**: presence가 잠깐 어긋나 두 사람이 모두 자기가 호스트라고 보고 start를 보낼 수 있다. 같은 라운드의 start가 카운트다운 중에 또 오면 **입장 순이 더 빠른 사람의 start로 바꾼다**. 그러면 양쪽 모두 같은 start로 맞춰진다.
- **시계 차이 보정**: 원격 start를 받으면 남은 시간 `startAt - now`를 **[2000, 3000]ms로 잘라** 내 시계 기준 시작 시각으로 쓴다(`localStartAt`). 기록은 각자 로컬에서 잰 `timeMs`로 비교한다.

### 상태 머신 (`lib/duel/machine.ts`)

`lobby → countdown → playing → between → countdown → … → finished → (바로 재대결) countdown / (대기실로) lobby`. 순수 리듀서이고, 입력은 `presence`, `event`, `setReady`, `tick`, `toLobby`이다. `round`는 이벤트 번호로, 판이 새로 시작할 때마다 1씩 오른다(대기실의 첫 판만 지금 번호). 판 사이·재대결의 `start`는 고정 명단의 호스트가 보낸 `round + 1`만 받는다. 아래는 한 판 기준 설명이고, 시리즈는 1장 "대결 v1"을 본다.

- **lobby**: 참가자 = 입장 순 앞의 2명. 호스트이고, 둘 다 준비했으면 start.
- **countdown**: start를 받으면 그 순간의 두 참가자를 **명단(roster)으로 고정**한다. 내 준비 상태는 풀린다. `now >= startAt`이면 playing.
- **playing**: progress·finish를 기록한다.
  - 첫 finish가 오면 **10초 유예**(`FINISH_GRACE_MS`)를 둔다.
  - 둘 다 끝나거나 유예가 끝나면 finished.
- **승자 판정**:
  - 완주하지 못한 채 나간 사람이 있으면 남은 사람의 **부전승**. **이미 완주한 사람은 나가도 부전패가 아니다**(기록대로 판정하고, 남은 사람은 완주 유예 동안 계속 칠 수 있다).
  - 아니면 완주한 사람 중 **`timeMs`가 가장 짧은 사람**이 이긴다. 같으면 **무승부**, 한 명만 완주했으면 그 사람이 이긴다.
  - 유예가 끝난 뒤 늦게 도착한 기록도 결과에 표시한다.
- **finished → lobby**: 두 사람이 모두 `rematch`를 보내면 대기실로 간다.
  - 라운드 +1, 준비 해제, 기록 초기화. 새 라운드에서 호스트가 새 문장을 고른다.
  - 상대가 이미 나갔다면 다시 하기 버튼은 "대기실로"가 되고, 혼자 대기실로 간다. 재대결을 기다리는 중에 상대가 나가도 대기실로 간다.
  - 내가 아직 완주 유예 중일 때 상대의 `rematch`가 먼저 도착하면 **기억해 두었다가**, 내가 결과 화면에서 누르는 순간 대기실로 간다.
- 화면 문구·버튼 상태·남은 초·기록 행은 `lib/duel/view.ts`의 순수 함수로 계산한다.

### 방 정원과 호스트

- **정원 2명.** presence를 `joinedAt` 오름차순(같으면 `playerId` 사전순)으로 정렬해 **앞의 2명만 참가자**로 본다. 같은 `playerId`가 여럿이면 먼저 들어온 하나만 센다.
- **3번째 입장 거절**: 자신이 3번째 이후로 보이면 "방이 가득 찼어요" 화면을 띄우고 즉시 채널에서 나간다. 경기 중에는 명단이 고정되어 있으므로 참가자는 밀려나지 않는다.
- **호스트 = 먼저 들어온 사람**(정렬 1순위). 호스트만 `start`를 보낸다. 호스트가 나가면 남은 사람이 자동으로 호스트가 된다.

### 연결 끊김

- **대기실**: 상대가 presence에서 빠지면 목록에서 사라지고 "친구를 기다리는 중…"을 표시한다.
- **경기 중**(카운트다운 포함): 상대가 presence에서 빠지면 **10초 재접속 대기**(`RECONNECT_GRACE_MS`)하며 "상대 연결이 끊겼어요. n초 기다리는 중…"을 표시한다.
  - 같은 세션(같은 `joinedAt`)으로 돌아오면 계속한다.
  - 10초가 지나면 결과 화면으로 가서 "상대가 나갔어요 — 부전승이에요"를 표시한다.
  - 상대가 **새로고침 등으로 새 세션(다른 `joinedAt`)으로 들어오면** 경기 상태를 잃은 것이므로 즉시 부전승으로 처리한다.
  - 단, 상대가 이미 완주했다면 끊김·새로고침은 무시하고 기록대로 판정한다.
- **내 쪽 끊김**(Supabase): 채널 상태가 `CHANNEL_ERROR`/`TIMED_OUT`이면 "연결이 끊겼어요. 다시 연결하는 중…"을 표시한다. supabase-js가 다시 붙고, `SUBSCRIBED`가 되면 presence를 다시 track한다. 탭이 백그라운드에서 돌아오면(`visibilitychange`) presence를 다시 track한다.

### 로비 방 목록 (채널 `lobby`, DB 변경 없음)

- `rooms` 테이블에는 방장·상태가 없으므로, 공개 방 목록은 Supabase Realtime **presence 채널 `lobby`**로 만든다(`room:{code}`와 별개).
- 방을 만들 때 "로비에 공개"(기본 켬)를 고른다. 이 값은 초대 링크(URL)에 넣지 않고, **만든 사람 탭의 sessionStorage**(`kibaeon:lobby-public:{code}`)에만 둔다. 그래서 **방을 만든 사람만**, **방 화면에 있는 동안만** 알린다.
- 항목: `{ code, hostNickname, character, players: 1|2, phase: "waiting"|"playing", updatedAt }`. 경기(카운트다운·경기·결과) 중이면 `playing`, 대기실이면 `waiting`. 인원은 방 presence 인원(최대 2). 30초마다 다시 알려 `updatedAt`을 갱신한다.
- 받는 쪽(`lib/lobby/listing.ts`): 검증(`parseLobbyEntry`) → 방 코드별 최신 하나 → 2분 넘게 갱신 없는 항목 제외 → 대기중 먼저·최신순. 대기중이고 1/2일 때만 입장할 수 있다(`canJoin`). 입장은 `/duel/{code}`로 이동(게스트는 방에서 닉네임 입력).
- 방장이 방을 나가면 presence에서 빠지므로 목록에서도 바로 사라진다.
- supabase-js의 `channel(topic)`은 같은 topic이 남아 있으면 그 채널을 돌려주므로, 한 탭에서는 lobby 채널 하나를 나눠 쓰고 마지막 사용처가 떠난 뒤 잠시(5초) 뒤에 지운다(로비 → 방 이동 시 재사용).
- 데모 모드: `BroadcastChannel('kibaeon:lobby')` + heartbeat(방 데모와 같은 방식).

### 튜브 대전 (2~4명, 채널 `tube:{code}`, DB 없음)

- `/tube` → `/tube/{code}`. Realtime presence + broadcast(`event: "tube"`)만 쓴다. DB 쓰기·로비 방 목록 게시 없음. 데모 모드는 `BroadcastChannel('kibaeon:tube:{code}')`(`lib/realtime/tube.ts`).
- presence 는 대결과 같은 모양, `round` = 받은 판 번호(방장은 이걸로 start 를 받았는지 안다).
- 규칙(`lib/tube/engine.ts`): 시작 4칸, 8칸 구조 승리, 0칸 탈락, 최후 1인 승리. 12초마다(60초 뒤 8초마다) 전원 -1, 2분이면 튜브가 가장 많은 생존자 승리.
- 이벤트(`lib/tube/protocol.ts`): `start`·`state`(방장 → 모두, 판 전체 + 버전), `claim`(단어를 끝냈을 때만), `late`(그 사람에게만), `sync`(상태 요청), `rematch`(다시 하기 요청). 글자 단위 진행률은 보내지 않는다.
- 판정은 방장 클라이언트만: claim 을 도착 순서대로 `applyClaim` → `state`. 침몰도 방장이 시간 기준으로 적용한다. 받는 쪽은 판 번호가 크거나 버전이 오른 state 만 받는다(`lib/tube/room.ts`).
- 방장 교대는 경기 중엔 없다: 방장이 5초 넘게 presence 에서 사라지면 "방장이 나가서 대결이 종료됐어요". 대기실·결과 화면에서는 다음으로 먼저 온 사람이 방장.

## 5. 게스트 신원

- 닉네임을 처음 저장할 때 `crypto.randomUUID()`로 `playerId`를 만든다. 보안 컨텍스트가 아니라 `randomUUID`가 없으면 `getRandomValues`로 만든다.
- `{ playerId, nickname }`을 키 `kibaeon:guest`에 저장한다.
  - **Supabase 모드는 `localStorage`**: 같은 기기에서는 같은 사람으로 본다.
  - **데모 모드는 `sessionStorage`**: 같은 브라우저의 탭끼리 다른 사람이어야 하므로. "탭 복제"는 sessionStorage까지 복사하므로 데모 테스트에는 새 탭에 주소를 붙여 넣는다.
- 닉네임: 앞뒤 공백 제거, 연속 공백은 하나로, 최대 12자. 대기실에서 바꿀 수 있다(바꾸면 새 세션으로 다시 입장).
- 회원가입/로그인 없음. Supabase Auth의 익명 로그인은 RLS 강화가 필요할 때 검토한다.
