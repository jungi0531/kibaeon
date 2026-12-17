-- 키배온 최소 스키마.
-- 실시간 대결 진행(presence/broadcast)은 테이블을 쓰지 않는다. 이 테이블들이 없어도 대결은 동작한다.
-- 클라이언트는 anon 키만 쓰므로 RLS 로 insert 와 최근 행 select 만 허용하고 update/delete 는 막는다.

-- 방 ---------------------------------------------------------------------------
create table if not exists public.rooms (
  code text primary key
    check (code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);

alter table public.rooms enable row level security;

drop policy if exists "rooms_insert_anon" on public.rooms;
create policy "rooms_insert_anon" on public.rooms
  for insert to anon, authenticated
  with check (
    created_at between now() - interval '1 minute' and now() + interval '1 minute'
    and expires_at <= now() + interval '24 hours 1 minute'
  );

drop policy if exists "rooms_select_recent" on public.rooms;
create policy "rooms_select_recent" on public.rooms
  for select to anon, authenticated
  using (created_at > now() - interval '1 day');

-- 경기 결과(선택) ----------------------------------------------------------------
create table if not exists public.match_results (
  id uuid primary key default gen_random_uuid(),
  room_code text not null
    check (room_code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$'),
  nickname text not null check (char_length(nickname) between 1 and 12),
  wpm integer not null check (wpm between 0 and 5000),
  accuracy integer not null check (accuracy between 0 and 100),
  time_ms integer not null check (time_ms between 0 and 3600000),
  won boolean not null,
  created_at timestamptz not null default now()
);

create index if not exists match_results_created_at_idx on public.match_results (created_at desc);

alter table public.match_results enable row level security;

drop policy if exists "match_results_insert_anon" on public.match_results;
create policy "match_results_insert_anon" on public.match_results
  for insert to anon, authenticated
  with check (created_at between now() - interval '1 minute' and now() + interval '1 minute');

drop policy if exists "match_results_select_recent" on public.match_results;
create policy "match_results_select_recent" on public.match_results
  for select to anon, authenticated
  using (created_at > now() - interval '7 days');

-- update/delete 정책이 없으므로 RLS 가 막는다. 권한도 명시적으로 회수한다.
revoke update, delete, truncate on public.rooms, public.match_results from anon, authenticated;
grant select, insert on public.rooms, public.match_results to anon, authenticated;
