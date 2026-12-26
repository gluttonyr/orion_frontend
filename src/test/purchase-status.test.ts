import { describe, expect, it } from "vitest";
import type { PurchaseRecord } from "../lib/order-service";
import { canFollow, purchaseState } from "../lib/purchase-status";

const order = (values: Partial<PurchaseRecord>): PurchaseRecord => ({ id: 1, reference: "R", date_achat: "", prix_total: 1, statut: "payee", ...values });
const remise = (statut: string) => ({ id: 1, commercantId: 1, montant: 1, statut, articles: [] });

describe("état d’un achat", () => {
  it("suit la livraison, sauf si la commande est remboursée", () => {
    expect(purchaseState(order({ modeLivraison: "livraison" })).label).toBe("En préparation");
    expect(purchaseState(order({ modeLivraison: "livraison" }), "en_route")).toEqual({ label: "En route", tone: "move" });
    expect(purchaseState(order({ modeLivraison: "livraison", statut: "remboursee" }), "en_route").label).toBe("Remboursée");
  });
  it("attend tous les vendeurs pour un retrait", () => {
    expect(purchaseState(order({ remises: [remise("liberee"), remise("bloquee")] })).label).toBe("À récupérer");
    expect(purchaseState(order({ remises: [remise("liberee")] })).label).toBe("Récupérée");
  });
  it("ouvre le suivi seulement quand le livreur a le colis", () => {
    expect(["a_attribuer", "attribuee", "recuperee", "en_route", "livree"].filter((statut) => canFollow(statut as never))).toEqual(["recuperee", "en_route"]);
  });
});
