// Registered-company data used by the legal pages, the footer and the FAQ.
//
// ⚠ MOCK DATA — TODO(user): legalName and address are realistic stand-ins
// (India, Delhi) until the entity is registered. Replace them with the
// registered details before launch. Never invent a registration number.

export const COMPANY = {
  legalName: "Cantle Labs Private Limited",
  jurisdiction: "India",
  address: "4th Floor, Block E, Connaught Place, New Delhi 110001, India",
  contactEmail: "hello@cantlefinance.xyz",
  privacyEmail: "privacy@cantlefinance.xyz",
  // TODO(user): confirm this mailbox exists and is monitored before launch.
  securityEmail: "security@cantlefinance.xyz",
  // ISO "YYYY-MM-DD" — shown as "Last updated" on the legal documents.
  // Matches TERMS_VERSION in lib/compliance/terms.ts.
  legalUpdated: "2026-10-30",
} as const

export const SOCIALS = [
  { label: "X", href: "https://x.com/cantlefinance" },
  { label: "Telegram", href: "https://t.me/cantlefinance" },
] as const
