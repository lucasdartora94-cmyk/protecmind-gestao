-- Endereço completo do cliente (pedido do Lucas em 2026-12-09).
alter table public.clientes
  add column cep         text check (cep ~ '^[0-9]{8}$'),
  add column logradouro  text,
  add column numero      text,
  add column complemento text,
  add column bairro      text;
