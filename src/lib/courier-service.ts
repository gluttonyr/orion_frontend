import { apiRequest } from "./api";

export type CourseStatus = "attribuee" | "recuperee" | "en_route" | "livree";
export type Course = {
  id: number;
  statut: CourseStatus;
  frais: number;
  adresse: string | null;
  /** Point de livraison placé par le client sur la carte. */
  point: { latitude: number; longitude: number } | null;
  dates: { attribuee: string | null; livree: string | null };
  livraisonSouhaitee: string | null;
  commande: { id: number; reference: string; articles: string[]; lignes: Array<{ nom: string; quantite: number; image: string | null }> };
  client: { nom: string; telephone: string | null };
  boutiques: Array<{ id: number; nom: string; adresse: string | null; localisation: string | null; point: { latitude: number; longitude: number } | null }>;
};
export type CourierProfile = { id: number; prenom: string; nom: string; disponible: boolean };
export type PositionAnswer = {
  livraisonId: number | null;
  arrivee: { distanceKm: number; minutes: number } | null;
  trajetVersion: number | null;
  trajet: [number, number][] | null;
  /** L'application du téléphone envoie déjà la position : celle de cette page n'est pas retenue. */
  autreAppareil: boolean;
};

/**
 * Ce que le livreur déclare lui-même ; la remise se fait avec le code du client.
 * Récupérer le colis lance la livraison aussitôt, sauf s'il est déjà en route vers un autre client.
 */
export function nextStep(course: Course, all: Course[]): { statut: CourseStatus; label: string; question: string } | null {
  const elsewhere = all.some((item) => item.id !== course.id && item.statut === "en_route");
  if (course.statut === "attribuee") return elsewhere
    ? { statut: "recuperee", label: "J’ai récupéré le colis", question: "Avez-vous bien le colis en main ? Vous le livrerez après la livraison en cours." }
    : { statut: "en_route", label: "J’ai récupéré le colis", question: "Avez-vous bien le colis en main ? La livraison commence et le client pourra vous suivre." };
  if (course.statut === "recuperee") return { statut: "en_route", label: "Livrer cette commande maintenant", question: "Partez-vous vers ce client maintenant ?" };
  return null;
}

const request = <T>(token: string, path: string, method = "GET", body?: unknown) =>
  apiRequest<T>(`/livreur${path}`, { method, headers: { Authorization: `Bearer ${token}` }, ...(body ? { body: JSON.stringify(body) } : {}) });

export const getMyCourses = (token: string) => request<{ livreur: CourierProfile; livraisons: Course[] }>(token, "/livraisons");
export const setAvailable = (token: string, disponible: boolean) => request<{ disponible: boolean }>(token, "/disponibilite", "PATCH", { disponible });
export const advanceCourse = (token: string, id: number, statut: CourseStatus) => request<Course>(token, `/livraisons/${id}/etape`, "PATCH", { statut });
/** Contenu du QR scanné, ou code à 6 chiffres. */
export const handOverCourse = (token: string, id: number, code: string) => request<Course>(token, `/livraisons/${id}/remise`, "POST", { code });
export const sendPosition = (token: string, point: { latitude: number; longitude: number }, trajet: number | null) =>
  request<PositionAnswer>(token, "/position", "POST", { ...point, trajet, source: "web" });
