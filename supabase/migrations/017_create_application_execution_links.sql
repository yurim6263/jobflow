-- 지원 단계를 시간 흐름으로 분석하고, 지원 문서에 실제 경력 근거를 연결합니다.
create table public.application_stage_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  stage text not null check (stage in ('preparing', 'applied', 'screening', 'interview', 'completed')),
  result text not null default 'pending' check (result in ('pending', 'accepted', 'rejected', 'withdrawn')),
  changed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index application_stage_history_application_idx
  on public.application_stage_history(application_id, changed_at);
create index application_stage_history_user_date_idx
  on public.application_stage_history(user_id, changed_at desc);

alter table public.application_stage_history enable row level security;
create policy "application_stage_history_select_own" on public.application_stage_history
  for select using ((select auth.uid()) = user_id);
create policy "application_stage_history_insert_own" on public.application_stage_history
  for insert with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.applications
      where applications.id = application_stage_history.application_id
        and applications.user_id = (select auth.uid())
    )
  );

create or replace function public.record_application_stage_history()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT'
     or new.current_stage is distinct from old.current_stage
     or new.result is distinct from old.result then
    insert into public.application_stage_history (
      user_id, application_id, stage, result, changed_at
    ) values (
      new.user_id, new.id, new.current_stage, new.result,
      case
        when new.current_stage = 'completed' and new.completed_at is not null then new.completed_at
        when new.current_stage <> 'preparing' and new.applied_at is not null then new.applied_at
        else now()
      end
    );
  end if;
  return new;
end;
$$;

create trigger applications_record_stage_history
  after insert or update of current_stage, result on public.applications
  for each row execute function public.record_application_stage_history();

-- 기존 지원 기록도 최소 한 개의 현재 단계 이력을 갖도록 보강합니다.
insert into public.application_stage_history (
  user_id, application_id, stage, result, changed_at
)
select
  user_id,
  id,
  current_stage,
  result,
  coalesce(completed_at, applied_at, started_at, created_at)
from public.applications;

create table public.document_career_evidence (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  section text not null check (section in ('experiences', 'projects', 'educations', 'activities', 'certifications', 'awards', 'skills')),
  entry_id uuid not null,
  created_at timestamptz not null default now(),
  unique (document_id, section, entry_id)
);

create index document_career_evidence_document_idx
  on public.document_career_evidence(document_id, created_at);
create index document_career_evidence_user_idx
  on public.document_career_evidence(user_id);

alter table public.document_career_evidence enable row level security;
create policy "document_career_evidence_all_own" on public.document_career_evidence
  for all using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.documents
      where documents.id = document_career_evidence.document_id
        and documents.user_id = (select auth.uid())
    )
    and (
      (section = 'experiences' and exists (select 1 from public.career_experiences where id = entry_id and user_id = (select auth.uid())))
      or (section = 'projects' and exists (select 1 from public.career_projects where id = entry_id and user_id = (select auth.uid())))
      or (section = 'educations' and exists (select 1 from public.career_educations where id = entry_id and user_id = (select auth.uid())))
      or (section = 'activities' and exists (select 1 from public.career_activities where id = entry_id and user_id = (select auth.uid())))
      or (section = 'certifications' and exists (select 1 from public.career_certifications where id = entry_id and user_id = (select auth.uid())))
      or (section = 'awards' and exists (select 1 from public.career_awards where id = entry_id and user_id = (select auth.uid())))
      or (section = 'skills' and exists (select 1 from public.career_skills where id = entry_id and user_id = (select auth.uid())))
    )
  );
