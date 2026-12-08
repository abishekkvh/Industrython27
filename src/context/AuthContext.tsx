import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { isAllowedMepcoEmail } from '../lib/validation';
import {
  checkIsAdmin,
  fetchEventSettings,
  fetchMyNotifications,
  fetchMyProfile,
  fetchMyTeamBundle,
  markAllNotificationsRead as apiMarkAllRead,
  markNotificationRead as apiMarkRead,
  signOutUser,
} from '../services/api';
import type {
  AppNotification,
  ChangeRequest,
  EventSettings,
  StudentProfile,
  Team,
  TeamInvitationView,
  TeamMemberView,
} from '../types/database';

interface AuthContextValue {
  loading: boolean;
  authError: string | null;
  clearAuthError: () => void;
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
  notifications: AppNotification[];
  unreadCount: number;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  refreshUserState: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [eventSettings, setEventSettings] = useState<EventSettings | null>(null);
  const [team, setTeam] = useState<Team | null>(null);
  const [members, setMembers] = useState<TeamMemberView[]>([]);
  const [teamInvitations, setTeamInvitations] = useState<TeamInvitationView[]>([]);
  const [incomingInvitations, setIncomingInvitations] = useState<TeamInvitationView[]>([]);
  const [changeRequests, setChangeRequests] = useState<ChangeRequest[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const resetUserBoundState = useCallback(() => {
    setProfile(null);
    setIsAdmin(false);
    setTeam(null);
    setMembers([]);
    setTeamInvitations([]);
    setIncomingInvitations([]);
    setChangeRequests([]);
    setNotifications([]);
  }, []);

  const hydrateForUser = useCallback(
    async (activeSession: Session | null) => {
      const settings = await fetchEventSettings();
      setEventSettings(settings);

      if (!activeSession?.user) {
        resetUserBoundState();
        return;
      }

      const userEmail = activeSession.user.email ?? '';
      if (!isAllowedMepcoEmail(userEmail)) {
        await signOutUser();
        setSession(null);
        resetUserBoundState();
        setAuthError(
          'Only official @mepcoeng.ac.in Google accounts are permitted. Your session was cleared — please sign in with your Mepco college Google account.'
        );
        return;
      }

      setAuthError(null);
      const uid = activeSession.user.id;
      const [myProfile, adminFlag, bundle, myNotifications] = await Promise.all([
        fetchMyProfile(uid),
        checkIsAdmin(uid),
        fetchMyTeamBundle(uid),
        fetchMyNotifications(uid),
      ]);

      setProfile(myProfile);
      setIsAdmin(adminFlag);
      setTeam(bundle.team);
      setMembers(bundle.members);
      setTeamInvitations(bundle.teamInvitations);
      setIncomingInvitations(bundle.incomingInvitations);
      setChangeRequests(bundle.changeRequests);
      setNotifications(myNotifications);
    },
    [resetUserBoundState]
  );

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

    void init();

    if (!supabase) {
      return () => {
        mounted = false;
      };
    }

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

  // Realtime subscription for persistent in-app notifications
  const activeUserId = session?.user?.id ?? null;
  useEffect(() => {
    if (!supabase || !activeUserId) return;

    const channel = supabase
      .channel(`notifications:${activeUserId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_id=eq.${activeUserId}`,
        },
        (payload) => {
          const incoming = payload.new as AppNotification;
          setNotifications((prev) => {
            if (prev.some((n) => n.id === incoming.id)) return prev;
            return [incoming, ...prev].slice(0, 50);
          });
          // Refresh team bundle when team/invitation notifications arrive
          if (
            incoming.type === 'invitation_received' ||
            incoming.type === 'invitation_accepted' ||
            incoming.type === 'invitation_declined' ||
            incoming.type === 'invitation_cancelled' ||
            incoming.type === 'membership_removed' ||
            incoming.type === 'registration_completed' ||
            incoming.type === 'change_request_reviewed'
          ) {
            void refreshUserState();
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_id=eq.${activeUserId}`,
        },
        (payload) => {
          const updated = payload.new as AppNotification;
          setNotifications((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
        }
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [activeUserId, refreshUserState]);

  // Realtime subscription for team roster & invitation changes
  const activeTeamId = team?.id ?? null;
  useEffect(() => {
    if (!supabase || !activeUserId) return;

    const teamChannel = supabase.channel(`team-sync:${activeUserId}`);

    if (activeTeamId) {
      teamChannel
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'team_members', filter: `team_id=eq.${activeTeamId}` },
          () => {
            void refreshUserState();
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'team_invitations', filter: `team_id=eq.${activeTeamId}` },
          () => {
            void refreshUserState();
          }
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'teams', filter: `id=eq.${activeTeamId}` },
          () => {
            void refreshUserState();
          }
        );
    } else {
      teamChannel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'team_invitations', filter: `invited_student_id=eq.${activeUserId}` },
        () => {
          void refreshUserState();
        }
      );
    }

    teamChannel.subscribe();

    return () => {
      void supabase?.removeChannel(teamChannel);
    };
  }, [activeUserId, activeTeamId, refreshUserState]);

  const markNotificationRead = useCallback(async (notificationId: string) => {
    setNotifications((prev) =>
      prev.map((n) =>
        n.id === notificationId ? { ...n, is_read: true, read_at: n.read_at ?? new Date().toISOString() } : n
      )
    );
    await apiMarkRead(notificationId);
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    const now = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true, read_at: n.read_at ?? now })));
    await apiMarkAllRead();
  }, []);

  const logout = useCallback(async () => {
    await signOutUser();
    setSession(null);
    setAuthError(null);
    resetUserBoundState();
  }, [resetUserBoundState]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <AuthContext.Provider
      value={{
        loading,
        authError,
        clearAuthError,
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
        notifications,
        unreadCount,
        markNotificationRead,
        markAllNotificationsRead,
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
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
