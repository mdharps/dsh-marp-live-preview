---
marp: true
theme: default
paginate: true
size: 16:9
math: katex
header: "Synthetic harness stress fixture"
---

<style>
/* marpbasic base v9 — copy verbatim from context/templates/base-style.md */

/* ---------- palette ---------- */
section{
  background-color: #F6F1E8;
  color: #202124;
  --fade-opacity: 0.5;
  --type-floor: 26.67px;    /* 20 pt — the smallest type allowed on a slide */
  --type-body: 29.34px;     /* 22 pt — body text, and the section default */
  font-size: var(--type-body);
}

/* ---------- maths: inline stays 1em, only display maths is scaled ---------- */
section .katex { font-size: 1em; }
section .katex .text { font-family: "Avenir Next", Avenir, "Trebuchet MS", sans-serif; }
section.big-math .katex-display .katex { font-size: 1.5em; }
section.miniwhiteboards .katex-display .katex { font-size: 2.15em; }

/* ---------- blank canvas ---------- */
section.blank {
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
}

/* ---------- teaching grid: 2 x 2 bordered boxes ---------- */
section.grid-slide {
  display: flex;
  flex-direction: column;
}
section.grid-slide table {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
  flex: 1;
  min-height: 0;
  width: 100%;
  margin: 0.4em 0 0;
  border: 0;
  border-collapse: separate;
  border-spacing: 0;
}
section.grid-slide thead,
section.grid-slide tbody,
section.grid-slide tr { display: contents; }
section.grid-slide th,
section.grid-slide td {
  display: flex;
  align-items: flex-start;
  justify-content: center;
  min-width: 0;
  padding: 0.55em 0.5em;
  border: 2px solid #6B6257;
  border-radius: 10px;
  text-align: center;
  font-size: 1.5em;
}
section.grid-slide.two-column table { grid-template-rows: minmax(0, 1fr); }
section.grid-slide.left-aligned-grid th,
section.grid-slide.left-aligned-grid td {
  justify-content: flex-start;
  text-align: left;
  font-size: 1.05em;
}

/* ---------- worksheet practice: borderless 2-column list ---------- */
section.grid-slide.practice-grid table {
  grid-template-rows: repeat(5, minmax(0, 1fr));
}
section.grid-slide.practice-grid th,
section.grid-slide.practice-grid td {
  align-items: flex-start;
  justify-content: flex-start;
  padding: 0.18em 0.35em;
  border: 0;
  border-radius: 0;
  text-align: left;
  font-size: 1.05em;
}

/* ---------- three-column Do Now ---------- */
section.donow-three-col {
  display: flex;
  flex-direction: column;
}
section.donow-three-col table {
  display: grid;
  grid-template-columns: 1.05fr 0.85fr 1.2fr;
  grid-template-rows: auto minmax(0, 1fr);
  flex: 1;
  width: 100%;
  margin: 0.35em 0 0;
  border: 0;
  border-collapse: separate;
  border-spacing: 0;
}
section.donow-three-col thead,
section.donow-three-col tbody,
section.donow-three-col tr { display: contents; }
section.donow-three-col th,
section.donow-three-col td {
  display: block;
  min-width: 0;
  padding: 0.2em 0.65em;
  border: 0;
  text-align: left;
  vertical-align: top;
  font-size: 1em;
  font-weight: 400;
  line-height: 1.35;
}
section.donow-three-col th { padding-top: 0; }
section.donow-three-col td img {
  display: block;
  width: 100%;
  height: auto;
  margin-top: 0.35em;
}
/* The lesson title and the Do Now label are one tight block: heading margins
   trimmed so the task grid gets the height instead. */
section.donow-three-col h1 { margin: 0.15em 0 0.1em; }
section.donow-three-col h3 { margin: 0 0 0.25em; }

/* ---------- boxed Do Now: one bordered box per task column ----------
   The plain three-column Do Now leaves the tasks unruled, which is right when the
   columns are parallel runs of the same thing. A starter whose columns are unlike
   tasks — equations, a worded problem, standard form — needs the separation, so
   each task column becomes its own box. `compact` is the answer version, which
   echoes the questions and so needs a little less type. */
section.donow-three-col.boxes table {
  grid-template-columns: 1.02fr 0.94fr 1.14fr;
  grid-template-rows: minmax(0, 1fr);
  column-gap: 0.8em;
}
section.donow-three-col.boxes thead { display: none; }
section.donow-three-col.boxes td {
  padding: 0.7em 0.8em;
  border: 2px solid #6B6257;
  border-radius: 10px;
  font-size: 1.05em;
  line-height: 1.45;
}
section.donow-three-col.boxes.compact table {
  grid-template-columns: 1.16fr 0.78fr 1.26fr;
}
section.donow-three-col.boxes.compact td {
  padding: 0.7em 0.7em;
  font-size: 0.92em;
}

/* ---------- pair slide: two centred columns ---------- */
section.pair-slide {
  display: flex;
  flex-direction: column;
}
section.pair-slide table {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-auto-rows: auto;
  gap: 0.3em 0.8em;
  width: 100%;
  margin: 0.1em 0 0;
  border: 0;
  border-collapse: separate;
  border-spacing: 0;
}
section.pair-slide thead,
section.pair-slide tbody,
section.pair-slide tr { display: contents; }
section.pair-slide th,
section.pair-slide td {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: center;
  padding: 0.05em 0.3em;
  border: 0;
  background: transparent;
  text-align: center;
  vertical-align: middle;
}
section.pair-slide th {
  padding: 0.08em;
  color: #006B5E;
  font-size: 1.05em;
}
section.pair-slide img {
  display: block;
  width: auto;
  height: 270px;
  max-width: 100%;
  object-fit: contain;
  margin: 0 auto;
}
section.pair-slide p { margin-top: 0.2em; text-align: center; }

/* ---------- think · pair · share: three numbered stage cards ----------
   Coloured header band, white working panel, coloured footer band, using the
   school TPS template's stage colours (pink / olive / cyan). */
section.think-pair-share {
  display: flex;
  flex-direction: column;
}
section.think-pair-share table {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-template-rows: auto minmax(0, 1fr) auto;
  column-gap: 1.1em;
  row-gap: 0;
  flex: 1;
  min-height: 0;
  width: 100%;
  margin: 0.45em 0 0;
  border: 0;
  border-collapse: separate;
  border-spacing: 0;
}
section.think-pair-share thead,
section.think-pair-share tbody,
section.think-pair-share tr { display: contents; }
section.think-pair-share th,
section.think-pair-share td {
  display: block;
  min-width: 0;
  border: 0;
  text-align: left;
  font-weight: 400;
}
section.think-pair-share th {
  display: flex;
  align-items: center;
  gap: 0.5em;
  padding: 0.45em 0.55em;
  border-radius: 12px 12px 0 0;
  background: var(--tps-h);
  color: #FFFFFF;
  font-size: var(--type-floor);
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}
section.think-pair-share th::before {
  content: var(--tps-n);
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 1.5em;
  height: 1.5em;
  border-radius: 50%;
  background: #FFFFFF;
  color: var(--tps-h);
  font-size: 1.05em;
  font-weight: 700;
}
/* Row 1 of the tbody is the working panel, row 2 is the footer band. Both are
   required: the grid puts the header row, a 1fr panel row and the footer band
   in the three tracks. */
section.think-pair-share tbody tr:nth-child(1) td {
  padding: 0.7em;
  background: #FFFFFF;
  color: #202124;
  font-size: var(--type-body);
  line-height: 1.4;
}
section.think-pair-share tbody tr:nth-child(2) td {
  padding: 0.4em;
  border-radius: 0 0 12px 12px;
  background: var(--tps-f);
  color: #FFFFFF;
  font-size: var(--type-floor);
  font-weight: 700;
  letter-spacing: 0.06em;
  text-align: center;
  text-transform: uppercase;
}
/* Stage colours: header band (--tps-h), footer band (--tps-f) and the number in
   the circle. Panel text stays plain Markdown so maths written in a panel still
   typesets — wrapping a panel's text in a raw HTML span stops KaTeX parsing it. */
section.think-pair-share th:nth-child(1) { --tps-h: #E0006C; --tps-n: "1"; }
section.think-pair-share th:nth-child(2) { --tps-h: #7A9E00; --tps-n: "2"; }
section.think-pair-share th:nth-child(3) { --tps-h: #00A5B5; --tps-n: "3"; }
section.think-pair-share tbody tr:nth-child(2) td:nth-child(1) { --tps-f: #E0006C; }
section.think-pair-share tbody tr:nth-child(2) td:nth-child(2) { --tps-f: #7A9E00; }
section.think-pair-share tbody tr:nth-child(2) td:nth-child(3) { --tps-f: #00838F; }

/* ---------- mini-whiteboard question card: band, card, three stage pills ----------
   The second canonical one-prompt check: the slide keeps its own
   "Mini Whiteboards" title, then a blue QUESTION band, a white card holding the
   question, and the think / write / show-me routine as three numbered pills.
   Stage colours match think · pair · share. */
section.miniwhiteboard-question {
  display: flex;
  flex-direction: column;
}
/* The slide title stays above the card, outside it. */
section.miniwhiteboard-question h1 {
  flex: 0 0 auto;
  margin: 0.1em 0 0.4em;
}
/* Band, prompt line and display maths are one card. There is no wrapper element —
   wrapping display maths in HTML stops KaTeX parsing it — so each element rounds
   only its own outer corners. KaTeX emits the maths inside its own <p>, so the two
   paragraphs are told apart by position: the first holds the prompt, the last closes
   the card (and is the only paragraph when a slide has no prompt line). */
section.miniwhiteboard-question h2 {
  flex: 0 0 auto;
  margin: 0;
  padding: 0.42em 0.8em;
  border-radius: 14px 14px 0 0;
  background: #0A58CA;
  color: #FFFFFF;
  font-size: var(--type-floor);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
section.miniwhiteboard-question > p {
  flex: 0 0 auto;
  margin: 0;
  background: #FFFFFF;
}
section.miniwhiteboard-question > p:first-of-type {
  padding: 0.55em 0.9em 0;
  color: #6B6257;
  font-size: 1.05em;
  font-style: italic;
}
section.miniwhiteboard-question > p:last-of-type {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  padding: 0.35em 0.9em 0.8em;
  border-radius: 0 0 14px 14px;
  color: #202124;
  font-style: normal;
}
section.miniwhiteboard-question .katex-display { margin: 0; }
section.miniwhiteboard-question .katex-display .katex { font-size: 2.15em; }

/* The routine: three numbered pills, coloured like the think · pair · share stages. */
section.miniwhiteboard-question table {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  column-gap: 0.8em;
  flex: 0 0 auto;
  width: 100%;
  margin: 0.55em 0 0;
  border: 0;
  border-collapse: separate;
  border-spacing: 0;
}
section.miniwhiteboard-question thead,
section.miniwhiteboard-question tbody,
section.miniwhiteboard-question tr { display: contents; }
section.miniwhiteboard-question th,
section.miniwhiteboard-question td {
  display: flex;
  align-items: center;
  gap: 0.55em;
  min-width: 0;
  padding: 0.5em 0.7em;
  border: 0;
  border-radius: 10px;
  background: var(--mw-h);
  color: #FFFFFF;
  font-size: var(--type-floor);
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: 0.03em;
  text-align: left;
  text-transform: uppercase;
}
section.miniwhiteboard-question th::before,
section.miniwhiteboard-question td::before {
  content: var(--mw-n);
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 1.6em;
  height: 1.6em;
  border-radius: 50%;
  background: #FFFFFF;
  color: var(--mw-h);
  font-size: 1em;
  font-weight: 700;
}
/* Stage colours: pill background (--mw-h) and the number in the circle. */
section.miniwhiteboard-question th:nth-child(1),
section.miniwhiteboard-question td:nth-child(1) { --mw-h: #E0006C; --mw-n: "1"; }
section.miniwhiteboard-question th:nth-child(2),
section.miniwhiteboard-question td:nth-child(2) { --mw-h: #7A9E00; --mw-n: "2"; }
section.miniwhiteboard-question th:nth-child(3),
section.miniwhiteboard-question td:nth-child(3) { --mw-h: #00A5B5; --mw-n: "3"; }

/* ---------- I do · we do · you do: three columns of gradual release ----------
   One question slot per stage per row, so the same step is compared across the
   three stages: the teacher models the left column, the class does the middle
   column together, pupils do the right column alone. The slide carries no `#`
   title — the three stage titles are its heading, and the grid takes the whole
   slide instead. The header row holds those titles, centred over their own
   column; every body row is one question slot and the rows share the height
   equally, so the questions sit evenly down each column. Two thin rules split
   the columns and there are no cell boxes, so the maths stays the loudest
   thing on the slide. Pad a short column with empty cells — the rows must line
   up across all three. */
section.i-do-we-do-you-do {
  display: flex;
  flex-direction: column;
}
section.i-do-we-do-you-do table {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  /* The title row sizes to its text and every question row takes an equal
     share of what is left. That is what makes the spacing down a column even,
     whatever number of rows the slide uses. */
  grid-template-rows: auto;
  grid-auto-rows: minmax(0, 1fr);
  flex: 1;
  min-height: 0;
  width: 100%;
  /* No slide title above it, so no top margin: the grid runs the full height
     of the content box and the stage titles start at the top of the slide. */
  margin: 0;
  border: 0;
  border-collapse: separate;
  border-spacing: 0;
}
section.i-do-we-do-you-do thead,
section.i-do-we-do-you-do tbody,
section.i-do-we-do-you-do tr { display: contents; }
/* Stage titles. The one horizontal rule on the slide is drawn under all three. */
section.i-do-we-do-you-do th {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  min-width: 0;
  padding: 0 0.4em 0.35em;
  border: 0;
  border-bottom: 2px solid #6B6257;
  color: #202124;
  font-size: 0.95em;
  font-weight: 700;
  letter-spacing: 0.06em;
  line-height: 1.15;
  text-align: center;
  text-transform: uppercase;
}
/* One question per slot, at the top of its own track: everything below it is
   board work. */
section.i-do-we-do-you-do td {
  display: flex;
  align-items: flex-start;
  justify-content: center;
  min-width: 0;
  padding: 0.5em 0.4em 0.25em;
  border: 0;
  text-align: center;
  font-size: 1.35em;
}
/* Column separation: a rule down the left edge of columns two and three, in
   every row including the title row. The cells are contiguous, so the runs
   join into one continuous line and the slide reads as three tracks rather
   than one wide spread. */
section.i-do-we-do-you-do th:nth-child(2),
section.i-do-we-do-you-do td:nth-child(2),
section.i-do-we-do-you-do th:nth-child(3),
section.i-do-we-do-you-do td:nth-child(3) {
  border-left: 2px solid #6B6257;
}

/* ---------- new word: one word, a fixed six-step script ----------
   Every vocabulary slide runs the same script, so pupils meet the same six
   moves for every word: the spelling, the word and its forms, its meaning, the
   word in use, the near-miss, and where else the word lives. The word is the
   title, right-aligned on a rule the way the school's vocabulary template sets
   it, and the six steps run down the left in the order a pupil copies them into
   a book. A two-column table keeps a picture pinned to the line that names it —
   the arrow sentence has the arrowed shape beside it — however long the wording
   runs, and the fixed rail keeps the text column the same measure from word to
   word. One figure is all there is room for: at 22 pt the six rows and one
   140 px figure fill the content box, so a second picture is the next slide's
   job. `text-only` hides the rail for a word with nothing to show, on the same
   markup: every row still carries its empty second cell. */
section.vocab-slide {
  display: flex;
  flex-direction: column;
}
/* The title band: the word on the right, ruled off across the full width. The
   running header keeps the top-left, so the two sit in the corners the
   vocabulary template puts them in and never collide. */
section.vocab-slide h1 {
  flex: 0 0 auto;
  /* The theme's 1.5 line box on a 2em title is 88 px of the content box for one
     word; 1.1 is what pays for the six rows and the figure below it. */
  margin: 0.02em 0 0.12em;
  padding-bottom: 0.12em;
  border-bottom: 2px solid #6B6257;
  line-height: 1.1;
  text-align: right;
}
section.vocab-slide table {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 330px;
  grid-auto-rows: auto;
  align-content: start;
  flex: 1;
  min-height: 0;
  width: 100%;
  margin: 0;
  border: 0;
  border-collapse: separate;
  border-spacing: 0;
}
/* The header row is empty: a Markdown table needs one, the script does not. */
section.vocab-slide thead { display: none; }
section.vocab-slide tbody,
section.vocab-slide tr { display: contents; }
section.vocab-slide th,
section.vocab-slide td {
  display: block;
  min-width: 0;
  padding: 0 0.8em 0.2em 0;
  border: 0;
  text-align: left;
  font-size: var(--type-body);
  line-height: 1.26;
}
/* The step marker. The bullet is drawn by CSS and the indent hangs, so a line
   that wraps stays under the words rather than under the dot. */
section.vocab-slide td:nth-child(1) {
  padding-left: 1.1em;
  text-indent: -1.1em;
}
section.vocab-slide td:nth-child(1)::before {
  content: "•";
  display: inline-block;
  width: 1.1em;
  text-indent: 0;
}
/* The rail: the figure sits beside the step it illustrates, flush with the right
   edge so the pictures line up down the slide. */
section.vocab-slide td:nth-child(2) {
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  padding: 0 0 0.2em 0.4em;
}
section.vocab-slide img {
  display: block;
  width: auto;
  height: 140px;
  max-width: 100%;
  object-fit: contain;
}
/* A word with nothing to show keeps the six rows and loses the rail. */
section.vocab-slide.text-only table { grid-template-columns: minmax(0, 1fr); }
section.vocab-slide.text-only td:nth-child(2) { display: none; }

/* ---------- previous-step fade (0.5) ---------- */
section.fade-left th:first-child,
section.fade-left td:first-child,
section.fade-right th:last-child,
section.fade-right td:last-child,
section.fade-top th,
section.fade-bottom tbody tr:last-child td {
  opacity: var(--fade-opacity);
}
</style>

<!-- _class: big-math -->
<!-- STRESS-MARKER slide 01 -->
# Long Deck Slide 1

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{1} k = \frac{1(1+1)}{2}$$

---

<!-- _class: miniwhiteboards -->
<!-- STRESS-MARKER slide 02 -->
# Long Deck Slide 2

Solve $2x = 6$.

$$\textcolor{#006B5E}{x = 3}$$

---

<!-- _class: grid-slide practice-grid -->
<!-- STRESS-MARKER slide 03 -->
# Long Deck Slide 3

| $\mathbf{A.}\quad 3+1$ | $\mathbf{B.}\quad 3\times2$ |
|:--|:--|
| $\mathbf{C.}\quad \sqrt{9}$ | $\mathbf{D.}\quad \textcolor{#006B5E}{4}$ |

---

<!-- _class: blank -->
<!-- STRESS-MARKER slide 04 -->
# Long Deck Slide 4

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{4} k = \frac{4(4+1)}{2}$$

---

<!-- _class: big-math -->
<!-- STRESS-MARKER slide 05 -->
# Long Deck Slide 5

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{5} k = \frac{5(5+1)}{2}$$

---

<!-- _class: miniwhiteboards -->
<!-- STRESS-MARKER slide 06 -->
# Long Deck Slide 6

Solve $6x = 18$.

$$\textcolor{#006B5E}{x = 3}$$

---

<!-- _class: grid-slide practice-grid -->
<!-- STRESS-MARKER slide 07 -->
# Long Deck Slide 7

| $\mathbf{A.}\quad 7+1$ | $\mathbf{B.}\quad 7\times2$ |
|:--|:--|
| $\mathbf{C.}\quad \sqrt{49}$ | $\mathbf{D.}\quad \textcolor{#006B5E}{8}$ |

---

<!-- _class: blank -->
<!-- STRESS-MARKER slide 08 -->
# Long Deck Slide 8

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{8} k = \frac{8(8+1)}{2}$$

---

<!-- _class: big-math -->
<!-- STRESS-MARKER slide 09 -->
# Long Deck Slide 9

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{9} k = \frac{9(9+1)}{2}$$

---

<!-- _class: miniwhiteboards -->
<!-- STRESS-MARKER slide 10 -->
# Long Deck Slide 10

Solve $10x = 30$.

$$\textcolor{#006B5E}{x = 3}$$

---

<!-- _class: grid-slide practice-grid -->
<!-- STRESS-MARKER slide 11 -->
# Long Deck Slide 11

| $\mathbf{A.}\quad 11+1$ | $\mathbf{B.}\quad 11\times2$ |
|:--|:--|
| $\mathbf{C.}\quad \sqrt{121}$ | $\mathbf{D.}\quad \textcolor{#006B5E}{12}$ |

---

<!-- _class: blank -->
<!-- STRESS-MARKER slide 12 -->
# Long Deck Slide 12

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{12} k = \frac{12(12+1)}{2}$$

---

<!-- _class: big-math -->
<!-- STRESS-MARKER slide 13 -->
# Long Deck Slide 13

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{13} k = \frac{13(13+1)}{2}$$

---

<!-- _class: miniwhiteboards -->
<!-- STRESS-MARKER slide 14 -->
# Long Deck Slide 14

Solve $14x = 42$.

$$\textcolor{#006B5E}{x = 3}$$

---

<!-- _class: grid-slide practice-grid -->
<!-- STRESS-MARKER slide 15 -->
# Long Deck Slide 15

| $\mathbf{A.}\quad 15+1$ | $\mathbf{B.}\quad 15\times2$ |
|:--|:--|
| $\mathbf{C.}\quad \sqrt{225}$ | $\mathbf{D.}\quad \textcolor{#006B5E}{16}$ |

---

<!-- _class: blank -->
<!-- STRESS-MARKER slide 16 -->
# Long Deck Slide 16

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{16} k = \frac{16(16+1)}{2}$$

---

<!-- _class: big-math -->
<!-- STRESS-MARKER slide 17 -->
# Long Deck Slide 17

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{17} k = \frac{17(17+1)}{2}$$

---

<!-- _class: miniwhiteboards -->
<!-- STRESS-MARKER slide 18 -->
# Long Deck Slide 18

Solve $18x = 54$.

$$\textcolor{#006B5E}{x = 3}$$

---

<!-- _class: grid-slide practice-grid -->
<!-- STRESS-MARKER slide 19 -->
# Long Deck Slide 19

| $\mathbf{A.}\quad 19+1$ | $\mathbf{B.}\quad 19\times2$ |
|:--|:--|
| $\mathbf{C.}\quad \sqrt{361}$ | $\mathbf{D.}\quad \textcolor{#006B5E}{20}$ |

---

<!-- _class: blank -->
<!-- STRESS-MARKER slide 20 -->
# Long Deck Slide 20

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{20} k = \frac{20(20+1)}{2}$$

---

<!-- _class: big-math -->
<!-- STRESS-MARKER slide 21 -->
# Long Deck Slide 21

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{21} k = \frac{21(21+1)}{2}$$

---

<!-- _class: miniwhiteboards -->
<!-- STRESS-MARKER slide 22 -->
# Long Deck Slide 22

Solve $22x = 66$.

$$\textcolor{#006B5E}{x = 3}$$

---

<!-- _class: grid-slide practice-grid -->
<!-- STRESS-MARKER slide 23 -->
# Long Deck Slide 23

| $\mathbf{A.}\quad 23+1$ | $\mathbf{B.}\quad 23\times2$ |
|:--|:--|
| $\mathbf{C.}\quad \sqrt{529}$ | $\mathbf{D.}\quad \textcolor{#006B5E}{24}$ |

---

<!-- _class: blank -->
<!-- STRESS-MARKER slide 24 -->
# Long Deck Slide 24

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{24} k = \frac{24(24+1)}{2}$$

---

<!-- _class: big-math -->
<!-- STRESS-MARKER slide 25 -->
# Long Deck Slide 25

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{25} k = \frac{25(25+1)}{2}$$

---

<!-- _class: miniwhiteboards -->
<!-- STRESS-MARKER slide 26 -->
# Long Deck Slide 26

Solve $26x = 78$.

$$\textcolor{#006B5E}{x = 3}$$

---

<!-- _class: grid-slide practice-grid -->
<!-- STRESS-MARKER slide 27 -->
# Long Deck Slide 27

| $\mathbf{A.}\quad 27+1$ | $\mathbf{B.}\quad 27\times2$ |
|:--|:--|
| $\mathbf{C.}\quad \sqrt{729}$ | $\mathbf{D.}\quad \textcolor{#006B5E}{28}$ |

---

<!-- _class: blank -->
<!-- STRESS-MARKER slide 28 -->
# Long Deck Slide 28

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{28} k = \frac{28(28+1)}{2}$$

---

<!-- _class: big-math -->
<!-- STRESS-MARKER slide 29 -->
# Long Deck Slide 29

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{29} k = \frac{29(29+1)}{2}$$

---

<!-- _class: miniwhiteboards -->
<!-- STRESS-MARKER slide 30 -->
# Long Deck Slide 30

Solve $30x = 90$.

$$\textcolor{#006B5E}{x = 3}$$

---

<!-- _class: grid-slide practice-grid -->
<!-- STRESS-MARKER slide 31 -->
# Long Deck Slide 31

| $\mathbf{A.}\quad 31+1$ | $\mathbf{B.}\quad 31\times2$ |
|:--|:--|
| $\mathbf{C.}\quad \sqrt{961}$ | $\mathbf{D.}\quad \textcolor{#006B5E}{32}$ |

---

<!-- _class: blank -->
<!-- STRESS-MARKER slide 32 -->
# Long Deck Slide 32

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{32} k = \frac{32(32+1)}{2}$$

---

<!-- _class: big-math -->
<!-- STRESS-MARKER slide 33 -->
# Long Deck Slide 33

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{33} k = \frac{33(33+1)}{2}$$

---

<!-- _class: miniwhiteboards -->
<!-- STRESS-MARKER slide 34 -->
# Long Deck Slide 34

Solve $34x = 102$.

$$\textcolor{#006B5E}{x = 3}$$

---

<!-- _class: grid-slide practice-grid -->
<!-- STRESS-MARKER slide 35 -->
# Long Deck Slide 35

| $\mathbf{A.}\quad 35+1$ | $\mathbf{B.}\quad 35\times2$ |
|:--|:--|
| $\mathbf{C.}\quad \sqrt{1225}$ | $\mathbf{D.}\quad \textcolor{#006B5E}{36}$ |

---

<!-- _class: blank -->
<!-- STRESS-MARKER slide 36 -->
# Long Deck Slide 36

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{36} k = \frac{36(36+1)}{2}$$

---

<!-- _class: big-math -->
<!-- STRESS-MARKER slide 37 -->
# Long Deck Slide 37

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{37} k = \frac{37(37+1)}{2}$$

---

<!-- _class: miniwhiteboards -->
<!-- STRESS-MARKER slide 38 -->
# Long Deck Slide 38

Solve $38x = 114$.

$$\textcolor{#006B5E}{x = 3}$$

---

<!-- _class: grid-slide practice-grid -->
<!-- STRESS-MARKER slide 39 -->
# Long Deck Slide 39

| $\mathbf{A.}\quad 39+1$ | $\mathbf{B.}\quad 39\times2$ |
|:--|:--|
| $\mathbf{C.}\quad \sqrt{1521}$ | $\mathbf{D.}\quad \textcolor{#006B5E}{40}$ |

---

<!-- _class: blank -->
<!-- STRESS-MARKER slide 40 -->
# Long Deck Slide 40

A synthetic lesson page with a short prose prompt and a large expression.

$$\sum_{k=1}^{40} k = \frac{40(40+1)}{2}$$
