# 키배온 (KIBAEON)

친구와 1:1로 겨루는 실시간 한글 타자 대결 웹앱.
초대 링크로 친구를 부르면, 친구는 회원가입 없이 닉네임만 넣고 들어옵니다. 혼자 연습하는 모드도 있습니다.

> 리뉴얼 진행 중입니다(Next.js). 옛 버전(React + Spring Boot)은 [`legacy/spring-react`](https://github.com/jungi0531/kibaeon/tree/legacy/spring-react) 브랜치에 있습니다.
> 계획: [`docs/plan.md`](docs/plan.md)

## 스택

Next.js (App Router) · TypeScript · Tailwind CSS v4 · Supabase (Realtime, Postgres) · Vitest · Vercel

## 시작하기

Node.js 20 이상이 필요합니다.

```bash
npm install
npm run dev
```

http://localhost:3000 에서 확인합니다.

Supabase 환경 변수가 없으면 **데모 모드**로 동작합니다(아래 참고).

### 데모 모드로 대결 시험하기

Supabase 없이 같은 브라우저의 탭 두 개로 대결을 시험할 수 있습니다.

1. `npm run dev` 후 http://localhost:3000/duel 에서 닉네임을 넣고 **방 만들기**.
2. 주소창의 방 주소(`/duel/XXXXXX`)를 복사해 **새 탭**에 붙여 넣고, 다른 닉네임으로 입장.
   - 데모 모드에서는 탭마다 다른 사람으로 취급합니다(신원을 `sessionStorage`에 저장). "탭 복제"는 신원까지 복사되므로 쓰지 마세요.
3. 두 탭에서 **준비** → 3·2·1 카운트다운 → 대결.
4. 세 번째 탭으로 들어가면 "방이 가득 찼어요"가 나옵니다.

탭끼리는 `BroadcastChannel`로 통신합니다. 다른 기기·브라우저와는 연결되지 않습니다. 화면 위쪽에 "데모 모드" 표시가 나옵니다.

## Supabase·Vercel 설정

실제로 친구와 다른 기기에서 대결하려면 Supabase Realtime이 필요합니다. 비밀값은 저장소에 넣지 마세요. `.env.local`은 git에서 제외되어 있습니다.

1. **Supabase 프로젝트 만들기**: https://supabase.com 에서 새 프로젝트를 만듭니다.
2. **마이그레이션 실행**(선택이지만 권장): 대시보드 **SQL Editor**에서 `supabase/migrations/`의 파일을 **이름 순서대로** 붙여 넣고 실행합니다.
   - [`20261217000000_init.sql`](supabase/migrations/20261217000000_init.sql): 방·게스트 대결 기록
   - [`20261218000000_auth_records.sql`](supabase/migrations/20261218000000_auth_records.sql): 프로필·로그인 사용자 기록(구글 로그인을 쓸 때)
   - 두 파일 모두 여러 번 실행해도 안전합니다.
   - supabase CLI를 쓴다면 `supabase link --project-ref <프로젝트 ref>` 후 `supabase db push`.
   - `rooms`, `match_results` 테이블과 RLS 정책이 생깁니다(anon은 insert와 최근 행 select만 가능, update/delete 불가).
   - 테이블이 없어도 실시간 대결은 동작합니다(기록 저장만 생략됨).
3. **Realtime 확인**: 대결은 테이블 없이 Realtime **Broadcast**와 **Presence**만 씁니다. 대시보드 **Realtime → Settings**에서 Realtime이 켜져 있고, **공개 채널 접근이 허용**되어 있는지 확인합니다("Allow public access"가 꺼져 private 채널만 허용되면 연결되지 않습니다).
4. **키 복사**: **Project Settings → API**(또는 Data API)에서 **Project URL**과 **anon public key**를 복사합니다. `service_role` 키는 절대 쓰지 마세요.
5. **로컬 환경 변수**: `.env.example`을 `.env.local`로 복사하고 값을 채웁니다.

   ```bash
   cp .env.example .env.local
   # NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   # NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
   ```

   `npm run dev`를 다시 시작하면 "데모 모드" 표시가 사라지고 Supabase로 연결됩니다.
6. **Vercel 환경 변수**: Vercel 프로젝트 **Settings → Environment Variables**에 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`를 추가합니다(Production·Preview 모두).
7. **Vercel 빌드 설정**: **Settings → Build and Deployment**에서
   - **Root Directory**: 비워 두기(저장소 루트). 옛 설정(`kibaeon-frontend`)이 남아 있으면 지웁니다.
   - **Framework Preset**: **Next.js**. 옛 Vite 설정(Output Directory `dist`, 빌드 명령 `vite build` 등)이 덮어쓰기로 남아 있으면 끄고 기본값을 씁니다.
8. **재배포**: 환경 변수는 빌드할 때 들어가므로(`NEXT_PUBLIC_*`) 설정을 바꾼 뒤 **Redeploy** 합니다.

## 구글 로그인 설정

구글 로그인은 **선택**입니다. 로그인하지 않아도 닉네임만으로 연습·대결·초대 링크 입장이 그대로 됩니다. 로그인하면 연습·대결 기록이 저장되고 **마이룸**(`/me`)에서 볼 수 있습니다. 이메일/비밀번호·매직 링크는 쓰지 않으므로 이메일 프로바이더 설정은 필요 없습니다.

먼저 위의 "Supabase·Vercel 설정"을 마치고, 마이그레이션 `20261218000000_auth_records.sql`부터 `20261220000000_nickname_setup.sql`까지 실행해 둡니다.

1. **Google Cloud 프로젝트**: https://console.cloud.google.com 에서 프로젝트를 만들거나 고릅니다.
2. **OAuth 동의 화면**: **API 및 서비스 → OAuth 동의 화면**에서 앱 이름·지원 이메일을 넣고, 사용자 유형은 **외부**로 만듭니다. 범위는 기본(`email`, `profile`, `openid`)이면 충분합니다. 테스트 중에는 테스트 사용자에 본인 계정을 추가하거나 앱을 게시합니다.
3. **OAuth 클라이언트 ID**: **API 및 서비스 → 사용자 인증 정보 → 사용자 인증 정보 만들기 → OAuth 클라이언트 ID**, 애플리케이션 유형은 **웹 애플리케이션**.
   - **승인된 JavaScript 원본**: `https://<project>.supabase.co`, `http://localhost:3000`, `https://<vercel 도메인>`
   - **승인된 리디렉션 URI**: `https://<project>.supabase.co/auth/v1/callback` (Supabase의 Google 프로바이더 화면에 나오는 Callback URL과 같은 값)
   - 만들어진 **Client ID**와 **Client Secret**을 복사합니다. Client Secret은 저장소에 넣지 마세요(Supabase 대시보드에만 넣습니다).
4. **Supabase에 Google 연결**: **Authentication → Sign In / Providers → Google**에서 **Enable**을 켜고 Client ID와 Client Secret을 넣고 저장합니다.
5. **리디렉션 주소 허용**: **Authentication → URL Configuration**
   - **Site URL**: `https://<vercel 도메인>`
   - **Redirect URLs**: `http://localhost:3000/**`, `https://<vercel 도메인>/**` (Vercel 미리보기 배포도 쓰려면 그 도메인도 추가)
6. **확인**: `npm run dev` 후 화면 위쪽 **구글로 로그인** → 구글 계정 선택 → 원래 보던 화면으로 돌아오면 성공입니다. 처음 로그인하면 **닉네임 정하기** 화면(`/welcome`)이 나옵니다. 구글 이름·이메일은 닉네임으로 쓰지도, 화면에 보여 주지도 않습니다. 닉네임은 **마이룸**에서 바꿀 수 있습니다.

동작 방식:

- 로그인 후 돌아오는 주소는 `/auth/callback`이 받습니다. 같은 사이트의 경로만 허용하므로 다른 사이트로 넘어가는 `next` 값은 무시합니다.
- 세션 갱신은 `proxy.ts`(Next 16의 middleware)가 맡습니다.
- Supabase 키가 없는 **데모 모드**에서는 로그인 버튼이 나오지 않고, 마이룸의 내 기록 칸은 안내만 보여 줍니다.

### 로그인 화면 미리보기(개발용)

구글 설정 없이 로그인 상태의 헤더와 마이룸 화면을 보려면, **개발 서버**(`npm run dev`)에서 주소 뒤에 `?preview=1`을 붙입니다(예: http://localhost:3000/me?preview=1). 가짜 프로필과 가짜 기록 24개가 보이고, 아무것도 저장하지 않습니다. 프로덕션 빌드(`NODE_ENV=production`)에서는 이 기능이 켜지지 않습니다.

## 스크립트

| 명령 | 설명 |
| --- | --- |
| `npm run dev` | 개발 서버 |
| `npm run build` | 프로덕션 빌드 |
| `npm run start` | 빌드 결과 실행 |
| `npm run lint` | ESLint |
| `npm run typecheck` | 타입 검사 (`tsc --noEmit`) |
| `npm test` | 테스트 (Vitest) |

## 개발자

[@jungi0531](https://github.com/jungi0531)
