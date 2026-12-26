import { Suspense, lazy, useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, Bike, Building2, Check, ImagePlus, Inbox, MapPin, Navigation, PackageCheck, Phone, Plus, RefreshCw, Store, Truck, UserPlus, UsersRound, WalletCards, X } from "lucide-react";
import { formatCfa } from "../OrionContext";
import { getUploadUrl } from "../lib/api";
import { OrionLoader } from "../components/OrionLoader";
import { DeadlineTag } from "../components/DeadlineTag";
import { ManagerPasswordForm } from "../components/ManagerPasswordForm";
import { CourierDialog } from "../components/CourierDialog";
import { DeliveryProgress } from "../components/DeliveryProgress";
import { CourierPhoto, Heading, dateTime, errorText, phoneChars, useLive } from "../components/DeliveryUi";
import { toast } from "../components/ui/sonner";
import type { OrionNotification } from "../lib/notification-service";
import { notificationPath } from "../lib/notification-routing";
import { useNotifications } from "../NotificationsContext";
import {
  DELIVERY_STATUS_LABEL, assignDelivery, claimDelivery, createCourier, createDeliveryManager, getCouriers, getDeliveries, getDeliveryOverview,
  getDeliveryServices, saveDeliveryService, setManagerPassword,
  setDeliveryServiceStatus, updateCourier,
  type AccountForm, type CourierForm, type CourierRecord, type DeliveryFilter, type DeliveryOverview, type DeliveryRecord,
  type DeliveryServiceRecord,
  type DeliveryGrid, getDeliveryGrid, saveDeliveryGrid,
} from "../lib/delivery-service";

const CourierTracking = lazy(() => import("../components/CourierTracking").then((module) => ({ default: module.CourierTracking })));
const isMapsLink = (value: string | null) => Boolean(value && /^https:\/\//.test(value));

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
      <button type="button" className={`dl-kpi ${compteurs.file ? "is-alert" : ""}`} onClick={() => navigate("/dashboard/livraisons?onglet=file")}><span><Inbox size={17} /> Nouvelles commandes</span><strong>{compteurs.file}</strong><small>En attente d’un livreur</small></button>
      <button type="button" className="dl-kpi" onClick={() => navigate("/dashboard/livraisons?onglet=en_cours")}><span><Truck size={17} /> En cours</span><strong>{compteurs.enCours}</strong><small>{compteurs.livreesAujourdhui} livrée{compteurs.livreesAujourdhui > 1 ? "s" : ""} aujourd’hui</small></button>
      <button type="button" className="dl-kpi" onClick={() => navigate("/dashboard/livreurs")}><span><Bike size={17} /> Livreurs disponibles</span><strong>{compteurs.livreursDisponibles}<em>/{compteurs.livreurs}</em></strong><small>Livreurs actifs</small></button>
      <button type="button" className="dl-kpi" onClick={() => navigate("/dashboard/caisse")}><span><WalletCards size={17} /> Solde retirable</span><strong>{formatCfa(data.soldeDisponible)}</strong><small>Voir le portefeuille</small></button>
    </div>
    <section className="panel dl-panel">
      <div className="panel-heading"><div><span className="public-kicker">Activité</span><h2>Dernières livraisons</h2></div><button type="button" className="button button-secondary" onClick={() => navigate("/dashboard/livraisons")}>Toutes les livraisons</button></div>
      {data.recentes.length ? <div className="dl-recent">{data.recentes.map((delivery) => <div className="dl-recent-row" key={delivery.id}><strong>{delivery.commande.reference}</strong><span>{delivery.client.nom || "Client"}</span><span>{delivery.livreur?.nom ?? "Sans livreur"}</span><DeadlineTag delivery={delivery} /><StatusPill status={delivery.statut} /></div>)}</div>
        : <p className="dl-empty">Aucune livraison pour le moment. Les commandes payées avec l’option « Me faire livrer » arrivent dans « Nouvelles commandes », et vous êtes prévenu par notification et par e-mail.</p>}
    </section>
  </div>;
}

// ------------------------------------------------------------------ livraisons

const TABS: Array<{ id: DeliveryFilter; label: string }> = [
  { id: "file", label: "Nouvelles commandes" },
  { id: "en_cours", label: "En cours" },
  { id: "livrees", label: "Livrées" },
  { id: "toutes", label: "Toutes" },
];

export function DeliveriesView() {
  const navigate = useNavigate();
  const initial = new URLSearchParams(window.location.search).get("onglet") as DeliveryFilter | null;
  const [tab, setTab] = useState<DeliveryFilter>(TABS.some((item) => item.id === initial) ? initial! : "file");
  const { data, setData, error, reload, token } = useLive<DeliveryRecord[]>((value) => getDeliveries(value, tab), [tab]);
  const [couriers, setCouriers] = useState<CourierRecord[] | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [choosing, setChoosing] = useState<DeliveryRecord | null>(null);
  /** Livraison suivie sur la carte : une seule à la fois. */
  const [followed, setFollowed] = useState<number | null>(null);

  // Relus avec la liste : disponibilité et courses en cours restent à jour au moment de choisir.
  useEffect(() => { if (token) getCouriers(token).then(setCouriers).catch(() => undefined); }, [token, data]);
  const activeCouriers = (couriers ?? []).filter((courier) => courier.statut === "actif").sort((a, b) => Number(b.disponible) - Number(a.disponible));

  const changeTab = (next: DeliveryFilter) => { setTab(next); navigate(`/dashboard/livraisons?onglet=${next}`, { replace: true }); };
  // Les nombres de commandes par livreur sont relus à l'ouverture : un collègue a pu en attribuer entre-temps.
  const openChoice = (delivery: DeliveryRecord) => {
    setChoosing(delivery);
    if (token) getCouriers(token).then(setCouriers).catch(() => undefined);
  };
  /** Nouvelle commande : la prendre et la confier au livreur se font ensemble. Ensuite, on peut seulement changer de livreur. */
  const assign = async (delivery: DeliveryRecord, courier: CourierRecord) => {
    if (!token) return;
    const isNew = delivery.statut === "a_attribuer";
    setBusy(delivery.id);
    try {
      const updated = await (isNew ? claimDelivery : assignDelivery)(token, delivery.id, courier.id);
      toast.success(`${updated.livreur?.nom ?? "Le livreur"} a reçu la course ${updated.commande.reference}.`);
      setData((items) => tab === "file" ? items?.filter((item) => item.id !== delivery.id) ?? items : items?.map((item) => item.id === delivery.id ? updated : item) ?? items);
    } catch (reason) { toast.error(errorText(reason, isNew ? "Prise en charge impossible." : "Changement impossible.")); void reload(); }
    finally { setBusy(null); setChoosing(null); }
  };

  return <div className="management-view dl-view">
    <Heading eyebrow="Livraisons" title="Commandes à livrer" description="Confiez chaque nouvelle commande à un livreur, puis suivez où il en est." action={<button type="button" className="button button-secondary" onClick={() => void reload()}><RefreshCw size={15} /> Actualiser</button>} />
    <div className="dl-tabs" role="tablist">{TABS.map((item) => <button type="button" role="tab" aria-selected={tab === item.id} key={item.id} className={tab === item.id ? "is-active" : ""} onClick={() => changeTab(item.id)}>{item.label}</button>)}</div>
    {tab === "file" ? <p className="dl-hint">Ces commandes sont visibles par tous les services de livraison. Cliquez sur « Prendre en charge » puis choisissez le livreur : la première équipe à le faire obtient la commande. Vous la retrouvez ensuite dans « En cours », avec le téléphone du client.</p> : null}
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {!data && !error ? <OrionLoader label="Chargement des livraisons…" /> : null}
    {data && !data.length ? <p className="dl-empty">{tab === "file" ? "Aucune nouvelle commande à livrer pour l’instant. Cette liste se met à jour toute seule." : "Aucune livraison dans cette liste."}</p> : null}
    {data?.length ? <div className="dl-list">{data.map((delivery) => {
      const isNew = delivery.statut === "a_attribuer";
      const followable = delivery.statut === "recuperee" || delivery.statut === "en_route";
      const canAssign = isNew || delivery.statut === "attribuee";
      return <article className="dl-card" key={delivery.id}>
        <header><div><strong>{delivery.commande.reference}</strong><small>Payée le {dateTime(delivery.dates.creee)} · {formatCfa(delivery.commande.montant)}</small></div><StatusPill status={delivery.statut} /></header>
        <DeadlineTag delivery={delivery} />
        <div className="dl-card-route">
          <div><span><Store size={15} /> Récupérer chez</span>{delivery.boutiques.length ? delivery.boutiques.map((shop) => <p key={shop.id}><strong>{shop.nom}</strong>{shop.adresse ? ` — ${shop.adresse}` : ""}{isMapsLink(shop.localisation) ? <> · <a href={shop.localisation!} target="_blank" rel="noreferrer">Voir sur la carte</a></> : null}</p>) : <p>Boutique non renseignée</p>}</div>
          <div><span><MapPin size={15} /> Livrer à</span><p><strong>{delivery.client.nom || "Client"}</strong>{delivery.client.telephone ? <> · <a href={`tel:${delivery.client.telephone.replace(/\s/g, "")}`}>{delivery.client.telephone}</a></> : null}</p><p>{isMapsLink(delivery.adresse) ? <a href={delivery.adresse!} target="_blank" rel="noreferrer">Ouvrir la position du client</a> : delivery.adresse || "Adresse non renseignée"}</p></div>
        </div>
        {delivery.commande.articles.length ? <p className="dl-card-items">{delivery.commande.articles.join(", ")}</p> : null}
        <DeliveryProgress delivery={delivery} />
        {followable && followed === delivery.id ? <div className="dl-follow"><Suspense fallback={<p>Chargement de la carte…</p>}><CourierTracking manager delivery={delivery} onChange={() => void reload()} /></Suspense></div> : null}
        <footer>
          {delivery.livreur ? <span className="dl-card-courier"><CourierPhoto name={delivery.livreur.nom} image={delivery.livreur.image} /> <span>{delivery.livreur.nom}{delivery.livreur.telephone ? <a href={`tel:${delivery.livreur.telephone.replace(/\s/g, "")}`}>{delivery.livreur.telephone}</a> : null}</span></span> : <span className="dl-card-courier is-empty">Aucun livreur</span>}
          {followable ? <button type="button" className="button button-dark" aria-expanded={followed === delivery.id} onClick={() => setFollowed(followed === delivery.id ? null : delivery.id)}><Navigation size={15} /> {followed === delivery.id ? "Masquer la carte" : "Suivre le livreur"}</button> : null}
          {canAssign ? <button type="button" className={`button ${isNew ? "button-dark" : "button-secondary"}`} disabled={busy === delivery.id || !couriers} onClick={() => openChoice(delivery)}>{isNew ? <><Check size={15} /> Prendre en charge</> : "Changer de livreur"}</button> : null}
        </footer>
      </article>;
    })}</div> : null}
    {choosing ? <CourierDialog key={choosing.id} delivery={choosing} couriers={activeCouriers} busy={busy === choosing.id} onChoose={(courier) => void assign(choosing, courier)} onAddCourier={() => navigate("/dashboard/livreurs?ajouter=1")} onClose={() => setChoosing(null)} /> : null}
  </div>;
}

// ------------------------------------------------------------------ livreurs

const emptyCourier: CourierForm = { prenom: "", nom: "", email: "", telephone: "", motDePasse: "", vehicule: "moto", immatriculation: "" };

export function CouriersView() {
  const { data, setData, error, token } = useLive<CourierRecord[]>(getCouriers, [], 0);
  const [form, setForm] = useState<CourierForm>(emptyCourier);
  const [editing, setEditing] = useState<CourierRecord | null>(null);
  const [open, setOpen] = useState(() => new URLSearchParams(window.location.search).has("ajouter"));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");
  useEffect(() => {
    if (!photo) { setPhotoPreview(""); return; }
    const url = URL.createObjectURL(photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const startCreate = () => { setEditing(null); setPhoto(null); setForm(emptyCourier); setFormError(""); setOpen(true); };
  const startEdit = (courier: CourierRecord) => { setEditing(courier); setPhoto(null); setForm({ prenom: courier.prenom, nom: courier.nom, email: courier.email, telephone: courier.telephone, motDePasse: "", vehicule: courier.vehicule, immatriculation: courier.immatriculation ?? "" }); setFormError(""); setOpen(true); };
  const update = (key: keyof CourierForm, value: string) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setSaving(true); setFormError("");
    try {
      if (editing) {
        const { email: _email, ...changes } = form;
        const saved = await updateCourier(token, editing.id, changes, photo);
        setData((items) => items?.map((item) => item.id === saved.id ? { ...saved, livraisonsEnCours: item.livraisonsEnCours, livraisonsCommencees: item.livraisonsCommencees, livraisonsTerminees: item.livraisonsTerminees } : item) ?? items);
        toast.success(form.motDePasse ? "Livreur modifié. Communiquez-lui son nouveau mot de passe." : "Livreur modifié.");
      } else {
        const saved = await createCourier(token, form, photo);
        setData((items) => [saved, ...(items ?? [])]);
        toast.success(`Compte créé. ${saved.prenom} se connecte sur le site ou dans l’app Orion avec ${saved.email} et le mot de passe choisi.`);
      }
      setOpen(false);
    } catch (reason) { setFormError(errorText(reason, "Enregistrement impossible.")); }
    finally { setSaving(false); }
  };
  const toggle = async (courier: CourierRecord) => {
    if (!token) return;
    try {
      const saved = await updateCourier(token, courier.id, { statut: courier.statut === "actif" ? "suspendu" : "actif" });
      setData((items) => items?.map((item) => item.id === saved.id ? { ...saved, livraisonsEnCours: item.livraisonsEnCours, livraisonsCommencees: item.livraisonsCommencees, livraisonsTerminees: item.livraisonsTerminees } : item) ?? items);
      toast.success(saved.statut === "actif" ? "Livreur réactivé." : "Livreur suspendu : il ne peut plus se connecter.");
    } catch (reason) { toast.error(errorText(reason, "Changement impossible.")); }
  };

  return <div className="management-view dl-view">
    <Heading eyebrow="Équipe" title="Livreurs" description="Créez les comptes de vos livreurs avec leur mot de passe : ils se connectent sur le site ou dans l’app Orion et n’ont plus qu’à livrer." action={<button type="button" className="button button-dark" onClick={startCreate}><Plus size={15} /> Ajouter un livreur</button>} />
    {open ? <form className="panel dl-form" onSubmit={submit}>
      <div className="panel-heading"><div><span className="public-kicker">{editing ? "Modifier" : "Nouveau livreur"}</span><h2>{editing ? `${editing.prenom} ${editing.nom}` : "Compte livreur"}</h2></div><button type="button" className="dl-icon-button" aria-label="Fermer" onClick={() => setOpen(false)}><X size={17} /></button></div>
      <div className="dl-service-form">
        <label className="dl-logo-picker is-round">{photoPreview || editing?.image ? <img src={photoPreview || getUploadUrl(editing?.image ?? "")} alt="Photo du livreur" /> : <span><ImagePlus size={22} /><small>Photo</small></span>}<input type="file" aria-label="Photo du livreur" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.currentTarget.files?.[0] ?? null; event.currentTarget.value = ""; if (file) setPhoto(file); }} /><em>{photoPreview || editing?.image ? "Changer la photo" : "Ajouter une photo"}</em></label>
        <div className="form-grid">
          <label>Prénom<input required value={form.prenom} onChange={(event) => update("prenom", event.target.value)} maxLength={80} /></label>
          <label>Nom<input required value={form.nom} onChange={(event) => update("nom", event.target.value)} maxLength={80} /></label>
          <label>E-mail de connexion<input type="email" required={!editing} disabled={Boolean(editing)} value={form.email} onChange={(event) => update("email", event.target.value)} placeholder="prenom.nom@exemple.com" /></label>
          <label>Téléphone<input type="tel" required value={form.telephone} onChange={(event) => update("telephone", phoneChars(event.target.value))} placeholder="+228 90 00 00 00" maxLength={30} /></label>
          <label>Véhicule<select value={form.vehicule} onChange={(event) => update("vehicule", event.target.value)}><option value="moto">Moto</option><option value="voiture">Voiture</option><option value="velo">Vélo</option><option value="tricycle">Tricycle</option></select></label>
          <label>Immatriculation<input value={form.immatriculation} onChange={(event) => update("immatriculation", event.target.value)} placeholder="Facultatif" maxLength={30} /></label>
          <label className="form-full">{editing ? "Nouveau mot de passe (laisser vide pour le garder)" : "Mot de passe"}<input type="text" autoComplete="new-password" required={!editing} minLength={editing ? undefined : 8} value={form.motDePasse} onChange={(event) => update("motDePasse", event.target.value)} placeholder="8 caractères minimum" /></label>
        </div>
      </div>
      {formError ? <p className="auth-error" role="alert">{formError}</p> : null}
      <div className="management-form-actions"><button type="button" className="button button-quiet" onClick={() => setOpen(false)}>Annuler</button><button type="submit" className="button button-dark" disabled={saving}>{saving ? "Enregistrement…" : editing ? "Enregistrer" : "Créer le compte"} <Check size={15} /></button></div>
    </form> : null}
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {!data && !error ? <OrionLoader label="Chargement des livreurs…" /> : null}
    {data && !data.length && !open ? <p className="dl-empty">Aucun livreur pour l’instant. Ajoutez votre premier livreur pour pouvoir lui attribuer des commandes.</p> : null}
    {data?.length ? <div className="dl-couriers">{data.map((courier) => <article key={courier.id} className={`dl-courier ${courier.statut === "suspendu" ? "is-suspended" : ""}`}>
      <CourierPhoto name={`${courier.prenom} ${courier.nom}`} image={courier.image} />
      <div className="dl-courier-main"><strong>{courier.prenom} {courier.nom}</strong><small><Phone size={12} /> {courier.telephone} · {courier.email}</small><small><Bike size={12} /> {courier.vehicule.charAt(0).toUpperCase() + courier.vehicule.slice(1)}{courier.immatriculation ? ` · ${courier.immatriculation}` : ""}</small></div>
      <div className="dl-courier-stats"><span>{courier.livraisonsEnCours} en cours{courier.livraisonsEnCours ? `, ${courier.livraisonsCommencees} commencée${courier.livraisonsCommencees > 1 ? "s" : ""}` : ""}</span><span>{courier.livraisonsTerminees} livrée{courier.livraisonsTerminees > 1 ? "s" : ""}</span></div>
      <span className={`dl-availability ${courier.statut === "suspendu" ? "is-off" : courier.disponible ? "is-on" : ""}`}>{courier.statut === "suspendu" ? "Suspendu" : courier.disponible ? "Disponible" : "Indisponible"}</span>
      <div className="dl-courier-actions"><button type="button" className="button button-secondary" onClick={() => startEdit(courier)}>Modifier</button><button type="button" className="button button-secondary" onClick={() => void toggle(courier)}>{courier.statut === "actif" ? "Suspendre" : "Réactiver"}</button></div>
    </article>)}</div> : null}
  </div>;
}

// ------------------------------------------------------------------ notifications

export function DeliveryNotificationsView() {
  const navigate = useNavigate();
  const { items, unreadCount, loaded, error, markRead, markAllRead } = useNotifications();
  const open = (item: OrionNotification) => {
    if (!item.readAt) void markRead(item.id);
    navigate(notificationPath(item.type, "GESTIONNAIRE_LIVRAISON"));
  };
  return <div className="management-view dl-view">
    <Heading eyebrow="Notifications" title="Ce qui s’est passé" description="Nouvelles commandes à livrer et suivi de vos courses. Vous recevez aussi chaque nouvelle commande par e-mail." action={unreadCount ? <button type="button" className="button button-secondary" onClick={() => void markAllRead()}><Check size={15} /> Tout marquer comme lu</button> : undefined} />
    {error ? <p className="auth-error" role="alert">Impossible d’actualiser les notifications pour le moment.</p> : null}
    {!loaded && !error ? <OrionLoader label="Chargement des notifications…" /> : null}
    {loaded && !items.length ? <p className="dl-empty">Aucune notification pour le moment.</p> : null}
    {items.length ? <div className="dl-notifications">{items.map((item) => <button type="button" key={item.id} className={`dl-notification ${item.readAt ? "" : "is-unread"}`} onClick={() => open(item)}><span className="dl-notification-icon">{item.type === "delivery_new" ? <Inbox size={17} /> : item.type === "delivery_started" ? <Truck size={17} /> : <Bell size={17} />}</span><span><strong>{item.title}</strong><small>{item.message}</small></span><time>{dateTime(item.createdAt)}</time></button>)}</div> : null}
  </div>;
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
  const [passwordFor, setPasswordFor] = useState<number | null>(null);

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
      toast.success(`Gestionnaire créé. Communiquez-lui son e-mail (${manager.email}) et son mot de passe.`);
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
          <label>Téléphone<input type="tel" value={form.telephone} onChange={(event) => setForm({ ...form, telephone: phoneChars(event.target.value) })} placeholder="+228 …" maxLength={30} /></label>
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
      {service.gestionnaires.length ? <ul className="dl-managers">{service.gestionnaires.map((item) => <li key={item.id}><strong>{item.prenom} {item.nom}</strong><small>{item.email}{item.telephone ? ` · ${item.telephone}` : ""}</small>{passwordFor === item.id ? <ManagerPasswordForm name={item.prenom} onSave={(value) => setManagerPassword(token ?? "", item.id, value)} onClose={() => setPasswordFor(null)} /> : <button type="button" className="text-link" onClick={() => setPasswordFor(item.id)}>Changer le mot de passe</button>}</li>)}</ul> : <p className="dl-hint">Aucun gestionnaire : ce service ne peut pas encore recevoir de commandes.</p>}
      {managerFor === service.id ? <form className="dl-manager-form" onSubmit={submitManager}>
        <div className="form-grid">
          <label>Prénom<input required value={manager.prenom} onChange={(event) => setManager({ ...manager, prenom: event.target.value })} /></label>
          <label>Nom<input required value={manager.nom} onChange={(event) => setManager({ ...manager, nom: event.target.value })} /></label>
          <label>E-mail de connexion<input type="email" required value={manager.email} onChange={(event) => setManager({ ...manager, email: event.target.value })} /></label>
          <label>Téléphone<input type="tel" required value={manager.telephone} onChange={(event) => setManager({ ...manager, telephone: phoneChars(event.target.value) })} /></label>
          <label className="form-full">Mot de passe<input type="text" autoComplete="new-password" required minLength={8} value={manager.motDePasse} onChange={(event) => setManager({ ...manager, motDePasse: event.target.value })} placeholder="8 caractères minimum" /><small className="form-hint">Notez-le pour le donner au gestionnaire. Vous pourrez le changer plus tard. Un service peut avoir plusieurs gestionnaires.</small></label>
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
