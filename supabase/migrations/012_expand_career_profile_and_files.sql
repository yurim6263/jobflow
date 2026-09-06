-- 이력서용 기본 정보와 취업사진, 자격증·수상 증빙파일을 추가합니다.

alter table public.career_profiles
  add column if not exists full_name text,
  add column if not exists birth_date date,
  add column if not exists phone text,
  add column if not exists email text,
  add column if not exists address text,
  add column if not exists address_detail text,
  add column if not exists github_url text,
  add column if not exists linkedin_url text,
  add column if not exists portfolio_url text,
  add column if not exists photo_storage_path text,
  add column if not exists photo_file_name text,
  add column if not exists photo_mime_type text;

alter table public.career_awards add column if not exists credential_url text;

create table if not exists public.career_attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  section text not null check (section in ('certifications', 'awards')),
  entry_id uuid not null,
  file_name text not null check (char_length(file_name) between 1 and 255),
  storage_path text not null unique,
  mime_type text,
  file_size bigint not null check (file_size between 1 and 10485760),
  created_at timestamptz not null default now()
);

create index if not exists career_attachments_entry_idx
  on public.career_attachments(user_id, section, entry_id, created_at desc);

alter table public.career_attachments enable row level security;
create policy "career_attachments_all_own" on public.career_attachments for all
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('career-files', 'career-files', false, 10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 10485760,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "career_files_select_own" on storage.objects for select
  using (bucket_id = 'career-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "career_files_insert_own" on storage.objects for insert
  with check (bucket_id = 'career-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "career_files_delete_own" on storage.objects for delete
  using (bucket_id = 'career-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
