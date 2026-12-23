import { describe, expect, it } from "vitest";
import { menuBadge, notificationPath } from "../lib/notification-routing";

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
    expect(notificationPath("message_new", "COMMERCANT")).toBe("/dashboard/messages");
  });
});
