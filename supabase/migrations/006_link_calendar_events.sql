-- 캘린더 일정에 Jobs 및 Applications 연결 컬럼과 보호 정책을 추가합니다.

alter table public.calendar_events
  add column job_id uuid references public.jobs(id) on delete set null,
  add column application_id uuid references public.applications(id) on delete set null;

create index calendar_events_job_id_idx on public.calendar_events(job_id);
create index calendar_events_application_id_idx on public.calendar_events(application_id);

drop policy "calendar_events_insert_own" on public.calendar_events;
drop policy "calendar_events_update_own" on public.calendar_events;

create policy "calendar_events_insert_own" on public.calendar_events
  for insert with check (
    (select auth.uid()) = user_id
    and (job_id is null or exists (
      select 1 from public.jobs
      where jobs.id = calendar_events.job_id and jobs.user_id = (select auth.uid())
    ))
    and (application_id is null or exists (
      select 1 from public.applications
      where applications.id = calendar_events.application_id
        and applications.user_id = (select auth.uid())
    ))
  );

create policy "calendar_events_update_own" on public.calendar_events
  for update using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (job_id is null or exists (
      select 1 from public.jobs
      where jobs.id = calendar_events.job_id and jobs.user_id = (select auth.uid())
    ))
    and (application_id is null or exists (
      select 1 from public.applications
      where applications.id = calendar_events.application_id
        and applications.user_id = (select auth.uid())
    ))
  );

create or replace function public.prepare_calendar_event_values()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  linked_job_id uuid;
  linked_user_id uuid;
begin
  if new.application_id is not null then
    select job_id, user_id into linked_job_id, linked_user_id
    from public.applications
    where id = new.application_id;

    if linked_user_id is distinct from new.user_id then
      raise exception '자신의 지원 기록만 일정에 연결할 수 있습니다.';
    end if;

    if linked_job_id is not null then
      new.job_id = linked_job_id;
    end if;
  end if;

  return new;
end;
$$;

create trigger calendar_events_prepare_values
  before insert or update of application_id on public.calendar_events
  for each row execute function public.prepare_calendar_event_values();
