-- 피드백: 누구나(게스트·로그인) 보낼 수 있고, 아무도 읽을 수 없다(운영자는 대시보드에서 본다).
-- 여러 번 실행해도 같은 결과가 되도록(멱등) 작성했다.
--
-- - 길이 제한은 lib/feedback/feedback.ts 와 같다: 내용 1~1000자(앞뒤 공백 제외), 연락처 200자, 페이지 200자, 브라우저 정보 300자.
-- - 앱은 insert 뒤에 select 를 붙이지 않는다(select 권한이 없다).
-- - 로그인 사용자는 자기 user_id 로만, 게스트는 user_id 없이 보낸다.
-- - 계정을 지우면 피드백은 남고 user_id 만 비워진다.

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  message text not null,
  contact text null,
  page text null,
  user_agent text null,
  user_id uuid null references auth.users (id) on delete set null
);

-- 길이 제약 (이름을 붙여 다시 실행해도 교체되게) --------------------------------------
alter table public.feedback drop constraint if exists feedback_message_check;
alter table public.feedback add constraint feedback_message_check
  check (char_length(btrim(message)) between 1 and 1000);

alter table public.feedback drop constraint if exists feedback_contact_check;
alter table public.feedback add constraint feedback_contact_check
  check (contact is null or char_length(contact) <= 200);

alter table public.feedback drop constraint if exists feedback_page_check;
alter table public.feedback add constraint feedback_page_check
  check (page is null or char_length(page) <= 200);

alter table public.feedback drop constraint if exists feedback_user_agent_check;
alter table public.feedback add constraint feedback_user_agent_check
  check (user_agent is null or char_length(user_agent) <= 300);

-- 외래 키(on delete set null)용 인덱스
create index if not exists feedback_user_id_idx
  on public.feedback (user_id)
  where user_id is not null;

-- RLS: insert 정책만. select/update/delete 정책은 없다 ------------------------------
alter table public.feedback enable row level security;

drop policy if exists "feedback_insert" on public.feedback;
create policy "feedback_insert" on public.feedback
  for insert to anon, authenticated
  with check (
    (user_id is null or user_id = (select auth.uid()))
    and created_at between now() - interval '1 minute' and now() + interval '1 minute'
    and char_length(btrim(message)) between 1 and 1000
    and (contact is null or char_length(contact) <= 200)
    and (page is null or char_length(page) <= 200)
    and (user_agent is null or char_length(user_agent) <= 300)
  );

-- 권한: insert 만 ------------------------------------------------------------------
revoke all on public.feedback from anon, authenticated;
grant insert on public.feedback to anon, authenticated;
