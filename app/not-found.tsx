import { TextLink } from "@/components/marketing/text-link"

// The only 404 (design §3.1): any URL that matches no route, and every
// notFound() thrown below the root, including an unknown blog or docs slug.
// It renders inside the root layout, so the shell and the dark theme come
// with it.
//
// No metadata: Next injects `noindex` for a 404 automatically.

export default function NotFound() {
  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col items-start gap-6 px-4 py-24 sm:px-6 sm:py-32">
      <p className="font-mono tabular-nums text-6xl font-medium tracking-tighter text-primary sm:text-8xl">
        404
      </p>
      <h1 className="max-w-2xl font-sans text-4xl font-medium tracking-tight text-balance sm:text-5xl">
        That page doesn&apos;t exist.
      </h1>
      <p className="max-w-2xl text-lg leading-relaxed text-pretty text-muted-foreground">
        The link may be mistyped, or the page may have moved since it was
        shared.
      </p>
      <p className="flex flex-wrap gap-x-6 gap-y-2 text-base">
        <TextLink href="/">Go to the Dashboard</TextLink>
        <TextLink href="/docs">Read the docs</TextLink>
      </p>
    </section>
  )
}
