// Personalises the link preview (WhatsApp, etc.) for /i/<Guest-Name> links.
export const config = { matcher: '/i/:path*' };

const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export default async function middleware(request) {
  const url = new URL(request.url);
  const m = url.pathname.match(/^\/i\/([^/]+)/);
  if (!m) return;
  let raw;
  try { raw = decodeURIComponent(m[1]); } catch { return; }
  const fam = /-and-family$/i.test(raw);
  const name = raw.replace(/-and-family$/i, '').replace(/-/g, ' ').trim().slice(0, 60);
  if (!name) return;
  const who = esc(name.replace(/\b\w/g, c => c.toUpperCase()) + (fam ? ' & Family' : ''));

  const res = await fetch(new URL('/', url));
  if (!res.ok) return;
  let html = await res.text();
  const title = `Dear ${who}, you are invited · Nikah of Ibshar &amp; Hafsa`;
  html = html
    .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${title}">`)
    .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${esc(url.origin + url.pathname)}">`)
    .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`);
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=3600' } });
}
