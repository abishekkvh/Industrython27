import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import {
  checkIsAdmin,
  fetchEventSettings,
  fetchMyProfile,
  fetchMyTeamBundle,
  signOutUser,
} from '../services/api';
import type {
  ChangeRequest,
  EventSettings,
  StudentProfile,
  Team,
  TeamInvitationView,
  TeamMemberView,
} from '../types/database';

interface AuthContextValue {
  loading: boolean;
  session: Session | null;
  user: User | null;
  profile: StudentProfile | null;
  isAdmin: boolean;
  eventSettings: EventSettings | null;
  team: Team | null;
  members: TeamMemberView[];
  teamInvitations: TeamInvitationView[];
  incomingInvitations: TeamInvitationView[];
  changeRequests: ChangeRequest[];
  refreshUserState: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [eventSettings, setEventSettings] = useState<EventSettings | null>(null);
  const [team, setTeam] = useState<Team | null>(null);
  const [members, setMembers] = useState<TeamMemberView[]>([]);
  const [teamInvitations, setTeamInvitations] = useState<TeamInvitationView[]>([]);
  const [incomingInvitations, setIncomingInvitations] = useState<TeamInvitationView[]>([]);
  const [changeRequests, setChangeRequests] = useState<ChangeRequest[]>([]);

  const hydrateForUser = useCallback(async (activeSession: Session | null) => {
    const settings = await fetchEventSettings();
    setEventSettings(settings);

    if (!activeSession?.user) {
      setProfile(null);
      setIsAdmin(false);
      setTeam(null);
      setMembers([]);
      setTeamInvitations([]);
      setIncomingInvitations([]);
      setChangeRequests([]);
      return;
    }

    const uid = activeSession.user.id;
    const [myProfile, adminFlag, bundle] = await Promise.all([
      fetchMyProfile(uid),
      checkIsAdmin(uid),
      fetchMyTeamBundle(uid),
    ]);

    setProfile(myProfile);
    setIsAdmin(adminFlag);
    setTeam(bundle.team);
    setMembers(bundle.members);
    setTeamInvitations(bundle.teamInvitations);
    setIncomingInvitations(bundle.incomingInvitations);
    setChangeRequests(bundle.changeRequests);
  }, []);

  const refreshUserState = useCallback(async () => {
    if (!supabase) {
      await hydrateForUser(null);
      return;
    }
    const { data } = await supabase.auth.getSession();
    setSession(data.session);
    await hydrateForUser(data.session);
  }, [hydrateForUser]);

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      if (!supabase) {
        const settings = await fetchEventSettings();
        if (mounted) {
          setEventSettings(settings);
          setLoading(false);
        }
        return;
      }

      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      setSession(data.session);
      await hydrateForUser(data.session);
      if (mounted) setLoading(false);
    };

    init();

    if (!supabase) return () => { mounted = false; };

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      hydrateForUser(nextSession).finally(() => {
        if (mounted) setLoading(false);
      });
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [hydrateForUser]);

  const logout = useCallback(async () => {
    await signOutUser();
    setSession(null);
    await hydrateForUser(null);
  }, [hydrateForUser]);

  return (
    <AuthContext.Provider
      value={{
        loading,
        session,
        user: session?.user ?? null,
        profile,
        isAdmin,
        eventSettings,
        team,
        members,
        teamInvitations,
        incomingInvitations,
        changeRequests,
        refreshUserState,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
