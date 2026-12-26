import { useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Check, UserPlus, X } from "lucide-react";
import type { CourierRecord, DeliveryRecord } from "../lib/delivery-service";
import { DeadlineTag } from "./DeadlineTag";
import { CourierPhoto } from "./DeliveryUi";

/** Ce que le livreur a déjà à livrer : « 2 pas commencées, 1 commencée ». */
function loadDetail({ livraisonsEnCours: total, livraisonsCommencees: started }: CourierRecord) {
  const waiting = total - started;
  return [waiting ? `${waiting} pas commencée${waiting > 1 ? "s" : ""}` : "", started ? `${started} commencée${started > 1 ? "s" : ""}` : ""].filter(Boolean).join(", ");
}

/** Fenêtre où le gestionnaire choisit le livreur : pour prendre une commande en charge, ou pour changer de livreur. */
export function CourierDialog({ delivery, couriers, busy, onChoose, onAddCourier, onClose }: {
  delivery: DeliveryRecord; couriers: CourierRecord[]; busy: boolean;
  onChoose: (courier: CourierRecord) => void; onAddCourier: () => void; onClose: () => void;
}) {
  const isNew = delivery.statut === "a_attribuer";
  const [chosenId, setChosenId] = useState<number | null>(delivery.livreur?.id ?? (couriers.length === 1 ? couriers[0].id : null));
  const chosen = couriers.find((courier) => courier.id === chosenId);
  const unchanged = !isNew && chosenId === delivery.livreur?.id;

  return <DialogPrimitive.Root open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="admin-user-dialog-overlay" />
      <DialogPrimitive.Content className="admin-user-dialog dl-dialog">
        <DialogPrimitive.Close className="admin-user-dialog-close" aria-label="Fermer"><X size={17} /></DialogPrimitive.Close>
        <DialogPrimitive.Title>{isNew ? "Qui va livrer cette commande ?" : "Changer de livreur"}</DialogPrimitive.Title>
        <DialogPrimitive.Description>{delivery.commande.reference}{delivery.client.nom ? `, pour ${delivery.client.nom}` : ""}. Le livreur choisi est prévenu aussitôt.</DialogPrimitive.Description>
        <DeadlineTag delivery={delivery} />
        {couriers.length ? <div className="dl-choices" role="radiogroup" aria-label="Livreurs">
          {couriers.map((courier) => <label key={courier.id} className={`dl-choice ${courier.id === chosenId ? "is-chosen" : ""}`}>
            <input type="radio" name="livreur" checked={courier.id === chosenId} onChange={() => setChosenId(courier.id)} />
            <CourierPhoto name={`${courier.prenom} ${courier.nom}`} image={courier.image} />
            <span className="dl-choice-main"><strong>{courier.prenom} {courier.nom}</strong><small>{courier.vehicule}{courier.livraisonsEnCours ? ` · ${loadDetail(courier)}` : ""}</small>
              <span className={`dl-choice-load ${courier.livraisonsEnCours ? "" : "is-free"}`}>{courier.livraisonsEnCours ? <><b>{courier.livraisonsEnCours}</b> commande{courier.livraisonsEnCours > 1 ? "s" : ""} à terminer</> : "Aucune commande à terminer"}</span></span>
            <span className={`dl-availability ${courier.disponible ? "is-on" : ""}`}>{courier.disponible ? "Disponible" : "Indisponible"}</span>
          </label>)}
        </div> : <p className="dl-empty">Vous n’avez pas encore de livreur actif. Ajoutez-en un pour prendre cette commande en charge.</p>}
        {chosen && !chosen.disponible ? <p className="dl-hint">{chosen.prenom} n’est pas disponible pour le moment. Mieux vaut appeler avant de confier la commande.</p> : null}
        <div className="management-form-actions">
          <button type="button" className="button button-quiet" disabled={busy} onClick={onClose}>Annuler</button>
          {couriers.length ? <button type="button" className="button button-dark" disabled={busy || !chosen || unchanged} onClick={() => { if (chosen) onChoose(chosen); }}><Check size={15} /> {busy ? "Envoi…" : chosen ? `Confier à ${chosen.prenom}` : "Choisissez un livreur"}</button>
            : <button type="button" className="button button-dark" onClick={onAddCourier}><UserPlus size={15} /> Ajouter un livreur</button>}
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>;
}
