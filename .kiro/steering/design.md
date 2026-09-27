---
inclusion: fileMatch
fileMatchPattern: "seeker/{components,app}/**/*.tsx"
---

# Design system

Branding is deferred for the foundation phase. Keep the existing neutral
theme as-is — don't introduce a new color system, new fonts, or a logo/brand
pass while building foundation-era UI.

## Tokens

- shadcn style `base-nova` on Base UI (`components.json`).
- Base color: **zinc**. Tailwind CSS variables (`app/globals.css`) define the
  full `--background`/`--foreground`/`--primary`/etc. token set in OKLCH for
  both light and dark mode. Use the semantic tokens (`bg-background`,
  `text-foreground`, `bg-primary`, etc.) via Tailwind utility classes, not
  raw color values.
- `--radius: 0.45rem` is the base radius; `--radius-sm`/`md`/`lg`/`xl`/`2xl`/
  `3xl`/`4xl` scale from it. Don't hardcode `rounded-[Npx]`.
- Icon library: `@tabler/icons-react` (`iconLibrary: "tabler"` in
  `components.json`).

## Fonts

Four fonts are already wired in `app/layout.tsx`, each as a CSS variable:

| Font | Variable | Use |
|---|---|---|
| Geist | `--font-sans` | UI sans (default body/UI text via Tailwind `font-sans`) |
| Geist Mono | `--font-mono` | Code, addresses, numeric/tabular data |
| Lora | `--font-serif` | Applied at `html` level as the default serif (`font-serif` base class) |
| Merriweather | `--font-heading` | Headings |

Don't add a new `next/font/google` import or swap any of these four without
a design decision — this is a deliberate set, not a placeholder.

## Imports and structure

- Import UI primitives from `@/components/ui/*` (shadcn components), not by
  relative path.
- New shared UI primitives go in `components/ui/`; feature-specific
  components go directly in `components/`.
- Use `cn()` (`lib/utils.ts`) to merge Tailwind classes conditionally, and
  `cva` for variant-based component styling — both are already registered as
  `tailwindFunctions` in `.prettierrc` so Prettier sorts their class strings.

## Scope for this phase

No product UI ships in seeker-foundation. The only screen is the dev-only
`/spike` page (`app/(dev)/spike/`), which is functional, not styled —
don't invest design effort there. Product UI (comparison table, borrow
form, position cards) starts in `seeker-read-layer-compare` and later specs;
this doc's tokens/fonts apply to that work too.
