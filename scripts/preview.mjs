// Serve only the static site on the local machine, including ES modules on Windows.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
const types = {html:'text/html; charset=utf-8',mjs:'text/javascript',css:'text/css',jpg:'image/jpeg',woff2:'font/woff2',svg:'image/svg+xml',json:'application/json',txt:'text/plain'}
createServer(async (req,res) => {
  const path = req.url.split('?')[0]
  const file = path === '/' ? '/index.html' : path
  try {
    if (!/^\/(index\.html|test\/browser\.html|style\.css|filings\.json|src\/(data\/)?[\w-]+\.mjs|assets\/[\w-]+\.[a-z0-9]+)$/.test(file)) throw Error()
    const data = await readFile(new URL('..'+file,import.meta.url))
    res.writeHead(200,{'Content-Type':types[file.split('.').pop()],'Cache-Control':'no-store'})
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end()
  }
}).listen(4180,'127.0.0.1',()=>console.log('Preview at http://127.0.0.1:4180'))
