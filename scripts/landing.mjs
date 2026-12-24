// Runs before every Firebase deploy: the marketing page becomes "/" and the app moves to app.html.
// Safe to run twice. Static files win over rewrites on Firebase, so index.html itself has to be the landing page.
import { cpSync, existsSync, renameSync, readFileSync } from 'node:fs'
const dist = new URL('../dist/', import.meta.url), land = new URL('../landing/', import.meta.url)
if (!existsSync(new URL('index.html', dist))) throw new Error('dist/index.html is missing: run npm run build first')
if (!readFileSync(new URL('index.html', dist), 'utf8').includes('id="root"')) { console.log('landing already in place'); process.exit(0) }
renameSync(new URL('index.html', dist), new URL('app.html', dist))
cpSync(land, dist, { recursive: true })
console.log('landing page is now / and the app is app.html')
