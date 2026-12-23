import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, BriefcaseBusiness, Check, MessagesSquare, ShieldAlert, ShoppingBag, Store, Truck, WalletCards, type LucideIcon } from "lucide-react";
import { useNotifications } from "../NotificationsContext";
import { useOrion } from "../OrionContext";
import { notificationPath } from "../lib/notification-routing";
import type { OrionNotification } from "../lib/notification-service";

function iconFor(type: string): LucideIcon {
  if (type === "message_new") return MessagesSquare;
  if (type === "admin_report") return ShieldAlert;
  if (type === "admin_store") return Store;
  if (type.includes("mission")) return BriefcaseBusiness;
  if (type.includes("withdrawal")) return WalletCards;
  if (type.startsWith("delivery_")) return Truck;
  return ShoppingBag;
}

function timeAgo(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Récemment";
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return "À l’instant";
  if (minutes < 60) return `Il y a ${minutes} min`;
  if (minutes < 1440) return `Il y a ${Math.floor(minutes / 60)} h`;
  return date.toLocaleDateString("fr-FR");
}

/** Cloche de notifications, la même dans tous les espaces (site public, client, commerçant, admin, livraison). */
export function NotificationBell({ className = "" }: { className?: string }) {
  const { session } = useOrion();
  const navigate = useNavigate();
  const { items, unreadCount, markRead, markAllRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !wrapRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  if (!session) return null;
  const openItem = (item: OrionNotification) => {
    if (!item.readAt) void markRead(item.id);
    setOpen(false);
    navigate(notificationPath(item.type, session.role));
  };

  return <div className={`notification-wrap ${className}`} ref={wrapRef}>
    <button type="button" className={`topbar-icon-button ${open ? "is-active" : ""}`} aria-expanded={open} aria-label={`Notifications${unreadCount ? `, ${unreadCount} non lues` : ""}`} onClick={() => setOpen((current) => !current)}>
      <Bell size={19} strokeWidth={1.75} />
      {unreadCount ? <span className="notification-count">{unreadCount > 99 ? "99+" : unreadCount}</span> : null}
    </button>
    {open ? <div className="notification-popover">
      <div className="popover-heading"><span>Notifications {unreadCount ? `(${unreadCount})` : ""}</span><button type="button" onClick={() => void markAllRead()} disabled={!unreadCount}><Check size={15} /> Tout lire</button></div>
      <div className="notification-scroll">{items.length ? items.map((item) => {
        const Icon = iconFor(item.type);
        return <button type="button" className={`notification-item ${item.readAt ? "is-read" : ""}`} key={item.id} onClick={() => openItem(item)}><span className="notification-symbol symbol-coral"><Icon size={15} /></span><span><p>{item.title}</p><span>{item.message}</span><span>{timeAgo(item.createdAt)}</span></span></button>;
      }) : <div className="notification-empty">Aucune notification pour le moment.</div>}</div>
    </div> : null}
  </div>;
}
