-- =============================================================================
-- Protecmind Gestão · F1 · Base: perfis, papéis, auditoria, utilitários
-- Especificação: RF-ADM-01, RF-ADM-04, RNF-09, RNF-10
-- =============================================================================

create extension if not exists pgcrypto;
create extension if not exists btree_gist;

-- Papéis do sistema (seção 1 da especificação). Cliente/portal fica para a F4.
create type public.papel as enum (
  'admin', 'diretoria', 'financeiro', 'comercial', 'mentor', 'consultor'
);

-- Perfil de cada usuário autenticado (1:1 com auth.users)
create table public.perfis (
  id          uuid primary key references auth.users (id) on delete cascade,
  nome        text not null,
  email       text not null unique,
  papel       public.papel not null default 'comercial',
  ativo       boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Papel do usuário logado; security definer para poder ser usada dentro das políticas RLS
create or replace function public.papel_atual()
returns public.papel
language sql stable security definer set search_path = public
as $$
  select papel from public.perfis where id = auth.uid() and ativo
$$;

create or replace function public.tem_papel(variadic papeis public.papel[])
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(public.papel_atual() = any (papeis), false)
$$;

-- Cria o perfil automaticamente quando um usuário é convidado/criado no Supabase Auth.
-- O primeiro usuário do sistema vira admin; os demais entram como 'comercial' até o admin ajustar.
create or replace function public.criar_perfil_novo_usuario()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.perfis (id, nome, email, papel)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nome', split_part(new.email, '@', 1)),
    new.email,
    case when exists (select 1 from public.perfis) then 'comercial'::public.papel else 'admin'::public.papel end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.criar_perfil_novo_usuario();

-- updated_at automático
create or replace function public.tocar_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Auditoria (RNF-10): somente inclusão; grava antes/depois de toda alteração
-- -----------------------------------------------------------------------------
create table public.auditoria (
  id          bigint generated always as identity primary key,
  ocorrido_em timestamptz not null default now(),
  usuario_id  uuid,
  tabela      text not null,
  registro_id text,
  acao        text not null check (acao in ('INSERT', 'UPDATE', 'DELETE')),
  antes       jsonb,
  depois      jsonb
);
create index auditoria_registro_idx on public.auditoria (tabela, registro_id);
create index auditoria_data_idx on public.auditoria (ocorrido_em desc);

create or replace function public.registrar_auditoria()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_antes  jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_depois jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
begin
  -- Não grava UPDATE que não mudou nada além de updated_at
  if tg_op = 'UPDATE' and (v_antes - 'updated_at') = (v_depois - 'updated_at') then
    return new;
  end if;
  insert into public.auditoria (usuario_id, tabela, registro_id, acao, antes, depois)
  values (auth.uid(), tg_table_name, coalesce(v_depois ->> 'id', v_antes ->> 'id'), tg_op, v_antes, v_depois);
  return coalesce(new, old);
end;
$$;

-- Impede alterar ou apagar auditoria, inclusive por quem tem acesso direto à tabela
create or replace function public.bloquear_alteracao()
returns trigger language plpgsql as $$
begin
  raise exception 'Registros de % não podem ser alterados nem excluídos', tg_table_name;
end;
$$;
create trigger auditoria_somente_inclusao
  before update or delete on public.auditoria
  for each row execute function public.bloquear_alteracao();

-- Liga updated_at + auditoria numa tabela
create or replace function public.habilitar_auditoria(p_tabela regclass)
returns void language plpgsql as $$
begin
  execute format(
    'create trigger %I before update on %s for each row execute function public.tocar_updated_at()',
    'tocar_updated_at', p_tabela);
  execute format(
    'create trigger %I after insert or update or delete on %s for each row execute function public.registrar_auditoria()',
    'auditoria', p_tabela);
end;
$$;

select public.habilitar_auditoria('public.perfis');

-- -----------------------------------------------------------------------------
-- RLS de perfis e auditoria
-- -----------------------------------------------------------------------------
alter table public.perfis enable row level security;
alter table public.auditoria enable row level security;

create policy perfis_ler on public.perfis
  for select to authenticated using (true);
create policy perfis_admin_escrever on public.perfis
  for update to authenticated using (public.tem_papel('admin')) with check (public.tem_papel('admin'));

create policy auditoria_ler on public.auditoria
  for select to authenticated using (public.tem_papel('admin', 'diretoria'));
