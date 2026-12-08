"""Two independent PostgreSQL sessions exercise mutations racing on team rows."""
import subprocess

def run_concurrency(env):
    cmd = ['psql', '-X', '-v', 'ON_ERROR_STOP=1', '-Atq']
    def sql(statement):
        result = subprocess.run(cmd, input=statement, text=True, env=env, capture_output=True, timeout=15)
        if result.returncode:
            raise AssertionError(result.stderr)
        return result.stdout.strip()
    def uid(n): return f'10000000-0000-0000-0000-{n:012}'
    def login(n): return f"SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','{uid(n)}',false);"
    def race(first, second, expected_failure=None):
        # First call has completed, but its transaction still holds row locks when second begins.
        a = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env=env)
        a.stdin.write('BEGIN; SET LOCAL statement_timeout=8000; ' + first + '\n\\echo LOCKED\nSELECT pg_sleep(0.3); COMMIT;\n')
        a.stdin.close()
        for line in a.stdout:
            if line.strip() == 'LOCKED': break
        else: raise AssertionError('First concurrent session failed: ' + a.stderr.read())
        b = subprocess.run(cmd, input='SET statement_timeout=8000;' + second, text=True, env=env, capture_output=True, timeout=12)
        a.wait(timeout=12)
        assert a.returncode == 0, a.stderr.read()
        if expected_failure:
            assert b.returncode != 0 and expected_failure in b.stderr, b.stderr
        else: assert b.returncode == 0, b.stderr
        a.stdout.close(); a.stderr.close()
    sql("UPDATE public.event_settings SET registration_enabled=true, registration_opens_at=NULL,registration_closes_at=NULL;")
    for n in range(1, 15):
        sql(f"INSERT INTO auth.users(id,email) VALUES('{uid(n)}','race{n}@mepcoeng.ac.in'); INSERT INTO public.student_profiles(id,email,full_name,roll_number,department_code,section_code,year_of_study) VALUES('{uid(n)}','race{n}@mepcoeng.ac.in','Race Student {n}','25R{n:03}','CSE','A',2);")
    def team(n, name): return sql(login(n) + f"SELECT (public.create_team('{name}')).id;").splitlines()[-1]
    def invite(leader, t, n):
        sql(login(leader) + f"SELECT public.send_team_invitation('{t}','25R{n:03}');")
        return sql(f"SELECT id FROM public.team_invitations WHERE team_id='{t}' AND invited_student_id='{uid(n)}' AND status='pending';")
    t = team(1,'Concurrent disband')
    i = invite(1,t,2)
    race(login(1)+f"SELECT public.disband_draft_team('{t}');",login(2)+f"SELECT public.respond_team_invitation('{i}',true);",'no longer pending')
    assert sql(f"SELECT count(*) FROM public.team_members WHERE team_id='{t}';") == '0'
    # Two competing acceptances for the last slot cannot overfill the team.
    t=team(1,'Concurrent capacity')
    sql(f"INSERT INTO public.team_members(team_id,student_id,role) SELECT '{t}',id,'member' FROM public.student_profiles WHERE id IN ('{uid(2)}','{uid(3)}','{uid(4)}','{uid(5)}');")
    a,b=invite(1,t,6),invite(1,t,7)
    race(login(6)+f"SELECT public.respond_team_invitation('{a}',true);",login(7)+f"SELECT public.respond_team_invitation('{b}',true);",'no longer pending')
    assert sql(f"SELECT count(*) FROM public.team_members WHERE team_id='{t}';") == '6'
    # Concurrent leadership transfers by the previous leader: second must be denied.
    race(login(1)+f"SELECT public.transfer_team_leadership('{t}','{uid(2)}');",login(1)+f"SELECT public.transfer_team_leadership('{t}','{uid(3)}');",'Only the leader')
    assert sql(f"SELECT count(*) FROM public.team_members WHERE team_id='{t}' AND role='leader';") == '1'
    sql(login(2)+f"SELECT public.select_team_problem_statement('{t}',1);")
    # Finalization wins the row lock; member removal must observe registered status.
    race(login(2)+f"SELECT public.submit_final_registration('{t}','Accepted event declaration',true);",login(2)+f"SELECT public.remove_team_member('{t}','{uid(3)}');",'Only the leader')
    # Concurrent repeated finalization emits no extra declarations or confirmation notifications.
    race(login(2)+f"SELECT public.submit_final_registration('{t}','Accepted event declaration',true);",login(2)+f"SELECT public.submit_final_registration('{t}','Accepted event declaration',true);")
    assert sql(f"SELECT count(*) FROM public.registration_declarations WHERE team_id='{t}';") == '1'
    assert sql(f"SELECT count(*) FROM public.notifications WHERE type='registration_completed' AND metadata->>'team_id'='{t}';") == '6'
    # One student racing to accept invitations from two teams retains one membership.
    x,y=team(8,'Concurrent team X'),team(9,'Concurrent team Y')
    a,b=invite(8,x,10),invite(9,y,10)
    race(login(10)+f"SELECT public.respond_team_invitation('{a}',true);",login(10)+f"SELECT public.respond_team_invitation('{b}',true);",'no longer pending')
    assert sql(f"SELECT count(*) FROM public.team_members WHERE student_id='{uid(10)}';") == '1'
    print('Six concurrent two-session scenarios passed.',flush=True)
