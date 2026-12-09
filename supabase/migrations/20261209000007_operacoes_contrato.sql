-- =============================================================================
-- F1 · Operações atômicas de contrato (chamadas pela interface via RPC)
-- Rodam como o usuário (security invoker): as políticas RLS continuam valendo.
-- =============================================================================

-- Cria o contrato e suas parcelas numa única transação (RF-CTR-01 + RF-FIN-01)
create or replace function public.criar_contrato(
  p_cliente_id uuid,
  p_servico_id uuid,
  p_descricao text,
  p_valor_total numeric,
  p_data_inicio date,
  p_data_fim date,
  p_horas numeric,
  p_sessoes int,
  p_meio public.meio_pagamento,
  p_num_parcelas int,
  p_primeiro_vencimento date,
  p_observacoes text,
  p_contrato_origem_id uuid default null
)
returns uuid
language plpgsql security invoker set search_path = public
as $$
declare
  v_id uuid;
begin
  insert into public.contratos (
    cliente_id, servico_id, descricao, valor_total, data_inicio, data_fim,
    horas_contratadas, sessoes_contratadas, meio_pagamento, num_parcelas,
    primeiro_vencimento, observacoes, contrato_origem_id
  ) values (
    p_cliente_id, p_servico_id, p_descricao, p_valor_total, p_data_inicio, p_data_fim,
    p_horas, p_sessoes, p_meio, p_num_parcelas, p_primeiro_vencimento, p_observacoes, p_contrato_origem_id
  )
  returning id into v_id;

  perform public.gerar_parcelas(v_id);
  return v_id;
end;
$$;

-- Cancela o contrato e as parcelas ainda sem recebimento; parcelas pagas ou
-- parciais ficam como estão (o estorno, se houver, é lançado no recebimento).
create or replace function public.cancelar_contrato(p_contrato_id uuid, p_motivo text)
returns void
language plpgsql security invoker set search_path = public
as $$
begin
  if coalesce(trim(p_motivo), '') = '' then
    raise exception 'Informe o motivo do cancelamento';
  end if;
  update public.contratos
     set status = 'cancelado', motivo_cancelamento = p_motivo
   where id = p_contrato_id and status in ('ativo', 'rascunho');
  if not found then
    raise exception 'Só contratos ativos podem ser cancelados';
  end if;
  update public.parcelas
     set status = 'cancelada', motivo_cancelamento = 'Contrato cancelado: ' || p_motivo
   where contrato_id = p_contrato_id and status = 'aberta';
end;
$$;

-- Registra um aditivo: ajusta vigência/saldo do contrato e, se tiver valor,
-- acrescenta parcelas no fim do cronograma (RF-CTR-02)
create or replace function public.registrar_aditivo(
  p_contrato_id uuid,
  p_descricao text,
  p_valor numeric,
  p_nova_data_fim date,
  p_sessoes_adicionais int,
  p_horas_adicionais numeric,
  p_num_parcelas int,
  p_primeiro_vencimento date
)
returns uuid
language plpgsql security invoker set search_path = public
as $$
declare
  v_id uuid;
  c public.contratos;
  v_ultimo int;
  v_base numeric(12, 2);
  i int;
begin
  select * into c from public.contratos where id = p_contrato_id for update;
  if not found or c.status <> 'ativo' then
    raise exception 'Aditivos só podem ser registrados em contratos ativos';
  end if;
  if coalesce(p_valor, 0) < 0 then
    raise exception 'O valor do aditivo não pode ser negativo';
  end if;

  insert into public.aditivos (contrato_id, descricao, valor, nova_data_fim, sessoes_adicionais, horas_adicionais, assinado_em)
  values (p_contrato_id, p_descricao, coalesce(p_valor, 0), p_nova_data_fim,
          coalesce(p_sessoes_adicionais, 0), coalesce(p_horas_adicionais, 0), current_date)
  returning id into v_id;

  update public.contratos set
    valor_total = valor_total + coalesce(p_valor, 0),
    data_fim = coalesce(p_nova_data_fim, data_fim),
    sessoes_contratadas = case when coalesce(p_sessoes_adicionais, 0) > 0
                               then coalesce(sessoes_contratadas, 0) + p_sessoes_adicionais else sessoes_contratadas end,
    horas_contratadas = case when coalesce(p_horas_adicionais, 0) > 0
                             then coalesce(horas_contratadas, 0) + p_horas_adicionais else horas_contratadas end
  where id = p_contrato_id;

  -- mentorias ligadas ao contrato recebem as sessões adicionais
  if coalesce(p_sessoes_adicionais, 0) > 0 then
    update public.mentorias set sessoes_contratadas = sessoes_contratadas + p_sessoes_adicionais
     where contrato_id = p_contrato_id and status in ('ativa', 'pausada');
  end if;

  if coalesce(p_valor, 0) > 0 then
    if p_num_parcelas is null or p_num_parcelas < 1 or p_primeiro_vencimento is null then
      raise exception 'Informe parcelas e primeiro vencimento do aditivo';
    end if;
    select coalesce(max(numero), 0) into v_ultimo from public.parcelas where contrato_id = p_contrato_id;
    v_base := trunc(p_valor / p_num_parcelas, 2);
    for i in 1 .. p_num_parcelas loop
      insert into public.parcelas (contrato_id, numero, vencimento, valor, meio_pagamento)
      values (p_contrato_id, v_ultimo + i, (p_primeiro_vencimento + make_interval(months => i - 1))::date,
              case when i = p_num_parcelas then p_valor - v_base * (p_num_parcelas - 1) else v_base end,
              c.meio_pagamento);
    end loop;
  end if;

  return v_id;
end;
$$;

revoke execute on function public.criar_contrato(uuid, uuid, text, numeric, date, date, numeric, int, public.meio_pagamento, int, date, text, uuid) from public, anon;
revoke execute on function public.cancelar_contrato(uuid, text) from public, anon;
revoke execute on function public.registrar_aditivo(uuid, text, numeric, date, int, numeric, int, date) from public, anon;
grant execute on function public.criar_contrato(uuid, uuid, text, numeric, date, date, numeric, int, public.meio_pagamento, int, date, text, uuid) to authenticated;
grant execute on function public.cancelar_contrato(uuid, text) to authenticated;
grant execute on function public.registrar_aditivo(uuid, text, numeric, date, int, numeric, int, date) to authenticated;
