-- ============================================================================
-- Central do Aluno — Instituto Horizonte
-- Schema SQL para Supabase (PostgreSQL) com Relacionamentos e Políticas RLS
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Usuários (Administradores e Estudantes identificados)
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text unique,
  password_hash text,
  role text not null check (role in ('admin', 'student')) default 'student',
  created_at timestamptz not null default now()
);

-- 2. Categorias da Base de Conhecimento
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  color text not null default '#3B82F6',
  created_at timestamptz not null default now()
);

-- 3. Agentes Multiagente (Generalista + Especialistas editáveis pelo painel)
create table if not exists public.agents (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  specialty text not null,
  category_slug text references public.categories(slug) on delete set null,
  description text not null,
  system_instructions text not null,
  is_active boolean not null default true,
  is_router boolean not null default false,
  accent_color text not null default '#3B82F6',
  updated_at timestamptz not null default now()
);

-- 4. Base de Conhecimento Independente
create table if not exists public.knowledge_base (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category_id uuid not null references public.categories(id) on delete cascade,
  category_slug text not null references public.categories(slug) on delete cascade,
  question_or_topic text not null,
  official_answer text not null,
  keywords text[] not null default '{}',
  published boolean not null default true,
  is_demo_data boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_kb_category_slug on public.knowledge_base (category_slug);
create index if not exists idx_kb_published on public.knowledge_base (published);

-- 5. Conversas
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references public.users(id) on delete set null,
  student_name text,
  channel text not null check (channel in ('web', 'whatsapp_waha', 'api')) default 'web',
  subject text not null default 'Atendimento Geral',
  current_agent_slug text not null references public.agents(slug) default 'generalist',
  status text not null check (status in ('active', 'resolved', 'awaiting_human')) default 'active',
  sentiment text not null check (sentiment in ('positive', 'neutral', 'negative')) default 'neutral',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);

create index if not exists idx_conversations_status on public.conversations (status);
create index if not exists idx_conversations_updated on public.conversations (updated_at desc);

-- 6. Mensagens (histórico permanente vinculado à conversa)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_type text not null check (sender_type in ('student', 'agent', 'system')),
  agent_slug text references public.agents(slug) on delete set null,
  agent_name text,
  content text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_conversation_id on public.messages (conversation_id, created_at asc);

-- 7. Encaminhamentos para Atendimento Humano
create table if not exists public.handoffs (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  trigger_message_id uuid references public.messages(id) on delete set null,
  subject text not null,
  reason text not null,
  status text not null check (status in ('pending', 'in_review', 'resolved')) default 'pending',
  notes text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists idx_handoffs_conversation_id on public.handoffs (conversation_id);
create index if not exists idx_handoffs_status on public.handoffs (status);

-- 8. Classificações de Sentimento
create table if not exists public.sentiment_analyses (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  message_id uuid references public.messages(id) on delete set null,
  sentiment text not null check (sentiment in ('positive', 'neutral', 'negative')),
  score numeric(4, 3) not null default 0.500,
  method text not null check (method in ('gemini', 'heuristic')) default 'gemini',
  rationale text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_sentiment_conversation_id on public.sentiment_analyses (conversation_id);

-- ============================================================================
-- Políticas de Segurança — Row Level Security (RLS)
-- O backend utiliza a SUPABASE_SERVICE_ROLE_KEY (bypass controlado no servidor).
-- Acesso público direto via anon key fica estritamente bloqueado nas tabelas
-- sensíveis, expondo apenas leitura de categorias/agentes públicos se necessário.
-- ============================================================================

alter table public.users enable row level security;
alter table public.categories enable row level security;
alter table public.agents enable row level security;
alter table public.knowledge_base enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.handoffs enable row level security;
alter table public.sentiment_analyses enable row level security;

-- Revoga acesso irrestrito da role anon às tabelas sensíveis
drop policy if exists "deny_anon_users" on public.users;
create policy "deny_anon_users" on public.users for all to anon using (false) with check (false);

drop policy if exists "deny_anon_conversations" on public.conversations;
create policy "deny_anon_conversations" on public.conversations for all to anon using (false) with check (false);

drop policy if exists "deny_anon_messages" on public.messages;
create policy "deny_anon_messages" on public.messages for all to anon using (false) with check (false);

drop policy if exists "deny_anon_handoffs" on public.handoffs;
create policy "deny_anon_handoffs" on public.handoffs for all to anon using (false) with check (false);

drop policy if exists "deny_anon_sentiments" on public.sentiment_analyses;
create policy "deny_anon_sentiments" on public.sentiment_analyses for all to anon using (false) with check (false);

drop policy if exists "deny_anon_kb" on public.knowledge_base;
create policy "deny_anon_kb" on public.knowledge_base for all to anon using (false) with check (false);

drop policy if exists "read_public_categories" on public.categories;
create policy "read_public_categories" on public.categories for select to anon using (true);

drop policy if exists "deny_anon_agents" on public.agents;
create policy "deny_anon_agents" on public.agents for all to anon using (false) with check (false);
