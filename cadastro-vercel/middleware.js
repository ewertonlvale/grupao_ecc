// Endereços próprios, no mesmo projeto. O endereço no navegador não muda:
//   casaiscomcristo.vercel.app       → formulário do ECC (página inicial)
//   jovenscomcristo.vercel.app       → formulário do EJC (/ejc)
//   aniversario-comcristo.vercel.app → arte de aniversário (/arte.html), aberta pelo Odoo com ?t=
export const config = { matcher: '/' };

const PAGINAS = {
  jovenscomcristo: '/ejc/index.html',
  'aniversario-comcristo': '/arte.html'
};

export default function middleware(request) {
  const url = new URL(request.url);
  const pagina = PAGINAS[url.hostname.split('.')[0]];
  if (!pagina) return undefined;
  return new Response(null, { headers: { 'x-middleware-rewrite': new URL(pagina + url.search, url).toString() } });
}
