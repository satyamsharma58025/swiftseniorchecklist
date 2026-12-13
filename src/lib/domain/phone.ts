import { normalizePhone, toWhatsAppNumber } from "@/lib/business-logic";

export function normalizeIndianPhone(input: string): string {
  return normalizePhone(input);
}

export function toWhatsAppRecipient(input: string | null | undefined): string | null {
  return toWhatsAppNumber(input);
}
