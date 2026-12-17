interface GeoLocation {
  country?: { code?: string } | null;
  subdivision?: { code?: string; name?: string } | null;
}

interface NetlifyEdgeContext {
  geo?: GeoLocation | null;
}

const restrictedPage = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <title>Access restricted</title>
    <style>
      :root { color-scheme: light; font-family: system-ui, sans-serif; color: #17233b; background: #f0f4f9; }
      * { box-sizing: border-box; }
      body { display: grid; min-height: 100vh; margin: 0; place-items: center; padding: 24px; }
      main { width: min(100%, 520px); padding: 32px; border: 1px solid #dfe5ed; border-radius: 16px; background: #fff; box-shadow: 0 12px 32px #17233b14; }
      h1 { margin: 0 0 12px; font-size: clamp(24px, 5vw, 32px); }
      p { margin: 0; color: #53647b; line-height: 1.65; }
      .tag { display: inline-block; margin-bottom: 16px; padding: 6px 10px; border-radius: 999px; background: #fff4d8; color: #805500; font-size: 13px; font-weight: 700; }
    </style>
  </head>
  <body>
    <main>
      <span class="tag">403 · Access restricted</span>
      <h1>This site is available only in Uttar Pradesh, India</h1>
      <p>Your connection could not be located within the permitted region. If you are in Uttar Pradesh, your internet provider or VPN may report a different location.</p>
    </main>
  </body>
</html>`;

function isAllowedLocation(geo: GeoLocation | null | undefined): boolean {
  const countryCode = geo?.country?.code?.trim().toUpperCase();
  const subdivisionCode = geo?.subdivision?.code?.trim().toUpperCase();
  const subdivisionName = geo?.subdivision?.name?.trim().toLowerCase();

  return (
    countryCode === 'IN' &&
    (subdivisionCode === 'UP' ||
      subdivisionCode === 'IN-UP' ||
      subdivisionName === 'uttar pradesh')
  );
}

export default function upLocationGate(
  _request: Request,
  context: NetlifyEdgeContext,
): Response | undefined {
  if (isAllowedLocation(context.geo)) return;

  return new Response(restrictedPage, {
    status: 403,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
      'Content-Type': 'text/html; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
