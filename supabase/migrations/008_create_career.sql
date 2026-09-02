-- Career 프로필, 경력, 프로젝트, 학력, 자격증, 수상경력, 기술 테이블과 RLS를 생성합니다.

create table public.career_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  target_role text,
  summary text,
  career_goal text,
  interests text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.career_experiences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  company_name text not null check (char_length(trim(company_name)) between 1 and 100),
  position text not null check (char_length(trim(position)) between 1 and 100),
  start_date date not null,
  end_date date,
  is_current boolean not null default false,
  responsibilities text,
  achievements text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date),
  check (not is_current or end_date is null)
);

create table public.career_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 150),
  role text,
  start_date date,
  end_date date,
  description text,
  achievements text,
  technologies text[] not null default '{}',
  project_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);

create table public.career_educations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  school_name text not null check (char_length(trim(school_name)) between 1 and 150),
  major text,
  degree text,
  start_date date,
  end_date date,
  status text not null default 'graduated' check (status in ('attending', 'graduated', 'completed', 'leave', 'withdrawn')),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);

create table public.career_certifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 150),
  issuer text,
  acquired_date date,
  expires_at date,
  credential_id text,
  credential_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_at is null or acquired_date is null or expires_at >= acquired_date)
);

create table public.career_awards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 150),
  issuer text,
  awarded_date date,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.career_skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 100),
  category text,
  proficiency text not null default 'beginner' check (proficiency in ('beginner', 'basic', 'practical', 'advanced')),
  months_experience integer check (months_experience is null or months_experience between 0 and 1200),
  last_used_at date,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);

create index career_experiences_user_idx on public.career_experiences(user_id, start_date desc);
create index career_projects_user_idx on public.career_projects(user_id, start_date desc);
create index career_educations_user_idx on public.career_educations(user_id, start_date desc);
create index career_certifications_user_idx on public.career_certifications(user_id, acquired_date desc);
create index career_awards_user_idx on public.career_awards(user_id, awarded_date desc);
create index career_skills_user_idx on public.career_skills(user_id, name);

alter table public.career_profiles enable row level security;
alter table public.career_experiences enable row level security;
alter table public.career_projects enable row level security;
alter table public.career_educations enable row level security;
alter table public.career_certifications enable row level security;
alter table public.career_awards enable row level security;
alter table public.career_skills enable row level security;

create policy "career_profiles_all_own" on public.career_profiles for all
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "career_experiences_all_own" on public.career_experiences for all
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "career_projects_all_own" on public.career_projects for all
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "career_educations_all_own" on public.career_educations for all
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "career_certifications_all_own" on public.career_certifications for all
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "career_awards_all_own" on public.career_awards for all
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "career_skills_all_own" on public.career_skills for all
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create trigger career_profiles_set_updated_at before update on public.career_profiles
  for each row execute function public.set_updated_at();
create trigger career_experiences_set_updated_at before update on public.career_experiences
  for each row execute function public.set_updated_at();
create trigger career_projects_set_updated_at before update on public.career_projects
  for each row execute function public.set_updated_at();
create trigger career_educations_set_updated_at before update on public.career_educations
  for each row execute function public.set_updated_at();
create trigger career_certifications_set_updated_at before update on public.career_certifications
  for each row execute function public.set_updated_at();
create trigger career_awards_set_updated_at before update on public.career_awards
  for each row execute function public.set_updated_at();
create trigger career_skills_set_updated_at before update on public.career_skills
  for each row execute function public.set_updated_at();
