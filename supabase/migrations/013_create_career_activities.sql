-- 교육, 아카데미, 부트캠프, 해커톤 등의 활동 이력을 관리합니다.

create table if not exists public.career_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_type text not null default 'education'
    check (activity_type in ('education', 'academy', 'bootcamp', 'hackathon', 'seminar', 'other')),
  name text not null check (char_length(name) between 1 and 150),
  organizer text,
  start_date date,
  end_date date,
  role text,
  description text,
  achievements text,
  activity_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);

create index if not exists career_activities_user_idx
  on public.career_activities(user_id, start_date desc);

alter table public.career_activities enable row level security;
create policy "career_activities_all_own" on public.career_activities for all
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create trigger career_activities_set_updated_at before update on public.career_activities
  for each row execute function public.set_updated_at();

alter table public.career_attachments
  drop constraint if exists career_attachments_section_check;
alter table public.career_attachments
  add constraint career_attachments_section_check
  check (section in ('certifications', 'awards', 'activities'));
