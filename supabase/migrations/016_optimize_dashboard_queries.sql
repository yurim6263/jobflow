-- 사용자별 대시보드·분석 조회에서 자주 함께 사용하는 필터/정렬 컬럼을 복합 인덱스로 묶습니다.

create index if not exists jobs_user_deadline_idx
  on public.jobs(user_id, deadline);

create index if not exists todos_user_completion_due_idx
  on public.todos(user_id, is_completed, due_at);

create index if not exists applications_user_applied_idx
  on public.applications(user_id, applied_at desc);

create index if not exists documents_user_status_updated_idx
  on public.documents(user_id, status, updated_at desc);

create index if not exists calendar_events_user_start_idx
  on public.calendar_events(user_id, start_at);
