-- JobFlow의 사용자 정보와 채용 공고 저장 공간을 만드는 파일입니다.
-- 사용자마다 자신의 정보와 공고만 다룰 수 있도록 보호 규칙도 만듭니다.

create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  desired_role text,
  location text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  company_name text not null,
  position text not null,
  location text,
  employment_type text,
  experience_level text,
  description text,
  required_skills text[] not null default '{}',
  preferred_skills text[] not null default '{}',
  source_url text,
  deadline date,
  is_favorite boolean not null default false,
  application_status text not null default 'interested'
    check (application_status in ('interested', 'preparing', 'applied', 'document_passed', 'interview', 'accepted', 'rejected', 'on_hold')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index jobs_user_id_idx on public.jobs(user_id);
create index jobs_deadline_idx on public.jobs(deadline);
create index jobs_application_status_idx on public.jobs(application_status);

alter table public.profiles enable row level security;
alter table public.jobs enable row level security;

create policy "profiles_select_own" on public.profiles
  for select using ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles
  for update using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "jobs_select_own" on public.jobs
  for select using ((select auth.uid()) = user_id);
create policy "jobs_insert_own" on public.jobs
  for insert with check ((select auth.uid()) = user_id);
create policy "jobs_update_own" on public.jobs
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "jobs_delete_own" on public.jobs
  for delete using ((select auth.uid()) = user_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger jobs_set_updated_at before update on public.jobs
  for each row execute function public.set_updated_at();

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  return new;
end;
$$;

create trigger create_profile_after_signup
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();
