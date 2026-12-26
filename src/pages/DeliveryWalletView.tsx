import { useEffect, useState, type FormEvent } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ArrowDownLeft, ArrowUpRight, Check, Clock3, RefreshCw, WalletCards, X } from "lucide-react";
import { formatCfa } from "../OrionContext";
import { OrionLoader } from "../components/OrionLoader";
import { Heading, dateTime, errorText, phoneChars, useLive } from "../components/DeliveryUi";
import { toast } from "../components/ui/sonner";
import { getDeliveryWallet, refreshDeliveryWithdrawal, requestDeliveryWithdrawal, type DeliveryWallet } from "../lib/delivery-service";

const WITHDRAWAL_LABEL = { en_cours: "En cours", envoye: "Envoyé", echoue: "Échoué" } as const;
type Filter = "tout" | "gains" | "retraits";
const FILTERS: Array<{ id: Filter; label: string }> = [{ id: "tout", label: "Tout" }, { id: "gains", label: "Gains" }, { id: "retraits", label: "Retraits" }];

function WithdrawalDialog({ wallet, token, onDone, onClose }: { wallet: DeliveryWallet; token: string; onDone: () => void; onClose: () => void }) {
  const { options, soldes } = wallet;
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState(options.modes[0]?.mode ?? "");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const most = Math.min(options.maximum, soldes.disponible);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true); setFormError("");
    try {
      const withdrawal = await requestDeliveryWithdrawal(token, { montant: Number(amount), mode, telephone: phone });
      toast.success(withdrawal.statut === "envoye" ? "Retrait envoyé sur le compte Mobile Money." : "Retrait lancé. Il sera confirmé dans quelques minutes.");
      onDone();
    } catch (reason) { setFormError(errorText(reason, "Le retrait n’a pas pu être lancé.")); setSaving(false); }
  };

  return <DialogPrimitive.Root open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="admin-user-dialog-overlay" />
      <DialogPrimitive.Content className="admin-user-dialog dl-dialog">
        <DialogPrimitive.Close className="admin-user-dialog-close" aria-label="Fermer"><X size={17} /></DialogPrimitive.Close>
        <DialogPrimitive.Title>Retirer vers Mobile Money</DialogPrimitive.Title>
        <DialogPrimitive.Description>Vous pouvez retirer {formatCfa(soldes.disponible)}. Vérifiez bien le numéro : l’argent part sur ce compte.</DialogPrimitive.Description>
        <form onSubmit={submit}>
          <div className="form-grid">
            <label className="form-full">Montant (FCFA)<input type="number" inputMode="numeric" required min={options.minimum} max={most} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={`Minimum ${options.minimum}`} /></label>
            <button type="button" className="button button-secondary form-full" onClick={() => setAmount(String(most))}>Tout retirer ({formatCfa(most)})</button>
            <label>Opérateur<select required value={mode} onChange={(event) => setMode(event.target.value)}>{options.modes.map((item) => <option key={item.mode} value={item.mode}>{item.label}</option>)}</select></label>
            <label>Numéro ({options.indicatif})<input type="tel" required value={phone} onChange={(event) => setPhone(phoneChars(event.target.value))} placeholder={options.longueurNumero ? `${options.longueurNumero} chiffres` : "Numéro"} /></label>
          </div>
          {formError ? <p className="auth-error" role="alert">{formError}</p> : null}
          <div className="management-form-actions"><button type="button" className="button button-quiet" disabled={saving} onClick={onClose}>Annuler</button><button type="submit" className="button button-dark" disabled={saving}>{saving ? "Envoi…" : `Retirer ${Number(amount) ? formatCfa(Number(amount)) : ""}`}</button></div>
        </form>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>;
}

export function DeliveryWalletView() {
  const { data, error, reload, token } = useLive<DeliveryWallet>(getDeliveryWallet, []);
  const [withdrawing, setWithdrawing] = useState(false);
  const [filter, setFilter] = useState<Filter>("tout");
  const [shown, setShown] = useState(20);
  useEffect(() => setShown(20), [filter]);

  const refresh = async (id: number) => {
    if (!token) return;
    try { await refreshDeliveryWithdrawal(token, id); void reload(); }
    catch (reason) { toast.error(errorText(reason, "Actualisation impossible.")); }
  };
  const movements = data ? [
    ...(filter === "retraits" ? [] : data.gains.map((item) => ({ kind: "gain" as const, date: item.date, item }))),
    ...(filter === "gains" ? [] : data.retraits.map((item) => ({ kind: "retrait" as const, date: item.createdAt, item }))),
  ].sort((a, b) => b.date.localeCompare(a.date)) : [];
  const canWithdraw = Boolean(data && data.soldes.disponible >= data.options.minimum);

  return <div className="management-view dl-view">
    <Heading eyebrow="Portefeuille" title="L’argent de votre service" description="Vos gains sur chaque livraison terminée, et vos retraits vers Mobile Money." />
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {!data && !error ? <OrionLoader label="Chargement du portefeuille…" /> : null}
    {data ? <>
      <section className="dl-wallet">
        <div><span>Total gagné depuis le début</span><strong>{formatCfa(data.soldes.libere)}</strong>
          <dl><div><dt>Aujourd’hui</dt><dd>{formatCfa(data.periodes.aujourdhui)}</dd></div><div><dt>7 derniers jours</dt><dd>{formatCfa(data.periodes.semaine)}</dd></div><div><dt>30 derniers jours</dt><dd>{formatCfa(data.periodes.mois)}</dd></div></dl></div>
        <div className="dl-wallet-action"><button type="button" className="button" disabled={!canWithdraw} onClick={() => setWithdrawing(true)}><ArrowUpRight size={16} /> Retirer</button>
          <small>{canWithdraw ? `Jusqu’à ${formatCfa(Math.min(data.options.maximum, data.soldes.disponible))} maintenant` : `Possible à partir de ${formatCfa(data.options.minimum)} retirables`}</small></div>
      </section>
      <div className="dl-kpis">
        <div className="dl-kpi"><span><WalletCards size={17} /> Retirable maintenant</span><strong>{formatCfa(data.soldes.disponible)}</strong><small>Minimum {formatCfa(data.options.minimum)} par retrait</small></div>
        <div className="dl-kpi"><span><Clock3 size={17} /> Disponible bientôt</span><strong>{formatCfa(data.soldes.enAttenteDelai)}</strong><small>{data.soldes.prochaineDisponibilite ? `Premier gain retirable le ${dateTime(data.soldes.prochaineDisponibilite)}` : `Délai de ${data.options.delaiHeures} h après chaque livraison`}</small></div>
        <div className="dl-kpi"><span><RefreshCw size={17} /> Retraits en cours</span><strong>{formatCfa(data.soldes.enCours)}</strong><small>{data.soldes.enCours ? "En attente de confirmation" : "Aucun retrait en attente"}</small></div>
        <div className="dl-kpi"><span><Check size={17} /> Déjà retiré</span><strong>{formatCfa(data.soldes.retire)}</strong><small>Reçu sur Mobile Money</small></div>
      </div>
      <section className="panel dl-panel">
        <div className="panel-heading"><div><h2>Historique</h2></div><div className="dl-tabs dl-tabs-compact" role="tablist">{FILTERS.map((item) => <button type="button" role="tab" aria-selected={filter === item.id} key={item.id} className={filter === item.id ? "is-active" : ""} onClick={() => setFilter(item.id)}>{item.label}</button>)}</div></div>
        {movements.length ? <div className="dl-withdrawals">{movements.slice(0, shown).map((movement) => movement.kind === "gain"
          ? <div key={`g${movement.item.id}`} className="dl-withdrawal"><i className="dl-movement is-in"><ArrowDownLeft size={16} /></i><div><strong>Livraison {movement.item.reference}</strong><small>{dateTime(movement.date)}{movement.item.livreur ? ` · ${movement.item.livreur}` : ""}</small>{movement.item.disponibleLe ? <small>Retirable le {dateTime(movement.item.disponibleLe)}</small> : null}</div><b className="is-in">+{formatCfa(movement.item.montant)}</b></div>
          : <div key={`r${movement.item.id}`} className="dl-withdrawal"><i className="dl-movement"><ArrowUpRight size={16} /></i><div><strong>Retrait vers {movement.item.telephone}</strong><small>{dateTime(movement.date)} · {data.options.modes.find((item) => item.mode === movement.item.mode)?.label ?? movement.item.mode}</small>{movement.item.erreur && movement.item.statut === "echoue" ? <small className="dl-withdrawal-error">{movement.item.erreur}</small> : null}</div>
            <span className={`dl-withdrawal-status is-${movement.item.statut}`}>{WITHDRAWAL_LABEL[movement.item.statut]}</span>{movement.item.statut === "en_cours" ? <button type="button" className="dl-icon-button" aria-label="Vérifier le statut" onClick={() => void refresh(movement.item.id)}><RefreshCw size={15} /></button> : null}<b>−{formatCfa(movement.item.montant)}</b></div>)}
          {movements.length > shown ? <button type="button" className="button button-quiet" onClick={() => setShown((count) => count + 20)}>Voir plus</button> : null}</div>
          : <p className="dl-empty">{filter === "retraits" ? "Aucun retrait pour l’instant." : "Vos gains apparaîtront ici après la première livraison terminée."}</p>}
      </section>
      {withdrawing && token ? <WithdrawalDialog wallet={data} token={token} onClose={() => setWithdrawing(false)} onDone={() => { setWithdrawing(false); void reload(); }} /> : null}
    </> : null}
  </div>;
}
