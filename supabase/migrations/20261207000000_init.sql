-- KnowledgeMatch – initiales Datenmodell für Supabase/PostgreSQL.
-- Spiegelt die Typen in shared/types.ts wider. Alle Tabellen sind per RLS auf den
-- angemeldeten Nutzer beschränkt (auth.uid()).

create extension if not exists "pgcrypto";

-- Nutzerprofil (1:1 zu auth.users)
create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  degree_program text not null default '',
  semester smallint not null default 1 check (semester between 1 and 20),
  university text,
  learning_goals text,
  preferred_difficulty text not null default 'mixed'
    check (preferred_difficulty in ('easy', 'medium', 'hard', 'mixed')),
  ai_enabled boolean not null default true,
  notify_daily boolean not null default true,
  notify_weekly boolean not null default false,
  notify_exam boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  program text,
  description text,
  exam_date date,
  created_at timestamptz not null default now()
);
create index subjects_user_idx on public.subjects (user_id);

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  description text,
  created_at timestamptz not null default now(),
  unique (subject_id, name)
);
create index topics_subject_idx on public.topics (subject_id);

-- Fragen: Katalogfragen (user_id null, für alle lesbar) oder KI-generiert (pro Nutzer).
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics (id) on delete cascade,
  user_id uuid references public.users (id) on delete cascade,
  type text not null check (type in ('single', 'multiple', 'truefalse', 'text')),
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  text text not null,
  options jsonb not null default '[]'::jsonb,        -- string[]
  correct jsonb not null default '[]'::jsonb,        -- number[]
  sample_answer text,
  keywords jsonb,                                    -- string[][]
  explanation text not null default '',
  common_mistakes text not null default '',
  source text not null default 'catalog' check (source in ('catalog', 'ai')),
  created_at timestamptz not null default now()
);
create index questions_topic_idx on public.questions (topic_id);

create table public.quiz_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  kind text not null default 'quiz' check (kind in ('quiz', 'practice', 'check')),
  topic_ids uuid[] not null default '{}',
  difficulty text not null default 'mixed' check (difficulty in ('easy', 'medium', 'hard', 'mixed')),
  total_questions smallint not null check (total_questions between 1 and 50),
  correct_answers smallint not null default 0,
  score numeric(5, 2) not null default 0 check (score between 0 and 100),
  duration_sec integer not null default 0,
  knowledge_before jsonb not null default '{}'::jsonb, -- { topicId: number | null }
  knowledge_after jsonb not null default '{}'::jsonb,
  question_ids uuid[] not null default '{}',
  started_at timestamptz not null default now(),
  completed_at timestamptz
);
create index quiz_sessions_user_idx on public.quiz_sessions (user_id, completed_at desc);
create index quiz_sessions_subject_idx on public.quiz_sessions (subject_id);

create table public.quiz_answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.quiz_sessions (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  topic_id uuid not null references public.topics (id) on delete cascade,
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  given jsonb,                                       -- number[] | string | null (übersprungen)
  credit numeric(3, 2) not null default 0 check (credit between 0 and 1),
  is_correct boolean not null default false,
  feedback text,
  graded_by text not null default 'rule' check (graded_by in ('rule', 'keywords', 'ai')),
  created_at timestamptz not null default now()
);
create index quiz_answers_session_idx on public.quiz_answers (session_id);
create index quiz_answers_topic_idx on public.quiz_answers (topic_id, created_at desc);

-- Materialisierter Wissensstand je Thema (wird nach jeder Sitzung aus quiz_answers neu berechnet,
-- siehe shared/knowledge.ts – Formel ist deterministisch und nachvollziehbar).
create table public.topic_knowledge (
  user_id uuid not null references public.users (id) on delete cascade,
  topic_id uuid not null references public.topics (id) on delete cascade,
  score numeric(5, 2) check (score between 0 and 100),
  status text check (status in ('very_good', 'good', 'needs_work', 'critical')),
  confidence text not null default 'low' check (confidence in ('low', 'medium', 'high')),
  evidence numeric(6, 2) not null default 0,
  answer_count integer not null default 0,
  last_tested_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, topic_id)
);

-- Row Level Security -------------------------------------------------------
alter table public.users enable row level security;
alter table public.subjects enable row level security;
alter table public.topics enable row level security;
alter table public.questions enable row level security;
alter table public.quiz_sessions enable row level security;
alter table public.quiz_answers enable row level security;
alter table public.topic_knowledge enable row level security;

create policy "own profile" on public.users
  for all using (id = auth.uid()) with check (id = auth.uid());

create policy "own subjects" on public.subjects
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "topics of own subjects" on public.topics
  for all using (exists (select 1 from public.subjects s where s.id = subject_id and s.user_id = auth.uid()))
  with check (exists (select 1 from public.subjects s where s.id = subject_id and s.user_id = auth.uid()));

create policy "read catalog and own questions" on public.questions
  for select using (user_id is null or user_id = auth.uid());
create policy "write own questions" on public.questions
  for insert with check (user_id = auth.uid());
create policy "delete own questions" on public.questions
  for delete using (user_id = auth.uid());

create policy "own sessions" on public.quiz_sessions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "answers of own sessions" on public.quiz_answers
  for all using (exists (select 1 from public.quiz_sessions q where q.id = session_id and q.user_id = auth.uid()))
  with check (exists (select 1 from public.quiz_sessions q where q.id = session_id and q.user_id = auth.uid()));

create policy "own knowledge" on public.topic_knowledge
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
