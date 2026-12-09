-- =============================================================================
-- F1 · Clientes, catálogo, contratos e parcelas
-- Especificação: RF-CLI-01/02, RF-SRV-01, RF-CTR-01/02, RF-FIN-01
-- =============================================================================

create type public.tipo_pessoa as enum ('PF', 'PJ');
create type public.tipo_servico as enum (
  'consultoria', 'mentoria_individual', 'mentoria_grupo', 'assessoria',
  'programa', 'treinamento', 'workshop', 'projeto'
);
create type public.tipo_cobranca as enum ('hora', 'projeto', 'recorrencia', 'sessao', 'pacote');
create type public.meio_pagamento as enum ('pix', 'boleto', 'cartao');
create type public.status_contrato as enum ('rascunho', 'ativo', 'encerrado', 'cancelado');
create type public.status_parcela as enum ('aberta', 'parcial', 'paga', 'cancelada');

-- -----------------------------------------------------------------------------
-- Clientes (PF e PJ) e contatos
-- -----------------------------------------------------------------------------
create table public.clientes (
  id            uuid primary key default gen_random_uuid(),
  tipo          public.tipo_pessoa not null,
  nome          text not null check (length(trim(nome)) > 0),     -- nome ou razão social
  nome_fantasia text,
  documento     text check (documento ~ '^[0-9]{11}$|^[0-9]{14}$'), -- CPF (11) ou CNPJ (14), só dígitos
  email         text,
  telefone      text,
  cidade        text,
  uf            char(2),
  segmento      text,
  origem        text,                                              -- ex.: Tráfego Pago, Indicação, Recompra
  observacoes   text,
  ativo         boolean not null default true,
  created_at    timestamptz not null default now(),
  created_by    uuid default auth.uid(),
  updated_at    timestamptz not null default now(),
  constraint documento_coerente_com_tipo check (
    documento is null
    or (tipo = 'PF' and length(documento) = 11)
    or (tipo = 'PJ' and length(documento) = 14)
  )
);
create unique index clientes_documento_unico on public.clientes (documento) where documento is not null;
create index clientes_nome_idx on public.clientes (lower(nome));

create table public.contatos (
  id          uuid primary key default gen_random_uuid(),
  cliente_id  uuid not null references public.clientes (id) on delete cascade,
  nome        text not null,
  cargo       text,
  email       text,
  telefone    text,
  principal   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index contatos_cliente_idx on public.contatos (cliente_id);

-- -----------------------------------------------------------------------------
-- Catálogo de serviços e produtos digitais
-- -----------------------------------------------------------------------------
create table public.servicos (
  id               uuid primary key default gen_random_uuid(),
  nome             text not null unique,
  tipo             public.tipo_servico not null,
  tipo_cobranca    public.tipo_cobranca not null,
  preco            numeric(12, 2) not null default 0 check (preco >= 0),
  qtd_sessoes      int check (qtd_sessoes is null or qtd_sessoes > 0),
  qtd_horas        numeric(8, 2) check (qtd_horas is null or qtd_horas > 0),
  duracao_meses    int check (duracao_meses is null or duracao_meses > 0),
  escopo           text,
  entregaveis      text,
  ativo            boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table public.produtos_digitais (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null unique,
  preco       numeric(12, 2) not null default 0 check (preco >= 0),
  plataforma  text,                   -- DP-13: plataforma de venda ainda não confirmada
  ativo       boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Contratos
-- -----------------------------------------------------------------------------
create sequence public.contratos_numero_seq;

create table public.contratos (
  id                   uuid primary key default gen_random_uuid(),
  numero               text not null unique
                         default 'CT-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.contratos_numero_seq')::text, 4, '0'),
  cliente_id           uuid not null references public.clientes (id),
  servico_id           uuid references public.servicos (id),
  descricao            text,
  valor_total          numeric(12, 2) not null check (valor_total >= 0),
  data_inicio          date not null,
  data_fim             date,
  horas_contratadas    numeric(8, 2) check (horas_contratadas is null or horas_contratadas > 0),
  sessoes_contratadas  int check (sessoes_contratadas is null or sessoes_contratadas > 0),
  meio_pagamento       public.meio_pagamento not null,
  num_parcelas         int not null default 1 check (num_parcelas between 1 and 60),
  primeiro_vencimento  date not null,
  status               public.status_contrato not null default 'ativo',
  motivo_cancelamento  text,
  contrato_origem_id   uuid references public.contratos (id),   -- renovação
  observacoes          text,
  created_at           timestamptz not null default now(),
  created_by           uuid default auth.uid(),
  updated_at           timestamptz not null default now(),
  constraint vigencia_valida check (data_fim is null or data_fim >= data_inicio),
  constraint cancelamento_exige_motivo check (status <> 'cancelado' or coalesce(trim(motivo_cancelamento), '') <> '')
);
create index contratos_cliente_idx on public.contratos (cliente_id);
create index contratos_vencimento_idx on public.contratos (data_fim) where status = 'ativo';

create table public.aditivos (
  id           uuid primary key default gen_random_uuid(),
  contrato_id  uuid not null references public.contratos (id) on delete cascade,
  descricao    text not null,
  valor        numeric(12, 2) not null default 0,
  nova_data_fim date,
  sessoes_adicionais int not null default 0,
  horas_adicionais   numeric(8, 2) not null default 0,
  assinado_em  date,
  created_at   timestamptz not null default now(),
  created_by   uuid default auth.uid(),
  updated_at   timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Parcelas (contas a receber)
-- -----------------------------------------------------------------------------
create table public.parcelas (
  id                  uuid primary key default gen_random_uuid(),
  contrato_id         uuid not null references public.contratos (id) on delete restrict,
  numero              int not null check (numero > 0),
  vencimento          date not null,
  valor               numeric(12, 2) not null check (valor > 0),
  meio_pagamento      public.meio_pagamento not null,
  status              public.status_parcela not null default 'aberta',
  valor_recebido      numeric(12, 2) not null default 0,     -- mantido por gatilho a partir de recebimentos
  nfse_numero         text,
  motivo_cancelamento text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (contrato_id, numero),
  constraint cancelamento_exige_motivo check (status <> 'cancelada' or coalesce(trim(motivo_cancelamento), '') <> '')
);
create index parcelas_vencimento_idx on public.parcelas (status, vencimento);

-- Gera as parcelas de um contrato pela condição comercial.
-- Divide em centavos e joga a diferença de arredondamento na última parcela,
-- garantindo soma das parcelas = valor do contrato.
create or replace function public.gerar_parcelas(p_contrato_id uuid)
returns setof public.parcelas
language plpgsql security invoker set search_path = public
as $$
declare
  c        public.contratos;
  base     numeric(12, 2);
  i        int;
begin
  select * into c from public.contratos where id = p_contrato_id;
  if not found then
    raise exception 'Contrato % não encontrado', p_contrato_id;
  end if;
  if exists (select 1 from public.parcelas where contrato_id = p_contrato_id) then
    raise exception 'O contrato % já tem parcelas geradas', c.numero;
  end if;
  if c.valor_total = 0 then
    return;
  end if;

  base := trunc(c.valor_total / c.num_parcelas, 2);
  for i in 1 .. c.num_parcelas loop
    insert into public.parcelas (contrato_id, numero, vencimento, valor, meio_pagamento)
    values (
      c.id,
      i,
      (c.primeiro_vencimento + make_interval(months => i - 1))::date,
      case when i = c.num_parcelas then c.valor_total - base * (c.num_parcelas - 1) else base end,
      c.meio_pagamento
    );
  end loop;

  return query select * from public.parcelas where contrato_id = p_contrato_id order by numero;
end;
$$;

select public.habilitar_auditoria('public.clientes');
select public.habilitar_auditoria('public.contatos');
select public.habilitar_auditoria('public.servicos');
select public.habilitar_auditoria('public.produtos_digitais');
select public.habilitar_auditoria('public.contratos');
select public.habilitar_auditoria('public.aditivos');
select public.habilitar_auditoria('public.parcelas');
