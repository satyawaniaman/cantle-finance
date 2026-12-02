// Execution-based verification for the cantle-marketing-site spec.
//
// Why this file exists: there is no DOM test infrastructure in the repo
// (jsdom, happy-dom and @testing-library/* are all absent) and package.json
// is off-limits, so the usual route is closed. This drives the Chromium
// headless shell that is already cached under ~/Library/Caches/ms-playwright
// over CDP, using Bun's built-in WebSocket -- no dependency, no install.
//
// It lives outside seeker/ on purpose, so tsc, eslint and prettier never see
// it.
//
// Usage:
//   bun .kiro/specs/cantle-marketing-site/checks/marketing-dom-check.mts [origin]
//
// Default origin is http://localhost:3001 (the production server). Pass a dev
// origin to run the console-error pass against `next dev` as well. Exits
// non-zero on the first failed assertion group.

import { spawn } from "node:child_process"
import { mkdirSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

const ORIGIN = process.argv[2] ?? "http://localhost:3001"
const SHOT_DIR = "/tmp/marketing-shots"

const CHROME = join(
  homedir(),
  "Library/Caches/ms-playwright/chromium_headless_shell-1234",
  "chrome-headless-shell-mac-arm64/chrome-headless-shell"
)

const POSTS = [
  "/blog/borrow-against-an-xstock",
  "/blog/two-protocols-two-rate-bases",
]

let failures = 0
let checks = 0

function ok(name: string, pass: boolean, detail = "") {
  checks += 1
  if (!pass) failures += 1
  const mark = pass ? "PASS" : "FAIL"
  console.log(`${mark}  ${name}${detail ? ` -- ${detail}` : ""}`)
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}

// --- a very small CDP client ------------------------------------------------

interface Pending {
  resolve: (v: unknown) => void
  reject: (e: Error) => void
}

class Cdp {
  private ws!: WebSocket
  private nextId = 1
  private pending = new Map<number, Pending>()
  private handlers: ((m: string, p: Record<string, unknown>) => void)[] = []

  async connect(url: string) {
    this.ws = new WebSocket(url)
    await new Promise<void>((resolve, reject) => {
      this.ws.addEventListener("open", () => resolve(), { once: true })
      this.ws.addEventListener("error", () => reject(new Error("ws error")), {
        once: true,
      })
    })
    this.ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data))
      if (typeof msg.id === "number") {
        const p = this.pending.get(msg.id)
        if (!p) return
        this.pending.delete(msg.id)
        if (msg.error) p.reject(new Error(JSON.stringify(msg.error)))
        else p.resolve(msg.result)
        return
      }
      for (const h of this.handlers) h(msg.method, msg.params ?? {})
    })
  }

  on(handler: (method: string, params: Record<string, unknown>) => void) {
    this.handlers.push(handler)
  }

  send<T = Record<string, unknown>>(
    method: string,
    params: Record<string, unknown> = {},
    sessionId?: string
  ): Promise<T> {
    const id = this.nextId++
    const payload: Record<string, unknown> = { id, method, params }
    if (sessionId) payload.sessionId = sessionId
    this.ws.send(JSON.stringify(payload))
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
      })
      setTimeout(() => {
        if (this.pending.delete(id)) reject(new Error(`${method} timed out`))
      }, 30_000)
    })
  }

  close() {
    this.ws.close()
  }
}

// --- browser lifecycle -----------------------------------------------------

const port = 9222 + Math.floor(Math.random() * 500)
const chrome = spawn(
  CHROME,
  [
    "--headless",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--hide-scrollbars",
    `--remote-debugging-port=${port}`,
    "about:blank",
  ],
  { stdio: "ignore" }
)

async function debuggerUrl(): Promise<string> {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`)
      const json = (await res.json()) as { webSocketDebuggerUrl: string }
      if (json.webSocketDebuggerUrl) return json.webSocketDebuggerUrl
    } catch {
      // not up yet
    }
    await sleep(250)
  }
  throw new Error("chrome-headless-shell did not expose a CDP endpoint")
}

const cdp = new Cdp()
await cdp.connect(await debuggerUrl())

const { targetId } = await cdp.send<{ targetId: string }>(
  "Target.createTarget",
  { url: "about:blank" }
)
const { sessionId } = await cdp.send<{ sessionId: string }>(
  "Target.attachToTarget",
  { targetId, flatten: true }
)

// Console/log capture has to be subscribed before any navigation, which is
// the whole point of it: a hydration mismatch is reported once, during
// hydration.
const consoleProblems: string[] = []
const consoleIgnored: string[] = []

// Privy's auth iframe is mounted by app/providers.tsx, which app/layout.tsx
// wraps around BOTH route groups -- app-agent-owned files this spec may not
// touch. On a non-production origin it trips the frame-ancestors CSP and then
// fails postMessage, which is noise from someone else's module rather than a
// defect in the marketing pages. It is counted separately and reported, not
// silently dropped. (This is design.md request 4: Privy should not ship to
// the marketing host at all.)
const NOT_OURS = /privy|frame-ancestors|postMessage|favicon/i

function record(line: string) {
  if (NOT_OURS.test(line)) consoleIgnored.push(line)
  else consoleProblems.push(line)
}

cdp.on((method, params) => {
  if (method === "Runtime.consoleAPICalled") {
    const type = params.type as string
    if (type !== "error" && type !== "warning") return
    const args =
      (params.args as { value?: unknown; description?: string }[]) ?? []
    record(
      `[console.${type}] ${args
        .map((a) => String(a.value ?? a.description ?? ""))
        .join(" ")
        .slice(0, 300)}`
    )
  }
  if (method === "Log.entryAdded") {
    const entry = params.entry as { level: string; text: string; url?: string }
    if (entry.level !== "error" && entry.level !== "warning") return
    record(
      `[log.${entry.level}] ${(entry.url ?? "") + " " + entry.text.slice(0, 300)}`
    )
  }
})

await cdp.send("Runtime.enable", {}, sessionId)
await cdp.send("Log.enable", {}, sessionId)
await cdp.send("Page.enable", {}, sessionId)
await cdp.send("DOM.enable", {}, sessionId)

async function setViewport(width: number, height: number) {
  await cdp.send(
    "Emulation.setDeviceMetricsOverride",
    { width, height, deviceScaleFactor: 1, mobile: width < 640 },
    sessionId
  )
}

async function goto(path: string) {
  const loaded = new Promise<void>((resolve) => {
    const handler = (method: string) => {
      if (method === "Page.loadEventFired") resolve()
    }
    cdp.on(handler)
  })
  await cdp.send("Page.navigate", { url: `${ORIGIN}${path}` }, sessionId)
  await Promise.race([loaded, sleep(15_000)])
  // Let hydration finish; the console pass depends on it.
  await sleep(900)
}

async function evaluate<T>(expression: string): Promise<T> {
  const res = await cdp.send<{
    result: { value?: T }
    exceptionDetails?: { text: string; exception?: { description?: string } }
  }>(
    "Runtime.evaluate",
    { expression, returnByValue: true, awaitPromise: true },
    sessionId
  )
  if (res.exceptionDetails) {
    throw new Error(
      res.exceptionDetails.exception?.description ?? res.exceptionDetails.text
    )
  }
  return res.result.value as T
}

// `text` matters: without it Chromium delivers a rawKeyDown and never runs
// the default action, so Enter on a focused <button> produces no click. Tab
// and Escape need no text.
async function key(
  keyName: string,
  code: string,
  keyCode: number,
  text?: string
) {
  const base = {
    key: keyName,
    code,
    windowsVirtualKeyCode: keyCode,
    nativeVirtualKeyCode: keyCode,
  }
  await cdp.send(
    "Input.dispatchKeyEvent",
    text
      ? { type: "keyDown", ...base, text, unmodifiedText: text }
      : { type: "keyDown", ...base },
    sessionId
  )
  await cdp.send(
    "Input.dispatchKeyEvent",
    { type: "keyUp", ...base },
    sessionId
  )
  await sleep(150)
}

const pressTab = () => key("Tab", "Tab", 9)
const pressEscape = () => key("Escape", "Escape", 27)
const pressEnter = () => key("Enter", "Enter", 13, "\r")

async function screenshot(name: string) {
  const { data } = await cdp.send<{ data: string }>(
    "Page.captureScreenshot",
    { format: "png", captureBeyondViewport: false },
    sessionId
  )
  mkdirSync(SHOT_DIR, { recursive: true })
  writeFileSync(join(SHOT_DIR, `${name}.png`), Buffer.from(data, "base64"))
}

// Helpers injected into the page. Kept as one string so every evaluate() call
// can rely on them.
const HELPERS = `
  (() => {
    window.__byText = (sel, text) =>
      Array.from(document.querySelectorAll(sel)).find(
        (el) => el.textContent.trim() === text
      ) || null
    window.__popup = () => document.querySelector('[role="dialog"]')
    window.__focusables = (root) =>
      Array.from(
        root.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null || el === document.activeElement)
    window.__desc = (el) => {
      if (!el) return 'null'
      return el.tagName.toLowerCase() +
        (el.id ? '#' + el.id : '') +
        (el.getAttribute('aria-label') ? '[' + el.getAttribute('aria-label') + ']' : '') +
        ':' + (el.textContent || '').trim().slice(0, 30)
    }
    return true
  })()
`

async function withHelpers() {
  await evaluate<boolean>(HELPERS)
}

// --- (f) structural a11y ---------------------------------------------------

async function checkStructure(path: string) {
  await goto(path)
  await withHelpers()

  const report = await evaluate<{
    h1Count: number
    h1Text: string
    levelJumps: string[]
    unlabelledNavs: number
    navLabels: string[]
    imgsMissingAlt: number
    imgCount: number
  }>(`(() => {
    const hs = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6'))
    const levels = hs.map((h) => Number(h.tagName[1]))
    const jumps = []
    for (let i = 1; i < levels.length; i += 1) {
      if (levels[i] - levels[i - 1] > 1) {
        jumps.push(hs[i - 1].tagName + ' -> ' + hs[i].tagName)
      }
    }
    const navs = Array.from(document.querySelectorAll('nav'))
    const imgs = Array.from(document.querySelectorAll('img'))
    return {
      h1Count: hs.filter((h) => h.tagName === 'H1').length,
      h1Text: (hs.find((h) => h.tagName === 'H1') || { textContent: '' }).textContent.trim().slice(0, 60),
      levelJumps: jumps,
      unlabelledNavs: navs.filter((n) => !(n.getAttribute('aria-label') || '').trim()).length,
      navLabels: navs.map((n) => n.getAttribute('aria-label') || ''),
      imgsMissingAlt: imgs.filter((i) => i.getAttribute('alt') === null).length,
      imgCount: imgs.length,
    }
  })()`)

  ok(
    `${path}: exactly one h1`,
    report.h1Count === 1,
    `h1=${report.h1Count} "${report.h1Text}"`
  )
  ok(
    `${path}: no skipped heading level`,
    report.levelJumps.length === 0,
    report.levelJumps.join(", ")
  )
  ok(
    `${path}: every <nav> has an aria-label`,
    report.unlabelledNavs === 0,
    `labels=[${report.navLabels.join("|")}]`
  )
  ok(
    `${path}: every <img> has an alt attribute`,
    report.imgsMissingAlt === 0,
    `imgs=${report.imgCount}`
  )

  // Skip link must be the first focusable element, and must leave sr-only on
  // focus.
  await evaluate<boolean>(
    `(document.body.focus(), document.activeElement.blur(), true)`
  )
  await pressTab()
  const skip = await evaluate<{
    text: string
    width: number
    position: string
  }>(
    `(() => {
      const el = document.activeElement
      const r = el.getBoundingClientRect()
      return { text: (el.textContent || '').trim(), width: r.width, position: getComputedStyle(el).position }
    })()`
  )
  ok(
    `${path}: skip link is the first focusable element`,
    skip.text === "Skip to content",
    `activeElement text="${skip.text}"`
  )
  ok(
    `${path}: skip link becomes visible on focus`,
    skip.width > 1 && skip.position === "fixed",
    `width=${Math.round(skip.width)} position=${skip.position}`
  )
}

// --- (a) the three landing waitlist triggers -------------------------------

async function waitlistFlow(label: string, pickExpression: string) {
  await goto("/")
  await withHelpers()

  const focused = await evaluate<boolean>(
    `(() => {
      const t = ${pickExpression}
      if (!t) return false
      window.__trigger = t
      t.scrollIntoView({ block: 'center' })
      t.focus()
      return document.activeElement === t
    })()`
  )
  ok(`${label}: trigger is keyboard focusable`, focused)
  if (!focused) return

  await pressEnter()
  await sleep(400)

  const opened = await evaluate<{
    hasPopup: boolean
    activeInPopup: boolean
    activeIsEmail: boolean
    labelledByText: string
    labelledByVisible: boolean
    describedByText: string
    active: string
  }>(`(() => {
    const p = window.__popup()
    if (!p) return { hasPopup: false, activeInPopup: false, activeIsEmail: false, labelledByText: '', labelledByVisible: false, describedByText: '', active: window.__desc(document.activeElement) }
    const labelled = document.getElementById(p.getAttribute('aria-labelledby') || '')
    const described = document.getElementById(p.getAttribute('aria-describedby') || '')
    const a = document.activeElement
    return {
      hasPopup: true,
      activeInPopup: p.contains(a),
      activeIsEmail: a.tagName === 'INPUT' && a.type === 'email',
      labelledByText: labelled ? labelled.textContent.trim() : '',
      labelledByVisible: labelled ? labelled.getBoundingClientRect().height > 0 : false,
      describedByText: described ? described.textContent.trim().slice(0, 60) : '',
      active: window.__desc(a),
    }
  })()`)

  ok(`${label}: popup opens with role=dialog`, opened.hasPopup)
  ok(
    `${label}: focus moves into the popup`,
    opened.activeInPopup,
    opened.active
  )
  ok(
    `${label}: focus lands on the email input`,
    opened.activeIsEmail,
    opened.active
  )
  ok(
    `${label}: aria-labelledby resolves to the visible title`,
    opened.labelledByText === "Join the Cantle waitlist" &&
      opened.labelledByVisible,
    `"${opened.labelledByText}" visible=${opened.labelledByVisible}`
  )
  ok(
    `${label}: aria-describedby resolves to the description`,
    opened.describedByText.length > 0,
    `"${opened.describedByText}"`
  )

  // Tab past the last focusable element and confirm focus never leaves.
  const inside: boolean[] = []
  for (let i = 0; i < 8; i += 1) {
    await pressTab()
    inside.push(
      await evaluate<boolean>(
        `(() => { const p = window.__popup(); return !!p && p.contains(document.activeElement) })()`
      )
    )
  }
  ok(
    `${label}: focus is trapped across 8 tabs`,
    inside.every(Boolean),
    `escaped at tab ${inside.indexOf(false) + 1}`
  )

  await pressEscape()
  await sleep(400)
  const closed = await evaluate<{
    gone: boolean
    backOnTrigger: boolean
    active: string
  }>(
    `(() => ({
      gone: !window.__popup(),
      backOnTrigger: document.activeElement === window.__trigger,
      active: window.__desc(document.activeElement),
    }))()`
  )
  ok(`${label}: Escape closes the popup`, closed.gone)
  ok(
    `${label}: focus returns to the trigger that opened it`,
    closed.backOnTrigger,
    closed.active
  )
}

// --- (b) + (d) the mobile nav ----------------------------------------------

async function checkMobileNav() {
  await setViewport(375, 812)
  await goto("/")
  await withHelpers()

  const name = await evaluate<string>(
    `(() => {
      const b = Array.from(document.querySelectorAll('button')).find(
        (el) => el.getAttribute('aria-label') === 'Open menu'
      )
      if (!b) return ''
      window.__burger = b
      return b.getAttribute('aria-label')
    })()`
  )
  ok(`mobile nav: hamburger accessible name`, name === "Open menu", `"${name}"`)
  if (name !== "Open menu") return

  await evaluate<boolean>(`(window.__burger.focus(), true)`)
  await pressEnter()
  await sleep(400)

  const open = await evaluate<{
    hasPopup: boolean
    activeInPopup: boolean
    navLabel: string
  }>(
    `(() => {
      const p = window.__popup()
      if (!p) return { hasPopup: false, activeInPopup: false, navLabel: '' }
      const nav = p.querySelector('nav')
      return {
        hasPopup: true,
        activeInPopup: p.contains(document.activeElement),
        navLabel: nav ? nav.getAttribute('aria-label') || '' : '',
      }
    })()`
  )
  ok("mobile nav: opens", open.hasPopup)
  ok("mobile nav: focus moves inside", open.activeInPopup)
  ok(
    "mobile nav: popup <nav> is labelled",
    open.navLabel === "Main",
    `"${open.navLabel}"`
  )

  await screenshot("mobile-nav-open-375")
  if (!open.hasPopup) return

  // Click a nav anchor: the menu must close, scroll must be unlocked, and the
  // target heading must clear the 57px sticky bar.
  await evaluate<boolean>(
    `(() => {
      const p = window.__popup()
      const link = Array.from(p.querySelectorAll('a')).find(
        (a) => a.textContent.trim() === 'How it works'
      )
      link.click()
      return true
    })()`
  )
  await sleep(900)

  const after = await evaluate<{
    gone: boolean
    overflow: string
    hash: string
    headingTop: number
  }>(`(() => {
    const h = document.getElementById('how-it-works-title')
    return {
      gone: !window.__popup(),
      overflow: getComputedStyle(document.body).overflow,
      hash: location.hash,
      headingTop: h ? Math.round(h.getBoundingClientRect().top) : -9999,
    }
  })()`)

  ok("mobile nav: anchor closes the menu", after.gone)
  ok(
    "mobile nav: page scroll is unlocked after the jump",
    after.overflow !== "hidden",
    `overflow=${after.overflow}`
  )
  ok("mobile nav: hash is set", after.hash === "#how-it-works", after.hash)
  ok(
    "mobile nav: target heading clears the 57px sticky bar",
    after.headingTop >= 57,
    `top=${after.headingTop}`
  )
}

async function checkBreakpointSwitch() {
  for (const [width, expectBurger] of [
    [375, true],
    [600, true],
    [640, false],
    [1280, false],
  ] as [number, boolean][]) {
    await setViewport(width, 900)
    await goto("/")
    const state = await evaluate<{ burger: boolean; cta: boolean }>(
      `(() => {
        const visible = (el) => !!el && el.getBoundingClientRect().width > 0
        const burger = Array.from(document.querySelectorAll('button')).find(
          (el) => el.getAttribute('aria-label') === 'Open menu'
        )
        const header = document.querySelector('header')
        const cta = Array.from(header.querySelectorAll('button')).find(
          (el) => el.textContent.trim() === 'Join the waitlist'
        )
        return { burger: visible(burger), cta: visible(cta) }
      })()`
    )
    ok(
      `${width}px: hamburger ${expectBurger ? "present" : "absent"}`,
      state.burger === expectBurger,
      `burgerVisible=${state.burger}`
    )
    ok(
      `${width}px: nav waitlist CTA present`,
      state.cta,
      `ctaVisible=${state.cta}`
    )
  }
}

// --- (c) horizontal overflow ----------------------------------------------

async function checkOverflow() {
  for (const width of [375, 600, 640, 1280]) {
    await setViewport(width, 900)
    for (const path of ["/", "/blog", POSTS[0]]) {
      await goto(path)
      const m = await evaluate<{ scrollWidth: number; innerWidth: number }>(
        `({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth })`
      )
      ok(
        `${width}px ${path}: no horizontal overflow`,
        m.scrollWidth <= m.innerWidth + 1,
        `scrollWidth=${m.scrollWidth} innerWidth=${m.innerWidth}`
      )
    }
    await goto("/")
    await screenshot(`landing-${width}`)
  }
}

// --- (e) the popup on a short viewport ------------------------------------

async function checkShortViewport() {
  await setViewport(375, 400)
  await goto("/")
  await withHelpers()
  await evaluate<boolean>(
    `(() => {
      const header = document.querySelector('header')
      const t = Array.from(header.querySelectorAll('button')).find(
        (el) => el.textContent.trim() === 'Join the waitlist'
      )
      window.__trigger = t
      t.focus()
      return true
    })()`
  )
  await pressEnter()
  await sleep(500)

  // Dialog.Popup's parent IS Dialog.Viewport -- measure it directly rather
  // than walking up, or the walk runs past it to <body> and reports the
  // document height.
  const m = await evaluate<{
    titleTop: number
    popupHeight: number
    overflowY: string
    scrollHeight: number
    clientHeight: number
    bottomReachable: boolean
  }>(`(() => {
    const p = window.__popup()
    const title = document.getElementById(p.getAttribute('aria-labelledby') || '')
    const vp = p.parentElement
    vp.scrollTop = vp.scrollHeight
    const closeBtn = Array.from(p.querySelectorAll('button')).find(
      (b) => b.textContent.trim() === 'Close'
    )
    const cr = closeBtn.getBoundingClientRect()
    return {
      titleTop: Math.round(title.getBoundingClientRect().top),
      popupHeight: Math.round(p.getBoundingClientRect().height),
      overflowY: getComputedStyle(vp).overflowY,
      scrollHeight: vp.scrollHeight,
      clientHeight: vp.clientHeight,
      bottomReachable: cr.top >= 0 && cr.bottom <= window.innerHeight + 1,
    }
  })()`)

  ok("375x400: popup title is reachable", m.titleTop >= 0, `top=${m.titleTop}`)
  ok(
    "375x400: Dialog.Viewport is the scroll container",
    m.overflowY === "auto" || m.overflowY === "scroll",
    `overflow-y=${m.overflowY}`
  )
  // At 400px tall the popup (338px plus the Viewport's p-4 gutters) still
  // fits, so there is nothing to scroll. The requirement is that it is never
  // unreachable: either it fits, or the Viewport scrolls it.
  ok(
    "375x400: popup fits the viewport or the viewport scrolls it",
    m.popupHeight + 32 <= m.clientHeight || m.scrollHeight > m.clientHeight,
    `popup=${m.popupHeight} scrollHeight=${m.scrollHeight} clientHeight=${m.clientHeight}`
  )
  ok(
    "375x400: the far end of the popup is reachable",
    m.bottomReachable,
    `closeVisible=${m.bottomReachable}`
  )
  await screenshot("waitlist-375x400")

  // Now force the overflow branch: at 260px tall the popup cannot fit, so the
  // Viewport has to scroll it with the title still reachable from the top.
  await setViewport(375, 260)
  await goto("/")
  await withHelpers()
  await evaluate<boolean>(
    `(() => {
      const t = Array.from(document.querySelector('header').querySelectorAll('button')).find(
        (el) => el.textContent.trim() === 'Join the waitlist'
      )
      t.focus()
      return true
    })()`
  )
  await pressEnter()
  await sleep(500)

  const short = await evaluate<{
    scrolls: boolean
    titleTopAtTop: number
    closeReachable: boolean
    scrollHeight: number
    clientHeight: number
  }>(`(() => {
    const p = window.__popup()
    const vp = p.parentElement
    const title = document.getElementById(p.getAttribute('aria-labelledby') || '')
    vp.scrollTop = 0
    const titleTop = Math.round(title.getBoundingClientRect().top)
    vp.scrollTop = vp.scrollHeight
    const close = Array.from(p.querySelectorAll('button')).find(
      (b) => b.textContent.trim() === 'Close'
    )
    const cr = close.getBoundingClientRect()
    return {
      scrolls: vp.scrollHeight > vp.clientHeight,
      titleTopAtTop: titleTop,
      closeReachable: cr.top >= 0 && cr.bottom <= window.innerHeight + 1,
      scrollHeight: vp.scrollHeight,
      clientHeight: vp.clientHeight,
    }
  })()`)

  ok(
    "375x260: Dialog.Viewport scrolls the overflowing popup",
    short.scrolls,
    `scrollHeight=${short.scrollHeight} clientHeight=${short.clientHeight}`
  )
  ok(
    "375x260: the title is reachable at scrollTop 0",
    short.titleTopAtTop >= 0,
    `top=${short.titleTopAtTop}`
  )
  ok(
    "375x260: the Close button is reachable at the scroll end",
    short.closeReachable
  )
  await screenshot("waitlist-375x260")
}

// --- the branded 404 ------------------------------------------------------

async function checkNotFound() {
  await setViewport(1280, 900)
  await goto("/blog/does-not-exist")
  const m = await evaluate<{
    h1: string
    header: boolean
    footer: boolean
    navLabels: string[]
  }>(`(() => {
    const h1 = document.querySelector('h1')
    return {
      h1: h1 ? h1.textContent.trim() : '',
      header: !!document.querySelector('header'),
      footer: !!document.querySelector('footer'),
      navLabels: Array.from(document.querySelectorAll('nav')).map((n) => n.getAttribute('aria-label') || ''),
    }
  })()`)
  ok(
    "404: renders the branded heading",
    m.h1.startsWith("That page doesn"),
    `"${m.h1}"`
  )
  ok(
    "404: renders inside the marketing chrome",
    m.header && m.footer,
    `header=${m.header} footer=${m.footer}`
  )
  ok(
    "404: chrome navs are labelled",
    m.navLabels.every((l) => l.length > 0),
    `[${m.navLabels.join("|")}]`
  )
  await screenshot("not-found-1280")
}

// --- (g) console cleanliness ----------------------------------------------

async function checkConsole() {
  consoleProblems.length = 0
  consoleIgnored.length = 0
  await setViewport(1280, 900)
  for (const path of ["/", "/blog", ...POSTS]) {
    await goto(path)
  }
  // This is the assertion that would catch a hydration mismatch, which is the
  // specific failure the locale-free formatPostDate exists to prevent.
  ok(
    `no console errors or warnings from marketing code across / /blog and both posts (${ORIGIN})`,
    consoleProblems.length === 0,
    consoleProblems.slice(0, 5).join(" ;; ")
  )
  console.log(
    `INFO  ${consoleIgnored.length} console entries from app-agent-owned providers (Privy iframe CSP/postMessage), not counted:`
  )
  for (const line of [...new Set(consoleIgnored)].slice(0, 3)) {
    console.log(`      ${line.slice(0, 160)}`)
  }
}

// --- run ------------------------------------------------------------------

console.log(`\n== marketing DOM check against ${ORIGIN} ==\n`)

try {
  await setViewport(1280, 900)
  for (const path of ["/", "/blog", ...POSTS]) {
    await checkStructure(path)
  }

  await setViewport(1280, 900)
  await waitlistFlow(
    "nav trigger",
    `Array.from(document.querySelector('header').querySelectorAll('button')).find((el) => el.textContent.trim() === 'Join the waitlist')`
  )
  await waitlistFlow(
    "hero trigger",
    `Array.from(document.querySelectorAll('section button')).find((el) => el.textContent.trim() === 'Join the waitlist')`
  )
  await waitlistFlow(
    "closing band trigger",
    `(() => { const all = Array.from(document.querySelectorAll('section button')).filter((el) => el.textContent.trim() === 'Join the waitlist'); return all[all.length - 1] })()`
  )

  await checkMobileNav()
  await checkBreakpointSwitch()
  await checkOverflow()
  await checkShortViewport()
  await checkNotFound()
  await checkConsole()
} catch (error) {
  failures += 1
  console.log(`FAIL  harness error -- ${(error as Error).message}`)
}

console.log(`\n${checks - failures}/${checks} checks passed`)
console.log(`screenshots: ${SHOT_DIR}`)

cdp.close()
chrome.kill()
process.exit(failures === 0 ? 0 : 1)
