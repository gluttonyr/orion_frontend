import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { X } from "lucide-react";
import { useNotifications } from "../NotificationsContext";
import { useOrion } from "../OrionContext";
import { followPath, notificationPath } from "../lib/notification-routing";
import { NotificationIcon } from "./NotificationBell";
import "../notifications.css";

/** Annonce à l'écran une notification qui vient d'arriver, pour ne pas dépendre du seul chiffre de la cloche. */
export function NotificationToasts() {
  const { session } = useOrion();
  const { items, loaded, markRead } = useNotifications();
  const navigate = useNavigate();
  const role = session?.role;
  /** Dernière notification déjà connue ; null tant que la première liste n'est pas arrivée. */
  const seen = useRef<number | null>(null);

  useEffect(() => {
    // Autre compte ou liste pas encore reçue : rien de ce qui s'y trouve déjà n'est annoncé.
    if (!loaded || !role) { seen.current = null; return; }
    const newest = items.reduce((max, item) => Math.max(max, item.id), 0);
    const known = seen.current;
    seen.current = Math.max(known ?? 0, newest);
    if (known === null) return;
    // Une seule annonce à la fois : la plus récente. Les autres restent dans la cloche.
    const item = items.filter((entry) => entry.id > known && !entry.readAt).sort((a, b) => b.id - a.id)[0];
    if (!item || (item.type === "message_new" && window.location.pathname.startsWith("/dashboard/messages"))) return;
    const follow = followPath(item, items, role);
    toast.custom((id) => <div className="notif-toast">
      <NotificationIcon type={item.type} />
      <div><strong>{item.title}</strong><p>{item.message}</p>
        <button type="button" className="notif-follow" onClick={() => { toast.dismiss(id); void markRead(item.id); navigate(follow ?? notificationPath(item.type, role)); }}>{follow ? "Suivre la livraison" : "Voir"}</button></div>
      <button type="button" className="notif-close" aria-label="Fermer" onClick={() => toast.dismiss(id)}><X size={16} /></button>
    </div>, { duration: 10_000 });
  }, [items, loaded, role, markRead, navigate]);
  return null;
}
