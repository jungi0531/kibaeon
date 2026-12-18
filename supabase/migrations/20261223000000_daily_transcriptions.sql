-- 오늘의 필사 출석 도장 기록 (KST 기준 하루 1회 멱등 저장)
create table if not exists public.daily_transcriptions (
  user_id uuid not null references auth.users(id) on delete cascade,
  date_kst date not null,
  quote_id text not null check (char_length(quote_id) between 1 and 64),
  completed_at timestamptz not null default now(),
  primary key (user_id, date_kst)
);

alter table public.daily_transcriptions enable row level security;

drop policy if exists "daily_transcriptions_select_own" on public.daily_transcriptions;
create policy "daily_transcriptions_select_own" on public.daily_transcriptions
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "daily_transcriptions_insert_own" on public.daily_transcriptions;
create policy "daily_transcriptions_insert_own" on public.daily_transcriptions
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and date_kst between ((now() at time zone 'Asia/Seoul')::date - 1) and (now() at time zone 'Asia/Seoul')::date
    and completed_at between now() - interval '5 minutes' and now() + interval '5 minutes'
  );

revoke all on public.daily_transcriptions from anon, authenticated;
grant select, insert on public.daily_transcriptions to authenticated;
