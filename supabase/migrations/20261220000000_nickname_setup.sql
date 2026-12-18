-- 닉네임 설정 단계: 구글 실명·이메일을 닉네임으로 쓰지 않는다.
-- 여러 번 실행해도 같은 결과가 되도록(멱등) 작성했다.
--
-- - profiles.nickname 은 null 이면 "아직 닉네임을 안 정함". 앱이 /welcome 에서 사용자가 직접 정하게 한다.
-- - 새 닉네임 규칙(lib/auth/profile-nickname.ts 와 같음): 2~12자, 앞뒤 공백 없음, 한글(완성형)·영문·숫자·밑줄만.
-- - 로그인 사용자의 키캡 캐릭터를 profiles."character" 에 저장한다(브라우저 사이 동기화).
-- - auth.users → profiles 로 구글 이름을 복사하는 DB 트리거는 없다(확인함).
--   예전에는 앱 코드(lib/auth/nickname.ts 의 defaultNickname, 이제 삭제)가 첫 로그인 때
--   구글 full_name → name → 이메일 앞부분으로 profiles 행을 만들었다. 아래에서 그 값을 지운다.
-- - RLS(자기 행만 select/insert/update)와 권한은 그대로 둔다.

-- 1) 닉네임을 비워 둘 수 있게 ------------------------------------------------------
alter table public.profiles alter column nickname drop not null;

-- 2) 구글 이름·이메일에서 온 닉네임 지우기 ------------------------------------------
-- 예전 defaultNickname 과 같은 정리(앞뒤 공백 제거 → 연속 공백 하나로 → 앞 12자 → 다시 앞뒤 공백 제거) 뒤
-- full_name / name / 이메일 앞부분 중 하나와 같으면 null 로 바꾼다.
create or replace function pg_temp.legacy_nickname(raw text)
returns text
language sql
immutable
as $$
  select btrim(left(regexp_replace(regexp_replace(coalesce(raw, ''), '^\s+|\s+$', '', 'g'), '\s+', ' ', 'g'), 12))
$$;

update public.profiles p
set nickname = null
from auth.users u
where u.id = p.id
  and p.nickname is not null
  and p.nickname in (
    pg_temp.legacy_nickname(u.raw_user_meta_data ->> 'full_name'),
    pg_temp.legacy_nickname(u.raw_user_meta_data ->> 'name'),
    pg_temp.legacy_nickname(split_part(coalesce(u.email, ''), '@', 1))
  );

-- 3) 새 규칙에 맞지 않는 남은 닉네임도 비운다(제약을 걸 수 있도록. 사용자는 /welcome 에서 다시 정한다)
update public.profiles
set nickname = null
where nickname is not null
  and not (
    char_length(nickname) between 2 and 12
    and nickname = btrim(nickname)
    and nickname ~ '^[가-힣a-zA-Z0-9_]+$'
  );

-- 4) 닉네임 규칙 제약 교체 (첫 마이그레이션의 인라인 check 이름은 profiles_nickname_check) ------
alter table public.profiles drop constraint if exists profiles_nickname_check;
alter table public.profiles add constraint profiles_nickname_check
  check (
    nickname is null
    or (
      char_length(nickname) between 2 and 12
      and nickname = btrim(nickname)
      and nickname ~ '^[가-힣a-zA-Z0-9_]+$'
    )
  );

-- 5) 키캡 캐릭터 ------------------------------------------------------------------
alter table public.profiles add column if not exists "character" text null;

alter table public.profiles drop constraint if exists profiles_character_check;
alter table public.profiles add constraint profiles_character_check
  check ("character" is null or "character" in ('mieum', 'ieung', 'siot'));

-- 권한·RLS 는 20261218000000_auth_records.sql 그대로(authenticated: 자기 행 select/insert/update).
