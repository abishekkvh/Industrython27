#!/usr/bin/env python3
"""Run SQL regressions in a disposable local PostgreSQL cluster (never uses .env)."""
from pathlib import Path
import os
import runpy
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]

def run(args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)

for binary in ('initdb', 'pg_ctl', 'psql'):
    if not shutil.which(binary):
        raise SystemExit(f'{binary} is required for isolated database tests')

with tempfile.TemporaryDirectory(prefix='industrython-db-', dir='/tmp') as temp:
    data = str(Path(temp) / 'data')
    env = {**os.environ, 'PGHOST': temp, 'PGPORT': '55439', 'PGUSER': os.environ.get('USER', 'postgres'), 'PGDATABASE': 'postgres'}
    run(['initdb', '-D', data, '--auth=trust', '--no-locale', '-E', 'UTF8'], stdout=subprocess.DEVNULL)
    started = False
    try:
        run(['pg_ctl', '-D', data, '-l', str(Path(temp) / 'server.log'), '-o', f"-k {temp} -p 55439 -c listen_addresses='' -c wal_level=logical", '-w', 'start'], stdout=subprocess.DEVNULL)
        started = True
        def sql(text):
            run(['psql', '-X', '-v', 'ON_ERROR_STOP=1', '-q', '-o', '/dev/null'], input=text, text=True, env=env)
        sql('''CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id UUID PRIMARY KEY, email TEXT, email_confirmed_at TIMESTAMPTZ DEFAULT now());
CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::UUID $$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
CREATE PUBLICATION supabase_realtime;
''')
        for migration in sorted((ROOT / 'supabase/migrations').glob('*.sql')):
            print('Applying locally:', migration.name, flush=True)
            sql(migration.read_text())
        sql((ROOT / 'supabase/seed.sql').read_text())
        sql('GRANT USAGE ON SCHEMA public TO anon, authenticated; GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated; GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated;')
        for test in sorted((ROOT / 'supabase/tests').glob('*.sql')):
            print('Testing:', test.name, flush=True)
            sql(test.read_text())
        runpy.run_path(str(ROOT / 'scripts/db-concurrency.py'))['run_concurrency'](env)
        print('Isolated PostgreSQL regressions passed.', flush=True)
    finally:
        if started:
            run(['pg_ctl', '-D', data, '-m', 'immediate', '-w', 'stop'], stdout=subprocess.DEVNULL)
