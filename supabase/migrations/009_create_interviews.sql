-- 실제 면접 정보와 질문·답변 복기를 저장하고 Applications와 사용자별 RLS로 연결합니다.

create table public.interviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  interview_at timestamptz not null,
  duration_minutes integer check (duration_minutes is null or duration_minutes between 1 and 1440),
  stage text not null default 'practical'
    check (stage in ('practical', 'culture', 'executive', 'final', 'other')),
  format text not null default 'in_person'
    check (format in ('in_person', 'video', 'phone', 'other')),
  status text not null default 'scheduled'
    check (status in ('scheduled', 'completed', 'cancelled')),
  result text not null default 'pending'
    check (result in ('pending', 'passed', 'failed', 'on_hold')),
  interviewer_notes text,
  atmosphere text,
  difficulty integer check (difficulty is null or difficulty between 1 and 5),
  strengths text,
  weaknesses text,
  improvements text,
  overall_notes text,
  self_rating integer check (self_rating is null or self_rating between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.interview_questions (
  id uuid primary key default gen_random_uuid(),
  interview_id uuid not null references public.interviews(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  question text not null check (char_length(trim(question)) between 1 and 10000),
  answer text,
  notes text,
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index interviews_user_date_idx on public.interviews(user_id, interview_at desc);
create index interviews_application_idx on public.interviews(application_id);
create index interviews_status_idx on public.interviews(user_id, status, result);
create index interview_questions_interview_order_idx
  on public.interview_questions(interview_id, sort_order, created_at);

alter table public.interviews enable row level security;
alter table public.interview_questions enable row level security;

create policy "interviews_select_own" on public.interviews for select
  using ((select auth.uid()) = user_id);

create policy "interviews_insert_own" on public.interviews for insert
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.applications
      where applications.id = interviews.application_id
        and applications.user_id = (select auth.uid())
    )
  );

create policy "interviews_update_own" on public.interviews for update
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.applications
      where applications.id = interviews.application_id
        and applications.user_id = (select auth.uid())
    )
  );

create policy "interviews_delete_own" on public.interviews for delete
  using ((select auth.uid()) = user_id);

create policy "interview_questions_select_own" on public.interview_questions for select
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.interviews
      where interviews.id = interview_questions.interview_id
        and interviews.user_id = (select auth.uid())
    )
  );

create policy "interview_questions_insert_own" on public.interview_questions for insert
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.interviews
      where interviews.id = interview_questions.interview_id
        and interviews.user_id = (select auth.uid())
    )
  );

create policy "interview_questions_update_own" on public.interview_questions for update
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.interviews
      where interviews.id = interview_questions.interview_id
        and interviews.user_id = (select auth.uid())
    )
  );

create policy "interview_questions_delete_own" on public.interview_questions for delete
  using ((select auth.uid()) = user_id);

create or replace function public.prepare_interview_values()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  owner_id uuid;
begin
  select user_id into owner_id
  from public.applications
  where id = new.application_id;

  if owner_id is null then
    raise exception '연결할 지원 기록을 찾을 수 없습니다.';
  end if;
  if owner_id <> (select auth.uid()) then
    raise exception '본인의 지원 기록만 연결할 수 있습니다.';
  end if;

  new.user_id := owner_id;
  return new;
end;
$$;

create or replace function public.prepare_interview_question_values()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  owner_id uuid;
begin
  select user_id into owner_id
  from public.interviews
  where id = new.interview_id;

  if owner_id is null then
    raise exception '연결할 면접 기록을 찾을 수 없습니다.';
  end if;
  if owner_id <> (select auth.uid()) then
    raise exception '본인의 면접 기록만 연결할 수 있습니다.';
  end if;

  new.user_id := owner_id;
  return new;
end;
$$;

create trigger interviews_prepare_values
  before insert or update of application_id on public.interviews
  for each row execute function public.prepare_interview_values();

create trigger interview_questions_prepare_values
  before insert or update of interview_id on public.interview_questions
  for each row execute function public.prepare_interview_question_values();

create trigger interviews_set_updated_at before update on public.interviews
  for each row execute function public.set_updated_at();

create trigger interview_questions_set_updated_at before update on public.interview_questions
  for each row execute function public.set_updated_at();
