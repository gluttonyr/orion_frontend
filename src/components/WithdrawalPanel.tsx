import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, CheckCircle2, Clock3, Hourglass, RefreshCw, Smartphone, XCircle } from "lucide-react";
import { toast } from "./ui/sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "./ui/alert-dialog";
import { getWithdrawalOptions, getWithdrawals, refreshWithdrawal, requestWithdrawal, type Withdrawal, type WithdrawalOptions } from "../lib/wallet-service";

const money = (value: number) => `${Number(value ?? 0).toLocaleString("fr-FR")} FCFA`;
const STATUS = {
  en_cours: { label: "En cours", tone: "status-gold", icon: Clock3 },
  envoye: { label: "Envoyé", tone: "status-green", icon: CheckCircle2 },
  echoue: { label: "Échoué", tone: "status-coral", icon: XCircle },
} as const;

/** « demain à 14:05 », « aujourd’hui à 18:30 » ou « le 15/11 à 09:00 ». */
function releaseLabel(iso: string | null) {
  if (!iso) return "dans 24 h";
  const date = new Date(iso);
  const time = date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const today = new Date();
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  if (date.toDateString() === today.toDateString()) return `aujourd’hui à ${time}`;
  if (date.toDateString() === tomorrow.toDateString()) return `demain à ${time}`;
  return `le ${date.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })} à ${time}`;
}

/** Retrait des gains libérés vers le Mobile Money du commerçant (payout FedaPay). */
export function WithdrawalPanel({ token, onChanged }: { token: string; onChanged: () => void }) {
  const [options, setOptions] = useState<WithdrawalOptions | null>(null);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [available, setAvailable] = useState(0);
  const [waiting, setWaiting] = useState<{ amount: number; at: string | null }>({ amount: 0, at: null });
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [refreshingId, setRefreshingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const [opts, data] = await Promise.all([getWithdrawalOptions(token), getWithdrawals(token)]);
      setOptions(opts);
      setMode((current) => current || opts.modes[0]?.mode || "");
      setWithdrawals(data.retraits);
      setAvailable(data.soldes.disponible);
      setWaiting({ amount: data.soldes.enAttenteDelai ?? 0, at: data.soldes.prochaineDisponibilite ?? null });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de charger les retraits.");
    }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  const pending = withdrawals.some((item) => item.statut === "en_cours");
  const value = Number(amount.replace(/\s/g, ""));
  const operatorLabel = useMemo(() => options?.modes.find((item) => item.mode === mode)?.label ?? "", [options, mode]);

  const validate = () => {
    if (!options) return "Les retraits ne sont pas disponibles pour le moment.";
    if (pending) return "Un retrait est déjà en cours. Attendez sa confirmation avant d’en demander un autre.";
    if (!Number.isInteger(value) || value < options.minimum) return `Le montant minimum est de ${money(options.minimum)}.`;
    if (value > available) return `Vous pouvez retirer au maximum ${money(available)} pour le moment.${waiting.amount ? ` ${money(waiting.amount)} libérés récemment seront retirables ${releaseLabel(waiting.at)}.` : ""}`;
    if (value > options.maximum) return `Le montant maximum par retrait est de ${money(options.maximum)}.`;
    if (!mode) return "Choisissez votre opérateur Mobile Money.";
    const digits = phone.replace(/\D/g, "");
    if (!digits || (options.longueurNumero && digits.length !== options.longueurNumero)) return `Saisissez un numéro de ${options.longueurNumero ?? ""} chiffres, sans l’indicatif.`;
    return "";
  };

  const askConfirm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = validate();
    setError(message);
    if (!message) setConfirming(true);
  };

  const submit = async () => {
    setSubmitting(true);
    try {
      const created = await requestWithdrawal(token, { montant: value, mode, telephone: phone });
      toast.success(created.statut === "envoye" ? "Retrait envoyé sur votre Mobile Money." : "Retrait lancé. Vous serez notifié dès qu’il est reçu.");
      setAmount("");
      setConfirming(false);
      await load();
      onChanged();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Le retrait n’a pas pu être lancé.";
      setError(message);
      toast.error(message);
      setConfirming(false);
      await load();
    } finally {
      setSubmitting(false);
    }
  };

  const refresh = async (item: Withdrawal) => {
    setRefreshingId(item.id);
    try {
      const updated = await refreshWithdrawal(token, item.id);
      setWithdrawals((list) => list.map((entry) => entry.id === item.id ? updated : entry));
      if (updated.statut !== "en_cours") { await load(); onChanged(); }
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "Impossible de vérifier ce retrait.");
    } finally {
      setRefreshingId(null);
    }
  };

  return (
    <section className="withdrawal">
      <div className="withdrawal-form-card">
        <div className="withdrawal-heading">
          <span className="withdrawal-icon"><ArrowUpRight size={18} /></span>
          <div><h3>Retirer mes gains</h3><p>Envoyez vos montants libérés vers votre compte Mobile Money.</p></div>
        </div>
        <form onSubmit={askConfirm} noValidate>
          <label className="withdrawal-field">
            <span>Montant à retirer</span>
            <div className="withdrawal-amount">
              <input inputMode="numeric" value={amount} onChange={(event) => { setAmount(event.target.value.replace(/[^\d]/g, "")); setError(""); }} placeholder="0" aria-describedby="withdrawal-available" />
              <b>FCFA</b>
              <button type="button" onClick={() => { setAmount(String(Math.min(available, options?.maximum ?? available))); setError(""); }} disabled={!available}>Tout</button>
            </div>
            <small id="withdrawal-available">Retirable maintenant : <strong>{money(available)}</strong>{options ? ` · minimum ${money(options.minimum)}` : ""}</small>
            {waiting.amount > 0 ? <div className="withdrawal-waiting"><Hourglass size={15} /><span><strong>{money(waiting.amount)}</strong> libérés récemment, retirables {releaseLabel(waiting.at)}.</span></div> : null}
          </label>
          <div className="withdrawal-field">
            <span>Opérateur</span>
            <div className="withdrawal-operators" role="radiogroup" aria-label="Opérateur Mobile Money">
              {options?.modes.map((item) => (
                <button type="button" role="radio" aria-checked={mode === item.mode} key={item.mode} className={mode === item.mode ? "is-active" : ""} onClick={() => setMode(item.mode)}>
                  <Smartphone size={15} />{item.label}
                </button>
              ))}
            </div>
          </div>
          <label className="withdrawal-field">
            <span>Numéro Mobile Money</span>
            <div className="withdrawal-phone"><b>{options?.indicatif ?? "+228"}</b><input inputMode="tel" value={phone} onChange={(event) => { setPhone(event.target.value); setError(""); }} placeholder={options?.longueurNumero === 8 ? "90 00 00 00" : "Numéro local"} /></div>
          </label>
          {error ? <p className="auth-error" role="alert">{error}</p> : null}
          <button type="submit" className="withdrawal-submit" disabled={submitting || pending || !available}>
            {pending ? "Un retrait est en cours…" : "Retirer"} <ArrowUpRight size={16} />
          </button>
          <p className="withdrawal-note">Par sécurité, chaque montant devient retirable {options?.delaiHeures ?? 24} h après sa libération (scan du QR par le client). Le virement est effectué par FedaPay, généralement en quelques minutes ; en cas d’échec, le montant revient automatiquement dans votre solde.</p>
        </form>
      </div>

      <div className="withdrawal-history">
        <div className="withdrawal-history-heading"><h3>Historique des retraits</h3><span>{withdrawals.length}</span></div>
        {withdrawals.length === 0 ? <p className="withdrawal-empty">Aucun retrait pour le moment.</p> : (
          <ul>
            {withdrawals.map((item) => {
              const status = STATUS[item.statut] ?? STATUS.en_cours;
              const Icon = status.icon;
              return (
                <li key={item.id}>
                  <span className={`withdrawal-history-icon ${status.tone}`}><Icon size={15} /></span>
                  <div>
                    <strong>{money(item.montant)}</strong>
                    <small>{options?.modes.find((entry) => entry.mode === item.mode)?.label ?? item.mode} · {item.telephone} · {new Date(item.createdAt).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</small>
                    {item.statut === "echoue" && item.erreur ? <small className="withdrawal-error">{item.erreur}</small> : null}
                  </div>
                  <span className={`status-pill ${status.tone}`}>{status.label}</span>
                  {item.statut === "en_cours" ? <button type="button" className="withdrawal-refresh" onClick={() => void refresh(item)} disabled={refreshingId === item.id} aria-label="Vérifier le statut"><RefreshCw size={14} className={refreshingId === item.id ? "is-spinning" : ""} /></button> : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <AlertDialog open={confirming} onOpenChange={(open) => { if (!open && !submitting) setConfirming(false); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer le retrait de {money(value || 0)} ?</AlertDialogTitle>
            <AlertDialogDescription>Le montant sera envoyé via <strong>{operatorLabel}</strong> au numéro <strong>{options?.indicatif} {phone}</strong>. Vérifiez bien le numéro : un envoi vers un mauvais numéro ne peut pas être annulé.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitting}>Annuler</AlertDialogCancel>
            <AlertDialogAction disabled={submitting} onClick={(event) => { event.preventDefault(); void submit(); }}>{submitting ? "Envoi…" : "Confirmer le retrait"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
