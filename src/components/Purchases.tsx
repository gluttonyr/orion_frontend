import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight, Download, MapPin, Navigation, Phone, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { formatCfa, useOrion } from "../OrionContext";
import { DeadlineTag } from "./DeadlineTag";
import { getUploadUrl } from "../lib/api";
import type { CustomerDelivery, DeliveryStatus } from "../lib/delivery-service";
import { downloadInvoice, getMyPurchases, type PurchaseRecord } from "../lib/order-service";
import { canFollow, purchaseState } from "../lib/purchase-status";
import { useCustomerDeliveries } from "../lib/use-customer-deliveries";
import { ClientHandoverScanner } from "./HandoverTools";
import { ListPagination, usePagination } from "./ListPagination";
import { OrionLoader } from "./OrionLoader";
import "../achats.css";

/** La carte est lourde : elle n’est chargée que si le client demande à suivre son livreur. */
const CourierTracking = lazy(() => import("./CourierTracking").then((module) => ({ default: module.CourierTracking })));

type Remise = NonNullable<PurchaseRecord["remises"]>[number];

const day = (value: string) => new Date(value).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const dayTime = (value: string) => new Date(value).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const orderName = (purchase: PurchaseRecord) => purchase.produits?.map((product) => product.nom).join(", ") || "Commande Orion";

function usePurchases() {
  const { session } = useOrion();
  const token = session?.token;
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = useCallback(() => {
    if (!token) { setLoading(false); return; }
    getMyPurchases(token)
      .then((records) => { setPurchases(records); setError(""); })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Impossible de charger vos commandes."))
      .finally(() => setLoading(false));
  }, [token]);
  useEffect(refresh, [refresh]);
  return { purchases, loading, error, refresh };
}

function Thumb({ purchase }: { purchase: PurchaseRecord }) {
  const image = purchase.produits?.find((product) => product.image)?.image;
  return <span className="achat-thumb">{image ? <img src={getUploadUrl(image)} alt="" loading="lazy" /> : <ShoppingBag size={20} aria-hidden="true" />}</span>;
}

/** Liste des achats : une ligne par commande, le reste s’ouvre au clic. */
export function PurchaseList({ base }: { base: string }) {
  const { purchases, loading, error } = usePurchases();
  const { deliveries } = useCustomerDeliveries();
  // Depuis une notification, on connaît la livraison, pas la commande : on ouvre la bonne dès qu'elle est trouvée.
  const [params] = useSearchParams();
  const asked = deliveries.find((item) => item.id === Number(params.get("livraison")));
  const page = usePagination(purchases);
  if (asked) return <Navigate replace to={`${base}/${asked.venteId}?suivi=1`} />;
  if (loading) return <OrionLoader label="Chargement de vos commandes…" />;
  if (error) return <p className="auth-error" role="alert">{error}</p>;
  if (!purchases.length) return <div className="store-list-empty"><ShoppingBag size={22} /><p>Vous n’avez pas encore de commande.</p><Link className="button button-dark" to="/marketplace">Découvrir les produits <ArrowRight size={15} /></Link></div>;
  return <><ul className="achat-list">{page.pageItems.map((purchase) => {
    const state = purchaseState(purchase, deliveries.find((item) => item.venteId === purchase.id)?.statut);
    return <li key={purchase.id}><Link className="achat-row" to={`${base}/${purchase.id}`}>
      <Thumb purchase={purchase} />
      <span className="achat-main"><strong>{orderName(purchase)}</strong><small>{day(purchase.date_achat)} · {purchase.modeLivraison === "livraison" ? "Livraison" : "Retrait en boutique"}</small></span>
      <span className="achat-side"><strong>{formatCfa(Number(purchase.prix_total ?? 0))}</strong><span className={`achat-state is-${state.tone}`}>{state.label}</span></span>
      <ChevronRight className="achat-go" size={18} aria-hidden="true" />
    </Link></li>;
  })}</ul><ListPagination {...page} /></>;
}

/** Tout sur une commande : articles, prix, facture, étapes, code de remise et suivi du livreur. */
export function PurchaseDetail({ base, id, backLabel }: { base: string; id: number; backLabel: string }) {
  const { session } = useOrion();
  const { purchases, loading, error, refresh } = usePurchases();
  // La page est ouverte pour attendre : on regarde plus souvent que dans la liste.
  const { deliveries, loaded, refresh: refreshDeliveries } = useCustomerDeliveries(10_000);
  const [params, setParams] = useSearchParams();
  const [downloading, setDownloading] = useState(false);
  const purchase = purchases.find((item) => item.id === id);
  const delivery = deliveries.find((item) => item.venteId === id);
  const back = <Link className="back-link" to={base}><ChevronLeft size={16} /> {backLabel}</Link>;

  if (loading) return <OrionLoader label="Chargement de votre commande…" />;
  if (error) return <div className="achat-detail">{back}<p className="auth-error" role="alert">{error}</p></div>;
  if (!purchase) return <div className="achat-detail">{back}<div className="store-list-empty"><ShoppingBag size={22} /><p>Cette commande est introuvable dans votre compte.</p></div></div>;

  const token = session?.token;
  const state = purchaseState(purchase, delivery?.statut);
  const refunded = purchase.statut === "remboursee";
  const byDelivery = purchase.modeLivraison === "livraison";
  const followable = !refunded && canFollow(delivery?.statut);
  const following = followable && params.get("suivi") === "1";
  const articlesTotal = purchase.remises?.reduce((sum, remise) => sum + Number(remise.montant), 0) ?? 0;
  const invoice = async () => {
    if (!token) return;
    setDownloading(true);
    try { await downloadInvoice(token, purchase); }
    catch (reason) { toast.error(reason instanceof Error ? reason.message : "La facture n’a pas pu être téléchargée."); }
    finally { setDownloading(false); }
  };

  return <div className="achat-detail">
    {back}
    <header className="achat-head">
      <div><h2>{orderName(purchase)}</h2><p>Commande {purchase.reference} du {day(purchase.date_achat)}</p><span className={`achat-state is-${state.tone}`}>{state.label}</span></div>
      <div className="achat-actions">
        {followable ? <button type="button" className="button button-dark" aria-expanded={following} onClick={() => setParams(following ? {} : { suivi: "1" }, { replace: true })}><Navigation size={15} /> {following ? "Masquer la carte" : "Suivre le livreur"}</button> : null}
        <button type="button" className="button button-quiet" disabled={downloading} onClick={() => void invoice()}><Download size={15} /> {downloading ? "Préparation…" : "Facture PDF"}</button>
      </div>
    </header>

    {following && delivery ? <section className="achat-block"><h3>Votre livreur en direct</h3><Suspense fallback={<p>Chargement de la carte…</p>}><CourierTracking delivery={delivery} onChange={refreshDeliveries} /></Suspense></section> : null}

    <div className="achat-columns">
      <div className="achat-column">
        {delivery?.codeRemise && !refunded ? <HandoverCode delivery={delivery} /> : null}
        {byDelivery && !refunded ? <DeliveryProgress delivery={delivery} /> : null}
        {!byDelivery && token ? purchase.remises?.map((remise) => <PickupBlock key={remise.id} remise={remise} orderId={purchase.id} token={token} onConfirmed={refresh} />) : null}
        {byDelivery && !refunded && loaded && !delivery && purchase.statut === "payee" ? <p className="achat-note">Votre livraison est en cours de préparation. Cette page se met à jour toute seule.</p> : null}
      </div>
      <section className="achat-block">
        <h3>Articles</h3>
        {purchase.remises?.map((remise) => <div className="achat-seller" key={remise.id}>
          <small>Vendu par {remise.boutique?.nom ?? "une boutique Orion"}</small>
          <ul>{remise.articles.map((article, index) => {
            const image = purchase.produits?.find((product) => product.id === article.produitId)?.image;
            return <li key={`${article.produitId ?? article.nom}-${index}`}>
              <span className="achat-thumb">{image ? <img src={getUploadUrl(image)} alt="" /> : <ShoppingBag size={18} aria-hidden="true" />}</span>
              <span className="achat-main"><strong>{article.nom}</strong><small>{article.quantite}{article.prixUnitaire != null ? ` × ${formatCfa(article.prixUnitaire)}` : " article(s)"}</small></span>
              {article.prixUnitaire != null ? <b>{formatCfa(article.prixUnitaire * article.quantite)}</b> : null}
            </li>;
          })}</ul>
        </div>)}
        <dl className="achat-totals">
          <div><dt>Articles</dt><dd>{formatCfa(articlesTotal)}</dd></div>
          <div><dt>{byDelivery ? `Livraison${purchase.distanceKm ? ` (${purchase.distanceKm.toLocaleString("fr-FR")} km)` : ""}` : "Retrait en boutique"}</dt><dd>{byDelivery ? formatCfa(Number(purchase.fraisLivraison ?? 0)) : "Sans frais"}</dd></div>
          <div className="is-total"><dt>{refunded ? "Total remboursé" : "Total payé"}</dt><dd>{formatCfa(Number(purchase.prix_total ?? 0))}</dd></div>
        </dl>
      </section>
    </div>
  </div>;
}

const STEPS: Array<{ statut: DeliveryStatus; label: string; date: keyof CustomerDelivery["dates"] }> = [
  { statut: "a_attribuer", label: "Commande reçue", date: "creee" },
  { statut: "attribuee", label: "Livreur choisi", date: "attribuee" },
  { statut: "recuperee", label: "Colis récupéré", date: "recuperee" },
  { statut: "en_route", label: "En route vers vous", date: "enRoute" },
  { statut: "livree", label: "Livrée", date: "livree" },
];

function DeliveryProgress({ delivery }: { delivery?: CustomerDelivery }) {
  if (!delivery) return null;
  const reached = STEPS.findIndex((step) => step.statut === delivery.statut);
  const courier = delivery.livreur;
  return <section className="achat-block">
    <h3>Livraison</h3>
    {delivery.livraisonSouhaitee ? <DeadlineTag delivery={delivery} /> : null}
    {courier ? <div className="achat-courier"><div><strong>{courier.nom}</strong><small>Votre livreur{delivery.service ? `, ${delivery.service.nom}` : ""}</small></div>
      {courier.telephone && delivery.statut !== "livree" ? <a className="button button-quiet" href={`tel:${courier.telephone.replace(/\s/g, "")}`}><Phone size={15} /> Appeler</a> : null}</div>
      : <p className="achat-note">Un service de livraison va prendre votre commande en charge.</p>}
    <ol className="achat-steps">{STEPS.map((step, index) => {
      const date = delivery.dates[step.date];
      return <li key={step.statut} className={index <= reached ? "is-done" : ""} aria-current={index === reached ? "step" : undefined}><span>{step.label}</span>{index <= reached && date ? <time dateTime={date}>{dayTime(date)}</time> : null}</li>;
    })}</ol>
    {delivery.statut === "attribuee" ? <p className="achat-note">Vous pourrez suivre le livreur sur la carte dès qu’il aura votre colis.</p> : null}
  </section>;
}

function HandoverCode({ delivery }: { delivery: CustomerDelivery }) {
  const code = delivery.codeRemise ?? "";
  return <section className="achat-block achat-code">
    {delivery.qrDataUrl ? <img src={delivery.qrDataUrl} alt="QR de remise de la commande" width={148} height={148} /> : null}
    <div><h3>Votre code de remise</h3><span className="achat-digits">{code.slice(0, 3)} {code.slice(3)}</span><p>Montrez ce QR ou dictez ces chiffres au livreur, une fois le colis entre vos mains.</p></div>
  </section>;
}

/** Retrait : où aller chercher les articles de ce vendeur, puis le scan de son QR. */
function PickupBlock({ remise, orderId, token, onConfirmed }: { remise: Remise; orderId: number; token: string; onConfirmed: () => void }) {
  const shop = remise.boutique;
  if (remise.statut !== "bloquee") return <section className="achat-block"><h3>Retrait chez {shop?.nom ?? "le vendeur"}</h3><p className="achat-note">{remise.statut === "liberee" ? `Colis récupéré${remise.dateRemise ? ` le ${dayTime(remise.dateRemise)}` : ""}.` : "Cette commande a été remboursée."}</p></section>;
  const placed = shop?.latitude != null && shop.longitude != null;
  const destination = placed ? `${shop.latitude},${shop.longitude}` : shop?.address ?? shop?.nom;
  return <section className="achat-block">
    <h3>À récupérer en boutique</h3>
    {shop ? <div className="achat-courier"><div><strong>{shop.nom}</strong>{shop.address ? <small>{shop.address}</small> : null}</div>
      <div className="achat-actions">{placed ? <a className="button button-quiet" href={`https://www.openstreetmap.org/?mlat=${shop.latitude}&mlon=${shop.longitude}#map=18/${shop.latitude}/${shop.longitude}`} target="_blank" rel="noreferrer"><MapPin size={15} /> Carte</a> : null}
        <a className="button button-quiet" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination ?? "")}`} target="_blank" rel="noreferrer"><Navigation size={15} /> Itinéraire</a></div></div> : null}
    <p className="achat-note">Sur place, scannez le code QR du vendeur pour confirmer que vous avez le colis.</p>
    <ClientHandoverScanner token={token} orderId={orderId} onConfirmed={onConfirmed} />
  </section>;
}
