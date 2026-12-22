---
marp: true
theme: default
paginate: true
size: 16:9
header: "Marp live preview · guided tour"
footer: "This tour is ordinary Markdown. Edit or delete it freely."
---

<style>
section {
  font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
  color: #172434;
  background: linear-gradient(135deg, #f7fbfc 0%, #eaf4f7 100%);
  padding: 62px 72px;
  font-size: 29px;
  line-height: 1.42;
}
h1 { color: #0d5c73; font-size: 60px; line-height: 1.08; margin-bottom: 22px; }
h2 { color: #0d5c73; font-size: 43px; line-height: 1.15; margin-bottom: 24px; }
strong { color: #0a4b60; }
code { background: #dcecf1; color: #123e4d; border-radius: 6px; padding: 2px 7px; font-size: 0.9em; }
blockquote { border-left: 7px solid #2a9db5; padding: 8px 0 8px 24px; margin: 24px 0; color: #284b5d; font-size: 30px; }
header { color: #52707f; font-size: 20px; }
footer { color: #5d7480; font-size: 19px; }
section.lead { background: linear-gradient(135deg, #073f52 0%, #0e657b 58%, #1a8ca0 100%); color: #f4fbfd; }
section.lead h1 { color: #ffffff; font-size: 68px; }
section.lead h2 { color: #c9f3f9; font-size: 34px; font-weight: 500; }
section.lead strong { color: #b8f2fa; }
section.lead header, section.lead footer { color: #b9dee7; }
section.lead blockquote { border-left-color: #7ee3ed; color: #e4f8fb; }
section.step h2::before { content: "→ "; color: #2a9db5; }
section.check { background: #0c4e60; color: #f4fbfd; }
section.check h2 { color: #ffffff; }
section.check strong { color: #b8f2fa; }
section.check code { background: #1d7185; color: #ffffff; }
section.check header, section.check footer { color: #b9dee7; }
</style>

<!-- _class: lead -->
<!-- _paginate: false -->

# Marp live preview

## A guided tour in nine short slides

> **You are looking at a real deck rendered by the plugin.**  
> The Markdown beneath it is the only source you need.

---

<!-- _class: step -->

## 1 · Edit here, see it there

The **Source** pane below the slides is an ordinary Markdown editor.

1. Find a heading or sentence in the Source pane and change it.
2. Stop typing for a moment: the matching slide redraws underneath.
3. Watch the **Saved** indicator. Your edit is written back beside this file.

> Try it now: change “guided tour” in the first slide to your own title.

---

<!-- _class: step -->

## 2 · Move around the deck

- Use the **Previous** and **Next** arrows, or type a number in the **Slide** box and press Enter.
- Click a side preview to move to that slide; the Markdown cursor follows the slide you choose.
- **Edit slide** moves the cursor to the current slide. **Follow edit** keeps preview and source together.

> The slide you are editing stays large and centred; its neighbours wait at the edge.

---

<!-- _class: step -->

## 3 · Find your way around the folder

- **Files** opens the recursive tree of your chosen home folder. Only Markdown files can be opened here.
- The deck picker lists every Marp deck in that home folder. Search by name, path or folder.
- Tabs keep several decks open, including unsaved drafts and edits changed on disk.

> Your home folder is the boundary: the plugin reads and writes inside it, not elsewhere.

---

<!-- _class: step -->

## 4 · Export a finished deck

Choose **Export** beside the open decks:

- **HTML** is the default: a self-contained web presentation that opens in Chrome.
- **PowerPoint** creates a `.pptx` for PowerPoint.
- **PDF** creates a fixed-layout PDF.

**Exports replace a same-named file beside the deck.** They use the text currently in the editor and open in the matching viewer. Keep a copy if you need the old export.

---

<!-- _class: step -->

## 5 · Save versions with Git

**GitHub** manages the Git repository of the home folder you chose — not the plugin’s source folder.

- Sign in through Git Credential Manager, then **Commit & push** or **Pull**.
- New untracked files need your explicit confirmation.
- Pull is fast-forward only; commits, pushes and pulls happen only when you click.

> Nothing is published to GitHub automatically, and generated exports are not committed for you.

---

<!-- _class: step -->

## 6 · Ask the coding agent

**New deck** opens a fresh DSH coding-agent window beside your workspace.

- First the window reads the repository guidance: a readiness turn points the agent at `AGENTS.md` (including nested files) and the composer stays locked until the agent finishes.
- The standard DSH composer then opens blank: the plugin seeds no task instructions.
- A new Marp `.md` deck opens automatically in Split.
- A new worksheet `.pdf` appears as a PDF preview beside the coding chat, with no source code shown.

Opening **New deck** creates no file. Once **Ready** appears, type your own request and press Send.

---

<!-- _class: step -->

## 7 · Your folder, your data

- The plugin starts **blank** on a new computer: choose a home folder before it lists any decks.
- Reading, saving, exporting, PDF previews and terminals are limited to that chosen folder.
- There is no plugin telemetry. Agent chat goes through your configured DSH model and permissions.
- **Switch home** from the folder button in the top bar. Each home keeps its own deck list and tabs.

> This tour is optional. Delete the `plugin-tour` folder whenever you like — nothing else depends on it.

---

<!-- _class: check -->

## You’re ready

1. **Edit** a sentence in the Source pane.
2. Jump to another slide with the **Slide** box.
3. Try **Export → HTML**, then return here.
4. When you want a new deck, press **New deck** and describe it.

> Keep this tour as a reference, change it into your own lesson, or remove it and start from a blank folder.
