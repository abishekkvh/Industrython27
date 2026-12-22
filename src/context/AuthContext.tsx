import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getErrorMessage } from '../lib/format';
import { getCachedEventSettings, setCachedEventSettings } from '../lib/referenceCache';
import { useToast } from './ToastContext';
import { supabase } from '../lib/supabase';
import { isAllowedMepcoEmail } from '../lib/validation';
import * as api from '../services/api';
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
  AdminProfile,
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
  stateError: string | null;
  clearAuthError: () => void;
  session: Session | null;
  user: User | null;
  profile: StudentProfile | null;
  isAdmin: boolean;
  adminProfile?: AdminProfile | null;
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

const SESSION_REFRESH_BUFFER_MS = 60_000;

function isJwtExpiredError(error: unknown): boolean {
  const msg = getErrorMessage(error, '').toLowerCase();
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code ?? '').toLowerCase()
      : '';
  return (
    code === 'pgrst301' ||
    msg.includes('jwt expired') ||
    msg.includes('invalid jwt') ||
    msg.includes('token is expired')
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [stateError, setStateError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminProfile, setAdminProfile] = useState<AdminProfile | null>(null);
  const [eventSettings, setEventSettings] = useState<EventSettings | null>(() =>
    getCachedEventSettings()
  );
  const [team, setTeam] = useState<Team | null>(null);
  const [members, setMembers] = useState<TeamMemberView[]>([]);
  const [teamInvitations, setTeamInvitations] = useState<TeamInvitationView[]>([]);
  const [incomingInvitations, setIncomingInvitations] = useState<TeamInvitationView[]>([]);
  const [changeRequests, setChangeRequests] = useState<ChangeRequest[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const hydrationVersion = useRef(0);
  const hydratedUserId = useRef<string | null | undefined>(undefined);
  const initAccessTokenRef = useRef<string | null>(null);
  const realtimeRefreshTimerRef = useRef<number | null>(null);

  const { showError } = useToast();
  const clearAuthError = useCallback(() => setAuthError(null), []);

  const resetUserBoundState = useCallback(() => {
    setProfile(null);
    setIsAdmin(false);
    setAdminProfile(null);
    setTeam(null);
    setMembers([]);
    setTeamInvitations([]);
    setIncomingInvitations([]);
    setChangeRequests([]);
    setNotifications([]);
  }, []);

  const clearExpiredSession = useCallback(async () => {
    await Promise.resolve(signOutUser()).catch(() => {});
    hydratedUserId.current = null;
    setSession(null);
    resetUserBoundState();
    setStateError(null);
    setAuthError('Your session expired. Please sign in again.');
    showError('Session Expired', 'Your session expired. Please sign in again.');
    setLoading(false);
  }, [resetUserBoundState, showError]);

  const resolveActiveSession = useCallback(async (): Promise<Session | null> => {
    if (!supabase) return null;
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      if (isJwtExpiredError(error)) {
        await clearExpiredSession();
        return null;
      }
      throw error;
    }

    const current = data.session;
    const expiresAtMs = typeof current?.expires_at === 'number' ? current.expires_at * 1000 : null;
    const needsRefresh = Boolean(
      current &&
        expiresAtMs !== null &&
        expiresAtMs <= Date.now() + SESSION_REFRESH_BUFFER_MS &&
        typeof supabase.auth.refreshSession === 'function'
    );

    if (!needsRefresh) return current;

    const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
    if (refreshError || !refreshed.session) {
      await clearExpiredSession();
      return null;
    }
    return refreshed.session;
  }, [clearExpiredSession]);

  const hydrateForUser = useCallback(
    async (activeSession: Session | null, allowJwtRetry = true) => {
      const version = ++hydrationVersion.current;
      try {
        if (!activeSession?.user) {
          const settings = await fetchEventSettings();
          if (version !== hydrationVersion.current) return;
          resetUserBoundState();
          hydratedUserId.current = null;
          setEventSettings(settings);
          setCachedEventSettings(settings);
          setStateError(null);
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
        const bootstrapFn =
          'fetchMyWorkspaceBootstrap' in api && typeof api.fetchMyWorkspaceBootstrap === 'function'
            ? api.fetchMyWorkspaceBootstrap
            : null;

        let settings: EventSettings | null;
        let myProfile: StudentProfile | null;
        let adminFlag: boolean;
        let adminProfileValue: AdminProfile | null = null;
        let teamValue: Team | null;
        let membersValue: TeamMemberView[];
        let teamInvitationsValue: TeamInvitationView[];
        let incomingInvitationsValue: TeamInvitationView[];
        let changeRequestsValue: ChangeRequest[];
        let myNotifications: AppNotification[];

        if (bootstrapFn) {
          const boot = await bootstrapFn(uid);
          settings = boot.settings;
          myProfile = boot.profile;
          adminFlag = boot.isAdmin;
          adminProfileValue = boot.adminProfile ?? null;
          teamValue = boot.team;
          membersValue = boot.members;
          teamInvitationsValue = boot.teamInvitations;
          incomingInvitationsValue = boot.incomingInvitations;
          changeRequestsValue = boot.changeRequests;
          myNotifications = boot.notifications;
        } else {
          const [fetchedSettings, fetchedProfile, fetchedAdmin, bundle, fetchedNotifications] =
            await Promise.all([
              fetchEventSettings(),
              fetchMyProfile(uid),
              checkIsAdmin(uid),
              fetchMyTeamBundle(uid),
              fetchMyNotifications(uid),
            ]);
          settings = fetchedSettings;
          myProfile = fetchedProfile;
          adminFlag = fetchedAdmin;
          adminProfileValue = null;
          teamValue = bundle.team;
          membersValue = bundle.members;
          teamInvitationsValue = bundle.teamInvitations;
          incomingInvitationsValue = bundle.incomingInvitations;
          changeRequestsValue = bundle.changeRequests;
          myNotifications = fetchedNotifications;
        }

        if (version !== hydrationVersion.current) return;
        hydratedUserId.current = uid;
        setEventSettings(settings);
        setCachedEventSettings(settings);
        setProfile(myProfile);
        setIsAdmin(adminFlag);
        setAdminProfile(adminProfileValue);
        setTeam(teamValue);
        setMembers(membersValue);
        setTeamInvitations(teamInvitationsValue);
        setIncomingInvitations(incomingInvitationsValue);
        setChangeRequests(changeRequestsValue);
        setNotifications(myNotifications);
        setStateError(null);
      } catch (error) {
        if (
          allowJwtRetry &&
          activeSession &&
          isJwtExpiredError(error) &&
          typeof supabase?.auth?.refreshSession === 'function'
        ) {
          const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
          if (version !== hydrationVersion.current) return;
          if (!refreshError && refreshed.session) {
            setSession(refreshed.session);
            await hydrateForUser(refreshed.session, false);
            return;
          }
          await clearExpiredSession();
          return;
        }

        if (activeSession && isJwtExpiredError(error)) {
          if (version === hydrationVersion.current) await clearExpiredSession();
          return;
        }

        if (version === hydrationVersion.current) setStateError(getErrorMessage(error, 'Unable to load your workspace. Please retry.'));
        throw error;
      } finally {
        if (version === hydrationVersion.current) setLoading(false);
      }
    },
    [clearExpiredSession, resetUserBoundState]
  );

  const refreshUserState = useCallback(async () => {
    if (!supabase) {
      await hydrateForUser(null);
      return;
    }
    const activeSession = await resolveActiveSession().catch((error) => {
      setStateError(getErrorMessage(error, 'Unable to load session.'));
      throw error;
    });
    setSession(activeSession);
    await hydrateForUser(activeSession);
  }, [hydrateForUser, resolveActiveSession]);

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

      const activeSession = await resolveActiveSession().catch((error) => {
        setStateError(getErrorMessage(error, 'Unable to load session.'));
        throw error;
      });
      if (!mounted) return;
      initAccessTokenRef.current = activeSession?.access_token ?? null;
      setSession(activeSession);
      // Hydration owns its error/loading state, including superseded requests.
      await hydrateForUser(activeSession).catch(() => {});
    };

    void init().catch((error) => {
      if (mounted) {
        setStateError(getErrorMessage(error, 'Unable to load your workspace.'));
        setLoading(false);
      }
    });

    if (!supabase) {
      return () => {
        mounted = false;
      };
    }

    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      // Skip duplicate INITIAL_SESSION hydration when init() already handled the exact access token.
      if (
        event === 'INITIAL_SESSION' &&
        nextSession?.access_token &&
        nextSession.access_token === initAccessTokenRef.current
      ) {
        initAccessTokenRef.current = null;
        return;
      }
      // Same-user token/session events refresh data without unmounting open dialogs.
      if ((nextSession?.user.id ?? null) !== hydratedUserId.current) setLoading(true);
      setSession(nextSession);
      void hydrateForUser(nextSession).catch(() => {});
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [hydrateForUser, resolveActiveSession]);

  const scheduleRealtimeRefresh = useCallback(() => {
    if (realtimeRefreshTimerRef.current !== null) {
      window.clearTimeout(realtimeRefreshTimerRef.current);
    }
    realtimeRefreshTimerRef.current = window.setTimeout(() => {
      realtimeRefreshTimerRef.current = null;
      void refreshUserState().catch(() => {});
    }, 60);
  }, [refreshUserState]);

  useEffect(() => {
    return () => {
      if (realtimeRefreshTimerRef.current !== null) {
        window.clearTimeout(realtimeRefreshTimerRef.current);
      }
    };
  }, []);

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
            scheduleRealtimeRefresh();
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
  }, [activeUserId, scheduleRealtimeRefresh]);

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
            scheduleRealtimeRefresh();
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'team_invitations', filter: `team_id=eq.${activeTeamId}` },
          () => {
            scheduleRealtimeRefresh();
          }
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'teams', filter: `id=eq.${activeTeamId}` },
          () => {
            scheduleRealtimeRefresh();
          }
        );
    } else {
      teamChannel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'team_invitations', filter: `invited_student_id=eq.${activeUserId}` },
        () => {
          scheduleRealtimeRefresh();
        }
      );
    }

    teamChannel.subscribe();

    return () => {
      void supabase?.removeChannel(teamChannel);
    };
  }, [activeUserId, activeTeamId, scheduleRealtimeRefresh]);

  // Notification refresh handles removed users whose old team rows become invisible under RLS.
  // Focus and periodic refresh recover missed events after reconnects or suspended tabs.
  useEffect(() => {
    if (!activeUserId) return;
    const refresh = () => { void refreshUserState().catch(() => {}); };
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(onVisible, 30000);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, [activeUserId, refreshUserState]);

  const markNotificationRead = useCallback(async (notificationId: string) => {
    await apiMarkRead(notificationId);
    setNotifications((prev) =>
      prev.map((n) =>
        n.id === notificationId ? { ...n, is_read: true, read_at: n.read_at ?? new Date().toISOString() } : n
      )
    );
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    await apiMarkAllRead();
    const now = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true, read_at: n.read_at ?? now })));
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
        stateError,
        clearAuthError,
        session,
        user: session?.user ?? null,
        profile,
        isAdmin,
        adminProfile,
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
