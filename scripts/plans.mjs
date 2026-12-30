// Plans, prices and what each one includes live in src/plans.json. The app reads that file, and this script
// writes the same text into the landing page, so the two can never say different things.
//   node scripts/plans.mjs           refresh landing/index.html
//   node scripts/plans.mjs --check   fail when it is out of date (run by npm test)
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const { plans, note } = JSON.parse(readFileSync(new URL('../src/plans.json', import.meta.url), 'utf8'))
const START = '<!-- plans: made from src/plans.json, run "npm run plans" to refresh -->', END = '<!-- /plans -->'
const LIGHT = { box: 'background:#FFFFFF;border:1px solid #E3E7F5', soft: '#4A5575', line: '#E3E7F5', tick: '#1D4BFF', button: 'background:#06133D;color:#FFFFFF', badge: '' }
const LOOK = {
  basic: LIGHT,
  pro: { ...LIGHT, box: 'background:#FFFFFF;border:2px solid #1D4BFF;box-shadow:0 24px 60px -28px rgba(29,75,255,.45)', button: 'background:#1D4BFF;color:#FFFFFF', badge: 'background:#1D4BFF;color:#FFFFFF' },
  business: { box: 'background:#06133D;color:#FFFFFF;border:1px solid #06133D', soft: '#C9D0E4', line: '#3A4A80', tick: '#38C6FF', button: 'background:#38C6FF;color:#06133D', badge: 'background:#38C6FF;color:#06133D' },
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const money = (n) => '$' + n.toLocaleString('en-US')
const card = (p) => { const k = LOOK[p.id]; return `<div class="lift reveal" style="flex:1 1 300px;min-width:0;border-radius:28px;${k.box};padding:32px;box-sizing:border-box;display:flex;flex-direction:column;gap:14px">` +
  (p.badge ? `<span style="align-self:flex-start;font-size:13px;font-weight:600;padding:5px 12px;border-radius:999px;${k.badge}">${esc(p.badge)}</span>` : '<span style="height:28px"></span>') +
  `<span style="font-size:15px;font-weight:600;color:${k.soft}">${esc(p.name)}</span><div style="display:flex;align-items:baseline;gap:8px"><span style="font-family:'Inter',sans-serif;font-weight:600;font-size:52px;line-height:1;letter-spacing:-.02em;font-variant-numeric:lining-nums tabular-nums">${money(p.price)}</span><span style="color:${k.soft}">per month</span></div>` +
  `<span style="font-size:14px;color:${k.soft}">or ${money(p.price * 10)} a year, two months free</span><p style="margin:0;color:${k.soft};font-size:16px;line-height:1.5">${esc(p.tag)}</p><div style="display:flex;flex-direction:column">` +
  p.features.map((f) => `<p style="margin:0;padding:10px 0;border-top:1px solid ${k.line};display:flex;gap:10px;font-size:16px;line-height:1.45"><span style="color:${k.tick};font-weight:700">✓</span><span>${esc(f)}</span></p>`).join('') +
  `</div><a href="/signup" style="margin-top:auto;text-align:center;text-decoration:none;font-weight:600;padding:15px 20px;border-radius:999px;${k.button}">${esc(p.button)}</a></div>` }

/** The landing page with its plans section written again from the data. */
export function fillPlans(html) {
  const a = html.indexOf(START), b = html.indexOf(END)
  if (a < 0 || b < a) throw new Error('The plans markers are missing from the landing page')
  return html.slice(0, a + START.length) + `<div style="display:flex;flex-wrap:wrap;gap:20px;width:100%">${plans.map(card).join('')}</div><p style="margin:0;font-size:14px;color:#4A5575;max-width:760px;text-align:center">${esc(note)}</p>` + html.slice(b)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = new URL('../landing/index.html', import.meta.url), now = readFileSync(file, 'utf8'), want = fillPlans(now)
  if (now === want) console.log('the landing page shows the plans in src/plans.json')
  else if (process.argv.includes('--check')) { console.error('landing/index.html does not match src/plans.json. Run: npm run plans'); process.exit(1) }
  else { writeFileSync(file, want); console.log('landing/index.html now shows the plans in src/plans.json') }
}
