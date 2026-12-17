-- 사람이 칠 수 없는 기록(분당 1200타 초과, 또는 1초 미만)이 저장되지 않게 한다.
-- 한국어 최고 타수는 대략 분당 1000타 안팎이라 상한을 1200타/분으로 넉넉히 둔다.
-- NOT VALID: 이미 있는 비정상 행(연습 1400타/분 1건)은 지우지 않고 남겨 둔 채, 새 저장·수정에만 적용한다.
-- 기존 행 정리는 별도 SQL 로 확인 후 진행한다.

alter table public.match_results drop constraint if exists match_results_plausible_stats;
alter table public.match_results
  add constraint match_results_plausible_stats
  check (
    wpm is null
    or (wpm <= 1200 and (wpm = 0 or time_ms is null or time_ms >= 1000))
  ) not valid;
