import type { DeliveryStatus } from "./delivery-service";
import { purchaseStatusLabel, type PurchaseRecord } from "./order-service";

export type PurchaseState = { label: string; tone: "wait" | "move" | "done" | "stop" };

const DELIVERY_STATES: Partial<Record<DeliveryStatus, PurchaseState>> = {
  a_attribuer: { label: "En préparation", tone: "wait" },
  attribuee: { label: "Livreur choisi", tone: "wait" },
  recuperee: { label: "Colis récupéré", tone: "move" },
  en_route: { label: "En route", tone: "move" },
  livree: { label: "Livrée", tone: "done" },
};

/** Un seul état par commande dans la liste : où en est vraiment le colis. */
export function purchaseState(purchase: PurchaseRecord, deliveryStatus?: DeliveryStatus): PurchaseState {
  if (purchase.statut === "remboursee") return { label: "Remboursée", tone: "stop" };
  const delivery = deliveryStatus && DELIVERY_STATES[deliveryStatus];
  if (delivery) return delivery;
  if (purchase.statut === "terminee") return { label: "Terminée", tone: "done" };
  if (purchase.modeLivraison === "livraison") return { label: "En préparation", tone: "wait" };
  const remises = purchase.remises ?? [];
  if (remises.length && remises.every((remise) => remise.statut === "liberee")) return { label: "Récupérée", tone: "done" };
  if (remises.some((remise) => remise.statut === "bloquee")) return { label: "À récupérer", tone: "wait" };
  return { label: purchaseStatusLabel(purchase.statut), tone: "wait" };
}

/** Le livreur a le colis : le client peut le suivre sur la carte. */
export const canFollow = (status?: DeliveryStatus) => status === "recuperee" || status === "en_route";
