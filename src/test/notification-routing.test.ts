import { describe, expect, it } from "vitest";
import { followPath, menuBadge, notificationPath, purchaseIdFromPath } from "../lib/notification-routing";

describe("notifications et menu", () => {
  it("n’affiche aucun chiffre sans notification non lue", () => {
    expect(menuBadge("COMMERCANT", "opportunities", {}, 0)).toBe(0);
    expect(menuBadge("COMMERCANT", "analytics", { order_received: 3 }, 3)).toBe(0);
  });

  it("additionne les types rattachés à l’entrée du menu", () => {
    expect(menuBadge("ADMIN", "orders", { admin_order: 2, admin_refund: 1, admin_report: 5 }, 8)).toBe(3);
    expect(menuBadge("GESTIONNAIRE_LIVRAISON", "notifications", { delivery_new: 2 }, 4)).toBe(4);
  });

  it("n’envoie jamais un client vers les pages du gestionnaire", () => {
    expect(notificationPath("delivery_on_way", "UTILISATEUR")).toBe("/purchases");
    expect(notificationPath("delivery_new", "GESTIONNAIRE_LIVRAISON")).toBe("/dashboard/livraisons?onglet=file");
    expect(notificationPath("delivery_on_way", "COMMERCANT")).toBe("/dashboard/achats");
    expect(notificationPath("order_received", "COMMERCANT")).toBe("/dashboard/orders");
    expect(notificationPath("message_new", "COMMERCANT")).toBe("/dashboard/messages");
  });

  it("reconnaît la page d’un achat selon le rôle", () => {
    expect(purchaseIdFromPath("/dashboard/achats/18", "COMMERCANT")).toBe(18);
    expect(purchaseIdFromPath("/dashboard/orders/18", "COMMERCANT")).toBeNull();
    expect(purchaseIdFromPath("/dashboard/orders/18", "UTILISATEUR")).toBe(18);
    expect(purchaseIdFromPath("/dashboard/orders/18x", "UTILISATEUR")).toBeNull();
  });

  it("propose de suivre une livraison commencée, sur sa notification la plus récente seulement", () => {
    const notice = (id: number, type: string, referenceId = 7) => ({ id, type, referenceId });
    const [picked, way, done] = [notice(1, "delivery_picked_up"), notice(2, "delivery_on_way"), notice(3, "delivery_done")];
    expect(followPath(way, [way, picked], "UTILISATEUR")).toBe("/dashboard/orders?livraison=7");
    expect(followPath(way, [way, picked], "COMMERCANT")).toBe("/dashboard/achats?livraison=7");
    expect(followPath(picked, [way, picked], "UTILISATEUR")).toBeNull();
    expect(followPath(way, [done, way], "UTILISATEUR")).toBeNull();
    expect(followPath(way, [notice(3, "delivery_done", 8), way], "UTILISATEUR")).not.toBeNull();
    expect(followPath(way, [way], "GESTIONNAIRE_LIVRAISON")).toBeNull();
  });
});
