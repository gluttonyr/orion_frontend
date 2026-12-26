import "../livraison-gestion.css";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useOrion } from "../OrionContext";
import { getUploadUrl } from "../lib/api";

export const errorText = (reason: unknown, fallback: string) => reason instanceof Error && reason.message ? reason.message : fallback;
export const dateTime = (value: string | null) => value ? new Date(value).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";

export function Heading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="management-heading"><div><span className="public-kicker">{eyebrow}</span><h2>{title}</h2><p>{description}</p></div>{action}</div>;
}

/** Charge une ressource liée au jeton, avec relecture toutes les 30 s pour voir arriver les nouvelles commandes. */
export function useLive<T>(load: ((token: string) => Promise<T>) | null, deps: unknown[], refreshMs = 30_000) {
  const { session } = useOrion();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const token = session?.token;
  const reload = useCallback(async () => {
    if (!token || !load) return;
    try { setData(await load(token)); setError(""); }
    catch (reason) { setError(errorText(reason, "Impossible de charger les données.")); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, ...deps]);
  useEffect(() => {
    setData(null);
    void reload();
    if (!refreshMs) return;
    const timer = window.setInterval(() => void reload(), refreshMs);
    return () => window.clearInterval(timer);
  }, [reload, refreshMs]);
  return { data, setData, error, reload, token };
}

/** Chiffres, espaces et « + » seulement ; le serveur vérifie ensuite que le numéro existe. */
export const phoneChars = (value: string) => value.replace(/[^\d+ ]/g, "");

/** Durée en mots courts : « 45 min », « 2 h 10 min », « 3 jours ». */
export function duration(minutes: number | null) {
  if (minutes === null) return "—";
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
  return `${Math.floor(minutes / 1440)} jours`;
}

/** « il y a 12 min », ou seulement « 12 min » après « depuis ». */
export function ago(value: string, bare = false) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return bare ? "moins d’une minute" : "à l’instant";
  return `${bare ? "" : "il y a "}${duration(minutes)}`;
}

export function CourierPhoto({ name, image }: { name: string; image: string | null }) {
  const initials = name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  return <span className="dl-courier-avatar">{image ? <img src={getUploadUrl(image)} alt="" loading="lazy" /> : initials}</span>;
}
