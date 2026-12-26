import { useCallback, useEffect, useState } from "react";
import { useOrion } from "../OrionContext";
import { getMyDeliveries, type CustomerDelivery } from "./delivery-service";

/** Livraisons du client. Les étapes avancent toutes seules tant qu'une livraison est en cours. */
export function useCustomerDeliveries(refreshMs = 30_000) {
  const { session } = useOrion();
  const token = session?.token;
  const [deliveries, setDeliveries] = useState<CustomerDelivery[]>([]);
  const [loaded, setLoaded] = useState(false);
  const refresh = useCallback(() => { if (token) getMyDeliveries(token)
    .then((next) => { setDeliveries(next); setLoaded(true); }).catch(() => undefined); }, [token]);
  useEffect(() => { setDeliveries([]); refresh(); }, [refresh]);
  const waiting = deliveries.some((delivery) => delivery.statut !== "livree");
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") refresh(); }, refreshMs);
    return () => window.clearInterval(timer);
  }, [waiting, refresh, refreshMs]);
  return { deliveries, loaded, refresh };
}
