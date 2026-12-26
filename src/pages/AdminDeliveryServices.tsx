import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bike, Building2, Check, ChevronLeft, ChevronRight, ImagePlus, Mail, MapPin, PackageCheck, Phone, Plus, UserPlus, UsersRound, X } from "lucide-react";
import { getUploadUrl } from "../lib/api";
import { OrionLoader } from "../components/OrionLoader";
import { ManagerPasswordForm } from "../components/ManagerPasswordForm";
import { CourierPhoto, Heading, errorText, phoneChars, useLive } from "../components/DeliveryUi";
import { toast } from "../components/ui/sonner";
import {
  createDeliveryManager, getDeliveryServices, saveDeliveryService, setDeliveryServiceStatus, setManagerPassword,
  type AccountForm, type DeliveryServiceRecord,
} from "../lib/delivery-service";
import { DeliveryGridPanel } from "./DeliveryViews";

const BASE = "/dashboard/delivery-services";
const emptyManager: AccountForm = { prenom: "", nom: "", email: "", telephone: "", motDePasse: "" };
const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? "s" : ""}`;

function ServiceLogo({ service }: { service: DeliveryServiceRecord }) {
  return service.logo ? <img src={getUploadUrl(service.logo)} alt="" /> : <span className="dl-service-mark"><Building2 size={20} /></span>;
}

function ServiceState({ service }: { service: DeliveryServiceRecord }) {
  return <span className={`dl-availability ${service.statut === "actif" ? "is-on" : "is-off"}`}>{service.statut === "actif" ? "Actif" : "Suspendu"}</span>;
}

/** Ajout ou modification d'un service : nom, coordonnées et logo. */
function ServiceForm({ token, service, onSaved, onClose }: { token?: string; service?: DeliveryServiceRecord; onSaved: (saved: { id: number }) => void; onClose: () => void }) {
  const [form, setForm] = useState({ nom: service?.nom ?? "", telephone: service?.telephone ?? "", email: service?.email ?? "", adresse: service?.adresse ?? "" });
  const [logo, setLogo] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!logo) { setLogoPreview(""); return; }
    const url = URL.createObjectURL(logo);
    setLogoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logo]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setSaving(true); setError("");
    try { onSaved(await saveDeliveryService(token, form, logo, service?.id)); }
    catch (reason) { setError(errorText(reason, "Enregistrement impossible.")); setSaving(false); }
  };

  return <form className="panel dl-form" onSubmit={submit}>
    <div className="panel-heading"><div><h2>{service ? "Modifier le service" : "Nouveau service de livraison"}</h2></div><button type="button" className="dl-icon-button" aria-label="Fermer" onClick={onClose}><X size={17} /></button></div>
    <div className="dl-service-form">
      <label className="dl-logo-picker">{logoPreview || service?.logo ? <img src={logoPreview || getUploadUrl(service?.logo ?? "")} alt="Aperçu du logo" /> : <span><ImagePlus size={22} /><small>Logo</small></span>}<input type="file" accept="image/*" onChange={(event) => { const file = event.currentTarget.files?.[0] ?? null; event.currentTarget.value = ""; if (file) setLogo(file); }} /><em>{logo ? logo.name : service?.logo ? "Changer le logo" : "Choisir un logo"}</em></label>
      <div className="form-grid">
        <label>Nom du service<input required value={form.nom} onChange={(event) => setForm({ ...form, nom: event.target.value })} placeholder="Ex. Lomé Express" maxLength={120} /></label>
        <label>Téléphone<input type="tel" value={form.telephone} onChange={(event) => setForm({ ...form, telephone: phoneChars(event.target.value) })} placeholder="+228 …" maxLength={30} /></label>
        <label>E-mail<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} maxLength={160} /></label>
        <label>Adresse<input value={form.adresse} onChange={(event) => setForm({ ...form, adresse: event.target.value })} placeholder="Quartier, ville" maxLength={255} /></label>
      </div>
    </div>
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    <div className="management-form-actions"><button type="button" className="button button-quiet" onClick={onClose}>Annuler</button><button type="submit" className="button button-dark" disabled={saving}>{saving ? "Enregistrement…" : service ? "Enregistrer" : "Ajouter le service"} <Check size={15} /></button></div>
  </form>;
}

/** Liste : chaque service s'ouvre au clic, le reste se gère dans sa page. */
export function AdminDeliveryServicesView() {
  const navigate = useNavigate();
  const { data, error, token } = useLive<DeliveryServiceRecord[]>(getDeliveryServices, [], 0);
  const [adding, setAdding] = useState(false);

  return <div className="management-view admin-management-view dl-view">
    <Heading eyebrow="Livraison" title="Services de livraison" description="Les entreprises de livraison partenaires d’Orion. Touchez un service pour voir ses détails et ses gestionnaires." action={<button type="button" className="button button-dark" onClick={() => setAdding(true)}><Plus size={15} /> Ajouter un service</button>} />
    {adding ? <ServiceForm token={token} onClose={() => setAdding(false)} onSaved={({ id }) => { toast.success("Service ajouté. Ajoutez maintenant son gestionnaire."); navigate(`${BASE}/${id}`); }} /> : null}
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {!data && !error ? <OrionLoader label="Chargement des services…" /> : null}
    {data && !data.length && !adding ? <p className="dl-empty">Aucun service de livraison. Ajoutez le premier partenaire pour que les clients puissent se faire livrer.</p> : null}
    {data?.length ? <div className="dl-services">{data.map((service) => <Link key={service.id} to={`${BASE}/${service.id}`} className={`panel dl-service ${service.statut === "suspendu" ? "is-suspended" : ""}`}>
      <header><ServiceLogo service={service} /><div><strong>{service.nom}</strong><small>{service.adresse || service.telephone || "Coordonnées non renseignées"}</small></div><ServiceState service={service} /></header>
      <div className="dl-service-figures"><span><UsersRound size={14} /> {plural(service.gestionnaires.length, "gestionnaire")}</span><span><Bike size={14} /> {plural(service.livreurs, "livreur")}</span><span><PackageCheck size={14} /> {plural(service.livraisonsTerminees, "livrée")}</span></div>
      <span className="dl-service-open">Voir le service <ChevronRight size={16} aria-hidden="true" /></span>
    </Link>)}</div> : null}
    <DeliveryGridPanel />
  </div>;
}

/** Service demandé par l'adresse de la page, avec les états d'attente et d'erreur communs aux deux pages. */
function useService(id: number) {
  const live = useLive<DeliveryServiceRecord[]>(getDeliveryServices, [id], 0);
  const service = live.data?.find((item) => item.id === id);
  const pending = service ? null : live.error ? <p className="auth-error" role="alert">{live.error}</p>
    : live.data ? <p className="dl-empty">Ce service de livraison n’existe pas.</p> : <OrionLoader label="Chargement du service…" />;
  return { ...live, service, pending };
}

function Back({ to, children }: { to: string; children: ReactNode }) {
  return <Link className="back-link dl-back" to={to}><ChevronLeft size={16} /> {children}</Link>;
}

/** Tout sur un service : coordonnées, chiffres et gestionnaires. */
export function AdminDeliveryServiceDetail({ id }: { id: number }) {
  const { service, pending, reload, token } = useService(id);
  const [editing, setEditing] = useState(false);
  const [passwordFor, setPasswordFor] = useState<number | null>(null);
  const toggle = async () => {
    if (!token || !service) return;
    try {
      const saved = await setDeliveryServiceStatus(token, service, service.statut === "actif" ? "suspendu" : "actif");
      toast.success(saved.statut === "actif" ? "Service réactivé." : "Service suspendu : ses comptes ne peuvent plus se connecter.");
      await reload();
    } catch (reason) { toast.error(errorText(reason, "Changement impossible.")); }
  };
  if (!service) return <div className="management-view admin-management-view dl-view"><Back to={BASE}>Services de livraison</Back>{pending}</div>;

  const addPath = `${BASE}/${id}/gestionnaires/ajouter`;
  return <div className="management-view admin-management-view dl-view">
    <Back to={BASE}>Services de livraison</Back>
    <section className="panel dl-detail">
      <div className="dl-detail-head"><ServiceLogo service={service} /><div><h2>{service.nom}</h2><ServiceState service={service} /></div>
        <div className="dl-detail-actions"><button type="button" className="button button-secondary" onClick={() => setEditing(true)}>Modifier</button><button type="button" className="button button-secondary" onClick={() => void toggle()}>{service.statut === "actif" ? "Suspendre" : "Réactiver"}</button></div>
      </div>
      <ul className="dl-detail-contact">
        <li><Phone size={16} aria-hidden="true" />{service.telephone || "Téléphone non renseigné"}</li>
        <li><Mail size={16} aria-hidden="true" />{service.email || "E-mail non renseigné"}</li>
        <li><MapPin size={16} aria-hidden="true" />{service.adresse || "Adresse non renseignée"}</li>
      </ul>
      <dl className="dl-detail-figures">
        <div><dt>Gestionnaires</dt><dd>{service.gestionnaires.length}</dd></div>
        <div><dt>Livreurs</dt><dd>{service.livreurs}</dd></div>
        <div><dt>Commandes livrées</dt><dd>{service.livraisonsTerminees}</dd></div>
      </dl>
    </section>
    {editing ? <ServiceForm token={token} service={service} onClose={() => setEditing(false)} onSaved={() => { toast.success("Service de livraison modifié."); setEditing(false); void reload(); }} /> : null}
    <section className="panel dl-detail">
      <div className="dl-detail-head"><div><h2>Gestionnaires</h2></div><Link className="button button-dark" to={addPath}><UserPlus size={15} /> Ajouter un gestionnaire</Link></div>
      {service.gestionnaires.length ? <ul className="dl-people">{service.gestionnaires.map((item) => <li key={item.id}>
        <CourierPhoto name={`${item.prenom} ${item.nom}`} image={null} />
        <div><strong>{item.prenom} {item.nom}</strong><small>{item.email}</small>{item.telephone ? <small>{item.telephone}</small> : null}</div>
        {passwordFor === item.id ? <ManagerPasswordForm name={item.prenom} onSave={(value) => setManagerPassword(token ?? "", item.id, value)} onClose={() => setPasswordFor(null)} />
          : <button type="button" className="button button-secondary" onClick={() => setPasswordFor(item.id)}>Changer le mot de passe</button>}
      </li>)}</ul> : <p className="dl-empty">Aucun gestionnaire. Ajoutez-en un pour que ce service puisse recevoir des commandes.</p>}
    </section>
  </div>;
}

/** Page d'ajout d'un gestionnaire dans un service. */
export function AdminAddManagerView({ id }: { id: number }) {
  const navigate = useNavigate();
  const { service, pending, token } = useService(id);
  const [form, setForm] = useState<AccountForm>(emptyManager);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const back = `${BASE}/${id}`;
  const update = (patch: Partial<AccountForm>) => setForm((current) => ({ ...current, ...patch }));
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setSaving(true); setError("");
    try {
      await createDeliveryManager(token, id, form);
      toast.success(`Gestionnaire ajouté. Communiquez-lui son e-mail (${form.email}) et son mot de passe.`);
      navigate(back, { replace: true });
    } catch (reason) { setError(errorText(reason, "Création impossible.")); setSaving(false); }
  };
  if (!service) return <div className="management-view admin-management-view dl-view"><Back to={BASE}>Services de livraison</Back>{pending}</div>;

  return <div className="management-view admin-management-view dl-view">
    <Back to={back}>{service.nom}</Back>
    <Heading eyebrow="Livraison" title="Ajouter un gestionnaire" description={`Il recevra les commandes de ${service.nom} et les confiera aux livreurs.`} />
    <form className="panel dl-form dl-add-manager" onSubmit={submit}>
      <div className="form-grid">
        <label>Prénom<input required maxLength={80} value={form.prenom} onChange={(event) => update({ prenom: event.target.value })} /></label>
        <label>Nom<input required maxLength={80} value={form.nom} onChange={(event) => update({ nom: event.target.value })} /></label>
        <label>E-mail de connexion<input type="email" required maxLength={160} value={form.email} onChange={(event) => update({ email: event.target.value })} /></label>
        <label>Téléphone<input type="tel" required maxLength={30} placeholder="+228 …" value={form.telephone} onChange={(event) => update({ telephone: phoneChars(event.target.value) })} /></label>
        <label className="form-full">Mot de passe<input type="text" autoComplete="new-password" required minLength={8} value={form.motDePasse} onChange={(event) => update({ motDePasse: event.target.value })} placeholder="8 caractères minimum" /><small className="form-hint">Notez-le pour le donner au gestionnaire. Vous pourrez le changer plus tard.</small></label>
      </div>
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
      <div className="management-form-actions"><Link className="button button-quiet" to={back}>Annuler</Link><button type="submit" className="button button-dark" disabled={saving}>{saving ? "Ajout…" : "Ajouter le gestionnaire"} <Check size={15} /></button></div>
    </form>
  </div>;
}
