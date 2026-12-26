import type { DeliveryRecord, DeliveryStatus } from "../lib/delivery-service";
import { ago, dateTime } from "./DeliveryUi";

const STEPS: Array<{ statut: DeliveryStatus; label: string; date: keyof DeliveryRecord["dates"] }> = [
  { statut: "attribuee", label: "Confiée au livreur", date: "attribuee" },
  { statut: "recuperee", label: "Colis récupéré", date: "recuperee" },
  { statut: "en_route", label: "En route", date: "enRoute" },
  { statut: "livree", label: "Livrée", date: "livree" },
];

function summary({ statut, dates, livreur }: DeliveryRecord) {
  const name = livreur?.nom ?? "Le livreur";
  if (statut === "attribuee") return { started: false, text: `Pas encore commencée : ${name} n’a pas récupéré le colis${dates.attribuee ? ` (confiée ${ago(dates.attribuee)})` : ""}.` };
  if (statut === "recuperee") return { started: true, text: `Commencée : ${name} a le colis${dates.recuperee ? ` depuis ${ago(dates.recuperee, true)}` : ""}.` };
  if (statut === "en_route") return { started: true, text: `${name} est en route vers le client${dates.enRoute ? ` depuis ${ago(dates.enRoute, true)}` : ""}.` };
  return null;
}

/** Où en est le livreur, pour le gestionnaire. */
export function DeliveryProgress({ delivery }: { delivery: DeliveryRecord }) {
  const reached = STEPS.findIndex((step) => step.statut === delivery.statut);
  if (reached < 0) return null;
  const state = summary(delivery);
  return <div className="dl-progress">
    {state ? <p className={state.started ? "is-started" : ""}>{state.text}</p> : null}
    <ol>{STEPS.map((step, index) => {
      const date = delivery.dates[step.date];
      return <li key={step.statut} className={index <= reached ? "is-done" : ""} aria-current={index === reached ? "step" : undefined}><span>{step.label}</span><small>{index <= reached && date ? dateTime(date) : "—"}</small></li>;
    })}</ol>
  </div>;
}
