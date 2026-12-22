// Endereços próprios de cada movimento, no mesmo projeto:
//   casaiscomcristo.vercel.app → formulário do ECC (página inicial)
//   jovenscomcristo.vercel.app → formulário do EJC (mostra /ejc sem mudar o endereço)
export const config = { matcher: '/' };

export default function middleware(request) {
  const url = new URL(request.url);
  if (!url.hostname.startsWith('jovenscomcristo')) return undefined;
  return new Response(null, { headers: { 'x-middleware-rewrite': new URL('/ejc/index.html' + url.search, url).toString() } });
}
