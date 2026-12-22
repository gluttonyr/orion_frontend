import { apiRequest } from './api';

export type PurchaseRecord = {
  id: number;
  reference: string;
  date_achat: string;
  prix_total: number;
  statut: string;
  produits?: { id: number; nom: string }[];
  modeLivraison?: 'retrait' | 'livraison';
  remises?: Array<{
    id: number; commercantId: number; montant: number; statut: string; articles: Array<{ nom: string; quantite: number }>; dateRemise?: string | null;
    /** Boutique où récupérer les articles de ce vendeur (adresse + point sur la carte). */
    boutique?: { id: number; nom: string; address: string | null; latitude: number | null; longitude: number | null } | null;
  }>;
};

/** Statut d'une commande en français, pour l'affichage client. */
export function purchaseStatusLabel(status?: string | null) {
  const labels: Record<string, string> = {
    payee: "Payée", en_cours: "En cours", terminee: "Terminée", remboursee: "Remboursée", echouee: "Échouée", annulee: "Annulée", en_attente: "En attente",
  };
  return status ? labels[status] ?? status : "En traitement";
}

export function getMyPurchases(token: string) {
  return apiRequest<PurchaseRecord[]>('/vente/mes-achats', {
    headers: { Authorization: `Bearer ${token}` },
  });
}
