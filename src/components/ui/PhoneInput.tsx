"use client";

import { normalizeIndianPhone } from "@/lib/domain/phone";

export function PhoneInput({ value, onChange, id = "phone" }: { value: string; onChange: (value: string) => void; id?: string }) {
  return (
    <input
      id={id}
      value={value}
      inputMode="tel"
      placeholder="+91 98765 43210"
      onChange={(event) => onChange(event.target.value)}
      onBlur={() => {
        try {
          onChange(normalizeIndianPhone(value));
        } catch {
          // Keep the user's input visible so the form can show validation.
        }
      }}
      className="neo-border w-full bg-white px-3 py-2.5 text-sm"
    />
  );
}
