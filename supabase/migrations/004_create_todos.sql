-- Todo 저장 테이블, 사용자별 RLS, 완료 처리 트리거를 생성합니다.

create table public.todos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  application_id uuid references public.applications(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 200),
  description text,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  due_at timestamptz,
  is_completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index todos_user_id_idx on public.todos(user_id);
create index todos_due_at_idx on public.todos(due_at);
create index todos_is_completed_idx on public.todos(is_completed);
create index todos_priority_idx on public.todos(priority);

alter table public.todos enable row level security;

create policy "todos_select_own" on public.todos
  for select using ((select auth.uid()) = user_id);

create policy "todos_insert_own" on public.todos
  for insert with check (
    (select auth.uid()) = user_id
    and (job_id is null or exists (
      select 1 from public.jobs where jobs.id = todos.job_id and jobs.user_id = (select auth.uid())
    ))
    and (application_id is null or exists (
      select 1 from public.applications
      where applications.id = todos.application_id and applications.user_id = (select auth.uid())
    ))
  );

create policy "todos_update_own" on public.todos
  for update using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (job_id is null or exists (
      select 1 from public.jobs where jobs.id = todos.job_id and jobs.user_id = (select auth.uid())
    ))
    and (application_id is null or exists (
      select 1 from public.applications
      where applications.id = todos.application_id and applications.user_id = (select auth.uid())
    ))
  );

create policy "todos_delete_own" on public.todos
  for delete using ((select auth.uid()) = user_id);

create trigger todos_set_updated_at before update on public.todos
  for each row execute function public.set_updated_at();

create or replace function public.prepare_todo_values()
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
      raise exception '자신의 지원 기록만 Todo에 연결할 수 있습니다.';
    end if;

    if linked_job_id is not null then
      new.job_id = linked_job_id;
    end if;
  end if;

  if new.is_completed and (tg_op = 'INSERT' or not old.is_completed) then
    new.completed_at = now();
  elsif not new.is_completed then
    new.completed_at = null;
  end if;

  return new;
end;
$$;

create trigger todos_prepare_values
  before insert or update of application_id, is_completed on public.todos
  for each row execute function public.prepare_todo_values();
