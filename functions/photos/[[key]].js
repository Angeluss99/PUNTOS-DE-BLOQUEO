// Sirve las fotos (lectura pública): desde la base FOTOS (D1) o desde R2.
export async function onRequestGet({ params, env }) {
  const key = (params.key || []).join('/');
  const head = t => ({ 'content-type': t || 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' });
  const d1 = key.match(/^d1\/(\d+)\.(jpg|png|webp)$/);
  if (d1) {
    if (!env.FOTOS) return new Response('Sin almacén de fotos', { status: 503 });
    const row = await env.FOTOS.prepare('SELECT data, type FROM blobs WHERE id = ?').bind(+d1[1]).first();
    if (!row) return new Response('No encontrado', { status: 404 });
    return new Response(new Uint8Array(row.data), { headers: head(row.type) });
  }
  if (!/^f\d+\/[\w-]+\.(jpg|png|webp)$/.test(key) || !env.PHOTOS) return new Response('No encontrado', { status: 404 });
  const obj = await env.PHOTOS.get(key);
  if (!obj) return new Response('No encontrado', { status: 404 });
  return new Response(obj.body, { headers: head(obj.httpMetadata?.contentType) });
}
