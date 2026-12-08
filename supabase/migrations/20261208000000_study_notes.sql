-- KnowledgeMatch – Folientitel und Lernzettel.
-- Spiegelt DocumentSection.title und StudyNotes in shared/types.ts wider.

-- Folientitel / Kapitelüberschrift getrennt vom Inhalt (keine Quizfragen über Überschriften).
alter table public.document_sections
  add column title text check (title is null or char_length(title) <= 200);

-- Höchstens ein Lernzettel pro Dokument; die Inhalte sind strukturiert, aber nur als Ganzes relevant → jsonb.
create table public.study_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  document_id uuid not null unique references public.documents (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  topic_id uuid not null references public.topics (id) on delete cascade,
  source text not null check (source in ('ai', 'local')),
  title text not null check (char_length(title) between 1 and 300),
  overview text not null default '',
  sections jsonb not null default '[]'::jsonb check (jsonb_typeof(sections) = 'array'),
  key_terms jsonb not null default '[]'::jsonb check (jsonb_typeof(key_terms) = 'array'),
  self_test jsonb not null default '[]'::jsonb check (jsonb_typeof(self_test) = 'array'),
  exam_tips jsonb not null default '[]'::jsonb check (jsonb_typeof(exam_tips) = 'array'),
  created_at timestamptz not null default now()
);
create index study_notes_user_idx on public.study_notes (user_id);
create index study_notes_topic_idx on public.study_notes (topic_id);

alter table public.study_notes enable row level security;

create policy "own study notes" on public.study_notes
  for all using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.documents d where d.id = document_id and d.user_id = auth.uid())
  );
