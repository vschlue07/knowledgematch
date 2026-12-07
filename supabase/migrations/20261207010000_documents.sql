-- KnowledgeMatch – hochgeladene Lernmaterialien (Vorlesungsfolien, Skripte).
-- Gespeichert wird nur der extrahierte Text je Folie/Seite/Abschnitt, nicht die Originaldatei.
-- Spiegelt StudyDocument / DocumentSection in shared/types.ts wider.

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  topic_id uuid not null references public.topics (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 255),
  file_type text not null check (file_type in ('pdf', 'pptx', 'docx', 'txt', 'md')),
  size_bytes integer not null check (size_bytes between 0 and 31457280),
  char_count integer not null default 0 check (char_count between 0 and 80000),
  truncated boolean not null default false,
  created_at timestamptz not null default now()
);
create index documents_user_idx on public.documents (user_id);
create index documents_topic_idx on public.documents (topic_id);

create table public.document_sections (
  document_id uuid not null references public.documents (id) on delete cascade,
  position smallint not null check (position >= 0),
  label text not null check (char_length(label) between 1 and 100),
  text text not null,
  primary key (document_id, position)
);

-- Fragen können aus einem Dokument stammen; beim Löschen des Dokuments bleiben sie erhalten.
alter table public.questions
  add column document_id uuid references public.documents (id) on delete set null,
  add column source_ref text check (source_ref is null or char_length(source_ref) <= 100);
alter table public.questions drop constraint if exists questions_source_check;
alter table public.questions
  add constraint questions_source_check check (source in ('catalog', 'ai', 'document'));
create index questions_document_idx on public.questions (document_id);

alter table public.documents enable row level security;
alter table public.document_sections enable row level security;

create policy "own documents" on public.documents
  for all using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.topics t join public.subjects s on s.id = t.subject_id
      where t.id = topic_id and s.id = subject_id and s.user_id = auth.uid()
    )
  );

create policy "own document sections" on public.document_sections
  for all using (exists (select 1 from public.documents d where d.id = document_id and d.user_id = auth.uid()))
  with check (exists (select 1 from public.documents d where d.id = document_id and d.user_id = auth.uid()));
