-- 성능 어드바이저(multiple_permissive_policies) 대응.
-- match_results 에서 authenticated 역할에 같은 동작(INSERT/SELECT)의 허용 정책이 두 개씩 있어 하나로 합친다.
-- 권한 의미는 그대로다:
--   INSERT: 게스트 행(user_id is null, 생성 시각 ±1분) 또는 본인 행(user_id = auth.uid())
--   SELECT: 최근 7일 게스트 행 또는 본인 행
-- anon 용 정책은 기존 그대로 유지한다.

-- INSERT ---------------------------------------------------------------------
drop policy if exists "match_results_insert_guest" on public.match_results;
create policy "match_results_insert_guest" on public.match_results
  for insert to anon
  with check (
    user_id is null
    and created_at between now() - interval '1 minute' and now() + interval '1 minute'
  );

drop policy if exists "match_results_insert_own" on public.match_results;
drop policy if exists "match_results_insert_authenticated" on public.match_results;
create policy "match_results_insert_authenticated" on public.match_results
  for insert to authenticated
  with check (
    (user_id is null or user_id = (select auth.uid()))
    and created_at between now() - interval '1 minute' and now() + interval '1 minute'
  );

-- SELECT ---------------------------------------------------------------------
drop policy if exists "match_results_select_guest_recent" on public.match_results;
create policy "match_results_select_guest_recent" on public.match_results
  for select to anon
  using (user_id is null and created_at > now() - interval '7 days');

drop policy if exists "match_results_select_own" on public.match_results;
drop policy if exists "match_results_select_authenticated" on public.match_results;
create policy "match_results_select_authenticated" on public.match_results
  for select to authenticated
  using (
    (user_id is null and created_at > now() - interval '7 days')
    or user_id = (select auth.uid())
  );
