import { apiRequest } from "./api";

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const json = (token: string, method: string, body: unknown): RequestInit => ({ method, headers: auth(token), body: JSON.stringify(body) });

export type DeliveryStatus = "a_attribuer" | "attribuee" | "recuperee" | "en_route" | "livree" | "annulee";
export type DeliveryFilter = "file" | "a_attribuer" | "en_cours" | "livrees" | "toutes";

export const DELIVERY_STATUS_LABEL: Record<DeliveryStatus, string> = {
  a_attribuer: "À attribuer",
  attribuee: "Livreur attribué",
  recuperee: "Colis récupéré",
  en_route: "En route",
  livree: "Livrée",
  annulee: "Annulée",
};

export type DeliveryShop = { id: number; nom: string; adresse: string | null; localisation: string | null; point?: { latitude: number; longitude: number } | null };
export type DeliveryRecord = {
  id: number;
  statut: DeliveryStatus;
  frais: number;
  adresse: string | null;
  serviceLivraisonId: number | null;
  dates: { creee: string; priseEnCharge: string | null; attribuee: string | null; recuperee: string | null; enRoute: string | null; livree: string | null };
  commande: { id: number; reference: string; montant: number; articles: string[] };
  client: { nom: string; telephone: string | null };
  boutiques: DeliveryShop[];
  livreur: { id: number; nom: string; telephone: string } | null;
};

export type CourierRecord = {
  id: number; utilisateurId: number; prenom: string; nom: string; email: string; telephone: string;
  vehicule: string; immatriculation: string | null; statut: "actif" | "suspendu"; disponible: boolean;
  livraisonsEnCours: number; livraisonsTerminees: number; createdAt: string;
};

export type DeliveryOverview = {
  service: { id: number; nom: string; logo: string | null };
  compteurs: { file: number; aAttribuer: number; enCours: number; livreesAujourdhui: number; livreurs: number; livreursDisponibles: number };
  soldeDisponible: number;
  recentes: DeliveryRecord[];
};

export type DeliveryPeriod = "semaine" | "mois" | "annee";
export type DeliveryStats = {
  periode: DeliveryPeriod;
  depuis: string;
  totaux: { recues: number; livrees: number; enCours: number; annulees: number; frais: number; dureeMoyenneMinutes: number | null };
  serie: Array<{ periode: string; livrees: number; recues: number; frais: number }>;
  meilleursLivreurs: Array<{ id: number; nom: string; livrees: number }>;
};

export type WalletBalances = { libere: number; enAttenteDelai: number; prochaineDisponibilite: string | null; enCours: number; retire: number; disponible: number };
export type DeliveryWithdrawal = { id: number; reference: string; montant: number; mode: string; telephone: string; statut: "en_cours" | "envoye" | "echoue"; erreur: string | null; createdAt: string };
export type PayoutOptions = { pays: string; indicatif: string; longueurNumero: number | null; minimum: number; maximum: number; delaiHeures: number; modes: Array<{ mode: string; label: string }> };
export type DeliveryWallet = { soldes: WalletBalances; retraits: DeliveryWithdrawal[]; options: PayoutOptions };

export type DeliveryServiceRecord = {
  id: number; nom: string; logo: string | null; telephone: string | null; email: string | null; adresse: string | null;
  statut: "actif" | "suspendu"; createdAt: string;
  gestionnaires: Array<{ id: number; prenom: string; nom: string; email: string; telephone: string }>;
  livreurs: number; livraisonsTerminees: number;
};

export type AccountForm = { prenom: string; nom: string; email: string; telephone: string; motDePasse: string };
export type CourierForm = AccountForm & { vehicule: string; immatriculation: string };

// --- gestionnaire
/** Livraison d'une commande vue par son client ; codeRemise et qrDataUrl tant qu'un livreur l'a en charge. */
export type CustomerDelivery = {
  id: number; venteId: number; reference: string; statut: DeliveryStatus; dates: { livree: string | null };
  service: { nom: string; logo: string | null; telephone: string | null } | null;
  livreur: { id: number; nom: string; telephone: string | null } | null;
  codeRemise: string | null; qrDataUrl: string | null;
};
export const getMyDeliveries = (token: string) => apiRequest<CustomerDelivery[]>("/livraison/mes-livraisons", { headers: auth(token) });

export const getDeliveryOverview = (token: string) => apiRequest<DeliveryOverview>("/livraison/apercu", { headers: auth(token) });
export const getDeliveries = (token: string, filtre: DeliveryFilter) => apiRequest<DeliveryRecord[]>(`/livraison/livraisons?filtre=${filtre}`, { headers: auth(token) });
export const claimDelivery = (token: string, id: number) => apiRequest<DeliveryRecord>(`/livraison/livraisons/${id}/prendre-en-charge`, { method: "POST", headers: auth(token) });
export const assignDelivery = (token: string, id: number, livreurId: number) => apiRequest<DeliveryRecord>(`/livraison/livraisons/${id}/attribuer`, json(token, "PATCH", { livreurId }));
export const getCouriers = (token: string) => apiRequest<CourierRecord[]>("/livraison/livreurs", { headers: auth(token) });
export const createCourier = (token: string, body: CourierForm) => apiRequest<CourierRecord>("/livraison/livreurs", json(token, "POST", body));
export const updateCourier = (token: string, id: number, body: Partial<CourierForm> & { statut?: "actif" | "suspendu" }) => apiRequest<CourierRecord>(`/livraison/livreurs/${id}`, json(token, "PATCH", body));
export const getDeliveryStats = (token: string, periode: DeliveryPeriod) => apiRequest<DeliveryStats>(`/livraison/statistiques?periode=${periode}`, { headers: auth(token) });
export const getDeliveryWallet = (token: string) => apiRequest<DeliveryWallet>("/paiement/livraison/caisse", { headers: auth(token) });
export const requestDeliveryWithdrawal = (token: string, body: { montant: number; mode: string; telephone: string }) => apiRequest<DeliveryWithdrawal>("/paiement/livraison/retraits", json(token, "POST", body));
export const refreshDeliveryWithdrawal = (token: string, id: number) => apiRequest<DeliveryWithdrawal>(`/paiement/livraison/retraits/${id}/actualiser`, { method: "POST", headers: auth(token) });

// --- administration Orion
export const getDeliveryServices = (token: string) => apiRequest<DeliveryServiceRecord[]>("/admin/services-livraison", { headers: auth(token) });
export function saveDeliveryService(token: string, fields: { nom: string; telephone: string; email: string; adresse: string; statut?: "actif" | "suspendu" }, logo: File | null, id?: number) {
  const body = new FormData();
  Object.entries(fields).forEach(([key, value]) => { if (value !== undefined) body.append(key, value); });
  if (logo) body.append("logo", logo);
  return apiRequest<DeliveryServiceRecord>(id ? `/admin/services-livraison/${id}` : "/admin/services-livraison", { method: id ? "PATCH" : "POST", headers: auth(token), body });
}
export const setDeliveryServiceStatus = (token: string, service: DeliveryServiceRecord, statut: "actif" | "suspendu") =>
  saveDeliveryService(token, { nom: service.nom, telephone: service.telephone ?? "", email: service.email ?? "", adresse: service.adresse ?? "", statut }, null, service.id);
export const createDeliveryManager = (token: string, serviceId: number, body: AccountForm) => apiRequest<{ id: number }>(`/admin/services-livraison/${serviceId}/gestionnaires`, json(token, "POST", body));

/** Prix d'une livraison affiché avant paiement (le paiement le recalcule côté serveur). */
export type DeliveryQuote = { distanceKm: number; nuit: boolean; fraisService: number; fraisOrion: number; total: number; grilleProvisoire: boolean; /** Dans l'ordre de passage du livreur. */ boutiques: PickupShop[] };

/** Boutique où se trouvent des articles du panier. Pas de point si le commerçant ne l'a pas encore placé sur la carte. */
export type PickupShop = { id: number; nom: string; address: string | null; latitude: number | null; longitude: number | null };

export function getPickupShops(token: string, produitIds: number[]) {
  return apiRequest<PickupShop[]>("/livraison/boutiques", json(token, "POST", { produitIds }));
}

export function getDeliveryQuote(token: string, produitIds: number[], point: { latitude: number; longitude: number }) {
  return apiRequest<DeliveryQuote>("/livraison/devis", json(token, "POST", { produitIds, ...point }));
}

/** Grille du service de livraison et part Orion (réglée par l'administration). */
export type DeliveryGrid = {
  tranches: Array<{ jusquaKm: number; jour: number; nuit: number }>;
  parKmAuDela: { jour: number; nuit: number };
  distanceMaxKm: number;
  nuitDebut: number;
  nuitFin: number;
  fraisOrionJour: number;
  fraisOrionNuit: number;
  provisoire: boolean;
};

export function getDeliveryGrid(token: string) {
  return apiRequest<DeliveryGrid>("/admin/tarif-livraison", { headers: auth(token) });
}

export function saveDeliveryGrid(token: string, grid: DeliveryGrid) {
  return apiRequest<DeliveryGrid>("/admin/tarif-livraison", json(token, "PATCH", grid));
}
