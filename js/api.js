// Conexión con el servidor (Cloudflare Pages Functions)
export async function api(path, opt = {}) {
  const init = { method: opt.method || 'GET', credentials: 'same-origin', headers: { 'x-app': 'monitor' } };
  if (opt.form) init.body = opt.form;
  else if (opt.body !== undefined) { init.body = JSON.stringify(opt.body); init.headers['content-type'] = 'application/json'; }
  const r = await fetch('/api/' + path, init);
  let d = {}; try { d = await r.json(); } catch {}
  if (!r.ok) { const e = new Error(d.error || `Error ${r.status}`); e.status = r.status; throw e; }
  return d;
}
