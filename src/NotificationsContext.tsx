import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getNotifications, markAllNotificationsRead, markNotificationRead, type NotificationList, type OrionNotification } from "./lib/notification-service";
import { useOrion } from "./OrionContext";

const REFRESH_MS = 30_000;
const EMPTY: NotificationList = { items: [], unreadCount: 0, unreadByType: {} };

type NotificationsValue = {
  items: OrionNotification[];
  unreadCount: number;
  unreadByType: Record<string, number>;
  /** Vrai dès la première réponse du serveur. */
  loaded: boolean;
  error: boolean;
  markRead: (id: number) => Promise<void>;
  markAllRead: (types?: string[]) => Promise<void>;
};

const NotificationsContext = createContext<NotificationsValue | null>(null);

/** Une seule relecture toutes les 30 s, partagée par la cloche, les chiffres du menu et la page Notifications. */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { session } = useOrion();
  const token = session?.token;
  const [list, setList] = useState<NotificationList>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  // Numéro d'ordre : une réponse partie avant une lecture (ou avant un changement de compte) ne l'écrase pas.
  const latest = useRef(0);

  const run = useCallback(async (request: () => Promise<NotificationList>) => {
    const id = ++latest.current;
    try {
      const result = await request();
      if (id !== latest.current) return;
      setList(result);
      setLoaded(true);
      setError(false);
    } catch {
      // On garde ce qui est affiché : la prochaine relecture corrigera.
      if (id === latest.current) setError(true);
    }
  }, []);

  useEffect(() => {
    latest.current += 1;
    setList(EMPTY);
    setLoaded(false);
    setError(false);
    if (!token) return;
    const refresh = () => { if (document.visibilityState === "visible") void run(() => getNotifications(token)); };
    void run(() => getNotifications(token));
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [token, run]);

  const markRead = useCallback(async (id: number) => { if (token) await run(() => markNotificationRead(id, token)); }, [token, run]);
  const markAllRead = useCallback(async (types?: string[]) => { if (token) await run(() => markAllNotificationsRead(token, types)); }, [token, run]);

  const value = useMemo<NotificationsValue>(() => ({
    items: list.items, unreadCount: list.unreadCount, unreadByType: list.unreadByType ?? {}, loaded, error, markRead, markAllRead,
  }), [list, loaded, error, markRead, markAllRead]);
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsValue {
  const value = useContext(NotificationsContext);
  if (!value) throw new Error("useNotifications doit être utilisé dans NotificationsProvider.");
  return value;
}
