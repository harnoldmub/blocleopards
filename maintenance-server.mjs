import { createServer } from 'node:http';

const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title></title><style>html,body{margin:0;width:100%;height:100%;background:#fff}</style>
<style>html,body{background:#fff!important;color:#fff!important}</style></head>
<body></body></html>`;

const port = Number(process.env.PORT || 8080);
createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(html);
}).listen(port, '0.0.0.0', () => console.log(`Maintenance page listening on ${port}`));
