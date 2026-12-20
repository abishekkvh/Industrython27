import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastInput {
  variant?: ToastVariant;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

interface ToastItem extends ToastInput {
  id: number;
  variant: ToastVariant;
  actionLabel: string;
}

interface ToastContextValue {
  showToast: (toast: ToastInput) => void;
  showSuccess: (title: string, description?: string, actionLabel?: string) => void;
  showError: (title: string, description?: string, actionLabel?: string) => void;
  showInfo: (title: string, description?: string, actionLabel?: string) => void;
}

const NOOP_TOAST: ToastContextValue = {
  showToast: () => {},
  showSuccess: () => {},
  showError: () => {},
  showInfo: () => {},
};

const ToastContext = createContext<ToastContextValue>(NOOP_TOAST);

function ToastVariantIcon({ variant }: { variant: ToastVariant }) {
  if (variant === 'success') {
    return (
      <span className="toast-icon-badge is-success" aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <path
            d="M12 2.2l2.1 1.4 2.5-.3 1.2 2.2 2.4.8-.1 2.5 1.7 1.8-1.2 2.2.7 2.4-2.1 1.3-.5 2.5-2.5.1-1.5 2-2.4-.7-2 1.5-2-1.5-2.4.7-1.5-2-2.5-.1-.5-2.5-2.1-1.3.7-2.4-1.2-2.2 1.7-1.8-.1-2.5 2.4-.8 1.2-2.2 2.5.3L12 2.2z"
            fill="#22C55E"
          />
          <path
            d="M8.7 12.3l2.2 2.2 4.6-4.8"
            stroke="#FFFFFF"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  if (variant === 'error') {
    return (
      <span className="toast-icon-badge is-error" aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <path
            d="M10.3 3.9L2.2 18a2 2 0 001.7 3h16.2a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"
            fill="#EF4444"
          />
          <path d="M12 9v4.5" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="12" cy="16.8" r="1.2" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }

  return (
    <span className="toast-icon-badge is-info" aria-hidden="true">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="9.5" fill="#2563EB" />
        <path d="M12 10.5v5.5" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="12" cy="7.5" r="1.2" fill="#FFFFFF" />
      </svg>
    </span>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<Map<number, number>>(new Map());

  const dismiss = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const scheduleDismiss = useCallback(
    (id: number, durationMs: number) => {
      const existing = timersRef.current.get(id);
      if (existing !== undefined) {
        window.clearTimeout(existing);
      }
      const timer = window.setTimeout(() => dismiss(id), durationMs);
      timersRef.current.set(id, timer);
    },
    [dismiss]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const showToast = useCallback(
    ({ variant = 'info', title, description, actionLabel, onAction, durationMs }: ToastInput) => {
      const id = nextIdRef.current++;
      const defaultAction = variant === 'error' ? 'Dismiss' : 'Got it!';
      const ttl = durationMs ?? (variant === 'error' ? 6500 : 4500);

      setToasts((prev) => {
        // Avoid stacking duplicate identical active toasts when a user taps repeatedly
        const filtered = prev.filter(
          (item) => !(item.variant === variant && item.title === title && item.description === description)
        );
        return [
          {
            id,
            variant,
            title,
            description,
            actionLabel: actionLabel ?? defaultAction,
            onAction,
          },
          ...filtered,
        ].slice(0, 3);
      });

      scheduleDismiss(id, ttl);
    },
    [scheduleDismiss]
  );

  const showSuccess = useCallback(
    (title: string, description?: string, actionLabel?: string) => {
      showToast({ variant: 'success', title, description, actionLabel });
    },
    [showToast]
  );

  const showError = useCallback(
    (title: string, description?: string, actionLabel?: string) => {
      showToast({ variant: 'error', title, description, actionLabel });
    },
    [showToast]
  );

  const showInfo = useCallback(
    (title: string, description?: string, actionLabel?: string) => {
      showToast({ variant: 'info', title, description, actionLabel });
    },
    [showToast]
  );

  return (
    <ToastContext.Provider value={{ showToast, showSuccess, showError, showInfo }}>
      {children}
      {toasts.length > 0 && (
        <div className="toast-viewport" aria-label="Notifications">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`toast-card is-${t.variant}`}
              role={t.variant === 'error' ? 'alert' : 'status'}
              aria-live={t.variant === 'error' ? 'assertive' : 'polite'}
              onMouseEnter={() => {
                const timer = timersRef.current.get(t.id);
                if (timer !== undefined) {
                  window.clearTimeout(timer);
                  timersRef.current.delete(t.id);
                }
              }}
              onMouseLeave={() => {
                scheduleDismiss(t.id, t.variant === 'error' ? 4000 : 3000);
              }}
            >
              <ToastVariantIcon variant={t.variant} />
              <div className="toast-body">
                <strong className="toast-title">{t.title}</strong>
                {t.description && <p className="toast-description">{t.description}</p>}
              </div>
              <button
                type="button"
                className={`toast-action-btn is-${t.variant}`}
                onClick={() => {
                  t.onAction?.();
                  dismiss(t.id);
                }}
              >
                {t.actionLabel}
              </button>
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}
