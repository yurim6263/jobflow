-- 화면과 수집 흐름에서 사용하지 않는 모집·지원자 경쟁 정보를 제거합니다.
alter table public.jobs
  drop column if exists recruitment_count,
  drop column if exists applicant_count,
  drop column if exists competition_data_collected_at;

alter table public.job_imports
  drop column if exists recruitment_count,
  drop column if exists applicant_count;

alter table public.job_import_positions
  drop column if exists recruitment_count,
  drop column if exists applicant_count;
