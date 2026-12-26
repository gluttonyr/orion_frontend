import { apiDownload, apiRequest } from './api';

export type PurchaseRecord = {
  id: number;
  reference: string;
  date_achat: string;
  prix_total: number;
  statut: string;
  produits?: { id: number; nom: string; image?: string | null }[];
  modeLivraison?: 'retrait' | 'livraison';
  fraisLivraison?: number;
  distanceKm?: number | null;
  livraisonSouhaitee?: string | null;
  remises?: Array<{
    id: number; commercantId: number; montant: number; statut: string; articles: Array<{ produitId?: number; nom: string; quantite: number; prixUnitaire?: number }>; dateRemise?: string | null;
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

/** Facture PDF de sa propre commande, enregistrée dans les téléchargements. */
export const downloadInvoice = (token: string, purchase: PurchaseRecord) =>
  apiDownload(`/vente/mes-achats/${purchase.id}/facture`, `facture-${purchase.reference}.pdf`, token);
