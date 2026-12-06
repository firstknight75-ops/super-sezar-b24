-- سجل تمارين الاستيراد: نتيجة كل تمرين رفع (قالب، ملف، تحقق، حكم) لشاشة مصادر البيانات.
create table if not exists import_runs (
  id text primary key,
  template_id text not null,
  file_name text not null,
  at text not null,
  rows integer not null check (rows >= 0),
  valid integer not null check (valid >= 0),
  rejected integer not null check (rejected >= 0),
  reject_reason text not null default '',
  checks jsonb not null default '[]'::jsonb,
  integrity_errors jsonb not null default '[]'::jsonb,
  verdict text not null check (verdict in ('accepted','rejected','held')),
  actor text not null,
  created_at timestamptz not null default now()
);

create index if not exists import_runs_created_at_idx on import_runs (created_at desc);
