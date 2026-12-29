# Marp live preview for DeepSeek Harness · v3.4.0

**A live Marp workspace inside DeepSeek Harness (DSH).** Choose a folder of Marp Markdown decks as your home, then edit slides beside a large carousel, a linked source editor and a native DSH conversation. Export HTML, PowerPoint or PDF; sync the chosen folder's Git repository; or ask the New deck coding agent to create the next deck or worksheet.

**Quick start → [QUICKSTART.md](QUICKSTART.md)**

Maintainers: [PUBLICATION_CHECKLIST.md](PUBLICATION_CHECKLIST.md) · Validation evidence: [stress/CHECKLIST.md](stress/CHECKLIST.md)

![The guided example tour open in Split view: slide carousel, source editor, chat pane and Export/GitHub controls](stress/artifacts/example-tour.png)

## What it does

- **Live preview and source editing.** A large active slide sits above its Markdown source, with neighbouring slides previewed at the sides. Edits render incrementally (only changed slides are re-rendered and patched into the existing preview frame), code and preview stay aligned in both directions, and the toolbar's editable **Slide [N] of M** box jumps straight to a numbered slide. **Edit slide** moves the cursor to the current slide; the follow-edit toggle (labelled **Linked scroll** in this build) can pause or restore cursor-to-preview following. Saves are revision-checked, with conflict handling and a recoverable draft if a save cannot complete. In DSH dark mode the preview surround follows the host theme and turns dark, while the deck's own Marp slide theme and colours are left untouched; switching back to light restores the light canvas.
- **Native DSH chat beside the deck.** Each deck keeps its own ordinary DSH conversation, created lazily by **Start deck chat** — browsing or opening a deck starts no agent and runs no model turn — and pinned to the shipped **Standard** preset instead of inheriting a possibly Creator or chat-only default. DSH's own `agent-instructions` supplies the workspace `AGENTS.md` chain; no plugin readiness turn runs unless **Pre-read guidance** is checked. When it is checked, one reading-only guidance template is primed per workspace and every deck chat or New deck window forks only that reading, never another chat's history. A compact setup strip shows the guidance files found, adds the deck path to the composer draft on request, offers repo-declared deck checks and the opt-in pre-read checkbox. Shell, model, permissions, approvals and transcript are DSH's. For workspaces that opt in with a guidance manifest (`context/harness-manifest.json`), chats launched from this panel also receive a small, scoped pre-step guidance packet; unrelated DSH chats and workspaces without a manifest are untouched.
- **Files and library.** The **Files** drawer is a recursive tree of the chosen home folder; the deck library/search and **Open decks** tray make many nested decks easy to reach. Nothing is copied out of your folder.
- **Export.** The main **Export** button produces an **HTML web presentation** (the default) and opens it in Chrome or the fallback browser. The caret menu adds **PowerPoint (.pptx)** and **PDF document (.pdf)**. Output is written beside the deck; a same-named export is replaced, and the banner reports the path, size and the app used. A folder with the target name is refused, and a locked old export is left intact with a clear error.
- **Git sync for the chosen home.** The **GitHub** dialog signs in through Git Credential Manager and commits, pushes or pulls the Git repository of the currently chosen home folder — never the plugin's own source folder. New untracked files need explicit confirmation, generated exports are excluded or refused, and **Pull** is fast-forward only on a clean tracked branch. There is no publish/init wizard for your deck folder.
- **New deck.** Clicking it opens a fresh Standard-mode coding-agent chat at once, with no readiness model turn and no seeded task instructions by default; DSH supplies the workspace `AGENTS.md` chain to the first request. With **Pre-read guidance** checked, New deck forks the same pristine per-workspace reading template as deck chats, so it starts with the guidance already read but copies no earlier deck-build conversation. Describe a few slides or the whole deck. A new Marp deck opens automatically in Split while the same session continues in the deck chat; a new worksheet PDF appears as a **Worksheet PDF preview** beside the coding chat with no source code shown. The window polls about every 650 ms for new files and never creates anything just by opening.
- **Optional guided tour.** On a ready or empty home you can click **Add example tour deck**. This is the only way the bundled nine-slide tour is written: it creates `plugin-tour/plugin-tour.md` inside the chosen home, opens it, and covers editing, navigation, Files/library/tabs, export, Git, the coding agent, home scope/privacy and cleanup. Clicking again reuses an existing tour without overwriting your edits; delete or edit it freely.

### What the coding-agent chat is fed

- **Standard DSH harness only.** Your configured DSH model, persona/system prompt, tools, permissions, approvals, queue/steer behaviour and transcript rendering belong to DSH. Deck chats are created under the shipped `standard` preset (`sessions.create({ …, agentPreset: 'standard' })`): Standard supplies `agent-instructions`, file tools and skills regardless of the current new-task default. If Standard is missing the plugin retries with the Host default and shows a visible warning; it also warns when a mode lacks `agent-instructions` or file tools. Creator and chat-only defaults are never inherited silently by existing-deck chats.
- **Lazy start, no duplicate guidance turn by default.** Opening a deck starts no Session. **Start deck chat** creates the Standard Session and shows the native composer at once; the plugin does not spend a model turn proving that it read AGENTS.md because DSH's own `agent-instructions` adds the root-to-workspace `AGENTS.md` / `CLAUDE.md` chain (including local overlays) to the first request. New deck is explicit intent: its Standard Session is created when the window opens, with no readiness turn by default. The New deck Session is adopted directly by the deck chat when its file appears.
- **Manifest-driven guidance routing (opt-in by manifest, Marp chats only).** When the chosen home contains `context/harness-manifest.json`, each human turn in a deck chat or New deck started from this panel gets a compact `guidance-router` instructions packet before the first model step: core policy (or a dedupe note when DSH already supplied it), one matching task recipe, current deck/slide context from the workspace's own context command, a focused verification command and on-demand ids. The client registers its Session with the Host before exposing the composer; only registered Marp chats are considered, so unrelated DSH conversations and workspaces without a manifest keep native behaviour. `guidance_load` loads another recipe or a named section on demand and refuses unregistered chats. Guidance edits take effect on the next turn because the manifest and referenced files are content-hashed; budgets are enforced by the workspace validator (`py tools/check-guidance.py` in MarpBasic), deprecated/reference-only material is never auto-injected, and the plugin ships no repository rule prose. A manifest is optional; absent means no routing.
- **Pre-read guidance = one reading-only template per workspace, then clean forks.** **Pre-read guidance** is an opt-in checkbox, persisted per browser. When checked, the first pre-read chat creates and primes one hidden guidance template Session: Standard preset, one non-user `marp-live-warmup` readiness turn that reads the AGENTS.md chain and its linked guidance, then the template is named **Marp guidance context** and archived out of the sidebar. Every actual deck chat and every New deck window is forked from that pristine template: it inherits only the reading turn, never a previous deck chat, partial deck-build conversation or user prompt. Later pre-read starts fork immediately without another warmup model call. The template cache lives per workspace for this DSH page; a changed guidance hash or **Fresh chat** re-primes it, and a page reload re-primes once from current files. A failed prime keeps the composer unavailable with Retry. The template itself is never used for chatting.
- **Guidance is shown, not re-invented.** A read-only Host probe reports which instruction files the workspace chain has — names, byte sizes, a content hash — in the chat setup strip. Its file list opens for inspection; if the hash changes during a chat the strip warns and offers **Fresh chat**. The plugin never copies, paraphrases or supplies AGENTS.md content. Chat and Minimal do not mount `agent-instructions`, so the bar says so rather than claiming the files were loaded.
- **Deck reference is ordinary editable text.** **Add deck to prompt** appends `Deck: \`<relative path>\`` to DSH's composer draft through the native draft-initialisation API. It is visible, editable and sent only when you send it; it is not injected into every message. There is no runtime/open-file context, no legacy `<marp-live-context>` block, no `/session-context` endpoint, no prompt wrapper, no slide-selection rule and no seeded New deck task brief. The only automatic addition is the scoped manifest guidance packet above, and only in registered Marp chats for a workspace that opts in with a manifest. Your typed prompt is sent verbatim.
- **Repo-declared deck checks.** A workspace may add `.marp/checks.json`; the chat strip then offers **Run checks**, runs each command without a shell in the workspace root and shows pass/fail with captured output. `{deck}` and `{workspace}` are replaced in args; each check can set `timeoutMs`. The plugin ships no MarpBasic-specific rules. Example: `{"label":"Deck checks","checks":[{"id":"type-floor","label":"Type floor","command":"py","args":["-3","tools/check-type-floor.py","{deck}"]}]}`. No manifest means no checks UI.
- **Legacy sessions.** Sessions created before v3.1 may still contain old persisted `<marp-live-context>` user-role entries in their DSH history. They are not created again; open a fresh deck conversation for a clean history. v3.2-era sessions retain their earlier readiness message in history; v3.3 chats have none unless Pre-read guidance is checked. v3.4 pre-read chats inherit the readiness reading from the workspace template; each fork contains no user messages until you send them.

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

- **DSH Desktop `0.4.0-rc.2`** (tested; the plugin's `engines.dsh` range is `^0.4.0-rc.2`). Other DSH versions are untested.
- **Node.js 22** and npm 10 (tested; package `engines.node` is `>=20`; Marp CLI requires Node.js >= 18). Node is needed for `npm ci`, export conversions and development; the committed `client.js` is already built.
- **Git** to clone the plugin, and **Git Credential Manager** for GitHub sign-in through the dialog.
- **Chrome, Chromium or Edge** for PPTX/PDF conversion and for opening exported HTML; **Microsoft PowerPoint** (optional) for PPTX auto-open when installed; the browser's built-in PDF viewer for the worksheet preview.
- A **DSH model/provider** configured for deck chats and the New deck coding agent.
- **Windows** is the primary tested platform. macOS/Linux support is partial: Terminal launching is unsupported on Linux; PowerPoint auto-open uses explicit Windows/macOS paths or the default file association fallback.

## Install and use

The plugin is published on npm as `dsh-marp-live-preview`. With the DSH CLI, install it into your profile with `dsh plugin --profile <profile> add dsh-marp-live-preview` (for example `--profile desktop` or `--profile web`). You can also install a local checkout: clone the repository, run `npm ci`, then choose **Plugins → Add plugin → local directory** and select the clone. Register your deck folder in DSH, open **Marp preview**, and choose that folder as your home. See [QUICKSTART.md](QUICKSTART.md) for the exact steps.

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
- **Public npm package and source.** The source repository is public and the plugin is published on npm as `dsh-marp-live-preview`. Publishing and updating the package is a maintainer action; using the panel never publishes anything. The publication record is in [PUBLICATION_CHECKLIST.md](PUBLICATION_CHECKLIST.md).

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

`npm run check` runs **114 Node tests**: context 6, warmup 2, guidance-probe 3, guidance-router 9, deck-checks 5, export 7, git 11, highlight 4, home 2, incremental 7, new-deck-guidance 2, service 16, slide-jump 13, slides 17, terminal 3, watch 4, worksheet 3. `npm run test:browser` runs **80 Chromium checks** (0 unexpected console errors) plus 5 render checks. The tests use synthetic fixtures and temporary folders; no real GitHub account, remote or personal decks are touched. The committed `client.js` is built from `src/client.jsx` with esbuild; React is supplied by DSH's browser loader.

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

**Unreleased main: DSH 0.4 compatibility + manifest-driven guidance routing.** The plugin now declares and is being verified against **DSH `0.4.0-rc.2`** (`engines.dsh: ^0.4.0-rc.2`, previously `^0.3.0-rc.3`). DSH 0.4 removed `Workspace.path`; the selected home list now resolves each Workspace's directory through `ctx.workspaceRegistry.environments.mainDirectory(workspace.defaultEnvironmentId)`, with the old direct path kept only as a fallback for synthetic hosts. No other changed DSH 0.4 surface is used by the plugin: listener options already use the `{ prepend: true }` object form, there is no `agentLoop.create`, no Workspace Files RPC, no `workspace/follow` consumer, and no transcript-width/scroll-mark contribution. The optional guidance router described above is also on main: the Host registers a `guidance_load` tool and one `agent/pre-step` listener; the client registers a Session through the lightweight `POST /api/marp-preview/session-register` endpoint before exposing the composer. Injection is scoped to those registered Marp Sessions, skips non-human warmup turns, dedupes the core policy against DSH's baseline or prior derived history, resolves the current target through the workspace's own context command, enforces per-entry budgets, and exits silently for workspaces without a manifest. There is no system-prompt addition and no injection into unrelated DSH chats. `npm run check` **114/114** Node tests includes `test/guidance-router.test.mjs` (9 tests: manifest/section selection, weighted intent, attachments, target resolution, cache invalidation, budgets, on-demand loader, dedupe, registered-session scoping and the built-client registration call) and the registration/0.4-workspace tests in `test/context.test.mjs`. After making a missing registration callback a no-op for synthetic hosts, `stress/browser-validation.mjs` **80/80** with 0 console errors and `stress/render-browser-check.mjs` **5/5**; the browser suite does not mount a real guidance manifest, so that path is Node-tested rather than Chromium-tested. The v3.4.0 notes below remain the latest published release record; these main changes are not yet version-bumped or published to npm.

**v3.4.0 reading-only guidance template (26 December 2026).** The opt-in **Pre-read guidance** flow now primes once per workspace and forks for every pre-read chat. The hidden **Marp guidance context** template is created under Standard, runs the non-user readiness turn, and is archived out of the sidebar; every deck chat and New deck window forks that pristine template, copying only its guidance reading and never any prior chat context or partially built deck. Subsequent pre-read starts skip the warmup model call. Templates are cached per workspace for the DSH page, invalidated on a changed guidance hash or **Fresh chat**, and re-primed on page reload. Default lazy/no-read behavior is unchanged when the checkbox is off. Current-tree checks: `npm run check` **104/104** Node tests, `stress/browser-validation.mjs` **80/80** Chromium checks (0 unexpected console errors), `stress/render-browser-check.mjs` **5/5**. New S24f/S24h/S24i/S24j cover locked priming, archived template/child fork, reading-only template after a deck edit, and a New deck fork with no earlier chat context. **Live installed-DSH Desktop smoke (26 December, ~11:05–11:07):** the local v3.4.0 plugin primed on the real 24-slide `prime-factorisation.md` (`Reading AGENTS.md…`, template briefly `Untitled`), then the chat was **Ready** with the reading-only transcript (`Execution requested`, `Completed in 6s`, `Ready.`, **Inherited history above**) and the template hidden from the sidebar. A harmless `PINEAPPLE` prompt appeared only in that chat; a New deck window opened afterward immediately showed only the inherited reading and an active composer, with no `PINEAPPLE` or previous chat context. The `New deck` fork title rename was applied after the live click-through and is browser-verified by S24j. v3.4.0 is installed into the Desktop profile as a local link; it is **not yet npm-published** (npm credentials returned 401), so the registry remains at 3.3.0.

**v3.3.0 deck-aware chat panel (22 December 2026).** Deck chats are created lazily under the shipped Standard preset; opening a deck starts nothing. The duplicate readiness turn is off by default (DSH's native `agent-instructions` already supplies AGENTS.md; an opt-in **Pre-read guidance** checkbox retains the old slow gate). A read-only guidance probe shows the instruction files and warns when they change during a chat; **Add deck to prompt** appends the deck path as editable user text; `.marp/checks.json` drives an on-demand checks strip; New deck sessions are created immediately with no readiness turn. Current-tree checks: `npm run check` **104/104** Node tests, `stress/browser-validation.mjs` **77/77** Chromium checks (0 unexpected console errors), `stress/render-browser-check.mjs` **5/5**. Browser checks S24b–S24g cover lazy start, the Standard `agentPreset`, visible guidance state, Add deck to prompt, repo checks and the opt-in pre-read gate; S32/S32a cover the immediate, un-warmed New deck Session. Live installed-DSH GUI verification for v3.3 is pending.

The v3.0.0 release record: **92/92 Node tests** (`npm run check`, about 56 s), **68/68 Chromium checks** (`node stress/browser-validation.mjs`, 0 unexpected console errors), **5/5 render checks** and **5/5 motion scenarios** (settle 310–383 ms, final centre ≤0.56 px, rAF p95 16.9–17.2 ms). The suites use synthetic fixtures and a privacy-safe temporary folder; the browser harness runs the production client bundle against the real HTTP handler but has no official DSH Conversation slot, so its chat area shows a synthetic fallback.

**Public release and clean-clone smoke (21 December 2026).** The privacy-clean repository was published publicly as `mdharps/dsh-marp-live-preview`. A fresh anonymous HTTPS clone of the public `main` branch passed `npm ci` and `npm run check` **92/92** without credentials; an earlier clean clone at the same runtime commit also passed in 58.1 s. Through the actual installed Host entry, a fresh selection started with home `null`, offered **My Teaching Decks**, listed **0 decks / no files** before a home was chosen, then after choosing it listed all **60 generated nested Marp decks** in a separate temporary repository. Full render, a one-slide incremental update and a real HTML export succeeded without modifying the source deck. Evidence: [publication-smoke.json](stress/artifacts/publication-smoke.json).

**Known verification gaps:** the installed-DSH native home chooser, switch dialog, guided tour and native chat were **not** live-verified in this release; the v3.0.0 UI evidence is automated Chromium and the clean-clone smoke exercised the real Host entry outside the DSH GUI. Installing through the DSH Desktop Plugins UI on a fresh profile/another machine is still a recommended manual check. The rendered Plugin Manager detail preview (`docs/preview.png`, `docs/DETAIL*.md`) is also not live-verified. See [stress/CHECKLIST.md](stress/CHECKLIST.md) for the full evidence, Git-history residual note and limitations.

**v3.2.1 dark preview background (22 December 2026).** The preview iframe now inherits its background from the host preview stage instead of leaving the document canvas white. A small pre-paint boot script reads the parent's DSH dark-mode state and the stage background, so dark mode paints the surround dark on the first frame; the existing live `configure` message also carries the background and color scheme, keeping it in sync when the theme changes. Switching back to light restores the light canvas. Deck slide themes are untouched: the synthetic cream deck stays cream in both modes. New browser checks S17c (dark surround equals the stage, is dark, iframe `color-scheme: dark`, slide background unchanged) and S17d (light restore) cover this. **Live installed-DSH Desktop verification (22 December, ~18:17):** after reloading the updated Host plugin and refreshing the DSH window, the real 109-slide `negative-reciprocals.md` panel in dark mode showed a dark preview surround around the unchanged cream slides, and the Agent chat moved from **Reading AGENTS.md…** with an inert composer through its readiness turn to **Ready** with the composer unlocked. New deck was not opened in that live run; S32a covers it.

**v3.2.0 pre-input `AGENTS.md` readiness gate (22 December 2026).** Every fresh chat — each deck chat and the New deck window — now gets a plugin-owned readiness turn before the composer is exposed. The Host waits for that turn to finish and checks that it completed successfully; the client keeps the composer inert with DSH's `conversation.blocks` API (or withholds the Conversation reference where the block API is unavailable) until then. DSH's built-in `agent-instructions` loads the workspace `AGENTS.md` chain for that first request, and the readiness prompt points the agent at all applicable AGENTS.md files, including nested ones, so it can read and follow the guidance before any user input. A failed or blocked turn leaves the composer unavailable and offers Retry. There is still no runtime/open-file context, prompt wrapper, seeded New deck task brief or extra slide policy; typed prompts are verbatim. Browser checks S24b and S32a hold the readiness turn open to prove the composer is locked before any prompt for both an existing deck chat and New deck; S37a2 continues to cover the scrollable home switcher.

**Release history (short).** **v3.4.0** — pre-read guidance primes one hidden reading-only template per workspace; deck chats and New deck windows fork only that reading, never previous chat history; template cached and invalidated on guidance change/Fresh chat. **v3.3.0** — deck-aware chat panel: Standard-mode lazy deck chats, no duplicate model readiness turn by default, visible guidance probe, editable deck reference, repo-declared checks, opt-in pre-read. **v3.2.1** — dark preview background follows DSH dark mode (first-paint sync plus live theme updates); deck slide themes stay untouched. **v3.2** — pre-input `AGENTS.md` readiness gate for every deck chat and New deck: the agent reads and follows the repository guidance before the composer accepts input, including nested AGENTS.md files; failed readiness keeps input locked with Retry. **v3.1** — all plugin chat context removed: native DSH deck chat, no runtime/open-file context or seeded New deck prompt; DSH loads the workspace `AGENTS.md` chain itself; Switch home folder list scrolls for long workspace lists. **v3.0** — blank first-run home chooser, chosen-home scoping, switch-home dialog, optional guided example tour and privacy-clean docs/screenshots. **v2.9** — guidance-first New deck prompt, automatic opening of new Marp decks, and the worksheet PDF preview beside the coding chat. **v2.8** — incremental preview, editable slide jump, smoother carousel motion, same-name/PDF/auto-open export and Git sync for the chosen deck repository. Earlier releases added HTML/PowerPoint export, GitHub sign-in, native DSH chat/New deck, the carousel, editor, Terminal and explorer.

**Packaging.** `README.md`, `QUICKSTART.md`, `docs/` and `examples/` are listed in the npm package `files` manifest alongside the runtime; the Plugin Manager detail metadata lives in `docs/` and `locale/*.json`. The GitHub repository is public and the npm package is published as `dsh-marp-live-preview` (latest registry release remains **3.3.0**; v3.4.0 is installed from the local workspace link pending npm publication). See [PUBLICATION_CHECKLIST.md](PUBLICATION_CHECKLIST.md) for the publication record and remaining manual follow-ups.
