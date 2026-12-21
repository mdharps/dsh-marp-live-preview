// Generates a synthetic, entirely fictional Marp workspace for exercising
// dsh-marp-live-preview. It writes only to the requested temporary output
// folder and reads its style block from a file inside this repository (or an
// explicitly supplied template path). It never reads a real deck repository.
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const outputRoot = path.join(here, process.argv[2] ?? 'workspace')
const templatePath = process.argv[3] ?? path.join(here, '..', 'examples', 'plugin-tour.md')

async function write(relative, content) {
  const target = path.join(outputRoot, relative)
  await fs.mkdir(path.dirname(target), { recursive: true })
  await fs.writeFile(target, content, 'utf8')
}

const template = await fs.readFile(templatePath, 'utf8')
const styleMatch = /<style>[\s\S]*?<\/style>/.exec(template)
if (!styleMatch) throw new Error('Could not find a <style> block in the template file')
// Normalise the style block first so the generated LF and CRLF decks each
// have one consistent line ending.
const baseStyle = styleMatch[0].replace(/\r\n?/g, '\n')

const front = (extra = '') => `---
marp: true
theme: default
paginate: true
size: 16:9
math: katex
header: "Synthetic harness stress fixture"
${extra}---`

// 01 — an ordinary compact deck used for live editing and reopen tests.
const firstSlides = [
  `<!-- _class: donow-three-col -->
# Harness Probe One

### Do Now

| First column | Second column | Third column |
|:--|:--|:--|
| $\\mathbf{A.}\\quad 12+9$ | $\\mathbf{B.}\\quad 7 \\times 4$ | $\\textcolor{#006B5E}{21}$ |
| $\\mathbf{C.}\\quad 3p+2p$ | $\\mathbf{D.}\\quad 8 \\div 2$ | $\\textcolor{#006B5E}{5p}$ |`,
  `# Sparx`,
  `<!-- _class: big-math -->
# Test Key Idea

A linear sequence changes by the same amount each time.

$$4,\\ 9,\\ 14,\\ 19,\\ \\dots$$`,
  `<!-- _class: miniwhiteboards -->
# Mini Whiteboards

Solve for $x$:

$$3x + 5 = 20$$`,
  `<!-- _class: grid-slide practice-grid -->
# Practice Grid

| $\\mathbf{A.}\\quad 2^3$ | $\\mathbf{B.}\\quad 5^2$ |
|:--|:--|
| $\\mathbf{C.}\\quad \\sqrt{49}$ | $\\mathbf{D.}\\quad 3p \\times 2p$ |
| $\\mathbf{E.}\\quad \\textcolor{#006B5E}{8}$ | $\\mathbf{F.}\\quad \\textcolor{#006B5E}{25}$ |`,
  `<!-- _class: pair-slide -->
# Diagram Pair

| Synthetic diagram | Series asset |
|:--|:--|
| ![A rectangle labelled five centimetres](assets/labelled%20diagram.svg) | ![A small amber series marker](../assets/series-marker.svg) |`,
  `<!-- _class: grid-slide -->
# Slide Seven Marker

| Left probe | Right probe |
|:--:|:--:|
| $7 \\times 8$ | $9 + 6$ |
| $\\frac{1}{2}+\\frac{1}{4}$ | $2x+3x$ |`,
  `<!-- _class: miniwhiteboard-question -->
# Slide Eight Final Check

## Question

Simplify the expression.

$$4x + 7x$$

| Think | Write | 3, 2, 1… Show me |
|:--|:--|:--|`,
]
const firstParts = firstSlides.map((slide, i) => `<!-- STRESS-MARKER slide ${String(i + 1).padStart(2, '0')} -->\n${slide}`)
await write('lessons/probe-strand/probe-series/01-first-steps/01-first-steps.md',
  `${front()}\n\n${baseStyle}\n\n${firstParts.join('\n\n---\n\n')}\n`)

// 02 — CRLF deck, because repo-conventions says most existing decks are CRLF.
const secondSlides = Array.from({ length: 7 }, (_, i) => {
  const number = i + 1
  return `<!-- _class: big-math -->
# Parallel Slide ${number}

The probe value is $v_{${number}} = ${number ** 2}$.

$$\\textcolor{#006B5E}{${number ** 2}}$$`
})
await write('lessons/probe-strand/probe-series/02-parallel-crlf/02-parallel-crlf.md',
  (`${front()}\n\n${baseStyle}\n\n${secondSlides.join('\n\n---\n\n')}\n`).replace(/\n/g, '\r\n'))

// 03 — boundary edge cases that occur in real lesson notes and code examples.
const tricky = `${front()}

<style>
${baseStyle.slice(7, -8)}
/* A deliberately awkward rule inside a style block:
---
This is still CSS, not a slide separator.
*/
section { --probe-in-style: 1; }
</style>

<!-- _class: miniwhiteboard-question -->
<!-- STRESS-MARKER slide 01 -->
# Tricky One

## Question

Compute $2 + 3$.

$$
2 + 3 = 5
$$

| Think | Write | 3, 2, 1… Show me |
|:--|:--|:--|

---

<!-- _class: grid-slide -->
<!-- STRESS-MARKER slide 02 -->
<!-- A multi-line presenter note with a divider-like line:
---
Note continues after the line.
-->
# Tricky Two

| Left | Right |
|:--:|:--:|
| $10 - 4$ | $6 + 4$ |

---

<!-- _class: blank -->
<!-- STRESS-MARKER slide 03 -->
# Tricky Three

\`\`\`markdown
# The separator in this fenced sample is not a slide break
---
# Still the same sample
\`\`\`

---

<!-- _class: pair-slide -->
<!-- STRESS-MARKER slide 04 -->
# Tricky Four

| Left probe | Right probe |
|:--:|:--:|
| $8 \\div 2$ | $4 \\times 3$ |

---

# Tricky Five

The final real slide.`
await write('lessons/probe-strand/probe-series/03-tricky-boundaries/03-tricky-boundaries.md', tricky)

// 04 — a forty-slide lesson-sized deck for typing, rendering and scrolling.
const longSlides = Array.from({ length: 40 }, (_, i) => {
  const n = i + 1
  const cls = ['big-math', 'miniwhiteboards', 'grid-slide practice-grid', 'blank'][i % 4]
  const body = i % 4 === 1
    ? `# Long Deck Slide ${n}\n\nSolve $${n}x = ${n * 3}$.\n\n$$\\textcolor{#006B5E}{x = 3}$$`
    : i % 4 === 2
      ? `# Long Deck Slide ${n}\n\n| $\\mathbf{A.}\\quad ${n}+1$ | $\\mathbf{B.}\\quad ${n}\\times2$ |\n|:--|:--|\n| $\\mathbf{C.}\\quad \\sqrt{${n * n}}$ | $\\mathbf{D.}\\quad \\textcolor{#006B5E}{${n + 1}}$ |`
      : `# Long Deck Slide ${n}\n\nA synthetic lesson page with a short prose prompt and a large expression.\n\n$$\\sum_{k=1}^{${n}} k = \\frac{${n}(${n}+1)}{2}$$`
  return `<!-- _class: ${cls} -->\n<!-- STRESS-MARKER slide ${String(n).padStart(2, '0')} -->\n${body}`
})
await write('lessons/probe-strand/probe-series/04-long-deck/04-long-deck.md',
  `${front()}\n\n${baseStyle}\n\n${longSlides.join('\n\n---\n\n')}\n`)

// 05 — raw HTML opt-in for interactive slide content.
const rawHtml = `---
marp: true
theme: default
paginate: true
size: 16:9
math: katex
header: "Raw HTML probe"
html: true
---

<style>
section { background: #F6F1E8; color: #202124; font-size: 29.34px; padding: 70px; }
.raw-badge { display: inline-block; padding: 18px 26px; border: 3px solid #006B5E; border-radius: 12px; color: #006B5E; font-weight: 700; }
</style>

<!-- STRESS-MARKER slide 01 -->
# Raw HTML Probe One

<div class="raw-badge">RAW-HTML-OK</div>

---

<!-- STRESS-MARKER slide 02 -->
# Raw HTML Probe Two

<iframe src="assets/activity-demo.html" title="Activity demo" width="900" height="360" style="border:3px solid #6B6257;border-radius:12px;background:white"></iframe>

---

<!-- _class: blank -->
<!-- STRESS-MARKER slide 03 -->
# Raw HTML Probe Three

<div class="raw-badge">FINAL-RAW-PROBE</div>`
await write('lessons/probe-strand/probe-series/05-raw-html/05-raw-html.md', rawHtml)

// Non-deck Markdown and generated-looking output must stay out of the deck library.
await write('README.md', '# Synthetic Marp stress workspace\n\nThis workspace is generated for testing dsh-marp-live-preview. It is not a lesson folder.\n')
await write('lessons/probe-strand/probe-series/02-parallel-crlf/parallel-notes.md', '---\nmarp: false\n---\n\n# Planning notes\n\nNot a deck.\n')
await write('lessons/probe-strand/probe-series/02-parallel-crlf/02-parallel-crlf.pdf', 'Not really a PDF; a generated-output stand-in.\n')
await write('lessons/probe-strand/probe-series/05-raw-html/assets/activity-demo.html', `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>body{font:24px system-ui;margin:24px;background:#fff;color:#202124}button{font:inherit;padding:18px 24px;border-radius:10px;border:2px solid #006B5E;background:#F6F1E8;cursor:pointer}</style></head>
<body><button id="counter" type="button">Activity clicks: 0</button><p id="state">Waiting for a click.</p><script>let n=0;const b=document.getElementById('counter');b.addEventListener('click',()=>{n+=1;b.textContent='Activity clicks: '+n;document.getElementById('state').textContent='INTERACTIVE-OK '+n;});</script></body></html>
`)

// Synthetic SVG labels for relative asset delivery (and ../assets/ sharing).
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="160" viewBox="0 0 360 160" role="img" aria-labelledby="title desc">
  <title id="title">Synthetic rectangle labelled five centimetres</title>
  <desc id="desc">A pale amber rectangle with a width label of 5 cm.</desc>
  <rect x="36" y="22" width="288" height="72" rx="8" fill="#F4E5CA" stroke="#202124" stroke-width="3.6"/>
  <text x="180" y="146" text-anchor="middle" font-size="36">5 cm</text>
</svg>
`
await write('lessons/probe-strand/probe-series/01-first-steps/assets/labelled diagram.svg', svg)
await write('lessons/probe-strand/probe-series/assets/series-marker.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="160" viewBox="0 0 360 160" role="img" aria-labelledby="title desc"><title id="title">Synthetic series marker</title><desc id="desc">An amber diamond with label 12 mm.</desc><polygon points="180,18 224,80 180,142 136,80" fill="#E8CD9E" stroke="#202124" stroke-width="3.6"/><text x="180" y="92" text-anchor="middle" font-size="36">12 mm</text></svg>\n`)

console.log(`Generated synthetic workspace at ${outputRoot}`)
