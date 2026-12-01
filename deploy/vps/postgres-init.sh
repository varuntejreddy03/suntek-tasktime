#!/bin/sh
set -eu
psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --set=ON_ERROR_STOP=1 --set=app_password="$FLYMEDS_DB_PASSWORD" <<'SQL'
CREATE ROLE flymeds_app LOGIN PASSWORD :'app_password';
ALTER DATABASE flymeds OWNER TO flymeds_app;
REVOKE CONNECT ON DATABASE flymeds FROM PUBLIC;
SQL
