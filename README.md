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

Supabase 환경 변수가 없으면 데모 모드(같은 브라우저 탭끼리 대결)로 동작합니다. Supabase 설정 방법은 다음 단계에서 추가합니다.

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
