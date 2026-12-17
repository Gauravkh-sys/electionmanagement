import type { Config, Context } from '@netlify/edge-functions'

// ISO 3166-1 alpha-2 country codes that are allowed to access the site.
const ALLOWED_COUNTRIES = ['IN']

export default async (_req: Request, context: Context) => {
  const country = context.geo?.country?.code

  if (country && ALLOWED_COUNTRIES.includes(country.toUpperCase())) {
    // Allowed: continue to the site as normal.
    return
  }

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Access restricted</title>
<style>
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center;
         font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background:#f6f7f9; color:#1f2933; }
  main { max-width:28rem; padding:2rem; text-align:center; }
  h1 { font-size:1.5rem; margin:0 0 .75rem; }
  p { line-height:1.5; margin:0; color:#52606d; }
</style>
</head>
<body>
<main>
  <h1>Access restricted</h1>
  <p>This application is only available to visitors in India.</p>
</main>
</body>
</html>`

  return new Response(html, {
    status: 403,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

export const config: Config = {
  // Runs on every request, before static files and the SPA fallback are served.
  path: '/*',
}
