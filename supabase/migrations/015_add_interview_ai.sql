-- AI 모의면접 질문과 실제 면접 피드백을 기존 면접 기록에 연결합니다.

alter table public.interviews
  add column if not exists ai_document_id uuid references public.documents(id) on delete set null,
  add column if not exists ai_feedback jsonb,
  add column if not exists ai_feedback_generated_at timestamptz;

alter table public.interview_questions
  add column if not exists source text not null default 'actual'
    check (source in ('actual', 'ai_mock')),
  add column if not exists ai_intent text,
  add column if not exists ai_answer_guide text;

create index if not exists interview_questions_source_idx
  on public.interview_questions(interview_id, source, sort_order);

drop policy if exists "interviews_update_own" on public.interviews;
create policy "interviews_update_own" on public.interviews for update
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.applications
      where applications.id = interviews.application_id
        and applications.user_id = (select auth.uid())
    )
    and (
      ai_document_id is null
      or exists (
        select 1 from public.documents
        where documents.id = interviews.ai_document_id
          and documents.user_id = (select auth.uid())
      )
    )
  );
