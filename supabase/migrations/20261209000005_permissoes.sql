-- =============================================================================
-- F1 · Permissões (RLS) por papel — RNF-09 e controles da seção 5
--   * Dados financeiros (recebimentos, contas a pagar, vendas, contas bancárias):
--     só Financeiro e Administrador escrevem; Diretoria lê.
--   * Comercial vê o status das parcelas, não os recebimentos.
--   * Mentor vê e edita apenas as próprias mentorias.
-- =============================================================================

create or replace function public.usuario_ativo()
returns boolean
language sql stable security definer set search_path = public
as $$ select public.papel_atual() is not null $$;

-- Macro: habilita RLS com leitura para um conjunto de papéis e escrita para outro
create or replace function public.aplicar_rls(
  p_tabela regclass, p_leitura public.papel[], p_escrita public.papel[]
)
returns void language plpgsql as $$
begin
  execute format('alter table %s enable row level security', p_tabela);
  execute format(
    'create policy ler on %s for select to authenticated using (public.tem_papel(variadic %L::public.papel[]))',
    p_tabela, p_leitura);
  execute format(
    'create policy incluir on %s for insert to authenticated with check (public.tem_papel(variadic %L::public.papel[]))',
    p_tabela, p_escrita);
  execute format(
    'create policy alterar on %s for update to authenticated using (public.tem_papel(variadic %L::public.papel[])) with check (public.tem_papel(variadic %L::public.papel[]))',
    p_tabela, p_escrita, p_escrita);
  execute format(
    'create policy excluir on %s for delete to authenticated using (public.tem_papel(''admin''))',
    p_tabela);
end;
$$;

do $$
declare
  todos      public.papel[] := array['admin','diretoria','financeiro','comercial','mentor','consultor']::public.papel[];
  gestao     public.papel[] := array['admin','diretoria']::public.papel[];
  comercial  public.papel[] := array['admin','diretoria','financeiro','comercial']::public.papel[];
  fin_ler    public.papel[] := array['admin','diretoria','financeiro']::public.papel[];
  fin_escr   public.papel[] := array['admin','financeiro']::public.papel[];
begin
  -- Cadastros
  perform public.aplicar_rls('public.clientes',           todos,  comercial);
  perform public.aplicar_rls('public.contatos',           todos,  comercial);
  perform public.aplicar_rls('public.servicos',           todos,  gestao);
  perform public.aplicar_rls('public.produtos_digitais',  todos,  gestao);
  perform public.aplicar_rls('public.programas_mentoria', todos,  gestao);
  perform public.aplicar_rls('public.categorias_financeiras', todos, fin_escr);

  -- Contratos
  perform public.aplicar_rls('public.contratos', todos,     comercial);
  perform public.aplicar_rls('public.aditivos',  todos,     comercial);
  perform public.aplicar_rls('public.parcelas',  comercial, array['admin','financeiro','comercial']::public.papel[]);

  -- Financeiro
  perform public.aplicar_rls('public.recebimentos',     fin_ler, fin_escr);
  perform public.aplicar_rls('public.contas_bancarias', fin_ler, fin_escr);
  perform public.aplicar_rls('public.contas_pagar',     fin_ler, fin_escr);
  perform public.aplicar_rls('public.vendas_produtos',  fin_ler, fin_escr);
  perform public.aplicar_rls('public.lotes_importacao', fin_ler, fin_escr);
end;
$$;

-- -----------------------------------------------------------------------------
-- Mentorias: mentor só vê/edita as suas; gestão, comercial e financeiro veem todas
-- -----------------------------------------------------------------------------
create or replace function public.pode_ver_mentoria(p_mentoria_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.tem_papel('admin', 'diretoria', 'comercial', 'financeiro')
      or exists (select 1 from public.mentorias m
                  where m.id = p_mentoria_id and m.mentor_id = auth.uid() and public.tem_papel('mentor'))
$$;

create or replace function public.pode_editar_mentoria(p_mentoria_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.tem_papel('admin', 'diretoria')
      or exists (select 1 from public.mentorias m
                  where m.id = p_mentoria_id and m.mentor_id = auth.uid() and public.tem_papel('mentor'))
$$;

alter table public.mentorias enable row level security;
create policy ler on public.mentorias for select to authenticated using (public.pode_ver_mentoria(id));
create policy incluir on public.mentorias for insert to authenticated
  with check (public.tem_papel('admin', 'diretoria', 'comercial'));
create policy alterar on public.mentorias for update to authenticated
  using (public.pode_editar_mentoria(id) or public.tem_papel('comercial'))
  with check (public.pode_editar_mentoria(id) or public.tem_papel('comercial'));
create policy excluir on public.mentorias for delete to authenticated using (public.tem_papel('admin'));

do $$
declare t text;
begin
  foreach t in array array['sessoes_mentoria', 'planos_acao', 'metas_mentorado', 'avaliacoes_mentoria'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy ler on public.%I for select to authenticated using (public.pode_ver_mentoria(mentoria_id))', t);
    execute format('create policy incluir on public.%I for insert to authenticated with check (public.pode_editar_mentoria(mentoria_id))', t);
    execute format('create policy alterar on public.%I for update to authenticated using (public.pode_editar_mentoria(mentoria_id)) with check (public.pode_editar_mentoria(mentoria_id))', t);
    execute format('create policy excluir on public.%I for delete to authenticated using (public.tem_papel(''admin''))', t);
  end loop;
end;
$$;

-- Documentos: restritos ao financeiro quando marcados; os de mentoria seguem a mentoria
alter table public.documentos enable row level security;
create policy ler on public.documentos for select to authenticated using (
  public.usuario_ativo()
  and (not restrito_financeiro or public.tem_papel('admin', 'diretoria', 'financeiro'))
  and (mentoria_id is null or public.pode_ver_mentoria(mentoria_id))
);
create policy incluir on public.documentos for insert to authenticated with check (public.usuario_ativo());
create policy alterar on public.documentos for update to authenticated
  using (public.tem_papel('admin') or created_by = auth.uid())
  with check (public.tem_papel('admin') or created_by = auth.uid());
create policy excluir on public.documentos for delete to authenticated using (public.tem_papel('admin'));

-- Visões e funções expostas à API
grant select on public.v_fluxo_caixa, public.v_parcelas, public.v_mentorias_saldo to authenticated;
revoke execute on function public.gerar_parcelas(uuid) from public, anon;
revoke execute on function public.gerar_contas_recorrentes(text, uuid, text, date, numeric, int) from public, anon;
grant execute on function public.gerar_parcelas(uuid) to authenticated;
grant execute on function public.gerar_contas_recorrentes(text, uuid, text, date, numeric, int) to authenticated;
