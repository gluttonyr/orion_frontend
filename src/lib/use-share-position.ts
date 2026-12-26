import { useEffect, useState } from "react";
import { sendPosition, type PositionAnswer } from "./courier-service";

const SEND_MS = 5_000;
/** Au-delà, la position est trop vieille pour être envoyée comme du direct. */
const FRESH_MS = 15_000;

export type ShareStatus = "off" | "starting" | "live" | "phone" | "offline" | "refused";
export type ShareState = {
  status: ShareStatus;
  position: { latitude: number; longitude: number } | null;
  livraisonId: number | null;
  arrivee: PositionAnswer["arrivee"];
  trajet: PositionAnswer["trajet"];
};
const OFF: ShareState = { status: "off", position: null, livraisonId: null, arrivee: null, trajet: null };

/**
 * Tant que « active » et que la page est ouverte : l'écran reste allumé et la position part toutes les 5 s.
 * « attempt » relance après un refus.
 */
export function useSharePosition(token: string | undefined, active: boolean, attempt: number): ShareState {
  const [state, setState] = useState<ShareState>(OFF);

  useEffect(() => {
    if (!active || !token) { setState(OFF); return; }
    if (!("geolocation" in navigator)) { setState({ ...OFF, status: "refused" }); return; }
    let stopped = false;
    let busy = false;
    let version: number | null = null;
    let last: { latitude: number; longitude: number; at: number } | null = null;
    let lock: WakeLockSentinel | null = null;
    setState({ ...OFF, status: "starting" });

    // Le navigateur relâche l'écran quand la page est masquée : on le redemande au retour.
    const keepAwake = async () => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (stopped) void next.release(); else lock = next;
      } catch { /* batterie faible ou navigateur ancien : le suivi marche quand même */ }
    };

    const send = async () => {
      if (busy || stopped || !last) return;
      if (Date.now() - last.at > FRESH_MS) { setState((current) => ({ ...current, status: "offline" })); return; }
      busy = true;
      try {
        const answer = await sendPosition(token, { latitude: last.latitude, longitude: last.longitude }, version);
        if (stopped) return;
        version = answer.trajetVersion;
        setState((current) => ({
          ...current, status: answer.autreAppareil ? "phone" : "live", livraisonId: answer.livraisonId, arrivee: answer.arrivee,
          trajet: answer.trajet ?? (answer.trajetVersion && answer.livraisonId === current.livraisonId ? current.trajet : null),
        }));
      } catch {
        if (!stopped) setState((current) => ({ ...current, status: "offline" }));
      } finally { busy = false; }
    };

    let watch = 0;
    let watchedAt = 0;
    const startWatch = () => {
      navigator.geolocation.clearWatch(watch);
      watchedAt = Date.now();
      watch = navigator.geolocation.watchPosition(
        ({ coords }) => {
          if (stopped) return;
          const first = !last;
          last = { latitude: coords.latitude, longitude: coords.longitude, at: Date.now() };
          setState((current) => ({ ...current, position: { latitude: coords.latitude, longitude: coords.longitude }, status: current.status === "refused" ? "starting" : current.status }));
          if (first) void send();
        },
        (error) => {
          if (stopped) return;
          if (error.code === error.PERMISSION_DENIED) setState({ ...OFF, status: "refused" });
          else if (!last || Date.now() - last.at > FRESH_MS) setState((current) => ({ ...current, status: "offline" }));
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 },
      );
    };
    // Immobile, le navigateur ne signale plus rien, même si on lui redemande : seule une nouvelle écoute redonne la position.
    const refresh = () => {
      if (last && Date.now() - last.at > FRESH_MS / 2 && Date.now() - watchedAt > FRESH_MS / 2) startWatch();
    };
    startWatch();
    const timer = window.setInterval(() => { refresh(); void send(); }, SEND_MS);
    const onVisible = () => { if (document.visibilityState === "visible") { void keepAwake(); refresh(); void send(); } };
    void keepAwake();
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      stopped = true;
      window.clearInterval(timer);
      navigator.geolocation.clearWatch(watch);
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release().catch(() => undefined);
    };
  }, [token, active, attempt]);

  return state;
}
