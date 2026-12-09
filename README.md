# Protecmind Gestão — MVP (Fase 1)

Sistema de gestão da Protecmind Group: clientes, contratos, mentorias e fluxo de caixa.
Stack: Next.js 16 (App Router) + Supabase (Postgres, Auth, Storage) + Vercel.

## O que já existe nesta fase

- **Clientes**: cadastro PF/PJ (validação de CPF/CNPJ), contatos, visão 360.
- **Catálogo**: serviços e produtos digitais.
- **Contratos**: criação com parcelas geradas automaticamente, aditivos e cancelamento.
- **Financeiro**: contas a receber (baixa, estorno), contas a pagar (inclusive recorrentes),
  importação de vendas de cursos via CSV sem duplicar linhas, fluxo de caixa realizado x previsto.
- **Mentorias**: saldo de sessões, agenda com bloqueio de conflito de horário do mentor,
  plano de ação, metas, avaliações e documentos.
- **Administração**: usuários e papéis, contas bancárias e categorias, trilha de auditoria.
- **Segurança**: permissões por papel aplicadas no banco (RLS). MFA (app autenticador)
  é obrigatório para admin, diretoria e financeiro.

Indicador sem base de cálculo (denominador zero) aparece como "não disponível", nunca como 0.

## Como colocar no ar

1. Crie um projeto no [Supabase](https://supabase.com) (região São Paulo).
2. Aplique as migrações de `supabase/migrations/` em ordem, pelo SQL Editor ou com
   `supabase db push` (Supabase CLI ligado ao projeto).
3. Em Authentication > Providers, mantenha e-mail/senha ativo. Em Authentication > MFA,
   habilite TOTP.
4. Copie `.env.example` para `.env.local` e preencha `NEXT_PUBLIC_SUPABASE_URL` e
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Project Settings > API).
5. `npm install` e `npm run dev`. Na Vercel, importe o repositório e informe as mesmas variáveis.
6. **O primeiro usuário cadastrado vira admin.** Os seguintes entram como "comercial" e o
   admin ajusta o papel em Administração > Usuários. No primeiro acesso, admin, diretoria e
   financeiro são levados a configurar o MFA.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | servidor local |
| `npm run build` | build de produção |
| `npm run lint` / `npm run typecheck` | qualidade de código |
| `npm test` | testes unitários (cálculos, parcelas, CSV, indicadores) |
| `npm run test:db` | sobe um Postgres 16 temporário, aplica as migrações e roda os testes de regras de negócio e permissões (precisa de PostgreSQL 16 instalado) |

## Pendências em aberto

- Plataforma e taxa dos cursos digitais (hoje a venda é importada por CSV).
- Saldos iniciais das contas bancárias e despesas além do tráfego pago.
- Número de usuários e papéis definitivos.

Próximas fases (conforme a especificação): CRM com funis Inbound/Outbound, Sessões Diagnóstico,
tráfego pago (CPL, CAC, ROAS) e dashboards de marketing.

## Rodar localmente com Supabase local (opcional)

Com Docker instalado: `npx supabase start` sobe o Supabase local, aplica as migrações e mostra a
URL e a chave anon para o `.env.local` (`NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321`).
O MFA por app autenticador já vem habilitado em `supabase/config.jsonc`.
