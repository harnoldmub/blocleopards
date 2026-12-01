import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';

// Page « KO » autonome (logos intégrés, mini-jeu) : public/ko.html.
// Repli minimal si le fichier est introuvable dans l'image.
let html;
try {
  html = readFileSync(new URL('./public/ko.html', import.meta.url), 'utf8');
} catch {
  html = `<!doctype html><html lang="fr" data-ko><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>On revient vite · Bloc Léopards</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#050B18;color:#F4F6FB;font-family:system-ui,sans-serif;text-align:center;padding:24px}</style></head><body><main><h1>On revient vite.</h1><p>Le site Bloc Léopards fait une courte pause.</p></main></body></html>`;
}

const port = Number(process.env.PORT || 8080);
createServer((req, res) => {
  // 503 + Retry-After : les moteurs de recherche comprennent que la coupure est temporaire.
  res.writeHead(503, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '600' });
  res.end(html);
}).listen(port, '0.0.0.0', () => console.log(`Maintenance page listening on ${port}`));
