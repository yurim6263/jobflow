-- 지원 결정 이후의 상세 전형 과정을 저장하는 Applications 구조를 생성합니다.
create table public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid unique references public.jobs(id) on delete set null,
  company_name text not null check (char_length(trim(company_name)) between 1 and 100),
  position text not null check (char_length(trim(position)) between 1 and 100),
  current_stage text not null default 'preparing'
    check (current_stage in ('preparing', 'applied', 'screening', 'interview', 'completed')),
  result text not null default 'pending'
    check (result in ('pending', 'accepted', 'rejected', 'withdrawn')),
  started_at timestamptz not null default now(),
  applied_at timestamptz,
  completed_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint applications_completed_result_check check (
    (current_stage = 'completed' and result <> 'pending')
    or (current_stage <> 'completed' and result = 'pending')
  )
);

create index applications_user_id_idx on public.applications(user_id);
create index applications_current_stage_idx on public.applications(current_stage);
create index applications_applied_at_idx on public.applications(applied_at);

alter table public.applications enable row level security;

create policy "applications_select_own" on public.applications
  for select using ((select auth.uid()) = user_id);

create policy "applications_insert_own" on public.applications
  for insert with check (
    (select auth.uid()) = user_id
    and (
      job_id is null
      or exists (
        select 1 from public.jobs
        where jobs.id = applications.job_id
          and jobs.user_id = (select auth.uid())
      )
    )
  );

create policy "applications_update_own" on public.applications
  for update using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (
      job_id is null
      or exists (
        select 1 from public.jobs
        where jobs.id = applications.job_id
          and jobs.user_id = (select auth.uid())
      )
    )
  );

create policy "applications_delete_own" on public.applications
  for delete using ((select auth.uid()) = user_id);

create trigger applications_set_updated_at before update on public.applications
  for each row execute function public.set_updated_at();

-- Preserve existing detailed Job statuses as Application records.
insert into public.applications (
  user_id,
  job_id,
  company_name,
  position,
  current_stage,
  result,
  started_at,
  applied_at,
  completed_at,
  created_at,
  updated_at
)
select
  user_id,
  id,
  company_name,
  position,
  case application_status
    when 'preparing' then 'preparing'
    when 'applied' then 'applied'
    when 'document_passed' then 'screening'
    when 'interview' then 'interview'
    when 'accepted' then 'completed'
    when 'rejected' then 'completed'
    when 'on_hold' then 'preparing'
  end,
  case application_status
    when 'accepted' then 'accepted'
    when 'rejected' then 'rejected'
    else 'pending'
  end,
  created_at,
  case when application_status in ('applied', 'document_passed', 'interview', 'accepted', 'rejected') then updated_at end,
  case when application_status in ('accepted', 'rejected') then updated_at end,
  created_at,
  updated_at
from public.jobs
where application_status <> 'interested'
on conflict (job_id) do nothing;

-- Jobs now keeps only the summary stages shared with Applications.
update public.jobs
set application_status = case
  when application_status = 'interested' then 'interested'
  when application_status in ('preparing', 'on_hold') then 'preparing'
  else 'applied'
end;

alter table public.jobs drop constraint if exists jobs_application_status_check;
alter table public.jobs add constraint jobs_application_status_check
  check (application_status in ('interested', 'preparing', 'applied'));

create or replace function public.prepare_application_stage_dates()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.current_stage in ('applied', 'screening', 'interview', 'completed')
     and new.applied_at is null then
    new.applied_at = now();
  end if;

  if new.current_stage = 'completed' and new.completed_at is null then
    new.completed_at = now();
  elsif new.current_stage <> 'completed' then
    new.completed_at = null;
  end if;

  return new;
end;
$$;

create trigger applications_prepare_stage_dates
  before insert or update of current_stage on public.applications
  for each row execute function public.prepare_application_stage_dates();

create or replace function public.sync_job_status_from_application()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if new.job_id is not null then
    update public.jobs
    set application_status = case
      when new.current_stage = 'preparing' then 'preparing'
      else 'applied'
    end
    where id = new.job_id and user_id = new.user_id;
  end if;
  return new;
end;
$$;

create trigger applications_sync_job_status
  after insert or update of current_stage on public.applications
  for each row execute function public.sync_job_status_from_application();

create or replace function public.guard_job_status_with_application()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  linked_stage text;
begin
  if new.application_status = old.application_status then
    return new;
  end if;

  select current_stage into linked_stage
  from public.applications
  where job_id = new.id;

  if linked_stage is not null and new.application_status = 'interested' then
    raise exception '지원 기록이 연결된 공고는 검토 중으로 되돌릴 수 없습니다.';
  end if;

  if linked_stage not in ('preparing', 'applied')
     and new.application_status <> 'applied' then
    raise exception '진행 중인 지원 상태는 Applications에서 변경해주세요.';
  end if;

  return new;
end;
$$;

create trigger jobs_guard_linked_application_status
  before update of application_status on public.jobs
  for each row execute function public.guard_job_status_with_application();

create or replace function public.create_or_sync_application_from_job()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if new.application_status in ('preparing', 'applied') then
    insert into public.applications (
      user_id,
      job_id,
      company_name,
      position,
      current_stage,
      started_at,
      applied_at
    ) values (
      new.user_id,
      new.id,
      new.company_name,
      new.position,
      new.application_status,
      now(),
      case when new.application_status = 'applied' then now() end
    )
    on conflict (job_id) do update
      set current_stage = excluded.current_stage
      where applications.current_stage in ('preparing', 'applied')
        and applications.current_stage is distinct from excluded.current_stage;
  end if;

  return new;
end;
$$;

create trigger jobs_create_or_sync_application
  after insert or update of application_status on public.jobs
  for each row execute function public.create_or_sync_application_from_job();
