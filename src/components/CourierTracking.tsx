import { useEffect, useRef, useState } from "react";
import { useOrion } from "../OrionContext";
import { getDeliveryTracking, getManagerTracking, type DeliveryStatus, type DeliveryTracking } from "../lib/delivery-service";
import { LiveMap } from "./LiveMap";

const REFRESH_MS = 5_000;
/** Le livreur envoie sa position toutes les 5 s : au-delà de 30 s sans nouvelle, ce n'est plus du direct. */
const LIVE_SECONDS = 30;

const ago = (seconds: number) => seconds < 60 ? `${seconds} s` : seconds < 3600 ? `${Math.floor(seconds / 60)} min` : `${Math.floor(seconds / 3600)} h`;

/** Où est le livreur, en direct : pour le client qui attend sa commande, ou pour le gestionnaire du service. */
export function CourierTracking({ delivery, onChange, manager = false }: { delivery: { id: number; statut: DeliveryStatus }; onChange: () => void; manager?: boolean }) {
  const { session } = useOrion();
  const token = session?.token;
  const [tracking, setTracking] = useState<(DeliveryTracking & { receivedAt: number }) | null>(null);
  const [offline, setOffline] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const onChangeRef = useRef(onChange);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  useEffect(() => {
    if (!token) return;
    let stopped = false;
    let timer = 0;
    let version: number | null = null;
    const run = async () => {
      if (document.visibilityState === "visible") {
        try {
          const next = await (manager ? getManagerTracking : getDeliveryTracking)(token, delivery.id, version);
          if (stopped) return;
          version = next.trajetVersion;
          setTracking((current) => ({ ...next, trajet: next.trajet ?? (next.trajetVersion ? current?.trajet ?? null : null), receivedAt: Date.now() }));
          setOffline(false);
          if (next.statut !== delivery.statut) onChangeRef.current();
        } catch { if (!stopped) setOffline(true); }
      }
      if (stopped) return;
      setNow(Date.now());
      timer = window.setTimeout(() => void run(), REFRESH_MS);
    };
    void run();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [token, delivery.id, delivery.statut, manager]);

  if (!tracking?.position) return <div className="live-waiting"><b>{offline ? "Connexion perdue" : "En attente de la position du livreur"}</b><p>{offline ? "Nouvel essai dans quelques secondes." : "La carte s’affichera dès que son téléphone l’enverra."}</p></div>;
  const age = (tracking.ageSecondes ?? 0) + Math.max(0, Math.round((now - tracking.receivedAt) / 1000));
  const live = age <= LIVE_SECONDS;
  return <section className="live-tracking" aria-label="Suivi du livreur">
    <div className="live-head"><span className={`live-status ${live ? "is-live" : ""}`}>{live ? "En direct" : `Dernière position il y a ${ago(age)}`}</span>
      {live && tracking.arrivee ? <span className="live-arrival">Arrive dans environ {tracking.arrivee.minutes} min · {tracking.arrivee.distanceKm.toLocaleString("fr-FR")} km</span> : null}</div>
    {tracking.autresCourses ? <p>{manager ? "Ce livreur a plusieurs colis en main : la durée d’arrivée n’est pas affichée." : "Votre livreur a plusieurs colis : il peut s’arrêter ailleurs avant vous."}</p> : null}
    {!live ? <p>{offline ? "Votre connexion est coupée. Nouvel essai dans quelques secondes." : "Le téléphone du livreur n’envoie plus sa position pour le moment."}</p> : null}
    <LiveMap destination={tracking.destination} position={tracking.position} trajet={tracking.trajet} stale={!live} label={manager ? "Position du livreur et du client" : undefined} />
  </section>;
}
