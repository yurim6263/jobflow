-- 그룹 공고의 여러 계열사·직무 후보를 분리 저장하고 직무별 Jobs 연결과 RLS를 구성합니다.

create table public.job_import_positions (
  id uuid primary key default gen_random_uuid(),
  job_import_id uuid not null references public.job_imports(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  company_name text not null check (char_length(trim(company_name)) between 1 and 100),
  position text not null check (char_length(trim(position)) between 1 and 100),
  location text,
  employment_type text check (
    employment_type is null or employment_type in ('정규직', '계약직', '인턴', '프리랜서', '파견직', '기타')
  ),
  experience_level text,
  description text,
  required_skills text[] not null default '{}',
  preferred_skills text[] not null default '{}',
  deadline date,
  status text not null default 'new' check (status in ('new', 'saved', 'excluded')),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (job_import_id, company_name, position),
  check ((status = 'saved' and job_id is not null) or status <> 'saved')
);

create index job_import_positions_import_order_idx
  on public.job_import_positions(job_import_id, sort_order, created_at);
create index job_import_positions_user_status_idx
  on public.job_import_positions(user_id, status);
create index job_import_positions_job_id_idx on public.job_import_positions(job_id);

alter table public.job_import_positions enable row level security;

create policy "job_import_positions_select_own" on public.job_import_positions for select
  using ((select auth.uid()) = user_id);
create policy "job_import_positions_insert_own" on public.job_import_positions for insert
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.job_imports
      where job_imports.id = job_import_positions.job_import_id
        and job_imports.user_id = (select auth.uid())
    )
    and (job_id is null or exists (
      select 1 from public.jobs
      where jobs.id = job_import_positions.job_id and jobs.user_id = (select auth.uid())
    ))
  );
create policy "job_import_positions_update_own" on public.job_import_positions for update
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.job_imports
      where job_imports.id = job_import_positions.job_import_id
        and job_imports.user_id = (select auth.uid())
    )
    and (job_id is null or exists (
      select 1 from public.jobs
      where jobs.id = job_import_positions.job_id and jobs.user_id = (select auth.uid())
    ))
  );
create policy "job_import_positions_delete_own" on public.job_import_positions for delete
  using ((select auth.uid()) = user_id);

create or replace function public.prepare_job_import_position_values()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare owner_id uuid;
begin
  select user_id into owner_id from public.job_imports where id = new.job_import_id;
  if owner_id is null then raise exception '연결할 수집 공고를 찾을 수 없습니다.'; end if;
  if owner_id <> (select auth.uid()) then raise exception '본인의 수집 공고만 연결할 수 있습니다.'; end if;
  new.user_id := owner_id;
  return new;
end;
$$;

create trigger job_import_positions_prepare_values
  before insert or update of job_import_id on public.job_import_positions
  for each row execute function public.prepare_job_import_position_values();
create trigger job_import_positions_set_updated_at before update on public.job_import_positions
  for each row execute function public.set_updated_at();

insert into public.job_import_positions (
  job_import_id, user_id, job_id, company_name, position, location, employment_type,
  experience_level, description, required_skills, preferred_skills, deadline, status
)
select id, user_id, job_id, company_name, position, location,
  case when employment_type in ('정규직','계약직','인턴','프리랜서','파견직','기타') then employment_type else null end,
  experience_level, description, required_skills, preferred_skills, deadline, status
from public.job_imports;

update public.jobs set employment_type = case
  when lower(employment_type) in ('permanent','regular','regular employee') or employment_type like '%정규직%' then '정규직'
  when lower(employment_type) in ('contract','contractor','contract employee') or employment_type like '%계약직%' then '계약직'
  when lower(employment_type) in ('intern','internship') or employment_type like '%인턴%' then '인턴'
  when lower(employment_type) = 'freelance' or employment_type like '%프리랜서%' then '프리랜서'
  when lower(employment_type) = 'dispatch' or employment_type like '%파견직%' then '파견직'
  when employment_type = '기타' then '기타'
  else null
end
where employment_type is not null;
