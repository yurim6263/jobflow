-- 문서, 문서 항목, 첨부파일 테이블과 비공개 Storage 버킷을 생성합니다.

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  application_id uuid references public.applications(id) on delete set null,
  source_document_id uuid references public.documents(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 200),
  document_type text not null check (document_type in ('cover_letter', 'resume', 'portfolio', 'other')),
  status text not null default 'draft' check (status in ('draft', 'writing', 'completed')),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.document_items (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  prompt text not null check (char_length(trim(prompt)) between 1 and 500),
  answer text not null default '',
  max_characters integer check (max_characters is null or max_characters between 1 and 100000),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.document_attachments (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  file_name text not null check (char_length(file_name) between 1 and 255),
  storage_path text not null unique,
  mime_type text,
  file_size bigint not null check (file_size between 1 and 10485760),
  created_at timestamptz not null default now()
);

create index documents_user_id_idx on public.documents(user_id);
create index documents_updated_at_idx on public.documents(updated_at desc);
create index documents_job_id_idx on public.documents(job_id);
create index documents_application_id_idx on public.documents(application_id);
create index document_items_document_id_idx on public.document_items(document_id, sort_order);
create index document_attachments_document_id_idx on public.document_attachments(document_id);

alter table public.documents enable row level security;
alter table public.document_items enable row level security;
alter table public.document_attachments enable row level security;

create policy "documents_all_own" on public.documents
  for all using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "document_items_all_own" on public.document_items
  for all using (
    (select auth.uid()) = user_id and exists (
      select 1 from public.documents
      where documents.id = document_items.document_id and documents.user_id = (select auth.uid())
    )
  ) with check (
    (select auth.uid()) = user_id and exists (
      select 1 from public.documents
      where documents.id = document_items.document_id and documents.user_id = (select auth.uid())
    )
  );

create policy "document_attachments_all_own" on public.document_attachments
  for all using (
    (select auth.uid()) = user_id and exists (
      select 1 from public.documents
      where documents.id = document_attachments.document_id and documents.user_id = (select auth.uid())
    )
  ) with check (
    (select auth.uid()) = user_id and exists (
      select 1 from public.documents
      where documents.id = document_attachments.document_id and documents.user_id = (select auth.uid())
    )
  );

create trigger documents_set_updated_at before update on public.documents
  for each row execute function public.set_updated_at();
create trigger document_items_set_updated_at before update on public.document_items
  for each row execute function public.set_updated_at();

create or replace function public.prepare_document_values()
returns trigger language plpgsql security definer set search_path = '' as $$
declare linked_job_id uuid; linked_user_id uuid;
begin
  if new.application_id is not null then
    select job_id, user_id into linked_job_id, linked_user_id
    from public.applications where id = new.application_id;
    if linked_user_id is distinct from new.user_id then
      raise exception '자신의 지원 기록만 문서에 연결할 수 있습니다.';
    end if;
    if linked_job_id is not null then new.job_id = linked_job_id; end if;
  end if;
  return new;
end; $$;

create trigger documents_prepare_values before insert or update of application_id on public.documents
  for each row execute function public.prepare_document_values();

insert into storage.buckets (id, name, public, file_size_limit)
values ('document-files', 'document-files', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = 10485760;

create policy "document_files_select_own" on storage.objects for select
  using (bucket_id = 'document-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "document_files_insert_own" on storage.objects for insert
  with check (bucket_id = 'document-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "document_files_delete_own" on storage.objects for delete
  using (bucket_id = 'document-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
