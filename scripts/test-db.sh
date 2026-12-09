#!/usr/bin/env bash
# Sobe um PostgreSQL temporário, aplica as migrações e roda os testes SQL.
# Uso: npm run test:db   (requer binários do PostgreSQL 15+ no PATH ou em /usr/lib/postgresql/*/bin)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)"
export PATH="${PGBIN:+$PGBIN:}$PATH"
TMP="$(mktemp -d)"
PORT="${PGPORT_TESTE:-54329}"
# O PostgreSQL não roda como root: nesse caso usa o usuário de sistema "postgres"
RUN=()
if [ "$(id -u)" = "0" ]; then RUN=(runuser -u postgres --); chown postgres "$TMP"; fi
cleanup() { "${RUN[@]}" env PATH="$PATH" pg_ctl -D "$TMP/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$TMP"; }
trap cleanup EXIT
"${RUN[@]}" env PATH="$PATH" initdb -D "$TMP/data" -U postgres -A trust >/dev/null
"${RUN[@]}" env PATH="$PATH" pg_ctl -D "$TMP/data" -o "-p $PORT -k $TMP -c listen_addresses=''" -l "$TMP/log" -w start >/dev/null
PSQL=(psql -h "$TMP" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)
"${PSQL[@]}" -f "$ROOT/supabase/tests/00_stub_supabase.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "migração: $(basename "$f")"
  "${PSQL[@]}" -f "$f" >/dev/null
done
"${PSQL[@]}" -f "$ROOT/supabase/seed.sql" >/dev/null
for f in "$ROOT"/supabase/tests/[1-9]*.sql; do
  echo "teste: $(basename "$f")"
  "${PSQL[@]}" -f "$f" >/dev/null
done
echo "OK: todas as migrações e testes de banco passaram"
