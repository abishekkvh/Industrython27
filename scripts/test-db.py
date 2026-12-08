#!/usr/bin/env python3
"""Run SQL regressions in a disposable local PostgreSQL cluster (never uses .env)."""
from pathlib import Path
import os
import json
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
        contract = json.loads((ROOT / 'supabase/tests/deployed_frontend_rpc_contract.json').read_text())
        def signatures():
            names = ','.join("'" + name + "'" for name in contract['rpcCalls'])
            result = subprocess.run(['psql', '-X', '-Atq', '-c', "SELECT json_agg(json_build_object('name',p.proname,'args',p.proargnames,'types',p.proargtypes::text,'result',pg_get_function_result(p.oid)) ORDER BY p.proname,p.pronargs) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN (" + names + ")"], check=True, capture_output=True, text=True, env=env)
            return json.loads(result.stdout)
        before_signatures = None
        for migration in sorted((ROOT / 'supabase/migrations').glob('*.sql')):
            if migration.name.startswith('007_'):
                before_signatures = signatures()
            print('Applying locally:', migration.name, flush=True)
            sql(migration.read_text())
        assert before_signatures == signatures(), 'A deployed RPC signature/result shape changed'
        print('Pre/post 007/008 RPC argument types and return shapes unchanged.', flush=True)
        sql((ROOT / 'supabase/seed.sql').read_text())
        sql('GRANT USAGE ON SCHEMA public TO anon, authenticated; GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated; GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated;')
        # Parameter names and authenticated execution privileges captured from the public deployed bundle.
        contract = json.loads((ROOT / 'supabase/tests/deployed_frontend_rpc_contract.json').read_text())
        for name, arguments in contract['rpcCalls'].items():
            names = 'ARRAY[' + ','.join("'" + value + "'" for value in arguments) + ']::text[]'
            sql("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='" + name + "' AND COALESCE(p.proargnames[1:p.pronargs], ARRAY[]::text[])=" + names + " AND has_function_privilege('authenticated',p.oid,'EXECUTE')) THEN RAISE EXCEPTION 'Deployed RPC contract missing: " + name + "'; END IF; END $$;")
        print(f"Deployed frontend RPC contracts passed: {len(contract['rpcCalls'])}", flush=True)
        for test in sorted((ROOT / 'supabase/tests').glob('*.sql')):
            print('Testing:', test.name, flush=True)
            sql(test.read_text())
        runpy.run_path(str(ROOT / 'scripts/db-concurrency.py'))['run_concurrency'](env)
        print('Isolated PostgreSQL regressions passed.', flush=True)
    finally:
        if started:
            run(['pg_ctl', '-D', data, '-m', 'immediate', '-w', 'stop'], stdout=subprocess.DEVNULL)
