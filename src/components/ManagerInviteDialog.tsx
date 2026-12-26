import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Copy, MessageCircle, X } from "lucide-react";
import type { ManagerInvite } from "../lib/delivery-service";
import { toast } from "./ui/sonner";

/** Lien personnel à remettre au gestionnaire : c'est lui qui choisit son mot de passe, personne d'autre ne le connaît. */
export function ManagerInviteDialog({ invite, onClose }: { invite: ManagerInvite; onClose: () => void }) {
  const link = `${window.location.origin}/activer-mon-compte#${invite.jeton}`;
  const message = `Bonjour ${invite.prenom}, votre compte de gestionnaire de livraison Orion est prêt. Choisissez votre mot de passe ici (lien personnel, valable 7 jours) : ${link}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); toast.success("Lien copié."); }
    catch { toast.error("Copie impossible : sélectionnez le lien et copiez-le."); }
  };
  return <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="admin-user-dialog-overlay" />
      <DialogPrimitive.Content className="admin-user-dialog dl-dialog">
        <DialogPrimitive.Close className="admin-user-dialog-close" aria-label="Fermer"><X size={17} /></DialogPrimitive.Close>
        <DialogPrimitive.Title>Envoyez ce lien à {invite.prenom}</DialogPrimitive.Title>
        <DialogPrimitive.Description>{invite.prenom} {invite.nom} choisira son mot de passe en l’ouvrant, puis se connectera avec {invite.email}.</DialogPrimitive.Description>
        <input className="dl-invite-link" readOnly value={link} aria-label="Lien personnel" onFocus={(event) => event.currentTarget.select()} />
        <p className="dl-hint">Valable 7 jours, une seule fois. Ne l’envoyez qu’à cette personne : il donne accès à son compte.</p>
        <div className="management-form-actions">
          <a className="button button-secondary" href={`https://wa.me/${invite.telephone.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} /> Envoyer par WhatsApp</a>
          <button type="button" className="button button-dark" onClick={() => void copy()}><Copy size={15} /> Copier le lien</button>
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>;
}
