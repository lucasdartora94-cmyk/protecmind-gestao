-- =============================================================================
-- F1 · Financeiro: recebimentos, contas a pagar, vendas de produtos digitais,
-- fluxo de caixa
-- Especificação: RF-FIN-02/03/04/06, seção 3.7, regras RC-03 e 3.4
-- =============================================================================

create type public.tipo_categoria as enum ('entrada', 'saida');
create type public.tipo_recebimento as enum ('pagamento', 'estorno', 'chargeback');
create type public.status_conta_pagar as enum ('aberta', 'paga', 'cancelada');

create table public.contas_bancarias (
  id                  uuid primary key default gen_random_uuid(),
  nome                text not null unique,           -- ex.: Sicredi PJ
  banco               text,
  agencia             text,
  conta               text,
  saldo_inicial       numeric(12, 2) not null default 0,
  data_saldo_inicial  date not null default current_date,
  ativa               boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create table public.categorias_financeiras (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  tipo        public.tipo_categoria not null,
  ativa       boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (nome, tipo)
);

-- -----------------------------------------------------------------------------
-- Recebimentos: pagamento, estorno e chargeback de uma parcela (RF-FIN-02)
-- Venda (contrato), cobrança (parcela), pagamento (recebimento) e liquidação
-- (data_liquidacao) são registros distintos.
-- -----------------------------------------------------------------------------
create table public.recebimentos (
  id                 uuid primary key default gen_random_uuid(),
  parcela_id         uuid not null references public.parcelas (id) on delete restrict,
  tipo               public.tipo_recebimento not null default 'pagamento',
  meio_pagamento     public.meio_pagamento not null,
  data_pagamento     date not null,
  valor_bruto        numeric(12, 2) not null check (valor_bruto > 0),
  taxas              numeric(12, 2) not null default 0 check (taxas >= 0),
  valor_liquido      numeric(12, 2) generated always as (valor_bruto - taxas) stored,
  data_liquidacao    date,                -- quando o dinheiro fica disponível na conta
  id_externo         text,                -- id da transação PIX/boleto/cartão
  conta_bancaria_id  uuid references public.contas_bancarias (id),
  comprovante_path   text,                -- caminho no Supabase Storage (bucket privado)
  observacao         text,
  created_at         timestamptz not null default now(),
  created_by         uuid default auth.uid(),
  updated_at         timestamptz not null default now(),
  constraint taxas_menores_que_bruto check (taxas <= valor_bruto),
  constraint liquidacao_apos_pagamento check (data_liquidacao is null or data_liquidacao >= data_pagamento)
);
-- Evita baixa duplicada da mesma transação (critério de aceite RF-FIN-01/02 (a))
create unique index recebimentos_transacao_unica
  on public.recebimentos (meio_pagamento, tipo, id_externo) where id_externo is not null;
create index recebimentos_parcela_idx on public.recebimentos (parcela_id);
create index recebimentos_data_idx on public.recebimentos (data_pagamento);

-- Recalcula valor_recebido e status da parcela a cada recebimento
create or replace function public.atualizar_situacao_parcela()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_parcela_id uuid := coalesce(new.parcela_id, old.parcela_id);
  v_recebido   numeric(12, 2);
  v_valor      numeric(12, 2);
  v_status     public.status_parcela;
begin
  select coalesce(sum(case when tipo = 'pagamento' then valor_bruto else -valor_bruto end), 0)
    into v_recebido
    from public.recebimentos where parcela_id = v_parcela_id;

  select valor, status into v_valor, v_status from public.parcelas where id = v_parcela_id for update;

  if v_status = 'cancelada' then
    raise exception 'Parcela cancelada não aceita recebimentos';
  end if;

  update public.parcelas
     set valor_recebido = v_recebido,
         status = case
                    when v_recebido <= 0 then 'aberta'
                    when v_recebido < v_valor then 'parcial'
                    else 'paga'
                  end::public.status_parcela
   where id = v_parcela_id;
  return null;
end;
$$;

create trigger recebimentos_atualizam_parcela
  after insert or update or delete on public.recebimentos
  for each row execute function public.atualizar_situacao_parcela();

-- -----------------------------------------------------------------------------
-- Lotes de importação (idempotência por hash do arquivo)
-- -----------------------------------------------------------------------------
create table public.lotes_importacao (
  id            uuid primary key default gen_random_uuid(),
  tipo          text not null,                 -- ex.: vendas_produtos
  nome_arquivo  text not null,
  hash_arquivo  text not null,
  linhas_ok     int not null default 0,
  linhas_erro   int not null default 0,
  created_at    timestamptz not null default now(),
  created_by    uuid default auth.uid(),
  unique (tipo, hash_arquivo)
);

-- -----------------------------------------------------------------------------
-- Vendas de produtos digitais (RF-FIN-06, condicionado à DP-13)
-- -----------------------------------------------------------------------------
create table public.vendas_produtos (
  id                 uuid primary key default gen_random_uuid(),
  produto_id         uuid not null references public.produtos_digitais (id),
  data_hora          timestamptz not null,
  preco              numeric(12, 2) not null check (preco >= 0),
  taxa               numeric(12, 2) not null default 0 check (taxa >= 0),
  valor_liquido      numeric(12, 2) generated always as (preco - taxa) stored,
  id_externo         text,
  -- n-ésima venda idêntica (mesmo produto, instante e preço): a planilha antiga só tem a data,
  -- então duas vendas iguais no mesmo dia são distinguidas pela ordem em que aparecem
  ocorrencia         int not null default 1 check (ocorrencia > 0),
  cliente_id         uuid references public.clientes (id),
  lote_importacao_id uuid references public.lotes_importacao (id),
  created_at         timestamptz not null default now(),
  created_by         uuid default auth.uid(),
  updated_at         timestamptz not null default now(),
  constraint taxa_menor_que_preco check (taxa <= preco)
);
create unique index vendas_produtos_id_externo_unico on public.vendas_produtos (id_externo) where id_externo is not null;
-- Reimportar o mesmo arquivo não duplica: chave natural produto + instante + preço + ocorrência
create unique index vendas_produtos_natural_unica
  on public.vendas_produtos (produto_id, data_hora, preco, ocorrencia);
create index vendas_produtos_data_idx on public.vendas_produtos (data_hora);

-- -----------------------------------------------------------------------------
-- Contas a pagar (RF-FIN-04). Investimento em tráfego pago entra aqui pela
-- categoria "Tráfego pago" até a F3 trazer o controle diário.
-- -----------------------------------------------------------------------------
create table public.contas_pagar (
  id                 uuid primary key default gen_random_uuid(),
  descricao          text not null,
  categoria_id       uuid not null references public.categorias_financeiras (id),
  fornecedor         text,
  vencimento         date not null,
  valor              numeric(12, 2) not null check (valor > 0),
  status             public.status_conta_pagar not null default 'aberta',
  data_pagamento     date,
  valor_pago         numeric(12, 2) check (valor_pago is null or valor_pago > 0),
  conta_bancaria_id  uuid references public.contas_bancarias (id),
  comprovante_path   text,
  grupo_recorrencia  uuid,             -- contas geradas pela mesma recorrência mensal
  motivo_cancelamento text,
  observacao         text,
  created_at         timestamptz not null default now(),
  created_by         uuid default auth.uid(),
  updated_at         timestamptz not null default now(),
  constraint paga_tem_data_e_valor check (status <> 'paga' or (data_pagamento is not null and valor_pago is not null)),
  constraint cancelamento_exige_motivo check (status <> 'cancelada' or coalesce(trim(motivo_cancelamento), '') <> '')
);
create index contas_pagar_vencimento_idx on public.contas_pagar (status, vencimento);

-- Gera N meses de uma conta recorrente (HU-23: 12 meses por padrão)
create or replace function public.gerar_contas_recorrentes(
  p_descricao text, p_categoria_id uuid, p_fornecedor text,
  p_primeiro_vencimento date, p_valor numeric, p_meses int default 12
)
returns uuid
language plpgsql security invoker set search_path = public
as $$
declare
  v_grupo uuid := gen_random_uuid();
  i int;
begin
  if p_meses < 1 or p_meses > 60 then
    raise exception 'Quantidade de meses deve ficar entre 1 e 60';
  end if;
  for i in 0 .. p_meses - 1 loop
    insert into public.contas_pagar (descricao, categoria_id, fornecedor, vencimento, valor, grupo_recorrencia)
    values (p_descricao, p_categoria_id, p_fornecedor, (p_primeiro_vencimento + make_interval(months => i))::date, p_valor, v_grupo);
  end loop;
  return v_grupo;
end;
$$;

select public.habilitar_auditoria('public.contas_bancarias');
select public.habilitar_auditoria('public.categorias_financeiras');
select public.habilitar_auditoria('public.recebimentos');
select public.habilitar_auditoria('public.vendas_produtos');
select public.habilitar_auditoria('public.contas_pagar');

-- -----------------------------------------------------------------------------
-- Fluxo de caixa (seção 3.7): uma linha por movimento, realizado e projetado.
-- É uma visão: nada é digitado aqui, tudo vem das tabelas de origem.
--   data_caixa       = quando o dinheiro entra/sai (liquidação, se houver)
--   data_competencia = quando o fato aconteceu (pagamento, venda, vencimento)
-- -----------------------------------------------------------------------------
create or replace view public.v_fluxo_caixa
with (security_invoker = true)
as
  -- Recebimentos de contratos (realizado). Estornos e chargebacks entram negativos.
  select
    'recebimento'::text                          as origem,
    r.id                                         as origem_id,
    'realizado'::text                            as situacao,
    'entrada'::public.tipo_categoria             as tipo,
    coalesce(r.data_liquidacao, r.data_pagamento) as data_caixa,
    r.data_pagamento                             as data_competencia,
    case when r.tipo = 'pagamento' then 'Contratos' else 'Estornos e chargebacks' end as categoria,
    ct.numero || ' · parcela ' || p.numero       as descricao,
    ct.cliente_id                                as cliente_id,
    r.meio_pagamento                             as meio_pagamento,
    r.conta_bancaria_id                          as conta_bancaria_id,
    case when r.tipo = 'pagamento' then r.valor_bruto else -r.valor_bruto end as valor_bruto,
    case when r.tipo = 'pagamento' then r.taxas else 0 end                    as taxas,
    case when r.tipo = 'pagamento' then r.valor_liquido else -r.valor_bruto end as valor
  from public.recebimentos r
  join public.parcelas p  on p.id = r.parcela_id
  join public.contratos ct on ct.id = p.contrato_id

  union all
  -- Saldo em aberto de parcelas não canceladas (projetado, pelo vencimento)
  select
    'parcela', p.id, 'projetado', 'entrada',
    p.vencimento, p.vencimento,
    'Contratos',
    ct.numero || ' · parcela ' || p.numero,
    ct.cliente_id, p.meio_pagamento, null,
    p.valor - p.valor_recebido, 0, p.valor - p.valor_recebido
  from public.parcelas p
  join public.contratos ct on ct.id = p.contrato_id
  where p.status in ('aberta', 'parcial') and p.valor > p.valor_recebido

  union all
  -- Vendas de produtos digitais (realizado)
  select
    'venda_produto', v.id, 'realizado', 'entrada',
    (v.data_hora at time zone 'America/Sao_Paulo')::date,
    (v.data_hora at time zone 'America/Sao_Paulo')::date,
    'Produtos digitais',
    pd.nome,
    v.cliente_id, null, null,
    v.preco, v.taxa, v.valor_liquido
  from public.vendas_produtos v
  join public.produtos_digitais pd on pd.id = v.produto_id

  union all
  -- Contas pagas (realizado) e em aberto (projetado)
  select
    'conta_pagar', cp.id,
    case when cp.status = 'paga' then 'realizado' else 'projetado' end,
    'saida',
    coalesce(cp.data_pagamento, cp.vencimento),
    cp.vencimento,
    cat.nome,
    cp.descricao,
    null, null, cp.conta_bancaria_id,
    -coalesce(cp.valor_pago, cp.valor), 0, -coalesce(cp.valor_pago, cp.valor)
  from public.contas_pagar cp
  join public.categorias_financeiras cat on cat.id = cp.categoria_id
  where cp.status <> 'cancelada';

-- Parcelas com situação calculada (vencida no dia seguinte ao vencimento)
create or replace view public.v_parcelas
with (security_invoker = true)
as
  select
    p.*,
    ct.numero        as contrato_numero,
    ct.cliente_id,
    cl.nome          as cliente_nome,
    p.valor - p.valor_recebido as saldo,
    (p.status in ('aberta', 'parcial') and p.vencimento < (now() at time zone 'America/Sao_Paulo')::date) as vencida,
    greatest(0, (now() at time zone 'America/Sao_Paulo')::date - p.vencimento) as dias_atraso
  from public.parcelas p
  join public.contratos ct on ct.id = p.contrato_id
  join public.clientes cl on cl.id = ct.cliente_id;

-- Categorias iniciais (editáveis pelo administrador)
insert into public.categorias_financeiras (nome, tipo) values
  ('Tráfego pago', 'saida'),
  ('Ferramentas e softwares', 'saida'),
  ('Equipe e prestadores', 'saida'),
  ('Impostos', 'saida'),
  ('Eventos', 'saida'),
  ('Taxas bancárias', 'saida'),
  ('Outras despesas', 'saida'),
  ('Outras receitas', 'entrada');
