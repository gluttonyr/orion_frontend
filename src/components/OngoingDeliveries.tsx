import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Navigation, Truck } from "lucide-react";
import { useNotifications } from "../NotificationsContext";
import { useOrion } from "../OrionContext";
import { getMyPurchases, type PurchaseRecord } from "../lib/order-service";
import { myOrdersPath } from "../lib/notification-routing";
import { canFollow } from "../lib/purchase-status";
import { useCustomerDeliveries } from "../lib/use-customer-deliveries";
import { DeadlineTag } from "./DeadlineTag";
import "../notifications.css";

/** Raccourci de l'accueil (client, ou commerçant pour ses propres achats) : chaque livraison commencée, avec la carte à un clic. */
export function OngoingDeliveries() {
  const { session } = useOrion();
  const { deliveries, refresh } = useCustomerDeliveries();
  const { items } = useNotifications();
  const newest = items[0]?.id;
  // Une étape vient d'être annoncée : la carte change en même temps que la cloche.
  useEffect(() => { if (newest) refresh(); }, [newest, refresh]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const token = session?.token;
  const moving = deliveries.filter((delivery) => canFollow(delivery.statut));
  const movingKey = moving.map((delivery) => delivery.id).join(",");
  // Les achats ne servent qu'à nommer les articles : inutile de les lire quand rien n'est en route.
  useEffect(() => {
    if (!token || !movingKey) return;
    let current = true;
    getMyPurchases(token).then((records) => { if (current) setPurchases(records); }).catch(() => undefined);
    return () => { current = false; };
  }, [token, movingKey]);
  const started = moving.filter((delivery) => purchases.find((purchase) => purchase.id === delivery.venteId)?.statut !== "remboursee");
  if (!started.length) return null;
  return <section className="ongoing" aria-label="Livraisons en cours">{started.map((delivery) => {
    const articles = purchases.find((purchase) => purchase.id === delivery.venteId)?.produits?.map((product) => product.nom).join(", ");
    return <article key={delivery.id}>
      <span className="ongoing-icon"><Truck size={24} aria-hidden="true" /></span>
      <div><h2>{delivery.statut === "en_route" ? "Votre commande est en route" : "Le livreur a votre colis"}</h2>
        <p>{articles || `Commande ${delivery.reference}`}{delivery.livreur ? `, avec ${delivery.livreur.nom}` : ""}</p>
        {delivery.livraisonSouhaitee ? <DeadlineTag delivery={delivery} /> : null}</div>
      <Link className="button ongoing-follow" to={`${myOrdersPath(session?.role)}/${delivery.venteId}?suivi=1`}><Navigation size={17} /> Suivre la livraison</Link>
    </article>;
  })}</section>;
}
