-- 로그인 사용자 닉네임(profiles.nickname) 중복 금지 — 대소문자 무시.
-- 여러 번 실행해도 같은 결과가 되도록(멱등) 작성했다.
--
-- - 같은 닉네임을 두 로그인 사용자가 쓰지 못하게 "정규화한 닉네임"에 고유 인덱스를 건다.
--   정규화 = 앞뒤 공백 제거 + 연속 공백 하나로 + 소문자. ("Kim" 과 "kim" 은 같은 이름)
--   지금 규칙(20261220000000_nickname_setup.sql)은 띄어쓰기를 막고 nickname = btrim(nickname) 이라
--   사실상 lower(nickname) 과 같지만, 규칙이 느슨해져도 같은 기준이 되도록 공백 정리를 함께 둔다.
-- - nickname 이 null(아직 안 정함)인 행은 제외한다.
-- - 앱(lib/auth/profile-nickname.ts 의 nicknameSaveError)은 이 위반(23505, 인덱스 이름
--   profiles_nickname_normalized_key)을 "이미 쓰는 닉네임이에요." 로 보여준다.
-- - 게스트 닉네임은 DB 에 저장하지 않으며 제한하지 않는다(방 안 표시는 lib/duel/nicknames.ts 가 구분).
--
-- !! 적용하기 전에 이미 겹치는 닉네임이 있는지 먼저 확인한다. 있으면 인덱스 만들기가 실패한다. !!
--
--   select lower(btrim(regexp_replace(nickname, '\s+', ' ', 'g'))) as normalized,
--          count(*) as how_many,
--          array_agg(id order by created_at) as profile_ids
--   from public.profiles
--   where nickname is not null
--   group by 1
--   having count(*) > 1;
--
--   결과가 있으면 겹치는 행을 먼저 정리한다(예: 나중 사람의 nickname 을 null 로 두면 그 사람은
--   다음 로그인 때 /welcome 에서 새 닉네임을 정한다). 정리한 뒤 이 파일을 적용한다.

create unique index if not exists profiles_nickname_normalized_key
  on public.profiles (lower(btrim(regexp_replace(nickname, '\s+', ' ', 'g'))))
  where nickname is not null;
