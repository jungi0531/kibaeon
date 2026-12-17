-- 선택적 구글 로그인 + 기록 저장.
-- 여러 번 실행해도 같은 결과가 되도록(멱등) 작성했다.
-- 게스트(비로그인)는 지금처럼 user_id 없이 match_results 에 insert 할 수 있다.

-- 프로필 -------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 12 and nickname = btrim(nickname)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

revoke all on public.profiles from anon;
revoke delete, truncate on public.profiles from authenticated;
grant select, insert, update on public.profiles to authenticated;

-- updated_at 자동 갱신
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- 기록: match_results 확장 -------------------------------------------------------
-- 프로필 행은 앱이 첫 로그인 때 만든다(기본 닉네임 규칙은 lib/auth/nickname.ts 한 곳에서 관리).

alter table public.match_results
  add column if not exists user_id uuid references auth.users (id) on delete cascade,
  add column if not exists mode text not null default 'duel',
  add column if not exists outcome text,
  add column if not exists by_forfeit boolean not null default false,
  add column if not exists finished boolean not null default true,
  add column if not exists sentence_id integer;

-- 연습 기록에는 방·승패가 없고, 못 끝낸 대결에는 타수·정확도·시간이 없다
alter table public.match_results
  alter column room_code drop not null,
  alter column wpm drop not null,
  alter column accuracy drop not null,
  alter column time_ms drop not null,
  alter column won drop not null;

alter table public.match_results drop constraint if exists match_results_mode_check;
alter table public.match_results add constraint match_results_mode_check
  check (mode in ('practice', 'duel'));

alter table public.match_results drop constraint if exists match_results_outcome_check;
alter table public.match_results add constraint match_results_outcome_check
  check (outcome is null or outcome in ('win', 'lose', 'draw'));

alter table public.match_results drop constraint if exists match_results_sentence_id_check;
alter table public.match_results add constraint match_results_sentence_id_check
  check (sentence_id is null or sentence_id > 0);

-- 모드별 모양: 연습은 방·승패 없음, 대결은 방 코드 필수. 로그인 사용자의 대결은 결과(outcome)도 필수
alter table public.match_results drop constraint if exists match_results_mode_shape;
alter table public.match_results add constraint match_results_mode_shape
  check (
    (mode = 'practice' and room_code is null and outcome is null and won is null and not by_forfeit and finished)
    or (mode = 'duel' and room_code is not null and (user_id is null or outcome is not null))
  );

-- 완주했으면 수치가 모두 있고, 못 끝냈으면 모두 없다
alter table public.match_results drop constraint if exists match_results_finished_shape;
alter table public.match_results add constraint match_results_finished_shape
  check (
    (finished and wpm is not null and accuracy is not null and time_ms is not null)
    or (not finished and wpm is null and accuracy is null and time_ms is null)
  );

create index if not exists match_results_user_created_idx
  on public.match_results (user_id, created_at desc)
  where user_id is not null;

-- 기록 RLS 정리 --------------------------------------------------------------------
-- 이전 정책(누구나 최근 7일 행 select)은 로그인 사용자 기록까지 보이므로 교체한다.
drop policy if exists "match_results_insert_anon" on public.match_results;
drop policy if exists "match_results_select_recent" on public.match_results;

-- 게스트 insert: user_id 가 없을 때만
drop policy if exists "match_results_insert_guest" on public.match_results;
create policy "match_results_insert_guest" on public.match_results
  for insert to anon, authenticated
  with check (
    user_id is null
    and created_at between now() - interval '1 minute' and now() + interval '1 minute'
  );

-- 로그인 사용자 insert: 자기 user_id 로만
drop policy if exists "match_results_insert_own" on public.match_results;
create policy "match_results_insert_own" on public.match_results
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and created_at between now() - interval '1 minute' and now() + interval '1 minute'
  );

-- 게스트 행은 예전처럼 최근 7일만 select
drop policy if exists "match_results_select_guest_recent" on public.match_results;
create policy "match_results_select_guest_recent" on public.match_results
  for select to anon, authenticated
  using (user_id is null and created_at > now() - interval '7 days');

-- 로그인 사용자는 자기 기록만 select (기간 제한 없음)
drop policy if exists "match_results_select_own" on public.match_results;
create policy "match_results_select_own" on public.match_results
  for select to authenticated
  using (user_id = (select auth.uid()));

-- update/delete 정책은 없다. 권한도 회수한다.
revoke update, delete, truncate on public.match_results from anon, authenticated;
grant select, insert on public.match_results to anon, authenticated;
