// The static page proxy.ts returns with HTTP 451 for a blocked jurisdiction.
// It renders before routing, outside the app CSS, so it is styled inline with
// the token hex values (the one exception in .kiro/steering/design.md). It
// contains no user data.

export const RESTRICTED_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Not available in your region · Cantle</title>
</head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0E0E24;color:#F2F3FA;font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;">
<main style="max-width:28rem;margin:1.5rem;padding:2rem;background:#14163A;border:1px solid #262A5A;border-radius:10px;">
<p style="margin:0 0 1.5rem;font-weight:600;font-size:1.125rem;color:#FF5522;">Cantle</p>
<h1 style="margin:0 0 0.75rem;font-size:1.375rem;line-height:1.3;">Cantle isn't available in your region</h1>
<p style="margin:0 0 1.5rem;line-height:1.6;color:#8F96C2;">Under our Terms of Service, Cantle can't be used from your jurisdiction because of sanctions rules that apply to it.</p>
<a href="/terms" style="color:#FF5522;text-underline-offset:3px;">Read the Terms of Service</a>
</main>
</body>
</html>
`
