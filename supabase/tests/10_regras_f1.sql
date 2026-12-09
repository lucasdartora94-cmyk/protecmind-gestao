-- Testes das regras de negócio da F1 (seções 4.2, 10.4 da especificação).
-- Cada bloco falha com exceção se a regra não for respeitada.

-- Usuários de teste: o primeiro vira admin pelo gatilho; os demais têm o papel ajustado
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000001', 'admin@teste.local', '{"nome":"Admin"}'),
  ('00000000-0000-0000-0000-000000000002', 'fin@teste.local', '{"nome":"Financeiro"}'),
  ('00000000-0000-0000-0000-000000000003', 'com@teste.local', '{"nome":"Comercial"}'),
  ('00000000-0000-0000-0000-000000000004', 'mentor1@teste.local', '{"nome":"Mentor Um"}'),
  ('00000000-0000-0000-0000-000000000005', 'mentor2@teste.local', '{"nome":"Mentor Dois"}');
update public.perfis set papel = 'financeiro' where email = 'fin@teste.local';
update public.perfis set papel = 'mentor' where email like 'mentor%';

do $$
begin
  assert (select papel from public.perfis where email = 'admin@teste.local') = 'admin', 'primeiro usuário deveria ser admin';
  assert (select papel from public.perfis where email = 'com@teste.local') = 'comercial', 'novos usuários entram como comercial';
end $$;

-- Função de apoio: executa como um usuário autenticado
create or replace function pg_temp.como(p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', (select id::text from public.perfis where email = p_email), false);
  set role authenticated;
end $$;

-- ---------------------------------------------------------------------------
-- Clientes e contratos
-- ---------------------------------------------------------------------------
select pg_temp.como('com@teste.local');

insert into public.clientes (id, tipo, nome, documento)
values ('10000000-0000-0000-0000-000000000001', 'PJ', 'Empresa Teste Ltda', '12345678000199');

do $$
begin
  begin
    insert into public.clientes (tipo, nome, documento) values ('PJ', 'Duplicada', '12345678000199');
    raise exception 'CNPJ duplicado deveria ser recusado';
  exception when unique_violation then null;
  end;
  begin
    insert into public.clientes (tipo, nome, documento) values ('PF', 'CPF errado', '12345678000199');
    raise exception 'PF com 14 dígitos deveria ser recusado';
  exception when check_violation then null;
  end;
end $$;

-- Contrato de R$ 1.000,00 em 3 parcelas: 333,33 + 333,33 + 333,34
insert into public.contratos (id, cliente_id, valor_total, data_inicio, meio_pagamento, num_parcelas, primeiro_vencimento, sessoes_contratadas)
values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1000, '2026-01-10', 'pix', 3, '2026-01-10', 4);
select count(*) from public.gerar_parcelas('20000000-0000-0000-0000-000000000001');

do $$
begin
  assert (select sum(valor) from public.parcelas where contrato_id = '20000000-0000-0000-0000-000000000001') = 1000,
    'soma das parcelas deve ser igual ao valor do contrato';
  assert (select valor from public.parcelas where contrato_id = '20000000-0000-0000-0000-000000000001' and numero = 3) = 333.34,
    'diferença de arredondamento vai para a última parcela';
  assert (select vencimento from public.parcelas where contrato_id = '20000000-0000-0000-0000-000000000001' and numero = 2) = '2026-02-10',
    'parcelas vencem mês a mês';
  begin
    perform public.gerar_parcelas('20000000-0000-0000-0000-000000000001');
    raise exception 'gerar parcelas duas vezes deveria falhar';
  exception when raise_exception then
    if sqlerrm not like '%já tem parcelas%' then raise; end if;
  end;
end $$;

-- Comercial não vê recebimentos nem pode dar baixa
do $$
begin
  begin
    insert into public.recebimentos (parcela_id, meio_pagamento, data_pagamento, valor_bruto)
    select id, 'pix', '2026-01-10', 333.33 from public.parcelas where numero = 1;
    raise exception 'comercial não deveria conseguir dar baixa';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Recebimentos e situação da parcela
-- ---------------------------------------------------------------------------
select pg_temp.como('fin@teste.local');

insert into public.recebimentos (parcela_id, meio_pagamento, data_pagamento, valor_bruto, taxas, id_externo)
select id, 'pix', '2026-01-10', 333.33, 0, 'E2E-PIX-001' from public.parcelas where numero = 1;

-- parcela 2 paga em duas vezes (parcial e depois quitada) no cartão com taxa
insert into public.recebimentos (parcela_id, meio_pagamento, data_pagamento, valor_bruto, taxas, data_liquidacao)
select id, 'cartao', '2026-02-10', 200, 10, '2026-03-12' from public.parcelas where numero = 2;

do $$
begin
  assert (select status from public.parcelas where numero = 1) = 'paga', 'parcela 1 deveria estar paga';
  assert (select status from public.parcelas where numero = 2) = 'parcial', 'parcela 2 deveria estar parcial';
  assert (select valor_liquido from public.recebimentos where taxas = 10) = 190, 'líquido = bruto − taxas';
  begin
    insert into public.recebimentos (parcela_id, meio_pagamento, data_pagamento, valor_bruto, id_externo)
    select id, 'pix', '2026-01-10', 333.33, 'E2E-PIX-001' from public.parcelas where numero = 3;
    raise exception 'a mesma transação não pode ser baixada duas vezes';
  exception when unique_violation then null;
  end;
end $$;

insert into public.recebimentos (parcela_id, meio_pagamento, data_pagamento, valor_bruto)
select id, 'cartao', '2026-02-20', 133.33 from public.parcelas where numero = 2;

-- estorno da parcela 1 volta a parcela para aberta
insert into public.recebimentos (parcela_id, tipo, meio_pagamento, data_pagamento, valor_bruto, id_externo)
select id, 'estorno', 'pix', '2026-01-15', 333.33, 'E2E-PIX-001' from public.parcelas where numero = 1;

do $$
begin
  assert (select status from public.parcelas where numero = 2) = 'paga', 'parcela 2 deveria estar quitada';
  assert (select status from public.parcelas where numero = 1) = 'aberta', 'estorno deve reabrir a parcela';
end $$;

-- ---------------------------------------------------------------------------
-- Contas a pagar, vendas de produtos e fluxo de caixa
-- ---------------------------------------------------------------------------
select public.gerar_contas_recorrentes('Anúncios Meta', (select id from public.categorias_financeiras where nome = 'Tráfego pago'),
                                       'Meta', '2026-01-05', 500, 12);
update public.contas_pagar set status = 'paga', data_pagamento = '2026-01-05', valor_pago = 480
 where vencimento = '2026-01-05';

do $$
begin
  assert (select count(*) from public.contas_pagar where descricao = 'Anúncios Meta') = 12, 'recorrência gera 12 meses';
  begin
    update public.contas_pagar set status = 'paga' where vencimento = '2026-02-05';
    raise exception 'conta paga sem data e valor deveria ser recusada';
  exception when check_violation then null;
  end;
end $$;
reset role;

select pg_temp.como('admin@teste.local');
insert into public.produtos_digitais (id, nome, preco) values ('30000000-0000-0000-0000-000000000001', 'Curso Teste', 149.90);
reset role;
select pg_temp.como('fin@teste.local');
insert into public.vendas_produtos (produto_id, data_hora, preco, taxa)
values ('30000000-0000-0000-0000-000000000001', '2026-01-20 10:00-03', 149.90, 18.33);

do $$
declare v_entradas numeric; v_saidas numeric; v_projetado numeric;
begin
  begin
    insert into public.vendas_produtos (produto_id, data_hora, preco, taxa)
    values ('30000000-0000-0000-0000-000000000001', '2026-01-20 10:00-03', 149.90, 18.33);
    raise exception 'a mesma venda não pode ser importada duas vezes';
  exception when unique_violation then null;
  end;

  select sum(valor) filter (where tipo = 'entrada'), sum(valor) filter (where tipo = 'saida')
    into v_entradas, v_saidas
    from public.v_fluxo_caixa
   where situacao = 'realizado' and data_caixa between '2026-01-01' and '2026-03-31';
  -- entradas: 333,33 (pix) − 333,33 (estorno) + 190 (cartão, liquidado em 12/03) + 133,33 + 131,57 (curso)
  assert v_entradas = 454.90, format('entradas realizadas esperadas 454,90, veio %s', v_entradas);
  assert v_saidas = -480, format('saídas realizadas esperadas −480, veio %s', v_saidas);

  select sum(valor) into v_projetado from public.v_fluxo_caixa where situacao = 'projetado' and tipo = 'entrada';
  -- parcela 1 reaberta (333,33) + parcela 3 (333,34)
  assert v_projetado = 666.67, format('entradas projetadas esperadas 666,67, veio %s', v_projetado);
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Mentorias: saldo, conflito de agenda, realizada antes do início, visibilidade
-- ---------------------------------------------------------------------------
select pg_temp.como('com@teste.local');
insert into public.mentorias (id, cliente_id, contrato_id, mentor_id, mentorado_nome, sessoes_contratadas)
values ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
        (select id from public.perfis where email = 'mentor1@teste.local'), 'Mentorado Um', 2);
reset role;

select pg_temp.como('mentor1@teste.local');
insert into public.sessoes_mentoria (mentoria_id, inicio, status) values
  ('40000000-0000-0000-0000-000000000001', now() - interval '7 days', 'agendada');
update public.sessoes_mentoria set status = 'realizada', resumo = 'Primeira sessão' where mentoria_id = '40000000-0000-0000-0000-000000000001';
insert into public.sessoes_mentoria (mentoria_id, inicio) values
  ('40000000-0000-0000-0000-000000000001', now() + interval '7 days');

do $$
begin
  assert (select saldo_sessoes from public.v_mentorias_saldo where id = '40000000-0000-0000-0000-000000000001') = 1,
    'uma realizada consome saldo; agendada não consome';
  begin
    insert into public.sessoes_mentoria (mentoria_id, inicio) values ('40000000-0000-0000-0000-000000000001', now() + interval '14 days');
    raise exception 'agendar além do contratado deveria ser bloqueado';
  exception when raise_exception then
    if sqlerrm not like '%sem saldo%' then raise; end if;
  end;
  begin
    update public.sessoes_mentoria set status = 'realizada' where inicio > now();
    raise exception 'realizada antes do início deveria ser bloqueada';
  exception when raise_exception then
    if sqlerrm not like '%depois do horário%' then raise; end if;
  end;
  begin
    update public.sessoes_mentoria set status = 'no_show' where inicio > now();
    raise exception 'no-show sem motivo deveria ser recusado';
  exception when check_violation then null;
  end;
end $$;
reset role;

-- conflito de agenda do mesmo mentor (outra mentoria, mesmo horário)
select pg_temp.como('admin@teste.local');
insert into public.mentorias (id, cliente_id, mentor_id, mentorado_nome, sessoes_contratadas)
values ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001',
        (select id from public.perfis where email = 'mentor2@teste.local'), 'Mentorado Dois', 5);
do $$
declare v_inicio timestamptz := (select inicio from public.sessoes_mentoria where status = 'agendada' limit 1);
begin
  begin
    insert into public.sessoes_mentoria (mentoria_id, mentor_id, inicio)
    values ('40000000-0000-0000-0000-000000000002', (select id from public.perfis where email = 'mentor1@teste.local'), v_inicio + interval '30 minutes');
    raise exception 'sessões sobrepostas do mesmo mentor deveriam ser recusadas';
  exception when exclusion_violation then null;
  end;
end $$;
reset role;

select pg_temp.como('mentor2@teste.local');
do $$
begin
  assert (select count(*) from public.mentorias) = 1, 'mentor deveria ver apenas as próprias mentorias';
  assert (select count(*) from public.sessoes_mentoria) = 0, 'mentor não vê sessões de mentorias de outros';
  assert (select count(*) from public.recebimentos) = 0, 'mentor não vê recebimentos';
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Auditoria
-- ---------------------------------------------------------------------------
do $$
begin
  assert (select count(*) from public.auditoria where tabela = 'parcelas' and acao = 'UPDATE') >= 3,
    'mudanças de status das parcelas devem ser auditadas';
  assert (select usuario_id from public.auditoria where tabela = 'recebimentos' order by id limit 1)
         = '00000000-0000-0000-0000-000000000002', 'auditoria registra o autor';
  begin
    delete from public.auditoria;
    raise exception 'auditoria não pode ser apagada';
  exception when raise_exception then
    if sqlerrm not like '%não podem ser alterados%' then raise; end if;
  end;
end $$;

select pg_temp.como('com@teste.local');
do $$
begin
  assert (select count(*) from public.auditoria) = 0, 'comercial não lê a auditoria';
end $$;
reset role;
