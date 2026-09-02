-- 기존 빈 닉네임을 정리하고 DB에서 닉네임 길이 제한을 적용합니다.
update public.profiles
set display_name = null
where display_name is not null and char_length(trim(display_name)) = 0;

alter table public.profiles
  add constraint profiles_display_name_length
  check (
    display_name is null
    or char_length(trim(display_name)) between 1 and 10
  );

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), '')
  );
  return new;
end;
$$;
