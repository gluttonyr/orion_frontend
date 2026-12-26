import { Suspense, lazy, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { BrowserQRCodeReader, type IScannerControls } from "@zxing/browser";
import { ArrowLeft, CheckCircle2, ChevronRight, MapPin, Navigation, PackageCheck, Phone, QrCode, ShoppingBag, Store, X } from "lucide-react";
import { useOrion } from "../OrionContext";
import { useNotifications } from "../NotificationsContext";
import { OrionLoader } from "../components/OrionLoader";
import { getUploadUrl } from "../lib/api";
import { toast } from "../components/ui/sonner";
import { DeadlineTag } from "../components/DeadlineTag";
import { nextStep, advanceCourse, getMyCourses, handOverCourse, setAvailable, type Course, type CourierProfile, type CourseStatus } from "../lib/courier-service";
import { useSharePosition, type ShareState } from "../lib/use-share-position";
import "../livreur.css";

const LiveMap = lazy(() => import("../components/LiveMap").then((module) => ({ default: module.LiveMap })));

const REFRESH_MS = 30_000;
const STATUS: Record<CourseStatus, string> = { attribuee: "À récupérer", recuperee: "Colis en main", en_route: "En route", livree: "Livrée" };
/** Une coupure de réseau n'a pas de message utile : on affiche le nôtre. */
const errorText = (reason: unknown, fallback: string) => reason instanceof Error && !(reason instanceof TypeError) && reason.message ? reason.message : fallback;
const time = (value: string | null) => value ? new Date(value).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
/** « 2 × Sandales, Sac tissé » */
const articlesText = ({ commande }: Course) => commande.lignes.map((line) => line.quantite > 1 ? `${line.quantite} × ${line.nom}` : line.nom).join(", ") || "Commande Orion";
const ORDER: Record<CourseStatus, number> = { en_route: 0, recuperee: 1, attribuee: 2, livree: 3 };
const isLink = (value: string | null): value is string => Boolean(value && /^https:\/\//.test(value));

/** Courses dont ce navigateur donne la position. Un ordinateur resté ouvert ailleurs ne doit pas parler à la place du téléphone. */
const SHARED_KEY = "orion-courses-suivies";
const readShared = (): number[] => {
  try { const value: unknown = JSON.parse(localStorage.getItem(SHARED_KEY) ?? "[]"); return Array.isArray(value) ? value.filter((id): id is number => typeof id === "number") : []; }
  catch { return []; }
};

/** Espace du livreur sur le site : les mêmes gestes que dans l'application, sans avoir besoin d'elle. */
export function CourierView() {
  const { session } = useOrion();
  const token = session?.token;
  const [profile, setProfile] = useState<CourierProfile | null>(null);
  const [courses, setCourses] = useState<Course[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const openId = Number(/\/courses\/(\d+)/.exec(useLocation().pathname)?.[1] ?? 0);
  const [shared, setShared] = useState<number[]>(readShared);
  const [attempt, setAttempt] = useState(0);
  const known = useRef<Set<number> | null>(null);

  useEffect(() => { window.scrollTo({ top: 0 }); }, [openId]);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const result = await getMyCourses(token);
      if (known.current && result.livraisons.some((course) => course.statut === "attribuee" && !known.current!.has(course.id))) toast.success("Nouvelle course attribuée.");
      known.current = new Set(result.livraisons.map((course) => course.id));
      setProfile(result.livreur);
      setCourses(result.livraisons);
      setError("");
    } catch (reason) { setError(errorText(reason, "Impossible de charger vos courses. Vérifiez votre connexion.")); }
  }, [token]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);
  // Une notification vient d'arriver : la course s'affiche sans attendre la prochaine relecture.
  const latest = useNotifications().items[0]?.id;
  useEffect(() => { if (latest) void load(); }, [latest, load]);

  const active = (courses?.filter((course) => course.statut !== "livree") ?? []).sort((a, b) => ORDER[a.statut] - ORDER[b.statut]);
  const done = courses?.filter((course) => course.statut === "livree") ?? [];
  const carried = active.filter((course) => course.statut !== "attribuee");
  const sharing = carried.some((course) => shared.includes(course.id));
  const share = useSharePosition(token, sharing, attempt);

  const shareFrom = (ids: number[]) => {
    const next = [...new Set([...carried.map((course) => course.id).filter((id) => shared.includes(id)), ...ids])];
    localStorage.setItem(SHARED_KEY, JSON.stringify(next));
    setShared(next);
  };
  const replace = (updated: Course) => setCourses((items) => items?.map((item) => item.id === updated.id ? updated : item) ?? items);

  const toggle = async () => {
    if (!token || !profile) return;
    setBusy(true);
    try {
      const { disponible } = await setAvailable(token, !profile.disponible);
      setProfile({ ...profile, disponible });
      toast.success(disponible ? "Vous êtes disponible pour de nouvelles courses." : "Vous êtes indisponible.");
    } catch (reason) { toast.error(errorText(reason, "Changement impossible.")); }
    finally { setBusy(false); }
  };

  const advance = async (course: Course, statut: CourseStatus) => {
    if (!token) return;
    setBusy(true);
    try {
      replace(await advanceCourse(token, course.id, statut));
      if (course.statut === "attribuee" || !sharing) shareFrom([course.id]);
      toast.success(statut === "recuperee" ? "Colis récupéré. Livrez-le après la livraison en cours." : "Livraison commencée. Bonne route !");
      window.scrollTo({ top: 0 });
    } catch (reason) {
      toast.error(errorText(reason, "Cette étape n’a pas pu être enregistrée. Vérifiez votre connexion."));
      void load();
    } finally { setBusy(false); }
  };

  if (!courses) return <div className="management-view">{error ? <p className="auth-error" role="alert">{error} <button type="button" className="button button-quiet" onClick={() => void load()}>Réessayer</button></p> : <OrionLoader label="Chargement de vos courses…" />}</div>;

  const banner = carried.length ? <ShareBanner share={share} sharing={sharing} onStart={() => shareFrom(carried.map((course) => course.id))} onRetry={() => setAttempt((value) => value + 1)} /> : null;
  const opened = courses.find((course) => course.id === openId);

  if (openId) return <div className="management-view cr-view">
    <button type="button" className="cr-back" onClick={() => navigate("/dashboard")}><ArrowLeft size={18} /> Mes livraisons</button>
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {opened ? <CourseDetail key={opened.id} course={opened} courses={courses} busy={busy} share={share} banner={opened.statut === "recuperee" || opened.statut === "en_route" ? banner : null} token={token ?? ""}
      onAdvance={(statut) => void advance(opened, statut)}
      onDelivered={(updated) => { replace(updated); toast.success(`Commande ${updated.commande.reference} livrée. Bravo !`); navigate("/dashboard"); }} />
      : <div className="cr-empty"><PackageCheck size={26} /><strong>Cette livraison n’est plus dans votre liste</strong><p>Votre gestionnaire l’a peut-être confiée à quelqu’un d’autre.</p></div>}
  </div>;

  return <div className="management-view cr-view">
    <section className="cr-availability">
      <div><strong>{profile?.disponible ? "Vous êtes disponible" : "Vous êtes indisponible"}</strong><p>{profile?.disponible ? "Votre gestionnaire peut vous confier des livraisons." : "Activez quand vous êtes prêt à livrer."}</p></div>
      <button type="button" role="switch" aria-checked={Boolean(profile?.disponible)} aria-label="Disponible pour des livraisons" className="cr-switch" disabled={busy} onClick={() => void toggle()}><span /></button>
    </section>
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {banner}

    <h2 className="cr-title">Mes livraisons{active.length ? ` (${active.length})` : ""}</h2>
    {active.length ? <div className="cr-list">{active.map((course) => <CourseRow key={course.id} course={course} onOpen={() => navigate(`/dashboard/courses/${course.id}`)} />)}</div>
      : <div className="cr-empty"><PackageCheck size={26} /><strong>Aucune livraison pour l’instant</strong><p>Dès que votre gestionnaire vous confie une commande, elle apparaît ici toute seule.</p></div>}

    {done.length ? <><h2 className="cr-title">Livrées récemment</h2><ul className="cr-done">{done.slice(0, 10).map((course) => <li key={course.id}><CheckCircle2 size={18} /><div><strong>{course.client.nom || "Client"}</strong><small>{articlesText(course)} · {time(course.dates.livree)}</small></div></li>)}</ul></> : null}
  </div>;
}

/** Une livraison confiée, dans la liste : à qui, quoi, et où en est-on. */
function CourseRow({ course, onOpen }: { course: Course; onOpen: () => void }) {
  const image = course.commande.lignes.find((line) => line.image)?.image;
  const shops = course.boutiques.map((shop) => shop.nom).join(", ");
  return <button type="button" className={`cr-row ${course.statut === "en_route" ? "is-current" : ""}`} onClick={onOpen}>
    <span className="cr-thumb">{image ? <img src={getUploadUrl(image)} alt="" loading="lazy" /> : <ShoppingBag size={20} />}</span>
    <span className="cr-row-main"><strong>{course.client.nom || "Client"}</strong><span>{articlesText(course)}</span>
      <small>{course.statut === "attribuee" ? `À récupérer chez ${shops || "la boutique"}` : course.statut === "en_route" ? "Livraison en cours" : "Colis en main, à livrer ensuite"}</small><DeadlineTag delivery={course} /></span>
    <span className={`dl-status dl-status-${course.statut}`}>{STATUS[course.statut]}</span>
    <ChevronRight size={20} aria-hidden="true" />
  </button>;
}

/** Dit clairement au livreur si le client voit sa position, et ce qu'il doit faire sinon. */
function ShareBanner({ share, sharing, onStart, onRetry }: { share: ShareState; sharing: boolean; onStart: () => void; onRetry: () => void }) {
  if (!sharing) return <section className="cr-share"><div><strong>Cette page n’envoie pas votre position</strong><p>Si vous livrez avec cet appareil, activez le suivi pour que le client vous voie sur la carte. Si vous utilisez l’application, ne changez rien.</p></div><button type="button" className="button button-dark" onClick={onStart}>Activer le suivi ici</button></section>;
  if (share.status === "refused") return <section className="cr-share is-error" role="alert"><div><strong>Le client ne voit pas votre position</strong><p>Activez la localisation de l’appareil, puis autorisez Orion à l’utiliser dans votre navigateur.</p></div><button type="button" className="button button-dark" onClick={onRetry}>Réessayer</button></section>;
  const text: Record<"live" | "phone" | "offline" | "starting", [string, string]> = {
    live: ["Suivi en cours", "Gardez cette page ouverte : le client et votre gestionnaire voient votre position jusqu’à la remise du colis."],
    phone: ["Suivi fait par votre téléphone", "L’application envoie déjà votre position. Cette page prendra le relais si elle s’arrête."],
    offline: ["Suivi interrompu, nouvel essai…", "Vérifiez votre connexion et la localisation de l’appareil."],
    starting: ["Démarrage du suivi…", "Autorisez la localisation si votre navigateur le demande."],
  };
  const [title, copy] = text[share.status === "off" ? "starting" : share.status];
  return <section className={`cr-share ${share.status === "live" || share.status === "phone" ? "is-live" : ""}`} aria-live="polite"><span className="cr-dot" /><div><strong>{title}</strong><p>{copy}</p></div></section>;
}

type DetailProps = { course: Course; courses: Course[]; busy: boolean; share: ShareState; banner: ReactNode; token: string; onAdvance: (statut: CourseStatus) => void; onDelivered: (course: Course) => void };

/** Le détail suit le travail : d'abord où récupérer le colis, puis la carte en direct jusqu'au client. */
function CourseDetail({ course, courses, busy, share, banner, token, onAdvance, onDelivered }: DetailProps) {
  const [asking, setAsking] = useState(false);
  const [handing, setHanding] = useState(false);
  useEffect(() => { setAsking(false); setHanding(false); }, [course.statut]);
  const next = nextStep(course, courses);
  const pickup = course.statut === "attribuee";
  const delivered = course.statut === "livree";
  const guided = share.livraisonId === course.id;
  const shopPoints = course.boutiques.flatMap((shop) => shop.point ? [shop.point] : []);

  const shops = <section className="cr-block"><h2><Store size={18} /> Récupérer chez</h2>
    {course.boutiques.length ? course.boutiques.map((shop) => <div key={shop.id} className="cr-place"><strong>{shop.nom}</strong>{shop.adresse ? <p>{shop.adresse}</p> : null}
      {pickup && isLink(shop.localisation) ? <a className="button button-quiet" href={shop.localisation} target="_blank" rel="noreferrer"><Navigation size={15} /> Itinéraire vers la boutique</a> : null}</div>) : <p>Boutique non renseignée, appelez votre gestionnaire.</p>}
  </section>;
  const customer = <section className="cr-block"><h2><MapPin size={18} /> Livrer à</h2>
    <div className="cr-place"><strong>{course.client.nom || "Client"}</strong>{course.adresse && !isLink(course.adresse) ? <p>{course.adresse}</p> : null}
      {delivered ? null : <div className="cr-links">
        {course.client.telephone ? <a className="button button-quiet" href={`tel:${course.client.telephone.replace(/\s/g, "")}`}><Phone size={15} /> {course.client.telephone}</a> : null}
        {isLink(course.adresse) ? <a className="button button-quiet" href={course.adresse} target="_blank" rel="noreferrer"><Navigation size={15} /> Itinéraire vers le client</a> : null}
      </div>}</div>
  </section>;

  return <article className="cr-detail">
    <header><div><h1>{pickup ? "Allez récupérer le colis" : delivered ? "Livraison terminée" : course.statut === "en_route" ? `En route vers ${course.client.nom || "le client"}` : "Colis en main"}</h1><small>{course.commande.reference}</small></div><span className={`dl-status dl-status-${course.statut}`}>{STATUS[course.statut]}</span></header>
    <DeadlineTag delivery={course} />
    {pickup && shopPoints.length ? <Suspense fallback={<p>Chargement de la carte…</p>}><LiveMap key="retrait" destination={null} pins={shopPoints} position={null} label="Où récupérer le colis" /></Suspense> : null}
    {!pickup && !delivered ? <>
      {guided && share.arrivee ? <p className="cr-arrival"><strong>{share.arrivee.distanceKm.toLocaleString("fr-FR")} km</strong> environ {share.arrivee.minutes} min</p> : null}
      {course.point || share.position ? <Suspense fallback={<p>Chargement de la carte…</p>}><LiveMap key="livraison" destination={course.point} position={share.position} trajet={guided ? share.trajet : null} stale={share.status === "offline"} label="Votre position et celle du client" /></Suspense> : null}
      {banner}
    </> : null}

    {delivered ? null : handing ? <Handover course={course} token={token} onClose={() => setHanding(false)} onDelivered={onDelivered} /> : <div className="cr-actions">
      {next ? asking ? <div className="cr-confirm" role="group" aria-label={next.question}><strong>{next.question}</strong><button type="button" className="button button-quiet" onClick={() => setAsking(false)} disabled={busy}>Pas encore</button><button type="button" className="button button-dark" onClick={() => onAdvance(next.statut)} disabled={busy}>{busy ? "Enregistrement…" : "Oui"}</button></div>
        : <button type="button" className="button button-dark cr-main" onClick={() => setAsking(true)}>{pickup ? <PackageCheck size={18} /> : <Navigation size={18} />} {next.label}</button> : null}
      {pickup ? null : <button type="button" className={`button cr-main ${next ? "button-quiet" : "cr-gold"}`} onClick={() => setHanding(true)}><QrCode size={18} /> {next ? "Déjà chez le client ? Remettre le colis" : "Remettre le colis"}</button>}
    </div>}

    {pickup ? <>{shops}{customer}</> : <>{customer}{shops}</>}
    <section className="cr-block"><h2><ShoppingBag size={18} /> Articles</h2>
      <ul className="cr-lines">{course.commande.lignes.map((line, index) => <li key={`${line.nom}-${index}`}><span className="cr-thumb">{line.image ? <img src={getUploadUrl(line.image)} alt="" /> : <ShoppingBag size={18} />}</span><strong>{line.nom}</strong><span>× {line.quantite}</span></li>)}</ul></section>
    <small className="cr-foot">Confiée le {time(course.dates.attribuee)}{course.frais ? ` · Frais de livraison ${course.frais.toLocaleString("fr-FR")} FCFA` : ""}</small>
  </article>;
}

/** Remise : le livreur tape les 6 chiffres du client, ou scanne son QR avec la caméra. */
function Handover({ course, token, onClose, onDelivered }: { course: Course; token: string; onClose: () => void; onDelivered: (course: Course) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const controls = useRef<IScannerControls | null>(null);
  const closed = useRef(false);
  const [code, setCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { closed.current = false; return () => { closed.current = true; controls.current?.stop(); }; }, []);

  const submit = async (value: string) => {
    setBusy(true); setError("");
    try { onDelivered(await handOverCourse(token, course.id, value)); }
    catch (reason) { if (!closed.current) { setError(errorText(reason, "La remise n’a pas pu être confirmée. Vérifiez votre connexion.")); setCode(""); setBusy(false); } }
  };
  const scan = async () => {
    if (!video.current) return;
    setError(""); setScanning(true);
    try {
      const started = await new BrowserQRCodeReader().decodeFromConstraints({ video: { facingMode: "environment" } }, video.current, (result, _error, current) => {
        if (!result) return;
        current.stop(); setScanning(false); void submit(result.getText());
      });
      if (closed.current) started.stop(); else controls.current = started;
    } catch { if (!closed.current) { setScanning(false); setError("Caméra indisponible. Tapez les 6 chiffres écrits sous le QR du client."); } }
  };
  const onSubmit = (event: FormEvent) => { event.preventDefault(); if (code.length === 6) void submit(code); };

  return <form className="cr-handover" onSubmit={onSubmit}>
    <header><strong>Remettre le colis</strong><button type="button" onClick={onClose} aria-label="Fermer"><X size={18} /></button></header>
    <label>Les 6 chiffres affichés chez le client<input autoFocus inputMode="numeric" autoComplete="off" placeholder="000000" value={code} disabled={busy} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} /></label>
    <video ref={video} muted playsInline hidden={!scanning} />
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    <div className="cr-handover-actions"><button type="submit" className="button button-dark" disabled={busy || code.length !== 6}>{busy ? "Vérification…" : "Confirmer la remise"}</button><button type="button" className="button button-quiet" onClick={() => void scan()} disabled={busy || scanning}><QrCode size={16} /> {scanning ? "Montrez le QR à la caméra" : "Scanner le QR"}</button></div>
  </form>;
}
