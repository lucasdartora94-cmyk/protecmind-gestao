-- Testes das operações atômicas de contrato (roda depois de 10_regras_f1.sql)
create or replace function pg_temp.como(p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', (select id::text from public.perfis where email = p_email), false);
  set role authenticated;
end $$;

select pg_temp.como('com@teste.local');

do $$
declare v_id uuid; v_aditivo uuid;
begin
  -- contrato + parcelas na mesma transação
  v_id := public.criar_contrato('10000000-0000-0000-0000-000000000001', null, 'Mentoria 12 meses', 4800, '2026-06-10', '2027-06-09',
                                null, 12, 'boleto', 12, '2026-06-10', null);
  assert (select count(*) from public.parcelas where contrato_id = v_id) = 12, '12 parcelas';
  assert (select sum(valor) from public.parcelas where contrato_id = v_id) = 4800, 'soma 4800';
  assert (select numero from public.contratos where id = v_id) like 'CT-____-____', 'número sequencial';

  -- parcela inválida desfaz o contrato inteiro
  begin
    perform public.criar_contrato('10000000-0000-0000-0000-000000000001', null, 'inválido', 0.01, '2026-01-01', null,
                                  null, null, 'pix', 3, '2026-01-01', null);
    raise exception 'deveria falhar';
  exception when check_violation then null;
  end;
  assert (select count(*) from public.contratos where descricao = 'inválido') = 0, 'falha não deixa contrato pela metade';

  -- aditivo com valor gera parcelas no fim e soma sessões na mentoria vinculada
  insert into public.mentorias (cliente_id, contrato_id, mentorado_nome, sessoes_contratadas)
  values ('10000000-0000-0000-0000-000000000001', v_id, 'Mentorado Aditivo', 12);
  v_aditivo := public.registrar_aditivo(v_id, 'Mais 2 meses', 800, '2027-08-09', 2, null, 2, '2027-06-10');
  assert (select valor_total from public.contratos where id = v_id) = 5600, 'valor do contrato soma o aditivo';
  assert (select max(numero) from public.parcelas where contrato_id = v_id) = 14, 'parcelas 13 e 14 criadas';
  assert (select sessoes_contratadas from public.mentorias where contrato_id = v_id) = 14, 'mentoria recebe as sessões';

  -- cancelamento: exige motivo e cancela só parcelas sem recebimento
  begin
    perform public.cancelar_contrato(v_id, '  ');
    raise exception 'cancelar sem motivo deveria falhar';
  exception when raise_exception then
    if sqlerrm not like '%motivo%' then raise; end if;
  end;
  perform public.cancelar_contrato(v_id, 'Cliente desistiu');
  assert (select status from public.contratos where id = v_id) = 'cancelado', 'contrato cancelado';
  assert (select count(*) from public.parcelas where contrato_id = v_id and status <> 'cancelada') = 0, 'parcelas em aberto canceladas';
end $$;
reset role;

-- mentor não consegue criar contrato
select pg_temp.como('mentor1@teste.local');
do $$
begin
  begin
    perform public.criar_contrato('10000000-0000-0000-0000-000000000001', null, 'x', 100, '2026-01-01', null, null, null, 'pix', 1, '2026-01-01', null);
    raise exception 'mentor não deveria criar contrato';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- importação idempotente: o mesmo upsert que a interface faz (ON CONFLICT DO NOTHING)
select pg_temp.como('fin@teste.local');
do $$
declare n int;
begin
  insert into public.vendas_produtos (produto_id, data_hora, preco, taxa, ocorrencia) values
    ('30000000-0000-0000-0000-000000000001', '2024-02-04 00:00-03', 127, 16.06, 1),
    ('30000000-0000-0000-0000-000000000001', '2024-02-04 00:00-03', 127, 16.06, 2)
  on conflict (produto_id, data_hora, preco, ocorrencia) do nothing;
  insert into public.vendas_produtos (produto_id, data_hora, preco, taxa, ocorrencia) values
    ('30000000-0000-0000-0000-000000000001', '2024-02-04 00:00-03', 127, 16.06, 1),
    ('30000000-0000-0000-0000-000000000001', '2024-02-04 00:00-03', 127, 16.06, 2)
  on conflict (produto_id, data_hora, preco, ocorrencia) do nothing;
  select count(*) into n from public.vendas_produtos where data_hora = '2024-02-04 00:00-03';
  assert n = 2, format('duas vendas iguais no mesmo dia entram uma vez cada, veio %s', n);
end $$;
reset role;
