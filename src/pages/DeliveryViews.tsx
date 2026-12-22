import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  Bell, Bike, Building2, Check, CircleDollarSign, Clock3, ImagePlus, Inbox, MapPin, PackageCheck, Phone, Plus, RefreshCw,
  Smartphone, Store, Timer, Truck, UserPlus, UsersRound, WalletCards, X,
} from "lucide-react";
import { formatCfa, useOrion } from "../OrionContext";
import { getUploadUrl } from "../lib/api";
import { OrionLoader } from "../components/OrionLoader";
import { toast } from "../components/ui/sonner";
import { getNotifications, markAllNotificationsRead, markNotificationRead, type OrionNotification } from "../lib/notification-service";
import {
  DELIVERY_STATUS_LABEL, assignDelivery, claimDelivery, createCourier, createDeliveryManager, getCouriers, getDeliveries, getDeliveryOverview,
  getDeliveryServices, getDeliveryStats, getDeliveryWallet, refreshDeliveryWithdrawal, requestDeliveryWithdrawal, saveDeliveryService,
  setDeliveryServiceStatus, updateCourier,
  type AccountForm, type CourierForm, type CourierRecord, type DeliveryFilter, type DeliveryOverview, type DeliveryPeriod, type DeliveryRecord,
  type DeliveryServiceRecord, type DeliveryStats, type DeliveryWallet,
  type CustomerDelivery,
  type DeliveryStatus,
  type DeliveryGrid, getDeliveryGrid, saveDeliveryGrid,
} from "../lib/delivery-service";

const errorText = (reason: unknown, fallback: string) => reason instanceof Error && reason.message ? reason.message : fallback;
const dateTime = (value: string | null) => value ? new Date(value).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";
const isMapsLink = (value: string | null) => Boolean(value && /^https:\/\//.test(value));

function Heading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="management-heading"><div><span className="public-kicker">{eyebrow}</span><h2>{title}</h2><p>{description}</p></div>{action}</div>;
}

/** Charge une ressource liée au jeton, avec relecture toutes les 30 s pour voir arriver les nouvelles commandes. */
function useLive<T>(load: ((token: string) => Promise<T>) | null, deps: unknown[], refreshMs = 30_000) {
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

function StatusPill({ status }: { status: DeliveryRecord["statut"] }) {
  return <span className={`dl-status dl-status-${status}`}>{DELIVERY_STATUS_LABEL[status]}</span>;
}

// ------------------------------------------------------------------ accueil du gestionnaire

export function DeliveryManagerHome() {
  const navigate = useNavigate();
  const { data, error } = useLive<DeliveryOverview>(getDeliveryOverview, []);
  if (error) return <div className="management-view"><p className="auth-error" role="alert">{error}</p></div>;
  if (!data) return <OrionLoader label="Chargement de votre service…" />;
  const { compteurs } = data;
  return <div className="management-view dl-view">
    <div className="dl-service-banner">
      {data.service.logo ? <img src={getUploadUrl(data.service.logo)} alt="" /> : <span className="dl-service-mark"><Truck size={22} /></span>}
      <div><span className="public-kicker">Service de livraison</span><h2>{data.service.nom}</h2></div>
    </div>
    <div className="dl-kpis">
      <button type="button" className={`dl-kpi ${compteurs.file ? "is-alert" : ""}`} onClick={() => navigate("/dashboard/livraisons?onglet=file")}><span><Inbox size={17} /> Nouvelles commandes</span><strong>{compteurs.file}</strong><small>En attente d’un service</small></button>
      <button type="button" className={`dl-kpi ${compteurs.aAttribuer ? "is-alert" : ""}`} onClick={() => navigate("/dashboard/livraisons?onglet=a_attribuer")}><span><UserPlus size={17} /> À attribuer</span><strong>{compteurs.aAttribuer}</strong><small>Prises en charge, sans livreur</small></button>
      <button type="button" className="dl-kpi" onClick={() => navigate("/dashboard/livraisons?onglet=en_cours")}><span><Truck size={17} /> En cours</span><strong>{compteurs.enCours}</strong><small>{compteurs.livreesAujourdhui} livrée{compteurs.livreesAujourdhui > 1 ? "s" : ""} aujourd’hui</small></button>
      <button type="button" className="dl-kpi" onClick={() => navigate("/dashboard/livreurs")}><span><Bike size={17} /> Livreurs disponibles</span><strong>{compteurs.livreursDisponibles}<em>/{compteurs.livreurs}</em></strong><small>Livreurs actifs</small></button>
      <button type="button" className="dl-kpi" onClick={() => navigate("/dashboard/caisse")}><span><WalletCards size={17} /> Solde retirable</span><strong>{formatCfa(data.soldeDisponible)}</strong><small>Voir la caisse</small></button>
    </div>
    <section className="panel dl-panel">
      <div className="panel-heading"><div><span className="public-kicker">Activité</span><h2>Dernières livraisons</h2></div><button type="button" className="button button-secondary" onClick={() => navigate("/dashboard/livraisons")}>Toutes les livraisons</button></div>
      {data.recentes.length ? <div className="dl-recent">{data.recentes.map((delivery) => <div className="dl-recent-row" key={delivery.id}><strong>{delivery.commande.reference}</strong><span>{delivery.client.nom || "Client"}</span><span>{delivery.livreur?.nom ?? "Sans livreur"}</span><StatusPill status={delivery.statut} /></div>)}</div>
        : <p className="dl-empty">Aucune livraison pour le moment. Les commandes payées avec l’option « Me faire livrer » arrivent dans « Nouvelles commandes », et vous êtes prévenu par notification et par e-mail.</p>}
    </section>
  </div>;
}

// ------------------------------------------------------------------ livraisons

const TABS: Array<{ id: DeliveryFilter; label: string }> = [
  { id: "file", label: "Nouvelles commandes" },
  { id: "a_attribuer", label: "À attribuer" },
  { id: "en_cours", label: "En cours" },
  { id: "livrees", label: "Livrées" },
  { id: "toutes", label: "Toutes" },
];

export function DeliveriesView() {
  const navigate = useNavigate();
  const initial = new URLSearchParams(window.location.search).get("onglet") as DeliveryFilter | null;
  const [tab, setTab] = useState<DeliveryFilter>(TABS.some((item) => item.id === initial) ? initial! : "file");
  const { data, setData, error, reload, token } = useLive<DeliveryRecord[]>((value) => getDeliveries(value, tab), [tab]);
  const [couriers, setCouriers] = useState<CourierRecord[]>([]);
  const [busy, setBusy] = useState<number | null>(null);
  const [choice, setChoice] = useState<Record<number, string>>({});

  useEffect(() => { if (token) getCouriers(token).then(setCouriers).catch(() => setCouriers([])); }, [token]);
  const activeCouriers = couriers.filter((courier) => courier.statut === "actif");

  const changeTab = (next: DeliveryFilter) => { setTab(next); navigate(`/dashboard/livraisons?onglet=${next}`, { replace: true }); };
  const claim = async (delivery: DeliveryRecord) => {
    if (!token) return;
    setBusy(delivery.id);
    try { await claimDelivery(token, delivery.id); toast.success(`Commande ${delivery.commande.reference} prise en charge. Attribuez-la maintenant à un livreur.`); setData((items) => items?.filter((item) => item.id !== delivery.id) ?? items); }
    catch (reason) { toast.error(errorText(reason, "Prise en charge impossible.")); void reload(); }
    finally { setBusy(null); }
  };
  const assign = async (delivery: DeliveryRecord) => {
    const livreurId = Number(choice[delivery.id] ?? delivery.livreur?.id ?? 0);
    if (!token || !livreurId) { toast.error("Choisissez d’abord un livreur."); return; }
    setBusy(delivery.id);
    try {
      const updated = await assignDelivery(token, delivery.id, livreurId);
      toast.success(`${updated.livreur?.nom ?? "Le livreur"} a reçu la course ${updated.commande.reference}.`);
      setData((items) => tab === "a_attribuer" ? items?.filter((item) => item.id !== delivery.id) ?? items : items?.map((item) => item.id === delivery.id ? updated : item) ?? items);
    } catch (reason) { toast.error(errorText(reason, "Attribution impossible.")); }
    finally { setBusy(null); }
  };

  return <div className="management-view dl-view">
    <Heading eyebrow="Livraisons" title="Commandes à livrer" description="Prenez en charge les nouvelles commandes, puis attribuez chacune à un de vos livreurs." action={<button type="button" className="button button-secondary" onClick={() => void reload()}><RefreshCw size={15} /> Actualiser</button>} />
    <div className="dl-tabs" role="tablist">{TABS.map((item) => <button type="button" role="tab" aria-selected={tab === item.id} key={item.id} className={tab === item.id ? "is-active" : ""} onClick={() => changeTab(item.id)}>{item.label}</button>)}</div>
    {tab === "file" ? <p className="dl-hint">Ces commandes sont visibles par tous les services de livraison. La première équipe qui clique sur « Prendre en charge » la récupère. Le téléphone du client s’affiche après la prise en charge.</p> : null}
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {!data && !error ? <OrionLoader label="Chargement des livraisons…" /> : null}
    {data && !data.length ? <p className="dl-empty">{tab === "file" ? "Aucune nouvelle commande à livrer pour l’instant. Cette liste se met à jour toute seule." : "Aucune livraison dans cette liste."}</p> : null}
    {data?.length ? <div className="dl-list">{data.map((delivery) => {
      const canAssign = delivery.serviceLivraisonId && (delivery.statut === "a_attribuer" || delivery.statut === "attribuee");
      return <article className="dl-card" key={delivery.id}>
        <header><div><strong>{delivery.commande.reference}</strong><small>Payée le {dateTime(delivery.dates.creee)} · {formatCfa(delivery.commande.montant)}</small></div><StatusPill status={delivery.statut} /></header>
        <div className="dl-card-route">
          <div><span><Store size={15} /> Récupérer chez</span>{delivery.boutiques.length ? delivery.boutiques.map((shop) => <p key={shop.id}><strong>{shop.nom}</strong>{shop.adresse ? ` — ${shop.adresse}` : ""}{isMapsLink(shop.localisation) ? <> · <a href={shop.localisation!} target="_blank" rel="noreferrer">Voir sur la carte</a></> : null}</p>) : <p>Boutique non renseignée</p>}</div>
          <div><span><MapPin size={15} /> Livrer à</span><p><strong>{delivery.client.nom || "Client"}</strong>{delivery.client.telephone ? <> · <a href={`tel:${delivery.client.telephone.replace(/\s/g, "")}`}>{delivery.client.telephone}</a></> : null}</p><p>{isMapsLink(delivery.adresse) ? <a href={delivery.adresse!} target="_blank" rel="noreferrer">Ouvrir la position du client</a> : delivery.adresse || "Adresse non renseignée"}</p></div>
        </div>
        {delivery.commande.articles.length ? <p className="dl-card-items">{delivery.commande.articles.join(", ")}</p> : null}
        <footer>
          {delivery.livreur ? <span className="dl-card-courier"><Bike size={15} /> {delivery.livreur.nom}{delivery.livreur.telephone ? ` · ${delivery.livreur.telephone}` : ""}</span> : <span className="dl-card-courier is-empty">Aucun livreur</span>}
          {!delivery.serviceLivraisonId ? <button type="button" className="button button-dark" disabled={busy === delivery.id} onClick={() => void claim(delivery)}><Check size={15} /> {busy === delivery.id ? "Prise en charge…" : "Prendre en charge"}</button> : null}
          {canAssign ? <div className="dl-assign">
            <select aria-label={`Livreur pour ${delivery.commande.reference}`} value={choice[delivery.id] ?? String(delivery.livreur?.id ?? "")} onChange={(event) => setChoice((current) => ({ ...current, [delivery.id]: event.target.value }))}>
              <option value="">{activeCouriers.length ? "Choisir un livreur" : "Ajoutez d’abord un livreur"}</option>
              {activeCouriers.map((courier) => <option key={courier.id} value={courier.id}>{courier.prenom} {courier.nom} — {courier.disponible ? "disponible" : "indisponible"}{courier.livraisonsEnCours ? `, ${courier.livraisonsEnCours} en cours` : ""}</option>)}
            </select>
            <button type="button" className="button button-dark" disabled={busy === delivery.id || !activeCouriers.length} onClick={() => void assign(delivery)}>{delivery.livreur ? "Changer" : "Attribuer"}</button>
          </div> : null}
        </footer>
      </article>;
    })}</div> : null}
  </div>;
}

// ------------------------------------------------------------------ livreurs

const emptyCourier: CourierForm = { prenom: "", nom: "", email: "", telephone: "", motDePasse: "", vehicule: "moto", immatriculation: "" };

export function CouriersView() {
  const { data, setData, error, token } = useLive<CourierRecord[]>(getCouriers, [], 0);
  const [form, setForm] = useState<CourierForm>(emptyCourier);
  const [editing, setEditing] = useState<CourierRecord | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const startCreate = () => { setEditing(null); setForm(emptyCourier); setFormError(""); setOpen(true); };
  const startEdit = (courier: CourierRecord) => { setEditing(courier); setForm({ prenom: courier.prenom, nom: courier.nom, email: courier.email, telephone: courier.telephone, motDePasse: "", vehicule: courier.vehicule, immatriculation: courier.immatriculation ?? "" }); setFormError(""); setOpen(true); };
  const update = (key: keyof CourierForm, value: string) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setSaving(true); setFormError("");
    try {
      if (editing) {
        const { email: _email, ...changes } = form;
        const saved = await updateCourier(token, editing.id, changes);
        setData((items) => items?.map((item) => item.id === saved.id ? { ...item, ...saved } : item) ?? items);
        toast.success(form.motDePasse ? "Livreur modifié. Communiquez-lui son nouveau mot de passe." : "Livreur modifié.");
      } else {
        const saved = await createCourier(token, form);
        setData((items) => [saved, ...(items ?? [])]);
        toast.success(`Compte créé. ${saved.prenom} se connecte dans l’app Orion avec ${saved.email} et le mot de passe choisi.`);
      }
      setOpen(false);
    } catch (reason) { setFormError(errorText(reason, "Enregistrement impossible.")); }
    finally { setSaving(false); }
  };
  const toggle = async (courier: CourierRecord) => {
    if (!token) return;
    try {
      const saved = await updateCourier(token, courier.id, { statut: courier.statut === "actif" ? "suspendu" : "actif" });
      setData((items) => items?.map((item) => item.id === saved.id ? { ...item, ...saved } : item) ?? items);
      toast.success(saved.statut === "actif" ? "Livreur réactivé." : "Livreur suspendu : il ne peut plus se connecter.");
    } catch (reason) { toast.error(errorText(reason, "Changement impossible.")); }
  };

  return <div className="management-view dl-view">
    <Heading eyebrow="Équipe" title="Livreurs" description="Créez les comptes de vos livreurs avec leur mot de passe : ils se connectent dans l’app Orion et n’ont plus qu’à livrer." action={<button type="button" className="button button-dark" onClick={startCreate}><Plus size={15} /> Ajouter un livreur</button>} />
    {open ? <form className="panel dl-form" onSubmit={submit}>
      <div className="panel-heading"><div><span className="public-kicker">{editing ? "Modifier" : "Nouveau livreur"}</span><h2>{editing ? `${editing.prenom} ${editing.nom}` : "Compte livreur"}</h2></div><button type="button" className="dl-icon-button" aria-label="Fermer" onClick={() => setOpen(false)}><X size={17} /></button></div>
      <div className="form-grid">
        <label>Prénom<input required value={form.prenom} onChange={(event) => update("prenom", event.target.value)} maxLength={80} /></label>
        <label>Nom<input required value={form.nom} onChange={(event) => update("nom", event.target.value)} maxLength={80} /></label>
        <label>E-mail de connexion<input type="email" required={!editing} disabled={Boolean(editing)} value={form.email} onChange={(event) => update("email", event.target.value)} placeholder="prenom.nom@exemple.com" /></label>
        <label>Téléphone<input type="tel" required value={form.telephone} onChange={(event) => update("telephone", event.target.value)} placeholder="+228 90 00 00 00" maxLength={30} /></label>
        <label>Véhicule<select value={form.vehicule} onChange={(event) => update("vehicule", event.target.value)}><option value="moto">Moto</option><option value="voiture">Voiture</option><option value="velo">Vélo</option><option value="tricycle">Tricycle</option></select></label>
        <label>Immatriculation<input value={form.immatriculation} onChange={(event) => update("immatriculation", event.target.value)} placeholder="Facultatif" maxLength={30} /></label>
        <label className="form-full">{editing ? "Nouveau mot de passe (laisser vide pour le garder)" : "Mot de passe"}<input type="text" autoComplete="new-password" required={!editing} minLength={editing ? undefined : 8} value={form.motDePasse} onChange={(event) => update("motDePasse", event.target.value)} placeholder="8 caractères minimum" /></label>
      </div>
      {formError ? <p className="auth-error" role="alert">{formError}</p> : null}
      <div className="management-form-actions"><button type="button" className="button button-quiet" onClick={() => setOpen(false)}>Annuler</button><button type="submit" className="button button-dark" disabled={saving}>{saving ? "Enregistrement…" : editing ? "Enregistrer" : "Créer le compte"} <Check size={15} /></button></div>
    </form> : null}
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {!data && !error ? <OrionLoader label="Chargement des livreurs…" /> : null}
    {data && !data.length && !open ? <p className="dl-empty">Aucun livreur pour l’instant. Ajoutez votre premier livreur pour pouvoir lui attribuer des commandes.</p> : null}
    {data?.length ? <div className="dl-couriers">{data.map((courier) => <article key={courier.id} className={`dl-courier ${courier.statut === "suspendu" ? "is-suspended" : ""}`}>
      <span className="dl-courier-avatar">{`${courier.prenom[0] ?? ""}${courier.nom[0] ?? ""}`.toUpperCase()}</span>
      <div className="dl-courier-main"><strong>{courier.prenom} {courier.nom}</strong><small><Phone size={12} /> {courier.telephone} · {courier.email}</small><small><Bike size={12} /> {courier.vehicule}{courier.immatriculation ? ` · ${courier.immatriculation}` : ""}</small></div>
      <div className="dl-courier-stats"><span>{courier.livraisonsEnCours} en cours</span><span>{courier.livraisonsTerminees} livrée{courier.livraisonsTerminees > 1 ? "s" : ""}</span></div>
      <span className={`dl-availability ${courier.statut === "suspendu" ? "is-off" : courier.disponible ? "is-on" : ""}`}>{courier.statut === "suspendu" ? "Suspendu" : courier.disponible ? "Disponible" : "Indisponible"}</span>
      <div className="dl-courier-actions"><button type="button" className="button button-secondary" onClick={() => startEdit(courier)}>Modifier</button><button type="button" className="button button-secondary" onClick={() => void toggle(courier)}>{courier.statut === "actif" ? "Suspendre" : "Réactiver"}</button></div>
    </article>)}</div> : null}
  </div>;
}

// ------------------------------------------------------------------ statistiques

const PERIODS: Array<{ id: DeliveryPeriod; label: string }> = [{ id: "semaine", label: "7 jours" }, { id: "mois", label: "30 jours" }, { id: "annee", label: "12 mois" }];
const bucketLabel = (key: string, period: DeliveryPeriod) => {
  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(year, month - 1, day || 1);
  return period === "annee" ? date.toLocaleDateString("fr-FR", { month: "short" }) : period === "semaine" ? date.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" }) : date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
};

export function DeliveryStatsView() {
  const [period, setPeriod] = useState<DeliveryPeriod>("semaine");
  const { data, error } = useLive<DeliveryStats>((token) => getDeliveryStats(token, period), [period], 0);
  const duration = data?.totaux.dureeMoyenneMinutes;
  return <div className="management-view dl-view">
    <Heading eyebrow="Statistiques" title="Bilan des livraisons" description="Ce que votre service a livré sur la période choisie." action={<div className="dl-tabs dl-tabs-compact" role="tablist">{PERIODS.map((item) => <button type="button" role="tab" aria-selected={period === item.id} key={item.id} className={period === item.id ? "is-active" : ""} onClick={() => setPeriod(item.id)}>{item.label}</button>)}</div>} />
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {!data && !error ? <OrionLoader label="Calcul des statistiques…" /> : null}
    {data ? <>
      <div className="dl-kpis">
        <div className="dl-kpi"><span><Inbox size={17} /> Prises en charge</span><strong>{data.totaux.recues}</strong><small>{data.totaux.enCours} encore en cours</small></div>
        <div className="dl-kpi"><span><PackageCheck size={17} /> Livrées</span><strong>{data.totaux.livrees}</strong><small>{data.totaux.recues ? Math.round((data.totaux.livrees / data.totaux.recues) * 100) : 0} % des prises en charge</small></div>
        <div className="dl-kpi"><span><Timer size={17} /> Durée moyenne</span><strong>{duration === null || duration === undefined ? "—" : duration >= 60 ? `${Math.floor(duration / 60)} h ${duration % 60} min` : `${duration} min`}</strong><small>De la prise en charge à la remise</small></div>
        <div className="dl-kpi"><span><CircleDollarSign size={17} /> Frais encaissés</span><strong>{formatCfa(data.totaux.frais)}</strong><small>{data.totaux.annulees} annulée{data.totaux.annulees > 1 ? "s" : ""}</small></div>
      </div>
      <div className="dl-stats-grid">
        <section className="panel dl-panel"><div className="panel-heading"><div><span className="public-kicker">Évolution</span><h2>Livraisons par {data.periode === "annee" ? "mois" : "jour"}</h2></div><span className="dl-legend"><i className="is-done" /> Livrées <i /> Prises en charge</span></div>
          <div className="dl-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.serie.map((row) => ({ ...row, label: bucketLabel(row.periode, data.periode) }))} margin={{ top: 12, right: 8, left: -22, bottom: 0 }}><CartesianGrid stroke="#eee5e8" vertical={false} /><XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} interval="preserveStartEnd" /><YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={11} /><Tooltip cursor={{ fill: "rgba(138,21,56,.05)" }} formatter={(value, name) => [value, name === "livrees" ? "Livrées" : "Prises en charge"]} /><Bar dataKey="recues" fill="#E8A93A" radius={[4, 4, 0, 0]} /><Bar dataKey="livrees" fill="#8A1538" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
        </section>
        <section className="panel dl-panel"><div className="panel-heading"><div><span className="public-kicker">Équipe</span><h2>Livreurs les plus actifs</h2></div></div>
          {data.meilleursLivreurs.length ? <ol className="dl-top">{data.meilleursLivreurs.map((courier) => <li key={courier.id}><span>{courier.nom}</span><strong>{courier.livrees}</strong></li>)}</ol> : <p className="dl-empty">Aucune livraison terminée sur cette période.</p>}
        </section>
      </div>
    </> : null}
  </div>;
}

// ------------------------------------------------------------------ caisse

const WITHDRAWAL_LABEL = { en_cours: "En cours", envoye: "Envoyé", echoue: "Échoué" } as const;

export function DeliveryWalletView() {
  const { data, error, reload, token } = useLive<DeliveryWallet>(getDeliveryWallet, [], 0);
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  useEffect(() => { if (data && !mode) setMode(data.options.modes[0]?.mode ?? ""); }, [data, mode]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setSaving(true); setFormError("");
    try {
      const withdrawal = await requestDeliveryWithdrawal(token, { montant: Number(amount), mode, telephone: phone });
      toast.success(withdrawal.statut === "envoye" ? "Retrait envoyé sur le compte Mobile Money." : "Retrait lancé. Il sera confirmé dans quelques minutes.");
      setAmount(""); void reload();
    } catch (reason) { setFormError(errorText(reason, "Le retrait n’a pas pu être lancé.")); }
    finally { setSaving(false); }
  };
  const refresh = async (id: number) => {
    if (!token) return;
    try { await refreshDeliveryWithdrawal(token, id); void reload(); }
    catch (reason) { toast.error(errorText(reason, "Actualisation impossible.")); }
  };

  return <div className="management-view dl-view">
    <Heading eyebrow="Caisse" title="Frais de livraison encaissés" description="Les frais payés par les clients pour vos livraisons terminées. Retirez-les sur un compte Mobile Money." />
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {!data && !error ? <OrionLoader label="Chargement de la caisse…" /> : null}
    {data ? <>
      <div className="dl-kpis">
        <div className="dl-kpi is-primary"><span><WalletCards size={17} /> Retirable maintenant</span><strong>{formatCfa(data.soldes.disponible)}</strong><small>Minimum {formatCfa(data.options.minimum)} par retrait</small></div>
        <div className="dl-kpi"><span><Clock3 size={17} /> Disponible bientôt</span><strong>{formatCfa(data.soldes.enAttenteDelai)}</strong><small>{data.soldes.prochaineDisponibilite ? `Retirable dès le ${dateTime(data.soldes.prochaineDisponibilite)}` : `Délai de ${data.options.delaiHeures} h après chaque livraison`}</small></div>
        <div className="dl-kpi"><span><CircleDollarSign size={17} /> Total encaissé</span><strong>{formatCfa(data.soldes.libere)}</strong><small>Depuis l’ouverture du service</small></div>
        <div className="dl-kpi"><span><Check size={17} /> Déjà retiré</span><strong>{formatCfa(data.soldes.retire)}</strong><small>{data.soldes.enCours ? `${formatCfa(data.soldes.enCours)} en cours d’envoi` : "Aucun retrait en attente"}</small></div>
      </div>
      <div className="dl-stats-grid">
        <form className="panel dl-panel" onSubmit={submit}>
          <div className="panel-heading"><div><span className="public-kicker">Retrait FedaPay</span><h2>Retirer vers Mobile Money</h2></div></div>
          <div className="form-grid">
            <label>Montant (FCFA)<input type="number" inputMode="numeric" required min={data.options.minimum} max={Math.min(data.options.maximum, data.soldes.disponible) || undefined} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={String(data.options.minimum)} /></label>
            <label>Opérateur<select required value={mode} onChange={(event) => setMode(event.target.value)}>{data.options.modes.map((item) => <option key={item.mode} value={item.mode}>{item.label}</option>)}</select></label>
            <label className="form-full">Numéro Mobile Money ({data.options.indicatif}){" "}<input type="tel" required value={phone} onChange={(event) => setPhone(event.target.value)} placeholder={data.options.longueurNumero ? `${data.options.longueurNumero} chiffres, sans l’indicatif` : "Numéro"} /></label>
          </div>
          {formError ? <p className="auth-error" role="alert">{formError}</p> : null}
          <div className="management-form-actions"><button type="submit" className="button button-dark" disabled={saving || data.soldes.disponible < data.options.minimum}>{saving ? "Envoi…" : "Retirer"}</button></div>
        </form>
        <section className="panel dl-panel"><div className="panel-heading"><div><span className="public-kicker">Historique</span><h2>Retraits</h2></div></div>
          {data.retraits.length ? <div className="dl-withdrawals">{data.retraits.map((item) => <div key={item.id} className="dl-withdrawal"><div><strong>{formatCfa(item.montant)}</strong><small>{dateTime(item.createdAt)} · {item.telephone}</small>{item.erreur && item.statut === "echoue" ? <small className="dl-withdrawal-error">{item.erreur}</small> : null}</div><span className={`dl-withdrawal-status is-${item.statut}`}>{WITHDRAWAL_LABEL[item.statut]}</span>{item.statut === "en_cours" ? <button type="button" className="dl-icon-button" aria-label="Vérifier le statut" onClick={() => void refresh(item.id)}><RefreshCw size={15} /></button> : null}</div>)}</div> : <p className="dl-empty">Aucun retrait pour l’instant.</p>}
        </section>
      </div>
    </> : null}
  </div>;
}

// ------------------------------------------------------------------ notifications

export function DeliveryNotificationsView() {
  const navigate = useNavigate();
  const { data, setData, error, token } = useLive(getNotifications, []);
  const open = async (item: OrionNotification) => {
    if (token && !item.readAt) { try { setData(await markNotificationRead(item.id, token)); } catch { /* la navigation reste possible */ } }
    navigate(item.type === "delivery_new" ? "/dashboard/livraisons?onglet=file" : "/dashboard/livraisons");
  };
  const readAll = async () => { if (token) { try { setData(await markAllNotificationsRead(token)); } catch (reason) { toast.error(errorText(reason, "Action impossible.")); } } };
  return <div className="management-view dl-view">
    <Heading eyebrow="Notifications" title="Ce qui s’est passé" description="Nouvelles commandes à livrer et suivi de vos courses. Vous recevez aussi chaque nouvelle commande par e-mail." action={data?.unreadCount ? <button type="button" className="button button-secondary" onClick={() => void readAll()}><Check size={15} /> Tout marquer comme lu</button> : undefined} />
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {!data && !error ? <OrionLoader label="Chargement des notifications…" /> : null}
    {data && !data.items.length ? <p className="dl-empty">Aucune notification pour le moment.</p> : null}
    {data?.items.length ? <div className="dl-notifications">{data.items.map((item) => <button type="button" key={item.id} className={`dl-notification ${item.readAt ? "" : "is-unread"}`} onClick={() => void open(item)}><span className="dl-notification-icon">{item.type === "delivery_new" ? <Inbox size={17} /> : <Bell size={17} />}</span><span><strong>{item.title}</strong><small>{item.message}</small></span><time>{dateTime(item.createdAt)}</time></button>)}</div> : null}
  </div>;
}

// ------------------------------------------------------------------ livreur sur le web

export function CourierWebNotice() {
  return <div className="management-view dl-view"><section className="panel dl-courier-notice"><Smartphone size={30} /><h2>Votre espace livreur est dans l’app Orion</h2><p>Connectez-vous dans l’application mobile Orion avec cette même adresse e-mail et ce mot de passe pour voir vos courses, indiquer que vous avez récupéré un colis et partir livrer.</p></section></div>;
}

// ------------------------------------------------------------------ administration Orion : services de livraison

const emptyService = { nom: "", telephone: "", email: "", adresse: "" };
const emptyManager: AccountForm = { prenom: "", nom: "", email: "", telephone: "", motDePasse: "" };

export function AdminDeliveryServicesView() {
  const { data, setData, error, reload, token } = useLive<DeliveryServiceRecord[]>(getDeliveryServices, [], 0);
  const [form, setForm] = useState(emptyService);
  const [logo, setLogo] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState("");
  const [editing, setEditing] = useState<DeliveryServiceRecord | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [managerFor, setManagerFor] = useState<number | null>(null);
  const [manager, setManager] = useState<AccountForm>(emptyManager);
  const [managerError, setManagerError] = useState("");

  useEffect(() => {
    if (!logo) { setLogoPreview(""); return; }
    const url = URL.createObjectURL(logo);
    setLogoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logo]);

  const startCreate = () => { setEditing(null); setForm(emptyService); setLogo(null); setFormError(""); setOpen(true); };
  const startEdit = (service: DeliveryServiceRecord) => { setEditing(service); setForm({ nom: service.nom, telephone: service.telephone ?? "", email: service.email ?? "", adresse: service.adresse ?? "" }); setLogo(null); setFormError(""); setOpen(true); };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setSaving(true); setFormError("");
    try {
      await saveDeliveryService(token, form, logo, editing?.id);
      toast.success(editing ? "Service de livraison modifié." : "Service de livraison ajouté. Créez maintenant son gestionnaire.");
      setOpen(false); void reload();
    } catch (reason) { setFormError(errorText(reason, "Enregistrement impossible.")); }
    finally { setSaving(false); }
  };
  const toggle = async (service: DeliveryServiceRecord) => {
    if (!token) return;
    try {
      const saved = await setDeliveryServiceStatus(token, service, service.statut === "actif" ? "suspendu" : "actif");
      setData((items) => items?.map((item) => item.id === saved.id ? { ...item, statut: saved.statut } : item) ?? items);
      toast.success(saved.statut === "actif" ? "Service réactivé." : "Service suspendu : ses comptes ne peuvent plus se connecter.");
    } catch (reason) { toast.error(errorText(reason, "Changement impossible.")); }
  };
  const submitManager = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || managerFor === null) return;
    setManagerError("");
    try {
      await createDeliveryManager(token, managerFor, manager);
      toast.success(`Gestionnaire créé. Donnez-lui ${manager.email} et le mot de passe provisoire : il choisira le sien à sa première connexion.`);
      setManagerFor(null); setManager(emptyManager); void reload();
    } catch (reason) { setManagerError(errorText(reason, "Création impossible.")); }
  };

  return <div className="management-view admin-management-view dl-view">
    <Heading eyebrow="Livraison" title="Services de livraison" description="Ajoutez les entreprises de livraison partenaires d’Orion, avec leur logo, puis créez le compte de leur gestionnaire." action={<button type="button" className="button button-dark" onClick={startCreate}><Plus size={15} /> Ajouter un service</button>} />
    {open ? <form className="panel dl-form" onSubmit={submit}>
      <div className="panel-heading"><div><span className="public-kicker">{editing ? "Modifier" : "Nouveau service"}</span><h2>{editing ? editing.nom : "Service de livraison"}</h2></div><button type="button" className="dl-icon-button" aria-label="Fermer" onClick={() => setOpen(false)}><X size={17} /></button></div>
      <div className="dl-service-form">
        <label className="dl-logo-picker">{logoPreview || editing?.logo ? <img src={logoPreview || getUploadUrl(editing?.logo ?? "")} alt="Aperçu du logo" /> : <span><ImagePlus size={22} /><small>Logo</small></span>}<input type="file" accept="image/*" onChange={(event) => { const file = event.currentTarget.files?.[0] ?? null; event.currentTarget.value = ""; if (file) setLogo(file); }} /><em>{logo ? logo.name : editing?.logo ? "Changer le logo" : "Choisir un logo"}</em></label>
        <div className="form-grid">
          <label>Nom du service<input required value={form.nom} onChange={(event) => setForm({ ...form, nom: event.target.value })} placeholder="Ex. Lomé Express" maxLength={120} /></label>
          <label>Téléphone<input type="tel" value={form.telephone} onChange={(event) => setForm({ ...form, telephone: event.target.value })} placeholder="+228 …" maxLength={30} /></label>
          <label>E-mail<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} maxLength={160} /></label>
          <label>Adresse<input value={form.adresse} onChange={(event) => setForm({ ...form, adresse: event.target.value })} placeholder="Quartier, ville" maxLength={255} /></label>
        </div>
      </div>
      {formError ? <p className="auth-error" role="alert">{formError}</p> : null}
      <div className="management-form-actions"><button type="button" className="button button-quiet" onClick={() => setOpen(false)}>Annuler</button><button type="submit" className="button button-dark" disabled={saving}>{saving ? "Enregistrement…" : editing ? "Enregistrer" : "Ajouter le service"} <Check size={15} /></button></div>
    </form> : null}
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {!data && !error ? <OrionLoader label="Chargement des services…" /> : null}
    {data && !data.length && !open ? <p className="dl-empty">Aucun service de livraison. Ajoutez le premier partenaire pour que les clients puissent se faire livrer.</p> : null}
    {data?.length ? <div className="dl-services">{data.map((service) => <article key={service.id} className={`panel dl-service ${service.statut === "suspendu" ? "is-suspended" : ""}`}>
      <header>{service.logo ? <img src={getUploadUrl(service.logo)} alt="" /> : <span className="dl-service-mark"><Building2 size={20} /></span>}<div><strong>{service.nom}</strong><small>{[service.telephone, service.email, service.adresse].filter(Boolean).join(" · ") || "Coordonnées non renseignées"}</small></div><span className={`dl-availability ${service.statut === "actif" ? "is-on" : "is-off"}`}>{service.statut === "actif" ? "Actif" : "Suspendu"}</span></header>
      <div className="dl-service-figures"><span><UsersRound size={14} /> {service.gestionnaires.length} gestionnaire{service.gestionnaires.length > 1 ? "s" : ""}</span><span><Bike size={14} /> {service.livreurs} livreur{service.livreurs > 1 ? "s" : ""}</span><span><PackageCheck size={14} /> {service.livraisonsTerminees} livrée{service.livraisonsTerminees > 1 ? "s" : ""}</span></div>
      {service.gestionnaires.length ? <ul className="dl-managers">{service.gestionnaires.map((item) => <li key={item.id}><strong>{item.prenom} {item.nom}</strong><small>{item.email}{item.telephone ? ` · ${item.telephone}` : ""}</small></li>)}</ul> : <p className="dl-hint">Aucun gestionnaire : ce service ne peut pas encore recevoir de commandes.</p>}
      {managerFor === service.id ? <form className="dl-manager-form" onSubmit={submitManager}>
        <div className="form-grid">
          <label>Prénom<input required value={manager.prenom} onChange={(event) => setManager({ ...manager, prenom: event.target.value })} /></label>
          <label>Nom<input required value={manager.nom} onChange={(event) => setManager({ ...manager, nom: event.target.value })} /></label>
          <label>E-mail de connexion<input type="email" required value={manager.email} onChange={(event) => setManager({ ...manager, email: event.target.value })} /></label>
          <label>Téléphone<input type="tel" required value={manager.telephone} onChange={(event) => setManager({ ...manager, telephone: event.target.value })} /></label>
          <label className="form-full">Mot de passe provisoire<input type="text" autoComplete="new-password" required minLength={8} value={manager.motDePasse} onChange={(event) => setManager({ ...manager, motDePasse: event.target.value })} placeholder="8 caractères minimum" /><small className="form-hint">Le gestionnaire choisira son propre mot de passe à sa première connexion.</small></label>
        </div>
        {managerError ? <p className="auth-error" role="alert">{managerError}</p> : null}
        <div className="management-form-actions"><button type="button" className="button button-quiet" onClick={() => setManagerFor(null)}>Annuler</button><button type="submit" className="button button-dark">Créer le gestionnaire</button></div>
      </form> : null}
      <footer><button type="button" className="button button-secondary" onClick={() => { setManagerFor(service.id); setManager(emptyManager); setManagerError(""); }}><UserPlus size={15} /> Ajouter un gestionnaire</button><button type="button" className="button button-secondary" onClick={() => startEdit(service)}>Modifier</button><button type="button" className="button button-secondary" onClick={() => void toggle(service)}>{service.statut === "actif" ? "Suspendre" : "Réactiver"}</button></footer>
    </article>)}</div> : null}
    <DeliveryGridPanel />
  </div>;
}

const num = (value: string) => (value.trim() === "" ? NaN : Number(value.replace(",", ".")));

/** Grille de prix des services de livraison + part Orion, réglées par l'administration. */
function DeliveryGridPanel() {
  const { data, setData, error, token } = useLive<DeliveryGrid>(getDeliveryGrid, [], 0);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  if (error) return <p className="auth-error" role="alert">{error}</p>;
  if (!data) return null;
  const grid = data;
  const update = (patch: Partial<DeliveryGrid>) => setData({ ...grid, ...patch });
  const setTranche = (index: number, key: "jusquaKm" | "jour" | "nuit", value: string) =>
    update({ tranches: grid.tranches.map((row, i) => i === index ? { ...row, [key]: num(value) } : row) });
  const last = grid.tranches[grid.tranches.length - 1];
  const example = (distance: number, night: boolean) => {
    const km = Math.round(distance);
    const slot = night ? "nuit" : "jour";
    const row = grid.tranches.find((item) => km <= item.jusquaKm);
    const service = row ? row[slot] : last ? last[slot] + Math.ceil(km - last.jusquaKm) * grid.parKmAuDela[slot] : NaN;
    return service + (night ? grid.fraisOrionNuit : grid.fraisOrionJour);
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setSaving(true); setFormError("");
    try { setData(await saveDeliveryGrid(token, grid)); toast.success("Grille de livraison enregistrée. Elle s’applique aux prochaines commandes."); }
    catch (reason) { setFormError(errorText(reason, "Enregistrement impossible.")); }
    finally { setSaving(false); }
  };
  const field = (value: number) => (Number.isFinite(value) ? String(value) : "");
  return <form className="panel dl-form dl-grid-form" onSubmit={submit}>
    <div className="panel-heading"><div><span className="public-kicker">Prix de livraison</span><h2>Grille des services</h2><p className="dl-hint">Ce que touche le service de livraison selon la distance par la route, arrondie au km le plus proche. La part Orion s’ajoute au prix payé par le client.</p></div></div>
    {grid.provisoire ? <p className="delivery-quote is-error" role="status">Grille provisoire : remplacez-la par la vraie grille des services avant d’ouvrir la livraison.</p> : null}
    <table className="dl-grid-table">
      <thead><tr><th scope="col">Jusqu’à (km)</th><th scope="col">Jour (F)</th><th scope="col">Nuit (F)</th><th scope="col"><span className="sr-only">Retirer</span></th></tr></thead>
      <tbody>{grid.tranches.map((row, index) => <tr key={index}>
        <td><input inputMode="decimal" aria-label={`Tranche ${index + 1}, distance maximale`} value={field(row.jusquaKm)} onChange={(event) => setTranche(index, "jusquaKm", event.target.value)} /></td>
        <td><input inputMode="numeric" aria-label={`Tranche ${index + 1}, prix de jour`} value={field(row.jour)} onChange={(event) => setTranche(index, "jour", event.target.value)} /></td>
        <td><input inputMode="numeric" aria-label={`Tranche ${index + 1}, prix de nuit`} value={field(row.nuit)} onChange={(event) => setTranche(index, "nuit", event.target.value)} /></td>
        <td><button type="button" className="dl-icon-button" aria-label={`Retirer la tranche ${index + 1}`} disabled={grid.tranches.length === 1} onClick={() => update({ tranches: grid.tranches.filter((_, i) => i !== index) })}><X size={15} /></button></td>
      </tr>)}</tbody>
    </table>
    <button type="button" className="button button-secondary dl-grid-add" onClick={() => update({ tranches: [...grid.tranches, { jusquaKm: (last?.jusquaKm ?? 0) + 5, jour: last?.jour ?? 0, nuit: last?.nuit ?? 0 }] })}><Plus size={15} /> Ajouter une tranche</button>
    <div className="form-grid">
      <label>Au-delà, par km (jour)<input inputMode="numeric" value={field(grid.parKmAuDela.jour)} onChange={(event) => update({ parKmAuDela: { ...grid.parKmAuDela, jour: num(event.target.value) } })} /></label>
      <label>Au-delà, par km (nuit)<input inputMode="numeric" value={field(grid.parKmAuDela.nuit)} onChange={(event) => update({ parKmAuDela: { ...grid.parKmAuDela, nuit: num(event.target.value) } })} /></label>
      <label>Distance maximale (km)<input inputMode="decimal" value={field(grid.distanceMaxKm)} onChange={(event) => update({ distanceMaxKm: num(event.target.value) })} /></label>
      <label>Nuit de … à … (heures)<span className="dl-grid-hours"><input inputMode="numeric" aria-label="Début de la nuit" value={field(grid.nuitDebut)} onChange={(event) => update({ nuitDebut: num(event.target.value) })} /><span>h à</span><input inputMode="numeric" aria-label="Fin de la nuit" value={field(grid.nuitFin)} onChange={(event) => update({ nuitFin: num(event.target.value) })} /><span>h</span></span></label>
      <label>Part Orion, jour (F)<input inputMode="numeric" value={field(grid.fraisOrionJour)} onChange={(event) => update({ fraisOrionJour: num(event.target.value) })} /><small>200 F maximum</small></label>
      <label>Part Orion, nuit (F)<input inputMode="numeric" value={field(grid.fraisOrionNuit)} onChange={(event) => update({ fraisOrionNuit: num(event.target.value) })} /><small>200 F maximum</small></label>
    </div>
    <p className="dl-hint">Exemple payé par le client : 5 km de jour {formatCfa(example(5, false))}, 5 km de nuit {formatCfa(example(5, true))}.</p>
    {formError ? <p className="auth-error" role="alert">{formError}</p> : null}
    <div className="management-form-actions"><button type="submit" className="button button-dark" disabled={saving}>{saving ? "Enregistrement…" : "Enregistrer la grille"} <Check size={15} /></button></div>
  </form>;
}

const CUSTOMER_STEPS: Array<{ statut: DeliveryStatus; label: string }> = [
  { statut: "a_attribuer", label: "Commande reçue" },
  { statut: "attribuee", label: "Livreur choisi" },
  { statut: "recuperee", label: "Colis récupéré" },
  { statut: "en_route", label: "En route" },
  { statut: "livree", label: "Livrée" },
];

/** Suivi d'une livraison dans « Mes commandes » : le client montre ce QR (ou ces 6 chiffres) au livreur, qui le scanne. */
export function CustomerDeliveryBlock({ delivery, onRefresh }: { delivery: CustomerDelivery; onRefresh: () => void }) {
  const reached = CUSTOMER_STEPS.findIndex((step) => step.statut === delivery.statut);
  return <div className="purchase-remise dl-customer">
    <div className="dl-customer-head"><strong>Livraison · {CUSTOMER_STEPS[reached]?.label ?? "En préparation"}</strong>{delivery.statut !== "livree" ? <button type="button" className="button button-quiet" onClick={onRefresh}>Actualiser</button> : null}</div>
    <ol className="dl-customer-steps" aria-label="Étapes de la livraison">{CUSTOMER_STEPS.map((step, index) => <li key={step.statut} className={index <= reached ? "is-done" : ""}>{step.label}</li>)}</ol>
    <p>{delivery.livreur ? <>Livreur : <strong>{delivery.livreur.nom}</strong>{delivery.service ? ` · ${delivery.service.nom}` : ""}{delivery.livreur.telephone && delivery.statut !== "livree" ? <> · <a href={`tel:${delivery.livreur.telephone.replace(/\s/g, "")}`}>{delivery.livreur.telephone}</a></> : null}</> : "Un service de livraison va prendre votre commande en charge."}</p>
    {delivery.codeRemise ? <div className="dl-customer-code">
      {delivery.qrDataUrl ? <img src={delivery.qrDataUrl} alt="QR de remise de la commande" width={168} height={168} /> : null}
      <div><strong>Votre code de remise</strong><p>À l’arrivée du livreur, montrez-lui ce QR ou dictez-lui ces chiffres. Ne le donnez qu’une fois le colis entre vos mains.</p><span className="dl-customer-digits">{delivery.codeRemise.slice(0, 3)} {delivery.codeRemise.slice(3)}</span></div>
    </div> : null}
    {delivery.statut === "livree" ? <span className="purchase-status">Livrée{delivery.dates.livree ? ` le ${new Date(delivery.dates.livree).toLocaleDateString("fr-FR")}` : ""}</span> : null}
  </div>;
}
