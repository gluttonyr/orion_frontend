import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, ChevronLeft, CircleCheckBig, CircleX, Clock3, LoaderCircle, LockKeyhole, MapPin, Navigation, ShoppingBag, Store, Truck } from "lucide-react";
import { MapPointPicker, type MapPoint } from "../components/MapPointPicker";
import { RouteMap, type RouteShop } from "../components/RouteMap";
import { formatCfa, getSellingPrice, useOrion } from "../OrionContext";
import { getDeliveryQuote, getPickupShops, type DeliveryQuote, type PickupShop } from "../lib/delivery-service";
import { delayChoices } from "../lib/delivery-date";
import { checkFedaPayPayment, createFedaPayPayment } from "../lib/live-service";
import { myOrdersPath } from "../lib/notification-routing";
import { getMyPurchases } from "../lib/order-service";
import { PublicFooter } from "./PublicPages";
import "../checkout.css";

type Step = "choix" | "livraison" | "retrait";
type PaymentView = { state: "checking" | "success" | "failed" | "pending"; reference: string; mission: boolean; saleId?: number };

const EXPIRED = /token invalide|token.*expir|jwt expired/i;
const messageOf = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);
const placedShops = (shops: PickupShop[]): RouteShop[] =>
  shops.flatMap((shop) => (shop.latitude != null && shop.longitude != null ? [{ nom: shop.nom, latitude: shop.latitude, longitude: shop.longitude }] : []));
const directionsUrl = (shop: PickupShop) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(shop.latitude != null && shop.longitude != null ? `${shop.latitude},${shop.longitude}` : shop.address ?? shop.nom)}`;

/** Paiement en étapes : retrait ou livraison → la carte et le prix (ou la boutique) → FedaPay → résultat. */
export function CheckoutPage() {
  const reference = new URLSearchParams(useLocation().search).get("fedapay_reference");
  return <><main className="public-page checkout-page">{reference ? <PaymentResult key={reference} reference={reference} /> : <CheckoutSteps />}</main><PublicFooter /></>;
}

function CheckoutSteps() {
  const navigate = useNavigate();
  const location = useLocation();
  const { session, cart, cartTotal, liveAttribution, logout } = useOrion();
  const token = session?.token;
  // L'étape est dans l'adresse de la page : le bouton « précédent » du navigateur revient à l'étape d'avant.
  const asked = new URLSearchParams(location.search).get("etape");
  const step: Step = asked === "livraison" || asked === "retrait" ? asked : "choix";
  const [point, setPoint] = useState<MapPoint | null>(null);
  const [placeName, setPlaceName] = useState("");
  /** Position validée par le client : la carte passe du choix du point au trajet tracé. */
  const [confirmed, setConfirmed] = useState(false);
  const [quote, setQuote] = useState<{ data: DeliveryQuote | null; error: string }>({ data: null, error: "" });
  const [shops, setShops] = useState<PickupShop[]>([]);
  /** Dans combien de jours au plus tard ; rien n'est choisi d'avance, le client doit répondre. */
  const [delay, setDelay] = useState<number | null>(null);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  const cartIds = cart.map((line) => Number(line.product.id)).join(",");

  useEffect(() => {
    if (!token) navigate("/login", { replace: true, state: { from: "/checkout" } });
  }, [token, navigate]);

  useEffect(() => { window.scrollTo({ top: 0, left: 0, behavior: "instant" }); setError(""); }, [step, confirmed]);

  // Prix de la livraison recalculé quand le point ou le panier change.
  useEffect(() => {
    setQuote({ data: null, error: "" });
    if (step !== "livraison" || !point || !token || !cartIds) return;
    let active = true;
    const timer = window.setTimeout(() => {
      getDeliveryQuote(token, cartIds.split(",").map(Number), point)
        .then((data) => { if (active) setQuote({ data, error: "" }); })
        .catch((reason: unknown) => { if (active) setQuote({ data: null, error: messageOf(reason, "Prix de livraison indisponible.") }); });
    }, 350);
    return () => { active = false; window.clearTimeout(timer); };
  }, [step, point, token, cartIds]);

  useEffect(() => {
    if (step !== "retrait" || !token || !cartIds) return;
    let active = true;
    getPickupShops(token, cartIds.split(",").map(Number)).then((data) => { if (active) setShops(data); }).catch(() => { if (active) setShops([]); });
    return () => { active = false; };
  }, [step, token, cartIds]);

  const pay = async () => {
    if (!token || step === "choix") return;
    if (step === "livraison" && (!point || !quote.data)) { setError(quote.error || "Placez l’épingle sur votre lieu de livraison."); return; }
    if (step === "livraison" && delay === null) { setError("Choisissez pour quand vous voulez recevoir votre commande."); return; }
    setPaying(true);
    setError("");
    try {
      const payment = await createFedaPayPayment({
        produitIds: cart.map((line) => Number(line.product.id)),
        quantites: cart.map((line) => line.quantity),
        platform: "web",
        modeLivraison: step,
        ...(step === "livraison" && point ? { latitude: point.latitude, longitude: point.longitude, delaiJours: delay ?? undefined } : {}),
        ...(liveAttribution ? { liveSessionId: liveAttribution } : {}),
      }, token);
      window.location.assign(payment.payment_url);
    } catch (reason) {
      const message = messageOf(reason, "Impossible d’ouvrir le paiement FedaPay.");
      if (EXPIRED.test(message)) { logout(); navigate("/login", { replace: true, state: { from: "/checkout" } }); return; }
      setError(message);
      setPaying(false);
    }
  };

  if (!token) return null;
  if (!cart.length) return <section className="payment-result"><span className="payment-result-icon"><ShoppingBag size={32} /></span><h1>Votre panier est vide.</h1><p>Ajoutez un article pour passer commande.</p><Link className="public-primary-button" to="/marketplace">Découvrir la marketplace <ArrowRight size={17} /></Link></section>;

  const total = cartTotal + (step === "livraison" ? quote.data?.total ?? 0 : 0);
  const payButton = <button type="button" className="public-primary-button ck-pay" disabled={paying} onClick={() => void pay()}>{paying ? "Ouverture de FedaPay…" : <>Payer {formatCfa(total)} <LockKeyhole size={16} /></>}</button>;
  const errorLine = error ? <p className="ck-error" role="alert">{error}</p> : null;
  const secure = <p className="ck-secure"><LockKeyhole size={14} /> Mobile Money, paiement sécurisé par FedaPay</p>;

  if (step === "choix") {
    return <><StepHead title="Comment recevoir votre commande ?" step={1} back="Retour au panier" onBack={() => navigate("/cart")} />
      <div className="ck-layout">
        <div className="ck-choices">
          <ChoiceCard icon={<Truck size={30} />} title="Me faire livrer" text="Placez votre position sur la carte. Un livreur vous apporte le colis." price="Prix selon la distance" onClick={() => navigate("/checkout?etape=livraison")} />
          <ChoiceCard icon={<Store size={30} />} title="Retrait en boutique" text="Vous allez chercher le colis chez le vendeur, avec votre code QR." price="Sans frais" onClick={() => navigate("/checkout?etape=retrait")} />
        </div>
        <aside className="ck-panel"><h2>Votre commande</h2><CartLines /><div className="ck-total"><span>Total</span><strong>{formatCfa(cartTotal)}</strong></div></aside>
      </div></>;
  }

  if (step === "retrait") {
    return <><StepHead title="Retrait en boutique" step={3} back="Changer de mode" onBack={() => navigate("/checkout")} />
      <div className="ck-layout">
        <section className="ck-pickup">
          <h2>{shops.length > 1 ? "Vous récupérez vos articles chez" : "Vous récupérez votre commande chez"}</h2>
          {shops.length ? <ul className="ck-shops">{shops.map((shop) => <li key={shop.id}><span className="ck-shop-icon"><Store size={20} /></span><span><strong>{shop.nom}</strong>{shop.address ? <small>{shop.address}</small> : null}</span></li>)}</ul> : <p className="ck-muted">Le vendeur de votre commande.</p>}
          <p className="ck-muted">Dès que le paiement est confirmé, la position de la boutique s’affiche sur la carte avec l’itinéraire.</p>
        </section>
        <aside className="ck-panel"><h2>Votre commande</h2><CartLines /><div className="ck-row"><span>Retrait</span><strong>Sans frais</strong></div><div className="ck-total"><span>Total à payer</span><strong>{formatCfa(total)}</strong></div>{errorLine}{payButton}{secure}</aside>
      </div></>;
  }

  const route = confirmed && point && quote.data ? { point, data: quote.data } : null;
  return <><StepHead title={route ? "Votre livraison" : "Où livrer ?"} step={route ? 3 : 2} back={route ? "Modifier ma position" : "Changer de mode"} onBack={() => (route ? setConfirmed(false) : navigate("/checkout"))} />
    <div className="ck-layout is-map">
      {route
        ? <RouteMap shops={placedShops(route.data.boutiques)} customer={route.point} label={`Trajet de livraison, environ ${route.data.distanceKm.toLocaleString("fr-FR")} km`} />
        : <MapPointPicker value={point} onChange={(next) => { setPoint(next); setPlaceName(""); setConfirmed(false); }} onPlaceName={setPlaceName} hint="Le livreur viendra à ce point exact." />}
      <aside className="ck-panel" aria-live="polite">
        {route ? <ol className="ck-route">
          {route.data.boutiques.map((shop, index) => <li key={shop.id}><small>{index ? "Puis" : "Départ"}</small><strong>{shop.nom}</strong></li>)}
          <li className="is-customer"><small>Arrivée</small><strong>{placeName || "Votre position"}</strong></li>
        </ol> : <h2>Votre prix</h2>}
        {route ? <DelayPicker value={delay} onChange={(days) => { setDelay(days); setError(""); }} /> : null}
        <div className="ck-row"><span>Commande</span><strong>{formatCfa(cartTotal)}</strong></div>
        <div className="ck-row"><span>Livraison{quote.data ? <small>environ {quote.data.distanceKm.toLocaleString("fr-FR")} km{quote.data.nuit ? ", tarif de nuit" : ""}</small> : null}</span>{quote.data ? <strong>{formatCfa(quote.data.total)}</strong> : <em>{quote.error ? "Indisponible" : point ? "Calcul…" : "Placez l’épingle"}</em>}</div>
        <div className="ck-total"><span>{quote.data ? "Total à payer" : "Total sans livraison"}</span><strong>{formatCfa(total)}</strong></div>
        {quote.error ? <p className="ck-error" role="alert">{quote.error}</p> : null}
        {errorLine}
        {route ? <>{payButton}{secure}</> : <button type="button" className="public-primary-button ck-pay" disabled={!quote.data} onClick={() => setConfirmed(true)}>Livrer ici <ArrowRight size={17} /></button>}
      </aside>
    </div></>;
}

/** Pour quand le client espère sa commande : réponse obligatoire avant de payer. */
function DelayPicker({ value, onChange }: { value: number | null; onChange: (days: number) => void }) {
  return <fieldset className="ck-delay">
    <legend>Recevoir au plus tard <small>Obligatoire</small></legend>
    <div>{delayChoices().map((choice) => <label key={choice.days} className={choice.days === value ? "is-chosen" : ""}>
      <input type="radio" name="delai" required checked={choice.days === value} onChange={() => onChange(choice.days)} />
      <strong>{choice.label}</strong><small>{choice.date}</small>
    </label>)}</div>
  </fieldset>;
}

function StepHead({ title, step, back, onBack }: { title: string; step: 1 | 2 | 3; back: string; onBack: () => void }) {
  return <header className="ck-head">
    <button type="button" className="back-link" onClick={onBack}><ChevronLeft size={16} /> {back}</button>
    <h1>{title}</h1>
    <div className="ck-progress" role="img" aria-label={`Étape ${step} sur 3`}>{[1, 2, 3].map((index) => <i key={index} className={index <= step ? "is-on" : ""} />)}</div>
  </header>;
}

function ChoiceCard({ icon, title, text, price, onClick }: { icon: ReactNode; title: string; text: string; price: string; onClick: () => void }) {
  return <button type="button" className="ck-choice" onClick={onClick}>
    <span className="ck-choice-icon">{icon}</span>
    <strong>{title}</strong>
    <span className="ck-choice-text">{text}</span>
    <span className="ck-choice-foot"><b>{price}</b><ArrowRight size={20} /></span>
  </button>;
}

function CartLines() {
  const { cart } = useOrion();
  return <ul className="ck-lines">{cart.map((line) => <li key={line.product.id}><img src={line.product.image} alt="" /><span><strong>{line.product.name}</strong><small>{line.quantity} × {formatCfa(getSellingPrice(line.product))}</small></span></li>)}</ul>;
}

/** Retour de FedaPay : vérification, puis confirmé, refusé ou en attente. Après un retrait payé, la boutique est montrée sur la carte. */
function PaymentResult({ reference }: { reference: string }) {
  const navigate = useNavigate();
  const params = new URLSearchParams(useLocation().search);
  const mission = params.get("purpose") === "mission";
  const fromMobile = params.get("orion_mobile") === "1";
  const { session, clearCart, setLiveAttribution } = useOrion();
  const ordersName = session?.role === "COMMERCANT" ? "Mes achats" : "Mes commandes";
  const token = session?.token;
  const [payment, setPayment] = useState<PaymentView>({ state: "checking", reference, mission });
  const [pickup, setPickup] = useState<PickupShop[]>([]);
  const ordersPath = payment.saleId ? `${myOrdersPath(session?.role)}/${payment.saleId}` : myOrdersPath(session?.role);

  useEffect(() => {
    let active = true;
    let attempts = 0;
    let timeout: number | undefined;
    const finish = (state: PaymentView["state"], isMission: boolean, saleId?: number) => {
      if (fromMobile) {
        window.location.assign(`orionmobile://checkout?fedapay_reference=${encodeURIComponent(reference)}${isMission ? "&purpose=mission" : ""}`);
        return;
      }
      if (state === "success" && !isMission) { clearCart(); setLiveAttribution(null); }
      setPayment({ state, reference, mission: isMission, saleId });
    };
    const check = async () => {
      try {
        const transaction = await checkFedaPayPayment(reference);
        if (!active) return;
        const refused = transaction.status === "FAILED" || transaction.status === "REFUNDED";
        if (transaction.purpose === "MISSION_PUBLICATION") {
          if (transaction.status === "SUCCESS" && transaction.mission?.publicationPayee) return finish("success", true);
          if (refused) return finish("failed", true);
        } else {
          if (transaction.status === "SUCCESS" || transaction.vente?.statut === "payee") return finish("success", false, transaction.vente?.id);
          if (refused || transaction.vente?.statut === "echouee" || transaction.vente?.statut === "remboursee") return finish("failed", false);
        }
      } catch (reason) {
        console.error("FedaPay payment status check failed.", reason);
      }
      if (!active) return;
      attempts += 1;
      if (attempts < 12) timeout = window.setTimeout(() => { void check(); }, 2500);
      else finish("pending", mission);
    };
    void check();
    return () => { active = false; window.clearTimeout(timeout); };
  }, [reference, mission, fromMobile, clearCart, setLiveAttribution]);

  // Commande payée en retrait : où aller la chercher.
  useEffect(() => {
    if (payment.state !== "success" || payment.mission || !payment.saleId || !token) return;
    let active = true;
    getMyPurchases(token)
      .then((purchases) => {
        const purchase = purchases.find((item) => item.id === payment.saleId);
        return purchase?.modeLivraison === "retrait" && purchase.produits?.length ? getPickupShops(token, purchase.produits.map((product) => product.id)) : [];
      })
      .then((shops) => { if (active) setPickup(shops); })
      .catch(() => undefined); // La commande reste visible, avec la boutique, dans « Mes commandes ».
    return () => { active = false; };
  }, [payment, token]);

  if (pickup.length) {
    const placed = placedShops(pickup);
    return <section className="ck-collect">
      <header className="ck-collect-head"><span className="ck-collect-check"><CircleCheckBig size={26} /></span><div><h1>C’est payé. Allez chercher votre colis.</h1><p>Sur place, scannez le code QR du vendeur depuis {ordersName} pour confirmer la remise.</p></div></header>
      <div className={`ck-layout${placed.length ? " is-map" : ""}`}>
        {placed.length ? <RouteMap shops={placed} label={`Position de ${placed.map((shop) => shop.nom).join(", ")}`} /> : null}
        <aside className="ck-panel"><h2>{pickup.length > 1 ? "Vos boutiques" : "Votre boutique"}</h2>
          <ul className="ck-shops">{pickup.map((shop) => <li key={shop.id}><span className="ck-shop-icon"><MapPin size={20} /></span><span><strong>{shop.nom}</strong>{shop.address ? <small>{shop.address}</small> : null}<a href={directionsUrl(shop)} target="_blank" rel="noreferrer"><Navigation size={14} /> Itinéraire</a></span></li>)}</ul>
          <button type="button" className="public-primary-button ck-pay" onClick={() => navigate(ordersPath, { replace: true })}>Voir ma commande <ArrowRight size={17} /></button>
          <small className="payment-result-reference">Référence : {reference}</small>
        </aside>
      </div>
    </section>;
  }

  const content = {
    checking: { icon: <LoaderCircle size={34} className="payment-result-spin" />, title: "Vérification du paiement…", text: "Nous attendons la confirmation de FedaPay. Ne fermez pas cette page." },
    success: { icon: <CircleCheckBig size={34} />, title: payment.mission ? "Votre opportunité est publiée." : "Merci, votre commande est payée.", text: payment.mission ? "Elle est maintenant visible par tous sur Orion." : `Le vendeur est prévenu. Suivez-la et confirmez la remise depuis ${ordersName}.` },
    failed: { icon: <CircleX size={34} />, title: "Le paiement n’a pas abouti.", text: "Aucun montant n’a été retenu. Vous pouvez réessayer, avec un autre numéro Mobile Money si besoin." },
    pending: { icon: <Clock3 size={34} />, title: "Paiement pas encore confirmé.", text: "FedaPay n’a pas encore confirmé le paiement. Vérifiez à nouveau dans quelques instants : votre référence est conservée." },
  }[payment.state];
  const primary = payment.state === "success"
    ? { label: payment.mission ? "Voir mes opportunités" : "Voir ma commande", run: () => navigate(payment.mission ? "/dashboard/opportunities" : ordersPath, { replace: true }) }
    : payment.state === "failed"
      ? { label: payment.mission ? "Retour à mes opportunités" : "Retour au panier", run: () => navigate(payment.mission ? "/dashboard/opportunities" : "/cart", { replace: true }) }
      : payment.state === "pending" ? { label: "Vérifier à nouveau", run: () => window.location.reload() } : null;
  return <section className={`payment-result is-${payment.state}`} aria-live="polite">
    <span className="payment-result-icon">{content.icon}</span>
    <h1>{content.title}</h1>
    <p>{content.text}</p>
    <small className="payment-result-reference">Référence : {reference}</small>
    {primary ? <div className="payment-result-actions"><button type="button" className="public-primary-button" onClick={primary.run}>{primary.label} <ArrowRight size={17} /></button><button type="button" className="button button-quiet" onClick={() => navigate("/", { replace: true })}>Retour à l’accueil</button></div> : null}
  </section>;
}
