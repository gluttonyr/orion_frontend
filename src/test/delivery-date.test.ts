import { describe, expect, it } from "vitest";
import { deadlineOf, delayChoices } from "../lib/delivery-date";

const now = Date.parse("2026-12-29T22:30:00Z");
const of = (livraisonSouhaitee: string | null, statut = "attribuee") => deadlineOf({ livraisonSouhaitee, statut }, now);

describe("jour de livraison souhaité", () => {
  it("propose d'aujourd'hui à cinq jours", () => {
    const choices = delayChoices(now);
    expect(choices.map((choice) => choice.days)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(choices[0]).toMatchObject({ label: "Aujourd’hui", date: "mardi 29 décembre" });
    expect(choices[5]).toMatchObject({ label: "Dans 5 jours", date: "dimanche 3 janvier" });
  });

  it("signale l'urgence et le retard, mais pas sur une commande livrée", () => {
    expect(of("2026-12-29")).toEqual({ text: "À livrer aujourd’hui", tone: "today" });
    expect(of("2026-12-30").text).toContain("demain");
    expect(of("2026-12-28").tone).toBe("late");
    expect(of("2026-12-28", "livree").tone).toBe("none");
    expect(of(null).text).toBe("Délai non précisé");
  });
});
