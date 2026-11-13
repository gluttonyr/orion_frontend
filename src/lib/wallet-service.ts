import { apiRequest } from './api';

export type SellerWallet = {
  disponible: number;
  bloque: number;
  rembourse: number;
  devise: string;
  versementAutomatiqueActif: boolean;
  /** Total libéré avant déduction des retraits, retraits en cours et déjà envoyés. */
  libereTotal?: number;
  retraitEnCours?: number;
  retire?: number;
  /** Libéré depuis moins de 24 h : pas encore retirable. */
  enAttenteDelai?: number;
  prochaineDisponibilite?: string | null;
  messageVersement: string;
  mouvements: Array<{ id: number; venteId: number; montant: number; montantBrut: number; commissionMontant: number; commissionPourcentage: number; statut: string; articles: Array<{ nom: string; quantite: number }>; date: string }>;
};

export type SellerOrderRemise = {
  remiseId: number;
  venteId: number;
  montant: number;
  montantBrut: number;
  commissionMontant: number;
  commissionPourcentage: number;
  statut: string;
  articles: Array<{ nom: string; quantite: number }>;
  date: string;
  vente?: { reference?: string; utilisateurId?: number; date_achat?: string; statut?: string };
};

export function getSellerWallet(token: string) {
  return apiRequest<SellerWallet>('/vente/seller/wallet', { headers: { Authorization: `Bearer ${token}` } });
}

export function getSellerRemises(token: string) {
  return apiRequest<SellerOrderRemise[]>('/vente/seller/remises', { headers: { Authorization: `Bearer ${token}` } });
}

export function createHandoverQr(remiseId: number, token: string) {
  return apiRequest<{ content: string; qrDataUrl: string; remiseId: number; venteId: number; montant: number }>(`/vente/seller/remises/${remiseId}/qr`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}` },
  });
}

export function confirmHandover(content: string, venteId: number, token: string) {
  return apiRequest<{ ok: boolean; venteId: number; montant: number; statut: string }>('/vente/remise/confirm', {
    method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ content, venteId }),
  });
}

// --- Retraits vers Mobile Money (payout FedaPay) ---

export type WithdrawalStatus = 'en_cours' | 'envoye' | 'echoue';
export type Withdrawal = { id: number; reference: string; montant: number; mode: string; telephone: string; statut: WithdrawalStatus; erreur?: string | null; createdAt: string; updatedAt: string };
export type WithdrawalBalances = { libere: number; enAttenteDelai: number; prochaineDisponibilite: string | null; enCours: number; retire: number; disponible: number };
export type WithdrawalOptions = { pays: string; indicatif: string; longueurNumero: number | null; minimum: number; maximum: number; delaiHeures: number; modes: Array<{ mode: string; label: string }> };

const authJson = (token: string) => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' });

export const getWithdrawalOptions = (token: string) => apiRequest<WithdrawalOptions>('/paiement/retraits/options', { headers: authJson(token) });
export const getWithdrawals = (token: string) => apiRequest<{ soldes: WithdrawalBalances; retraits: Withdrawal[] }>('/paiement/retraits', { headers: authJson(token) });
export const requestWithdrawal = (token: string, payload: { montant: number; mode: string; telephone: string }) => apiRequest<Withdrawal>('/paiement/retraits', { method: 'POST', headers: authJson(token), body: JSON.stringify(payload) });
export const refreshWithdrawal = (token: string, id: number) => apiRequest<Withdrawal>(`/paiement/retraits/${id}/actualiser`, { method: 'POST', headers: authJson(token) });
