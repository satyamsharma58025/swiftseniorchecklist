import { describe, expect, it } from "vitest";

import { normalizeIndianPhone, toWhatsAppRecipient } from "@/lib/domain/phone";

describe("domain phone helpers", () => {
  it("normalizes Indian mobile numbers to E.164", () => {
    expect(normalizeIndianPhone("98765 43210")).toBe("+919876543210");
    expect(normalizeIndianPhone("+91 98765-43210")).toBe("+919876543210");
  });

  it("returns a WhatsApp recipient or null", () => {
    expect(toWhatsAppRecipient("09876543210")).toBe("919876543210");
    expect(toWhatsAppRecipient("TBD")).toBeNull();
    expect(toWhatsAppRecipient(null)).toBeNull();
  });

  it("rejects invalid mobile numbers", () => {
    expect(() => normalizeIndianPhone("12345")).toThrow("Invalid Indian mobile number");
  });
});
