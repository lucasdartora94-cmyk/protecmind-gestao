-- =============================================================================
-- F1 · Armazenamento privado de comprovantes e documentos (RNF-11)
-- Só roda quando o schema storage do Supabase existe (não existe no teste local).
-- =============================================================================
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public)
    values ('documentos', 'documentos', false)
    on conflict (id) do nothing;

    execute $p$
      create policy documentos_ler on storage.objects for select to authenticated
        using (bucket_id = 'documentos' and public.usuario_ativo())
    $p$;
    execute $p$
      create policy documentos_enviar on storage.objects for insert to authenticated
        with check (bucket_id = 'documentos' and public.usuario_ativo())
    $p$;
  end if;
end;
$$;
