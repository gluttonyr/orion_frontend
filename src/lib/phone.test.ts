import { describe, expect, it } from "vitest";
import { countryCallingCodes, countryIso } from "./country-calling-codes";
import { cleanLocalNumber, normalizePhone, phoneExample } from "./phone";

describe("numéro de téléphone", () => {
  it("ne laisse passer que des chiffres", () => {
    expect(cleanLocalNumber("90a1#1 22-33é", "+228")).toBe("90112233");
    expect(cleanLocalNumber("+228 90 11 22 33", "+228")).toBe("90112233");
    expect(cleanLocalNumber("0022890112233", "+228")).toBe("90112233");
  });

  it("applique le format togolais", () => {
    expect(normalizePhone("90112233", "+228")).toBe("+228 90112233");
    for (const wrong of ["", "9011223", "901122334", "12345678", "50112233"]) expect(normalizePhone(wrong, "+228")).toBeNull();
  });

  it("applique le format du pays choisi", () => {
    expect(normalizePhone("0712345678", "+225")).toBe("+225 0712345678");
    expect(normalizePhone("90112233", "+225")).toBeNull();
  });

  it("propose pour chaque pays un exemple qui est accepté", () => {
    for (const { name, dialCode } of countryCallingCodes) {
      const example = phoneExample(countryIso(dialCode));
      expect(normalizePhone(cleanLocalNumber(example, dialCode), dialCode), `${name} : ${example}`).not.toBeNull();
    }
  });
});
