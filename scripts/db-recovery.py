"""Rehearse native logical restoration of synthetic test data, never production."""
from pathlib import Path
import json
import os
import subprocess
import tempfile


def run_recovery(source_env):
    for key in ('PGHOST', 'PGPORT', 'PGUSER', 'PGDATABASE'):
        if not source_env.get(key):
            raise AssertionError('Explicit isolated source environment required')
    if not source_env['PGHOST'].startswith('/tmp/industrython-db-'):
        raise AssertionError('Recovery rehearsal only accepts the disposable test cluster')

    def run(args, env, **kwargs):
        return subprocess.run(args, env=env, check=True, **kwargs)

    def query(env, statement):
        return run(['psql', '-X', '-Atq', '-v', 'ON_ERROR_STOP=1', '-c', statement], env,
                   capture_output=True, text=True).stdout.strip()

    def snapshot(env):
        metadata = query(env, """
SELECT jsonb_build_object(
 'functions',(SELECT jsonb_agg(jsonb_build_array(n.nspname,p.proname,pg_get_function_identity_arguments(p.oid),pg_get_functiondef(p.oid),p.proacl::text,pg_get_userbyid(p.proowner)) ORDER BY n.nspname,p.proname,p.oid::regprocedure::text) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','industrython_private','auth') AND NOT EXISTS(SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.deptype='e')),
 'policies',(SELECT jsonb_agg(to_jsonb(p) ORDER BY schemaname,tablename,policyname) FROM pg_policies p WHERE schemaname='public'),
 'tables',(SELECT jsonb_agg(jsonb_build_array(n.nspname,c.relname,c.relrowsecurity,c.relacl::text,pg_get_userbyid(c.relowner)) ORDER BY n.nspname,c.relname) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','industrython_private','auth') AND c.relkind IN ('r','S')),
 'constraints',(SELECT jsonb_agg(jsonb_build_array(c.conrelid::regclass::text,c.conname,pg_get_constraintdef(c.oid),c.convalidated) ORDER BY c.conrelid::regclass::text,c.conname) FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname IN ('public','auth')),
 'triggers',(SELECT jsonb_agg(pg_get_triggerdef(t.oid) ORDER BY t.tgrelid::regclass::text,t.tgname) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','auth') AND NOT t.tgisinternal),
 'realtime',(SELECT jsonb_agg(to_jsonb(p) ORDER BY schemaname,tablename) FROM pg_publication_tables p),
 'defaults',(SELECT jsonb_agg(jsonb_build_array(pg_get_userbyid(d.defaclrole),n.nspname,d.defaclobjtype,d.defaclacl::text) ORDER BY pg_get_userbyid(d.defaclrole),n.nspname,d.defaclobjtype) FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace),
 'roles',(SELECT jsonb_agg(jsonb_build_array(rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolreplication,rolbypassrls) ORDER BY rolname) FROM pg_roles WHERE rolname IN ('postgres','anon','authenticated','service_role','supabase_admin')))
""")
        tables = query(env, "SELECT schemaname||'.'||tablename FROM pg_tables WHERE schemaname IN ('public','auth','industrython_private') ORDER BY schemaname,tablename").splitlines()
        data = {table: query(env, "SELECT count(*)::text||':'||coalesce(md5(string_agg(v,',' ORDER BY v)),'empty') FROM (SELECT to_jsonb(t)::text v FROM " + table + " t) r") for table in tables}
        return {'metadata': json.loads(metadata), 'data': data}

    with tempfile.TemporaryDirectory(prefix='industrython-restore-', dir='/tmp') as temp:
        os.chmod(temp, 0o700)
        source_snapshot = snapshot(source_env)
        archive = str(Path(temp) / 'synthetic.dump')
        run(['pg_dump', '--format=custom', '--file', archive], source_env, capture_output=True)
        roles = run(['pg_dumpall', '--roles-only', '--no-role-passwords'], source_env, capture_output=True, text=True).stdout
        target_env = {**os.environ, 'PGHOST': temp, 'PGPORT': '55440', 'PGUSER': 'recovery_owner', 'PGDATABASE': 'postgres'}
        data = str(Path(temp) / 'data')
        run(['initdb', '-U', 'recovery_owner', '-D', data, '--auth=trust', '--no-locale', '-E', 'UTF8'], target_env, stdout=subprocess.DEVNULL)
        started = False
        try:
            run(['pg_ctl', '-D', data, '-l', str(Path(temp) / 'server.log'), '-o', f"-k {temp} -p 55440 -c listen_addresses='' -c wal_level=logical", '-w', 'start'], target_env, stdout=subprocess.DEVNULL)
            started = True
            run(['psql', '-X', '-q', '-v', 'ON_ERROR_STOP=1'], target_env, input=roles, text=True, capture_output=True)
            run(['pg_restore', '--exit-on-error', '--dbname=postgres', archive], target_env, capture_output=True)
            restored_snapshot = snapshot(target_env)
            assert source_snapshot == restored_snapshot, 'Restored synthetic data/catalog/ACLs differ'
            # Execute a real authenticated RPC against the restored functions, roles and data.
            result = query(target_env, "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false); SELECT public.is_team_leader((SELECT team_id FROM public.team_members WHERE student_id=auth.uid()));")
            assert result.splitlines()[-1] == 't', 'Restored authenticated leader permission failed'
            print('Synthetic logical restore passed: row fingerprints, Auth fixture, roles/grants, functions, constraints, RLS, triggers, defaults and Realtime publication; authenticated RPC executed.', flush=True)
        finally:
            if started:
                run(['pg_ctl', '-D', data, '-m', 'immediate', '-w', 'stop'], target_env, stdout=subprocess.DEVNULL)
