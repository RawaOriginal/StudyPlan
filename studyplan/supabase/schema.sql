-- StudyPlan starter schema. Run in Supabase SQL Editor after creating a project.
-- Row Level Security is enabled on every table; users can access only their own rows.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  grade text check (char_length(grade) <= 80),
  curriculum text check (char_length(curriculum) <= 80),
  daily_goal_minutes integer not null default 90 check (daily_goal_minutes between 15 and 600),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.study_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null check (char_length(subject) between 1 and 100),
  title text not null check (char_length(title) between 1 and 180),
  notes text check (char_length(notes) <= 1000),
  scheduled_at timestamptz,
  duration_minutes integer not null default 25 check (duration_minutes between 5 and 360),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  subject text check (char_length(subject) <= 100),
  exam_date date not null,
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now()
);

create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text check (char_length(subject) <= 100),
  duration_minutes integer not null check (duration_minutes between 1 and 600),
  session_date date not null default current_date,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.study_tasks enable row level security;
alter table public.exams enable row level security;
alter table public.study_sessions enable row level security;

drop policy if exists "Profiles are private to their owner" on public.profiles;
create policy "Profiles are private to their owner" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);
drop policy if exists "Tasks are private to their owner" on public.study_tasks;
create policy "Tasks are private to their owner" on public.study_tasks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Exams are private to their owner" on public.exams;
create policy "Exams are private to their owner" on public.exams
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Sessions are private to their owner" on public.study_sessions;
create policy "Sessions are private to their owner" on public.study_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Optional: create a profile row automatically after sign-up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Curriculum-aware additions (safe to run after the original schema).
alter table public.profiles add column if not exists second_language text check (char_length(second_language) <= 80);
alter table public.profiles add column if not exists sixth_subject text check (char_length(sixth_subject) <= 100);
alter table public.profiles add column if not exists subjects jsonb not null default '[]'::jsonb;
alter table public.profiles add column if not exists onboarding_complete boolean not null default false;

create table if not exists public.study_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  filename text not null check (char_length(filename) between 1 and 160),
  document_type text not null default 'unknown' check (document_type in ('syllabus','datesheet','mixed','unknown')),
  extracted_data jsonb not null default '{}'::jsonb,
  reviewed boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.study_documents enable row level security;
drop policy if exists "Documents are private to their owner" on public.study_documents;
create policy "Documents are private to their owner" on public.study_documents for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.study_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  remind_at timestamptz not null,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.study_reminders enable row level security;
drop policy if exists "Reminders are private to their owner" on public.study_reminders;
create policy "Reminders are private to their owner" on public.study_reminders for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Refresh the profile trigger so onboarding answers are stored on the user's own profile.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, grade, curriculum, second_language, sixth_subject, onboarding_complete)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', ''),
    nullif(new.raw_user_meta_data ->> 'grade', ''),
    nullif(new.raw_user_meta_data ->> 'curriculum', ''),
    nullif(new.raw_user_meta_data ->> 'second_language', ''),
    nullif(new.raw_user_meta_data ->> 'sixth_subject', ''),
    true
  )
  on conflict (id) do update set
    grade = excluded.grade,
    curriculum = excluded.curriculum,
    second_language = excluded.second_language,
    sixth_subject = excluded.sixth_subject,
    onboarding_complete = excluded.onboarding_complete,
    updated_at = now();
  return new;
end;
$$;
