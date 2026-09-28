-- 공고별 모집 인원과 지원자 수를 저장하고 경쟁률 계산의 수집 시점을 기록합니다.

alter table public.jobs
  add column if not exists recruitment_count integer check (recruitment_count is null or recruitment_count >= 1),
  add column if not exists applicant_count integer check (applicant_count is null or applicant_count >= 0),
  add column if not exists competition_data_collected_at timestamptz;

alter table public.job_imports
  add column if not exists recruitment_count integer check (recruitment_count is null or recruitment_count >= 1),
  add column if not exists applicant_count integer check (applicant_count is null or applicant_count >= 0);

alter table public.job_import_positions
  add column if not exists recruitment_count integer check (recruitment_count is null or recruitment_count >= 1),
  add column if not exists applicant_count integer check (applicant_count is null or applicant_count >= 0);
