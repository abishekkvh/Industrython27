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

for binary in ('initdb', 'pg_ctl', 'psql', 'pg_dump', 'pg_dumpall', 'pg_restore'):
    if not shutil.which(binary):
        raise SystemExit(f'{binary} is required for isolated database tests')

with tempfile.TemporaryDirectory(prefix='industrython-db-', dir='/tmp') as temp:
    data = str(Path(temp) / 'data')
    env = {**os.environ, 'PGHOST': temp, 'PGPORT': '55439', 'PGUSER': 'postgres', 'PGDATABASE': 'postgres'}
    run(['initdb', '-U', 'postgres', '-D', data, '--auth=trust', '--no-locale', '-E', 'UTF8'], stdout=subprocess.DEVNULL)
    started = False
    try:
        run(['pg_ctl', '-D', data, '-l', str(Path(temp) / 'server.log'), '-o', f"-k {temp} -p 55439 -c listen_addresses='' -c wal_level=logical", '-w', 'start'], stdout=subprocess.DEVNULL)
        started = True
        def sql(text):
            run(['psql', '-X', '-v', 'ON_ERROR_STOP=1', '-q', '-o', '/dev/null'], input=text, text=True, env=env)
        sql('''CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE ROLE supabase_admin NOLOGIN;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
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
        def privilege_snapshot():
            query = """SELECT jsonb_build_object(
 'functions',(SELECT jsonb_agg(jsonb_build_object('signature',p.oid::regprocedure::text,'owner',pg_get_userbyid(p.proowner),'security',CASE WHEN p.prosecdef THEN 'DEFINER' ELSE 'INVOKER' END,'search_path',p.proconfig,'anon',has_function_privilege('anon',p.oid,'EXECUTE'),'authenticated',has_function_privilege('authenticated',p.oid,'EXECUTE'),'service_role',has_function_privilege('service_role',p.oid,'EXECUTE')) ORDER BY p.oid::regprocedure::text) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND NOT EXISTS(SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.deptype='e')),
 'tables',(SELECT jsonb_agg(jsonb_build_object('table',c.relname,'role',r.role_name,'privilege',v.priv,'allowed',has_table_privilege(r.role_name,c.oid,v.priv)) ORDER BY c.relname,r.role_name,v.priv) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN (VALUES('anon'),('authenticated'),('service_role')) r(role_name) CROSS JOIN (VALUES('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')) v(priv) WHERE n.nspname='public' AND c.relkind='r'),
 'policies',(SELECT jsonb_agg(to_jsonb(p) ORDER BY tablename,policyname) FROM pg_policies p WHERE schemaname='public'))"""
            result = run(['psql', '-X', '-Atq', '-c', query], env=env, capture_output=True, text=True)
            return json.loads(result.stdout)
        audits = {}
        before_signatures = None
        for migration in sorted((ROOT / 'supabase/migrations').glob('*.sql')):
            if migration.name.startswith('007_'):
                before_signatures = signatures()
                audits['001-006'] = privilege_snapshot()
            if migration.name.startswith('009_'):
                audits['001-008'] = privilege_snapshot()
            print('Applying locally:', migration.name, flush=True)
            sql(migration.read_text())
        audits['001-009'] = privilege_snapshot()
        assert audits['001-008']['policies'] == audits['001-009']['policies'], 'Hardening must not change RLS policies'
        audit_path = Path('/tmp/industrython-security-privileges.json')
        audit_path.write_text(json.dumps(audits, indent=2))
        audit_path.chmod(0o600)
        assert before_signatures == signatures(), 'A deployed RPC signature/result shape changed'
        print('Pre/post 007/008/009 RPC argument types and return shapes unchanged.', flush=True)
        sql((ROOT / 'supabase/seed.sql').read_text())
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
        runpy.run_path(str(ROOT / 'scripts/db-recovery.py'))['run_recovery'](env)
        print('Isolated PostgreSQL regressions passed.', flush=True)
    finally:
        if started:
            run(['pg_ctl', '-D', data, '-m', 'immediate', '-w', 'stop'], stdout=subprocess.DEVNULL)
