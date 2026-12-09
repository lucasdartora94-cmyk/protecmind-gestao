-- =============================================================================
-- F1 · Mentorias: programas, mentorados, sessões, saldo, planos de ação,
-- metas, avaliações e documentos
-- Especificação: RF-MEN-01/02, RF-DOC-01, HU-20, HU-26
-- =============================================================================

create type public.status_mentoria as enum ('ativa', 'pausada', 'concluida', 'cancelada');
create type public.status_sessao_mentoria as enum ('agendada', 'realizada', 'cancelada', 'no_show');
create type public.status_item as enum ('pendente', 'em_andamento', 'concluido', 'cancelado');

create table public.programas_mentoria (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null unique,
  descricao   text,
  servico_id  uuid references public.servicos (id),
  em_grupo    boolean not null default false,
  ativo       boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.mentorias (
  id                   uuid primary key default gen_random_uuid(),
  cliente_id           uuid not null references public.clientes (id),
  contrato_id          uuid references public.contratos (id),
  programa_id          uuid references public.programas_mentoria (id),
  mentor_id            uuid references public.perfis (id),
  mentorado_nome       text not null,      -- pessoa mentorada (pode ser contato de um cliente PJ)
  mentorado_email      text,
  objetivo             text,
  sessoes_contratadas  int not null check (sessoes_contratadas >= 0),
  data_inicio          date not null default current_date,
  data_fim             date,
  status               public.status_mentoria not null default 'ativa',
  created_at           timestamptz not null default now(),
  created_by           uuid default auth.uid(),
  updated_at           timestamptz not null default now(),
  constraint vigencia_valida check (data_fim is null or data_fim >= data_inicio)
);
create index mentorias_cliente_idx on public.mentorias (cliente_id);
create index mentorias_mentor_idx on public.mentorias (mentor_id);

create table public.sessoes_mentoria (
  id                 uuid primary key default gen_random_uuid(),
  mentoria_id        uuid not null references public.mentorias (id) on delete cascade,
  mentor_id          uuid references public.perfis (id),
  inicio             timestamptz not null,
  duracao_min        int not null default 60 check (duracao_min between 15 and 480),
  fim                timestamptz not null,               -- calculado pelo gatilho: inicio + duracao_min
  status             public.status_sessao_mentoria not null default 'agendada',
  consome_saldo      boolean not null default false,    -- realizada sempre consome; no-show conforme decisão
  tema               text,
  resumo             text,
  link_reuniao       text,
  motivo             text,                              -- obrigatório em cancelamento e no-show
  excecao_saldo      boolean not null default false,    -- agendada mesmo sem saldo, por usuário autorizado
  created_at         timestamptz not null default now(),
  created_by         uuid default auth.uid(),
  updated_at         timestamptz not null default now(),
  constraint motivo_obrigatorio check (status not in ('cancelada', 'no_show') or coalesce(trim(motivo), '') <> '')
);
create index sessoes_mentoria_inicio_idx on public.sessoes_mentoria (inicio);
create index sessoes_mentoria_mentoria_idx on public.sessoes_mentoria (mentoria_id);

-- O mesmo mentor não pode ter duas sessões agendadas/realizadas sobrepostas
alter table public.sessoes_mentoria
  add constraint mentor_sem_conflito exclude using gist (
    mentor_id with =,
    tstzrange(inicio, fim) with &&
  ) where (status in ('agendada', 'realizada') and mentor_id is not null);

-- Saldo de sessões: contratadas − sessões que consomem saldo (realizadas e no-shows que contam)
create or replace view public.v_mentorias_saldo
with (security_invoker = true)
as
  select
    m.*,
    c.nome as cliente_nome,
    pf.nome as mentor_nome,
    pg.nome as programa_nome,
    coalesce(s.consumidas, 0)  as sessoes_consumidas,
    coalesce(s.agendadas, 0)   as sessoes_agendadas,
    m.sessoes_contratadas - coalesce(s.consumidas, 0) as saldo_sessoes,
    s.proxima_sessao
  from public.mentorias m
  join public.clientes c on c.id = m.cliente_id
  left join public.perfis pf on pf.id = m.mentor_id
  left join public.programas_mentoria pg on pg.id = m.programa_id
  left join lateral (
    select
      count(*) filter (where consome_saldo)        as consumidas,
      count(*) filter (where status = 'agendada')  as agendadas,
      min(inicio) filter (where status = 'agendada' and inicio >= now()) as proxima_sessao
    from public.sessoes_mentoria sm where sm.mentoria_id = m.id
  ) s on true;

-- Regras da sessão (HU-20):
--  * realizada sempre consome saldo; agendada/cancelada nunca; no-show conforme consome_saldo informado
--  * agendar sem saldo (contando as já agendadas) é bloqueado, salvo exceção por admin/diretoria
--  * registrar realizada antes do horário de início é bloqueado, salvo admin/diretoria
create or replace function public.validar_sessao_mentoria()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_contratadas int;
  v_comprometidas int;
  v_autorizado boolean := public.tem_papel('admin', 'diretoria') or auth.uid() is null;
begin
  new.fim := new.inicio + make_interval(mins => new.duracao_min);

  if new.status = 'realizada' then
    new.consome_saldo := true;
  elsif new.status in ('agendada', 'cancelada') then
    new.consome_saldo := false;
  end if;

  if new.mentor_id is null then
    select mentor_id into new.mentor_id from public.mentorias where id = new.mentoria_id;
  end if;

  if new.status = 'realizada' and new.inicio > now() and not v_autorizado then
    raise exception 'Só é possível registrar a sessão como realizada depois do horário de início';
  end if;

  if new.status = 'agendada' and (tg_op = 'INSERT' or old.status <> 'agendada') then
    select sessoes_contratadas into v_contratadas from public.mentorias where id = new.mentoria_id;
    select count(*) into v_comprometidas
      from public.sessoes_mentoria
     where mentoria_id = new.mentoria_id
       and id <> new.id
       and (consome_saldo or status = 'agendada');
    if v_comprometidas >= v_contratadas then
      if new.excecao_saldo and v_autorizado then
        null; -- exceção autorizada, fica registrada em excecao_saldo + auditoria
      else
        raise exception 'Mentoria sem saldo de sessões (% contratadas, % já usadas ou agendadas)', v_contratadas, v_comprometidas;
      end if;
    end if;
  end if;

  return new;
end;
$$;

create trigger sessoes_mentoria_validar
  before insert or update on public.sessoes_mentoria
  for each row execute function public.validar_sessao_mentoria();

create table public.planos_acao (
  id           uuid primary key default gen_random_uuid(),
  mentoria_id  uuid not null references public.mentorias (id) on delete cascade,
  sessao_id    uuid references public.sessoes_mentoria (id) on delete set null,
  descricao    text not null,
  responsavel  text,
  prazo        date,
  status       public.status_item not null default 'pendente',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index planos_acao_mentoria_idx on public.planos_acao (mentoria_id);

create table public.metas_mentorado (
  id           uuid primary key default gen_random_uuid(),
  mentoria_id  uuid not null references public.mentorias (id) on delete cascade,
  descricao    text not null,
  indicador    text,
  valor_inicial text,
  valor_alvo   text,
  prazo        date,
  status       public.status_item not null default 'pendente',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.avaliacoes_mentoria (
  id           uuid primary key default gen_random_uuid(),
  mentoria_id  uuid not null references public.mentorias (id) on delete cascade,
  sessao_id    uuid references public.sessoes_mentoria (id) on delete set null,
  nota         int not null check (nota between 0 and 10),
  comentario   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Documentos com vínculo a cliente, contrato ou mentoria; arquivos no Storage privado
create table public.documentos (
  id            uuid primary key default gen_random_uuid(),
  cliente_id    uuid references public.clientes (id) on delete cascade,
  contrato_id   uuid references public.contratos (id) on delete cascade,
  mentoria_id   uuid references public.mentorias (id) on delete cascade,
  categoria     text not null default 'geral',
  nome          text not null,
  storage_path  text not null unique,
  versao        int not null default 1,
  restrito_financeiro boolean not null default false,
  created_at    timestamptz not null default now(),
  created_by    uuid default auth.uid(),
  updated_at    timestamptz not null default now(),
  constraint tem_vinculo check (num_nonnulls(cliente_id, contrato_id, mentoria_id) >= 1)
);

select public.habilitar_auditoria('public.programas_mentoria');
select public.habilitar_auditoria('public.mentorias');
select public.habilitar_auditoria('public.sessoes_mentoria');
select public.habilitar_auditoria('public.planos_acao');
select public.habilitar_auditoria('public.metas_mentorado');
select public.habilitar_auditoria('public.avaliacoes_mentoria');
select public.habilitar_auditoria('public.documentos');
