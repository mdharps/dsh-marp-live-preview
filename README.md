# Marp live preview for DeepSeek Harness · v3.2.1

**A live Marp workspace inside DeepSeek Harness (DSH).** Choose a folder of Marp Markdown decks as your home, then edit slides beside a large carousel, a linked source editor and a native DSH conversation. Export HTML, PowerPoint or PDF; sync the chosen folder's Git repository; or ask the New deck coding agent to create the next deck or worksheet.

**Quick start → [QUICKSTART.md](QUICKSTART.md)**

Maintainers: [PUBLICATION_CHECKLIST.md](PUBLICATION_CHECKLIST.md) · Validation evidence: [stress/CHECKLIST.md](stress/CHECKLIST.md)

![The guided example tour open in Split view: slide carousel, source editor, chat pane and Export/GitHub controls](stress/artifacts/example-tour.png)

## What it does

- **Live preview and source editing.** A large active slide sits above its Markdown source, with neighbouring slides previewed at the sides. Edits render incrementally (only changed slides are re-rendered and patched into the existing preview frame), code and preview stay aligned in both directions, and the toolbar's editable **Slide [N] of M** box jumps straight to a numbered slide. **Edit slide** moves the cursor to the current slide; the follow-edit toggle (labelled **Linked scroll** in this build) can pause or restore cursor-to-preview following. Saves are revision-checked, with conflict handling and a recoverable draft if a save cannot complete. In DSH dark mode the preview surround follows the host theme and turns dark, while the deck's own Marp slide theme and colours are left untouched; switching back to light restores the light canvas.
- **Native DSH chat beside the deck.** Each deck gets an ordinary DSH conversation in the right-hand column, using DSH's own composer, model, permissions, approvals, queue/steer and transcript rendering. Before the composer is exposed, the plugin runs one readiness turn that points the agent at the repository's `AGENTS.md` files; the agent reads and follows them and finishes before you can type. Apart from that readiness pointer, the plugin adds no prompt context, prompt wrapper, editing/slide instructions or seeded prompt; DSH loads the workspace `AGENTS.md` chain itself.
- **Files and library.** The **Files** drawer is a recursive tree of the chosen home folder; the deck library/search and **Open decks** tray make many nested decks easy to reach. Nothing is copied out of your folder.
- **Export.** The main **Export** button produces an **HTML web presentation** (the default) and opens it in Chrome or the fallback browser. The caret menu adds **PowerPoint (.pptx)** and **PDF document (.pdf)**. Output is written beside the deck; a same-named export is replaced, and the banner reports the path, size and the app used. A folder with the target name is refused, and a locked old export is left intact with a clear error.
- **Git sync for the chosen home.** The **GitHub** dialog signs in through Git Credential Manager and commits, pushes or pulls the Git repository of the currently chosen home folder — never the plugin's own source folder. New untracked files need explicit confirmation, generated exports are excluded or refused, and **Pull** is fast-forward only on a clean tracked branch. There is no publish/init wizard for your deck folder.
- **New deck.** Opens a fresh coding-agent session and runs the same `AGENTS.md` readiness turn before the standard DSH composer is exposed. The composer then opens blank for your own request — the plugin seeds no task instructions. Because the Session is bound to the chosen DSH workspace, DSH loads that workspace's `AGENTS.md` for the readiness turn and the agent can read the guidance, including nested `AGENTS.md` files, before your first input. A new Marp deck opens automatically in Split while the same session continues in the deck chat; a new worksheet PDF appears as a **Worksheet PDF preview** beside the coding chat with no source code shown. The New deck window polls about every 650 ms for new files and never creates anything just by opening.
- **Optional guided tour.** On a ready or empty home you can click **Add example tour deck**. This is the only way the bundled nine-slide tour is written: it creates `plugin-tour/plugin-tour.md` inside the chosen home, opens it, and covers editing, navigation, Files/library/tabs, export, Git, the coding agent, home scope/privacy and cleanup. Clicking again reuses an existing tour without overwriting your edits; delete or edit it freely.

### What the coding-agent chat is fed

- **Standard DSH harness only.** Your configured DSH model, persona/system prompt, tools, permissions, approvals, queue/steer behaviour and transcript rendering are untouched. DSH's built-in `agent-instructions` source loads the workspace root's `AGENTS.md` (for example `MarpBasic/AGENTS.md`) because the Session's working directory is the chosen DSH workspace.
- **Pre-input `AGENTS.md` readiness gate, for deck chats and New deck.** When a fresh plugin chat is created, the Host sends one non-user readiness turn before the Conversation (and its composer) is mounted: “Before any user request is accepted: read and obey every applicable AGENTS.md file in this repository, including nested AGENTS.md files. Do not edit files or begin any other work yet. When you have read and understood the guidance, reply with exactly: Ready.” The composer stays locked — showing **Reading AGENTS.md…** in the native placeholder or the fallback composer — until that turn completes. The readiness message has source kind `marp-live-warmup`, never `user`, and is not a seeded New deck task prompt. If the model turn fails, the composer stays unavailable and a Retry action starts a fresh Session.
- **AGENTS.md is DSH's job.** Because the Session is bound to the chosen DSH workspace, DSH's built-in `agent-instructions` source injects the workspace `AGENTS.md` chain into the readiness turn's first request. The prompt points the agent at all AGENTS.md files (including nested ones), so it can use its normal file tools to read them and finish before any user input is accepted. The plugin neither copies, summarises nor supplements those instructions. The same flow runs for the New deck window, and its Session is then adopted by the deck chat only after readiness completes.
- **Nothing else from the plugin.** After the readiness turn there is no runtime/open-file context, no `agent/pre-step` interceptor, no `<marp-live-context>` block, no `/session-context` endpoint, no addressee wrapper, no slide-selection rule and no seeded New deck brief. Your typed prompt is sent verbatim; you name the slide(s) yourself.
- **Legacy sessions.** Sessions created before v3.1 may still contain old persisted `<marp-live-context>` user-role entries in their DSH history. They are not created again; open a fresh deck conversation (new plugin chat or a newly created deck Session) for a clean history. v3.1-era sessions have no readiness turn; v3.2 warms each new Session when its composer is first created.

### Export formats at a glance

| Format | Where to choose it | Output beside the deck | Opens automatically in |
|---|---|---|---|
| HTML web presentation (default) | Main **Export** button, or caret → **HTML presentation** | `<deck>.html` (Bespoke player; CSS/JS/KaTeX inlined; your image/asset links stay relative) | Chrome, falling back to Edge/Chromium, then the OS default browser |
| PowerPoint | Caret → **PowerPoint presentation** | `<deck>.pptx` (Marp's standard image-per-slide PowerPoint; not native editable shapes) | Microsoft PowerPoint if installed, otherwise the OS default application |
| PDF document | Caret → **PDF document** | `<deck>.pdf` (fixed-layout pages rendered through headless Chrome/Edge) | The OS default PDF viewer |

PPTX and PDF conversion need a local Chrome/Chromium/Edge; HTML conversion needs no browser. A same-named sibling file is **replaced** for every format; a folder with that name is refused. A locked target fails safely and leaves the old file intact. `autoOpen` defaults to true and can be disabled by API callers.

### The optional nine-slide guided tour

`examples/plugin-tour.md` is a generic, fictional coaching deck that demonstrates the plugin itself — it is not course content. It is copied into the chosen home only when you click **Add example tour deck**, and its nine slides walk through:

1. **Edit here, see it there** — change the Markdown, watch the preview and **Saved** indicator.
2. **Move around the deck** — arrows, the **Slide** box, side previews, **Edit slide** and follow-edit.
3. **Find your way around the folder** — **Files**, the deck library and the **Open decks** tray.
4. **Export a finished deck** — HTML by default, PPTX and PDF, same-name replacement and auto-open.
5. **GitHub sync** — commit, push and pull the chosen home's own repository.
6. **Ask the coding agent** — **New deck**, the blank standard composer, DSH-loaded workspace guidance and automatic deck opening.
7. **Create a worksheet PDF** — a new PDF previews beside the coding chat with no source code shown.
8. **Scope, privacy and switching home** — one chosen home; the switch dialog and saved-first behaviour.
9. **Cleanup and a ready checklist** — delete the tour, finish setup and start using your own decks.

## First run: blank by design

A fresh browser profile opens the chooser only: the DSH panel header and a centered **Choose your deck home** card. No home folder is assumed, no deck or file scan runs and no deck, tab, editor, preview or saved deck state is loaded. The chooser lists the folders registered in DSH (title and path) with **Use this folder** buttons.

![Choose your deck home: a blank first run with two DSH-registered folders listed](stress/artifacts/home-onboarding.png)

- **Choose once.** Selecting a folder sets it as the panel's single home; every deck operation — library, Files, render, save, assets, terminal, Git dialog and New deck — is then scoped to that folder. Choosing a folder does **not** auto-open a deck. The heading becomes **Your home folder is ready** and says to choose a deck; nothing opens automatically.
- **No decks yet?** The empty state says **A blank home, ready when you are** and offers **Add example tour deck** and **Refresh decks**. When decks exist but none is open, the same optional example button is available.
- **Remembered per browser profile, not globally.** The chosen home id is saved only in this browser profile's `localStorage` (`dsh.marp-live-preview.home.v1`); on reload the page re-binds that home with `POST /api/marp-preview/home`. The Host's selection lives in memory and starts blank after a Host restart. A fresh browser or profile starts blank again. A missing previous home shows a message and asks you to choose another folder.
- **Switch home folder.** Once a home is chosen, the header shows a folder button with its title and the accessible label **Switch home folder**. It opens a modal titled **Switch home folder** (background inert): the current folder is marked **Using now**, the others offer **Use this folder**, and **Stay here** or Escape closes it. Before switching, unsaved edits in the open deck are saved; if that cannot complete, the switch is refused rather than losing work. A successful switch starts fresh in the new home — tabs, drafts, recent paths, recovered edits, export notices and the open deck are cleared — and files in the previous home are left untouched.
- **Only DSH-registered folders can be homes.** Add a folder in DSH **Workspaces → + / Add workspace** first, then refresh the chooser. There is no arbitrary path browser in the plugin.

### Home state at a glance

| State | Where it lives | Lifetime / clearing |
|---|---|---|
| Selected home (Host) | In the plugin Host's memory | Starts `null` on every Host start; set/cleared by `POST /api/marp-preview/home` |
| Remembered home id | Browser `localStorage` key `dsh.marp-live-preview.home.v1` | This browser profile; reload re-binds the Host to it; cleared if the folder disappears or you switch |
| Tabs, recent paths, per-deck state | Browser `localStorage` key `dsh.marp-live-preview.v1` | This browser profile; cleared when you switch home |
| Recovery drafts | Browser `localStorage` key `dsh.marp-live-preview.drafts.v1` | This browser profile; removed on successful save/discard; cleared when you switch home |
| Your decks, assets, exports and Git history | Your chosen home folder on disk | Never copied into the plugin; unaffected by choosing or switching home |

## Quick start at a glance

1. Clone the public repository and run `npm ci` in the clone.
2. Register your own folder of Marp decks as a DSH workspace.
3. Install the plugin locally: **Plugins → Add plugin → local directory** → choose the cloned plugin folder.
4. Open **Marp preview** in the DSH sidebar, choose **Use this folder** in **Choose your deck home**, then pick a deck (or add the optional guided tour).
5. Edit, export, sync with GitHub, or open **New deck** for the coding agent.

The complete walkthrough — prerequisites, folder layout, installation, switching homes, environment overrides, updating, troubleshooting and uninstall — is in **[QUICKSTART.md](QUICKSTART.md)**.

## Requirements

- **DSH Desktop `0.3.0-rc.3`** (tested; the plugin's `engines.dsh` range is `^0.3.0-rc.3`). Other DSH versions are untested.
- **Node.js 22** and npm 10 (tested; package `engines.node` is `>=20`; Marp CLI requires Node.js >= 18). Node is needed for `npm ci`, export conversions and development; the committed `client.js` is already built.
- **Git** to clone the plugin, and **Git Credential Manager** for GitHub sign-in through the dialog.
- **Chrome, Chromium or Edge** for PPTX/PDF conversion and for opening exported HTML; **Microsoft PowerPoint** (optional) for PPTX auto-open when installed; the browser's built-in PDF viewer for the worksheet preview.
- A **DSH model/provider** configured for deck chats and the New deck coding agent.
- **Windows** is the primary tested platform. macOS/Linux support is partial: Terminal launching is unsupported on Linux; PowerPoint auto-open uses explicit Windows/macOS paths or the default file association fallback.

## Install and use

The plugin is a local DSH plugin folder: clone it, `npm ci`, then **Plugins → Add plugin → local directory** and select the clone. Register your deck folder in DSH, open **Marp preview**, and choose that folder as your home. The repository is publicly available on GitHub; installing it locally does not publish anything or change repository visibility. See [QUICKSTART.md](QUICKSTART.md) for the exact steps.

```powershell
git clone https://github.com/mdharps/dsh-marp-live-preview.git
cd dsh-marp-live-preview
npm ci
# DSH: Workspaces → + / Add workspace → your deck folder
# DSH: Plugins → Add plugin → local directory → this clone
# DSH sidebar: Marp preview → Choose your deck home → Use this folder
```

## Privacy and safety

- **One chosen home, strictly scoped.** After you choose a folder, deck reads, saves, renders, assets, terminal opening, worksheet PDFs and the Git dialog are limited to paths validated inside that one folder. It has no telemetry or analytics and no remote service of its own; requests go to DSH's local Host routes.
- **Blank until you choose.** A fresh profile selects nothing, scans nothing and creates nothing. Selecting a home does not open a deck or create a file. Only DSH-registered folders are offered as homes.
- **The example tour is opt-in.** `plugin-tour/plugin-tour.md` is written only when you click **Add example tour deck** inside the chosen home. It is ordinary Markdown; edit or delete it anytime. Reusing it never overwrites edits.
- **Chats use your DSH model/provider.** Deck conversations and the New deck agent are ordinary DSH sessions subject to your DSH account, permissions and approvals. The plugin does not send your decks to any other service.
- **Exports overwrite by design.** A same-named sibling `.html`, `.pptx` or `.pdf` is replaced with no numbered copy or automatic backup; close an open export first if replacement fails. Exporting does not save unsaved Markdown first. Copy or rename an old export you want to keep, and do not commit generated exports.
- **Git is real Git, on your chosen home folder.** The dialog manages that folder's repository, not the plugin clone. Tokens stay in the OS credential vault through Git Credential Manager and are redacted from URLs and errors; untracked files require explicit confirmation; generated exports are excluded or refused; no commit, push or pull happens without your action.
- **Agents create files only when you ask.** New deck is an ordinary coding agent with workspace tools. A new Marp `.md` opens automatically; a new worksheet `.pdf` is previewed read-only with source hidden. Review what the agent writes; DSH approvals still apply.
- **The npm package stays private.** The source repository is public, but the npm package remains `"private": true` and is not published to npm; the plugin does not publish itself. The publication record and remaining manual follow-ups are in [PUBLICATION_CHECKLIST.md](PUBLICATION_CHECKLIST.md).

### What can write to my home folder?

| Action | Effect on the chosen home folder |
|---|---|
| Open the panel, choose a home, switch home, or add/remove DSH workspaces | **No files created or modified.** Choosing scans nothing; switching leaves the old home untouched. |
| Edit and save a deck | Writes that Markdown file after a revision check; existing CRLF/LF line endings are preserved; a conflict leaves the file unchanged and keeps a recoverable draft. |
| Export | Writes or replaces the same-named `.html`, `.pptx` or `.pdf` beside the deck; the Markdown is not saved by export. |
| **Add example tour deck** | Creates `plugin-tour/plugin-tour.md` only on this click; reuses an existing tour without overwriting it. |
| **New deck** coding agent | May create or edit files in the home only as you asked, using its normal workspace tools and subject to DSH approvals; a new Marp `.md` opens automatically and a new `.pdf` previews read-only. |
| **GitHub → Commit & push** | Commits staged changes in the home's Git repository and pushes to the tracked branch; new untracked files require confirmation; generated exports are excluded/refused. |
| **GitHub → Pull** | Fast-forward updates the home's working tree from its upstream, only when the tree is clean and an upstream exists. |

## Development and verification

```powershell
npm ci                      # runtime dependencies (Marp CLI, Marp Core, …)
npm run build               # rebuild the committed client.js from src/client.jsx
npm run check               # syntax, ESLint and the Node test suite
npm run test:browser        # Chromium UI checks + render checks
node stress/motion-analysis.mjs
```

`npm run check` runs **94 Node tests** (about 105 s on the current tree): context 3, warmup 2, export 7, git 11, highlight 4, home 2, incremental 7, new-deck-guidance 2, service 16, slide-jump 13, slides 17, terminal 3, watch 4, worksheet 3. `npm run test:browser` runs **72 Chromium checks** (0 unexpected console errors) plus 5 render checks. The tests use synthetic fixtures and temporary folders; no real GitHub account, remote or personal decks are touched. The committed `client.js` is built from `src/client.jsx` with esbuild; React is supplied by DSH's browser loader.

## Troubleshooting quick answers

- **No folders in the chooser?** Add your deck folder in DSH **Workspaces** and click **Refresh folders**. Only DSH-registered folders are offered.
- **No decks in my home?** Decks need leading YAML `marp: true`; hidden/tool folders are skipped. Click **Refresh decks**, switch home, or add the example tour.
- **Wrong folder?** Click the header folder button (**Switch home folder**) and choose another. Unsaved edits are saved first; a conflict refuses the switch.
- **Export failed?** Check `npm ci` (Marp CLI), install Chrome/Edge or set `MARP_PREVIEW_BROWSER_PATH`, close a locked old export, and restart DSH after changing environment variables.
- **Git disabled?** Install Git/Git Credential Manager; the chosen home must be a Git repository with a remote and upstream; untracked files need confirmation; Pull needs a clean tree.
- **PDF pane blank or missing?** It only previews a **new** `.pdf` created during New deck, needs built-in browser PDF viewing, and refreshes on `mtimeMs`/`size`. See the full table in [QUICKSTART.md](QUICKSTART.md).

## Documentation map

| Document | What it is for |
|---|---|
| [QUICKSTART.md](QUICKSTART.md) | Step-by-step installation, first home selection, feature walkthrough, updating, troubleshooting and uninstall. |
| [PUBLICATION_CHECKLIST.md](PUBLICATION_CHECKLIST.md) | Publication record, privacy review, verified smoke results and remaining manual follow-ups. |
| [stress/CHECKLIST.md](stress/CHECKLIST.md) | v3.0.0 validation record: automated counts, key browser evidence, privacy cleanup and honest verification gaps. |
| [docs/DETAIL.md](docs/DETAIL.md) · [docs/DETAIL.zh.md](docs/DETAIL.zh.md) · [docs/preview.png](docs/preview.png) | Plugin Manager detail metadata and preview image (owner-prepared; rendered Plugin Manager view not live-verified). |
| [examples/plugin-tour.md](examples/plugin-tour.md) | The optional nine-slide guided tour copied into your home only on click. |
| [LICENSE](LICENSE) | MIT licence. |

## Validation and release notes

The v3.0.0 release record: **92/92 Node tests** (`npm run check`, about 56 s), **68/68 Chromium checks** (`node stress/browser-validation.mjs`, 0 unexpected console errors), **5/5 render checks** and **5/5 motion scenarios** (settle 310–383 ms, final centre ≤0.56 px, rAF p95 16.9–17.2 ms). The suites use synthetic fixtures and a privacy-safe temporary folder; the browser harness runs the production client bundle against the real HTTP handler but has no official DSH Conversation slot, so its chat area shows a synthetic fallback.

**Public release and clean-clone smoke (21 December 2026).** The privacy-clean repository was published publicly as `mdharps/dsh-marp-live-preview`. A fresh anonymous HTTPS clone of the public `main` branch passed `npm ci` and `npm run check` **92/92** without credentials; an earlier clean clone at the same runtime commit also passed in 58.1 s. Through the actual installed Host entry, a fresh selection started with home `null`, offered **My Teaching Decks**, listed **0 decks / no files** before a home was chosen, then after choosing it listed all **60 generated nested Marp decks** in a separate temporary repository. Full render, a one-slide incremental update and a real HTML export succeeded without modifying the source deck. Evidence: [publication-smoke.json](stress/artifacts/publication-smoke.json).

**Known verification gaps:** the installed-DSH native home chooser, switch dialog, guided tour and native chat were **not** live-verified in this release; the v3.0.0 UI evidence is automated Chromium and the clean-clone smoke exercised the real Host entry outside the DSH GUI. Installing through the DSH Desktop Plugins UI on a fresh profile/another machine is still a recommended manual check. The rendered Plugin Manager detail preview (`docs/preview.png`, `docs/DETAIL*.md`) is also not live-verified. See [stress/CHECKLIST.md](stress/CHECKLIST.md) for the full evidence, Git-history residual note and limitations.

**v3.2.1 dark preview background (22 December 2026).** The preview iframe now inherits its background from the host preview stage instead of leaving the document canvas white. A small pre-paint boot script reads the parent's DSH dark-mode state and the stage background, so dark mode paints the surround dark on the first frame; the existing live `configure` message also carries the background and color scheme, keeping it in sync when the theme changes. Switching back to light restores the light canvas. Deck slide themes are untouched: the synthetic cream deck stays cream in both modes. New browser checks S17c (dark surround equals the stage, is dark, iframe `color-scheme: dark`, slide background unchanged) and S17d (light restore) cover this. **Live installed-DSH Desktop verification (22 December, ~18:17):** after reloading the updated Host plugin and refreshing the DSH window, the real 109-slide `negative-reciprocals.md` panel in dark mode showed a dark preview surround around the unchanged cream slides, and the Agent chat moved from **Reading AGENTS.md…** with an inert composer through its readiness turn to **Ready** with the composer unlocked. New deck was not opened in that live run; S32a covers it.

**v3.2.0 pre-input `AGENTS.md` readiness gate (22 December 2026).** Every fresh chat — each deck chat and the New deck window — now gets a plugin-owned readiness turn before the composer is exposed. The Host waits for that turn to finish and checks that it completed successfully; the client keeps the composer inert with DSH's `conversation.blocks` API (or withholds the Conversation reference where the block API is unavailable) until then. DSH's built-in `agent-instructions` loads the workspace `AGENTS.md` chain for that first request, and the readiness prompt points the agent at all applicable AGENTS.md files, including nested ones, so it can read and follow the guidance before any user input. A failed or blocked turn leaves the composer unavailable and offers Retry. There is still no runtime/open-file context, prompt wrapper, seeded New deck task brief or extra slide policy; typed prompts are verbatim. Browser checks S24b and S32a hold the readiness turn open to prove the composer is locked before any prompt for both an existing deck chat and New deck; S37a2 continues to cover the scrollable home switcher.

**Release history (short).** **v3.2.1** — dark preview background follows DSH dark mode (first-paint sync plus live theme updates); deck slide themes stay untouched. **v3.2** — pre-input `AGENTS.md` readiness gate for every deck chat and New deck: the agent reads and follows the repository guidance before the composer accepts input, including nested AGENTS.md files; failed readiness keeps input locked with Retry. **v3.1** — all plugin chat context removed: native DSH deck chat, no runtime/open-file context or seeded New deck prompt; DSH loads the workspace `AGENTS.md` chain itself; Switch home folder list scrolls for long workspace lists. **v3.0** — blank first-run home chooser, chosen-home scoping, switch-home dialog, optional guided example tour and privacy-clean docs/screenshots. **v2.9** — guidance-first New deck prompt, automatic opening of new Marp decks, and the worksheet PDF preview beside the coding chat. **v2.8** — incremental preview, editable slide jump, smoother carousel motion, same-name/PDF/auto-open export and Git sync for the chosen deck repository. Earlier releases added HTML/PowerPoint export, GitHub sign-in, native DSH chat/New deck, the carousel, editor, Terminal and explorer.

**Packaging.** `README.md`, `QUICKSTART.md`, `docs/` and `examples/` are listed in the npm package `files` manifest alongside the runtime; the Plugin Manager detail metadata lives in `docs/` and `locale/*.json`. The GitHub repository is public; the npm package remains private and is not published to npm. See [PUBLICATION_CHECKLIST.md](PUBLICATION_CHECKLIST.md) for the publication record and remaining manual follow-ups.
