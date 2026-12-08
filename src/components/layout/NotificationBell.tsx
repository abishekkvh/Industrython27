import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { formatISTDateTime, formatRelativeTime, getErrorMessage } from '../../lib/format';
import { respondTeamInvitation } from '../../services/api';
import type { AppNotification, NotificationType } from '../../types/database';

function getNotificationMeta(type: NotificationType): { icon: string; toneClass: string } {
  switch (type) {
    case 'invitation_received':
      return { icon: '✉️', toneClass: 'tone-blue' };
    case 'invitation_accepted':
      return { icon: '🤝', toneClass: 'tone-green' };
    case 'invitation_declined':
      return { icon: '✕', toneClass: 'tone-amber' };
    case 'invitation_cancelled':
      return { icon: '⊘', toneClass: 'tone-slate' };
    case 'membership_removed':
      return { icon: '👤', toneClass: 'tone-red' };
    case 'registration_completed':
      return { icon: '🎉', toneClass: 'tone-green' };
    case 'change_request_submitted':
      return { icon: '📝', toneClass: 'tone-blue' };
    case 'change_request_reviewed':
      return { icon: '✓', toneClass: 'tone-gold' };
  }
}

export function NotificationBell() {
  const {
    notifications,
    unreadCount,
    incomingInvitations,
    markNotificationRead,
    markAllNotificationsRead,
    refreshUserState,
  } = useAuth();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleRespondFromNotif = async (
    notif: AppNotification,
    invitationId: string,
    accept: boolean
  ) => {
    setActionError(null);
    setBusyId(notif.id);
    try {
      await respondTeamInvitation(invitationId, accept);
      if (!notif.is_read) {
        await markNotificationRead(notif.id);
      }
      await refreshUserState();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Unable to respond to invitation.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenNotif = async (notif: AppNotification) => {
    if (!notif.is_read) {
      void markNotificationRead(notif.id);
    }
    if (notif.action_url) {
      setOpen(false);
      navigate(notif.action_url);
    }
  };

  return (
    <div className="notif-wrap" ref={containerRef}>
      <button
        type="button"
        className="notif-bell-btn"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="notif-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
        )}
      </button>

      {open && (
        <div className="notif-panel" role="dialog" aria-label="Notifications">
          <div className="notif-panel-head">
            <div>
              <strong>Notifications</strong>
              <span>{unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}</span>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                className="notif-mark-all-btn"
                onClick={() => void markAllNotificationsRead()}
              >
                Mark all read
              </button>
            )}
          </div>

          {actionError && (
            <div className="alert-banner alert-error" style={{ margin: '0.65rem 0.85rem 0' }}>
              {actionError}
            </div>
          )}

          <div className="notif-list">
            {notifications.length === 0 ? (
              <div className="notif-empty">
                <strong>No notifications yet</strong>
                <span>Team invitations, confirmations, and admin updates will appear here.</span>
              </div>
            ) : (
              notifications.map((notif) => {
                const { icon, toneClass } = getNotificationMeta(notif.type);
                const invitationId =
                  typeof notif.metadata?.invitation_id === 'string'
                    ? notif.metadata.invitation_id
                    : null;
                const isPendingInvite =
                  notif.type === 'invitation_received' &&
                  Boolean(invitationId) &&
                  incomingInvitations.some(
                    (inv) => inv.id === invitationId && inv.status === 'pending'
                  );

                return (
                  <div
                    key={notif.id}
                    className={`notif-item${notif.is_read ? '' : ' is-unread'}`}
                  >
                    <span className={`notif-icon ${toneClass}`} aria-hidden="true">
                      {icon}
                    </span>

                    <div className="notif-body">
                      <div className="notif-title-row">
                        <strong>{notif.title}</strong>
                        {!notif.is_read && <span className="notif-unread-dot" aria-label="Unread" />}
                      </div>
                      <p>{notif.message}</p>
                      <span className="notif-time" title={formatISTDateTime(notif.created_at)}>
                        {formatRelativeTime(notif.created_at)}
                      </span>

                      <div className="notif-actions">
                        {isPendingInvite && invitationId && (
                          <>
                            <button
                              type="button"
                              className="btn-primary-blue notif-mini-btn"
                              disabled={busyId === notif.id}
                              onClick={() => void handleRespondFromNotif(notif, invitationId, true)}
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              className="btn-danger-soft notif-mini-btn"
                              disabled={busyId === notif.id}
                              onClick={() => void handleRespondFromNotif(notif, invitationId, false)}
                            >
                              Decline
                            </button>
                          </>
                        )}
                        {notif.action_url && (
                          <button
                            type="button"
                            className="btn-soft notif-mini-btn"
                            onClick={() => void handleOpenNotif(notif)}
                          >
                            Open
                          </button>
                        )}
                        {!notif.is_read && (
                          <button
                            type="button"
                            className="notif-read-link"
                            onClick={() => void markNotificationRead(notif.id)}
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
