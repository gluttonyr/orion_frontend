import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, BriefcaseBusiness, Check, MessagesSquare, Navigation, ShieldAlert, ShoppingBag, Store, Truck, WalletCards, type LucideIcon } from "lucide-react";
import { useNotifications } from "../NotificationsContext";
import { useOrion } from "../OrionContext";
import { followPath, notificationPath } from "../lib/notification-routing";
import type { OrionNotification } from "../lib/notification-service";
import "../notifications.css";

function iconFor(type: string): LucideIcon {
  if (type === "message_new") return MessagesSquare;
  if (type === "admin_report") return ShieldAlert;
  if (type === "admin_store") return Store;
  if (type.includes("mission")) return BriefcaseBusiness;
  if (type.includes("withdrawal")) return WalletCards;
  if (type.startsWith("delivery_")) return Truck;
  return ShoppingBag;
}

export function NotificationIcon({ type }: { type: string }) {
  const Icon = iconFor(type);
  return <span className="notif-icon"><Icon size={18} aria-hidden="true" /></span>;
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
  const go = (item: OrionNotification, path: string) => {
    if (!item.readAt) void markRead(item.id);
    setOpen(false);
    navigate(path);
  };
  const row = (item: OrionNotification) => {
    const follow = followPath(item, items, session.role);
    return <div className={`notif ${item.readAt ? "" : "is-unread"}`} key={item.id}>
      <button type="button" className="notif-main" onClick={() => go(item, notificationPath(item.type, session.role))}>
        <NotificationIcon type={item.type} />
        <span><b>{item.title}</b><span>{item.message}</span><small>{timeAgo(item.createdAt)}</small></span>
        {item.readAt ? null : <span className="notif-new">Nouveau</span>}
      </button>
      {follow ? <button type="button" className="notif-follow" onClick={() => go(item, follow)}><Navigation size={15} /> Suivre la livraison</button> : null}
    </div>;
  };
  const unread = items.filter((item) => !item.readAt);
  const read = items.filter((item) => item.readAt);

  return <div className={`notification-wrap ${className}`} ref={wrapRef}>
    <button type="button" className={`topbar-icon-button ${open ? "is-active" : ""} ${unreadCount ? "has-unread" : ""}`} aria-expanded={open} aria-label={`Notifications${unreadCount ? `, ${unreadCount} non lues` : ""}`} onClick={() => setOpen((current) => !current)}>
      <Bell size={19} strokeWidth={1.75} />
      {unreadCount ? <span key={unreadCount} className="notification-count is-new">{unreadCount > 99 ? "99+" : unreadCount}</span> : null}
    </button>
    {open ? <div className="notification-popover">
      <div className="popover-heading"><span>Notifications</span><button type="button" onClick={() => void markAllRead()} disabled={!unreadCount}><Check size={15} /> Tout marquer comme lu</button></div>
      <div className="notification-scroll">
        {unread.length ? <><h3 className="notif-group">Non lues ({unreadCount})</h3>{unread.map(row)}</> : null}
        {read.length ? <><h3 className="notif-group">Déjà lues</h3>{read.map(row)}</> : null}
        {items.length ? null : <div className="notification-empty">Aucune notification pour le moment.</div>}
      </div>
    </div> : null}
  </div>;
}
