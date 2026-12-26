import { CalendarClock } from "lucide-react";
import { deadlineOf } from "../lib/delivery-date";
import "../delai.css";

/** Pour quand le client attend sa commande. */
export function DeadlineTag({ delivery }: { delivery: { livraisonSouhaitee?: string | null; statut?: string } }) {
  const { text, tone } = deadlineOf(delivery);
  return <span className={`delai is-${tone}`}><CalendarClock size={15} aria-hidden="true" /> {text}</span>;
}
