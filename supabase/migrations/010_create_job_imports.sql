-- URL 및 예약 수집 공고를 임시 보관하고 검토 후 Jobs로 연결하는 수집함과 RLS를 생성합니다.

create table public.job_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  source_type text not null default 'url' check (source_type in ('url', 'scheduled')),
  source_name text,
  source_url text not null,
  external_id text,
  company_name text not null check (char_length(trim(company_name)) between 1 and 100),
  position text not null check (char_length(trim(position)) between 1 and 100),
  location text,
  employment_type text,
  experience_level text,
  description text,
  required_skills text[] not null default '{}',
  preferred_skills text[] not null default '{}',
  deadline date,
  status text not null default 'new' check (status in ('new', 'saved', 'excluded')),
  analysis_warnings text[] not null default '{}',
  raw_data jsonb not null default '{}',
  collected_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, source_url),
  check ((status = 'saved' and job_id is not null) or status <> 'saved')
);

create index job_imports_user_status_idx on public.job_imports(user_id, status, collected_at desc);
create index job_imports_job_id_idx on public.job_imports(job_id);
create index job_imports_external_id_idx on public.job_imports(source_type, external_id);

alter table public.job_imports enable row level security;

create policy "job_imports_select_own" on public.job_imports for select
  using ((select auth.uid()) = user_id);

create policy "job_imports_insert_own" on public.job_imports for insert
  with check (
    (select auth.uid()) = user_id
    and (job_id is null or exists (
      select 1 from public.jobs
      where jobs.id = job_imports.job_id and jobs.user_id = (select auth.uid())
    ))
  );

create policy "job_imports_update_own" on public.job_imports for update
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (job_id is null or exists (
      select 1 from public.jobs
      where jobs.id = job_imports.job_id and jobs.user_id = (select auth.uid())
    ))
  );

create policy "job_imports_delete_own" on public.job_imports for delete
  using ((select auth.uid()) = user_id);

create trigger job_imports_set_updated_at before update on public.job_imports
  for each row execute function public.set_updated_at();
