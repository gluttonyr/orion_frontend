import { apiRequest } from "./api";

export type AuthUser = {
  id: number;
  nom?: string;
  prenom?: string;
  email: string;
  role: "UTILISATEUR" | "COMMERCANT" | "ADMIN";
  contact?: string;
  pays?: string;
  indicatifPays?: string;
  specialite?: string;
  localisation?: string;
  adresse?: string;
  date_naissance?: string;
  image?: string;
  /** Gestionnaire de livraison créé par l'administrateur : mot de passe provisoire à remplacer. */
  doitChangerMotDePasse?: boolean;
};

export type AuthResponse = {
  access_token: string;
  user: AuthUser;
};

export async function loginUser(email: string, password: string) {
  return apiRequest<AuthResponse>("/utilisateur/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

/** Première connexion : remplace le mot de passe provisoire par celui choisi par la personne. */
export async function setInitialPassword(token: string, motDePasse: string) {
  return apiRequest<{ ok: boolean }>("/utilisateur/mot-de-passe-initial", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ motDePasse }),
  });
}

/** Lien personnel d'un nouveau gestionnaire : il choisit son mot de passe. */
export async function activateAccount(jeton: string, motDePasse: string) {
  return apiRequest<{ email: string }>("/utilisateur/activation", { method: "POST", body: JSON.stringify({ jeton, motDePasse }) });
}

export async function registerUser(payload: Record<string, unknown>) {
  return apiRequest<AuthResponse>("/utilisateur/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getCurrentUser(token: string) {
  return apiRequest<AuthUser>("/utilisateur/auth/me", {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

export async function updateUser(id: number, payload: FormData, token: string) {
  return apiRequest<AuthUser>(`/utilisateur/${id}`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}` },
    body: payload,
  });
}
