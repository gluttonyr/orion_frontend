import type { UserRole } from "../OrionContext";

/**
 * Types de notification rattachés à chaque entrée du menu, par rôle.
 * Le chiffre affiché dans le menu est toujours un nombre de notifications non lues : sans entrée ici, pas de chiffre.
 */
const MENU_TYPES: Partial<Record<UserRole, Record<string, string[]>>> = {
  UTILISATEUR: {
    orders: ["order_paid", "order_refunded", "handover_confirmed", "delivery_picked_up", "delivery_on_way", "delivery_done"],
    opportunities: ["mission_application_accepted", "mission_application_refused"],
    messages: ["message_new"],
  },
  COMMERCANT: {
    orders: ["order_received", "order_refunded", "handover_confirmed"],
    purchases: ["order_paid", "delivery_picked_up", "delivery_on_way", "delivery_done"],
    opportunities: ["mission_application", "mission_published"],
    wallet: ["withdrawal_sent", "withdrawal_failed"],
    messages: ["message_new"],
  },
  ADMIN: {
    orders: ["admin_order", "admin_refund"],
    wallet: ["admin_mission", "admin_withdrawal_failed"],
    reports: ["admin_report"],
    overview: ["admin_store"],
  },
  GESTIONNAIRE_LIVRAISON: {
    deliveries: ["delivery_new", "delivery_started", "delivery_done"],
    cash: ["withdrawal_sent", "withdrawal_failed"],
  },
};

export const menuTypes = (role: UserRole, menuId: string): string[] => MENU_TYPES[role]?.[menuId] ?? [];

export function menuBadge(role: UserRole, menuId: string, unreadByType: Record<string, number>, unreadCount: number): number {
  // La page « Notifications » du gestionnaire les regroupe toutes.
  if (role === "GESTIONNAIRE_LIVRAISON" && menuId === "notifications") return unreadCount;
  return menuTypes(role, menuId).reduce((total, type) => total + (unreadByType[type] ?? 0), 0);
}

/** Achats d'un commerçant, à part des commandes reçues par sa boutique. */
export const PURCHASES_PATH = "/dashboard/achats";

/** Page où un acheteur suit ses propres commandes. */
export const myOrdersPath = (role?: UserRole): string => (role === "COMMERCANT" ? PURCHASES_PATH : "/dashboard/orders");

/** Numéro de la commande quand l'adresse est celle d'un de ses achats, par exemple /dashboard/achats/18. */
export const purchaseIdFromPath = (path: string, role?: UserRole): number | null => {
  const base = `${myOrdersPath(role)}/`;
  return path.startsWith(base) && /^\d+$/.test(path.slice(base.length)) ? Number(path.slice(base.length)) : null;
};

const FOLLOW_TYPES = ["delivery_picked_up", "delivery_on_way"];
type Notice = { id: number; type: string; referenceId: number | null };

/**
 * Où suivre la livraison annoncée par cette notification, ou null s'il n'y a plus rien à suivre.
 * Seule la plus récente d'une livraison porte le bouton : une fois « Commande livrée » arrivée, il disparaît.
 */
export function followPath(item: Notice, items: Notice[], role?: UserRole): string | null {
  if ((role !== "UTILISATEUR" && role !== "COMMERCANT") || !item.referenceId || !FOLLOW_TYPES.includes(item.type)) return null;
  const newer = items.some((other) => other.id > item.id && other.referenceId === item.referenceId && (FOLLOW_TYPES.includes(other.type) || other.type === "delivery_done"));
  return newer ? null : `${myOrdersPath(role)}?livraison=${item.referenceId}`;
}

/** Page à ouvrir quand on touche une notification. */
export function notificationPath(type: string, role: UserRole): string {
  if (role === "GESTIONNAIRE_LIVRAISON") {
    if (type === "delivery_new") return "/dashboard/livraisons?onglet=file";
    if (type === "delivery_started") return "/dashboard/livraisons?onglet=en_cours";
    return type.startsWith("withdrawal_") ? "/dashboard/caisse" : "/dashboard/livraisons";
  }
  if (role === "LIVREUR") return "/dashboard";
  if (role === "ADMIN") {
    if (type === "admin_report") return "/dashboard/reports";
    if (type === "admin_store") return "/dashboard/overview";
    if (type === "admin_mission" || type === "admin_withdrawal_failed") return "/dashboard/wallet";
    return "/dashboard/orders";
  }
  if (type === "message_new") return "/dashboard/messages";
  if (type.startsWith("mission_")) return "/dashboard/opportunities";
  if (type.startsWith("withdrawal_")) return "/dashboard/wallet";
  // Suivi de ses propres achats (le livreur, le code de remise) : la page des achats, y compris pour un commerçant qui achète.
  if (role === "COMMERCANT" && (type.startsWith("delivery_") || type === "order_paid")) return PURCHASES_PATH;
  if (type.startsWith("delivery_")) return "/purchases";
  return "/dashboard/orders";
}
