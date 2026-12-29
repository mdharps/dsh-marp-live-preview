# Quick start: Marp live preview for DeepSeek Harness

This guide takes a new user from a GitHub checkout to a working live Marp workspace inside DeepSeek Harness (DSH) Desktop. You will clone the plugin, install its dependencies, register **any folder of Marp decks** as a DSH workspace, install the plugin locally, choose that folder as your deck home, and try preview, editing, export, Git sync, the New deck coding agent and the optional guided tour. Windows is the primary tested platform; macOS/Linux are partially supported where noted.

**Result:** DSH Desktop gains a **Marp preview** panel. On a fresh profile it is blank until you choose a home folder from the folders registered in DSH. After you choose, the panel shows decks from that one folder only, with a slide carousel, linked Markdown editor and native DSH chat beside it. Your decks stay where they are; the plugin does not copy them.

> The plugin repository is **public** on GitHub and the plugin is published on npm as `dsh-marp-live-preview`. With the DSH CLI you can install it directly into a profile: `dsh plugin --profile <profile> add dsh-marp-live-preview`. The local-clone steps below remain the fully documented alternative, and using the plugin never publishes anything.

## At a glance

1. Clone the public plugin repository and run `npm ci`.
2. Put your Marp decks in any folder (or use a folder you already have) and register it in **DSH Workspaces**.
3. Install the plugin via **Plugins → Add plugin → local directory**.
4. Open **Marp preview**, pick that folder under **Choose your deck home** → **Use this folder**.
5. Choose a deck — or click **Add example tour deck** for a guided tour — then edit, export, sync with GitHub or open **New deck**.

## 1. Prerequisites

| Component | What you need |
|---|---|
| DSH Desktop | Tested with **0.4.0-rc.2**; the plugin declares `engines.dsh` `^0.4.0-rc.2`. Other DSH versions are untested. |
| Node.js / npm | **Node.js 22** (22.14 tested) and npm 10 (10.9 tested). The package declares `engines.node` `>=20`; Marp CLI requires Node.js >= 18. Node is needed for `npm ci`, export conversions and development — not for previewing/editing the already-built `client.js`. |
| Git | Required to clone the plugin and for the GitHub dialog. Git for Windows bundles Git Credential Manager. |
| Git Credential Manager (optional) | Needed for GitHub sign-in through the dialog; on macOS/Linux install it separately. |
| Chrome / Chromium / Edge | Required for headless PPTX and PDF conversion; Chrome is also used to open exported HTML. HTML conversion itself needs no browser; an OS-default fallback applies when Chrome/Edge are absent. |
| Microsoft PowerPoint (optional) | If installed, exported PPTX opens automatically in PowerPoint; otherwise the OS default association is used. |
| Built-in browser PDF viewer | Required to show the worksheet PDF preview inside the coding window. A client without inline PDF viewing may show it blank or download it. |
| DSH model and provider | Configured in DSH; required for deck chats and the New deck coding agent. |

Windows is the primary tested platform. macOS/Linux support is partial: **Terminal launching is not implemented on Linux**, and PowerPoint auto-open uses explicit Windows/macOS install paths, otherwise the default file association fallback.

## 2. Get the plugin

Clone the public repository **outside** your deck folder:

```powershell
git clone https://github.com/mdharps/dsh-marp-live-preview.git
cd dsh-marp-live-preview
npm ci
```

- `npm ci` installs the committed lockfile, including the Marp CLI exporter and Marp Core renderer. It needs network access and may take a few minutes.
- `client.js` is committed and already built; you do not need to build to use the plugin.
- Optional checks: `npm run build` (rebuilds `client.js`), `npm run check` (syntax, lint and 92 Node tests, about a minute), `npm run test:browser` (Chromium and render checks).
- Keep the clone in its own folder, for example `C:\tools\dsh-marp-live-preview` or `~/tools/dsh-marp-live-preview`. Do not put it inside a deck folder, and do not put deck folders inside the clone.

## 3. Prepare any folder of Marp decks

Any folder tree works. The plugin discovers Markdown files whose leading YAML front matter declares `marp: true`; nested folders and many decks are supported.

```markdown
---
marp: true
theme: default
---

# Lesson title

Your slides…
```

- **One deck per Markdown file**, in whatever folder structure you use (for example `decks/<unit>/<lesson>/lesson.md`).
- **Relative assets** (images, SVGs, fonts) should sit beside the deck or in a sibling/parent folder inside the same home folder. Keep them inside that home; paths outside it are not served.
- **Optional project guidance**: an `AGENTS.md` plus guidance files and deck/worksheet starters it points to help the New deck coding agent follow your conventions. The plugin does not create or copy this; the agent reads it from your home folder with its normal tools.
- **Do not commit generated exports** (`.html`, `.pptx`, `.pdf`, slide images); the plugin refuses new same-stem generated exports during Git staging, and ignored exports are not staged. Interactive `*-interactive.html` files may be tracked by your own convention.

## 4. Register the folder in DSH Workspaces

The plugin has **no separate settings page** for choosing a folder. It offers the folders DSH knows about as possible homes.

1. Open DSH Desktop.
2. In **Workspaces**, choose **+** / **Add workspace** and select your deck folder (for example `C:\DeckRepo` or `~/DeckRepo`).
3. Wait until the workspace is registered/listed. The plugin reads registered workspaces fresh, so reopening **Marp preview** or clicking **Refresh folders** picks it up.

- A folder must be registered in DSH before it can be a home. Only DSH-registered folders appear in the chooser, and the plugin never browses arbitrary paths.
- The chosen folder scopes **all** deck operations: the deck library, **Files**, render/save/assets/terminal, worksheet PDFs, the GitHub dialog and New deck. Other registered folders are not read or shown while that home is selected.
- **Many decks are fine**: the library and **Files** tree are recursive and searchable. Hidden folders and common tool/build folders (`node_modules`, `dist`, `build`, `coverage`, etc.) are skipped. Discovery is capped at 4,000 Marp decks for the library and 6,000 entries for Files, with a truncated flag on very large trees.

## 5. Install the plugin in DSH Desktop

1. Open **Plugins** in DSH Desktop.
2. Choose **Add plugin** → **local directory**.
3. Select the **cloned plugin folder** — the one containing `package.json`, `client.js`, `index.js` and the `node_modules` created by `npm ci`.
4. Ensure the plugin is **enabled**. If you later update it, reload/re-enable it from **Plugins**.

In an environment with the plugin-manager tool, the equivalent is `install_bundle` with the local clone path as the target. For the published npm package, use the DSH CLI command at the top of this guide (`dsh plugin --profile <profile> add dsh-marp-live-preview`) instead of the local clone steps.

## 6. First run: choose your deck home

1. In DSH's left sidebar choose **Marp preview**.
2. A fresh browser profile opens **Choose your deck home** — just the panel header and the chooser. No home is assumed, no deck or file scan runs, and no deck, tab, editor or preview opens. The chooser lists the folders registered in DSH with **Use this folder** buttons.
3. If your folder is missing, add it in **DSH Workspaces** and click **Refresh folders** (or reopen the panel). If no folders exist yet, the chooser says so and explains how to add one.
4. Click **Use this folder** beside your deck folder. The heading becomes **Your home folder is ready** and tells you to choose a deck; **nothing opens automatically**.
5. If the folder has no Marp decks yet, the panel says **A blank home, ready when you are** and offers **Add example tour deck** and **Refresh decks**. When decks exist but none is open, the same optional example button is shown.

**Choose a deck** from the library list, the deck selector/search, or **Files**. A folder with no decks is not an error — add a `marp: true` Markdown deck, switch home, or add the example tour.

### Try the optional guided tour

Click **Add example tour deck**. This is the **only** way the bundled tour is written; it is never created on install, on opening the panel or on choosing a home. It creates `plugin-tour/plugin-tour.md` inside the currently chosen home, then opens it in Split as an ordinary nine-slide Marp deck. The hint reads **Optional · creates plugin-tour/plugin-tour.md inside your home folder. Edit or delete it anytime.** Clicking the button again reuses an existing tour without overwriting your edits. Delete the file/folder whenever you like.

## 7. Use the panel

- **Edit and save.** Type in the source pane beneath the preview; the matching slide redraws incrementally. Autosave and `Ctrl+S`/`Cmd+S` write the Markdown with a revision check; conflicts and failed saves keep a recoverable draft. Clicking rendered slide text or **Edit slide** moves the source to that slide. **Linked scroll** (the follow-edit toggle) can pause or restore cursor-to-preview following.
- **Navigate.** Scroll with two fingers or the mouse wheel, use the previous/next arrows, click a neighbouring slide, or type a number into the editable **Slide [N] of M** box and press Enter (or blur). Escape and invalid/out-of-range input revert.
- **Export.** The main **Export** button makes **HTML** (the default) and opens it in Chrome or the fallback browser. The caret menu adds **PowerPoint (.pptx)** and **PDF document (.pdf)**. Output is written beside the deck; a same-named file is **replaced** — including a hand-made file — with no numbered copy or backup. Close an old export in PowerPoint/Chrome if replacement fails; a folder with the target name is refused. Exports do not save unsaved Markdown first.
- **GitHub.** The dialog signs in through Git Credential Manager and commits/pushes/pulls the Git repository of your **chosen home folder**, not the plugin clone. New untracked files need explicit confirmation; generated exports are excluded/refused; Pull is fast-forward only and disabled while the tree is dirty or lacks an upstream. Configure the home folder's Git repository and remote outside the dialog; there is no publish/init wizard for it.
- **New deck.** Opens a fresh Standard-mode coding-agent chat straight away (no readiness model turn, no seeded task instructions, no seeded prompt) by default. With **Pre-read guidance** checked it instead forks the workspace's reading-only guidance template, so it starts with the guidance already read and copies no earlier chat history. Describe a few slides or the whole deck you want. DSH loads the workspace `AGENTS.md` chain for the Session's first request. While the agent works the window polls about every 650 ms: a new Marp `.md` deck opens automatically in Split with the same session continuing in the deck chat; a new worksheet PDF switches the window to a **Worksheet PDF preview** beside the coding chat, with the editor/preview hidden and no source code shown.
- **What the agent is fed.** Each deck chat is an ordinary DSH Session pinned to the shipped `standard` preset and created lazily by **Start deck chat**; browsing a deck starts nothing. DSH's built-in `agent-instructions` source supplies the workspace root `AGENTS.md`/`CLAUDE.md` chain to the first request (Standard, PTC and Creator mount it; Chat and Minimal do not). The plugin runs no extra readiness model turn by default. A setup strip shows the guidance files found by a read-only probe. **Pre-read guidance** is an opt-in checkbox: when checked, the first pre-read chat primes one hidden **Marp guidance context** template per workspace (Standard preset, non-user `marp-live-warmup` reading turn, archived out of the sidebar), and every later deck chat or New deck window forks only that pristine reading template — never a previous deck chat or partially built deck. Reusing the template starts without another warmup model call; a changed guidance hash or **Fresh chat** re-primes, and a page reload refreshes templates once. **Add deck to prompt** appends the deck path to DSH's composer draft as visible, editable text. If the chosen home has `context/harness-manifest.json`, the panel also registers its Session so each human turn gets a small scoped guidance packet — core policy or a dedupe note, one matching recipe, current target context and optional on-demand ids loaded with `guidance_load`; other DSH chats and workspaces without a manifest are untouched. After that, your message is sent verbatim; the plugin adds no runtime/open-file context, legacy prompt wrapper, slide-selection policy or seeded New deck task brief. Add `.marp/checks.json` to a deck workspace to give the panel repo-declared **Run checks** commands.
- **Home button.** The header folder button shows the current home title and has the accessible label **Switch home folder**. It opens the switch dialog: current home marked **Using now**, others **Use this folder**; **Stay here** or Escape closes it.

## 8. Home selection, switching and storage

- **Blank first run.** The installed plugin starts with no home selected. A fresh browser/profile shows only the chooser; no deck/files scan runs (only `GET /api/marp-preview/home`). Nothing is written to your chosen folder by choosing it.
- **Remembered per browser profile.** The home id is stored in this browser profile's `localStorage` (`dsh.marp-live-preview.home.v1`); a reload re-binds it through `POST /api/marp-preview/home`. Ordinary per-home deck state lives in `dsh.marp-live-preview.v1` and recovery drafts in `dsh.marp-live-preview.drafts.v1`. The Host's selection is in memory and starts blank after a Host restart. A fresh browser or profile starts blank again.
- **Before switching**, unsaved edits in the open deck are saved; if the save cannot complete (for example a conflict), the switch is refused and an error is shown. A successful switch clears the old home's tabs, drafts, recent paths, recovered edits, export notices and open deck, saves the new home id, and starts fresh in the new folder with nothing auto-opened. **Files in the previous home are left untouched.**
- **Missing previous home.** If the remembered folder is no longer registered in DSH, the panel clears it and asks you to choose another folder.
- **Only DSH Workspaces are offered.** Add or remove folders in DSH; use **Refresh folders** in the chooser.

## 9. Environment overrides

Standard Windows/macOS install locations for Chrome, Edge and PowerPoint are auto-detected. For custom locations, set these environment variables **before launching DSH Desktop**, then restart DSH:

| Variable | Purpose |
|---|---|
| `MARP_PREVIEW_BROWSER_PATH` | Headless Chrome/Chromium/Edge executable used by Marp CLI for **PPTX and PDF conversion**. |
| `MARP_PREVIEW_CHROME_PATH` | Chrome executable used to **open exported HTML** automatically. |
| `MARP_PREVIEW_POWERPOINT_PATH` | `POWERPNT.EXE` / PowerPoint executable used to **open exported PPTX** automatically. |

If no suitable browser is found, PPTX/PDF export fails with a diagnostic instead of omitting slides. HTML conversion itself needs no browser. Linux Terminal launching is unsupported; Windows uses Windows Terminal with a PowerShell fallback, macOS uses Terminal.app.

## 10. Update the plugin

```powershell
cd <your-plugin-clone>
git pull --ff-only
npm ci
```

Then re-enable/reload the plugin from DSH **Plugins** (restart DSH Desktop if the Host still runs old code). A normal update needs no rebuild because `client.js` is committed; run `npm run build` only if you changed source files. Updating the plugin does not touch your deck home or its Git state.

## 11. Troubleshooting

| Symptom | What to check |
|---|---|
| Chooser says no folders are available | Add the deck folder in DSH **Workspaces → + / Add workspace**, wait until it is listed, then click **Refresh folders**. Only DSH-registered folders can be homes. |
| A folder is missing from the chooser | Confirm it is still registered in DSH and the path exists; refresh the list. Previously remembered missing homes are cleared with a message asking you to choose another. |
| Wrong folder is selected | Click the header folder button (**Switch home folder**), then **Use this folder** beside the right folder. Any unsaved edit is saved first; resolve a save conflict before switching. Old files stay untouched. |
| No decks in my home | Decks need leading YAML `marp: true`; check hidden/tool folders and the library caps. Click **Refresh decks**, switch home, or use **Add example tour deck** to see a working deck. |
| Example tour button does nothing / errors | It writes `plugin-tour/plugin-tour.md` inside the chosen home only on click. If the plugin install is missing `examples/plugin-tour.md`, reinstall/update the clone (`npm ci`, reload). Existing tours are reused, not overwritten. |
| A blank or white DSH window after reloading | Close/reopen the panel or restart DSH Desktop. The v3.0.0 native home chooser/guided tour were verified in automated Chromium rather than installed DSH; see [README.md](README.md) and [stress/CHECKLIST.md](stress/CHECKLIST.md). |
| Export says tools are not installed | Run `npm ci` in the plugin clone (installs Marp CLI) and reload DSH. |
| Export fails with a missing browser | Install Chrome, Chromium or Edge, or set `MARP_PREVIEW_BROWSER_PATH`; restart DSH after changing environment variables. |
| Replacing an old export fails | Close the old `.html`/`.pptx`/`.pdf` in its viewer (PowerPoint commonly locks PPTX), then retry. The previous file is left intact on failure; rename a same-named folder before exporting. |
| Git dialog is disabled or refuses an action | Install Git (and Git Credential Manager for GitHub). The **chosen home folder** must be a Git repository with a remote and tracked upstream; **Pull** refuses dirty trees including untracked files, and untracked files need the explicit confirmation checkbox. Generated same-stem exports are refused even if not ignored. The plugin clone is not managed by this dialog. |
| GitHub says not signed in | Sign in via the dialog's Git Credential Manager flow, or configure GCM in a terminal. Tokens stay in the OS credential vault. |
| Worksheet PDF pane is blank or does not appear | It appears only for a **new** `.pdf` outside the PDFs present when New deck opened, only while New deck is open, and only in a client with built-in PDF viewing. Refresh relies on `mtimeMs`/`size` changes. To preview a path the agent will overwrite, open New deck while that PDF does not yet exist (or move the old file aside first); existing PDFs are not previewed from Files. |
| New `.md` deck does not auto-open | Auto-open is 650 ms polling for a new Marp Markdown deck outside the baseline; wait a moment, confirm `marp: true`, or use the manual **Open deck** banner/chat. Other file types are not auto-opened. |
| New deck composer is empty | That is expected: the plugin seeds no prompt or task instructions. Type your request in the standard DSH composer; DSH supplies the workspace `AGENTS.md` to the first request. |
| Chat says **Start deck chat** | That is the lazy start: opening a deck creates no Session. Click it to create the Standard-mode chat; the composer is ready immediately with no readiness model turn. |
| Chat stays on **Reading AGENTS.md…** | That only happens when **Pre-read guidance** is checked: the first pre-read chat is priming the workspace's reading-only guidance template, and the composer stays locked until that reading turn completes. Later pre-read chats and New deck windows fork the ready template without another warmup call. Uncheck it before Start to use the fast lazy path. If the model errors, the panel reports the failure with Retry; a long/hung model call can be cancelled from DSH's own chat controls or by reopening the panel. |
| Old `<marp-live-context>` block appears in a deck chat | It came from plugin v3.0.0 and earlier. Update/reload the plugin (the old block was a persisted user-source message written by the removed `agent/pre-step` hook). Existing affected Sessions keep it in their history; close/reopen the panel or start a new deck Session for a clean chat. |
| Terminal button fails on Linux | Linux terminal launching is not implemented. On Windows/macOS the plugin tries the standard terminal; open one yourself in the deck folder if needed. |

## 12. Uninstall and cleanup

- Disable or remove the plugin from DSH **Plugins**.
- Delete your plugin clone (`dsh-marp-live-preview` and its `node_modules`).
- Optionally remove the deck folder from DSH **Workspaces**; your files are not deleted.
- In the panel, your chosen home id and per-home state live in DSH's browser `localStorage`; clearing the DSH origin's site data removes them. The Host's home selection is memory-only.
- The plugin never touches your deck folder except through the explicit edits/saves, exports, Git actions or agent actions you request. The example tour is created only when you click its button; delete `plugin-tour/` to remove it. Exports and Git commits you made remain until you remove them.

## 13. For developers and reviewers

Release evidence for v3.0.0: `npm run check` **92/92** Node tests, `npm run test:browser` **68/68** Chromium checks plus **5/5** render checks, and `node stress/motion-analysis.mjs` **5/5**. The suites use synthetic fixtures and privacy-safe temporary folders; the browser harness has no official DSH Conversation slot and uses synthetic Git/export fixtures, so it is not a substitute for a native DSH smoke.

The clean-clone smoke was also completed: an anonymous HTTPS clone of the public repository passed `npm ci` and `npm run check` **92/92** in the clone. Its actual Host entry started with no chosen home and zero decks, offered the generated **My Teaching Decks** folder, and after selection listed all **60 generated nested Marp decks**, rendered a deck, patched a one-slide edit and wrote a real HTML export without changing the source Markdown. See [publication-smoke.json](stress/artifacts/publication-smoke.json). Installing through the DSH Desktop Plugins UI on a fresh profile and the native chat/home UI still deserve a manual reviewer check. See [README.md](README.md), [stress/CHECKLIST.md](stress/CHECKLIST.md) and the manual gates in [PUBLICATION_CHECKLIST.md](PUBLICATION_CHECKLIST.md).

**v3.1.0 native-chat cleanup (22 December 2026).** All plugin-supplied chat context is removed: the synthetic `<marp-live-context>` message, `/session-context` endpoint, `marp-live:open-file` runtime context, legacy addressee wrapper and seeded New deck prompt. The deck chat is a plain DSH conversation and DSH loads the workspace `AGENTS.md` chain itself. The Switch home folder dialog now scrolls its folder list when the list exceeds the panel height. Current-tree checks: `npm run check` **91/91** Node tests, `stress/browser-validation.mjs` **69/69** Chromium checks (0 unexpected console errors), `stress/render-browser-check.mjs` **5/5**. The new S37a2 check uses 14 workspaces and mouse-wheel scrolling to reach the last folder. Live installed-DSH GUI verification of this patch is still pending; old messages persist only in Sessions created by earlier builds.

**v3.2.0 pre-input `AGENTS.md` readiness gate (22 December 2026).** Every fresh deck chat and the New deck window now runs a plugin-owned readiness turn before accepting a prompt: the Host sends one non-user `marp-live-warmup` message pointing the agent at all applicable `AGENTS.md` files and waits for a completed turn. DSH's built-in `agent-instructions` supplies the workspace AGENTS chain for that first request; the agent reads and follows it (including nested AGENTS.md files) before any user input. DSH's `conversation.blocks` API keeps the native composer inert while the transcript stays visible (or the Conversation reference is withheld where that API is unavailable), and fallback inputs are disabled; the composer opens only when readiness finishes. Failures keep input unavailable and offer Retry. There is still no runtime/open-file context, prompt wrapper, seeded New deck task brief or extra slide policy. Current-tree checks: `npm run check` **94/94** Node tests, `stress/browser-validation.mjs` **70/70** Chromium checks (0 unexpected console errors), `stress/render-browser-check.mjs` **5/5**. New S24b proves an existing deck chat starts its readiness turn immediately and keeps the composer disabled; S32a proves the same readiness turn is triggered for a New deck before any prompt. The existing-deck readiness gate was confirmed in the installed DSH Desktop during the v3.2.1 live smoke; New deck was not clicked in that live run. Plugins already loaded in a running DSH process need a Host reload/restart.

**v3.2.1 dark preview background (22 December 2026).** The preview iframe background now follows the DSH host theme: in dark mode its document canvas uses the dark preview-stage background from the first paint (a small boot script reads the parent theme) and the live configure message updates it on later theme switches; switching back to light restores the light canvas. The deck's own slide theme is unchanged — the cream slides remain cream in both modes. Current-tree checks: `npm run check` **94/94** Node tests, `stress/browser-validation.mjs` **72/72** Chromium checks (0 unexpected console errors), `stress/render-browser-check.mjs` **5/5**. S17c checks dark iframe/stage background equality, `color-scheme: dark` and unchanged slide background; S17d checks the light restore. **Live installed-DSH Desktop smoke (22 December, ~18:17):** after reloading the Host plugin and refreshing the window, the real dark 109-slide deck showed a dark preview surround around unchanged cream slides; Agent chat displayed **Reading AGENTS.md…** with an inert composer, completed its native readiness turn in ~9 s, showed **Ready**, and unlocked the composer. Plugins already loaded in a running DSH process need a Host reload/restart.

**v3.3.0 deck-aware chat panel (22 December 2026).** Deck chats now start lazily under the shipped **Standard** preset — opening a deck creates no Session and runs no model turn. The duplicate readiness turn is off by default; DSH's native `agent-instructions` supplies AGENTS.md to the first request. An opt-in **Pre-read guidance** checkbox restores the old slow turn. The chat setup strip shows the guidance probe (files, bytes, change warning), **Add deck to prompt** appends the deck path as editable draft text, and `.marp/checks.json` enables repo-declared **Run checks** commands. New deck opens a Standard-mode Session immediately with no readiness turn. Current-tree checks: `npm run check` **104/104** Node tests, `stress/browser-validation.mjs` **77/77** Chromium checks (0 unexpected console errors), `stress/render-browser-check.mjs` **5/5**. Live installed-DSH GUI verification is pending.

**v3.4.0 reading-only guidance template (26 December 2026).** **Pre-read guidance** now primes once per workspace and forks per chat. The first pre-read chat creates a hidden **Marp guidance context** template under Standard, runs one non-user `marp-live-warmup` reading turn, then archives the template out of the sidebar. Every deck chat and New deck window is forked from that pristine template, inheriting only the reading — never earlier deck-build chat messages, prompts or partial work. Later pre-read starts fork without another warmup model call. Templates are cached per workspace for the DSH page, invalidated by a changed guidance hash or **Fresh chat**, and re-primed on page reload. Default lazy/no-read behavior is unchanged when the checkbox is off. Current-tree checks: `npm run check` **104/104** Node tests, `stress/browser-validation.mjs` **80/80** Chromium checks (0 unexpected console errors), `stress/render-browser-check.mjs` **5/5**. Browser checks S24f/S24h/S24i/S24j prove the locked prime, archived reading-only template + forked chat child, template remaining pristine after a deck edit, and a New deck fork containing no prior deck-build context. **Live installed-DSH Desktop smoke (26 December):** local v3.4.0 primed on the real 24-slide `prime-factorisation.md` with **Reading AGENTS.md…**; the archived template stayed hidden, the chat opened **Ready** showing only the inherited reading, and a harmless `PINEAPPLE` prompt stayed in that chat. A New deck window opened afterward showed only inherited reading with an active composer and no `PINEAPPLE` or prior chat. The `New deck` fork-title rename was added after the click-through and is browser-verified by S24j. v3.4.0 is installed as a local profile link; npm publication is pending (npm returned 401), so the registry remains at 3.3.0.
