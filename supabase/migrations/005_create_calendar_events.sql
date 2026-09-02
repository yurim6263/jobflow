-- 사용자가 직접 등록하는 캘린더 일정 테이블과 RLS를 생성합니다.

create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  description text,
  start_at timestamptz not null,
  end_at timestamptz,
  is_all_day boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_events_valid_range check (end_at is null or end_at >= start_at)
);

create index calendar_events_user_id_idx on public.calendar_events(user_id);
create index calendar_events_start_at_idx on public.calendar_events(start_at);

alter table public.calendar_events enable row level security;

create policy "calendar_events_select_own" on public.calendar_events
  for select using ((select auth.uid()) = user_id);

create policy "calendar_events_insert_own" on public.calendar_events
  for insert with check ((select auth.uid()) = user_id);

create policy "calendar_events_update_own" on public.calendar_events
  for update using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "calendar_events_delete_own" on public.calendar_events
  for delete using ((select auth.uid()) = user_id);

create trigger calendar_events_set_updated_at before update on public.calendar_events
  for each row execute function public.set_updated_at();
