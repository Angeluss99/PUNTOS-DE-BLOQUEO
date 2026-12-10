// Sirve las fotos guardadas en R2 (lectura pública).
export async function onRequestGet({ params, env }) {
  if (!env.PHOTOS) return new Response('Sin almacén de fotos', { status: 503 });
  const key = (params.key || []).join('/');
  if (!/^f\d+\/[\w-]+\.(jpg|png|webp)$/.test(key)) return new Response('No encontrado', { status: 404 });
  const obj = await env.PHOTOS.get(key);
  if (!obj) return new Response('No encontrado', { status: 404 });
  return new Response(obj.body, { headers: { 'content-type': obj.httpMetadata?.contentType || 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
}
