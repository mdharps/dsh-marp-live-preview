/* Built from src/client.jsx by scripts/build.mjs. */
window.__ModuleLoader__.load({
  id: "dsh-marp-live-preview",
  factory(require) {
    const module = { exports: {} };
    const exports = module.exports;
    var __create = Object.create;
    var __defProp = Object.defineProperty;
    var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
    var __getOwnPropNames = Object.getOwnPropertyNames;
    var __getProtoOf = Object.getPrototypeOf;
    var __hasOwnProp = Object.prototype.hasOwnProperty;
    var __export = (target, all) => {
      for (var name in all)
        __defProp(target, name, { get: all[name], enumerable: true });
    };
    var __copyProps = (to, from, except, desc) => {
      if (from && typeof from === "object" || typeof from === "function") {
        for (let key of __getOwnPropNames(from))
          if (!__hasOwnProp.call(to, key) && key !== except)
            __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
      }
      return to;
    };
    var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
      // If the importer is in node compatibility mode or this is not an ESM
      // file that has been converted to a CommonJS file using a Babel-
      // compatible transform (i.e. "__esModule" has not been set), then set
      // "default" to the CommonJS "module.exports" for node compatibility.
      isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
      mod
    ));
    var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

    // src/client.jsx
    var client_exports = {};
    __export(client_exports, {
      MarpPanel: () => MarpPanel,
      PANEL_ID: () => PANEL_ID,
      apply: () => apply,
      inject: () => inject
    });
    module.exports = __toCommonJS(client_exports);
    var import_react6 = require("react");

    // shared/slides.js
    function splitLines(text) {
      return text.replace(/\r\n?/g, "\n").split("\n");
    }
    function fenceMarker(line) {
      const match = /^ {0,3}(`{3,}|~{3,})/.exec(line);
      return match === null ? null : match[1];
    }
    function isSeparator(line) {
      return /^ {0,3}---[ \t]*$/.test(line);
    }
    function frontmatterEndLine(lines) {
      if (lines.length === 0 || !/^\uFEFF?---[ \t]*$/.test(lines[0])) return -1;
      for (let index = 1; index < lines.length; index += 1) {
        if (/^---[ \t]*$/.test(lines[index])) return index;
      }
      return -1;
    }
    function slideRanges(text) {
      const lines = splitLines(text);
      const frontmatterEnd = frontmatterEndLine(lines);
      const ranges = [];
      let start = 0;
      let fence = null;
      let rawTag = null;
      let inHtmlComment = false;
      for (let index = 0; index < lines.length; index += 1) {
        if (index <= frontmatterEnd) continue;
        const line = lines[index];
        if (fence !== null) {
          const marker2 = fenceMarker(line);
          if (marker2 !== null && marker2[0] === fence[0] && marker2.length >= fence.length) fence = null;
          continue;
        }
        if (rawTag !== null) {
          if (new RegExp(`</${rawTag}\\s*>`, "i").test(line)) rawTag = null;
          continue;
        }
        if (inHtmlComment) {
          if (line.includes("-->")) inHtmlComment = false;
          continue;
        }
        const marker = fenceMarker(line);
        if (marker !== null) {
          fence = marker;
          continue;
        }
        const raw = /^ {0,3}<(style|script)\b/i.exec(line);
        if (raw !== null) {
          const tag = raw[1].toLowerCase();
          if (!new RegExp(`</${tag}\\s*>`, "i").test(line)) rawTag = tag;
          continue;
        }
        let searchFrom = 0;
        let opensUnclosedComment = false;
        while (true) {
          const open = line.indexOf("<!--", searchFrom);
          if (open < 0) break;
          const close = line.indexOf("-->", open + 4);
          if (close < 0) {
            opensUnclosedComment = true;
            break;
          }
          searchFrom = close + 3;
        }
        if (opensUnclosedComment) {
          inHtmlComment = true;
          continue;
        }
        if (isSeparator(line) && index > start) {
          ranges.push({ start, end: index - 1 });
          start = index + 1;
        }
      }
      if (start < lines.length) ranges.push({ start, end: lines.length - 1 });
      if (ranges.length === 0) ranges.push({ start: 0, end: Math.max(0, lines.length - 1) });
      return ranges;
    }
    function slideIndexForLine(ranges, line) {
      if (ranges.length === 0) return 0;
      for (let index = 0; index < ranges.length; index += 1) {
        const range = ranges[index];
        if (line >= range.start && line <= range.end) return index;
        if (line < range.start) return Math.max(0, index - 1);
      }
      return ranges.length - 1;
    }
    function lineColumnAtOffset(text, offset) {
      const safeOffset = Math.max(0, Math.min(offset, text.length));
      let line = 0;
      let lineStart = 0;
      for (let index = 0; index < safeOffset; index += 1) {
        if (text.charCodeAt(index) === 10) {
          line += 1;
          lineStart = index + 1;
        }
      }
      return { line, column: safeOffset - lineStart };
    }
    function offsetForLineColumn(text, line, column = 0) {
      let offset = 0;
      let current = 0;
      while (current < line && offset < text.length) {
        const next = text.indexOf("\n", offset);
        if (next < 0) break;
        offset = next + 1;
        current += 1;
      }
      const endOfLine = text.indexOf("\n", offset);
      const lineEnd = endOfLine < 0 ? text.length : endOfLine;
      return Math.min(offset + Math.max(0, column), lineEnd);
    }
    function fnv1a(value) {
      let hash = 2166136261;
      for (let index = 0; index < value.length; index += 1) {
        hash ^= value.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
      }
      return (hash >>> 0).toString(16).padStart(8, "0");
    }
    function slideFingerprints(text) {
      const lines = splitLines(text);
      const ranges = slideRanges(text);
      return ranges.map((range) => {
        const body = lines.slice(range.start, range.end + 1).join("\n");
        return `${fnv1a(body)}:${body.length}`;
      });
    }
    function firstChangedSlide(before, after) {
      if (before === void 0) return -1;
      const length = Math.max(before.length, after.length);
      for (let index = 0; index < length; index += 1) {
        if (before[index] !== after[index]) return Math.min(index, Math.max(0, after.length - 1));
      }
      return -1;
    }
    function firstContentLineForSlide(text, slideIndex) {
      const lines = splitLines(text);
      const ranges = slideRanges(text);
      const range = ranges[Math.max(0, Math.min(slideIndex, ranges.length - 1))];
      if (range === void 0) return 0;
      const start = slideIndex === 0 ? Math.max(range.start, frontmatterEndLine(lines) + 1) : range.start;
      for (let line = Math.min(start, range.end); line <= range.end; line += 1) {
        if (lines[line]?.trim() !== "") return line;
      }
      return range.start;
    }
    function indentEdit(value, start, end, outdent = false) {
      if (!outdent && !value.slice(start, end).includes("\n")) {
        return {
          value: `${value.slice(0, start)}  ${value.slice(end)}`,
          start: start + 2,
          end: start + 2,
          changed: true
        };
      }
      const firstLineStart = value.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
      const effectiveEnd = end > start && value[end - 1] === "\n" ? end - 1 : end;
      let lastLineEnd = value.indexOf("\n", effectiveEnd);
      if (lastLineEnd < 0) lastLineEnd = value.length;
      const lines = value.slice(firstLineStart, lastLineEnd).split("\n");
      let removedFirst = 0;
      let removedTotal = 0;
      const changedLines = lines.map((line, index) => {
        if (!outdent) return `  ${line}`;
        const match = /^ {1,2}/.exec(line);
        const removed = match ? match[0].length : 0;
        if (index === 0) removedFirst = removed;
        removedTotal += removed;
        return line.slice(removed);
      });
      if (outdent && removedTotal === 0) return { value, start, end, changed: false };
      const next = value.slice(0, firstLineStart) + changedLines.join("\n") + value.slice(lastLineEnd);
      if (outdent) {
        const nextStart = Math.max(firstLineStart, start - removedFirst);
        return {
          value: next,
          start: nextStart,
          end: Math.max(nextStart, Math.min(next.length, end - removedTotal)),
          changed: true
        };
      }
      return {
        value: next,
        start: start + 2,
        end: end + changedLines.length * 2,
        changed: true
      };
    }

    // src/locales.js
    var NS = "marpLivePreview";
    var en = {
      panelTitle: "Marp preview",
      sidebarTitle: "Marp preview",
      openDeck: "Open deck",
      homeChooseTitle: "Choose your deck home",
      homeChooseDescription: "Marp live preview works inside one folder of Marp Markdown decks. Pick a folder you have added to DSH. It becomes this panel\u2019s home folder; nothing is copied or created.",
      homeChooseHint: "Need a different folder? Add it in DSH Workspaces first, then refresh this list.",
      homeAvailableLabel: "Folders available in DSH",
      homeUseFolder: "Use this folder",
      homeCurrentBadge: "Using now",
      homeNoFolders: "No folders are available yet.",
      homeNoFoldersHint: "Open Workspaces in DSH, add the folder that holds your Marp decks, then refresh this list.",
      homeRefresh: "Refresh folders",
      homeLoading: "Looking for folders\u2026",
      homeLoadFailed: "Could not load folders: {message}",
      homePreviousMissing: "Your previous home folder is no longer available. Choose a folder below.",
      homeSelectFailed: "Could not choose that home folder: {message}",
      homeSwitch: "Switch home folder",
      homeSwitchTitle: "Switch home folder",
      homeSwitchDescription: "Switch to another folder of decks. The open deck is saved first, then this panel starts fresh in the new home.",
      homeSwitchNote: "Files in the previous home are left untouched.",
      homeCurrentTitle: "Current home folder",
      homeCancel: "Stay here",
      homeButtonTitle: "Home folder: {workspace}. Click to switch.",
      homeReadyTitle: "Your home folder is ready",
      homeReadyDescription: "Choose a Marp deck from this folder below. Nothing opens automatically.",
      homeBlankTitle: "A blank home, ready when you are",
      homeBlankDescription: "There are no Marp decks in this folder yet. Add the guided example below, or open New deck and ask the coding agent to create your first one.",
      exampleAdd: "Add example tour deck",
      exampleAdding: "Adding example tour deck\u2026",
      exampleAddHint: "Optional \xB7 creates plugin-tour/plugin-tour.md inside your home folder. Edit or delete it anytime.",
      exampleFailed: "Could not add the example deck: {message}",
      deckLibrary: "Deck library",
      otherDecks: "All decks",
      searchDecks: "Search decks",
      searchPlaceholder: "Search by name, path, or workspace",
      refreshDecks: "Refresh decks",
      noDecks: "No Marp decks found in this home folder.",
      noDecksHint: "Add a Markdown deck with marp: true in its frontmatter, or switch to another home folder.",
      noSearchResults: "No decks match \u201C{query}\u201D.",
      clearSearch: "Clear search",
      loadingDecks: "Loading decks\u2026",
      loadingDeck: "Opening deck\u2026",
      renderingSlides: "Rendering slides\u2026",
      updatingPreview: "Updating preview\u2026",
      couldNotLoadDecks: "Could not load decks",
      couldNotOpenDeck: "Could not open deck",
      retry: "Retry",
      chooseAnotherDeck: "Choose another deck",
      source: "Source",
      preview: "Preview",
      split: "Split",
      layout: "View layout",
      lines: "{count} lines",
      slideCounter: "Slide {current} of {total}",
      slideJumpPrefix: "Slide",
      slideJumpLabel: "Jump to slide",
      slideJumpHint: "Type a slide number from 1 to {total} and press Enter to jump.",
      previousSlide: "Previous slide",
      nextSlide: "Next slide",
      followEdit: "Follow edit",
      editSlide: "Edit slide",
      editSlideTooltip: "Move the cursor to this slide in the Markdown source",
      editorLabel: "Markdown source for this deck",
      previewLabel: "Rendered slide preview for this deck",
      saved: "Saved",
      saving: "Saving\u2026",
      unsaved: "Unsaved changes",
      saveFailed: "Save failed",
      save: "Save",
      changedOnDiskTitle: "Changed on disk",
      changedOnDiskBody: "This deck changed on disk while you had unsaved edits.",
      reloadFromDisk: "Reload from disk",
      reloadWarning: "Discards local edits.",
      confirmReload: "This will replace your local edits with the disk version.",
      discardAndReload: "Discard edits and reload",
      cancel: "Cancel",
      copyMyEdits: "Copy my edits",
      copiedEdits: "Copied",
      copyFailed: "Could not copy to the clipboard.",
      draftFoundTitle: "Unsaved draft recovered",
      draftFoundHint: "An earlier edit was saved locally before the panel closed. Restore it into the editor, copy it, or discard it.",
      openDecksLabel: "Open decks",
      filesButton: "Files",
      openFiles: "Open file tree",
      closeFiles: "Close file tree",
      explorerTitle: "Files",
      explorerLabel: "Home folder files",
      refreshFiles: "Refresh files",
      explorerTruncated: "The file list is large; showing the first entries only.",
      readingFolders: "Reading files\u2026",
      retryFolders: "Retry reading files",
      noExplorerWorkspace: "No home folder is selected",
      explorerRootHint: "Full recursive file tree of this workspace",
      fileNotMarkdown: "{name} is not a Markdown file and cannot be opened in the editor.",
      newDeck: "New deck",
      newDeckTitle: "New deck",
      newDeckAgentSubtitle: "Describe a few slides or the whole deck you want in {workspace}. The agent works from your AGENTS.md guidance and can build Markdown slides or a worksheet PDF. A new .md deck opens automatically; a worksheet appears as a PDF preview beside the coding chat. Opening this window creates no file.",
      backToPreview: "Back to preview",
      startingDeckAgent: "Starting a fresh coding agent\u2026",
      agentWarming: "Reading AGENTS.md and preparing the agent\u2026",
      agentPreparing: "Reading AGENTS.md\u2026",
      agentWarmupFailed: "The agent could not finish reading AGENTS.md.",
      agentStarting: "Starting the deck agent\u2026",
      agentIdle: "Not started",
      agentIdleTitle: "Start the deck agent",
      agentIdleHint: "A Standard-mode DSH chat is created only when you ask. No model turn runs until you send a message.",
      agentIdlePlaceholder: "Start the deck agent first\u2026",
      startDeckChat: "Start deck chat",
      startDeckAgent: "Start coding agent",
      newDeckAgentIdleHint: "Nothing runs until you start. A Standard-mode chat opens; no model turn runs until you send.",
      agentPreRead: "Pre-read guidance",
      agentPreReadHint: "Opt-in: the first pre-read chat primes one guidance session per workspace; later deck chats and New deck windows fork only that reading, never earlier chat history. The composer unlocks when ready.",
      agentMode: "Mode: {mode}",
      agentModeTitle: "The agent preset this conversation runs under",
      agentModeNoFileTools: "This mode has no file-editing tools.",
      guidanceChecking: "Checking guidance\u2026",
      guidanceMissing: "No AGENTS.md found",
      guidanceUnavailable: "Guidance unavailable",
      guidanceRoot: "Project root",
      guidanceDelivery: "DSH adds these files to the first request of a capable mode.",
      guidanceModeMissing: "This mode does not load workspace instructions.",
      guidanceStale: "Guidance changed since this chat started.",
      freshChat: "Fresh chat",
      referenceDeck: "Add deck to prompt",
      referenceDeckTitle: "Adds the deck path to the composer draft as ordinary, editable text.",
      referenceDeckFailed: "Could not add the deck path to the draft.",
      checksHeading: "Deck checks",
      checksRun: "Run checks",
      checksRunning: "Running checks\u2026",
      checksPassed: "All checks passed",
      checksFailed: "{count} failed",
      checksError: "Checks could not run: {message}",
      checkPassed: "passed",
      checkFailed: "failed",
      checkTimedOut: "timed out",
      checksOutput: "Output",
      loadingAgent: "Loading\u2026",
      newDeckAgentStartFailed: "The deck agent could not start: {message}",
      newDeckAgentUnavailable: "The standard DSH conversation is not available in this client.",
      newDeckCreatedTitle: "The agent created a deck",
      openCreatedDeck: "Open deck",
      worksheetPreview: "Worksheet PDF preview",
      worksheetPreviewHint: "PDF only \xB7 no source code. The preview refreshes automatically as the agent updates the worksheet.",
      terminalButton: "Terminal",
      openTerminal: "Open a terminal in this deck\u2019s folder",
      openingTerminal: "Opening terminal\u2026",
      terminalFailed: "Could not open a terminal",
      closeDeckTab: "Close {name}",
      slideShort: "{current}/{total}",
      draftLabel: "Draft",
      draftLabelHint: "Local edits not yet saved on disk",
      darkCode: "Use VS Code Dark+ code colours",
      lightCode: "Use VS Code Light+ code colours",
      restoreDraft: "Restore draft",
      discardDraft: "Discard draft",
      reloadFailed: "Could not reload from disk",
      updatedFromDisk: "Deck updated from disk",
      previewFailed: "Preview failed",
      renderErrorHint: "The last preview is still shown. Fix the Markdown and it will update automatically.",
      renderErrorInitial: "Marp could not render this deck yet. Fix the Markdown and it will update automatically.",
      noDeckTitle: "Open a deck",
      noDeckDescription: "Choose a Marp deck from your workspaces. The preview follows the slide you are editing and remembers where you left off.",
      deckCount: "{count} decks",
      closeNotice: "Dismiss",
      closeLibrary: "Close deck library",
      saveErrorHint: "Your changes are still in the editor. Check the disk and try saving again.",
      saveBeforeSwitchFailed: "Could not save your edits, so the deck was not switched.",
      conflictBeforeSwitch: "This deck changed on disk. Copy or reload your edits before switching decks.",
      exportButton: "Export",
      exportingButton: "Exporting\u2026",
      exportHtmlDefault: "Export HTML (default)",
      exportHtmlDefaultHint: "Export this deck as an HTML web presentation (default) and open it in Chrome. Use the arrow to choose PowerPoint or PDF.",
      exportOptionsLabel: "Choose export format",
      exportMenuLabel: "Export format",
      exportHtmlOption: "HTML presentation",
      exportHtmlOptionHint: "Web page with the Marp player, saved beside the deck.",
      exportPptxOption: "PowerPoint presentation",
      exportPptxOptionHint: "PowerPoint (.pptx) slides, saved beside the deck.",
      exportPdfOption: "PDF document",
      exportPdfOptionHint: "Fixed-layout PDF, saved beside the deck and opened in your default viewer.",
      exportDefaultBadge: "Default",
      exportingHtml: "Exporting HTML\u2026",
      exportingPptx: "Building PowerPoint (.pptx)\u2026",
      exportingPdf: "Building PDF\u2026",
      exportWorkingHtmlHint: "Marp is converting the current editor content. The HTML file will appear beside the deck.",
      exportWorkingPptxHint: "Marp is rendering every slide with headless Chrome. PowerPoint export can take a few seconds.",
      exportWorkingPdfHint: "Marp is rendering every slide with headless Chrome. PDF export can take a few seconds.",
      exportSuccessTitle: "Exported {fileName} as {format}",
      exportSavedTo: "Saved to {path}.",
      exportReplaced: "Replaced the previous version.",
      exportOpenedIn: "Opened in {application}.",
      exportOpenFailed: "Could not open automatically: {message}",
      exportFailedTitle: "Export failed",
      githubOpenButtonTitle: "GitHub sign-in and slide deck repository sync",
      githubButton: "GitHub",
      githubTitle: "GitHub sync",
      githubSubtitle: "Sign in once, then commit, push and pull the lesson workspace repository that holds the slides. The plugin\u2019s own Git repository is not managed here.",
      githubClose: "Close GitHub sync",
      githubLoading: "Checking GitHub sign-in and lesson repository\u2026",
      githubRepoNameRequired: "Enter a name for the GitHub repository.",
      githubLoginSuccess: "Signed in to GitHub as {login}.",
      githubPublishDone: "Published to {url}. This plugin now has its own repository, separate from your deck home.",
      githubPushedCommit: "Committed {commit} and pushed to GitHub.",
      githubPushedClean: "Everything was already committed; pushed to GitHub.",
      githubPulled: "Pulled the latest changes into the lesson workspace.",
      githubStatusFailed: "GitHub sync status is unavailable.",
      githubStatusFailedHint: "Reload DSH or try closing and reopening this panel.",
      githubAccountLabel: "GitHub account",
      githubSignedOut: "Not signed in to GitHub",
      githubSignedOutHint: "Use Git Credential Manager to sign in through your browser. Your token stays in the operating system\u2019s credential vault; this page only receives your account name and repository status.",
      githubConnected: "Connected",
      githubSigningIn: "Opening browser sign-in\u2026",
      githubSignInAgain: "Sign in again",
      githubGcmMissing: "Git Credential Manager is not available. Install Git for Windows (includes GCM) or Git Credential Manager, then reopen this panel.",
      githubSignIn: "Sign in to GitHub",
      githubWaitingBrowser: "Complete GitHub authorization in the browser window.",
      githubWaitingHint: "This panel updates automatically when you return. If no browser opened, cancel and try again.",
      githubCancellingSignIn: "Cancelling\u2026",
      githubCancelSignIn: "Cancel sign-in",
      githubAccountNote: "The token is read from Git Credential Manager and handed directly to Git. It never reaches this page or the plugin\u2019s files.",
      githubRepoSection: "Lesson workspace repository",
      githubRepoHint: "The active deck\u2019s workspace is managed here \u2014 its lessons, not the plugin source folder. Changes are limited to this registered repository.",
      githubClean: "Working tree clean",
      githubChanged: "Uncommitted changes: {count}",
      githubLocalOnly: "Local repository \xB7 no remote",
      githubFolder: "Workspace repository: {path}",
      githubGitMissing: "Git is not installed or is not on PATH. Install Git, reload DSH and try again.",
      githubNotRepo: "This lesson workspace is not a Git repository. No .git was found at its root, so nothing can be committed, pushed or pulled here. Initialise or clone the deck repository outside this dialog, then reopen. Nothing was changed.",
      githubBranch: "Branch {branch}",
      githubUpstream: "Tracking {upstream}",
      githubAhead: "{count} ahead",
      githubBehind: "{count} behind",
      githubRemoteLocal: "Git remote (not GitHub)",
      githubOpenOnGithub: "Open on GitHub",
      githubChangedFilesLabel: "Uncommitted files",
      githubMoreChanges: "+{count} more",
      githubRepoName: "Repository name",
      githubVisibility: "Visibility",
      githubPrivate: "Private \u2014 only you",
      githubPublic: "Public \u2014 anyone",
      githubDescription: "Description (optional)",
      githubDescriptionPlaceholder: "What this plugin does",
      githubPublishHint: "Creates a separate repository under your GitHub account and pushes the first commit. It is not added to your deck home. Private is the safe default.",
      githubSignInToManage: "Sign in to GitHub to commit, push or pull the lesson repository.",
      githubPublishing: "Creating repository and pushing\u2026",
      githubPublish: "Publish plugin to GitHub",
      githubCommitMessage: "Commit message (optional)",
      githubCommitPlaceholder: "Describe this update; a sensible default is used if blank",
      githubPullHint: "Commit & push saves every non-ignored change in this workspace, then pushes to the tracked branch. Pull is fast-forward only and refuses uncommitted changes.",
      githubPushing: "Pushing\u2026",
      githubPull: "Pull",
      githubPulling: "Pulling\u2026",
      githubPushOnly: "Push",
      githubCommitPush: "Commit & push",
      githubFooter: "Sign-in is stored by Git Credential Manager. Git runs only inside the registered slide-deck workspace; generated exports ignored by .gitignore are not staged.",
      githubRemotes: "Remotes: {remotes}",
      githubNoWorkspace: "No registered lesson workspace is available. Open a deck workspace in DSH and reopen this dialog. Nothing was changed.",
      githubNoRemote: "This local repository has no remote yet. Add a GitHub remote (for example git remote add origin <url>) outside this dialog; nothing is published or initialised from here.",
      githubIncludeUntracked: "Include {count} new file(s) that are not tracked yet",
      githubUntrackedBadge: "New",
      githubUntrackedHint: "New files are not committed unless you confirm this. Generated exports ignored by .gitignore are never staged.",
      githubPushBlocked: "Pushing is not available for this repository state. Resolve the hint above or switch to a branch that can be pushed.",
      githubSaveBeforeSyncFailed: "Save the current deck before syncing. Resolve any save conflict and try again.",
      githubPullBlockedDirty: "Pull is unavailable while there are uncommitted changes, including new untracked files. Commit or set them aside first.",
      githubPullBlockedNoUpstream: "Pull is unavailable until this branch has an upstream. Push once to set one.",
      githubPullBlockedNoRemote: "Pull is unavailable because this repository has no remote.",
      githubPullBlockedDetached: "Pull is unavailable on a detached HEAD. Switch to a branch first.",
      githubPullBlockedUnborn: "Pull is unavailable until this repository has an initial commit.",
      githubPullBlockedOperation: "Finish the Git merge, rebase, cherry-pick, revert or bisect in progress before pulling.",
      githubPullBlockedDefault: "Pull is unavailable for the current repository state.",
      errNetwork: "Could not reach the Marp preview service.",
      errNotFound: "That deck no longer exists.",
      errOutsideWorkspace: "That file is outside the workspaces this plugin can preview.",
      errDeckTooLarge: "This deck is too large to preview or save safely.",
      errNotMarkdown: "Marp decks must be Markdown files.",
      errInvalidPath: "The deck path is not valid.",
      errSaveRequest: "The deck could not be saved. Reload the deck and try again.",
      errConflict: "The file changed on disk since it was opened.",
      errDeckExists: "A file already exists at that path. Choose another name.",
      errRenderGeneric: "Marp could not render this deck.",
      errTerminalUnavailable: "A terminal window could not be opened on this computer.",
      errUnknown: "Something went wrong. Please try again."
    };
    var zh = {
      panelTitle: "Marp \u9884\u89C8",
      sidebarTitle: "Marp \u9884\u89C8",
      openDeck: "\u6253\u5F00\u6F14\u793A\u6587\u7A3F",
      homeChooseTitle: "\u9009\u62E9\u6F14\u793A\u6587\u7A3F\u4E3B\u76EE\u5F55",
      homeChooseDescription: "Marp \u5B9E\u65F6\u9884\u89C8\u5728\u4E00\u4E2A\u5B58\u653E Marp Markdown \u6F14\u793A\u6587\u7A3F\u7684\u6587\u4EF6\u5939\u4E2D\u5DE5\u4F5C\u3002\u8BF7\u9009\u62E9\u4E00\u4E2A\u5DF2\u6DFB\u52A0\u5230 DSH \u7684\u6587\u4EF6\u5939\u3002\u5B83\u4F1A\u6210\u4E3A\u6B64\u9762\u677F\u7684\u4E3B\u76EE\u5F55\uFF1B\u4E0D\u4F1A\u590D\u5236\u6216\u521B\u5EFA\u4EFB\u4F55\u6587\u4EF6\u3002",
      homeChooseHint: "\u60F3\u4F7F\u7528\u5176\u4ED6\u6587\u4EF6\u5939\uFF1F\u8BF7\u5148\u5728 DSH \u7684\u201C\u5DE5\u4F5C\u533A\u201D\u4E2D\u6DFB\u52A0\u5B83\uFF0C\u7136\u540E\u5237\u65B0\u6B64\u5217\u8868\u3002",
      homeAvailableLabel: "DSH \u4E2D\u53EF\u7528\u7684\u6587\u4EF6\u5939",
      homeUseFolder: "\u4F7F\u7528\u6B64\u6587\u4EF6\u5939",
      homeCurrentBadge: "\u6B63\u5728\u4F7F\u7528",
      homeNoFolders: "\u6682\u65F6\u6CA1\u6709\u53EF\u7528\u7684\u6587\u4EF6\u5939\u3002",
      homeNoFoldersHint: "\u8BF7\u5728 DSH \u4E2D\u6253\u5F00\u201C\u5DE5\u4F5C\u533A\u201D\uFF0C\u6DFB\u52A0\u5B58\u653E Marp \u6F14\u793A\u6587\u7A3F\u7684\u6587\u4EF6\u5939\uFF0C\u7136\u540E\u5237\u65B0\u6B64\u5217\u8868\u3002",
      homeRefresh: "\u5237\u65B0\u6587\u4EF6\u5939",
      homeLoading: "\u6B63\u5728\u67E5\u627E\u6587\u4EF6\u5939\u2026",
      homeLoadFailed: "\u65E0\u6CD5\u52A0\u8F7D\u6587\u4EF6\u5939\uFF1A{message}",
      homePreviousMissing: "\u4E4B\u524D\u9009\u62E9\u7684\u4E3B\u76EE\u5F55\u5DF2\u4E0D\u53EF\u7528\u3002\u8BF7\u5728\u4E0B\u65B9\u9009\u62E9\u53E6\u4E00\u4E2A\u6587\u4EF6\u5939\u3002",
      homeSelectFailed: "\u65E0\u6CD5\u9009\u62E9\u8BE5\u4E3B\u76EE\u5F55\uFF1A{message}",
      homeSwitch: "\u5207\u6362\u4E3B\u76EE\u5F55",
      homeSwitchTitle: "\u5207\u6362\u4E3B\u76EE\u5F55",
      homeSwitchDescription: "\u5207\u6362\u5230\u53E6\u4E00\u4E2A\u6F14\u793A\u6587\u7A3F\u6587\u4EF6\u5939\u3002\u5F53\u524D\u6253\u5F00\u7684\u6F14\u793A\u6587\u7A3F\u4F1A\u5148\u4FDD\u5B58\uFF0C\u7136\u540E\u6B64\u9762\u677F\u4F1A\u5728\u65B0\u7684\u4E3B\u76EE\u5F55\u4E2D\u91CD\u65B0\u5F00\u59CB\u3002",
      homeSwitchNote: "\u4E4B\u524D\u4E3B\u76EE\u5F55\u4E2D\u7684\u6587\u4EF6\u4E0D\u4F1A\u88AB\u6539\u52A8\u3002",
      homeCurrentTitle: "\u5F53\u524D\u4E3B\u76EE\u5F55",
      homeCancel: "\u7559\u5728\u8FD9\u91CC",
      homeButtonTitle: "\u4E3B\u76EE\u5F55\uFF1A{workspace}\u3002\u70B9\u51FB\u5207\u6362\u3002",
      homeReadyTitle: "\u4E3B\u76EE\u5F55\u5DF2\u5C31\u7EEA",
      homeReadyDescription: "\u8BF7\u4ECE\u4E0B\u65B9\u9009\u62E9\u6B64\u6587\u4EF6\u5939\u4E2D\u7684\u4E00\u4E2A Marp \u6F14\u793A\u6587\u7A3F\u3002\u4E0D\u4F1A\u81EA\u52A8\u6253\u5F00\u4EFB\u4F55\u6587\u4EF6\u3002",
      homeBlankTitle: "\u7A7A\u767D\u4E3B\u76EE\u5F55\uFF0C\u968F\u65F6\u53EF\u4EE5\u5F00\u59CB",
      homeBlankDescription: "\u6B64\u6587\u4EF6\u5939\u4E2D\u8FD8\u6CA1\u6709 Marp \u6F14\u793A\u6587\u7A3F\u3002\u53EF\u4EE5\u6DFB\u52A0\u4E0B\u65B9\u7684\u5F15\u5BFC\u793A\u4F8B\uFF0C\u6216\u6253\u5F00\u201C\u65B0\u5EFA\u6F14\u793A\u6587\u7A3F\u201D\u8BA9\u7F16\u7801\u4EE3\u7406\u521B\u5EFA\u4F60\u7684\u7B2C\u4E00\u4EFD\u8BFE\u4EF6\u3002",
      exampleAdd: "\u6DFB\u52A0\u793A\u4F8B\u5BFC\u89C8\u6F14\u793A\u6587\u7A3F",
      exampleAdding: "\u6B63\u5728\u6DFB\u52A0\u793A\u4F8B\u5BFC\u89C8\u6F14\u793A\u6587\u7A3F\u2026",
      exampleAddHint: "\u53EF\u9009 \xB7 \u4F1A\u5728\u4F60\u7684\u4E3B\u76EE\u5F55\u4E2D\u521B\u5EFA plugin-tour/plugin-tour.md\uFF0C\u53EF\u968F\u65F6\u7F16\u8F91\u6216\u5220\u9664\u3002",
      exampleFailed: "\u65E0\u6CD5\u6DFB\u52A0\u793A\u4F8B\u6F14\u793A\u6587\u7A3F\uFF1A{message}",
      deckLibrary: "\u6F14\u793A\u6587\u7A3F\u5E93",
      otherDecks: "\u6240\u6709\u6F14\u793A\u6587\u7A3F",
      searchDecks: "\u641C\u7D22\u6F14\u793A\u6587\u7A3F",
      searchPlaceholder: "\u6309\u540D\u79F0\u3001\u8DEF\u5F84\u6216\u5DE5\u4F5C\u533A\u641C\u7D22",
      refreshDecks: "\u5237\u65B0\u6F14\u793A\u6587\u7A3F\u5217\u8868",
      noDecks: "\u6B64\u4E3B\u76EE\u5F55\u4E2D\u6CA1\u6709\u627E\u5230 Marp \u6F14\u793A\u6587\u7A3F\u3002",
      noDecksHint: "\u6DFB\u52A0\u4E00\u4E2A frontmatter \u542B marp: true \u7684 Markdown \u6F14\u793A\u6587\u7A3F\uFF0C\u6216\u5207\u6362\u5230\u53E6\u4E00\u4E2A\u4E3B\u76EE\u5F55\u3002",
      noSearchResults: "\u6CA1\u6709\u4E0E\u201C{query}\u201D\u5339\u914D\u7684\u6F14\u793A\u6587\u7A3F\u3002",
      clearSearch: "\u6E05\u9664\u641C\u7D22",
      loadingDecks: "\u6B63\u5728\u52A0\u8F7D\u6F14\u793A\u6587\u7A3F\u2026",
      loadingDeck: "\u6B63\u5728\u6253\u5F00\u6F14\u793A\u6587\u7A3F\u2026",
      renderingSlides: "\u6B63\u5728\u6E32\u67D3\u5E7B\u706F\u7247\u2026",
      updatingPreview: "\u6B63\u5728\u66F4\u65B0\u9884\u89C8\u2026",
      couldNotLoadDecks: "\u65E0\u6CD5\u52A0\u8F7D\u6F14\u793A\u6587\u7A3F",
      couldNotOpenDeck: "\u65E0\u6CD5\u6253\u5F00\u6F14\u793A\u6587\u7A3F",
      retry: "\u91CD\u8BD5",
      chooseAnotherDeck: "\u9009\u62E9\u5176\u4ED6\u6F14\u793A\u6587\u7A3F",
      source: "\u6E90\u7801",
      preview: "\u9884\u89C8",
      split: "\u5206\u680F",
      layout: "\u89C6\u56FE\u5E03\u5C40",
      lines: "{count} \u884C",
      slideCounter: "\u7B2C {current} / {total} \u5F20\u5E7B\u706F\u7247",
      slideJumpPrefix: "\u5E7B\u706F\u7247",
      slideJumpLabel: "\u8DF3\u5230\u5E7B\u706F\u7247",
      slideJumpHint: "\u8F93\u5165 1 \u5230 {total} \u4E4B\u95F4\u7684\u5E7B\u706F\u7247\u7F16\u53F7\uFF0C\u7136\u540E\u6309 Enter \u8DF3\u8F6C\u3002",
      previousSlide: "\u4E0A\u4E00\u5F20\u5E7B\u706F\u7247",
      nextSlide: "\u4E0B\u4E00\u5F20\u5E7B\u706F\u7247",
      followEdit: "\u8DDF\u968F\u7F16\u8F91",
      editSlide: "\u7F16\u8F91\u6B64\u9875",
      editSlideTooltip: "\u5C06 Markdown \u6E90\u7801\u4E2D\u7684\u5149\u6807\u79FB\u5230\u8FD9\u4E00\u9875",
      editorLabel: "\u6B64\u6F14\u793A\u6587\u7A3F\u7684 Markdown \u6E90\u7801",
      previewLabel: "\u6B64\u6F14\u793A\u6587\u7A3F\u7684\u5E7B\u706F\u7247\u9884\u89C8",
      saved: "\u5DF2\u4FDD\u5B58",
      saving: "\u6B63\u5728\u4FDD\u5B58\u2026",
      unsaved: "\u6709\u672A\u4FDD\u5B58\u7684\u66F4\u6539",
      saveFailed: "\u4FDD\u5B58\u5931\u8D25",
      save: "\u4FDD\u5B58",
      changedOnDiskTitle: "\u78C1\u76D8\u4E0A\u7684\u6587\u4EF6\u5DF2\u66F4\u6539",
      changedOnDiskBody: "\u4F60\u6709\u672A\u4FDD\u5B58\u7684\u7F16\u8F91\u65F6\uFF0C\u6B64\u6F14\u793A\u6587\u7A3F\u5728\u78C1\u76D8\u4E0A\u53D1\u751F\u4E86\u53D8\u5316\u3002",
      reloadFromDisk: "\u4ECE\u78C1\u76D8\u91CD\u65B0\u52A0\u8F7D",
      reloadWarning: "\u4F1A\u4E22\u5F03\u672C\u5730\u7F16\u8F91\u3002",
      confirmReload: "\u6B64\u64CD\u4F5C\u4F1A\u7528\u78C1\u76D8\u4E0A\u7684\u7248\u672C\u66FF\u6362\u4F60\u7684\u672C\u5730\u7F16\u8F91\u3002",
      discardAndReload: "\u4E22\u5F03\u7F16\u8F91\u5E76\u91CD\u65B0\u52A0\u8F7D",
      cancel: "\u53D6\u6D88",
      copyMyEdits: "\u590D\u5236\u6211\u7684\u7F16\u8F91",
      copiedEdits: "\u5DF2\u590D\u5236",
      copyFailed: "\u65E0\u6CD5\u590D\u5236\u5230\u526A\u8D34\u677F\u3002",
      draftFoundTitle: "\u5DF2\u6062\u590D\u672A\u4FDD\u5B58\u7684\u8349\u7A3F",
      draftFoundHint: "\u5173\u95ED\u9762\u677F\u524D\u66FE\u5728\u672C\u5730\u4FDD\u5B58\u4E86\u4E00\u4EFD\u672A\u4FDD\u5B58\u7684\u7F16\u8F91\u3002\u4F60\u53EF\u4EE5\u5C06\u5176\u6062\u590D\u5230\u7F16\u8F91\u5668\u3001\u590D\u5236\u5B83\uFF0C\u6216\u4E22\u5F03\u5B83\u3002",
      openDecksLabel: "\u5DF2\u6253\u5F00\u7684\u6F14\u793A\u6587\u7A3F",
      filesButton: "\u6587\u4EF6",
      openFiles: "\u6253\u5F00\u6587\u4EF6\u6811",
      closeFiles: "\u5173\u95ED\u6587\u4EF6\u6811",
      explorerTitle: "\u6587\u4EF6",
      explorerLabel: "\u4E3B\u76EE\u5F55\u6587\u4EF6",
      refreshFiles: "\u5237\u65B0\u6587\u4EF6",
      explorerTruncated: "\u6587\u4EF6\u5217\u8868\u8FC7\u5927\uFF0C\u53EA\u663E\u793A\u524D\u9762\u7684\u90E8\u5206\u3002",
      readingFolders: "\u6B63\u5728\u8BFB\u53D6\u6587\u4EF6\u2026",
      retryFolders: "\u91CD\u65B0\u8BFB\u53D6\u6587\u4EF6",
      noExplorerWorkspace: "\u5C1A\u672A\u9009\u62E9\u4E3B\u76EE\u5F55",
      explorerRootHint: "\u6B64\u5DE5\u4F5C\u533A\u7684\u5B8C\u6574\u9012\u5F52\u6587\u4EF6\u6811",
      fileNotMarkdown: "{name} \u4E0D\u662F Markdown \u6587\u4EF6\uFF0C\u65E0\u6CD5\u5728\u7F16\u8F91\u5668\u4E2D\u6253\u5F00\u3002",
      newDeck: "\u65B0\u5EFA\u6F14\u793A\u6587\u7A3F",
      newDeckTitle: "\u65B0\u5EFA\u6F14\u793A\u6587\u7A3F",
      newDeckAgentSubtitle: "\u5728 {workspace} \u4E2D\u63CF\u8FF0\u4F60\u60F3\u5236\u4F5C\u7684\u51E0\u5F20\u5E7B\u706F\u7247\u6216\u6574\u5957\u6F14\u793A\u6587\u7A3F\u3002\u4EE3\u7406\u4F1A\u4F9D\u636E AGENTS.md \u6307\u5BFC\uFF0C\u751F\u6210 Markdown \u5E7B\u706F\u7247\u6216\u5DE5\u4F5C\u8868 PDF\u3002\u65B0\u7684 .md \u6F14\u793A\u6587\u7A3F\u4F1A\u81EA\u52A8\u6253\u5F00\uFF1B\u5DE5\u4F5C\u8868\u4F1A\u5728\u7F16\u7801\u804A\u5929\u65C1\u663E\u793A PDF \u9884\u89C8\u3002\u53EA\u6253\u5F00\u8FD9\u4E2A\u7A97\u53E3\u4E0D\u4F1A\u521B\u5EFA\u6587\u4EF6\u3002",
      backToPreview: "\u8FD4\u56DE\u9884\u89C8",
      startingDeckAgent: "\u6B63\u5728\u542F\u52A8\u65B0\u7684\u7F16\u7801\u4EE3\u7406\u2026",
      agentWarming: "\u6B63\u5728\u9605\u8BFB AGENTS.md \u5E76\u51C6\u5907\u4EE3\u7406\u2026",
      agentPreparing: "\u6B63\u5728\u9605\u8BFB AGENTS.md\u2026",
      agentWarmupFailed: "\u4EE3\u7406\u672A\u80FD\u5B8C\u6210\u9605\u8BFB AGENTS.md\u3002",
      agentStarting: "\u6B63\u5728\u542F\u52A8\u6F14\u793A\u6587\u7A3F\u4EE3\u7406\u2026",
      agentIdle: "\u5C1A\u672A\u542F\u52A8",
      agentIdleTitle: "\u542F\u52A8\u6F14\u793A\u6587\u7A3F\u4EE3\u7406",
      agentIdleHint: "\u53EA\u6709\u5728\u60A8\u9700\u8981\u65F6\u624D\u4F1A\u521B\u5EFA\u6807\u51C6\u6A21\u5F0F\u7684 DSH \u804A\u5929\u3002\u53D1\u9001\u6D88\u606F\u524D\u4E0D\u4F1A\u8FD0\u884C\u6A21\u578B\u8F6E\u6B21\u3002",
      agentIdlePlaceholder: "\u8BF7\u5148\u542F\u52A8\u6F14\u793A\u6587\u7A3F\u4EE3\u7406\u2026",
      startDeckChat: "\u542F\u52A8\u6F14\u793A\u6587\u7A3F\u804A\u5929",
      startDeckAgent: "\u542F\u52A8\u7F16\u7801\u4EE3\u7406",
      newDeckAgentIdleHint: "\u5728\u60A8\u542F\u52A8\u4E4B\u524D\u4E0D\u4F1A\u8FD0\u884C\u4EFB\u4F55\u5185\u5BB9\u3002\u4F1A\u6253\u5F00\u6807\u51C6\u6A21\u5F0F\u7684\u804A\u5929\uFF1B\u53D1\u9001\u6D88\u606F\u524D\u4E0D\u4F1A\u8FD0\u884C\u6A21\u578B\u8F6E\u6B21\u3002",
      agentPreRead: "\u9884\u8BFB\u6307\u5BFC\u6587\u4EF6",
      agentPreReadHint: "\u53EF\u9009\uFF1A\u9996\u6B21\u9884\u8BFB\u804A\u5929\u4F1A\u4E3A\u6BCF\u4E2A\u5DE5\u4F5C\u533A\u51C6\u5907\u4E00\u4EFD\u6307\u5BFC\u4E0A\u4E0B\u6587\uFF1B\u4E4B\u540E\u7684\u6F14\u793A\u6587\u7A3F\u804A\u5929\u548C\u201C\u65B0\u5EFA\u6F14\u793A\u6587\u7A3F\u201D\u7A97\u53E3\u53EA\u7EE7\u627F\u8FD9\u4EFD\u9605\u8BFB\u5185\u5BB9\uFF0C\u4E0D\u4F1A\u5E26\u4E0A\u4E4B\u524D\u7684\u804A\u5929\u8BB0\u5F55\u3002\u51C6\u5907\u5B8C\u6210\u540E\u8F93\u5165\u6846\u89E3\u9501\u3002",
      agentMode: "\u6A21\u5F0F\uFF1A{mode}",
      agentModeTitle: "\u6B64\u5BF9\u8BDD\u4F7F\u7528\u7684\u4EE3\u7406\u9884\u8BBE",
      agentModeNoFileTools: "\u6B64\u6A21\u5F0F\u6CA1\u6709\u6587\u4EF6\u7F16\u8F91\u5DE5\u5177\u3002",
      guidanceChecking: "\u6B63\u5728\u68C0\u67E5\u6307\u5BFC\u6587\u4EF6\u2026",
      guidanceMissing: "\u672A\u627E\u5230 AGENTS.md",
      guidanceUnavailable: "\u65E0\u6CD5\u8BFB\u53D6\u6307\u5BFC\u6587\u4EF6",
      guidanceRoot: "\u9879\u76EE\u6839\u76EE\u5F55",
      guidanceDelivery: "\u652F\u6301\u7684\u6A21\u5F0F\u4F1A\u5728\u9996\u6B21\u8BF7\u6C42\u4E2D\u52A0\u5165\u8FD9\u4E9B\u6587\u4EF6\u3002",
      guidanceModeMissing: "\u6B64\u6A21\u5F0F\u4E0D\u4F1A\u52A0\u8F7D\u5DE5\u4F5C\u533A\u6307\u5BFC\u6587\u4EF6\u3002",
      guidanceStale: "\u6B64\u804A\u5929\u5F00\u59CB\u540E\u6307\u5BFC\u6587\u4EF6\u5DF2\u66F4\u6539\u3002",
      freshChat: "\u65B0\u5EFA\u804A\u5929",
      referenceDeck: "\u628A\u6F14\u793A\u6587\u7A3F\u52A0\u5165\u63D0\u793A",
      referenceDeckTitle: "\u5C06\u6F14\u793A\u6587\u7A3F\u8DEF\u5F84\u4F5C\u4E3A\u666E\u901A\u53EF\u7F16\u8F91\u6587\u672C\u52A0\u5165\u8F93\u5165\u6846\u8349\u7A3F\u3002",
      referenceDeckFailed: "\u65E0\u6CD5\u628A\u6F14\u793A\u6587\u7A3F\u8DEF\u5F84\u52A0\u5165\u8349\u7A3F\u3002",
      checksHeading: "\u6F14\u793A\u6587\u7A3F\u68C0\u67E5",
      checksRun: "\u8FD0\u884C\u68C0\u67E5",
      checksRunning: "\u6B63\u5728\u8FD0\u884C\u68C0\u67E5\u2026",
      checksPassed: "\u6240\u6709\u68C0\u67E5\u5747\u5DF2\u901A\u8FC7",
      checksFailed: "{count} \u9879\u5931\u8D25",
      checksError: "\u65E0\u6CD5\u8FD0\u884C\u68C0\u67E5\uFF1A{message}",
      checkPassed: "\u901A\u8FC7",
      checkFailed: "\u5931\u8D25",
      checkTimedOut: "\u8D85\u65F6",
      checksOutput: "\u8F93\u51FA",
      loadingAgent: "\u6B63\u5728\u52A0\u8F7D\u2026",
      newDeckAgentStartFailed: "\u65E0\u6CD5\u542F\u52A8\u6F14\u793A\u6587\u7A3F\u4EE3\u7406\uFF1A{message}",
      newDeckAgentUnavailable: "\u6B64\u5BA2\u6237\u7AEF\u4E2D\u65E0\u6CD5\u4F7F\u7528\u6807\u51C6 DSH \u5BF9\u8BDD\u754C\u9762\u3002",
      newDeckCreatedTitle: "\u4EE3\u7406\u5DF2\u521B\u5EFA\u6F14\u793A\u6587\u7A3F",
      openCreatedDeck: "\u6253\u5F00\u6F14\u793A\u6587\u7A3F",
      worksheetPreview: "\u5DE5\u4F5C\u8868 PDF \u9884\u89C8",
      worksheetPreviewHint: "\u4EC5\u663E\u793A PDF \xB7 \u4E0D\u663E\u793A\u6E90\u4EE3\u7801\u3002\u4EE3\u7406\u66F4\u65B0\u5DE5\u4F5C\u8868\u540E\u9884\u89C8\u4F1A\u81EA\u52A8\u5237\u65B0\u3002",
      terminalButton: "\u7EC8\u7AEF",
      openTerminal: "\u5728\u6B64\u6F14\u793A\u6587\u7A3F\u6240\u5728\u6587\u4EF6\u5939\u4E2D\u6253\u5F00\u7EC8\u7AEF",
      openingTerminal: "\u6B63\u5728\u6253\u5F00\u7EC8\u7AEF\u2026",
      terminalFailed: "\u65E0\u6CD5\u6253\u5F00\u7EC8\u7AEF",
      closeDeckTab: "\u5173\u95ED {name}",
      slideShort: "{current}/{total}",
      draftLabel: "\u8349\u7A3F",
      draftLabelHint: "\u5C1A\u672A\u4FDD\u5B58\u5230\u78C1\u76D8\u7684\u672C\u5730\u7F16\u8F91",
      darkCode: "\u4F7F\u7528 VS Code Dark+ \u4EE3\u7801\u914D\u8272",
      lightCode: "\u4F7F\u7528 VS Code Light+ \u4EE3\u7801\u914D\u8272",
      restoreDraft: "\u6062\u590D\u8349\u7A3F",
      discardDraft: "\u4E22\u5F03\u8349\u7A3F",
      reloadFailed: "\u65E0\u6CD5\u4ECE\u78C1\u76D8\u91CD\u65B0\u52A0\u8F7D",
      updatedFromDisk: "\u6F14\u793A\u6587\u7A3F\u5DF2\u4ECE\u78C1\u76D8\u66F4\u65B0",
      previewFailed: "\u9884\u89C8\u5931\u8D25",
      renderErrorHint: "\u4ECD\u663E\u793A\u4E0A\u4E00\u6B21\u9884\u89C8\u3002\u4FEE\u6B63 Markdown \u540E\u4F1A\u81EA\u52A8\u66F4\u65B0\u3002",
      renderErrorInitial: "\u6682\u65F6\u65E0\u6CD5\u6E32\u67D3\u6B64\u6F14\u793A\u6587\u7A3F\u3002\u4FEE\u6B63 Markdown \u540E\u4F1A\u81EA\u52A8\u66F4\u65B0\u3002",
      noDeckTitle: "\u6253\u5F00\u6F14\u793A\u6587\u7A3F",
      noDeckDescription: "\u4ECE\u5DE5\u4F5C\u533A\u4E2D\u9009\u62E9\u4E00\u4E2A Marp \u6F14\u793A\u6587\u7A3F\u3002\u9884\u89C8\u4F1A\u8DDF\u968F\u4F60\u6B63\u5728\u7F16\u8F91\u7684\u5E7B\u706F\u7247\uFF0C\u5E76\u8BB0\u4F4F\u4E0A\u6B21\u79BB\u5F00\u7684\u4F4D\u7F6E\u3002",
      deckCount: "{count} \u4E2A\u6F14\u793A\u6587\u7A3F",
      closeNotice: "\u5173\u95ED",
      closeLibrary: "\u5173\u95ED\u6F14\u793A\u6587\u7A3F\u5E93",
      saveErrorHint: "\u4F60\u7684\u66F4\u6539\u4ECD\u5728\u7F16\u8F91\u5668\u4E2D\u3002\u8BF7\u68C0\u67E5\u78C1\u76D8\u540E\u518D\u6B21\u4FDD\u5B58\u3002",
      saveBeforeSwitchFailed: "\u65E0\u6CD5\u4FDD\u5B58\u4F60\u7684\u7F16\u8F91\uFF0C\u56E0\u6B64\u6CA1\u6709\u5207\u6362\u6F14\u793A\u6587\u7A3F\u3002",
      conflictBeforeSwitch: "\u6B64\u6F14\u793A\u6587\u7A3F\u5728\u78C1\u76D8\u4E0A\u53D1\u751F\u4E86\u53D8\u5316\u3002\u5207\u6362\u524D\u8BF7\u5148\u590D\u5236\u6216\u91CD\u65B0\u52A0\u8F7D\u4F60\u7684\u7F16\u8F91\u3002",
      exportButton: "\u5BFC\u51FA",
      exportingButton: "\u6B63\u5728\u5BFC\u51FA\u2026",
      exportHtmlDefault: "\u5BFC\u51FA HTML\uFF08\u9ED8\u8BA4\uFF09",
      exportHtmlDefaultHint: "\u5C06\u6B64\u6F14\u793A\u6587\u7A3F\u5BFC\u51FA\u4E3A HTML \u7F51\u9875\u6F14\u793A\uFF08\u9ED8\u8BA4\uFF09\u5E76\u5728 Chrome \u4E2D\u6253\u5F00\u3002\u4F7F\u7528\u7BAD\u5934\u53EF\u9009\u62E9 PowerPoint \u6216 PDF\u3002",
      exportOptionsLabel: "\u9009\u62E9\u5BFC\u51FA\u683C\u5F0F",
      exportMenuLabel: "\u5BFC\u51FA\u683C\u5F0F",
      exportHtmlOption: "HTML \u6F14\u793A",
      exportHtmlOptionHint: "\u5E26 Marp \u64AD\u653E\u5668\u7684\u7F51\u9875\uFF0C\u4FDD\u5B58\u5728\u6F14\u793A\u6587\u7A3F\u65C1\u3002",
      exportPptxOption: "PowerPoint \u6F14\u793A",
      exportPptxOptionHint: "PowerPoint (.pptx) \u5E7B\u706F\u7247\uFF0C\u4FDD\u5B58\u5728\u6F14\u793A\u6587\u7A3F\u65C1\u3002",
      exportPdfOption: "PDF \u6587\u6863",
      exportPdfOptionHint: "\u56FA\u5B9A\u7248\u5F0F PDF\uFF0C\u4FDD\u5B58\u5728\u6F14\u793A\u6587\u7A3F\u65C1\uFF0C\u5E76\u7528\u9ED8\u8BA4\u67E5\u770B\u5668\u6253\u5F00\u3002",
      exportDefaultBadge: "\u9ED8\u8BA4",
      exportingHtml: "\u6B63\u5728\u5BFC\u51FA HTML\u2026",
      exportingPptx: "\u6B63\u5728\u751F\u6210 PowerPoint (.pptx)\u2026",
      exportingPdf: "\u6B63\u5728\u751F\u6210 PDF\u2026",
      exportWorkingHtmlHint: "Marp \u6B63\u5728\u8F6C\u6362\u5F53\u524D\u7F16\u8F91\u5668\u5185\u5BB9\uFF0CHTML \u6587\u4EF6\u5C06\u51FA\u73B0\u5728\u6F14\u793A\u6587\u7A3F\u65C1\u3002",
      exportWorkingPptxHint: "Marp \u6B63\u5728\u7528\u65E0\u5934 Chrome \u6E32\u67D3\u6BCF\u4E00\u9875\u5E7B\u706F\u7247\uFF0CPowerPoint \u5BFC\u51FA\u53EF\u80FD\u9700\u8981\u51E0\u79D2\u949F\u3002",
      exportWorkingPdfHint: "Marp \u6B63\u5728\u7528\u65E0\u5934 Chrome \u6E32\u67D3\u6BCF\u4E00\u9875\u5E7B\u706F\u7247\uFF0CPDF \u5BFC\u51FA\u53EF\u80FD\u9700\u8981\u51E0\u79D2\u949F\u3002",
      exportSuccessTitle: "\u5DF2\u5C06 {fileName} \u5BFC\u51FA\u4E3A {format}",
      exportSavedTo: "\u5DF2\u4FDD\u5B58\u5230 {path}\u3002",
      exportReplaced: "\u5DF2\u66FF\u6362\u4E4B\u524D\u7684\u7248\u672C\u3002",
      exportOpenedIn: "\u5DF2\u5728 {application} \u4E2D\u6253\u5F00\u3002",
      exportOpenFailed: "\u65E0\u6CD5\u81EA\u52A8\u6253\u5F00\uFF1A{message}",
      exportFailedTitle: "\u5BFC\u51FA\u5931\u8D25",
      githubOpenButtonTitle: "GitHub \u767B\u5F55\u4E0E\u5E7B\u706F\u7247\u4ED3\u5E93\u540C\u6B65",
      githubButton: "GitHub",
      githubTitle: "GitHub \u540C\u6B65",
      githubSubtitle: "\u767B\u5F55\u4E00\u6B21\u540E\uFF0C\u5373\u53EF\u63D0\u4EA4\u3001\u63A8\u9001\u548C\u62C9\u53D6\u4FDD\u5B58\u8BFE\u4EF6\u7684\u8BFE\u7A0B\u5DE5\u4F5C\u533A\u4ED3\u5E93\u3002\u6B64\u63D2\u4EF6\u81EA\u8EAB\u7684 Git \u4ED3\u5E93\u4E0D\u5728\u6B64\u7BA1\u7406\u3002",
      githubClose: "\u5173\u95ED GitHub \u540C\u6B65",
      githubLoading: "\u6B63\u5728\u68C0\u67E5 GitHub \u767B\u5F55\u4E0E\u8BFE\u7A0B\u4ED3\u5E93\u72B6\u6001\u2026",
      githubRepoNameRequired: "\u8BF7\u8F93\u5165 GitHub \u4ED3\u5E93\u540D\u79F0\u3002",
      githubLoginSuccess: "\u5DF2\u767B\u5F55 GitHub\uFF1A{login}\u3002",
      githubPublishDone: "\u5DF2\u53D1\u5E03\u5230 {url}\u3002\u6B64\u63D2\u4EF6\u73B0\u5728\u62E5\u6709\u72EC\u7ACB\u4E8E\u6F14\u793A\u6587\u7A3F\u4E3B\u76EE\u5F55\u7684\u4ED3\u5E93\u3002",
      githubPushedCommit: "\u5DF2\u63D0\u4EA4 {commit} \u5E76\u63A8\u9001\u5230 GitHub\u3002",
      githubPushedClean: "\u6240\u6709\u66F4\u6539\u5747\u5DF2\u63D0\u4EA4\uFF1B\u5DF2\u63A8\u9001\u5230 GitHub\u3002",
      githubPulled: "\u5DF2\u5C06\u6700\u65B0\u66F4\u6539\u62C9\u53D6\u5230\u8BFE\u7A0B\u5DE5\u4F5C\u533A\u3002",
      githubStatusFailed: "\u65E0\u6CD5\u83B7\u53D6 GitHub \u540C\u6B65\u72B6\u6001\u3002",
      githubStatusFailedHint: "\u8BF7\u91CD\u65B0\u52A0\u8F7D DSH\uFF0C\u6216\u5173\u95ED\u540E\u91CD\u65B0\u6253\u5F00\u6B64\u9762\u677F\u3002",
      githubAccountLabel: "GitHub \u8D26\u6237",
      githubSignedOut: "\u5C1A\u672A\u767B\u5F55 GitHub",
      githubSignedOutHint: "\u901A\u8FC7 Git Credential Manager \u5728\u6D4F\u89C8\u5668\u4E2D\u767B\u5F55\u3002\u4EE4\u724C\u4FDD\u5B58\u5728\u64CD\u4F5C\u7CFB\u7EDF\u7684\u51ED\u636E\u4FDD\u7BA1\u5E93\u4E2D\uFF0C\u6B64\u9875\u9762\u53EA\u4F1A\u6536\u5230\u8D26\u6237\u540D\u79F0\u548C\u4ED3\u5E93\u72B6\u6001\u3002",
      githubConnected: "\u5DF2\u8FDE\u63A5",
      githubSigningIn: "\u6B63\u5728\u6253\u5F00\u6D4F\u89C8\u5668\u767B\u5F55\u2026",
      githubSignInAgain: "\u91CD\u65B0\u767B\u5F55",
      githubGcmMissing: "\u672A\u627E\u5230 Git Credential Manager\u3002\u8BF7\u5B89\u88C5 Git for Windows\uFF08\u5185\u542B GCM\uFF09\u6216 Git Credential Manager\uFF0C\u7136\u540E\u91CD\u65B0\u6253\u5F00\u6B64\u9762\u677F\u3002",
      githubSignIn: "\u767B\u5F55 GitHub",
      githubWaitingBrowser: "\u8BF7\u5728\u5DF2\u6253\u5F00\u7684\u6D4F\u89C8\u5668\u7A97\u53E3\u4E2D\u5B8C\u6210 GitHub \u6388\u6743\u3002",
      githubWaitingHint: "\u8FD4\u56DE\u540E\u6B64\u9762\u677F\u4F1A\u81EA\u52A8\u66F4\u65B0\u3002\u5982\u679C\u6CA1\u6709\u6253\u5F00\u6D4F\u89C8\u5668\uFF0C\u8BF7\u53D6\u6D88\u540E\u91CD\u8BD5\u3002",
      githubCancellingSignIn: "\u6B63\u5728\u53D6\u6D88\u2026",
      githubCancelSignIn: "\u53D6\u6D88\u767B\u5F55",
      githubAccountNote: "\u4EE4\u724C\u4ECE Git Credential Manager \u8BFB\u53D6\u5E76\u76F4\u63A5\u4EA4\u7ED9 Git\uFF0C\u7EDD\u4E0D\u4F1A\u4F20\u5230\u6B64\u9875\u9762\u6216\u5199\u5165\u63D2\u4EF6\u6587\u4EF6\u3002",
      githubRepoSection: "\u8BFE\u7A0B\u5DE5\u4F5C\u533A\u4ED3\u5E93",
      githubRepoHint: "\u6B64\u5904\u7BA1\u7406\u5F53\u524D\u6F14\u793A\u6587\u7A3F\u6240\u5728\u7684\u5DE5\u4F5C\u533A\u2014\u2014\u5373\u8BFE\u7A0B\u8BFE\u4EF6\uFF0C\u800C\u4E0D\u662F\u63D2\u4EF6\u6E90\u7801\u6587\u4EF6\u5939\u3002\u66F4\u6539\u4EC5\u9650\u6B64\u5DF2\u6CE8\u518C\u4ED3\u5E93\u3002",
      githubClean: "\u5DE5\u4F5C\u533A\u5E72\u51C0",
      githubChanged: "\u672A\u63D0\u4EA4\u7684\u66F4\u6539\uFF1A{count}",
      githubLocalOnly: "\u672C\u5730\u4ED3\u5E93 \xB7 \u5C1A\u65E0\u8FDC\u7A0B",
      githubFolder: "\u5DE5\u4F5C\u533A\u4ED3\u5E93\uFF1A{path}",
      githubGitMissing: "\u672A\u5B89\u88C5 Git \u6216 Git \u4E0D\u5728 PATH \u4E2D\u3002\u8BF7\u5B89\u88C5 Git\uFF0C\u91CD\u65B0\u52A0\u8F7D DSH \u540E\u518D\u8BD5\u3002",
      githubNotRepo: "\u6B64\u8BFE\u7A0B\u5DE5\u4F5C\u533A\u4E0D\u662F Git \u4ED3\u5E93\u3002\u6839\u76EE\u5F55\u6CA1\u6709\u627E\u5230 .git\uFF0C\u56E0\u6B64\u65E0\u6CD5\u5728\u6B64\u63D0\u4EA4\u3001\u63A8\u9001\u6216\u62C9\u53D6\u3002\u8BF7\u5728\u6B64\u5BF9\u8BDD\u6846\u4E4B\u5916\u521D\u59CB\u5316\u6216\u514B\u9686\u8BFE\u4EF6\u4ED3\u5E93\uFF0C\u7136\u540E\u91CD\u65B0\u6253\u5F00\u3002\u6B64\u5904\u6CA1\u6709\u66F4\u6539\u4EFB\u4F55\u5185\u5BB9\u3002",
      githubBranch: "\u5206\u652F {branch}",
      githubUpstream: "\u8DDF\u8E2A {upstream}",
      githubAhead: "\u9886\u5148 {count}",
      githubBehind: "\u843D\u540E {count}",
      githubRemoteLocal: "Git \u8FDC\u7A0B\uFF08\u975E GitHub\uFF09",
      githubOpenOnGithub: "\u5728 GitHub \u6253\u5F00",
      githubChangedFilesLabel: "\u672A\u63D0\u4EA4\u7684\u6587\u4EF6",
      githubMoreChanges: "\u53E6\u6709 {count} \u4E2A",
      githubRepoName: "\u4ED3\u5E93\u540D\u79F0",
      githubVisibility: "\u53EF\u89C1\u6027",
      githubPrivate: "\u79C1\u6709 \u2014 \u4EC5\u81EA\u5DF1\u53EF\u89C1",
      githubPublic: "\u516C\u5F00 \u2014 \u4EFB\u4F55\u4EBA\u53EF\u89C1",
      githubDescription: "\u63CF\u8FF0\uFF08\u53EF\u9009\uFF09",
      githubDescriptionPlaceholder: "\u6B64\u63D2\u4EF6\u7684\u7528\u9014",
      githubPublishHint: "\u5728\u4F60\u7684 GitHub \u8D26\u6237\u4E0B\u521B\u5EFA\u4E00\u4E2A\u4E0E\u6F14\u793A\u6587\u7A3F\u4E3B\u76EE\u5F55\u5206\u5F00\u7684\u4ED3\u5E93\u5E76\u63A8\u9001\u9996\u4E2A\u63D0\u4EA4\uFF0C\u4E0D\u4F1A\u6DFB\u52A0\u5230\u4E3B\u76EE\u5F55\u3002\u9ED8\u8BA4\u79C1\u6709\u66F4\u5B89\u5168\u3002",
      githubSignInToManage: "\u8BF7\u5148\u767B\u5F55 GitHub\uFF0C\u518D\u63D0\u4EA4\u3001\u63A8\u9001\u6216\u62C9\u53D6\u8BFE\u7A0B\u4ED3\u5E93\u3002",
      githubPublishing: "\u6B63\u5728\u521B\u5EFA\u4ED3\u5E93\u5E76\u63A8\u9001\u2026",
      githubPublish: "\u5C06\u63D2\u4EF6\u53D1\u5E03\u5230 GitHub",
      githubCommitMessage: "\u63D0\u4EA4\u8BF4\u660E\uFF08\u53EF\u9009\uFF09",
      githubCommitPlaceholder: "\u63CF\u8FF0\u672C\u6B21\u66F4\u65B0\uFF1B\u7559\u7A7A\u5C06\u4F7F\u7528\u9ED8\u8BA4\u8BF4\u660E",
      githubPullHint: "\u201C\u63D0\u4EA4\u5E76\u63A8\u9001\u201D\u4F1A\u4FDD\u5B58\u6B64\u5DE5\u4F5C\u533A\u4E2D\u6240\u6709\u672A\u88AB\u5FFD\u7565\u7684\u66F4\u6539\uFF0C\u7136\u540E\u63A8\u9001\u5230\u8DDF\u8E2A\u5206\u652F\uFF1B\u201C\u62C9\u53D6\u201D\u4EC5\u5141\u8BB8\u5FEB\u8FDB\uFF0C\u9047\u5230\u672A\u63D0\u4EA4\u66F4\u6539\u65F6\u4F1A\u62D2\u7EDD\u6267\u884C\u3002",
      githubPushing: "\u6B63\u5728\u63A8\u9001\u2026",
      githubPull: "\u62C9\u53D6",
      githubPulling: "\u6B63\u5728\u62C9\u53D6\u2026",
      githubPushOnly: "\u63A8\u9001",
      githubCommitPush: "\u63D0\u4EA4\u5E76\u63A8\u9001",
      githubFooter: "\u767B\u5F55\u51ED\u636E\u7531 Git Credential Manager \u4FDD\u5B58\u3002Git \u4EC5\u5728\u5DF2\u6CE8\u518C\u7684\u5E7B\u706F\u7247\u5DE5\u4F5C\u533A\u5185\u8FD0\u884C\uFF1B\u88AB .gitignore \u5FFD\u7565\u7684\u751F\u6210\u5BFC\u51FA\u6587\u4EF6\u4E0D\u4F1A\u88AB\u6682\u5B58\u3002",
      githubRemotes: "\u8FDC\u7A0B\uFF1A{remotes}",
      githubNoWorkspace: "\u6CA1\u6709\u53EF\u7528\u7684\u5DF2\u6CE8\u518C\u8BFE\u7A0B\u5DE5\u4F5C\u533A\u3002\u8BF7\u5728 DSH \u4E2D\u6253\u5F00\u8BFE\u4EF6\u5DE5\u4F5C\u533A\uFF0C\u7136\u540E\u91CD\u65B0\u6253\u5F00\u6B64\u5BF9\u8BDD\u6846\u3002\u6B64\u5904\u6CA1\u6709\u66F4\u6539\u4EFB\u4F55\u5185\u5BB9\u3002",
      githubNoRemote: "\u6B64\u672C\u5730\u4ED3\u5E93\u5C1A\u65E0\u8FDC\u7A0B\u3002\u8BF7\u5728\u6B64\u5BF9\u8BDD\u6846\u4E4B\u5916\u6DFB\u52A0 GitHub \u8FDC\u7A0B\uFF08\u4F8B\u5982 git remote add origin <url>\uFF09\uFF1B\u6B64\u5904\u4E0D\u4F1A\u53D1\u5E03\u6216\u521D\u59CB\u5316\u4ED3\u5E93\u3002",
      githubIncludeUntracked: "\u5305\u542B {count} \u4E2A\u5C1A\u672A\u8DDF\u8E2A\u7684\u65B0\u6587\u4EF6",
      githubUntrackedBadge: "\u65B0\u6587\u4EF6",
      githubUntrackedHint: "\u9664\u975E\u4F60\u786E\u8BA4\u6B64\u9879\uFF0C\u5426\u5219\u4E0D\u4F1A\u63D0\u4EA4\u65B0\u6587\u4EF6\u3002\u88AB .gitignore \u5FFD\u7565\u7684\u751F\u6210\u5BFC\u51FA\u6587\u4EF6\u7EDD\u4E0D\u4F1A\u88AB\u6682\u5B58\u3002",
      githubPushBlocked: "\u5F53\u524D\u4ED3\u5E93\u72B6\u6001\u65E0\u6CD5\u63A8\u9001\u3002\u8BF7\u5148\u89E3\u51B3\u4E0A\u65B9\u63D0\u793A\uFF0C\u6216\u5207\u6362\u5230\u53EF\u63A8\u9001\u7684\u5206\u652F\u3002",
      githubSaveBeforeSyncFailed: "\u540C\u6B65\u524D\u8BF7\u5148\u4FDD\u5B58\u5F53\u524D\u6F14\u793A\u6587\u7A3F\u3002\u8BF7\u89E3\u51B3\u4FDD\u5B58\u51B2\u7A81\u540E\u518D\u8BD5\u3002",
      githubPullBlockedDirty: "\u5B58\u5728\u672A\u63D0\u4EA4\u66F4\u6539\uFF08\u5305\u62EC\u65B0\u7684\u672A\u8DDF\u8E2A\u6587\u4EF6\uFF09\u65F6\u65E0\u6CD5\u62C9\u53D6\u3002\u8BF7\u5148\u63D0\u4EA4\u6216\u5C06\u8FD9\u4E9B\u66F4\u6539\u53E6\u884C\u4FDD\u5B58\u3002",
      githubPullBlockedNoUpstream: "\u6B64\u5206\u652F\u5C1A\u65E0\u4E0A\u6E38\uFF0C\u65E0\u6CD5\u62C9\u53D6\u3002\u8BF7\u5148\u63A8\u9001\u4E00\u6B21\u4EE5\u8BBE\u7F6E\u4E0A\u6E38\u3002",
      githubPullBlockedNoRemote: "\u6B64\u4ED3\u5E93\u6CA1\u6709\u8FDC\u7A0B\uFF0C\u65E0\u6CD5\u62C9\u53D6\u3002",
      githubPullBlockedDetached: "\u5206\u79BB\u7684 HEAD \u72B6\u6001\u65E0\u6CD5\u62C9\u53D6\u3002\u8BF7\u5148\u5207\u6362\u5230\u5206\u652F\u3002",
      githubPullBlockedUnborn: "\u6B64\u4ED3\u5E93\u5C1A\u65E0\u9996\u4E2A\u63D0\u4EA4\uFF0C\u65E0\u6CD5\u62C9\u53D6\u3002",
      githubPullBlockedOperation: "\u8BF7\u5148\u5B8C\u6210\u6B63\u5728\u8FDB\u884C\u7684 Git \u5408\u5E76\u3001\u53D8\u57FA\u3001\u62E3\u9009\u3001\u8FD8\u539F\u6216\u4E8C\u5206\u64CD\u4F5C\uFF0C\u518D\u62C9\u53D6\u3002",
      githubPullBlockedDefault: "\u5F53\u524D\u4ED3\u5E93\u72B6\u6001\u65E0\u6CD5\u62C9\u53D6\u3002",
      errNetwork: "\u65E0\u6CD5\u8FDE\u63A5\u5230 Marp \u9884\u89C8\u670D\u52A1\u3002",
      errNotFound: "\u8BE5\u6F14\u793A\u6587\u7A3F\u5DF2\u4E0D\u5B58\u5728\u3002",
      errOutsideWorkspace: "\u8BE5\u6587\u4EF6\u4E0D\u5728\u6B64\u63D2\u4EF6\u53EF\u4EE5\u9884\u89C8\u7684\u5DE5\u4F5C\u533A\u5185\u3002",
      errDeckTooLarge: "\u6B64\u6F14\u793A\u6587\u7A3F\u8FC7\u5927\uFF0C\u65E0\u6CD5\u5B89\u5168\u9884\u89C8\u6216\u4FDD\u5B58\u3002",
      errNotMarkdown: "Marp \u6F14\u793A\u6587\u7A3F\u5FC5\u987B\u662F Markdown \u6587\u4EF6\u3002",
      errInvalidPath: "\u6F14\u793A\u6587\u7A3F\u8DEF\u5F84\u65E0\u6548\u3002",
      errSaveRequest: "\u65E0\u6CD5\u4FDD\u5B58\u6B64\u6F14\u793A\u6587\u7A3F\u3002\u8BF7\u91CD\u65B0\u52A0\u8F7D\u540E\u518D\u8BD5\u3002",
      errConflict: "\u6587\u4EF6\u81EA\u6253\u5F00\u540E\u5DF2\u5728\u78C1\u76D8\u4E0A\u53D1\u751F\u53D8\u5316\u3002",
      errDeckExists: "\u8BE5\u8DEF\u5F84\u5DF2\u6709\u6587\u4EF6\u3002\u8BF7\u6362\u4E00\u4E2A\u540D\u79F0\u3002",
      errRenderGeneric: "Marp \u65E0\u6CD5\u6E32\u67D3\u6B64\u6F14\u793A\u6587\u7A3F\u3002",
      errTerminalUnavailable: "\u65E0\u6CD5\u5728\u6B64\u8BA1\u7B97\u673A\u4E0A\u6253\u5F00\u7EC8\u7AEF\u7A97\u53E3\u3002",
      errUnknown: "\u64CD\u4F5C\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002"
    };

    // src/styles.js
    var styles = `
    .mp-root {
      position: relative;
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
      overflow: hidden;
      background: var(--dsw-alias-bg-base);
      color: var(--dsw-alias-label-primary);
      font-family: inherit;
      container-type: inline-size;
    }
        .mp-root *, .mp-root *::before, .mp-root *::after { box-sizing: border-box; }
    /* Zero-specificity resets: component classes below must be able to set their
       own font/colour without a higher-specificity reset overriding them. */
    .mp-root :where(button, input, textarea) { font: inherit; }
    .mp-root :where(button) { color: inherit; }
    .mp-root button:focus-visible, .mp-root input:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
    .mp-root button:disabled { cursor: not-allowed; }

    .mp-topbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
      row-gap: 6px;
      flex: 0 0 auto;
      min-height: 56px;
      padding: 10px 18px;
      border-bottom: 1px solid var(--dsw-alias-border-l1);
      background: var(--dsw-alias-bg-base);
    }
    html[data-platform='darwin'] .mp-topbar {
      min-height: calc(56px + var(--dsh-frame-top-clearance, 0px));
      padding-top: calc(10px + var(--dsh-frame-top-clearance, 0px));
    }
    .mp-brand { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; min-width: 0; }
    .mp-brand-mark {
      display: grid;
      place-items: center;
      width: 28px;
      height: 28px;
      flex: 0 0 auto;
      border-radius: 8px;
      color: var(--dsw-alias-brand-primary);
      background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
    }
    .mp-brand-title { font-size: 13px; font-weight: 600; white-space: nowrap; }
    .mp-vsep { width: 1px; height: 22px; flex: 0 0 auto; background: var(--dsw-alias-border-l1); }
    .mp-deck-button {
      display: flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
      max-width: 270px;
      padding: 6px 9px;
      border: 1px solid var(--dsw-alias-border-l1);
      border-radius: 8px;
      background: var(--dsw-alias-bg-layer-1);
      cursor: pointer;
      color: var(--dsw-alias-label-primary);
    }
    .mp-deck-button:hover { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
    .mp-deck-button-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 500; }
    .mp-deck-button-icon { flex: 0 0 auto; color: var(--dsw-alias-label-secondary); }
    .mp-deck-path {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--dsw-alias-label-secondary);
      font-size: 12px;
    }
    .mp-files-button { display: inline-flex; align-items: center; gap: 6px; flex: 0 0 auto; padding: 6px 9px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 12px; cursor: pointer; }
    .mp-files-button:hover { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
    .mp-files-button[aria-expanded='true'] { color: var(--dsw-alias-brand-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, var(--dsw-alias-bg-base)); }
    .mp-terminal-button[aria-busy='true'] { opacity: 0.65; cursor: progress; }
    .mp-newdeck-button { color: var(--dsw-alias-brand-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 42%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-1)); font-weight: 600; }
    .mp-newdeck-button:hover { border-color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, var(--dsw-alias-bg-base)); }
    .mp-deck-new-button { display: inline-flex; align-items: center; gap: 4px; flex: 0 0 auto; padding: 5px 8px; border: 1px dashed color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, var(--dsw-alias-border-l1)); border-radius: 7px; background: transparent; color: var(--dsw-alias-brand-primary); font-size: 11px; font-weight: 600; cursor: pointer; white-space: nowrap; }
    .mp-deck-new-button:hover { border-style: solid; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, transparent); }
    .mp-deck-github-button { display: inline-flex; align-items: center; gap: 5px; flex: 0 0 auto; padding: 5px 9px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 7px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 11px; font-weight: 600; cursor: pointer; white-space: nowrap; }
    .mp-deck-github-button:hover { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
    .mp-export-wrap { position: relative; display: inline-flex; align-items: center; flex: 0 0 auto; margin-left: auto; }
    .mp-deck-export-button { display: inline-flex; align-items: center; gap: 5px; height: 27px; padding: 0 9px; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 42%, var(--dsw-alias-border-l1)); border-right: 0; border-radius: 7px 0 0 7px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-brand-primary); font-size: 11px; font-weight: 600; cursor: pointer; white-space: nowrap; }
    .mp-deck-export-button:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, var(--dsw-alias-bg-base)); }
    .mp-deck-export-caret { display: grid; place-items: center; width: 24px; height: 27px; padding: 0; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 42%, var(--dsw-alias-border-l1)); border-radius: 0 7px 7px 0; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-brand-primary); font-size: 11px; line-height: 1; cursor: pointer; }
    .mp-deck-export-caret:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, var(--dsw-alias-bg-base)); }
    .mp-deck-export-button:disabled, .mp-deck-export-caret:disabled { opacity: 0.65; cursor: progress; }
    .mp-export-spinner { width: 11px; height: 11px; border: 1.6px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 25%, transparent); border-top-color: var(--dsw-alias-brand-primary); border-radius: 50%; animation: mp-github-spin 0.8s linear infinite; }
    .mp-export-menu { position: absolute; top: calc(100% + 7px); right: 0; z-index: 70; display: flex; flex-direction: column; gap: 4px; width: min(306px, calc(100vw - 28px)); padding: 6px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 11px; background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary); box-shadow: 0 12px 30px color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent); animation: mp-agent-window-in 120ms ease-out; }
    .mp-export-option { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 9px; border: 1px solid transparent; border-radius: 8px; background: transparent; color: var(--dsw-alias-label-primary); text-align: left; cursor: pointer; }
    .mp-export-option:hover, .mp-export-option:focus-visible { border-color: var(--dsw-alias-border-l1); outline: none; background: var(--dsw-alias-bg-layer-2); }
    .mp-export-option.is-default { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, transparent); }
    .mp-export-option-icon { flex: 0 0 auto; display: grid; place-items: center; width: 38px; height: 30px; border-radius: 7px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, var(--dsw-alias-bg-base)); color: var(--dsw-alias-brand-primary); font-size: 9px; font-weight: 800; letter-spacing: 0.03em; }
    .mp-export-option-icon.is-pptx { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, var(--dsw-alias-bg-base)); color: var(--dsw-alias-state-warn-primary); }
    .mp-export-option-icon.is-pdf { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 11%, var(--dsw-alias-bg-base)); color: var(--dsw-alias-state-error-primary); }
    .mp-export-option-copy { flex: 1 1 auto; display: flex; flex-direction: column; gap: 1px; min-width: 0; }
    .mp-export-option-copy strong { font-size: 12px; font-weight: 600; }
    .mp-export-option-copy span { color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.4; }
    .mp-export-default-badge { flex: 0 0 auto; padding: 2px 6px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); color: var(--dsw-alias-brand-primary); font-size: 9px; font-weight: 700; letter-spacing: 0.03em; text-transform: uppercase; }
    .mp-banner-detail { display: block; max-height: 86px; margin-top: 4px; padding: 6px 8px; overflow: auto; border-radius: 6px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent); color: var(--dsw-alias-label-secondary); font-family: Consolas, 'SFMono-Regular', Menlo, monospace; font-size: 10px; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; }
    .mp-topbar-spacer { flex: 1 1 auto; min-width: 4px; }
    .mp-topbar-right { display: flex; align-items: center; gap: 12px; flex: 0 0 auto; }

    .mp-save-status {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--dsw-alias-label-secondary);
      font-size: 12px;
      white-space: nowrap;
    }
    .mp-save-dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; flex: 0 0 auto; }
    .mp-save-status[data-state='saved'] .mp-save-dot { background: var(--dsw-alias-state-success-primary); }
    .mp-save-status[data-state='error'] .mp-save-dot { background: var(--dsw-alias-state-error-primary); }
    .mp-save-status[data-state='dirty'] .mp-save-dot { background: var(--dsw-alias-state-warn-primary); }
    .mp-save-status[data-state='saving'] .mp-save-dot { background: var(--dsw-alias-brand-primary); }
    .mp-save-button {
      height: 25px;
      padding: 0 8px;
      border: 1px solid var(--dsw-alias-border-l1);
      border-radius: 6px;
      background: var(--dsw-alias-bg-layer-1);
      color: var(--dsw-alias-label-primary);
      font-size: 11px;
      cursor: pointer;
    }
    .mp-save-button:hover { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }

    .mp-mode-switch {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 2px;
      border: 1px solid var(--dsw-alias-border-l1);
      border-radius: 8px;
      background: var(--dsw-alias-bg-layer-1);
    }
    .mp-mode-button {
      border: 0;
      border-radius: 6px;
      padding: 5px 8px;
      background: transparent;
      color: var(--dsw-alias-label-secondary);
      font-size: 12px;
      white-space: nowrap;
      cursor: pointer;
    }
    .mp-mode-button:hover { color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); }
    .mp-mode-button[aria-pressed='true'] {
      color: var(--dsw-alias-label-primary);
      background: var(--dsw-alias-bg-base);
      box-shadow: inset 0 0 0 1px var(--dsw-alias-border-l1);
    }

    .mp-workspace {
      flex: 1 1 auto;
      min-height: 0;
      display: grid;
      --mp-chat-w: clamp(268px, 24vw, 340px);
      grid-template-columns: minmax(0, 1fr) var(--mp-chat-w);
      grid-template-rows: minmax(0, 1.4fr) minmax(0, 1fr);
      align-items: stretch;
    }
    .mp-workspace[data-mode='source'], .mp-workspace[data-mode='preview'] { grid-template-rows: minmax(0, 1fr); }
    .mp-workspace[data-mode='split'] .mp-preview-pane { grid-column: 1; grid-row: 1; }
    .mp-workspace[data-mode='split'] .mp-editor-pane { grid-column: 1; grid-row: 2; border-top: 1px solid var(--dsw-alias-border-l1); }
    .mp-workspace[data-mode='source'] .mp-editor-pane,
    .mp-workspace[data-mode='preview'] .mp-preview-pane { grid-column: 1; grid-row: 1; }
    .mp-workspace .mp-workbench-side.is-chat { grid-column: 2; grid-row: 1 / span 2; }
    .mp-workspace[data-mode='source'] .mp-workbench-side.is-chat,
    .mp-workspace[data-mode='preview'] .mp-workbench-side.is-chat { grid-row: 1; }
    .mp-pane { display: flex; flex-direction: column; min-width: 0; min-height: 0; background: var(--dsw-alias-bg-base); }
    .mp-content > .mp-workspace { height: 100%; }
    .mp-shell { position: relative; display: flex; flex: 1 1 auto; min-width: 0; min-height: 0; overflow: hidden; }
    .mp-shell > .mp-content { flex: 1 1 0; width: 0; }
    .mp-editor-pane { border-right: 0; }
    .mp-pane-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex: 0 0 auto;
      min-height: 40px;
      padding: 6px 14px;
      border-bottom: 1px solid var(--dsw-alias-border-l1);
      background: var(--dsw-alias-bg-base);
    }
    .mp-pane-title {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      color: var(--dsw-alias-label-secondary);
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.02em;
      white-space: nowrap;
    }
    .mp-file-badge {
      display: inline-grid;
      place-items: center;
      min-width: 24px;
      height: 18px;
      padding: 0 5px;
      border-radius: 5px;
      color: var(--dsw-alias-brand-primary);
      background: color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.03em;
    }
    .mp-pane-meta { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); font-size: 11px; }

    .mp-editor-wrap {
      position: relative;
      display: flex;
      flex: 1 1 auto;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
      background: var(--mp-code-bg);
      color: var(--mp-code-text);
      font-family: ui-monospace, "Cascadia Code", "SFMono-Regular", Consolas, monospace;
      font-size: 13px;
      line-height: 20px;
      letter-spacing: 0;
      tab-size: 2;
      --mp-code-bg: #ffffff;
      --mp-code-text: #1f1f1f;
      --mp-code-selection: #add6ff;
      --mp-code-gutter: #6e7681;
      --mp-code-active: #1f1f1f;
      --mp-code-border: #e2e6ed;
    }
    .mp-code-theme[data-code-theme='dark'] {
      --mp-code-bg: #1e1e1e;
      --mp-code-text: #d4d4d4;
      --mp-code-selection: #264f78;
      --mp-code-gutter: #6e7681;
      --mp-code-active: #d4d4d4;
      --mp-code-border: #353b48;
    }
    .mp-gutter {
      flex: 0 0 auto;
      width: 46px;
      padding: 14px 6px 40px 0;
      overflow: hidden;
      text-align: right;
      user-select: none;
      color: var(--dsw-alias-state-idle-primary);
      background: var(--mp-code-bg);
      border-right: 1px solid var(--mp-code-border);
      font-size: inherit;
      line-height: inherit;
    }
    .mp-editor-stage { position: relative; flex: 1 1 auto; min-width: 0; min-height: 0; overflow: hidden; }
    .mp-editor-highlight {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      padding: 14px 16px 40px 12px;
      overflow: hidden;
      pointer-events: none;
      background: var(--mp-code-bg);
      color: var(--mp-code-text);
      font: inherit;
      letter-spacing: inherit;
      tab-size: inherit;
      white-space: pre;
    }
    .mp-editor-highlight code { font: inherit; color: inherit; background: none; }
    .mp-gutter-line { height: 20px; white-space: pre; }
    .mp-gutter-line.is-active { color: var(--dsw-alias-brand-primary); font-weight: 700; }
    .mp-editor {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      flex: none;
      min-width: 0;
      min-height: 0;
      width: 100%;
      margin: 0;
      padding: 14px 16px 40px 12px;
      overflow: auto;
      resize: none;
      border: 0;
      outline: none;
      background: transparent;
      color: transparent;
      -webkit-text-fill-color: transparent;
      caret-color: var(--dsw-alias-label-primary);
      font: inherit;
      letter-spacing: inherit;
      tab-size: inherit;
      white-space: pre;
    }
    .mp-editor:focus-visible { box-shadow: inset 0 0 0 1px var(--dsw-alias-brand-primary); }
    .mp-editor::selection { background-color: var(--mp-code-selection); -webkit-text-fill-color: transparent; }
    .mp-editor:disabled { opacity: 0.6; }

    .mp-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      flex: 0 0 auto;
      padding: 9px 14px;
      border-bottom: 1px solid var(--dsw-alias-border-l1);
      background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, var(--dsw-alias-bg-layer-1));
      color: var(--dsw-alias-label-primary);
      font-size: 12px;
    }
    .mp-banner-main { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .mp-banner-icon { flex: 0 0 auto; color: var(--dsw-alias-state-warn-primary); }
    .mp-banner-copy { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
    .mp-banner-title { font-weight: 600; }
    .mp-banner-hint { color: var(--dsw-alias-label-secondary); font-size: 11px; }
    .mp-banner-actions { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 8px; }
    .mp-banner-info { background: var(--dsw-alias-bg-layer-1); }
    .mp-banner-info .mp-banner-main { min-height: 28px; }
    .mp-banner-info .mp-banner-icon { color: var(--dsw-alias-state-success-primary); }
    .mp-banner-info .mp-icon-button { width: 24px; height: 24px; }
    .mp-content { display: flex; flex-direction: column; flex: 1 1 auto; min-width: 0; min-height: 0; overflow: hidden; }
    .mp-deck-tray {
      flex: 0 0 auto;
      border-bottom: 1px solid var(--dsw-alias-border-l1);
      background: var(--dsw-alias-bg-layer-1);
    }
    .mp-deck-tray-inner {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 40px;
      max-width: 100%;
      padding: 4px 18px;
    }
    .mp-deck-tray-label {
      flex: 0 0 auto;
      color: var(--dsw-alias-label-secondary);
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.025em;
      white-space: nowrap;
    }
    .mp-deck-tray-list {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 5px;
      min-width: 0;
    }
    .mp-deck-tab {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      max-width: 310px;
      min-width: 0;
      border: 1px solid var(--dsw-alias-border-l1);
      border-radius: 7px;
      background: var(--dsw-alias-bg-base);
      color: var(--dsw-alias-label-secondary);
    }
    .mp-deck-tab:hover { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
    .mp-deck-tab.is-active {
      border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 50%, var(--dsw-alias-border-l1));
      color: var(--dsw-alias-label-primary);
      background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, var(--dsw-alias-bg-base));
      box-shadow: inset 0 -2px 0 var(--dsw-alias-brand-primary);
    }
    .mp-deck-tab-select {
      display: inline-flex;
      align-items: baseline;
      gap: 6px;
      min-width: 0;
      max-width: 281px;
      padding: 5px 3px 5px 8px;
      border: 0;
      background: transparent;
      color: inherit;
      font-size: 11px;
      cursor: pointer;
    }
    .mp-deck-tab-name { overflow: hidden; color: var(--dsw-alias-label-primary); text-overflow: ellipsis; white-space: nowrap; }
    .mp-deck-tab-state { flex: 0 0 auto; color: var(--dsw-alias-label-secondary); font-size: 9px; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .mp-deck-tab-state.is-warn { color: var(--dsw-alias-state-warn-primary); font-weight: 600; }
    .mp-deck-tab-agent { flex: 0 0 auto; color: #278455; font-size: 11px; line-height: 1; }
    .mp-deck-tab-close {
      display: inline-grid;
      place-items: center;
      flex: 0 0 auto;
      width: 21px;
      height: 22px;
      padding: 0;
      border: 0;
      border-radius: 5px;
      background: transparent;
      color: var(--dsw-alias-label-secondary);
      cursor: pointer;
    }
    .mp-deck-tab-close:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent); color: var(--dsw-alias-label-primary); }
    .mp-primary-button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-height: 30px;
      padding: 0 11px;
      border: 1px solid var(--dsw-alias-brand-primary);
      border-radius: 7px;
      background: var(--dsw-alias-brand-primary);
      color: var(--dsw-alias-bg-base);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }
    .mp-primary-button:hover { filter: brightness(1.05); }
    .mp-quiet-button {
      min-height: 30px;
      padding: 0 10px;
      border: 1px solid var(--dsw-alias-border-l1);
      border-radius: 7px;
      background: var(--dsw-alias-bg-base);
      color: var(--dsw-alias-label-primary);
      font-size: 12px;
      cursor: pointer;
      white-space: nowrap;
    }
    .mp-quiet-button:hover { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }

    .mp-preview-toolbar { flex-wrap: wrap; padding: 6px 10px 6px 14px; }
    .mp-preview-controls { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 5px; min-width: 0; }
    .mp-icon-button {
      display: inline-grid;
      place-items: center;
      width: 28px;
      height: 28px;
      padding: 0;
      border: 1px solid transparent;
      border-radius: 6px;
      background: transparent;
      color: var(--dsw-alias-label-secondary);
      cursor: pointer;
    }
    .mp-icon-button:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
    .mp-icon-button:disabled { opacity: 0.35; cursor: not-allowed; }
    .mp-slide-count { min-width: 94px; text-align: center; color: var(--dsw-alias-label-secondary); font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .mp-slide-jump { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-width: 108px; color: var(--dsw-alias-label-secondary); font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .mp-slide-jump-label { color: var(--dsw-alias-label-secondary); }
    .mp-slide-jump-input { box-sizing: border-box; width: 36px; height: 24px; padding: 2px 4px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; outline: none; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; font-weight: 650; line-height: 18px; text-align: center; font-variant-numeric: tabular-nums; transition: border-color 120ms ease, box-shadow 120ms ease, background-color 120ms ease; }
    .mp-slide-jump-input:hover:not(:disabled) { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 58%, var(--dsw-alias-border-l2)); background: var(--dsw-alias-bg-base); }
    .mp-slide-jump-input:focus { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-base); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, transparent); }
    .mp-slide-jump-input:disabled { opacity: 0.55; cursor: not-allowed; }
    .mp-slide-jump-total { color: var(--dsw-alias-label-secondary); }
    .mp-tool-button {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 28px;
      padding: 0 9px;
      border: 1px solid var(--dsw-alias-border-l1);
      border-radius: 6px;
      background: var(--dsw-alias-bg-base);
      color: var(--dsw-alias-label-secondary);
      font-size: 12px;
      white-space: nowrap;
      cursor: pointer;
    }
    .mp-tool-button:hover:not(:disabled) { border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); }
    .mp-tool-button[aria-pressed='true'] {
      color: var(--dsw-alias-brand-primary);
      border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, var(--dsw-alias-border-l1));
      background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, var(--dsw-alias-bg-base));
    }
    .mp-tool-button:disabled { opacity: 0.45; cursor: not-allowed; }

    .mp-preview-stage {
      position: relative;
      flex: 1 1 auto;
      min-height: 0;
      overflow: hidden;
      background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 65%, var(--dsw-alias-bg-base));
    }
    .mp-preview-frames { position: absolute; inset: 0; }
    .mp-iframe { position: absolute; inset: 0; display: block; width: 100%; height: 100%; border: 0; background: transparent; }
    .mp-iframe-pending { visibility: hidden; opacity: 0; pointer-events: none; }
    .mp-preview-state {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 24px;
      text-align: center;
      background: var(--dsw-alias-bg-base);
      color: var(--dsw-alias-label-secondary);
      font-size: 13px;
    }
    .mp-preview-state strong { color: var(--dsw-alias-label-primary); font-size: 14px; }
    .mp-preview-state p { margin: 0; max-width: 460px; line-height: 1.5; }
    .mp-preview-error {
      position: absolute;
      z-index: 2;
      top: 12px;
      left: 12px;
      right: 12px;
      display: flex;
      align-items: flex-start;
      gap: 8px;
      padding: 10px 12px;
      border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, var(--dsw-alias-border-l1));
      border-radius: 8px;
      background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, var(--dsw-alias-bg-base));
      color: var(--dsw-alias-label-primary);
      font-size: 12px;
      box-shadow: 0 4px 14px color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent);
    }
    .mp-preview-error-icon { flex: 0 0 auto; margin-top: 1px; color: var(--dsw-alias-state-error-primary); }
    .mp-preview-error-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .mp-preview-error-title { font-weight: 600; }
    .mp-preview-error-text { overflow-wrap: anywhere; color: var(--dsw-alias-label-secondary); }
    .mp-preview-error-hint { color: var(--dsw-alias-label-secondary); font-size: 11px; }
    .mp-render-badge {
      position: absolute;
      z-index: 2;
      top: 12px;
      right: 12px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 8px;
      border: 1px solid var(--dsw-alias-border-l1);
      border-radius: 6px;
      background: var(--dsw-alias-bg-overlay);
      color: var(--dsw-alias-label-secondary);
      font-size: 11px;
      pointer-events: none;
    }
    .mp-update-notice {
      position: absolute;
      z-index: 3;
      left: 50%;
      bottom: 12px;
      transform: translateX(-50%);
      display: inline-flex;
      align-items: center;
      gap: 6px;
      max-width: calc(100% - 24px);
      padding: 6px 10px;
      border: 1px solid var(--dsw-alias-border-l1);
      border-radius: 999px;
      background: var(--dsw-alias-bg-overlay);
      color: var(--dsw-alias-label-primary);
      font-size: 12px;
      box-shadow: 0 4px 14px color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent);
    }
    .mp-update-notice button { display: inline-grid; place-items: center; padding: 0; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }

    .mp-spinner {
      width: 14px;
      height: 14px;
      flex: 0 0 auto;
      border: 2px solid color-mix(in srgb, var(--dsw-alias-label-secondary) 25%, transparent);
      border-top-color: var(--dsw-alias-brand-primary);
      border-radius: 50%;
      animation: mp-spin 0.8s linear infinite;
    }
    .mp-spinner.mp-spinner-large { width: 22px; height: 22px; border-width: 2.5px; }
    @keyframes mp-spin { to { transform: rotate(360deg); } }

    .mp-empty {
      display: flex;
      justify-content: center;
      flex: 1 1 auto;
      min-height: 0;
      padding: 28px 24px 44px;
      overflow: auto;
    }
    .mp-empty-inner { width: 100%; max-width: 860px; }
    .mp-empty-hero { display: flex; align-items: flex-start; gap: 16px; margin: 8px 0 24px; }
    .mp-empty-icon {
      display: grid;
      place-items: center;
      flex: 0 0 auto;
      width: 48px;
      height: 48px;
      border-radius: 14px;
      color: var(--dsw-alias-brand-primary);
      background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
    }
    .mp-empty-title { margin: 0; font-size: 24px; font-weight: 600; letter-spacing: -0.01em; line-height: 1.2; }
    .mp-empty-description { max-width: 680px; margin: 6px 0 0; color: var(--dsw-alias-label-secondary); font-size: 14px; line-height: 1.55; }
    .mp-empty-state { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; flex: 1 1 auto; padding: 40px 24px; color: var(--dsw-alias-label-secondary); font-size: 13px; text-align: center; }
    .mp-empty-state h2 { margin: 0; color: var(--dsw-alias-label-primary); font-size: 17px; }
    .mp-empty-state p { margin: 0; max-width: 460px; line-height: 1.5; }
    .mp-empty-actions { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }

    /* First-run home-folder onboarding and switching */
    .mp-home-button-name { max-width: 190px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
    .mp-home-page { display: flex; justify-content: center; align-items: flex-start; flex: 1 1 auto; min-height: 0; padding: 42px 24px 64px; overflow: auto; }
    .mp-home-chooser { width: 100%; max-width: 900px; }
    .mp-home-chooser.is-inline { max-width: 940px; }
    .mp-home-card {
      width: 100%;
      padding: 34px;
      border: 1px solid var(--dsw-alias-border-l1);
      border-radius: 18px;
      background: linear-gradient(145deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1)) 0%, var(--dsw-alias-bg-layer-1) 46%);
      box-shadow: 0 18px 50px color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent);
    }
    .mp-home-overlay { align-items: center; justify-content: center; padding: 24px; overflow: hidden; }
    .mp-home-overlay .mp-home-chooser { display: flex; flex-direction: column; min-height: 0; max-height: 100%; }
    .mp-home-overlay .mp-home-card { display: flex; flex-direction: column; min-height: 0; max-height: 100%; overflow: hidden; }
    .mp-home-overlay .mp-home-head,
    .mp-home-overlay .mp-home-error,
    .mp-home-overlay .mp-home-list-head,
    .mp-home-overlay .mp-home-hint { flex: 0 0 auto; }
    .mp-home-overlay .mp-home-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; padding-right: 5px; scrollbar-gutter: stable; }
    .mp-home-head { display: flex; align-items: flex-start; gap: 16px; }
    .mp-home-mark {
      display: grid;
      place-items: center;
      flex: 0 0 auto;
      width: 52px;
      height: 52px;
      border-radius: 15px;
      color: var(--dsw-alias-brand-primary);
      background: color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent);
    }
    .mp-home-heading { flex: 1 1 auto; min-width: 0; }
    .mp-home-title { margin: 0; font-size: 28px; font-weight: 650; line-height: 1.2; letter-spacing: -0.015em; }
    .mp-home-subtitle { max-width: 720px; margin: 8px 0 0; color: var(--dsw-alias-label-secondary); font-size: 14px; line-height: 1.62; }
    .mp-home-close { flex: 0 0 auto; margin-left: auto; }
    .mp-home-error {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin: 18px 0 0;
      padding: 10px 12px;
      border: 1px solid color-mix(in srgb, #b24848 35%, transparent);
      border-radius: 9px;
      color: #b24848;
      background: color-mix(in srgb, #b24848 8%, transparent);
      font-size: 13px;
      line-height: 1.5;
    }
    .mp-home-error svg { flex: 0 0 auto; margin-top: 1px; }
    .mp-home-list-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 26px 0 11px; color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 650; letter-spacing: 0.07em; text-transform: uppercase; }
    .mp-home-refresh { display: inline-flex; align-items: center; gap: 6px; text-transform: none; letter-spacing: 0; font-weight: 500; }
    .mp-home-list { display: flex; flex-direction: column; gap: 10px; margin: 0; padding: 0; list-style: none; }
    .mp-home-option {
      display: flex;
      align-items: center;
      gap: 13px;
      padding: 14px 15px;
      border: 1px solid var(--dsw-alias-border-l1);
      border-radius: 12px;
      background: var(--dsw-alias-bg-base);
      transition: border-color 120ms ease, box-shadow 120ms ease;
    }
    .mp-home-option.is-current { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, var(--dsw-alias-border-l1)); box-shadow: inset 3px 0 0 var(--dsw-alias-brand-primary); }
    .mp-home-option-icon { display: grid; place-items: center; flex: 0 0 auto; width: 36px; height: 36px; border-radius: 10px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
    .mp-home-option-copy { display: flex; flex-direction: column; gap: 4px; flex: 1 1 auto; min-width: 0; }
    .mp-home-option-copy strong { overflow: hidden; font-size: 14px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
    .mp-home-option-copy code { overflow: hidden; color: var(--dsw-alias-label-secondary); font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 11.5px; text-overflow: ellipsis; white-space: nowrap; }
    .mp-home-use { flex: 0 0 auto; min-height: 32px; padding: 0 13px; }
    .mp-home-current-badge { display: inline-flex; align-items: center; gap: 5px; flex: 0 0 auto; padding: 4px 9px; border-radius: 999px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); font-size: 11.5px; font-weight: 650; white-space: nowrap; }
    .mp-home-state { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 9px; min-height: 130px; padding: 24px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: 12px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1.55; text-align: center; }
    .mp-home-state.is-empty strong { color: var(--dsw-alias-label-primary); font-size: 14px; }
    .mp-home-state.is-empty span { max-width: 560px; }
    .mp-home-hint { margin: 18px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.55; }
    .mp-empty-home-actions { margin: 0 0 22px; }
    .mp-empty-home-actions .mp-empty-actions { justify-content: flex-start; }
    .mp-example-button { gap: 7px; }
    .mp-example-button .mp-spinner { width: 12px; height: 12px; border-width: 2px; }
    .mp-example-hint { margin: 9px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.55; }
    .mp-empty-home-actions .mp-home-error { margin-top: 12px; }

    .mp-library { width: 100%; overflow: hidden; border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px; background: var(--dsw-alias-bg-layer-1); }
    .mp-library-head { display: flex; align-items: center; gap: 10px; padding: 14px 16px 10px; }
    .mp-library-title { margin: 0; font-size: 15px; font-weight: 600; }
    .mp-library-count { margin-left: auto; color: var(--dsw-alias-label-secondary); font-size: 12px; white-space: nowrap; }
    .mp-library-search { padding: 0 16px 12px; }
    .mp-library-error {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin: 0 16px 12px;
      padding: 8px 10px;
      border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, var(--dsw-alias-border-l1));
      border-radius: 8px;
      background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, var(--dsw-alias-bg-base));
      color: var(--dsw-alias-label-primary);
      font-size: 12px;
      line-height: 1.45;
    }
    .mp-library-error svg { flex: 0 0 auto; margin-top: 1px; color: var(--dsw-alias-state-error-primary); }
    .mp-search-field { position: relative; display: flex; align-items: center; }
    .mp-search-icon { position: absolute; left: 10px; color: var(--dsw-alias-label-secondary); pointer-events: none; }
    .mp-search-input {
      width: 100%;
      height: 36px;
      padding: 0 34px 0 32px;
      border: 1px solid var(--dsw-alias-border-l1);
      border-radius: 8px;
      outline: none;
      background: var(--dsw-alias-bg-base);
      color: var(--dsw-alias-label-primary);
      font-size: 13px;
    }
    .mp-search-input::placeholder { color: var(--dsw-alias-label-secondary); opacity: 0.8; }
    .mp-search-input:focus { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); }
    .mp-search-clear {
      position: absolute;
      right: 5px;
      display: inline-grid;
      place-items: center;
      width: 26px;
      height: 26px;
      padding: 0;
      border: 0;
      border-radius: 5px;
      background: transparent;
      color: var(--dsw-alias-label-secondary);
      cursor: pointer;
    }
    .mp-search-clear:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
    .mp-library-list { max-height: min(58vh, 640px); overflow: auto; border-top: 1px solid var(--dsw-alias-border-l1); }
    .mp-library-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 4px 16px;
      width: 100%;
      padding: 10px 16px;
      border: 0;
      border-bottom: 1px solid var(--dsw-alias-border-l1);
      background: transparent;
      color: var(--dsw-alias-label-primary);
      text-align: left;
      cursor: pointer;
    }
    .mp-library-row:last-child { border-bottom: 0; }
    .mp-library-row:hover { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, transparent); }
    .mp-library-row-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 600; }
    .mp-library-row-workspace { padding: 2px 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; color: var(--dsw-alias-label-secondary); font-size: 11px; white-space: nowrap; }
    .mp-library-row-path { grid-column: 1 / -1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); font-size: 11px; }
    .mp-library-state { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 32px 20px; color: var(--dsw-alias-label-secondary); font-size: 13px; text-align: center; }
    .mp-library-state-title { margin: 0; color: var(--dsw-alias-label-primary); font-size: 14px; font-weight: 600; }
    .mp-library-state-text { max-width: 520px; margin: 0; line-height: 1.5; }
    .mp-library-state-actions { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
    .mp-library-section-label { padding: 9px 16px 4px; color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; }

    .mp-overlay {
      position: absolute;
      z-index: 20;
      inset: 0;
      display: flex;
      flex-direction: column;
      background: color-mix(in srgb, var(--dsw-alias-bg-base) 68%, transparent);
      backdrop-filter: blur(3px);
    }
    .mp-overlay-inner { width: 100%; max-width: 760px; max-height: 100%; margin: auto; padding: 24px; overflow: auto; }
    .mp-overlay-card { border: 1px solid var(--dsw-alias-border-l2); border-radius: 14px; background: var(--dsw-alias-bg-overlay); box-shadow: 0 16px 40px color-mix(in srgb, var(--dsw-alias-label-primary) 14%, transparent); overflow: hidden; }
    .mp-overlay-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 16px 0; }
    .mp-overlay-title { margin: 0; font-size: 15px; font-weight: 600; }

    /* GitHub sign-in (Git Credential Manager) and plugin-repository sync dialog. */
    .mp-github-overlay { z-index: 65; padding: 16px; }
    .mp-github-dialog { width: min(680px, 100%); max-height: 100%; margin: auto; display: flex; flex-direction: column; min-height: 0; overflow: hidden; border: 1px solid var(--dsw-alias-border-l2); border-radius: 14px; background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary); box-shadow: 0 16px 40px color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent); animation: mp-agent-window-in 140ms ease-out; }
    .mp-github-head { flex: 0 0 auto; display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; padding: 14px 16px 12px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
    .mp-github-title-group { display: flex; align-items: flex-start; gap: 10px; min-width: 0; }
    .mp-github-mark { flex: 0 0 auto; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 9px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, transparent); color: var(--dsw-alias-brand-primary); }
    .mp-github-title-group h2 { margin: 0; font-size: 15px; line-height: 1.25; font-weight: 650; }
    .mp-github-title-group p { margin: 3px 0 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.45; }
    .mp-github-close { flex: 0 0 auto; display: grid; place-items: center; width: 26px; height: 26px; padding: 0; border: 1px solid transparent; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-secondary); font-size: 18px; line-height: 1; cursor: pointer; }
    .mp-github-close:hover { border-color: var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
    .mp-github-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; padding: 14px 16px 16px; }
    .mp-github-card { display: flex; flex-direction: column; gap: 10px; padding: 12px 13px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 11px; background: var(--dsw-alias-bg-layer-1); }
    .mp-github-account-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .mp-github-identity { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .mp-github-avatar { flex: 0 0 auto; display: grid; place-items: center; width: 38px; height: 38px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 50%; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-secondary); font-size: 12px; font-weight: 700; letter-spacing: 0.02em; }
    .mp-github-avatar.is-on { border-color: transparent; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, var(--dsw-alias-bg-base)); color: var(--dsw-alias-brand-primary); }
    .mp-github-identity-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .mp-github-identity-copy strong { font-size: 13px; line-height: 1.3; }
    .mp-github-identity-copy span { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.45; overflow-wrap: anywhere; }
    .mp-github-login-button { align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; }
    .mp-github-small-button { flex: 0 0 auto; padding: 4px 8px; font-size: 11px; }
    .mp-github-login-wait { display: flex; align-items: flex-start; gap: 10px; padding: 9px 10px; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 32%, var(--dsw-alias-border-l1)); border-radius: 9px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, transparent); font-size: 12px; line-height: 1.45; }
    .mp-github-login-wait p { margin: 3px 0 0; color: var(--dsw-alias-label-secondary); font-size: 11px; }
    .mp-github-spinner { flex: 0 0 auto; width: 14px; height: 14px; margin-top: 2px; border: 2px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 25%, transparent); border-top-color: var(--dsw-alias-brand-primary); border-radius: 50%; animation: mp-github-spin 0.8s linear infinite; }
    @keyframes mp-github-spin { to { transform: rotate(360deg); } }
    .mp-github-inline-warning { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 40%, var(--dsw-alias-border-l1)); border-radius: 8px; background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 7%, transparent); color: var(--dsw-alias-label-primary); font-size: 11px; line-height: 1.5; }
    .mp-github-fineprint { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.5; }
    .mp-github-section-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
    .mp-github-section-head h3 { margin: 0; font-size: 13px; line-height: 1.3; font-weight: 600; }
    .mp-github-section-head p { margin: 3px 0 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.45; }
    .mp-github-state { flex: 0 0 auto; display: inline-flex; align-items: center; padding: 2px 7px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-secondary); font-size: 10px; font-weight: 600; line-height: 1.5; white-space: nowrap; }
    .mp-github-state.is-ok { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 35%, var(--dsw-alias-border-l1)); color: var(--dsw-alias-state-success-primary); }
    .mp-github-state.is-warn { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 38%, var(--dsw-alias-border-l1)); color: var(--dsw-alias-state-warn-primary); }
    .mp-github-path { overflow: hidden; color: var(--dsw-alias-label-secondary); font-family: Consolas, 'SFMono-Regular', Menlo, monospace; font-size: 10.5px; line-height: 1.5; text-overflow: ellipsis; white-space: nowrap; }
    .mp-github-explain { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.5; }
    .mp-github-repo-meta { display: flex; flex-wrap: wrap; gap: 6px; }
    .mp-github-repo-meta span { padding: 2px 7px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.5; }
    .mp-github-remote { display: flex; flex-direction: column; gap: 8px; }
    .mp-github-remote > div:first-child { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
    .mp-github-remote strong { font-size: 12px; }
    .mp-github-remote a { color: var(--dsw-alias-brand-primary); font-size: 11px; font-weight: 600; text-decoration: none; }
    .mp-github-remote a:hover { text-decoration: underline; }
    .mp-github-remote-url { overflow-wrap: anywhere; color: var(--dsw-alias-label-secondary); font-size: 10.5px; }
    .mp-github-changes { display: flex; flex-direction: column; gap: 3px; max-height: 118px; margin: 0; padding: 0; overflow: auto; list-style: none; }
    .mp-github-changes li { display: flex; align-items: baseline; gap: 7px; min-width: 0; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.5; }
    .mp-github-changes li > span:last-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mp-github-change-code { flex: 0 0 auto; min-width: 20px; color: var(--dsw-alias-state-warn-primary); font-family: Consolas, 'SFMono-Regular', Menlo, monospace; font-weight: 700; }
    .mp-github-more { color: var(--dsw-alias-label-secondary); font-style: italic; }
    .mp-github-form { display: flex; flex-direction: column; gap: 9px; }
    .mp-github-form-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(140px, 0.55fr); gap: 9px; }
    .mp-github-form label { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .mp-github-form label > span { color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 600; }
    .mp-github-form input, .mp-github-form select { width: 100%; height: 32px; padding: 0 9px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; outline: none; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 12px; }
    .mp-github-form input:focus, .mp-github-form select:focus { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); }
    .mp-github-form input:disabled, .mp-github-form select:disabled { opacity: 0.65; }
    .mp-github-form input::placeholder { color: var(--dsw-alias-label-secondary); opacity: 0.8; }
    .mp-github-form select option { background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); }
    .mp-github-hint { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.5; }
    .mp-github-require { margin: 0; color: var(--dsw-alias-state-warn-primary); font-size: 11px; font-weight: 600; }
    .mp-github-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
    .mp-github-actions .mp-primary-button { display: inline-flex; align-items: center; gap: 6px; }
    .mp-github-banner { display: flex; align-items: flex-start; gap: 8px; padding: 9px 11px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px; font-size: 11.5px; line-height: 1.5; }
    .mp-github-banner > span { flex: 0 0 auto; font-weight: 700; }
    .mp-github-banner p { margin: 0; overflow-wrap: anywhere; }
    .mp-github-banner strong { display: block; margin-bottom: 1px; }
    .mp-github-banner.is-error { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, transparent); }
    .mp-github-banner.is-error > span { color: var(--dsw-alias-state-error-primary); }
    .mp-github-banner.is-success { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 40%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 7%, transparent); }
    .mp-github-banner.is-success > span { color: var(--dsw-alias-state-success-primary); }
    .mp-github-footer { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.5; }

    /* Agent-first New deck: a full-panel window containing the shipped DSH chat. */
    .mp-agent-window {
      position: absolute;
      z-index: 60;
      inset: 0;
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
      background: var(--dsw-alias-bg-base);
      color: var(--dsw-alias-label-primary);
      animation: mp-agent-window-in 150ms ease-out;
    }
    .mp-agent-window-head { flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 11px 18px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
    .mp-agent-window-title-group { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .mp-agent-window-mark { flex: 0 0 auto; display: grid; place-items: center; width: 30px; height: 30px; border-radius: 9px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent); color: var(--dsw-alias-brand-primary); font-size: 16px; }
    .mp-agent-window-titles { min-width: 0; }
    .mp-agent-window-titles h2 { margin: 0; font-size: 15px; line-height: 1.25; font-weight: 600; }
    .mp-agent-window-titles p { margin: 2px 0 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.45; }
    .mp-agent-window-back { flex: 0 0 auto; }
    .mp-agent-window-body { flex: 1 1 auto; display: flex; flex-direction: column; min-width: 0; min-height: 0; }
    .mp-agent-window-body.is-worksheet { display: grid; grid-template-columns: minmax(0, 1.12fr) minmax(340px, 0.88fr); }
    .mp-worksheet-pdf-pane { display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; border-right: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 72%, var(--dsw-alias-bg-base)); }
    .mp-worksheet-pdf-head { flex: 0 0 auto; display: flex; align-items: center; gap: 8px; min-width: 0; padding: 9px 14px 4px; }
    .mp-worksheet-pdf-badge { flex: 0 0 auto; padding: 2px 6px; border-radius: 5px; background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 11%, var(--dsw-alias-bg-base)); color: var(--dsw-alias-state-error-primary); font-size: 9.5px; font-weight: 750; line-height: 1.4; letter-spacing: 0.05em; }
    .mp-worksheet-pdf-title { flex: 0 0 auto; font-size: 12px; font-weight: 650; }
    .mp-worksheet-pdf-name { min-width: 0; overflow: hidden; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
    .mp-worksheet-pdf-hint { flex: 0 0 auto; padding: 0 14px 9px; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.45; }
    .mp-worksheet-pdf-stage { position: relative; flex: 1 1 auto; min-height: 0; }
    .mp-worksheet-pdf-frame { position: absolute; top: 0; left: 12px; display: block; box-sizing: border-box; width: calc(100% - 24px); height: calc(100% - 12px); border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: #fff; box-shadow: 0 10px 26px color-mix(in srgb, var(--dsw-alias-label-primary) 13%, transparent); }
    .mp-agent-window-chat { flex: 1 1 auto; display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; }
    .mp-agent-window-chat > * { flex: 1 1 auto; display: flex; flex-direction: column; min-width: 0; min-height: 0; }
    .mp-agent-window-starting { flex: 1 1 auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 24px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.5; text-align: center; }
    .mp-agent-created { flex: 0 0 auto; display: flex; align-items: center; gap: 10px; padding: 8px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-base)); }
    .mp-agent-created-mark { flex: 0 0 auto; color: var(--dsw-alias-brand-primary); font-size: 17px; }
    .mp-agent-created-copy { flex: 1 1 auto; display: flex; flex-direction: column; gap: 1px; min-width: 0; font-size: 11px; line-height: 1.4; }
    .mp-agent-created-copy strong { font-size: 12px; }
    .mp-agent-created-copy span { overflow: hidden; color: var(--dsw-alias-label-secondary); text-overflow: ellipsis; white-space: nowrap; }
    .mp-agent-created .mp-primary-button { flex: 0 0 auto; }
    @media (max-width: 760px) {
      .mp-agent-window-body.is-worksheet { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(230px, 1fr) minmax(250px, 1fr); }
      .mp-worksheet-pdf-pane { border-right: 0; border-bottom: 1px solid var(--dsw-alias-border-l1); }
    }
    @keyframes mp-agent-window-in { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: translateY(0); } }

    /* The deck explorer, editor, preview and agent chat share one working area. */
    .mp-workbench-side { flex: 0 0 auto; min-width: 0; min-height: 0; display: flex; overflow: hidden; }
    .mp-workbench-side.is-chat { width: var(--mp-chat-w); min-width: 0; border-left: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); }
    .mp-explorer-scrim { position: absolute; z-index: 29; inset: 0; width: 100%; height: 100%; border: 0; padding: 0; background: color-mix(in srgb, var(--dsw-alias-label-primary) 18%, transparent); cursor: default; }
    .mp-explorer-drawer { position: absolute; z-index: 30; top: 0; bottom: 0; left: 0; display: flex; width: min(320px, calc(100% - 28px)); overflow: hidden; border-right: 1px solid var(--dsw-alias-border-l2); box-shadow: 14px 0 36px color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent); animation: mp-explorer-in 140ms ease-out; }
    .mp-explorer-drawer .mp-explorer { width: 100%; height: 100%; }
    .mp-explorer { min-width: 0; width: 100%; flex: 1 1 auto; display: flex; flex-direction: column; background: var(--dsw-alias-bg-layer-1); }
    .mp-explorer-heading { display: flex; align-items: center; justify-content: space-between; height: 40px; padding: 4px 6px 4px 12px; font-size: 11px; font-weight: 700; color: var(--dsw-alias-label-secondary); border-bottom: 1px solid var(--dsw-alias-border-l1); }
    .mp-explorer-heading-actions { display: flex; align-items: center; gap: 2px; }
    .mp-explorer-scroll { flex: 1 1 auto; min-height: 0; overflow: auto; }
    .mp-explorer-note { display: block; padding: 12px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.5; }
    .mp-explorer-active { flex: 0 0 auto; padding: 8px 10px; border-top: 1px solid var(--dsw-alias-border-l1); font-size: 10px; color: var(--dsw-alias-label-secondary); text-overflow: ellipsis; white-space: nowrap; overflow: hidden; }
    .mp-file-tree .mp-tree-roots, .mp-file-tree .mp-tree-children { padding: 0; margin: 0; list-style: none; }
    .mp-file-tree.mp-library-list { max-height: none; border-top: 0; }
    .mp-tree-row { display: flex; align-items: center; gap: 6px; width: 100%; min-width: 0; padding: 5px 7px; border: 0; background: transparent; text-align: left; font-size: 11px; line-height: 1.35; cursor: pointer; }
    .mp-tree-row:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); }
    .mp-tree-row.is-static { cursor: default; }
    .mp-tree-row.is-static:hover { background: transparent; }
    .mp-tree-row.is-static .mp-file-glyph { opacity: 0.55; }
    .mp-tree-row.is-current { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, transparent); font-weight: 600; }
    .mp-tree-row.is-current:hover { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); }
    .mp-tree-row.is-open { font-weight: 600; font-variant-numeric: tabular-nums; }
    .mp-tree-chevron { flex: 0 0 auto; width: 10px; color: var(--dsw-alias-label-secondary); font-size: 11px; }
    .mp-folder-icon { flex: 0 0 auto; color: #cf9d38; font-size: 11px; }
    .mp-file-glyph { flex: 0 0 auto; color: var(--dsw-alias-brand-primary); }
    .mp-tree-name { min-width: 0; text-overflow: ellipsis; white-space: nowrap; overflow: hidden; }
    .mp-tree-count { margin-left: auto; flex: 0 0 auto; color: var(--dsw-alias-label-secondary); font-size: 10px; font-variant-numeric: tabular-nums; }
    .mp-theme-control { flex: 0 0 auto; padding: 3px 6px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 5px; background: var(--dsw-alias-bg-layer-1); font-size: 10px; color: var(--dsw-alias-label-secondary); cursor: pointer; }
    .mp-chat-pane { flex: 1 1 auto; }
    .mp-chat-pane .mp-pane-head { padding-inline: 12px; }
    .mp-chat-native { flex: 1 1 auto; min-width: 0; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
    .mp-chat-native > * { flex: 1 1 auto; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
    .mp-chat-native-state { flex: 1 1 auto; display: grid; place-items: center; gap: 6px; padding: 18px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.5; text-align: center; }
    .mp-chat-mark { color: var(--dsw-alias-brand-primary); }
    .mp-agent-state { color: var(--dsw-alias-label-secondary); font-size: 10px; white-space: nowrap; }
    .mp-agent-state.is-running { color: #278455; font-weight: 600; }
    .mp-chat-context { flex: 0 0 auto; padding: 6px 12px; border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 10px; line-height: 1.35; color: var(--dsw-alias-label-secondary); text-overflow: ellipsis; white-space: nowrap; overflow: hidden; }
    .mp-chat-setup { flex: 0 0 auto; display: flex; flex-direction: column; gap: 4px; padding: 5px 12px 6px; border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 10px; line-height: 1.35; color: var(--dsw-alias-label-secondary); }
    .mp-chat-guide > summary { display: flex; align-items: center; gap: 6px; min-width: 0; cursor: pointer; list-style: none; }
    .mp-chat-guide > summary::-webkit-details-marker { display: none; }
    .mp-chat-guide-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mp-chat-guide-dot { flex: 0 0 auto; width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-border-l2); }
    .mp-chat-guide-dot.is-ok { background: #278455; }
    .mp-chat-guide-dot.is-none { background: #c58b2a; }
    .mp-chat-guide-body { margin-top: 4px; padding: 6px 8px; border-radius: 6px; background: var(--dsw-alias-bg-layer-1); }
    .mp-chat-guide-body p { margin: 4px 0 0; }
    .mp-chat-guide-body ul { display: flex; flex-direction: column; gap: 2px; margin: 0; padding: 0; list-style: none; }
    .mp-chat-guide-body li { display: flex; justify-content: space-between; gap: 8px; }
    .mp-chat-guide-body code { min-width: 0; overflow-wrap: anywhere; font-family: Consolas, "Courier New", monospace; font-size: 10px; }
    .mp-chat-guide-body li span { flex: 0 0 auto; }
    .mp-chat-guide-warn { color: #a65a1f; }
    .mp-chat-mode-warning { color: #8a5a13; }
    .mp-chat-mode-chip { padding: 1px 6px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; font-size: 9.5px; white-space: nowrap; }
    .mp-chat-setup-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 10px; }
    .mp-chat-setup-button { padding: 2px 7px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 5px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 10px; line-height: 1.4; cursor: pointer; }
    .mp-chat-setup-button:hover { border-color: var(--dsw-alias-brand-primary); }
    .mp-chat-setup-button:disabled { opacity: 0.6; cursor: default; }
    .mp-chat-setup-toggle { display: inline-flex; align-items: center; gap: 4px; font-size: 10px; color: var(--dsw-alias-label-secondary); cursor: pointer; }
    .mp-chat-setup-toggle input { width: 11px; height: 11px; margin: 0; }
    .mp-chat-inline-action { padding: 0; border: 0; background: transparent; color: var(--dsw-alias-brand-primary); font: inherit; text-decoration: underline; cursor: pointer; }
    .mp-chat-checks > summary { display: flex; align-items: center; gap: 6px; cursor: pointer; }
    .mp-chat-checks-count { padding: 0 5px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); font-size: 9px; }
    .mp-chat-checks-body { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; margin-top: 4px; }
    .mp-checks-summary.is-ok { color: #278455; }
    .mp-checks-summary.is-fail { color: #b24848; }
    .mp-checks-list { display: flex; flex-direction: column; gap: 3px; width: 100%; margin: 0; padding: 0; list-style: none; }
    .mp-checks-row { display: flex; justify-content: space-between; gap: 8px; }
    .mp-checks-list li.is-fail .mp-checks-row { color: #b24848; }
    .mp-checks-list pre { max-height: 180px; margin: 3px 0; padding: 6px; overflow: auto; border-radius: 6px; background: var(--dsw-alias-bg-layer-1); font-family: Consolas, "Courier New", monospace; font-size: 10px; line-height: 1.4; white-space: pre-wrap; overflow-wrap: anywhere; }
    .mp-chat-transcript { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 10px; display: flex; flex-direction: column; gap: 10px; }
    .mp-chat-transcript:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
    .mp-chat-empty { display: flex; flex-direction: column; align-items: flex-start; gap: 9px; padding: 12px 4px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.55; }
    .mp-chat-empty strong { color: var(--dsw-alias-label-primary); font-size: 12px; }
    .mp-chat-empty-icon { color: var(--dsw-alias-brand-primary); font-size: 21px; }
    .mp-chat-message { min-width: 0; }
    .mp-chat-message-head { font-size: 10px; color: var(--dsw-alias-label-secondary); margin-bottom: 4px; font-weight: 600; }
    .mp-chat-message-copy { font-size: 12px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; padding: 9px 10px; border-radius: 8px; background: var(--dsw-alias-bg-layer-1); }
    .mp-chat-message.is-user .mp-chat-message-copy { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, var(--dsw-alias-bg-base)); }
    .mp-chat-thinking { font-size: 11px; color: var(--dsw-alias-label-secondary); }
    .mp-chat-compose { flex: 0 0 auto; padding: 8px; border-top: 1px solid var(--dsw-alias-border-l1); }
    .mp-chat-compose textarea { display: block; width: 100%; min-height: 62px; resize: vertical; border: 1px solid var(--dsw-alias-border-l2); border-radius: 7px; padding: 8px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 1.5; }
    .mp-chat-compose textarea:focus { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -1px; }
    .mp-chat-compose textarea:disabled { opacity: 0.75; }
    .mp-chat-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 7px; }
    .mp-chat-send, .mp-chat-stop { padding: 6px 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); font-size: 11px; cursor: pointer; }
    .mp-chat-send { color: white; background: var(--dsw-alias-brand-primary); border-color: transparent; font-weight: 600; }
    /* DSH's generic disabled-button rule is more specific than an ordinary class
       selector and was painting the disabled Send label in its own fill colour.
       Keep the word "Send to agent" readable: it is disabled only until you type. */
    .mp-root .mp-chat-send:disabled { opacity: 0.6; color: #fff !important; background: var(--dsw-alias-brand-primary) !important; border-color: transparent !important; }
    .mp-chat-stop { color: #b34b4b; }
    .mp-chat-model { min-width: 0; max-width: 114px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 10px; color: var(--dsw-alias-label-secondary); }
    .mp-chat-shortcut { flex: 1 0 100%; font-size: 10px; color: var(--dsw-alias-label-secondary); }
    .mp-chat-notice { padding: 7px 10px; font-size: 11px; line-height: 1.4; color: var(--dsw-alias-label-secondary); }
    .mp-chat-error { color: #b24848; }
    .mp-chat-error button { margin-left: 8px; border: 0; background: transparent; text-decoration: underline; color: inherit; cursor: pointer; }
    .mp-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
    @keyframes mp-explorer-in { from { transform: translateX(-12px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
    @container (max-width: 1050px) {
      .mp-workspace { --mp-chat-w: 244px; }
      .mp-deck-path { display: none; }
      .mp-brand-title, .mp-vsep { display: none; }
    }
    @container (max-width: 920px) {
      .mp-workspace { --mp-chat-w: 220px; }
    }
    @container (max-width: 760px) {
      .mp-root { overflow: auto; height: auto; min-height: 100%; }
      .mp-shell { flex: 0 0 auto; flex-direction: column; overflow: visible; }
      .mp-shell > .mp-content { width: 100%; flex: 0 0 auto; overflow: visible; }
      .mp-workspace { display: flex !important; flex-direction: column; height: auto !important; }
      .mp-workspace .mp-preview-pane { order: 1; flex: 0 0 360px; height: 360px; border-top: 0; border-bottom: 1px solid var(--dsw-alias-border-l1); }
      .mp-workspace .mp-editor-pane { order: 2; flex: 0 0 360px; height: 360px; border-top: 0; }
      .mp-workspace .mp-workbench-side.is-chat { order: 3; width: 100% !important; flex: 0 0 360px; height: 360px; border-left: 0; border-top: 1px solid var(--dsw-alias-border-l1); }
      .mp-explorer-drawer { width: min(320px, 100%); }
    }
    @container (max-width: 640px) {
      .mp-topbar { gap: 7px; padding-left: 10px; padding-right: 10px; }
      .mp-topbar-right { gap: 7px; }
      .mp-files-label { display: none; }
      .mp-save-label { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
      .mp-mode-button { padding-left: 6px; padding-right: 6px; }
      .mp-deck-tray-inner { padding-inline: 10px; gap: 8px; align-items: flex-start; }
      .mp-deck-tray-label { padding-top: 8px; }
      .mp-preview-toolbar { flex-wrap: wrap; }
      .mp-preview-controls { justify-content: flex-start; }
      .mp-empty { padding: 20px 14px 32px; }
      .mp-empty-hero { gap: 12px; }
      .mp-empty-title { font-size: 21px; }
      .mp-overlay-inner { padding: 12px; }
      .mp-github-overlay { padding: 8px; }
      .mp-github-head { padding: 12px 12px 10px; }
      .mp-github-body { padding: 11px 12px 13px; }
      .mp-github-form-row { grid-template-columns: 1fr; }
      .mp-github-account-row { align-items: flex-start; flex-direction: column; }
      .mp-github-section-head { flex-direction: column; }
      .mp-deck-github-button span { display: none; }
      .mp-deck-export-button .mp-export-label { display: none; }
      .mp-home-page { padding: 18px 12px 30px; }
      .mp-home-card { padding: 22px 16px; border-radius: 14px; }
      .mp-home-head { flex-wrap: wrap; gap: 12px; }
      .mp-home-title { font-size: 23px; }
      .mp-home-close { margin-left: 0; }
      .mp-home-overlay { align-items: flex-start; padding: 12px; overflow: hidden; }
      .mp-home-option { flex-wrap: wrap; align-items: flex-start; }
      .mp-home-option-copy { flex-basis: calc(100% - 54px); }
      .mp-home-option-copy code { white-space: normal; overflow-wrap: anywhere; }
      .mp-home-use, .mp-home-current-badge { margin-left: 49px; }
      .mp-home-button-name { max-width: 105px; }
      .mp-empty-home-actions .mp-empty-actions { justify-content: flex-start; }
    }
    @media (prefers-reduced-motion: reduce) {
      .mp-spinner { animation: none; }
      .mp-root * { scroll-behavior: auto !important; }
    }
    `;

    // src/markdown-highlight.js
    var HIGHLIGHT_THEMES = {
      light: {
        plain: "#1f1f1f",
        comment: "#008000",
        heading: "#0000ff",
        link: "#af00db",
        markup: "#795e26",
        keyword: "#0000ff",
        type: "#267f99",
        variable: "#001080",
        math: "#098658",
        tag: "#800000",
        attribute: "#e50000",
        string: "#a31515",
        number: "#098658",
        cssProperty: "#0451a5",
        cssValue: "#a31515",
        gutter: "#6e7681",
        activeGutter: "#1f1f1f",
        selection: "#add6ff"
      },
      dark: {
        plain: "#d4d4d4",
        comment: "#6a9955",
        heading: "#569cd6",
        link: "#c586c0",
        markup: "#dcdcaa",
        keyword: "#569cd6",
        type: "#4ec9b0",
        variable: "#9cdcfe",
        math: "#b5cea8",
        tag: "#569cd6",
        attribute: "#9cdcfe",
        string: "#ce9178",
        number: "#b5cea8",
        cssProperty: "#9cdcfe",
        cssValue: "#ce9178",
        gutter: "#6e7681",
        activeGutter: "#d4d4d4",
        selection: "#264f78"
      }
    };
    function tokenizeMarkdown(text) {
      const tokens = [];
      const push = (start, end, kind) => {
        if (end > start) tokens.push({ start, end, kind });
      };
      let pos = 0;
      let inStyle = false;
      let cssComment = false;
      let inComment = false;
      let inFence = null;
      let inLatex = false;
      while (pos < text.length) {
        const lineStart = pos;
        let lineEnd = text.indexOf("\n", pos);
        if (lineEnd < 0) lineEnd = text.length;
        const line = text.slice(lineStart, lineEnd);
        if (pos === 0 && /^---\s*$/.test(line)) {
          push(lineStart, lineEnd, "comment");
          pos = Math.min(lineEnd + 1, text.length);
          while (pos < text.length) {
            let closing = text.indexOf("\n", pos);
            if (closing < 0) closing = text.length;
            const yamlLine = text.slice(pos, closing);
            if (/^---\s*$/.test(yamlLine)) {
              push(pos, closing, "comment");
              pos = Math.min(closing + 1, text.length);
              break;
            }
            for (const match of yamlLine.matchAll(/(^|\s)([A-Za-z_][\w-]*)(:)|("[^"\n]*"|'[^'\n]*')|(\b(?:true|false)\b)|(\b[0-9.]+\b)/g)) {
              const start = pos + match.index;
              for (const kind of ["cssProperty", "string", "keyword", "number"]) {
                const value = match[kind === "cssProperty" ? 2 : kind === "string" ? 4 : kind === "keyword" ? 5 : 6];
                if (value) push(start + match[0].indexOf(value), start + match[0].indexOf(value) + value.length, kind);
              }
            }
            pos = Math.min(closing + 1, text.length);
          }
        }
        if (pos === 0) break;
        break;
      }
      const addInline = (from, to) => {
        const methods = /`([^`\n]+)`|\$\$([^$\n]+)\$\$|\$([^$\n]+)\$|!?\[([^\]\n]+)\]\(([^)\n]*)\)|(\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_)/g;
        for (const m of text.slice(from, to).matchAll(methods)) {
          const start = from + m.index;
          if (m[1]) {
            push(start, start + 1, "tag");
            push(start + 1, start + m[0].length - 1, "markup");
            push(start + m[0].length - 1, start + m[0].length, "tag");
          } else if (m[2] || m[3]) {
            push(start, start + m[0].length, "math");
          } else if (m[4] !== void 0) {
            const labelEnd = start + m[0].indexOf("]");
            push(start, labelEnd, "markup");
            push(labelEnd, start + m[0].length, "link");
          } else if (m[6]) {
            push(start, start + (m[0].startsWith("**") || m[0].startsWith("__") ? 2 : 1), "tag");
            push(start + 2, start + m[0].length - 2, "markup");
            push(start + m[0].length - 2, start + m[0].length, "tag");
          }
        }
      };
      while (pos < text.length) {
        let end = text.indexOf("\n", pos);
        if (end < 0) end = text.length;
        const line = text.slice(pos, end);
        const fence = /^ {0,3}(`{3,}|~{3,})/.exec(line);
        if (inFence !== null) {
          push(pos, end, "string");
          if (fence && fence[1][0] === inFence[0] && fence[1].length >= inFence.length) inFence = null;
          pos = Math.min(end + 1, text.length);
          continue;
        }
        if (fence) {
          push(pos, end, "keyword");
          inFence = fence[1];
          pos = Math.min(end + 1, text.length);
          continue;
        }
        if (/^(?:---|___|\*\*\*)\s*$/.test(line)) {
          push(pos, end, "keyword");
          pos = Math.min(end + 1, text.length);
          continue;
        }
        const heading = /^ {0,3}#{1,6}(?:\s|$)/.exec(line);
        if (heading) {
          push(pos, pos + heading[0].length, "keyword");
          push(pos + heading[0].length, end, "heading");
        }
        if (/^\s*<style\b/i.test(line)) inStyle = true;
        if (inStyle) {
          let i = 0;
          while (i < line.length) {
            if (cssComment) {
              const close = line.indexOf("*/", i);
              const finish = close < 0 ? line.length : close + 2;
              push(pos + i, pos + finish, "comment");
              i = finish;
              if (close >= 0) cssComment = false;
            } else {
              const start = line.indexOf("/*", i);
              const textEnd = start < 0 ? line.length : start;
              const css = line.slice(i, textEnd);
              for (const m of css.matchAll(/([A-Za-z-][\w-]*)(\s*:\s*)([^;{}]+)/g)) {
                const at = pos + i + m.index;
                if (m[1]) {
                  push(at, at + m[1].length, "cssProperty");
                  push(at + m[0].length - m[3].length, at + m[0].length, "cssValue");
                }
              }
              if (start >= 0) {
                push(pos + start, pos + start + 2, "comment");
                i = start + 2;
                cssComment = true;
              } else break;
            }
          }
          if (/<\/style\s*>/i.test(line)) inStyle = false;
          pos = Math.min(end + 1, text.length);
          continue;
        }
        const htmlComment = line.startsWith("<!--");
        const continuedComment = htmlComment || inComment;
        if (continuedComment) {
          push(pos, end, "comment");
          if (line.includes("-->")) inComment = false;
        } else {
          const quote = /^\s*(>\s*)+/.exec(line);
          if (quote) push(pos, pos + quote[0].length, "keyword");
          if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(line)) {
            const m = /^\s*(?:[-*+]|\d+[.)])\s+/.exec(line);
            push(pos, pos + m[0].length, "keyword");
          }
          if (!heading && !continuedComment) addInline(pos, end);
          if (/^\s*<!--/.test(line) || /^\s*<[^>\n]+>/.test(line)) {
            for (const m of line.matchAll(/<\/?[a-zA-Z][\w-]*|(?<=\s)[\w-]+(?==)|>/g)) push(pos + m.index, pos + m.index + m[0].length, m[0] === ">" ? "tag" : "tag");
          }
        }
        if (htmlComment && !line.includes("-->")) inComment = true;
        pos = Math.min(end + 1, text.length);
      }
      return tokens;
    }
    function tokenColor(kind, palette) {
      return palette[kind] ?? palette.plain;
    }

    // src/agent-chat.jsx
    var import_react = __toESM(require("react"), 1);
    var h = import_react.default.createElement;
    var SESSION_WARMUP_ENDPOINT = "/api/marp-preview/session-warmup";
    var SESSION_REGISTER_ENDPOINT = "/api/marp-preview/session-register";
    var SETUP_API_BASE = "/api/marp-preview";
    var DECK_AGENT_PRESET = "standard";
    var STRICT_GUIDANCE_KEY = "dsh.marp-live-preview.strict-guidance";
    var GUIDANCE_TEMPLATE_TITLE = "Marp guidance context";
    var guidanceTemplates = /* @__PURE__ */ new Map();
    async function setupRequest(path, { method = "GET", body } = {}) {
      const headers = body === void 0 ? void 0 : { "Content-Type": "application/json" };
      let response;
      try {
        response = await fetch(`${SETUP_API_BASE}${path}`, {
          method,
          headers,
          body: body === void 0 ? void 0 : JSON.stringify(body),
          credentials: "same-origin",
          cache: "no-store"
        });
      } catch {
        throw new Error("Could not reach the Marp preview service.");
      }
      let payload = {};
      try {
        payload = await response.json();
      } catch {
      }
      if (!response.ok || payload?.ok !== true) {
        throw new Error(payload?.message || `Request failed (${response.status}).`);
      }
      return payload;
    }
    function useStrictGuidancePreference() {
      const [strict, setStrict] = (0, import_react.useState)(() => {
        try {
          return localStorage.getItem(STRICT_GUIDANCE_KEY) === "1";
        } catch {
          return false;
        }
      });
      const update = (0, import_react.useCallback)((value) => {
        setStrict(Boolean(value));
        try {
          localStorage.setItem(STRICT_GUIDANCE_KEY, value ? "1" : "0");
        } catch {
        }
      }, []);
      return [strict, update];
    }
    function useWorkspaceGuidance(workspaceId) {
      const [state, setState] = (0, import_react.useState)({ status: "idle", guidance: null, error: "" });
      (0, import_react.useEffect)(() => {
        if (!workspaceId) {
          setState({ status: "idle", guidance: null, error: "" });
          return void 0;
        }
        let cancelled = false;
        setState({ status: "loading", guidance: null, error: "" });
        const load = async () => {
          try {
            const payload = await setupRequest("/guidance");
            if (cancelled) return;
            setState((previous) => {
              if (previous.status === "ready" && JSON.stringify(previous.guidance) === JSON.stringify(payload.guidance ?? null)) return previous;
              return { status: "ready", guidance: payload.guidance ?? null, error: "" };
            });
          } catch (error) {
            if (cancelled) return;
            setState((previous) => previous.status === "ready" ? previous : { status: "error", guidance: null, error: error?.message || String(error) });
          }
        };
        void load();
        const timer = window.setInterval(load, 5e3);
        return () => {
          cancelled = true;
          window.clearInterval(timer);
        };
      }, [workspaceId]);
      return state;
    }
    function formatGuidanceBytes(bytes) {
      if (!Number.isFinite(bytes)) return "";
      if (bytes < 1024) return `${bytes} B`;
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    async function resolveDeckPreset(remotes) {
      const requested = DECK_AGENT_PRESET;
      if (!remotes?.agentPresets?.list) return { id: requested, requested, checked: false, fallback: false };
      try {
        const listed = await remotes.agentPresets.list();
        if (listed?.ok === false) throw new Error(listed.error?.message || "preset roster unavailable");
        const rows = listed?.value?.presets ?? listed?.presets ?? [];
        const standard = rows.find((row) => row.id === requested && !row.broken);
        const chosen = standard ?? rows.find((row) => row.isDefault && !row.broken) ?? rows.find((row) => !row.broken);
        if (!chosen) {
          return { id: requested, requested, checked: true, fallback: false, warning: "No usable agent mode was found; using the DSH default." };
        }
        let loadsGuidance = null;
        let hasFileTools = null;
        try {
          const read = typeof remotes.agentPresets.read === "function" ? await remotes.agentPresets.read(chosen.id) : null;
          if (read?.ok === true) {
            const content = read.value?.content ?? read.content ?? "";
            loadsGuidance = content.includes("@deepseek-ai/dsh-agent-instructions");
            hasFileTools = content.includes("@deepseek-ai/dsh-tool-fs") && (content.includes("@deepseek-ai/dsh-tool-pwsh") || content.includes("@deepseek-ai/dsh-tool-bash"));
          }
        } catch {
        }
        return {
          id: chosen.id,
          requested,
          checked: true,
          fallback: chosen.id !== requested,
          label: chosen.name || chosen.id,
          loadsGuidance,
          hasFileTools,
          warning: chosen.id !== requested ? `Standard mode is unavailable; using ${chosen.name || chosen.id}.` : ""
        };
      } catch (error) {
        return { id: requested, requested, checked: false, fallback: false, warning: `Could not check agent modes: ${error?.message || error}` };
      }
    }
    async function createDeckChatSession(sessions, remotes, workspaceId) {
      const choice = await resolveDeckPreset(remotes);
      const request = { workspaceId, sessionId: globalThis.crypto.randomUUID() };
      if (choice.id) request.agentPreset = choice.id;
      try {
        const id = await sessions.create(request);
        return { id, preset: choice };
      } catch (error) {
        if (!request.agentPreset) throw error;
        const retry = { workspaceId, sessionId: globalThis.crypto.randomUUID() };
        const id = await sessions.create(retry);
        return {
          id,
          preset: {
            ...choice,
            id: void 0,
            fallback: true,
            warning: `Standard mode could not be used (${error?.message || "the preset was refused"}); using the DSH default.`
          }
        };
      }
    }
    function forgetWorkspaceGuidanceTemplate(workspaceId) {
      if (typeof workspaceId === "string" && workspaceId) guidanceTemplates.delete(workspaceId);
    }
    async function primeWorkspaceGuidanceTemplate(bridge, workspaceId, labels = {}) {
      const { sessions, remotes, workspaces } = bridge ?? {};
      const created = await createDeckChatSession(sessions, remotes, workspaceId);
      const templateId = created.id;
      const reference = sessions.retain(templateId, { source: "gateway", facets: { conversation: true } });
      try {
        await reference.ready;
        await prepareAgentForInput(templateId, labels?.failed);
        try {
          await remotes?.session?.rename?.({ sessionId: templateId, title: GUIDANCE_TEMPLATE_TITLE });
        } catch {
        }
        try {
          await workspaces?.archiveSession?.(templateId);
        } catch {
        }
        return { id: templateId, preset: created.preset };
      } catch (error) {
        try {
          await workspaces?.archiveSession?.(templateId);
        } catch {
        }
        throw error;
      } finally {
        reference.release();
      }
    }
    async function ensureWorkspaceGuidanceTemplate(bridge, workspaceId, labels = {}, guidanceHash = "") {
      const key = String(workspaceId);
      const existing = guidanceTemplates.get(key);
      if (existing) {
        if (existing.hash && guidanceHash && existing.hash !== guidanceHash) guidanceTemplates.delete(key);
        else {
          if (!existing.hash && guidanceHash) existing.hash = guidanceHash;
          return existing.promise;
        }
      }
      const entry = { hash: guidanceHash || "", promise: null };
      entry.promise = primeWorkspaceGuidanceTemplate(bridge, workspaceId, labels);
      guidanceTemplates.set(key, entry);
      try {
        return await entry.promise;
      } catch (error) {
        if (guidanceTemplates.get(key) === entry) guidanceTemplates.delete(key);
        throw error;
      }
    }
    async function prepareAgentForInput(sessionId, failedMessage = "") {
      const response = await fetch(SESSION_WARMUP_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId })
      });
      let payload = {};
      try {
        payload = await response.json();
      } catch {
      }
      if (!response.ok || payload?.ok === false) {
        throw new Error(payload?.message || failedMessage || `The agent could not finish reading AGENTS.md (HTTP ${response.status}).`);
      }
      return true;
    }
    async function registerDeckSession(sessionId) {
      if (typeof sessionId !== "string" || !sessionId) return false;
      try {
        const response = await fetch(SESSION_REGISTER_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId }),
          credentials: "same-origin",
          cache: "no-store"
        });
        return response.ok;
      } catch {
        return false;
      }
    }
    function setComposerBlock(conversation, sessionId, reason) {
      const blocks = conversation?.blocks;
      if (!sessionId || !blocks || typeof blocks.set !== "function") return false;
      try {
        blocks.set(sessionId, reason ? { reason } : void 0);
        return true;
      } catch {
        return false;
      }
    }
    function createChatBridge(ctx) {
      const sessions = ctx.get("sessions");
      const remotes = ctx.get("remote");
      const dirs = ctx.get("modelDirectories");
      const conversation = ctx.get("conversation");
      const workspaces = ctx.get("workspaces");
      return { sessions, remotes, dirs, conversation, workspaces };
    }
    function conversationTitle(path) {
      return `Marp \xB7 ${String(path).split(/[\\/]/).pop().replace(/\.md$/i, "")}`.slice(0, 120);
    }
    function eventSourceRead(eventSource) {
      if (!eventSource) return [];
      return eventSource.getSnapshot().entries ?? [];
    }
    function receiveMessages(eventSource) {
      if (!eventSource) return [];
      const rows = [];
      const streaming = /* @__PURE__ */ new Map();
      for (const row of eventSourceRead(eventSource)) {
        const event = row.event;
        if (!event) continue;
        if (row.type === "transient" && event.type === "assistant/live-chunk") {
          const chunk = event.data?.chunk;
          const id = `live-${event.data?.attemptId ?? event.data?.turn ?? "stream"}`;
          if (!streaming.has(id)) streaming.set(id, { id, role: "assistant", text: "", time: event.time, streaming: true });
          if (chunk?.type === "text-delta") streaming.get(id).text += chunk.text ?? "";
        } else if (event.type === "user/message") {
          if (event.data?.source?.kind !== "user") continue;
          const text = (event.data?.content ?? []).filter((part) => part?.type === "text").map((part) => part.text).join("\n");
          if (text.trim()) rows.push({ id: `user-${event.seq}`, role: "user", text, time: event.time });
        } else if (event.type === "assistant/message") {
          const text = (event.data?.message?.content ?? event.data?.content ?? []).filter((part) => part?.type === "text").map((part) => part.text).join("\n");
          if (text.trim()) rows.push({ id: `assistant-${event.seq}`, role: "assistant", text, time: event.time, interrupted: Boolean(event.data?.interrupted) });
        }
      }
      for (const live of streaming.values()) if (live.text.trim()) rows.push(live);
      return rows;
    }
    function useDeckChats(bridge, deck, nativeChat = false, labels = {}, strictGuidance = false, guidanceHash = "") {
      const { sessions, remotes, dirs, conversation, workspaces } = bridge ?? {};
      const [chats, setChats] = (0, import_react.useState)({});
      const [tick, setTick] = (0, import_react.useState)(0);
      const attachedRef = (0, import_react.useRef)(/* @__PURE__ */ new Map());
      const adoptedSessionRef = (0, import_react.useRef)(/* @__PURE__ */ new Map());
      const adoptedPresetRef = (0, import_react.useRef)(/* @__PURE__ */ new Map());
      const labelsRef = (0, import_react.useRef)(labels);
      labelsRef.current = labels;
      const strictRef = (0, import_react.useRef)(strictGuidance);
      strictRef.current = strictGuidance;
      const guidanceHashRef = (0, import_react.useRef)(guidanceHash);
      guidanceHashRef.current = guidanceHash;
      const deckRef = (0, import_react.useRef)(deck);
      deckRef.current = deck;
      const ready = Boolean(sessions && remotes?.session);
      const observeEvents = !nativeChat;
      const deckPath = deck?.path;
      const notify = (0, import_react.useCallback)(() => setTick((n) => n + 1), []);
      const getChat = (0, import_react.useCallback)((path) => {
        if (!ready || !path) return null;
        const known = attachedRef.current.get(path);
        if (known) return known.promise;
        const active2 = deckRef.current?.path === path ? deckRef.current : null;
        const chat = {
          path,
          ready: false,
          reference: null,
          session: null,
          promise: null,
          error: "",
          deck: active2?.workspaceId ? { path, workspaceId: active2.workspaceId, relativePath: active2.relativePath } : null
        };
        attachedRef.current.set(path, chat);
        setChats((all) => ({ ...all, [path]: { ...all[path], path, state: "starting", ready: false, warming: false, reference: null, error: "" } }));
        chat.promise = (async () => {
          try {
            const workspaceId = chat.deck?.workspaceId;
            if (!workspaceId) throw new Error("This deck does not have a workspace for a coding agent.");
            const adoptedId = adoptedSessionRef.current.get(path);
            const strictAtStart = strictRef.current;
            let warmedByTemplate = false;
            let id = adoptedId;
            if (!id) {
              if (strictAtStart && typeof sessions.fork === "function") {
                setChats((all) => all[path] ? {
                  ...all,
                  [path]: { ...all[path], path, state: "warming", ready: false, warming: true, reference: null, error: "" }
                } : all);
                const template = await ensureWorkspaceGuidanceTemplate(
                  { sessions, remotes, workspaces },
                  workspaceId,
                  labelsRef.current,
                  guidanceHashRef.current
                );
                if (attachedRef.current.get(path) !== chat) return null;
                id = await sessions.fork({ sessionId: template.id });
                chat.presetChoice = template.preset;
                warmedByTemplate = true;
              } else {
                const created = await createDeckChatSession(sessions, remotes, workspaceId);
                id = created.id;
                chat.presetChoice = created.preset;
              }
            } else {
              chat.presetChoice = adoptedPresetRef.current.get(path) ?? null;
            }
            if (attachedRef.current.get(path) !== chat) return null;
            await registerDeckSession(id);
            const reference = sessions.retain(id, { source: "gateway", facets: { conversation: true } });
            chat.reference = reference;
            await reference.ready;
            if (attachedRef.current.get(path) !== chat) {
              reference.release();
              return null;
            }
            const session = reference.binding.session;
            chat.session = session;
            chat.sessionId = id;
            if (!adoptedId && strictAtStart && !warmedByTemplate) {
              const blockReason = labelsRef.current?.preparing || "Reading AGENTS.md\u2026";
              chat.composerBlocked = setComposerBlock(conversation, id, blockReason);
              setChats((all) => all[path] ? {
                ...all,
                [path]: {
                  ...all[path],
                  path,
                  state: "warming",
                  ready: false,
                  warming: true,
                  reference: chat.composerBlocked ? reference : null,
                  error: ""
                }
              } : all);
              try {
                await prepareAgentForInput(id, labelsRef.current?.failed);
              } catch (error) {
                if (chat.composerBlocked) {
                  setComposerBlock(conversation, id, null);
                  chat.composerBlocked = false;
                }
                if (attachedRef.current.get(path) === chat) attachedRef.current.delete(path);
                try {
                  chat.dispose?.();
                } catch {
                }
                try {
                  reference.release();
                } catch {
                }
                setChats((all) => all[path] ? {
                  ...all,
                  [path]: {
                    ...all[path],
                    path,
                    state: "error",
                    ready: false,
                    warming: false,
                    reference: null,
                    error: error?.message || String(error)
                  }
                } : all);
                return null;
              }
              if (chat.composerBlocked) {
                setComposerBlock(conversation, id, null);
                chat.composerBlocked = false;
              }
              if (attachedRef.current.get(path) !== chat) {
                reference.release();
                return null;
              }
            }
            const sync = () => {
              const snap = session.getSnapshot();
              const next = {
                path,
                sessionId: id,
                ready: true,
                warming: false,
                reference,
                state: snap.running ? "running" : "ready",
                running: Boolean(snap.running),
                openState: snap.openState,
                error: snap.promptError?.error?.message || snap.lastAgentError || snap.openError?.message || "",
                title: conversationTitle(path),
                deck: chat.deck,
                preset: chat.presetChoice ?? null
              };
              setChats((all) => {
                const previous = all[path];
                if (previous?.ready === true && previous.sessionId === id && previous.reference === reference && previous.warming === false && previous.running === next.running && previous.state === next.state && previous.openState === next.openState && previous.error === next.error && previous.title === next.title && previous.deck === next.deck && previous.preset === next.preset) return all;
                return { ...all, [path]: { ...previous, ...next } };
              });
            };
            chat.dispose = session.subscribe(sync);
            if (observeEvents) chat.disposeEvents = session.eventSource.subscribe(notify);
            chat.ready = true;
            sync();
            if (!nativeChat && dirs?.directoryFor) {
              try {
                chat.modelDirectory = dirs.directoryFor(id);
                chat.disposeModel = chat.modelDirectory.store.subscribe(notify);
                await chat.modelDirectory.load();
                notify();
              } catch {
              }
            }
            void remotes.session.rename({ sessionId: id, title: conversationTitle(path) }).catch(() => {
            });
            return chat;
          } catch (error) {
            if (attachedRef.current.get(path) === chat) attachedRef.current.delete(path);
            try {
              chat.reference?.release();
            } catch {
            }
            setChats((all) => ({
              ...all,
              [path]: { ...all[path], path, state: "error", ready: false, warming: false, reference: null, error: error?.message || String(error) }
            }));
            return null;
          }
        })();
        return chat.promise;
      }, [ready, sessions, remotes, dirs, conversation, workspaces, nativeChat, observeEvents]);
      const retry = (0, import_react.useCallback)((path) => {
        const chat = attachedRef.current.get(path);
        if (chat) {
          if (chat.composerBlocked && chat.sessionId) setComposerBlock(conversation, chat.sessionId, null);
          try {
            chat.dispose?.();
          } catch {
          }
          try {
            chat.disposeEvents?.();
          } catch {
          }
          try {
            chat.disposeModel?.();
          } catch {
          }
          try {
            chat.reference?.release?.();
          } catch {
          }
        }
        attachedRef.current.delete(path);
        setChats((all) => {
          if (!all[path]) return all;
          const next = { ...all };
          delete next[path];
          return next;
        });
        return getChat(path);
      }, [conversation, getChat]);
      (0, import_react.useEffect)(() => {
        if (!ready || !deckPath) return;
        if (adoptedSessionRef.current.has(deckPath)) void getChat(deckPath);
      }, [ready, deckPath, getChat]);
      (0, import_react.useEffect)(() => () => {
        for (const chat of attachedRef.current.values()) {
          if (chat.composerBlocked && chat.sessionId) setComposerBlock(conversation, chat.sessionId, null);
          chat.dispose?.();
          chat.disposeEvents?.();
          chat.disposeModel?.();
          chat.reference?.release?.();
        }
        attachedRef.current.clear();
      }, [conversation]);
      const active = deckPath ? chats[deckPath] ?? { path: deckPath, ready: false, state: "idle", warming: false } : null;
      const engine = (0, import_react.useMemo)(() => {
        const chat = deckPath ? attachedRef.current.get(deckPath) : null;
        return chat?.session && !nativeChat ? {
          messages: receiveMessages(chat.session.eventSource),
          snapshot: chat.session.getSnapshot(),
          title: active?.title ?? conversationTitle(deckPath),
          model: chat.modelDirectory?.store.getSnapshot() ?? null
        } : {
          messages: [],
          snapshot: null,
          title: active?.title ?? (deckPath ? conversationTitle(deckPath) : ""),
          model: null
        };
      }, [deckPath, tick, active?.ready, active?.running, dirs, nativeChat]);
      const ensure = (0, import_react.useCallback)(async (path) => {
        const chat = await getChat(path);
        return chat?.ready ? chat : null;
      }, [getChat]);
      const start = (0, import_react.useCallback)((path) => path ? getChat(path) : null, [getChat]);
      const addDeckReference = (0, import_react.useCallback)(async (path, text) => {
        if (!path || !text) return false;
        try {
          const chat = await ensure(path);
          const binding = chat?.reference?.binding;
          const input = conversation?.input;
          if (!binding || !input || typeof input.requestDraftInitialization !== "function") return false;
          return input.requestDraftInitialization(binding, { prompt: text, whenDraftExists: "append" }) === "applied";
        } catch {
          return false;
        }
      }, [ensure, conversation]);
      const adoptSession = (0, import_react.useCallback)((path, sessionId, deckInfo, preset = null) => {
        if (typeof path === "string" && path && typeof sessionId === "string" && sessionId) {
          adoptedSessionRef.current.set(path, sessionId);
          if (preset) adoptedPresetRef.current.set(path, preset);
        }
      }, []);
      const prompt = (0, import_react.useCallback)(async (path, text) => {
        const chat = await ensure(path);
        if (!chat?.session) throw new Error("The coding agent could not start for this deck.");
        const sessionId = chat.session.sessionId;
        try {
          const result = await remotes.session.prompt({
            sessionId,
            mode: "queue",
            requestId: `marp-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`,
            content: [{ type: "text", text }],
            clientTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
          });
          if (result?.ok === false) throw new Error(result.error?.message || result.error?.code || "The coding agent rejected the prompt.");
          return true;
        } catch (error) {
          const message = error?.message || String(error);
          setChats((all) => ({ ...all, [path]: { ...all[path], path, error: message } }));
          throw error;
        }
      }, [ensure, remotes]);
      const cancel = (0, import_react.useCallback)(async (path) => {
        const chat = attachedRef.current.get(path);
        if (!chat?.session) return;
        const result = await remotes.session.cancel({ sessionId: chat.session.sessionId });
        if (result?.ok === false) throw new Error(result.error?.message || "Cancellation failed.");
      }, [remotes]);
      const dismissError = (0, import_react.useCallback)((path) => {
        setChats((all) => all[path] ? { ...all, [path]: { ...all[path], error: "" } } : all);
      }, []);
      return {
        sessions: chats,
        active,
        engine,
        available: ready,
        prompt,
        cancel,
        ensure,
        start,
        addDeckReference,
        canReference: typeof conversation?.input?.requestDraftInitialization === "function",
        adoptSession,
        dismissError,
        retry,
        sync: notify
      };
    }
    function useDraftChat(bridge, workspaceId, active, initialPrompt = "", labels = {}, strictGuidance = false, guidanceHash = "") {
      const { sessions, remotes, conversation, workspaces } = bridge ?? {};
      const promptRef = (0, import_react.useRef)(initialPrompt);
      promptRef.current = initialPrompt;
      const labelsRef = (0, import_react.useRef)(labels);
      labelsRef.current = labels;
      const strictRef = (0, import_react.useRef)(strictGuidance);
      strictRef.current = strictGuidance;
      const guidanceHashRef = (0, import_react.useRef)(guidanceHash);
      guidanceHashRef.current = guidanceHash;
      const [attempt, setAttempt] = (0, import_react.useState)(0);
      const [state, setState] = (0, import_react.useState)({
        ready: false,
        warming: false,
        state: "idle",
        running: false,
        sessionId: null,
        reference: null,
        workspaceId: null,
        error: "",
        settled: 0,
        preset: null
      });
      const draftRef = (0, import_react.useRef)(null);
      (0, import_react.useEffect)(() => {
        if (!active) return void 0;
        if (!sessions) {
          setState({
            ready: false,
            warming: false,
            state: "error",
            running: false,
            sessionId: null,
            reference: null,
            workspaceId: workspaceId ?? null,
            error: "The DSH chat service is not available in this profile.",
            settled: 0,
            preset: null
          });
          return void 0;
        }
        if (!workspaceId) {
          setState({
            ready: false,
            warming: false,
            state: "starting",
            running: false,
            sessionId: null,
            reference: null,
            workspaceId: null,
            error: "",
            settled: 0,
            preset: null
          });
          return void 0;
        }
        let disposed = false;
        const draft = {
          workspaceId,
          reference: null,
          session: null,
          sessionId: null,
          composerBlocked: false,
          settleCount: 0,
          wasRunning: false,
          sync: null,
          dispose: null
        };
        draftRef.current = draft;
        setState({
          ready: false,
          warming: false,
          state: "starting",
          running: false,
          sessionId: null,
          reference: null,
          workspaceId,
          error: "",
          settled: 0,
          preset: null
        });
        void (async () => {
          try {
            const strictAtStart = strictRef.current;
            let created;
            let id;
            let warmedByTemplate = false;
            if (strictAtStart && typeof sessions.fork === "function") {
              setState((previous) => ({ ...previous, state: "warming", warming: true, error: "" }));
              const template = await ensureWorkspaceGuidanceTemplate(
                { sessions, remotes, workspaces },
                workspaceId,
                labelsRef.current,
                guidanceHashRef.current
              );
              if (disposed || draftRef.current !== draft) return;
              id = await sessions.fork({ sessionId: template.id });
              created = { id, preset: template.preset };
              warmedByTemplate = true;
              void remotes?.session?.rename?.({ sessionId: id, title: "New deck" }).catch(() => {
              });
            } else {
              created = await createDeckChatSession(sessions, remotes, workspaceId);
              id = created.id;
            }
            if (disposed || draftRef.current !== draft) return;
            draft.preset = created.preset;
            draft.sessionId = id;
            setState((previous) => ({
              ...previous,
              sessionId: id,
              state: warmedByTemplate ? "warming" : "starting",
              warming: warmedByTemplate,
              preset: created.preset,
              error: ""
            }));
            await registerDeckSession(id);
            const reference = sessions.retain(id, { source: "gateway", facets: { conversation: true } });
            draft.reference = reference;
            await reference.ready;
            if (disposed || draftRef.current !== draft) {
              reference.release();
              return;
            }
            if (strictAtStart && !warmedByTemplate) {
              draft.composerBlocked = setComposerBlock(conversation, id, labelsRef.current?.preparing || "Reading AGENTS.md\u2026");
              setState((previous) => ({
                ...previous,
                sessionId: id,
                state: "warming",
                warming: true,
                error: "",
                reference: draft.composerBlocked ? reference : null
              }));
              try {
                await prepareAgentForInput(id, labelsRef.current?.failed);
              } catch (error) {
                if (draft.composerBlocked) {
                  setComposerBlock(conversation, id, null);
                  draft.composerBlocked = false;
                }
                throw error;
              }
              if (draft.composerBlocked) {
                setComposerBlock(conversation, id, null);
                draft.composerBlocked = false;
              }
              if (disposed || draftRef.current !== draft) {
                reference.release();
                return;
              }
            }
            const session = reference.binding.session;
            draft.session = session;
            if (promptRef.current && conversation?.input?.requestDraftInitialization) {
              try {
                conversation.input.requestDraftInitialization(reference.binding, {
                  prompt: promptRef.current,
                  clearPreviousDraft: true
                });
              } catch {
              }
            }
            const sync = () => {
              if (disposed || draftRef.current !== draft) return;
              const snap = session.getSnapshot();
              const running = Boolean(snap.running);
              if (draft.wasRunning && !running) draft.settleCount += 1;
              draft.wasRunning = running;
              const next = {
                ready: true,
                warming: false,
                state: running ? "running" : "ready",
                running,
                sessionId: id,
                reference,
                workspaceId,
                error: snap.promptError?.error?.message || snap.lastAgentError || snap.openError?.message || "",
                settled: draft.settleCount,
                preset: draft.preset ?? null
              };
              setState((previous) => previous.ready === true && previous.sessionId === id && previous.reference === reference && previous.warming === false && previous.running === next.running && previous.error === next.error && previous.settled === next.settled && previous.workspaceId === next.workspaceId && previous.preset === next.preset ? previous : next);
            };
            draft.sync = sync;
            draft.dispose = session.subscribe(sync);
            sync();
          } catch (error) {
            if (draft.composerBlocked && draft.sessionId) {
              setComposerBlock(conversation, draft.sessionId, null);
              draft.composerBlocked = false;
            }
            if (disposed || draftRef.current !== draft) {
              try {
                draft.reference?.release?.();
              } catch {
              }
              return;
            }
            try {
              draft.reference?.release?.();
            } catch {
            }
            draft.reference = null;
            setState({
              ready: false,
              warming: false,
              state: "error",
              running: false,
              sessionId: null,
              reference: null,
              workspaceId,
              error: error?.message || String(error),
              settled: 0,
              preset: null
            });
          }
        })();
        return () => {
          disposed = true;
          if (draftRef.current === draft) draftRef.current = null;
          if (draft.composerBlocked && draft.sessionId) setComposerBlock(conversation, draft.sessionId, null);
          try {
            draft.dispose?.();
          } catch {
          }
          try {
            draft.reference?.release?.();
          } catch {
          }
        };
      }, [active, workspaceId, sessions, remotes, workspaces, conversation, attempt]);
      const retry = (0, import_react.useCallback)(() => {
        if (draftRef.current?.composerBlocked && draftRef.current?.sessionId) {
          setComposerBlock(conversation, draftRef.current.sessionId, null);
          draftRef.current.composerBlocked = false;
        }
        try {
          draftRef.current?.dispose?.();
        } catch {
        }
        try {
          draftRef.current?.reference?.release?.();
        } catch {
        }
        draftRef.current = null;
        setAttempt((value) => value + 1);
      }, [conversation]);
      const reset = (0, import_react.useCallback)(() => {
        const draft = draftRef.current;
        draftRef.current = null;
        if (draft?.composerBlocked && draft?.sessionId) setComposerBlock(conversation, draft.sessionId, null);
        try {
          draft?.dispose?.();
        } catch {
        }
        try {
          draft?.reference?.release?.();
        } catch {
        }
        setState({
          ready: false,
          warming: false,
          state: "idle",
          running: false,
          sessionId: null,
          reference: null,
          workspaceId: null,
          error: "",
          settled: 0,
          preset: null
        });
      }, [conversation]);
      return { ...state, retry, reset };
    }
    function ChatMessage({ message }) {
      const text = message.text;
      return /* @__PURE__ */ h("article", { className: `mp-chat-message is-${message.role}`, "data-chat-role": message.role }, /* @__PURE__ */ h("div", { className: "mp-chat-message-head" }, message.role === "user" ? "You" : "Coding agent", message.interrupted ? " \xB7 stopped" : message.streaming ? " \xB7 responding" : ""), /* @__PURE__ */ h("div", { className: "mp-chat-message-copy" }, text));
    }
    function AgentChat({ chats, deck, engine, onPrompt, onCancel, labels = {}, t, onStart, meta = null }) {
      const [draft, setDraft] = (0, import_react.useState)("");
      const [error, setError] = (0, import_react.useState)("");
      const [sending, setSending] = (0, import_react.useState)(false);
      const [follow, setFollow] = (0, import_react.useState)(true);
      const scroller = (0, import_react.useRef)(null);
      const session = chats.sessions[deck?.path] ?? chats.active;
      const idle = Boolean(deck) && (!session || session.state === "idle");
      const warming = Boolean(deck) && !idle && (!session?.ready || Boolean(session?.warming));
      const messages = engine.messages ?? [];
      const model = engine.model;
      const runningAgents = Object.values(chats.sessions).filter((item) => item?.running).length;
      (0, import_react.useEffect)(() => {
        if (follow && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
      }, [messages, follow]);
      (0, import_react.useEffect)(() => {
        setError("");
      }, [deck?.path]);
      const send = async () => {
        const text = draft.trim();
        if (!text || !deck || sending || warming || idle || session?.running) return;
        setError("");
        setSending(true);
        try {
          await onPrompt(deck.path, text);
          setDraft("");
        } catch (cause) {
          setError(cause?.message || String(cause));
        } finally {
          setSending(false);
        }
      };
      return /* @__PURE__ */ h("section", { className: "mp-pane mp-chat-pane", "aria-label": "Deck agent chat" }, /* @__PURE__ */ h("div", { className: "mp-pane-head" }, /* @__PURE__ */ h("div", { className: "mp-pane-title" }, /* @__PURE__ */ h("span", { className: "mp-chat-mark", "aria-hidden": "true" }, "\u2726"), " Agent chat"), /* @__PURE__ */ h("span", { className: `mp-agent-state ${session?.running ? "is-running" : ""}`, "aria-live": "polite" }, session?.running ? "Working" : session?.ready ? "Ready" : idle ? t ? t("agentIdle") : "Not started" : warming ? labels.preparing || "Preparing\u2026" : session?.state === "error" ? "Unavailable" : "New chat")), /* @__PURE__ */ h("div", { className: "mp-chat-context", title: deck?.path }, deck ? `Talking to the agent about ${deck.name}` : "Open a deck to start a focused agent conversation", runningAgents > 1 ? ` \xB7 ${runningAgents} agents working` : ""), meta, !chats.available && /* @__PURE__ */ h("div", { className: "mp-chat-notice" }, "The DSH chat service is not loaded in this profile."), !deck && /* @__PURE__ */ h("div", { className: "mp-chat-empty" }, /* @__PURE__ */ h("div", { className: "mp-chat-empty-icon" }, "\u2726"), /* @__PURE__ */ h("strong", null, "Pick a deck to start"), /* @__PURE__ */ h("span", null, "Each deck keeps its own conversation. Agents on other decks keep running when you switch.")), deck && /* @__PURE__ */ h("div", { className: "mp-chat-transcript", ref: scroller, tabIndex: 0, "aria-label": `Conversation for ${deck.name}` }, idle && !session?.error && /* @__PURE__ */ h("div", { className: "mp-chat-empty mp-chat-idle", role: "status" }, /* @__PURE__ */ h("div", { className: "mp-chat-empty-icon" }, "\u2726"), /* @__PURE__ */ h("strong", null, t ? t("agentIdleTitle") : "Start the deck agent"), /* @__PURE__ */ h("span", null, t ? t("agentIdleHint") : "A Standard-mode DSH chat, created only when you ask. No model turn runs until you send a message."), /* @__PURE__ */ h("button", { type: "button", className: "mp-chat-send", onClick: () => {
        setError("");
        onStart?.(deck.path);
      } }, t ? t("startDeckChat") : "Start deck chat")), warming && !session?.error && /* @__PURE__ */ h("div", { className: "mp-chat-empty mp-chat-warming", role: "status" }, /* @__PURE__ */ h("div", { className: "mp-chat-empty-icon" }, "\u2726"), /* @__PURE__ */ h("strong", null, labels.warming || "Reading AGENTS.md and preparing the agent\u2026"), /* @__PURE__ */ h("span", null, "The composer unlocks once the agent has read and understood the repository guidance.")), messages.length === 0 && !warming && !idle && !session?.error && /* @__PURE__ */ h("div", { className: "mp-chat-empty" }, /* @__PURE__ */ h("div", { className: "mp-chat-empty-icon" }, "\u2726"), /* @__PURE__ */ h("strong", null, "Ask for a change to ", deck.name), /* @__PURE__ */ h("span", null, "For example: \u201CAdd a worked example after this slide\u201D or \u201CImprove the spacing on the practice grid.\u201D"), /* @__PURE__ */ h("span", null, "Your agent can use the workspace tools. It shares this project with other chats, so concurrent tasks may change the same files.")), messages.map((message) => /* @__PURE__ */ h(ChatMessage, { key: message.id, message })), session?.running && !messages.some((message) => message.streaming) && /* @__PURE__ */ h("div", { className: "mp-chat-thinking", role: "status" }, "The agent is thinking or using tools\u2026")), session?.error && /* @__PURE__ */ h("div", { className: "mp-chat-notice mp-chat-error", role: "alert" }, /* @__PURE__ */ h("span", null, session.error), !session?.reference && chats.retry && /* @__PURE__ */ h("button", { type: "button", onClick: () => {
        setError("");
        void chats.retry(deck.path);
      } }, labels.retry || "Retry"), /* @__PURE__ */ h("button", { type: "button", onClick: () => {
        setError("");
        chats.dismissError(deck.path);
      } }, "Dismiss")), deck && /* @__PURE__ */ h("form", { className: "mp-chat-compose", onSubmit: (event) => {
        event.preventDefault();
        void send();
      } }, /* @__PURE__ */ h("label", { className: "mp-sr-only", htmlFor: "mp-agent-prompt" }, "Message the agent working on ", deck.name), /* @__PURE__ */ h("textarea", { id: "mp-agent-prompt", "aria-label": `Ask the agent about ${deck.name}`, rows: 3, value: draft, disabled: !chats.available || warming || idle || Boolean(session?.running), onChange: (event) => setDraft(event.target.value), onKeyDown: (event) => {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          void send();
        }
      }, placeholder: idle ? t ? t("agentIdlePlaceholder") : "Start the deck agent first\u2026" : warming ? labels.warming || "Reading AGENTS.md and preparing the agent\u2026" : session?.running ? "The agent is working. You can switch to another deck and start a parallel task." : "Ask the agent about this deck\u2026" }), error && /* @__PURE__ */ h("div", { className: "mp-chat-error", role: "alert" }, error), /* @__PURE__ */ h("div", { className: "mp-chat-actions" }, session?.running ? /* @__PURE__ */ h("button", { type: "button", className: "mp-chat-stop", onClick: () => {
        void onCancel(deck.path).catch((cause) => setError(cause.message));
      } }, "Stop this agent") : /* @__PURE__ */ h("button", { type: "submit", className: "mp-chat-send", disabled: !draft.trim() || !chats.available || warming || idle || sending }, sending ? "Sending\u2026" : "Send to agent"), model?.current ? /* @__PURE__ */ h("span", { className: "mp-chat-model", title: "Using the model chosen for this DSH conversation" }, model.current.model) : null, /* @__PURE__ */ h("span", { className: "mp-chat-shortcut" }, "Enter to send \xB7 Shift+Enter for a new line"))));
    }
    function ChatSetupBar({
      t,
      guidanceState,
      activePreset,
      staleGuidance,
      onFreshChat,
      strictGuidance,
      onStrictGuidanceChange,
      deck,
      canReference,
      onReference,
      checksDeckPath
    }) {
      const [referenceError, setReferenceError] = (0, import_react.useState)("");
      (0, import_react.useEffect)(() => {
        setReferenceError("");
      }, [deck?.path]);
      const guidance = guidanceState?.guidance ?? null;
      const files = guidance?.files ?? [];
      const label = guidanceState?.status === "error" ? t("guidanceUnavailable") : !guidance ? t("guidanceChecking") : files.length ? `${files.map((file) => file.name).join(", ")} \xB7 ${formatGuidanceBytes(guidance.totalBytes)}` : t("guidanceMissing");
      async function addReference() {
        setReferenceError("");
        const text = deck?.relativePath ? `Deck: \`${String(deck.relativePath).replace(/`/g, "")}\`` : "";
        let added = false;
        try {
          added = await onReference?.(text);
        } catch {
          added = false;
        }
        if (!added) setReferenceError(t("referenceDeckFailed"));
      }
      return /* @__PURE__ */ h("div", { className: "mp-chat-setup" }, /* @__PURE__ */ h("details", { className: "mp-chat-guide", "data-guidance-state": guidanceState?.status || "idle" }, /* @__PURE__ */ h("summary", { title: guidance?.projectRoot ? `${t("guidanceRoot")}: ${guidance.projectRoot}` : "" }, /* @__PURE__ */ h("span", { className: `mp-chat-guide-dot ${files.length ? "is-ok" : "is-none"}`, "aria-hidden": "true" }), /* @__PURE__ */ h("span", { className: "mp-chat-guide-label" }, label)), /* @__PURE__ */ h("div", { className: "mp-chat-guide-body" }, guidanceState?.status === "error" && /* @__PURE__ */ h("p", { className: "mp-chat-guide-warn" }, guidanceState.error), files.length > 0 && /* @__PURE__ */ h("ul", null, files.map((file) => /* @__PURE__ */ h("li", { key: file.path }, /* @__PURE__ */ h("code", null, file.relativePath), /* @__PURE__ */ h("span", null, formatGuidanceBytes(file.bytes))))), files.length > 0 && activePreset?.loadsGuidance !== false && /* @__PURE__ */ h("p", null, t("guidanceDelivery")), files.length > 0 && activePreset?.loadsGuidance === false && /* @__PURE__ */ h("p", { className: "mp-chat-guide-warn" }, t("guidanceModeMissing")), staleGuidance && /* @__PURE__ */ h("p", { className: "mp-chat-guide-warn" }, t("guidanceStale"), " ", /* @__PURE__ */ h("button", { type: "button", className: "mp-chat-inline-action", onClick: onFreshChat }, t("freshChat"))))), activePreset?.loadsGuidance === false && /* @__PURE__ */ h("div", { className: "mp-chat-mode-warning", role: "note" }, t("guidanceModeMissing")), activePreset?.hasFileTools === false && /* @__PURE__ */ h("div", { className: "mp-chat-mode-warning", role: "note" }, t("agentModeNoFileTools")), activePreset?.warning && /* @__PURE__ */ h("div", { className: "mp-chat-mode-warning", role: "note" }, activePreset.warning), /* @__PURE__ */ h("div", { className: "mp-chat-setup-actions" }, activePreset && (activePreset.label || activePreset.id) ? /* @__PURE__ */ h("span", { className: "mp-chat-mode-chip", title: t("agentModeTitle") }, t("agentMode", { mode: activePreset.label || activePreset.id })) : null, canReference && deck ? /* @__PURE__ */ h("button", { type: "button", className: "mp-chat-setup-button", onClick: () => {
        void addReference();
      }, title: t("referenceDeckTitle") }, t("referenceDeck")) : null, /* @__PURE__ */ h("label", { className: "mp-chat-setup-toggle", title: t("agentPreReadHint") }, /* @__PURE__ */ h("input", { type: "checkbox", checked: Boolean(strictGuidance), onChange: (event) => onStrictGuidanceChange(event.target.checked) }), " ", t("agentPreRead"))), referenceError && /* @__PURE__ */ h("div", { className: "mp-chat-notice mp-chat-error", role: "alert" }, referenceError), checksDeckPath ? /* @__PURE__ */ h(DeckChecks, { deckPath: checksDeckPath, t }) : null);
    }
    function DeckChecks({ deckPath, t }) {
      const [manifest, setManifest] = (0, import_react.useState)({ status: "loading", configured: false, label: "", checks: [] });
      const [run, setRun] = (0, import_react.useState)({ status: "idle" });
      const [open, setOpen] = (0, import_react.useState)(false);
      (0, import_react.useEffect)(() => {
        let cancelled = false;
        setManifest({ status: "loading", configured: false, label: "", checks: [] });
        setRun({ status: "idle" });
        setOpen(false);
        setupRequest("/checks").then((payload) => {
          if (cancelled) return;
          setManifest({ status: "ready", configured: Boolean(payload.configured), label: payload.label || "", checks: payload.checks ?? [] });
        }).catch(() => {
          if (!cancelled) setManifest({ status: "error", configured: false, label: "", checks: [] });
        });
        return () => {
          cancelled = true;
        };
      }, [deckPath]);
      async function runChecks() {
        setOpen(true);
        setRun({ status: "running" });
        try {
          const payload = await setupRequest("/checks", { method: "POST", body: { path: deckPath } });
          setRun({ status: "done", passed: Boolean(payload.passed), results: payload.results ?? [] });
        } catch (error) {
          setRun({ status: "error", message: error?.message || String(error) });
        }
      }
      if (manifest.status !== "ready" || !manifest.configured) return null;
      const failed = run.status === "done" ? run.results.filter((result) => !result.ok) : [];
      return /* @__PURE__ */ h("details", { className: "mp-chat-checks", open, onToggle: (event) => setOpen(event.currentTarget.open) }, /* @__PURE__ */ h("summary", null, manifest.label || t("checksHeading"), " ", /* @__PURE__ */ h("span", { className: "mp-chat-checks-count" }, manifest.checks.length)), /* @__PURE__ */ h("div", { className: "mp-chat-checks-body" }, /* @__PURE__ */ h("button", { type: "button", className: "mp-chat-setup-button", disabled: run.status === "running", onClick: () => {
        void runChecks();
      } }, run.status === "running" ? t("checksRunning") : t("checksRun")), run.status === "done" && /* @__PURE__ */ h("div", { className: `mp-checks-summary ${run.passed ? "is-ok" : "is-fail"}`, role: "status" }, run.passed ? t("checksPassed") : t("checksFailed", { count: failed.length })), run.status === "error" && /* @__PURE__ */ h("div", { className: "mp-chat-guide-warn", role: "alert" }, t("checksError", { message: run.message })), run.status === "done" && /* @__PURE__ */ h("ul", { className: "mp-checks-list" }, run.results.map((result) => /* @__PURE__ */ h("li", { key: result.id, className: result.ok ? "is-ok" : "is-fail" }, /* @__PURE__ */ h("div", { className: "mp-checks-row" }, /* @__PURE__ */ h("span", null, result.label), /* @__PURE__ */ h("span", null, result.ok ? t("checkPassed") : result.timedOut ? t("checkTimedOut") : t("checkFailed"))), !result.ok && (result.error || result.stdout || result.stderr) && /* @__PURE__ */ h("details", null, /* @__PURE__ */ h("summary", null, t("checksOutput")), /* @__PURE__ */ h("pre", null, [result.error, result.stdout, result.stderr].filter(Boolean).join("\n"))))))));
    }

    // src/native-conversation.jsx
    var import_react2 = __toESM(require("react"), 1);
    var h2 = import_react2.default.createElement;
    function FixedChatConversationView({ renderSlot }) {
      return h2(import_react2.default.Fragment, null, renderSlot("conversation.session", { view: "chat" }));
    }
    function DeckConversationHost({ renderFactorySlot, openWorkspace }) {
      return renderFactorySlot("conversation.content", {
        variant: "embedded",
        phase: "active",
        hero: false,
        onWorkspaceSelected: openWorkspace
      }, { slots: { views: FixedChatConversationView } });
    }
    function NewDeckConversationHost(props) {
      const {
        sessionId,
        useSession,
        useConversation,
        useSessions,
        renderFactorySlot,
        openWorkspace
      } = props;
      const session = useSession((value) => value);
      const conversation = useConversation((value) => value);
      const summaryBlank = useSessions((state) => state.byId[sessionId]?.blank);
      const active = conversation.activeTargets.size > 0 || !session.blank && !session.awaitingFirstTurn || session.running;
      const shellPhase = active ? "active" : session.promptAttempted ? "engaging" : "blank";
      const settling = shellPhase === "blank" && session.openState === "loading" && summaryBlank !== true;
      const hero = shellPhase === "blank" && (session.openState === "open" || summaryBlank === true);
      const phase = settling ? "settling" : hero ? "hero" : "active";
      return renderFactorySlot("conversation.content", {
        variant: "embedded",
        phase,
        hero,
        onWorkspaceSelected: openWorkspace
      }, { slots: { views: FixedChatConversationView } });
    }

    // src/github-panel.jsx
    var import_react3 = require("react");
    var GIT_API = "/api/marp-preview/git";
    var MAX_VISIBLE_CHANGES = 12;
    var GITHUB_PATH = "M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z";
    function GithubIcon({ size = 15 }) {
      return /* @__PURE__ */ (0, import_react3.createElement)("svg", { width: size, height: size, viewBox: "0 0 16 16", fill: "currentColor", "aria-hidden": "true", focusable: "false" }, /* @__PURE__ */ (0, import_react3.createElement)("path", { d: GITHUB_PATH }));
    }
    function cleanWorkspaceId(value) {
      return typeof value === "string" && value.trim().length > 0 ? value.trim() : "";
    }
    async function gitRequest(route, { method = "GET", body, workspaceId } = {}) {
      const selector = cleanWorkspaceId(workspaceId);
      const query = method === "GET" && selector ? `?workspaceId=${encodeURIComponent(selector)}` : "";
      const payload = method === "GET" ? void 0 : { ...body ?? {}, ...selector ? { workspaceId: selector } : {} };
      let response;
      try {
        response = await fetch(`${GIT_API}/${route}${query}`, {
          method,
          headers: payload === void 0 ? void 0 : { "Content-Type": "application/json" },
          body: payload === void 0 ? void 0 : JSON.stringify(payload)
        });
      } catch {
        throw new Error("The Marp preview Host could not be reached. Reload DSH and try again.");
      }
      let data = null;
      try {
        data = await response.json();
      } catch {
      }
      if (!response.ok || data?.ok === false) {
        const error = new Error(data?.message || `GitHub request failed (HTTP ${response.status}).`);
        error.code = data?.code;
        error.status = response.status;
        error.details = data;
        throw error;
      }
      return data;
    }
    function initialsFor(account) {
      const source = String(account?.name || account?.login || "GH").trim();
      const initials = source.split(/\s+/).map((word) => word[0]).slice(0, 2).join("").toUpperCase();
      return initials || "GH";
    }
    function pullBlockedKey(reason) {
      switch (reason) {
        case "dirty":
          return "githubPullBlockedDirty";
        case "no_upstream":
          return "githubPullBlockedNoUpstream";
        case "no_remote":
          return "githubPullBlockedNoRemote";
        case "detached":
          return "githubPullBlockedDetached";
        case "unborn":
          return "githubPullBlockedUnborn";
        case "operation_in_progress":
          return "githubPullBlockedOperation";
        default:
          return "githubPullBlockedDefault";
      }
    }
    function resolveRepoState(repo) {
      if (!repo) return "";
      if (typeof repo.state === "string" && repo.state.length > 0) return repo.state;
      if (repo.available === false) return "git_missing";
      return repo.initialized ? "ready" : "not_repository";
    }
    function GithubSyncDialog({ t, onClose, workspaceId = null, beforeSync }) {
      const [data, setData] = (0, import_react3.useState)(null);
      const [loading, setLoading] = (0, import_react3.useState)(true);
      const [error, setError] = (0, import_react3.useState)("");
      const [notice, setNotice] = (0, import_react3.useState)("");
      const [busy, setBusy] = (0, import_react3.useState)("");
      const [commitMessage, setCommitMessage] = (0, import_react3.useState)("");
      const [includeUntracked, setIncludeUntracked] = (0, import_react3.useState)(false);
      const aliveRef = (0, import_react3.useRef)(true);
      const busyRef = (0, import_react3.useRef)(false);
      const refreshSeqRef = (0, import_react3.useRef)(0);
      const wasLoginActiveRef = (0, import_react3.useRef)(false);
      const targetWorkspaceId = cleanWorkspaceId(workspaceId);
      const untrackedSignature = data?.repo && Array.isArray(data.repo.changes) ? data.repo.changes.filter((change) => change?.untracked).map((change) => change.path).join("\n") : "";
      const untrackedCountHint = data?.repo?.untrackedCount ?? 0;
      const refresh = (0, import_react3.useCallback)(async (quiet = false) => {
        const seq = ++refreshSeqRef.current;
        try {
          const next = await gitRequest("status", { workspaceId: targetWorkspaceId });
          if (aliveRef.current && seq === refreshSeqRef.current) {
            setData(next);
            if (!quiet) setError("");
          }
        } catch (requestError) {
          if (aliveRef.current && seq === refreshSeqRef.current && !quiet) {
            setError(requestError.message || String(requestError));
          }
        } finally {
          if (aliveRef.current && seq === refreshSeqRef.current && !quiet) setLoading(false);
        }
      }, [targetWorkspaceId]);
      (0, import_react3.useEffect)(() => {
        aliveRef.current = true;
        setData(null);
        setLoading(true);
        setError("");
        setNotice("");
        setCommitMessage("");
        setIncludeUntracked(false);
        void refresh(false);
        const timer = setInterval(() => {
          void refresh(true);
        }, 1500);
        return () => {
          aliveRef.current = false;
          clearInterval(timer);
        };
      }, [refresh]);
      (0, import_react3.useEffect)(() => {
        setIncludeUntracked(false);
      }, [targetWorkspaceId, untrackedSignature, untrackedCountHint]);
      (0, import_react3.useEffect)(() => {
        const active = Boolean(data?.login?.active);
        if (active) {
          wasLoginActiveRef.current = true;
          return;
        }
        if (wasLoginActiveRef.current) {
          wasLoginActiveRef.current = false;
          if (data?.account?.connected) setNotice(t("githubLoginSuccess", { login: data.account.login }));
        }
      }, [data?.login?.active, data?.account?.connected, data?.account?.login, t]);
      async function run(name, action, { sync = false } = {}) {
        if (busyRef.current) return null;
        busyRef.current = true;
        setBusy(name);
        setError("");
        setNotice("");
        try {
          if (sync) {
            let ready = true;
            try {
              ready = beforeSync ? await beforeSync() : true;
            } catch (prepareError) {
              setError(prepareError?.message || String(prepareError));
              return null;
            }
            if (ready === false) {
              setError(t("githubSaveBeforeSyncFailed"));
              return null;
            }
          }
          return await action();
        } catch (actionError) {
          setError(actionError.message || String(actionError));
          return null;
        } finally {
          busyRef.current = false;
          setBusy("");
          void refresh(true);
        }
      }
      async function signIn() {
        const result = await run("login", () => gitRequest("login", { method: "POST", body: {} }));
        if (result?.login) setData((previous) => previous ? { ...previous, login: result.login } : previous);
      }
      async function cancelSignIn() {
        const result = await run("cancelLogin", () => gitRequest("login/cancel", { method: "POST", body: {} }));
        if (result?.login) setData((previous) => previous ? { ...previous, login: result.login } : previous);
      }
      async function push() {
        const result = await run("push", () => gitRequest("push", {
          method: "POST",
          workspaceId: targetWorkspaceId,
          body: { message: commitMessage, includeUntracked }
        }), { sync: true });
        if (result) {
          if (result.repo) setData((previous) => previous ? { ...previous, repo: result.repo, account: result.account ?? previous.account } : previous);
          setCommitMessage("");
          setIncludeUntracked(false);
          setNotice(result.committed ? t("githubPushedCommit", { commit: result.commit }) : t("githubPushedClean"));
        }
      }
      async function pull() {
        const result = await run("pull", () => gitRequest("pull", {
          method: "POST",
          workspaceId: targetWorkspaceId,
          body: {}
        }), { sync: true });
        if (result) {
          if (result.repo) setData((previous) => previous ? { ...previous, repo: result.repo, account: result.account ?? previous.account } : previous);
          setNotice(t("githubPulled"));
        }
      }
      if (!data && loading) {
        return /* @__PURE__ */ (0, import_react3.createElement)("section", { className: "mp-github-dialog", role: "dialog", "aria-modal": "true", "aria-labelledby": "mp-github-title" }, /* @__PURE__ */ (0, import_react3.createElement)("header", { className: "mp-github-head" }, /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-title-group" }, /* @__PURE__ */ (0, import_react3.createElement)("span", { className: "mp-github-mark" }, /* @__PURE__ */ (0, import_react3.createElement)(GithubIcon, { size: 20 })), /* @__PURE__ */ (0, import_react3.createElement)("div", null, /* @__PURE__ */ (0, import_react3.createElement)("h2", { id: "mp-github-title" }, t("githubTitle")), /* @__PURE__ */ (0, import_react3.createElement)("p", null, t("githubLoading")))), /* @__PURE__ */ (0, import_react3.createElement)("button", { type: "button", className: "mp-github-close", onClick: onClose, "aria-label": t("githubClose"), title: t("githubClose"), autoFocus: true }, "\xD7")));
      }
      const account = data?.account;
      const repo = data?.repo;
      const login = data?.login;
      const connected = Boolean(account?.connected);
      const loginActive = Boolean(login?.active);
      const unavailable = !data;
      const repoState = resolveRepoState(repo);
      const repoReady = repoState === "ready";
      const hasRemote = repo?.hasRemote ?? Boolean(repo?.remoteUrl);
      const changes = Array.isArray(repo?.changes) ? repo.changes : [];
      const changedCount = repo?.changedCount ?? changes.length;
      const untrackedCount = repo?.untrackedCount ?? changes.filter((change) => change.untracked).length;
      const hasUntracked = untrackedCount > 0;
      const remotes = Array.isArray(repo?.remotes) ? repo.remotes : hasRemote ? ["origin"] : [];
      const canPull = typeof repo?.canPull === "boolean" ? repo.canPull : Boolean(repoReady && hasRemote && repo?.upstream && repo?.clean !== false && !repo?.detached);
      const canPush = typeof repo?.canPush === "boolean" ? repo.canPush : Boolean(repoReady && hasRemote && !repo?.detached);
      const pullBlockedReason = repo?.pullBlockedReason || (!canPull && repoReady ? !hasRemote ? "no_remote" : !repo?.upstream ? "no_upstream" : repo?.clean === false ? "dirty" : "default" : "");
      const pullReason = repoReady && !canPull ? t(pullBlockedKey(pullBlockedReason)) : "";
      const pushBlocked = repoReady && hasRemote && connected && !canPush;
      const visibleChanges = changes.slice(0, MAX_VISIBLE_CHANGES);
      const hiddenChanges = Math.max(0, changedCount - visibleChanges.length);
      const commitBlocked = hasUntracked && !includeUntracked;
      return /* @__PURE__ */ (0, import_react3.createElement)("section", { className: "mp-github-dialog", role: "dialog", "aria-modal": "true", "aria-labelledby": "mp-github-title" }, /* @__PURE__ */ (0, import_react3.createElement)("header", { className: "mp-github-head" }, /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-title-group" }, /* @__PURE__ */ (0, import_react3.createElement)("span", { className: "mp-github-mark" }, /* @__PURE__ */ (0, import_react3.createElement)(GithubIcon, { size: 20 })), /* @__PURE__ */ (0, import_react3.createElement)("div", null, /* @__PURE__ */ (0, import_react3.createElement)("h2", { id: "mp-github-title" }, t("githubTitle")), /* @__PURE__ */ (0, import_react3.createElement)("p", null, t("githubSubtitle")))), /* @__PURE__ */ (0, import_react3.createElement)("button", { type: "button", className: "mp-github-close", onClick: onClose, "aria-label": t("githubClose"), title: t("githubClose"), autoFocus: true }, "\xD7")), /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-body" }, unavailable && /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-banner is-error", role: "alert" }, /* @__PURE__ */ (0, import_react3.createElement)("span", { "aria-hidden": "true" }, "!"), /* @__PURE__ */ (0, import_react3.createElement)("div", null, /* @__PURE__ */ (0, import_react3.createElement)("strong", null, t("githubStatusFailed")), /* @__PURE__ */ (0, import_react3.createElement)("p", null, error || t("githubStatusFailedHint")))), account && /* @__PURE__ */ (0, import_react3.createElement)("section", { className: "mp-github-card mp-github-account", "aria-label": t("githubAccountLabel") }, /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-account-row" }, /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-identity" }, /* @__PURE__ */ (0, import_react3.createElement)("span", { className: `mp-github-avatar${connected ? " is-on" : ""}`, "aria-hidden": "true" }, connected ? initialsFor(account) : /* @__PURE__ */ (0, import_react3.createElement)(GithubIcon, { size: 22 })), /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-identity-copy" }, /* @__PURE__ */ (0, import_react3.createElement)("strong", null, connected ? account.name || account.login : t("githubSignedOut")), /* @__PURE__ */ (0, import_react3.createElement)("span", null, connected ? `@${account.login} \xB7 ${t("githubConnected")}` : t("githubSignedOutHint")))), connected && !loginActive && /* @__PURE__ */ (0, import_react3.createElement)("button", { type: "button", className: "mp-quiet-button mp-github-small-button", onClick: () => {
        void signIn();
      }, disabled: Boolean(busy) }, busy === "login" ? t("githubSigningIn") : t("githubSignInAgain"))), !account.supported && /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-inline-warning", role: "alert" }, t("githubGcmMissing")), account.supported && !connected && account.error && !loginActive && /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-inline-warning", role: "alert" }, account.error), account.supported && !connected && !loginActive && /* @__PURE__ */ (0, import_react3.createElement)("button", { type: "button", className: "mp-primary-button mp-github-login-button", onClick: () => {
        void signIn();
      }, disabled: Boolean(busy) }, /* @__PURE__ */ (0, import_react3.createElement)(GithubIcon, { size: 16 }), busy === "login" ? t("githubSigningIn") : t("githubSignIn")), loginActive && /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-login-wait", role: "status" }, /* @__PURE__ */ (0, import_react3.createElement)("span", { className: "mp-github-spinner", "aria-hidden": "true" }), /* @__PURE__ */ (0, import_react3.createElement)("div", null, /* @__PURE__ */ (0, import_react3.createElement)("strong", null, t("githubWaitingBrowser")), /* @__PURE__ */ (0, import_react3.createElement)("p", null, t("githubWaitingHint")))), login && !loginActive && login.phase === "error" && login.error && /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-inline-warning", role: "alert" }, /* @__PURE__ */ (0, import_react3.createElement)("span", null, login.error), /* @__PURE__ */ (0, import_react3.createElement)("button", { type: "button", className: "mp-quiet-button mp-github-small-button", onClick: () => {
        void signIn();
      }, disabled: Boolean(busy) }, t("githubSignInAgain"))), loginActive && /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-actions" }, /* @__PURE__ */ (0, import_react3.createElement)("button", { type: "button", className: "mp-quiet-button mp-github-small-button", onClick: () => {
        void cancelSignIn();
      }, disabled: Boolean(busy) }, busy === "cancelLogin" ? t("githubCancellingSignIn") : t("githubCancelSignIn"))), connected && /* @__PURE__ */ (0, import_react3.createElement)("p", { className: "mp-github-fineprint" }, t("githubAccountNote"))), repo && /* @__PURE__ */ (0, import_react3.createElement)("section", { className: "mp-github-card mp-github-repo", "aria-label": t("githubRepoSection") }, /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-section-head" }, /* @__PURE__ */ (0, import_react3.createElement)("div", null, /* @__PURE__ */ (0, import_react3.createElement)("h3", null, t("githubRepoSection")), /* @__PURE__ */ (0, import_react3.createElement)("p", null, t("githubRepoHint"))), repoReady && /* @__PURE__ */ (0, import_react3.createElement)("span", { className: `mp-github-state${hasRemote ? repo.clean ? " is-ok" : " is-warn" : ""}` }, hasRemote ? repo.clean ? t("githubClean") : t("githubChanged", { count: changedCount }) : t("githubLocalOnly"))), repo.path && /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-path", title: repo.path }, t("githubFolder", { path: repo.path })), repoState === "git_missing" && /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-inline-warning", role: "alert" }, t("githubGitMissing")), repoState === "no_workspace" && /* @__PURE__ */ (0, import_react3.createElement)("p", { className: "mp-github-explain" }, t("githubNoWorkspace")), repoState === "not_repository" && /* @__PURE__ */ (0, import_react3.createElement)("p", { className: "mp-github-explain" }, t("githubNotRepo")), repoState === "error" && /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-inline-warning", role: "alert" }, repo.error || t("githubStatusFailed")), repoReady && /* @__PURE__ */ (0, import_react3.createElement)(import_react3.Fragment, null, /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-repo-meta" }, /* @__PURE__ */ (0, import_react3.createElement)("span", null, t("githubBranch", { branch: repo.branch || "\u2014" })), repo.upstream && /* @__PURE__ */ (0, import_react3.createElement)("span", null, t("githubUpstream", { upstream: repo.upstream })), remotes.length > 0 && /* @__PURE__ */ (0, import_react3.createElement)("span", null, t("githubRemotes", { remotes: remotes.join(", ") })), repo.ahead > 0 && /* @__PURE__ */ (0, import_react3.createElement)("span", null, t("githubAhead", { count: repo.ahead })), repo.behind > 0 && /* @__PURE__ */ (0, import_react3.createElement)("span", null, t("githubBehind", { count: repo.behind }))), hasRemote && /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-remote" }, /* @__PURE__ */ (0, import_react3.createElement)("div", null, /* @__PURE__ */ (0, import_react3.createElement)("strong", null, repo.remoteSlug || t("githubRemoteLocal")), repo.htmlUrl ? /* @__PURE__ */ (0, import_react3.createElement)("a", { href: repo.htmlUrl, target: "_blank", rel: "noreferrer" }, t("githubOpenOnGithub"), " \u2197") : /* @__PURE__ */ (0, import_react3.createElement)("span", { className: "mp-github-remote-url", title: repo.remoteUrl }, repo.remoteUrl))), !repo.clean && changes.length > 0 && /* @__PURE__ */ (0, import_react3.createElement)("ul", { className: "mp-github-changes", "aria-label": t("githubChangedFilesLabel") }, visibleChanges.map((change) => /* @__PURE__ */ (0, import_react3.createElement)("li", { key: `${change.status}-${change.path}` }, /* @__PURE__ */ (0, import_react3.createElement)("span", { className: `mp-github-change-code is-${String(change.status || "").replace(/[^A-Za-z?]/g, "")}` }, change.status), change.untracked && /* @__PURE__ */ (0, import_react3.createElement)("span", { className: "mp-github-more" }, t("githubUntrackedBadge")), /* @__PURE__ */ (0, import_react3.createElement)("span", { title: change.path }, change.path))), hiddenChanges > 0 && /* @__PURE__ */ (0, import_react3.createElement)("li", { className: "mp-github-more" }, t("githubMoreChanges", { count: hiddenChanges }))), !hasRemote && /* @__PURE__ */ (0, import_react3.createElement)("p", { className: "mp-github-explain" }, t("githubNoRemote")), hasRemote && hasUntracked && /* @__PURE__ */ (0, import_react3.createElement)("div", { style: { display: "flex", flexDirection: "column", gap: "5px" } }, /* @__PURE__ */ (0, import_react3.createElement)("label", { style: { display: "flex", alignItems: "flex-start", gap: "7px", cursor: "pointer" } }, /* @__PURE__ */ (0, import_react3.createElement)(
        "input",
        {
          type: "checkbox",
          checked: includeUntracked,
          onChange: (event) => setIncludeUntracked(event.target.checked),
          disabled: Boolean(busy) || !connected,
          style: { flex: "0 0 auto", width: "14px", height: "14px", margin: "1px 0 0", padding: 0, accentColor: "var(--dsw-alias-brand-primary)" }
        }
      ), /* @__PURE__ */ (0, import_react3.createElement)("span", { style: { color: "var(--dsw-alias-label-primary)", fontSize: "11.5px", fontWeight: 600, lineHeight: 1.5 } }, t("githubIncludeUntracked", { count: untrackedCount }))), /* @__PURE__ */ (0, import_react3.createElement)("p", { className: "mp-github-hint" }, t("githubUntrackedHint"))), hasRemote && /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-form" }, !connected && /* @__PURE__ */ (0, import_react3.createElement)("p", { className: "mp-github-require" }, t("githubSignInToManage")), /* @__PURE__ */ (0, import_react3.createElement)("label", null, /* @__PURE__ */ (0, import_react3.createElement)("span", null, t("githubCommitMessage")), /* @__PURE__ */ (0, import_react3.createElement)("input", { value: commitMessage, onChange: (event) => setCommitMessage(event.target.value), disabled: Boolean(busy) || !connected, placeholder: t("githubCommitPlaceholder") })), /* @__PURE__ */ (0, import_react3.createElement)("p", { className: "mp-github-hint" }, t("githubPullHint")), pullReason && /* @__PURE__ */ (0, import_react3.createElement)("p", { className: "mp-github-hint" }, pullReason), pushBlocked && /* @__PURE__ */ (0, import_react3.createElement)("p", { className: "mp-github-hint" }, t("githubPushBlocked")), /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-actions" }, /* @__PURE__ */ (0, import_react3.createElement)(
        "button",
        {
          type: "button",
          className: "mp-primary-button",
          onClick: () => {
            void push();
          },
          disabled: Boolean(busy) || !connected || !canPush || commitBlocked,
          title: commitBlocked ? t("githubUntrackedHint") : void 0
        },
        busy === "push" ? t("githubPushing") : repo.clean ? t("githubPushOnly") : t("githubCommitPush")
      ), /* @__PURE__ */ (0, import_react3.createElement)(
        "button",
        {
          type: "button",
          className: "mp-quiet-button",
          onClick: () => {
            void pull();
          },
          disabled: Boolean(busy) || !connected || !canPull,
          title: pullReason || (!connected ? t("githubSignInToManage") : void 0)
        },
        busy === "pull" ? t("githubPulling") : t("githubPull")
      )))), repoState !== "error" && repo.error && !["git_missing", "not_repository", "no_workspace"].includes(repoState) && /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-inline-warning", role: "alert" }, repo.error)), error && /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-banner is-error", role: "alert" }, /* @__PURE__ */ (0, import_react3.createElement)("span", { "aria-hidden": "true" }, "!"), /* @__PURE__ */ (0, import_react3.createElement)("div", null, /* @__PURE__ */ (0, import_react3.createElement)("p", null, error))), notice && /* @__PURE__ */ (0, import_react3.createElement)("div", { className: "mp-github-banner is-success", role: "status" }, /* @__PURE__ */ (0, import_react3.createElement)("span", { "aria-hidden": "true" }, "\u2713"), /* @__PURE__ */ (0, import_react3.createElement)("div", null, /* @__PURE__ */ (0, import_react3.createElement)("p", null, notice))), /* @__PURE__ */ (0, import_react3.createElement)("p", { className: "mp-github-footer" }, t("githubFooter"))));
    }

    // src/export-menu.jsx
    var import_react4 = require("react");
    function ExportIcon({ size = 14 }) {
      return /* @__PURE__ */ (0, import_react4.createElement)("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.9", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", focusable: "false" }, /* @__PURE__ */ (0, import_react4.createElement)("path", { d: "M12 3v12" }), /* @__PURE__ */ (0, import_react4.createElement)("path", { d: "m7 10 5 5 5-5" }), /* @__PURE__ */ (0, import_react4.createElement)("path", { d: "M5 20h14" }));
    }
    function ExportControl({ t, onExport, exporting = false }) {
      const [open, setOpen] = (0, import_react4.useState)(false);
      const wrapRef = (0, import_react4.useRef)(null);
      const mainRef = (0, import_react4.useRef)(null);
      const menuRef = (0, import_react4.useRef)(null);
      const wasExportingRef = (0, import_react4.useRef)(false);
      (0, import_react4.useEffect)(() => {
        if (exporting) setOpen(false);
      }, [exporting]);
      (0, import_react4.useEffect)(() => {
        if (exporting) {
          wasExportingRef.current = true;
          return;
        }
        if (!wasExportingRef.current) return;
        wasExportingRef.current = false;
        const active = document.activeElement;
        if (!active || active === document.body || wrapRef.current?.contains(active)) mainRef.current?.focus();
      }, [exporting]);
      (0, import_react4.useEffect)(() => {
        if (!open) return void 0;
        const focusFirst = window.setTimeout(() => {
          menuRef.current?.querySelector('[role="menuitem"]')?.focus();
        }, 0);
        const onPointerDown = (event) => {
          if (!wrapRef.current?.contains(event.target)) setOpen(false);
        };
        const onKeyDown = (event) => {
          if (event.key !== "Escape") return;
          event.stopPropagation();
          setOpen(false);
          mainRef.current?.focus();
        };
        document.addEventListener("pointerdown", onPointerDown, true);
        document.addEventListener("keydown", onKeyDown, true);
        return () => {
          window.clearTimeout(focusFirst);
          document.removeEventListener("pointerdown", onPointerDown, true);
          document.removeEventListener("keydown", onKeyDown, true);
        };
      }, [open]);
      function choose(format) {
        if (exporting) return;
        setOpen(false);
        onExport?.(format);
        window.setTimeout(() => mainRef.current?.focus(), 0);
      }
      return /* @__PURE__ */ (0, import_react4.createElement)("div", { className: "mp-export-wrap", ref: wrapRef }, /* @__PURE__ */ (0, import_react4.createElement)(
        "button",
        {
          ref: mainRef,
          type: "button",
          className: "mp-deck-export-button",
          onClick: () => choose("html"),
          disabled: exporting,
          "aria-label": t("exportHtmlDefault"),
          title: t("exportHtmlDefaultHint")
        },
        exporting ? /* @__PURE__ */ (0, import_react4.createElement)("span", { className: "mp-export-spinner", "aria-hidden": "true" }) : /* @__PURE__ */ (0, import_react4.createElement)(ExportIcon, { size: 13 }),
        /* @__PURE__ */ (0, import_react4.createElement)("span", { className: "mp-export-label" }, exporting ? t("exportingButton") : t("exportButton"))
      ), /* @__PURE__ */ (0, import_react4.createElement)(
        "button",
        {
          type: "button",
          className: "mp-deck-export-caret",
          "aria-label": t("exportOptionsLabel"),
          title: t("exportOptionsLabel"),
          "aria-haspopup": "menu",
          "aria-expanded": open,
          "aria-controls": "mp-export-menu",
          onClick: () => setOpen((value) => !value),
          disabled: exporting
        },
        /* @__PURE__ */ (0, import_react4.createElement)("span", { "aria-hidden": "true" }, "\u25BE")
      ), open && /* @__PURE__ */ (0, import_react4.createElement)("div", { className: "mp-export-menu", id: "mp-export-menu", role: "menu", "aria-label": t("exportMenuLabel"), ref: menuRef }, /* @__PURE__ */ (0, import_react4.createElement)("button", { type: "button", role: "menuitem", className: "mp-export-option is-default", onClick: () => choose("html") }, /* @__PURE__ */ (0, import_react4.createElement)("span", { className: "mp-export-option-icon", "aria-hidden": "true" }, "HTML"), /* @__PURE__ */ (0, import_react4.createElement)("span", { className: "mp-export-option-copy" }, /* @__PURE__ */ (0, import_react4.createElement)("strong", null, t("exportHtmlOption")), /* @__PURE__ */ (0, import_react4.createElement)("span", null, t("exportHtmlOptionHint"))), /* @__PURE__ */ (0, import_react4.createElement)("span", { className: "mp-export-default-badge" }, t("exportDefaultBadge"))), /* @__PURE__ */ (0, import_react4.createElement)("button", { type: "button", role: "menuitem", className: "mp-export-option", onClick: () => choose("pptx") }, /* @__PURE__ */ (0, import_react4.createElement)("span", { className: "mp-export-option-icon is-pptx", "aria-hidden": "true" }, "PPTX"), /* @__PURE__ */ (0, import_react4.createElement)("span", { className: "mp-export-option-copy" }, /* @__PURE__ */ (0, import_react4.createElement)("strong", null, t("exportPptxOption")), /* @__PURE__ */ (0, import_react4.createElement)("span", null, t("exportPptxOptionHint")))), /* @__PURE__ */ (0, import_react4.createElement)("button", { type: "button", role: "menuitem", className: "mp-export-option", onClick: () => choose("pdf") }, /* @__PURE__ */ (0, import_react4.createElement)("span", { className: "mp-export-option-icon is-pdf", "aria-hidden": "true" }, "PDF"), /* @__PURE__ */ (0, import_react4.createElement)("span", { className: "mp-export-option-copy" }, /* @__PURE__ */ (0, import_react4.createElement)("strong", null, t("exportPdfOption")), /* @__PURE__ */ (0, import_react4.createElement)("span", null, t("exportPdfOptionHint"))))));
    }

    // src/slide-number-input.jsx
    var import_react5 = require("react");

    // shared/slide-jump.js
    function slideCount(total) {
      const count = Number(total);
      return Number.isSafeInteger(count) && count > 0 ? count : 0;
    }
    function clampSlideIndex(current, total) {
      const count = slideCount(total);
      if (count === 0) return 0;
      const value = Number(current);
      const index = Number.isFinite(value) ? Math.trunc(value) : 0;
      return Math.min(count - 1, Math.max(0, index));
    }
    function slideNumberText(current, total) {
      const count = slideCount(total);
      if (count === 0) return "0";
      return String(clampSlideIndex(current, count) + 1);
    }
    function parseSlideJump(raw, total) {
      const count = slideCount(total);
      let text = "";
      if (typeof raw === "string") text = raw;
      else if (typeof raw === "number" && Number.isFinite(raw)) text = String(raw);
      const trimmed = text.trim();
      if (trimmed === "") return { valid: false, index: null, value: null, reason: "empty" };
      if (!/^[0-9]+$/.test(trimmed)) return { valid: false, index: null, value: null, reason: "invalid" };
      const number = Number(trimmed);
      if (!Number.isSafeInteger(number)) return { valid: false, index: null, value: null, reason: "out-of-range" };
      if (count === 0) return { valid: false, index: null, value: null, reason: "no-slides" };
      if (number < 1 || number > count) return { valid: false, index: null, value: null, reason: "out-of-range" };
      return { valid: true, index: number - 1, value: String(number), reason: "ok" };
    }
    function normalizeSlideInput(raw, current, total) {
      const parsed = parseSlideJump(raw, total);
      const fallbackIndex = clampSlideIndex(current, total);
      const fallbackValue = slideNumberText(current, total);
      if (!parsed.valid) {
        return { valid: false, index: fallbackIndex, value: fallbackValue, changed: false, reason: parsed.reason };
      }
      return {
        valid: true,
        index: parsed.index,
        value: parsed.value,
        changed: parsed.index !== fallbackIndex,
        reason: "ok"
      };
    }

    // src/slide-number-input.jsx
    var SELECT_DELAY_MS = 0;
    function SlideNumberInput({ current = 0, total = 0, onJump, ariaLabel, title, prefix = "Slide" }) {
      const numericTotal = Number(total);
      const count = Number.isSafeInteger(numericTotal) && numericTotal > 0 ? numericTotal : 0;
      const currentValue = slideNumberText(current, count);
      const label = ariaLabel || "Slide number";
      const hint = title || (count > 0 ? `Type a slide number from 1 to ${count} and press Enter to jump` : "No slides to jump to");
      const [draft, setDraft] = (0, import_react5.useState)(currentValue);
      const draftRef = (0, import_react5.useRef)(currentValue);
      const inputRef = (0, import_react5.useRef)(null);
      const focusedRef = (0, import_react5.useRef)(false);
      const dirtyRef = (0, import_react5.useRef)(false);
      const selectTimerRef = (0, import_react5.useRef)(0);
      function updateDraft(value) {
        draftRef.current = value;
        setDraft(value);
      }
      (0, import_react5.useEffect)(() => {
        if (!focusedRef.current || !dirtyRef.current) {
          dirtyRef.current = false;
          draftRef.current = currentValue;
          setDraft(currentValue);
        }
      }, [currentValue]);
      (0, import_react5.useEffect)(() => () => window.clearTimeout(selectTimerRef.current), []);
      function selectSoon() {
        window.clearTimeout(selectTimerRef.current);
        selectTimerRef.current = window.setTimeout(() => {
          selectTimerRef.current = 0;
          if (focusedRef.current) inputRef.current?.select();
        }, SELECT_DELAY_MS);
      }
      function revert() {
        dirtyRef.current = false;
        updateDraft(currentValue);
      }
      function commit(keepFocus) {
        if (count === 0) {
          revert();
          if (keepFocus) selectSoon();
          return;
        }
        const result = normalizeSlideInput(draftRef.current, current, count);
        dirtyRef.current = false;
        if (!result.valid || result.changed && typeof onJump !== "function") {
          updateDraft(result.value);
          if (keepFocus) selectSoon();
          return;
        }
        updateDraft(result.value);
        if (result.changed) onJump(result.index);
        if (keepFocus) {
          if (focusedRef.current && document.activeElement !== inputRef.current) {
            inputRef.current?.focus({ preventScroll: true });
          }
          selectSoon();
        }
      }
      function handleFocus(event) {
        focusedRef.current = true;
        dirtyRef.current = false;
        updateDraft(currentValue);
        event.currentTarget.select();
      }
      function handleClick(event) {
        const input = event.currentTarget;
        if (input.selectionStart === input.selectionEnd) input.select();
      }
      function handleChange(event) {
        dirtyRef.current = true;
        updateDraft(event.target.value);
      }
      function handleBlur() {
        focusedRef.current = false;
        commit(false);
      }
      function handleKeyDown(event) {
        if (event.nativeEvent?.isComposing) return;
        if (event.key === "Enter") {
          event.preventDefault();
          commit(true);
          return;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          revert();
          selectSoon();
        }
      }
      return /* @__PURE__ */ (0, import_react5.createElement)("span", { className: "mp-slide-jump mp-slide-count" }, /* @__PURE__ */ (0, import_react5.createElement)("span", { className: "mp-slide-jump-label", "aria-hidden": "true" }, prefix), /* @__PURE__ */ (0, import_react5.createElement)(
        "input",
        {
          ref: inputRef,
          type: "text",
          className: "mp-slide-jump-input",
          value: draft,
          inputMode: "numeric",
          pattern: "[0-9]*",
          enterKeyHint: "go",
          autoComplete: "off",
          autoCorrect: "off",
          autoCapitalize: "off",
          spellCheck: false,
          disabled: count === 0,
          "aria-label": label,
          title: hint,
          onChange: handleChange,
          onFocus: handleFocus,
          onClick: handleClick,
          onBlur: handleBlur,
          onKeyDown: handleKeyDown
        }
      ), /* @__PURE__ */ (0, import_react5.createElement)("span", { className: "mp-slide-jump-total" }, `of ${count}`), /* @__PURE__ */ (0, import_react5.createElement)("span", { className: "mp-sr-only mp-slide-jump-status", role: "status", "aria-live": "polite", "aria-atomic": "true" }, `Slide ${currentValue} of ${count}`));
    }

    // src/client.jsx
    var PANEL_ID = "marp-preview";
    var STORAGE_KEY = "dsh.marp-live-preview.v1";
    var DRAFTS_KEY = "dsh.marp-live-preview.drafts.v1";
    var HOME_KEY = "dsh.marp-live-preview.home.v1";
    var API_BASE = "/api/marp-preview";
    var LINE_HEIGHT = 20;
    var SAVE_DELAY_MS = 700;
    var ApiRequestError = class extends Error {
      constructor(message, status, code, payload) {
        super(message);
        this.name = "ApiRequestError";
        this.status = status;
        this.code = code;
        this.payload = payload;
      }
    };
    async function apiRequest(path, { method = "GET", body } = {}) {
      const headers = {};
      if (body !== void 0) headers["Content-Type"] = "application/json";
      let response;
      try {
        response = await fetch(`${API_BASE}${path}`, {
          method,
          headers,
          body: body === void 0 ? void 0 : JSON.stringify(body),
          credentials: "same-origin",
          cache: "no-store"
        });
      } catch {
        throw new ApiRequestError("Could not reach the Marp preview service.", 0, "network_error", {});
      }
      let payload = null;
      try {
        payload = await response.json();
      } catch {
      }
      if (!response.ok || payload?.ok !== true) {
        throw new ApiRequestError(
          payload?.message || `Request failed (${response.status}).`,
          response.status,
          payload?.code || "http_error",
          payload || {}
        );
      }
      return payload;
    }
    function describeError(t, error) {
      switch (error?.code) {
        case "network_error":
          return t("errNetwork");
        case "not_found":
        case "asset_not_found":
          return t("errNotFound");
        case "outside_workspace":
          return t("errOutsideWorkspace");
        case "deck_too_large":
        case "request_too_large":
          return t("errDeckTooLarge");
        case "not_markdown":
          return t("errNotMarkdown");
        case "missing_path":
        case "invalid_path":
          return t("errInvalidPath");
        case "invalid_content":
        case "missing_revision":
          return t("errSaveRequest");
        case "conflict":
          return t("errConflict");
        case "already_exists":
          return t("errDeckExists");
        case "render_failed":
          return error.message || t("errRenderGeneric");
        case "terminal_unavailable":
          return t("errTerminalUnavailable");
        default:
          return t("errUnknown");
      }
    }
    function formatFileSize(bytes) {
      const value = Number(bytes);
      if (!Number.isFinite(value) || value < 0) return "";
      if (value < 1024) return `${Math.round(value)} B`;
      if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
      return `${(value / (1024 * 1024)).toFixed(2)} MB`;
    }
    function exportFormatLabel(format) {
      if (format === "pptx") return "PowerPoint";
      if (format === "pdf") return "PDF";
      return "HTML";
    }
    function exportActivity(format) {
      if (format === "pptx") return { title: "exportingPptx", hint: "exportWorkingPptxHint" };
      if (format === "pdf") return { title: "exportingPdf", hint: "exportWorkingPdfHint" };
      return { title: "exportingHtml", hint: "exportWorkingHtmlHint" };
    }
    function isWorksheetPdfEntry(entry) {
      return entry?.kind === "file" && (entry.pdf === true || /\.pdf$/i.test(String(entry.relativePath || entry.name || "")));
    }
    function worksheetPreviewUrl(entry) {
      const version = `${Math.round(Number(entry.mtimeMs) || 0)}-${Number(entry.size) || 0}`;
      return `${API_BASE}/pdf?path=${encodeURIComponent(entry.path)}&v=${encodeURIComponent(version)}#view=FitH`;
    }
    function emptyStore() {
      return {
        version: 1,
        lastDeckPath: null,
        mode: "split",
        recent: [],
        decks: {}
      };
    }
    function readStore() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw === null) return emptyStore();
        const parsed = JSON.parse(raw);
        if (parsed === null || typeof parsed !== "object") return emptyStore();
        return {
          ...emptyStore(),
          ...parsed,
          recent: Array.isArray(parsed.recent) ? parsed.recent.filter((item) => typeof item === "string") : [],
          decks: parsed.decks !== null && typeof parsed.decks === "object" ? parsed.decks : {}
        };
      } catch {
        return emptyStore();
      }
    }
    function writeStore(store) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
      } catch {
      }
    }
    function readDrafts() {
      try {
        const raw = window.localStorage.getItem(DRAFTS_KEY);
        if (raw === null) return {};
        const parsed = JSON.parse(raw);
        return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
      } catch {
        return {};
      }
    }
    function writeDrafts(drafts) {
      try {
        if (Object.keys(drafts).length === 0) window.localStorage.removeItem(DRAFTS_KEY);
        else window.localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
      } catch {
      }
    }
    function readHomeId() {
      try {
        const value = window.localStorage.getItem(HOME_KEY);
        return typeof value === "string" && value.length > 0 ? value : null;
      } catch {
        return null;
      }
    }
    function writeHomeId(id) {
      try {
        if (typeof id === "string" && id.length > 0) window.localStorage.setItem(HOME_KEY, id);
        else window.localStorage.removeItem(HOME_KEY);
      } catch {
      }
    }
    function stashDraft(path, content, revision) {
      const drafts = readDrafts();
      drafts[path] = { content, revision, updatedAt: Date.now() };
      writeDrafts(drafts);
    }
    function removeDraft(path) {
      const drafts = readDrafts();
      if (!(path in drafts)) return;
      delete drafts[path];
      writeDrafts(drafts);
    }
    function Icon({ size = 16, children, className, ...props }) {
      return /* @__PURE__ */ (0, import_react6.createElement)(
        "svg",
        {
          width: size,
          height: size,
          viewBox: "0 0 16 16",
          fill: "none",
          stroke: "currentColor",
          strokeWidth: "1.4",
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": "true",
          focusable: "false",
          className,
          ...props
        },
        children
      );
    }
    function MarpGlyph({ size = 20 }) {
      return /* @__PURE__ */ (0, import_react6.createElement)("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true", focusable: "false" }, /* @__PURE__ */ (0, import_react6.createElement)("rect", { x: "2.5", y: "4", width: "19", height: "13", rx: "2.5", stroke: "currentColor", strokeWidth: "1.6" }), /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "M8 10.5 10.5 12.5 8 14.5", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round" }), /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "M12.5 14.5H16", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round" }), /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "M8 20H16", stroke: "currentColor", strokeWidth: "1.6", strokeLinecap: "round" }));
    }
    function DeckIcon({ size = 15, className }) {
      return /* @__PURE__ */ (0, import_react6.createElement)(Icon, { size, className }, /* @__PURE__ */ (0, import_react6.createElement)("rect", { x: "2", y: "2.5", width: "12", height: "9", rx: "1.6" }), /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "M5.3 14h5.4M8 11.5V14" }));
    }
    function FilesIcon({ size = 14 }) {
      return /* @__PURE__ */ (0, import_react6.createElement)(Icon, { size }, /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "M2.2 4.2h4l1.3 1.7h6.3v6.8H2.2z" }));
    }
    function TerminalIcon({ size = 14 }) {
      return /* @__PURE__ */ (0, import_react6.createElement)(Icon, { size }, /* @__PURE__ */ (0, import_react6.createElement)("rect", { x: "1.8", y: "2.7", width: "12.4", height: "10.6", rx: "1.6" }), /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "m4.7 6.2 2.2 2-2.2 2M8.3 10.4h3" }));
    }
    function PlusIcon({ size = 14 }) {
      return /* @__PURE__ */ (0, import_react6.createElement)(Icon, { size }, /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "M8 3v10M3 8h10" }));
    }
    function ChevronDownIcon({ size = 13 }) {
      return /* @__PURE__ */ (0, import_react6.createElement)(Icon, { size }, /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "m4 6 4 4 4-4" }));
    }
    function ChevronLeftIcon({ size = 16 }) {
      return /* @__PURE__ */ (0, import_react6.createElement)(Icon, { size }, /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "m9.5 3.5-4.5 4.5 4.5 4.5" }));
    }
    function ChevronRightIcon({ size = 16 }) {
      return /* @__PURE__ */ (0, import_react6.createElement)(Icon, { size }, /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "m6.5 3.5 4.5 4.5-4.5 4.5" }));
    }
    function CloseIcon({ size = 14 }) {
      return /* @__PURE__ */ (0, import_react6.createElement)(Icon, { size }, /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "m4 4 8 8M12 4l-8 8" }));
    }
    function SearchIcon({ size = 15 }) {
      return /* @__PURE__ */ (0, import_react6.createElement)(Icon, { size }, /* @__PURE__ */ (0, import_react6.createElement)("circle", { cx: "7", cy: "7", r: "4.3" }), /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "m10.2 10.2 3.4 3.4" }));
    }
    function CheckIcon({ size = 14 }) {
      return /* @__PURE__ */ (0, import_react6.createElement)(Icon, { size }, /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "m3 8.5 3.2 3.2L13 4.9" }));
    }
    function AlertIcon({ size = 15 }) {
      return /* @__PURE__ */ (0, import_react6.createElement)(Icon, { size }, /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "M8 2.3 14.1 13H1.9L8 2.3Z" }), /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "M8 6.3v3.6" }), /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "M8 11.8h.01", strokeWidth: "1.8" }));
    }
    function EditIcon({ size = 14 }) {
      return /* @__PURE__ */ (0, import_react6.createElement)(Icon, { size }, /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "m9.6 3.4 3 3M3 13l.8-3.2 7.6-7.6 2.4 2.4-7.6 7.6L3 13Z" }));
    }
    function FollowIcon({ size = 14 }) {
      return /* @__PURE__ */ (0, import_react6.createElement)(Icon, { size }, /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "M3 8a5 5 0 0 1 8.5-3.6L13 6M13 3v3h-3M13 8a5 5 0 0 1-8.5 3.6L3 10M3 13v-3h3" }));
    }
    function RefreshIcon({ size = 14 }) {
      return /* @__PURE__ */ (0, import_react6.createElement)(Icon, { size }, /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "M13 6.2A5.5 5.5 0 1 0 13.4 10" }), /* @__PURE__ */ (0, import_react6.createElement)("path", { d: "M13 2.8v3.5H9.5" }));
    }
    function Spin({ large = false }) {
      return /* @__PURE__ */ (0, import_react6.createElement)("span", { className: `mp-spinner${large ? " mp-spinner-large" : ""}`, "aria-hidden": "true" });
    }
    function SaveStatus({ label, kind, errorMessage, onSave, onRetry, saveLabel, retryLabel }) {
      return /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-save-status", "data-state": kind, title: errorMessage || void 0, "aria-live": "polite" }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-save-dot", "aria-hidden": "true" }), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-save-label" }, label), kind === "dirty" && /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-save-button", onClick: onSave }, saveLabel), kind === "error" && onRetry && /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-save-button", onClick: onRetry }, retryLabel));
    }
    var GutterLines = (0, import_react6.memo)(function GutterLines2({ lineCount, activeStart, activeEnd }) {
      const lines = [];
      for (let line = 0; line < lineCount; line += 1) {
        const highlighted = line >= activeStart && line <= activeEnd;
        lines.push(
          /* @__PURE__ */ (0, import_react6.createElement)("div", { key: line, className: `mp-gutter-line${highlighted ? " is-active" : ""}` }, line + 1)
        );
      }
      return /* @__PURE__ */ (0, import_react6.createElement)(import_react6.Fragment, null, lines);
    });
    function HighlightTokens({ source, tokens, palette }) {
      const spans = [];
      let position = 0;
      for (let index = 0; index < tokens.length; index += 1) {
        const token = tokens[index];
        if (token.start < position) continue;
        if (token.start > position) {
          spans.push(/* @__PURE__ */ (0, import_react6.createElement)("span", { key: `plain-${index}`, style: { color: palette.plain } }, source.slice(position, token.start)));
        }
        spans.push(
          /* @__PURE__ */ (0, import_react6.createElement)("span", { key: `token-${index}`, className: `mp-token mp-token-${token.kind.replaceAll(".", "-")}`, "data-token-kind": token.kind, style: { color: tokenColor(token.kind, palette) } }, source.slice(token.start, token.end))
        );
        position = token.end;
      }
      if (position < source.length) spans.push(/* @__PURE__ */ (0, import_react6.createElement)("span", { key: "plain-end", style: { color: palette.plain } }, source.slice(position)));
      return spans;
    }
    function OpenDeckTray({ t, paths, state, summaries, activePath, activeSlide, activeSlideCount, recent, chatStates, onChange, onClose, onNew, onGithub, githubButtonRef, onExport, exporting }) {
      if (paths.length === 0) return null;
      const summaryByPath = new Map(summaries.map((item) => [item.path, item]));
      const catalogByPath = new Map(recent.map((item) => [item.path, item]));
      return /* @__PURE__ */ (0, import_react6.createElement)("nav", { className: "mp-deck-tray", "aria-label": t("openDecksLabel") }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-deck-tray-inner" }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-deck-tray-label" }, t("openDecksLabel")), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-deck-tray-list", role: "tablist", "aria-label": t("openDecksLabel") }, paths.map((path) => {
        const summary = summaryByPath.get(path) ?? catalogByPath.get(path);
        const name = summary?.name ?? state?.[path]?.name ?? catalogByPath.get(path)?.name ?? path.split(/[\\/]/).pop();
        const stored = state?.[path];
        const isActive = path === activePath;
        const conflict = stored?.conflict;
        const slides = isActive ? activeSlideCount : stored?.slideCount;
        return /* @__PURE__ */ (0, import_react6.createElement)("div", { key: path, className: `mp-deck-tab${isActive ? " is-active" : ""}${conflict ? " has-conflict" : ""}` }, /* @__PURE__ */ (0, import_react6.createElement)(
          "button",
          {
            type: "button",
            role: "tab",
            "aria-selected": isActive,
            title: `${path}
    ${conflict ? t("changedOnDiskBody") : stored?.draft ? t("draftLabelHint") : ""}`,
            className: "mp-deck-tab-select",
            onClick: () => onChange(path),
            onAuxClick: (event) => {
              if (event.button === 1) onClose(path);
            }
          },
          /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-deck-tab-name" }, name),
          conflict ? /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-deck-tab-state is-warn" }, t("changedOnDiskTitle")) : stored?.draft ? /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-deck-tab-state is-warn" }, t("draftLabel")) : slides ? /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-deck-tab-state" }, slides ? t("slideShort", { current: String(activeSlide + 1), total: String(slides) }) : "") : null,
          chatStates?.[path]?.running ? /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-deck-tab-agent", title: "Agent working", "aria-label": "Agent working" }, "\u2726") : null
        ), /* @__PURE__ */ (0, import_react6.createElement)(
          "button",
          {
            type: "button",
            className: "mp-deck-tab-close",
            "aria-label": t("closeDeckTab", { name }),
            title: t("closeDeckTab", { name }),
            onClick: () => onClose(path)
          },
          /* @__PURE__ */ (0, import_react6.createElement)(CloseIcon, { size: 11 })
        ));
      })), /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-deck-new-button", onClick: onNew, title: t("newDeck") }, /* @__PURE__ */ (0, import_react6.createElement)(PlusIcon, { size: 12 }), /* @__PURE__ */ (0, import_react6.createElement)("span", null, t("newDeck"))), /* @__PURE__ */ (0, import_react6.createElement)(ExportControl, { t, onExport, exporting }), /* @__PURE__ */ (0, import_react6.createElement)(
        "button",
        {
          ref: githubButtonRef,
          type: "button",
          className: "mp-deck-github-button",
          onClick: onGithub,
          "aria-haspopup": "dialog",
          title: t("githubOpenButtonTitle")
        },
        /* @__PURE__ */ (0, import_react6.createElement)(GithubIcon, { size: 13 }),
        /* @__PURE__ */ (0, import_react6.createElement)("span", null, t("githubButton"))
      )));
    }
    function LibraryView({
      t,
      title,
      decks,
      recent,
      loading,
      loaded,
      error,
      openError,
      query,
      onQueryChange,
      onPick,
      onRetry,
      onClose,
      overlay = false
    }) {
      const recentOrder = (0, import_react6.useMemo)(() => new Map(recent.map((item, index) => [item, index])), [recent]);
      const sortedDecks = (0, import_react6.useMemo)(() => {
        return [...decks].sort((left, right) => {
          const leftOrder = recentOrder.get(left.path);
          const rightOrder = recentOrder.get(right.path);
          if (leftOrder !== void 0 || rightOrder !== void 0) {
            return (leftOrder ?? Number.MAX_SAFE_INTEGER) - (rightOrder ?? Number.MAX_SAFE_INTEGER);
          }
          return left.relativePath.localeCompare(right.relativePath);
        });
      }, [decks, recentOrder]);
      const normalizedQuery = query.trim().toLowerCase();
      const filteredDecks = (0, import_react6.useMemo)(() => {
        if (normalizedQuery === "") return sortedDecks;
        return sortedDecks.filter((deck) => {
          return `${deck.name} ${deck.relativePath} ${deck.workspaceTitle}`.toLowerCase().includes(normalizedQuery);
        });
      }, [normalizedQuery, sortedDecks]);
      const isInitialLoading = loading && decks.length === 0;
      const showLoadError = !loading && error && decks.length === 0;
      const showEmpty = loaded && !error && decks.length === 0;
      const showNoMatches = loaded && decks.length > 0 && filteredDecks.length === 0;
      return /* @__PURE__ */ (0, import_react6.createElement)(
        "div",
        {
          className: "mp-library",
          role: overlay ? "dialog" : void 0,
          "aria-modal": overlay ? "true" : void 0,
          "aria-label": overlay ? title : void 0
        },
        /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-library-head" }, /* @__PURE__ */ (0, import_react6.createElement)("h2", { className: "mp-library-title" }, title), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-library-count" }, loading ? /* @__PURE__ */ (0, import_react6.createElement)(Spin, null) : loaded ? t("deckCount", { count: String(decks.length) }) : null), /* @__PURE__ */ (0, import_react6.createElement)(
          "button",
          {
            type: "button",
            className: "mp-icon-button",
            onClick: onRetry,
            disabled: loading,
            "aria-label": t("refreshDecks"),
            title: t("refreshDecks")
          },
          /* @__PURE__ */ (0, import_react6.createElement)(RefreshIcon, { size: 14 })
        ), onClose && /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-icon-button", onClick: onClose, "aria-label": t("closeLibrary"), title: t("closeLibrary") }, /* @__PURE__ */ (0, import_react6.createElement)(CloseIcon, { size: 15 }))),
        /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-library-search" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-search-field" }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-search-icon" }, /* @__PURE__ */ (0, import_react6.createElement)(SearchIcon, null)), /* @__PURE__ */ (0, import_react6.createElement)(
          "input",
          {
            className: "mp-search-input",
            type: "search",
            value: query,
            onChange: (event) => onQueryChange(event.target.value),
            placeholder: t("searchPlaceholder"),
            "aria-label": t("searchDecks"),
            autoFocus: overlay,
            spellCheck: false
          }
        ), query !== "" && /* @__PURE__ */ (0, import_react6.createElement)(
          "button",
          {
            type: "button",
            className: "mp-search-clear",
            onClick: () => onQueryChange(""),
            "aria-label": t("clearSearch"),
            title: t("clearSearch")
          },
          /* @__PURE__ */ (0, import_react6.createElement)(CloseIcon, { size: 13 })
        ))),
        openError && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-library-error", role: "alert" }, /* @__PURE__ */ (0, import_react6.createElement)(AlertIcon, { size: 14 }), /* @__PURE__ */ (0, import_react6.createElement)("span", null, openError)),
        isInitialLoading && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-library-state", role: "status", "aria-live": "polite" }, /* @__PURE__ */ (0, import_react6.createElement)(Spin, { large: true }), /* @__PURE__ */ (0, import_react6.createElement)("span", null, t("loadingDecks"))),
        showLoadError && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-library-state", role: "alert" }, /* @__PURE__ */ (0, import_react6.createElement)("h3", { className: "mp-library-state-title" }, t("couldNotLoadDecks")), /* @__PURE__ */ (0, import_react6.createElement)("p", { className: "mp-library-state-text" }, error), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-library-state-actions" }, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-primary-button", onClick: onRetry }, t("retry")))),
        showEmpty && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-library-state" }, /* @__PURE__ */ (0, import_react6.createElement)("h3", { className: "mp-library-state-title" }, t("noDecks")), /* @__PURE__ */ (0, import_react6.createElement)("p", { className: "mp-library-state-text" }, t("noDecksHint")), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-library-state-actions" }, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-quiet-button", onClick: onRetry }, t("retry")))),
        showNoMatches && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-library-state" }, /* @__PURE__ */ (0, import_react6.createElement)("p", { className: "mp-library-state-text" }, t("noSearchResults", { query })), /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-quiet-button", onClick: () => onQueryChange("") }, t("clearSearch"))),
        !isInitialLoading && !showLoadError && !showEmpty && !showNoMatches && filteredDecks.length > 0 && /* @__PURE__ */ (0, import_react6.createElement)(DeckFileTree, { decks: filteredDecks, onPick })
      );
    }
    function libraryTree(decks) {
      const roots = /* @__PURE__ */ new Map();
      for (const deck of decks) {
        let root = roots.get(deck.workspaceId);
        if (!root) {
          root = { name: deck.workspaceTitle, path: deck.workspaceId, folders: /* @__PURE__ */ new Map(), decks: [] };
          roots.set(deck.workspaceId, root);
        }
        const parts = deck.relativePath.split(/[\\/]/).filter(Boolean);
        if (parts.at(-1) !== deck.name) continue;
        let node = root;
        for (const part of parts.slice(0, -1)) {
          let folder = node.folders.get(part);
          if (!folder) {
            folder = { name: part, path: `${node.path}/${part}`, folders: /* @__PURE__ */ new Map(), decks: [] };
            node.folders.set(part, folder);
          }
          node = folder;
        }
        node.decks.push(deck);
      }
      return [...roots.values()];
    }
    function scrubLibraryNodes(nodes, query = "") {
      return [...nodes].flatMap((node) => {
        if (!(node.folders instanceof Map)) return [node];
        const children = scrubLibraryNodes([...node.folders.values(), ...node.decks], query);
        return children.length > 0 ? [{ ...node, expanded: query.trim() !== "", children }] : [];
      });
    }
    function DeckTreeBranch({ node, depth, expanded, onToggle, onPick }) {
      const isFolder = node.folders instanceof Map;
      if (isFolder) {
        const opened = expanded.has(node.path);
        return /* @__PURE__ */ (0, import_react6.createElement)("li", { className: "mp-tree-branch" }, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: `mp-tree-row is-folder${opened ? " is-open" : ""}`, style: { paddingLeft: 12 + depth * 16 }, onClick: () => onToggle(node.path), "aria-expanded": opened }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-tree-chevron", "aria-hidden": "true" }, opened ? "\u25BE" : "\u25B8"), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-folder-icon", "aria-hidden": "true" }, "\u25B0"), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-tree-name" }, node.name), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-tree-count" }, node.children?.length)), opened && /* @__PURE__ */ (0, import_react6.createElement)("ul", { className: "mp-tree-children" }, node.children.map((child) => /* @__PURE__ */ (0, import_react6.createElement)(DeckTreeBranch, { key: child.id ?? child.path, node: child, depth: depth + 1, expanded, onToggle, onPick }))));
      }
      return /* @__PURE__ */ (0, import_react6.createElement)("li", null, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-tree-row is-file", style: { paddingLeft: 38 + depth * 14 }, title: node.path, onClick: () => onPick(node.path) }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-file-glyph", "aria-hidden": "true" }, "\u25C7"), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-tree-name" }, node.name), node.slideCount != null && /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-tree-count" }, node.slideCount)));
    }
    function DeckExplorer({ t, workspace, entries, truncated, decks, loading, error, loaded, activePath, onRefresh, onPick, onClose }) {
      return /* @__PURE__ */ (0, import_react6.createElement)("aside", { className: "mp-explorer", "aria-label": t("explorerLabel") }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-explorer-heading" }, /* @__PURE__ */ (0, import_react6.createElement)("span", null, t("explorerTitle")), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-explorer-heading-actions" }, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-icon-button", "aria-label": t("refreshFiles"), title: t("refreshFiles"), disabled: loading, onClick: onRefresh }, /* @__PURE__ */ (0, import_react6.createElement)(RefreshIcon, { size: 13 })), onClose && /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-icon-button", "aria-label": t("closeFiles"), title: t("closeFiles"), autoFocus: true, onClick: onClose }, /* @__PURE__ */ (0, import_react6.createElement)(CloseIcon, { size: 13 })))), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-explorer-scroll" }, loaded && !error ? /* @__PURE__ */ (0, import_react6.createElement)(import_react6.Fragment, null, /* @__PURE__ */ (0, import_react6.createElement)(ProjectFileTree, { t, workspace, entries, decks, activePath, onPick }), truncated && /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-explorer-note" }, t("explorerTruncated"))) : loading ? /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-explorer-note" }, t("readingFolders")) : error ? /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-explorer-note", onClick: onRefresh }, t("retryFolders")) : null), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-explorer-active", title: workspace?.path ?? "" }, workspace?.path ?? t("noExplorerWorkspace")));
    }
    function folderPaths(nodes) {
      const result = [];
      for (const node of nodes) {
        if (!(node.folders instanceof Map)) continue;
        result.push(node.path, ...folderPaths(node.children ?? []));
      }
      return result;
    }
    function DeckFileTree({ decks, onPick }) {
      const roots = (0, import_react6.useMemo)(() => scrubLibraryNodes(libraryTree(decks)), [decks]);
      const [expanded, setExpanded] = (0, import_react6.useState)(() => new Set(folderPaths(roots)));
      const knownFolders = (0, import_react6.useRef)(new Set(folderPaths(roots)));
      (0, import_react6.useEffect)(() => {
        const fresh = folderPaths(roots).filter((path) => !knownFolders.current.has(path));
        if (fresh.length === 0) return;
        for (const path of fresh) knownFolders.current.add(path);
        setExpanded((previous) => /* @__PURE__ */ new Set([...previous, ...fresh]));
      }, [roots]);
      const isOpen = (node) => expanded.has(node.path);
      const nextExpanded = (path) => setExpanded((previous) => {
        const next = new Set(previous);
        if (next.has(path)) next.delete(path);
        else next.add(path);
        return next;
      });
      return /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-library-list mp-file-tree", role: "tree", "aria-label": "Deck folders" }, /* @__PURE__ */ (0, import_react6.createElement)("ul", { className: "mp-tree-roots" }, roots.map((root) => /* @__PURE__ */ (0, import_react6.createElement)("li", { key: root.path, className: "mp-tree-branch" }, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: `mp-tree-row is-root${isOpen(root) ? " is-open" : ""}`, "aria-expanded": isOpen(root), onClick: () => nextExpanded(root.path) }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-tree-chevron", "aria-hidden": "true" }, isOpen(root) ? "\u25BE" : "\u25B8"), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-folder-icon", "aria-hidden": "true" }, "\u25B0"), /* @__PURE__ */ (0, import_react6.createElement)("strong", null, root.name)), isOpen(root) && /* @__PURE__ */ (0, import_react6.createElement)("ul", { className: "mp-tree-children" }, root.children.map((node) => /* @__PURE__ */ (0, import_react6.createElement)(DeckTreeBranch, { key: node.path ?? node.name, node, depth: 0, expanded, onToggle: nextExpanded, onPick })))))));
    }
    function projectFileTree(workspace, entries) {
      const root = {
        key: "@root",
        name: workspace?.title || "Deck home",
        kind: "folder",
        path: workspace?.path || "",
        folders: /* @__PURE__ */ new Map(),
        files: []
      };
      for (const entry of entries) {
        const parts = String(entry.relativePath || "").split("/").filter(Boolean);
        if (parts.length === 0) continue;
        let node = root;
        for (let index = 0; index < parts.length - 1; index += 1) {
          const part = parts[index];
          let folder = node.folders.get(part);
          if (!folder) {
            const relativePath = parts.slice(0, index + 1).join("/");
            folder = {
              key: `folder:${relativePath}`,
              name: part,
              kind: "folder",
              relativePath,
              folders: /* @__PURE__ */ new Map(),
              files: []
            };
            node.folders.set(part, folder);
          }
          node = folder;
        }
        const name = parts[parts.length - 1];
        if (entry.kind === "folder") {
          let folder = node.folders.get(name);
          if (!folder) {
            folder = {
              key: `folder:${entry.relativePath}`,
              name,
              kind: "folder",
              relativePath: entry.relativePath,
              folders: /* @__PURE__ */ new Map(),
              files: []
            };
            node.folders.set(name, folder);
          }
          folder.path = entry.path;
        } else {
          node.files.push({
            key: `file:${entry.relativePath}`,
            name,
            kind: "file",
            relativePath: entry.relativePath,
            path: entry.path,
            markdown: entry.markdown === true
          });
        }
      }
      const finish = (node) => {
        const folders = [...node.folders.values()].sort((left, right) => left.name.localeCompare(right.name, void 0, { numeric: true })).map(finish);
        const files = [...node.files].sort((left, right) => left.name.localeCompare(right.name, void 0, { numeric: true }));
        return { ...node, children: [...folders, ...files] };
      };
      return finish(root);
    }
    function activeProjectFolderKeys(root, activePath) {
      const keys = /* @__PURE__ */ new Set([root.key]);
      if (!activePath) return keys;
      const visit = (node) => {
        for (const child of node.children) {
          if (child.kind === "file") {
            if (child.path === activePath) return true;
            continue;
          }
          if (visit(child)) {
            keys.add(child.key);
            return true;
          }
        }
        return false;
      };
      visit(root);
      return keys;
    }
    function ProjectTreeBranch({ t, node, depth, expanded, onToggle, onPick, activePath, slideCounts }) {
      if (node.kind === "folder") {
        const opened = expanded.has(node.key);
        return /* @__PURE__ */ (0, import_react6.createElement)("li", { className: "mp-tree-branch" }, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: `mp-tree-row is-folder${opened ? " is-open" : ""}`, style: { paddingLeft: 12 + depth * 16 }, onClick: () => onToggle(node.key), "aria-expanded": opened, title: node.path || node.name }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-tree-chevron", "aria-hidden": "true" }, opened ? "\u25BE" : "\u25B8"), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-folder-icon", "aria-hidden": "true" }, "\u25B0"), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-tree-name" }, node.name), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-tree-count" }, node.children.length)), opened && /* @__PURE__ */ (0, import_react6.createElement)("ul", { className: "mp-tree-children" }, node.children.map((child) => /* @__PURE__ */ (0, import_react6.createElement)(ProjectTreeBranch, { key: child.key, t, node: child, depth: depth + 1, expanded, onToggle, onPick, activePath, slideCounts }))));
      }
      if (!node.markdown) {
        return /* @__PURE__ */ (0, import_react6.createElement)("li", null, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-tree-row is-file is-static", style: { paddingLeft: 38 + depth * 14 }, title: t("fileNotMarkdown", { name: node.relativePath }) }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-file-glyph", "aria-hidden": "true" }, "\xB7"), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-tree-name" }, node.name)));
      }
      const slideCount2 = slideCounts.get(node.path);
      return /* @__PURE__ */ (0, import_react6.createElement)("li", null, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: `mp-tree-row is-file${activePath === node.path ? " is-current" : ""}`, style: { paddingLeft: 38 + depth * 14 }, title: node.path, "aria-current": activePath === node.path ? "true" : void 0, onClick: () => onPick(node.path) }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-file-glyph", "aria-hidden": "true" }, "\u25C7"), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-tree-name" }, node.name), slideCount2 != null && /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-tree-count" }, slideCount2)));
    }
    function ProjectFileTree({ t, workspace, entries, decks, activePath, onPick }) {
      const root = (0, import_react6.useMemo)(() => projectFileTree(workspace, entries), [workspace, entries]);
      const slideCounts = (0, import_react6.useMemo)(() => new Map(decks.map((deck) => [deck.path, deck.slideCount])), [decks]);
      const activeKeys = (0, import_react6.useMemo)(() => activeProjectFolderKeys(root, activePath), [root, activePath]);
      const [expanded, setExpanded] = (0, import_react6.useState)(() => new Set(activeKeys));
      (0, import_react6.useEffect)(() => {
        setExpanded((previous) => {
          let changed = false;
          const next = new Set(previous);
          for (const key of activeKeys) {
            if (next.has(key)) continue;
            next.add(key);
            changed = true;
          }
          return changed ? next : previous;
        });
      }, [activeKeys]);
      const toggle = (key) => setExpanded((previous) => {
        const next = new Set(previous);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
      const rootOpened = expanded.has(root.key);
      return /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-library-list mp-file-tree", role: "tree", "aria-label": t("explorerLabel") }, /* @__PURE__ */ (0, import_react6.createElement)("ul", { className: "mp-tree-roots" }, /* @__PURE__ */ (0, import_react6.createElement)("li", { key: root.key, className: "mp-tree-branch" }, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: `mp-tree-row is-root${rootOpened ? " is-open" : ""}`, "aria-expanded": rootOpened, onClick: () => toggle(root.key), title: t("explorerRootHint") }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-tree-chevron", "aria-hidden": "true" }, rootOpened ? "\u25BE" : "\u25B8"), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-folder-icon", "aria-hidden": "true" }, "\u25B0"), /* @__PURE__ */ (0, import_react6.createElement)("strong", null, root.name), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-tree-count" }, root.children.length)), rootOpened && /* @__PURE__ */ (0, import_react6.createElement)("ul", { className: "mp-tree-children" }, root.children.map((node) => /* @__PURE__ */ (0, import_react6.createElement)(ProjectTreeBranch, { key: node.key, t, node, depth: 0, expanded, onToggle: toggle, onPick, activePath, slideCounts }))))));
    }
    function HomeChooser({ t, workspaces, home, loading, error, choosingId, inline = false, onChoose, onRefresh, onClose }) {
      const titleId = inline ? "mp-home-onboarding-title" : "mp-home-switch-title";
      return /* @__PURE__ */ (0, import_react6.createElement)("div", { className: `mp-home-chooser${inline ? " is-inline" : ""}` }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-home-card", role: inline ? void 0 : "dialog", "aria-modal": inline ? void 0 : "true", "aria-labelledby": titleId }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-home-head" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-home-mark", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react6.createElement)(FilesIcon, { size: 22 })), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-home-heading" }, /* @__PURE__ */ (0, import_react6.createElement)("h1", { id: titleId, className: "mp-home-title" }, inline ? t("homeChooseTitle") : t("homeSwitchTitle")), /* @__PURE__ */ (0, import_react6.createElement)("p", { className: "mp-home-subtitle" }, inline ? t("homeChooseDescription") : t("homeSwitchDescription"))), !inline && onClose && /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-quiet-button mp-home-close", onClick: onClose }, t("homeCancel"))), error && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-home-error", role: "alert" }, /* @__PURE__ */ (0, import_react6.createElement)(AlertIcon, { size: 15 }), /* @__PURE__ */ (0, import_react6.createElement)("span", null, error)), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-home-list-head" }, /* @__PURE__ */ (0, import_react6.createElement)("span", null, t("homeAvailableLabel")), /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-quiet-button mp-home-refresh", onClick: onRefresh, disabled: loading || choosingId !== null }, loading ? /* @__PURE__ */ (0, import_react6.createElement)(Spin, null) : /* @__PURE__ */ (0, import_react6.createElement)(RefreshIcon, { size: 13 }), " ", t("homeRefresh"))), loading && workspaces.length === 0 ? /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-home-state", role: "status" }, /* @__PURE__ */ (0, import_react6.createElement)(Spin, { large: true }), /* @__PURE__ */ (0, import_react6.createElement)("span", null, t("homeLoading"))) : workspaces.length === 0 ? /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-home-state is-empty" }, /* @__PURE__ */ (0, import_react6.createElement)("strong", null, t("homeNoFolders")), /* @__PURE__ */ (0, import_react6.createElement)("span", null, t("homeNoFoldersHint"))) : /* @__PURE__ */ (0, import_react6.createElement)("ul", { className: "mp-home-list", "aria-label": t("homeAvailableLabel") }, workspaces.map((workspace) => {
        const current = home?.id === workspace.id;
        return /* @__PURE__ */ (0, import_react6.createElement)("li", { key: workspace.id, className: `mp-home-option${current ? " is-current" : ""}`, "data-workspace-id": workspace.id }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-home-option-icon", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react6.createElement)(FilesIcon, { size: 18 })), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-home-option-copy" }, /* @__PURE__ */ (0, import_react6.createElement)("strong", null, workspace.title), /* @__PURE__ */ (0, import_react6.createElement)("code", { title: workspace.path }, workspace.path)), current ? /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-home-current-badge" }, /* @__PURE__ */ (0, import_react6.createElement)(CheckIcon, { size: 13 }), " ", t("homeCurrentBadge")) : /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-primary-button mp-home-use", onClick: () => onChoose(workspace), disabled: choosingId !== null }, choosingId === workspace.id ? /* @__PURE__ */ (0, import_react6.createElement)(Spin, null) : null, t("homeUseFolder")));
      })), inline ? /* @__PURE__ */ (0, import_react6.createElement)("p", { className: "mp-home-hint" }, t("homeChooseHint")) : /* @__PURE__ */ (0, import_react6.createElement)("p", { className: "mp-home-hint" }, t("homeSwitchNote"))));
    }
    function MarpPanel({
      t = (key, params = {}) => Object.keys(params).reduce((text, name) => text.replace(`{${name}}`, String(params[name])), en[key] ?? key),
      chatServices,
      SessionProvider,
      renderSlot
    }) {
      const rootRef = (0, import_react6.useRef)(null);
      const textareaRef = (0, import_react6.useRef)(null);
      const gutterRef = (0, import_react6.useRef)(null);
      const highlightRef = (0, import_react6.useRef)(null);
      const iframeRef = (0, import_react6.useRef)(null);
      const pendingFrameRef = (0, import_react6.useRef)(null);
      const iframeReadyRef = (0, import_react6.useRef)(false);
      const frameSyncedRef = (0, import_react6.useRef)(false);
      const deckButtonRef = (0, import_react6.useRef)(null);
      const filesButtonRef = (0, import_react6.useRef)(null);
      const newDeckButtonRef = (0, import_react6.useRef)(null);
      const githubButtonRef = (0, import_react6.useRef)(null);
      const headerRef = (0, import_react6.useRef)(null);
      const contentRef = (0, import_react6.useRef)(null);
      const overlayRef = (0, import_react6.useRef)(null);
      const newDeckOverlayRef = (0, import_react6.useRef)(null);
      const githubOverlayRef = (0, import_react6.useRef)(null);
      const newDeckBaselineRef = (0, import_react6.useRef)(/* @__PURE__ */ new Set());
      const newDeckBaselinePdfRef = (0, import_react6.useRef)(/* @__PURE__ */ new Set());
      const newDeckAutoOpenedRef = (0, import_react6.useRef)("");
      const openCreatedNewDeckRef = (0, import_react6.useRef)(null);
      const storeRef = (0, import_react6.useRef)(null);
      if (storeRef.current === null) storeRef.current = readStore();
      const initialMode = ["split", "source", "preview"].includes(storeRef.current.mode) ? storeRef.current.mode : "split";
      const [mode, setMode] = (0, import_react6.useState)(initialMode);
      const [linkedScroll, setLinkedScroll] = (0, import_react6.useState)(true);
      const eventPaintFrame = (0, import_react6.useRef)(null);
      const [deck, setDeck] = (0, import_react6.useState)(null);
      const deckRef = (0, import_react6.useRef)(null);
      const [decks, setDecks] = (0, import_react6.useState)([]);
      const [decksLoaded, setDecksLoaded] = (0, import_react6.useState)(false);
      const [decksLoading, setDecksLoading] = (0, import_react6.useState)(false);
      const [decksError, setDecksError] = (0, import_react6.useState)(null);
      const [recentSummaries, setRecentSummaries] = (0, import_react6.useState)([]);
      const recentSummarySeqRef = (0, import_react6.useRef)(0);
      const [projectFiles, setProjectFiles] = (0, import_react6.useState)({ workspace: null, entries: [], loaded: false, loading: false, truncated: false, error: null });
      const projectFilesSeqRef = (0, import_react6.useRef)(0);
      const [selectedTabs, setSelectedTabs] = (0, import_react6.useState)(() => Array.isArray(storeRef.current.openDecks) ? storeRef.current.openDecks.filter((item) => typeof item === "string") : []);
      const [trayStateTick, setTrayStateTick] = (0, import_react6.useState)(0);
      const [codeTheme, setCodeTheme] = (0, import_react6.useState)(() => {
        const body = document.body;
        const dark = body.hasAttribute("data-ds-dark-theme") || body.classList.contains("dark") || document.documentElement.getAttribute("data-theme") === "dark";
        return dark ? "dark" : "light";
      });
      const codePalette = HIGHLIGHT_THEMES[codeTheme];
      const codeTokens = (0, import_react6.useMemo)(() => tokenizeMarkdown(deck?.content ?? ""), [deck?.content]);
      const openDecksRef = (0, import_react6.useRef)(selectedTabs);
      const [libraryOpen, setLibraryOpen] = (0, import_react6.useState)(false);
      const [explorerOpen, setExplorerOpen] = (0, import_react6.useState)(false);
      const [newDeckOpen, setNewDeckOpen] = (0, import_react6.useState)(false);
      const [newDeckCreated, setNewDeckCreated] = (0, import_react6.useState)(null);
      const [newDeckWorksheet, setNewDeckWorksheet] = (0, import_react6.useState)(null);
      const [home, setHome] = (0, import_react6.useState)(null);
      const [homeWorkspaces, setHomeWorkspaces] = (0, import_react6.useState)([]);
      const [homeLoading, setHomeLoading] = (0, import_react6.useState)(true);
      const [homeError, setHomeError] = (0, import_react6.useState)("");
      const [homeChooserOpen, setHomeChooserOpen] = (0, import_react6.useState)(false);
      const [choosingHomeId, setChoosingHomeId] = (0, import_react6.useState)(null);
      const [exampleWorking, setExampleWorking] = (0, import_react6.useState)(false);
      const [exampleError, setExampleError] = (0, import_react6.useState)("");
      const [githubOpen, setGithubOpen] = (0, import_react6.useState)(false);
      const [libraryQuery, setLibraryQuery] = (0, import_react6.useState)("");
      const [openError, setOpenError] = (0, import_react6.useState)(null);
      const [initializing, setInitializing] = (0, import_react6.useState)(true);
      const [loadingDeck, setLoadingDeck] = (0, import_react6.useState)(false);
      const [loadError, setLoadError] = (0, import_react6.useState)(null);
      const [activeSlide, setActiveSlide] = (0, import_react6.useState)(0);
      const activeSlideRef = (0, import_react6.useRef)(0);
      const cursorSlideRef = (0, import_react6.useRef)(0);
      const lastCursorRef = (0, import_react6.useRef)({ line: 0, column: 0 });
      const [selectionRequest, setSelectionRequest] = (0, import_react6.useState)(null);
      const selectionSeqRef = (0, import_react6.useRef)(0);
      const [renderedHtml, setRenderedHtml] = (0, import_react6.useState)(null);
      const [pendingHtml, setPendingHtml] = (0, import_react6.useState)(null);
      const renderedHtmlRef = (0, import_react6.useRef)(null);
      renderedHtmlRef.current = renderedHtml;
      const pendingHtmlRef = (0, import_react6.useRef)(null);
      pendingHtmlRef.current = pendingHtml;
      const previewSeqRef = (0, import_react6.useRef)(0);
      const appliedRenderIdRef = (0, import_react6.useRef)("");
      const renderedDeckPathRef = (0, import_react6.useRef)(null);
      const pendingPatchRef = (0, import_react6.useRef)(null);
      const patchInFlightRef = (0, import_react6.useRef)(null);
      const patchSeqRef = (0, import_react6.useRef)(0);
      const patchTimerRef = (0, import_react6.useRef)(0);
      const forceFullRenderRef = (0, import_react6.useRef)(false);
      const [rendering, setRendering] = (0, import_react6.useState)(false);
      const [renderError, setRenderError] = (0, import_react6.useState)(null);
      const [renderNonce, setRenderNonce] = (0, import_react6.useState)(0);
      const renderSeqRef = (0, import_react6.useRef)(0);
      const [saveState, setSaveState] = (0, import_react6.useState)({ status: "idle", message: "" });
      const [conflict, setConflict] = (0, import_react6.useState)(null);
      const conflictRef = (0, import_react6.useRef)(null);
      const [reloading, setReloading] = (0, import_react6.useState)(false);
      const [confirmReload, setConfirmReload] = (0, import_react6.useState)(false);
      const [reloadError, setReloadError] = (0, import_react6.useState)("");
      const [copiedEdits, setCopiedEdits] = (0, import_react6.useState)("");
      const [recoveredDraft, setRecoveredDraft] = (0, import_react6.useState)(null);
      const [externalNotice, setExternalNotice] = (0, import_react6.useState)(false);
      const [terminalOpening, setTerminalOpening] = (0, import_react6.useState)(false);
      const [terminalError, setTerminalError] = (0, import_react6.useState)("");
      const terminalOpeningRef = (0, import_react6.useRef)(false);
      const [exportState, setExportState] = (0, import_react6.useState)({ status: "idle", format: "html", message: "", detail: "", result: null });
      const exportInFlightRef = (0, import_react6.useRef)(false);
      const noticeTimerRef = (0, import_react6.useRef)(0);
      const copyTimerRef = (0, import_react6.useRef)(0);
      const saveInFlightRef = (0, import_react6.useRef)(false);
      const savePromiseRef = (0, import_react6.useRef)(null);
      const saveNowRef = (0, import_react6.useRef)(null);
      const adoptDeckRef = (0, import_react6.useRef)(null);
      const openDeckRef = (0, import_react6.useRef)(null);
      const moveEditorToSlideRef = (0, import_react6.useRef)(null);
      const openSeqRef = (0, import_react6.useRef)(0);
      const lastAttemptedPathRef = (0, import_react6.useRef)(null);
      const persistTimerRef = (0, import_react6.useRef)(0);
      const summaryTimerRef = (0, import_react6.useRef)(0);
      const explorerRefreshTimer = (0, import_react6.useRef)(0);
      const openLibraryRef = (0, import_react6.useRef)(null);
      const trayRefreshTimer = (0, import_react6.useRef)(0);
      const persistStore = (0, import_react6.useCallback)(() => {
        writeStore(storeRef.current);
      }, []);
      const chatBridge = (0, import_react6.useMemo)(
        () => chatServices ? createChatBridge(chatServices()) : window.__MARP_TEST_CHAT__ ?? null,
        [chatServices]
      );
      (0, import_react6.useEffect)(() => {
        const readTheme = () => {
          const html = document.documentElement;
          const body = document.body;
          const dark = body.hasAttribute("data-ds-dark-theme") || body.classList.contains("dark") || html.classList.contains("dark") || html.getAttribute("data-theme") === "dark" || html.getAttribute("data-color-scheme") === "dark";
          setCodeTheme(dark ? "dark" : "light");
        };
        readTheme();
        const observer = new MutationObserver(readTheme);
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "data-color-scheme", "data-ds-dark-theme"] });
        observer.observe(document.body, { attributes: true, attributeFilter: ["class", "data-theme", "data-ds-dark-theme"] });
        return () => observer.disconnect();
      }, []);
      const nativeChat = typeof SessionProvider === "function" && typeof renderSlot === "function";
      const [strictGuidance, setStrictGuidance] = useStrictGuidancePreference();
      const guidanceState = useWorkspaceGuidance(deck?.workspaceId ?? projectFiles.workspace?.id ?? null);
      const guidanceHash = guidanceState.guidance?.hash || "";
      const warmingLabels = {
        warming: strictGuidance ? t("agentWarming") : t("agentStarting"),
        preparing: strictGuidance ? t("agentPreparing") : t("agentStarting"),
        failed: t("agentWarmupFailed"),
        retry: t("retry")
      };
      const chats = useDeckChats(chatBridge, deck, nativeChat, warmingLabels, strictGuidance, guidanceHash);
      const newDeckAgent = useDraftChat(
        chatBridge,
        projectFiles.workspace?.id,
        newDeckOpen,
        "",
        { failed: warmingLabels.failed },
        strictGuidance,
        guidanceHash
      );
      const [sessionGuidanceHashes, setSessionGuidanceHashes] = (0, import_react6.useState)({});
      (0, import_react6.useEffect)(() => {
        if (!guidanceHash) return;
        const ids = [chats.active?.sessionId, newDeckAgent.sessionId].filter((id) => typeof id === "string" && id);
        if (ids.length === 0) return;
        setSessionGuidanceHashes((previous) => {
          let changed = false;
          const next = { ...previous };
          for (const id of ids) {
            if (!(id in next)) {
              next[id] = guidanceHash;
              changed = true;
            }
          }
          return changed ? next : previous;
        });
      }, [guidanceHash, chats.active?.sessionId, newDeckAgent.sessionId]);
      const activeGuidanceBaseline = chats.active?.sessionId ? sessionGuidanceHashes[chats.active.sessionId] : "";
      const staleGuidance = Boolean(guidanceHash && activeGuidanceBaseline && activeGuidanceBaseline !== guidanceHash);
      const schedulePersist = (0, import_react6.useCallback)(() => {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = window.setTimeout(persistStore, 180);
      }, [persistStore]);
      const applyDeck = (0, import_react6.useCallback)((next) => {
        deckRef.current = next;
        setDeck(next);
      }, []);
      const rememberCursor = (0, import_react6.useCallback)((path, line, column, slide) => {
        const existing = storeRef.current.decks[path] ?? {};
        storeRef.current.decks[path] = {
          ...existing,
          line,
          column,
          slide,
          updatedAt: Date.now()
        };
        schedulePersist();
      }, [schedulePersist]);
      const syncOpenDeckConflict = (0, import_react6.useCallback)((path, next, message = "") => {
        const stored = storeRef.current.decks[path];
        if (!stored) return;
        const openState = storeRef.current.openDecksState?.[path];
        if (openState) {
          storeRef.current.openDecksState[path] = {
            ...openState,
            conflict: next,
            draft: next ? true : Boolean(openState.draft && openState.unsaved)
          };
        }
        storeRef.current.decks[path] = {
          ...stored,
          conflict: next ? true : void 0,
          message: next ? message : void 0,
          updatedAt: Date.now()
        };
        schedulePersist();
        setTrayStateTick((tick) => tick + 1);
      }, [schedulePersist]);
      const changeConflict = (0, import_react6.useCallback)((next) => {
        conflictRef.current = next;
        setConflict(next);
        const path = deckRef.current?.path;
        if (path) syncOpenDeckConflict(path, next !== null, next?.message ?? "");
      }, [syncOpenDeckConflict]);
      const clearConflict = (0, import_react6.useCallback)(() => {
        conflictRef.current = null;
        setConflict(null);
        const path = deckRef.current?.path;
        if (path) syncOpenDeckConflict(path, false);
        setConfirmReload(false);
      }, [syncOpenDeckConflict]);
      const forceLatestTrayRevision = (0, import_react6.useCallback)((path, result) => {
        const tray = storeRef.current.openDecksState?.[path];
        if (!tray) return;
        storeRef.current.openDecksState[path] = {
          ...tray,
          fingerprint: slideFingerprints(result.content),
          slideCount: slideRanges(result.content).length,
          conflict: false,
          draft: false,
          unsaved: false
        };
        persistStore();
        setTrayStateTick((tick) => tick + 1);
      }, [persistStore]);
      const loadDeckList = (0, import_react6.useCallback)(async () => {
        setDecksLoading(true);
        setDecksError(null);
        try {
          const result = await apiRequest("/decks");
          const nextDecks = Array.isArray(result.decks) ? result.decks : [];
          setDecks(nextDecks);
          setDecksLoaded(true);
          const allowed = new Set(nextDecks.map((deck2) => deck2.path));
          const nextTabs = openDecksRef.current.filter((path) => allowed.has(path));
          if (nextTabs.length !== openDecksRef.current.length) {
            openDecksRef.current = nextTabs;
            setSelectedTabs(nextTabs);
            storeRef.current.openDecks = nextTabs;
            storeRef.current.recent = (storeRef.current.recent ?? []).filter((path) => allowed.has(path));
            persistStore();
            setTrayStateTick((tick) => tick + 1);
          }
        } catch (error) {
          setDecksError(describeError(t, error));
        } finally {
          setDecksLoading(false);
        }
      }, [persistStore, t]);
      const loadProjectFiles = (0, import_react6.useCallback)(async () => {
        const seq = ++projectFilesSeqRef.current;
        setProjectFiles((current) => ({ ...current, loading: true, error: null }));
        try {
          const result = await apiRequest("/files");
          if (seq !== projectFilesSeqRef.current) return;
          setProjectFiles({
            workspace: result.workspace ?? null,
            entries: Array.isArray(result.entries) ? result.entries : [],
            loaded: true,
            loading: false,
            truncated: Boolean(result.truncated),
            error: null
          });
        } catch (error) {
          if (seq !== projectFilesSeqRef.current) return;
          setProjectFiles((current) => ({ ...current, loading: false, error: describeError(t, error) }));
        }
      }, [t]);
      const loadRecentSummaries = (0, import_react6.useCallback)(async () => {
        const paths = storeRef.current.recent.slice(0, 8);
        if (paths.length === 0) {
          setRecentSummaries([]);
          return;
        }
        const seq = ++recentSummarySeqRef.current;
        try {
          const result = await apiRequest("/recent", { method: "POST", body: { paths } });
          if (seq === recentSummarySeqRef.current) {
            setRecentSummaries(Array.isArray(result.decks) ? result.decks : []);
          }
        } catch {
        }
      }, []);
      const beginHomeSession = (0, import_react6.useCallback)(async () => {
        await Promise.all([loadDeckList(), loadProjectFiles(), loadRecentSummaries()]);
        const lastPath = storeRef.current.lastDeckPath;
        if (typeof lastPath === "string" && lastPath.length > 0) {
          await openDeckRef.current?.(lastPath, { initial: true });
        } else {
          setInitializing(false);
        }
      }, [loadDeckList, loadProjectFiles, loadRecentSummaries]);
      const refreshHomeWorkspaces = (0, import_react6.useCallback)(async () => {
        setHomeLoading(true);
        try {
          const result = await apiRequest("/home");
          setHomeWorkspaces(Array.isArray(result.workspaces) ? result.workspaces : []);
          if (result.home) setHome(result.home);
          setHomeError("");
        } catch (error) {
          setHomeError(t("homeLoadFailed", { message: error?.message || describeError(t, error) }));
        } finally {
          setHomeLoading(false);
        }
      }, [t]);
      async function chooseHomeFolder(workspace) {
        if (choosingHomeId !== null) return;
        setChoosingHomeId(workspace.id);
        setHomeError("");
        setExampleError("");
        try {
          const current = deckRef.current;
          if (current) {
            if (conflictRef.current) {
              setHomeError(t("saveBeforeSwitchFailed"));
              return;
            }
            if (current.content !== current.savedContent) {
              const saved = await saveNowRef.current?.();
              const latest = deckRef.current;
              if (!saved || !latest || conflictRef.current || latest.content !== latest.savedContent) {
                setHomeError(t("saveBeforeSwitchFailed"));
                return;
              }
            }
          }
          const result = await apiRequest("/home", { method: "POST", body: { workspaceId: workspace.id } });
          writeHomeId(result.home.id);
          window.clearTimeout(persistTimerRef.current);
          window.clearTimeout(trayRefreshTimer.current);
          openSeqRef.current += 1;
          renderSeqRef.current += 1;
          previewSeqRef.current += 1;
          writeStore(emptyStore());
          writeDrafts({});
          storeRef.current = emptyStore();
          openDecksRef.current = [];
          setSelectedTabs([]);
          setDecks([]);
          setDecksLoaded(false);
          setDecksError(null);
          setProjectFiles({ workspace: null, entries: [], loaded: false, loading: false, truncated: false, error: null });
          setRecentSummaries([]);
          applyDeck(null);
          conflictRef.current = null;
          setConflict(null);
          setRecoveredDraft(null);
          setLoadError(null);
          setOpenError(null);
          setSaveState({ status: "idle", message: "" });
          setExportState({ status: "idle", format: "html", message: "", detail: "", result: null });
          setTerminalError("");
          setExternalNotice(false);
          setRenderedHtml(null);
          setPendingHtml(null);
          resetIncrementalRenderState();
          setLibraryOpen(false);
          setExplorerOpen(false);
          setNewDeckOpen(false);
          setNewDeckCreated(null);
          setNewDeckWorksheet(null);
          newDeckAgent.reset();
          setGithubOpen(false);
          setHomeChooserOpen(false);
          setMode("split");
          setHome(result.home);
          setHomeWorkspaces(Array.isArray(result.workspaces) ? result.workspaces : []);
          setInitializing(true);
          await beginHomeSession();
        } catch (error) {
          setHomeError(t("homeSelectFailed", { message: error?.message || describeError(t, error) }));
        } finally {
          setChoosingHomeId(null);
        }
      }
      async function addExampleDeck() {
        if (exampleWorking || !home) return;
        setExampleWorking(true);
        setExampleError("");
        try {
          const result = await apiRequest("/example", { method: "POST" });
          await Promise.all([loadDeckList(), loadProjectFiles()]);
          await openDeckRef.current?.(result.deck.path);
        } catch (error) {
          setExampleError(t("exampleFailed", { message: error?.message || describeError(t, error) }));
        } finally {
          setExampleWorking(false);
        }
      }
      const newDeckWorkspaceId = projectFiles.workspace?.id ?? null;
      const adoptDeckSession = chats.adoptSession;
      (0, import_react6.useEffect)(() => {
        if (!newDeckOpen || !newDeckAgent.ready || newDeckAgent.settled === 0) return;
        void Promise.all([loadDeckList(), loadProjectFiles()]);
      }, [newDeckOpen, newDeckAgent.ready, newDeckAgent.settled, loadDeckList, loadProjectFiles]);
      (0, import_react6.useEffect)(() => {
        if (!newDeckOpen || !newDeckAgent.ready || !newDeckWorkspaceId) return void 0;
        const refresh = () => {
          void Promise.all([loadDeckList(), loadProjectFiles()]);
        };
        refresh();
        const timer = window.setInterval(refresh, 650);
        return () => window.clearInterval(timer);
      }, [newDeckOpen, newDeckAgent.ready, newDeckAgent.sessionId, newDeckWorkspaceId, loadDeckList, loadProjectFiles]);
      (0, import_react6.useEffect)(() => {
        if (!newDeckOpen || !newDeckAgent.ready || !newDeckAgent.sessionId || !newDeckWorkspaceId) return;
        const baseline = newDeckBaselineRef.current;
        const created = decks.filter((item) => item.workspaceId === newDeckWorkspaceId && !baseline.has(item.path)).sort((left, right) => (right.mtimeMs ?? 0) - (left.mtimeMs ?? 0))[0];
        if (!created) return;
        if (newDeckAutoOpenedRef.current === created.path) return;
        newDeckAutoOpenedRef.current = created.path;
        adoptDeckSession(created.path, newDeckAgent.sessionId, created, newDeckAgent.preset);
        setNewDeckCreated((previous) => previous?.path === created.path ? previous : created);
        void openCreatedNewDeckRef.current?.(created);
      }, [newDeckOpen, newDeckAgent.ready, newDeckAgent.sessionId, newDeckWorkspaceId, decks, adoptDeckSession]);
      (0, import_react6.useEffect)(() => {
        if (!newDeckOpen || !newDeckAgent.ready || !newDeckWorkspaceId) return;
        if (projectFiles.workspace?.id !== newDeckWorkspaceId) return;
        const baseline = newDeckBaselinePdfRef.current;
        const pdfs = projectFiles.entries.filter((entry) => isWorksheetPdfEntry(entry) && !baseline.has(entry.path)).sort((left, right) => (right.mtimeMs ?? 0) - (left.mtimeMs ?? 0) || String(right.path).localeCompare(String(left.path)));
        if (pdfs.length === 0) {
          setNewDeckWorksheet((previous) => previous && !projectFiles.entries.some((entry) => entry.path === previous.path) ? null : previous);
          return;
        }
        const latest = pdfs[0];
        setNewDeckWorksheet((previous) => previous && previous.path === latest.path && previous.mtimeMs === latest.mtimeMs && previous.size === latest.size ? previous : { path: latest.path, relativePath: latest.relativePath, name: latest.name, size: latest.size ?? 0, mtimeMs: latest.mtimeMs ?? 0 });
      }, [newDeckOpen, newDeckAgent.ready, newDeckWorkspaceId, projectFiles.entries, projectFiles.workspace?.id]);
      const refreshRecentSummariesSoon = (0, import_react6.useCallback)(() => {
        window.clearTimeout(trayRefreshTimer.current);
        trayRefreshTimer.current = window.setTimeout(() => {
          void loadRecentSummaries();
        }, 320);
      }, [loadRecentSummaries]);
      const rememberOpenDeck = (0, import_react6.useCallback)((path) => {
        if (!path || openDecksRef.current.includes(path)) return;
        const next = [...openDecksRef.current, path].slice(-6);
        openDecksRef.current = next;
        setSelectedTabs(next);
        storeRef.current.openDecks = next;
        persistStore();
        setTrayStateTick((tick) => tick + 1);
      }, [persistStore]);
      const removeOpenDeck = (0, import_react6.useCallback)((path) => {
        const next = openDecksRef.current.filter((item) => item !== path);
        openDecksRef.current = next;
        setSelectedTabs(next);
        storeRef.current.openDecks = next;
        persistStore();
        setTrayStateTick((tick) => tick + 1);
      }, [persistStore]);
      const scrollToSlide = (0, import_react6.useCallback)((index, smooth = false) => {
        const frame = iframeRef.current;
        if (!frame || !iframeReadyRef.current) return;
        frame.contentWindow?.postMessage({
          source: "dsh-marp-live-preview",
          type: "scroll",
          index,
          smooth: smooth !== false
        }, "*");
      }, []);
      const sendFrameTheme = (0, import_react6.useCallback)((targetFrame = null) => {
        const frame = targetFrame ?? iframeRef.current;
        const currentRoot = rootRef.current;
        if (!frame || !currentRoot || !frame.contentWindow) return;
        const computed = window.getComputedStyle(currentRoot);
        const body = document.body;
        const html = document.documentElement;
        const dark = body.hasAttribute("data-ds-dark-theme") || body.classList.contains("dark") || html.classList.contains("dark") || html.getAttribute("data-theme") === "dark" || html.getAttribute("data-color-scheme") === "dark";
        const stage = typeof frame.closest === "function" ? frame.closest(".mp-preview-stage") : null;
        const stageBackground = stage ? window.getComputedStyle(stage).backgroundColor : "";
        const background = stageBackground && stageBackground !== "rgba(0, 0, 0, 0)" ? stageBackground : computed.getPropertyValue("--dsw-alias-bg-base").trim();
        frame.contentWindow.postMessage({
          source: "dsh-marp-live-preview",
          type: "configure",
          accent: computed.getPropertyValue("--dsw-alias-brand-primary").trim(),
          border: computed.getPropertyValue("--dsw-alias-border-l2").trim(),
          background,
          colorScheme: dark ? "dark" : "light"
        }, "*");
      }, []);
      const updateCursorFromEditor = (0, import_react6.useCallback)((value, offset) => {
        const current = deckRef.current;
        if (!current) return;
        const { line, column } = lineColumnAtOffset(value, offset);
        const ranges = slideRanges(value);
        const slide = slideIndexForLine(ranges, line);
        lastCursorRef.current = { line, column };
        cursorSlideRef.current = slide;
        rememberCursor(current.path, line, column, slide);
        if (linkedScroll && slide !== activeSlideRef.current) {
          activeSlideRef.current = slide;
          setActiveSlide(slide);
          scrollToSlide(slide, false);
        }
        if (summaryTimerRef.current && deckRef.current?.path === current.path) {
          window.clearTimeout(summaryTimerRef.current);
          summaryTimerRef.current = window.setTimeout(() => summarizeOpenDeckRef.current?.(), 100);
        }
      }, [rememberCursor, scrollToSlide, linkedScroll]);
      const adoptDeck = (0, import_react6.useCallback)((raw, { focus = false } = {}) => {
        const stored = storeRef.current.decks[raw.path] ?? {};
        const draft = readDrafts()[raw.path];
        const returningToDraft = draft && typeof draft.content === "string" && draft.content !== raw.content;
        const afterFingerprints = slideFingerprints(raw.content);
        const ranges = slideRanges(raw.content);
        const changed = stored.fingerprints ? firstChangedSlide(stored.fingerprints, afterFingerprints) : -1;
        let targetLine = stored.line ?? 0;
        let targetColumn = stored.column ?? 0;
        let targetSlide = slideIndexForLine(ranges, targetLine);
        if (returningToDraft && changed < 0) {
          targetSlide = slideIndexForLine(ranges, stored.line ?? 0);
        } else if (changed >= 0) {
          targetSlide = Math.min(changed, Math.max(0, ranges.length - 1));
          targetLine = firstContentLineForSlide(raw.content, targetSlide);
          targetColumn = 0;
        }
        const lineCount2 = splitLines(raw.content).length;
        targetLine = Math.max(0, Math.min(targetLine, lineCount2 - 1));
        targetColumn = Math.max(0, targetColumn);
        targetSlide = slideIndexForLine(ranges, targetLine);
        const next = returningToDraft ? {
          ...raw,
          savedContent: raw.content,
          content: draft.content,
          revision: draft.revision || raw.revision
        } : { ...raw, savedContent: raw.content };
        conflictRef.current = returningToDraft ? { message: en.changedOnDiskBody, revision: raw.revision, mtimeMs: raw.mtimeMs } : null;
        applyDeck(next);
        lastCursorRef.current = { line: targetLine, column: targetColumn };
        cursorSlideRef.current = targetSlide;
        activeSlideRef.current = targetSlide;
        setActiveSlide(targetSlide);
        setConfirmReload(false);
        setConflict(conflictRef.current);
        setTrayStateTick((tick) => tick + 1);
        setReloadError("");
        setCopiedEdits("");
        setSelectionRequest({
          id: ++selectionSeqRef.current,
          path: next.path,
          line: targetLine,
          column: targetColumn,
          start: offsetForLineColumn(next.content, targetLine, targetColumn),
          end: offsetForLineColumn(next.content, targetLine, targetColumn),
          focus,
          scroll: true
        });
        storeRef.current.decks[raw.path] = {
          ...stored,
          line: targetLine,
          column: targetColumn,
          slide: targetSlide,
          fingerprints: afterFingerprints,
          updatedAt: Date.now(),
          ...returningToDraft ? { conflict: true, message: en.changedOnDiskBody } : { conflict: void 0, message: void 0 }
        };
        schedulePersist();
        return next;
      }, [applyDeck, schedulePersist]);
      adoptDeckRef.current = adoptDeck;
      const openDeck = (0, import_react6.useCallback)(async (requestedPath, { initial = false } = {}) => {
        const request = ++openSeqRef.current;
        lastAttemptedPathRef.current = requestedPath;
        setLoadingDeck(true);
        setOpenError(null);
        if (!initial) setLoadError(null);
        try {
          const result = await apiRequest(`/deck?path=${encodeURIComponent(requestedPath)}`);
          if (request !== openSeqRef.current) return;
          const raw = result.deck;
          const stored = storeRef.current.decks[raw.path] ?? null;
          storeRef.current.lastDeckPath = raw.path;
          storeRef.current.recent = [
            raw.path,
            ...(storeRef.current.recent ?? []).filter((item) => item !== raw.path)
          ].slice(0, 40);
          const next = adoptDeck(raw, { focus: true });
          const drafts = readDrafts();
          const draft = drafts[raw.path];
          if (draft && typeof draft.content === "string" && draft.content !== raw.content) {
            setRecoveredDraft({ ...draft, path: raw.path });
          } else {
            if (draft) removeDraft(raw.path);
            setRecoveredDraft(null);
          }
          conflictRef.current = next.content !== next.savedContent ? conflictRef.current : null;
          setConfirmReload(false);
          setSaveState({ status: "idle" });
          setRenderError(null);
          setRenderedHtml(null);
          setPendingHtml(null);
          resetIncrementalRenderState();
          iframeReadyRef.current = false;
          renderSeqRef.current += 1;
          setRenderNonce((nonce) => nonce + 1);
          setRendering(true);
          setPendingHtml(null);
          setLibraryOpen(false);
          setExplorerOpen(false);
          setLibraryQuery("");
          setLoadError(null);
          setInitializing(false);
          storeRef.current.decks[next.path] = {
            ...stored ?? {},
            ...storeRef.current.decks[next.path] ?? {}
          };
          persistStore();
          rememberOpenDeck(raw.path);
          const trayEntry = storeRef.current.openDecksState?.[raw.path];
          if (trayEntry && next.content !== next.savedContent) {
            storeRef.current.openDecksState[raw.path] = {
              ...trayEntry,
              conflict: true,
              draft: true,
              changedSlide: firstChangedSlide(trayEntry.fingerprint, slideFingerprints(next.content)),
              unsaved: true,
              slideCount: slideRanges(raw.content).length
            };
            persistStore();
          }
          refreshRecentSummariesSoon();
        } catch (error) {
          if (request !== openSeqRef.current) return;
          if (initial) {
            setInitializing(false);
            if (error.status === 404 || error.status === 403) {
              storeRef.current.lastDeckPath = null;
              persistStore();
              applyDeck(null);
              setLoadError(null);
            } else {
              setLoadError(describeError(t, error));
            }
          } else {
            setOpenError(describeError(t, error));
            if (!decksLoaded && !decksLoading) void loadDeckList();
          }
        } finally {
          if (request === openSeqRef.current) setLoadingDeck(false);
        }
      }, [adoptDeck, applyDeck, clearConflict, decksLoaded, decksLoading, loadDeckList, persistStore, refreshRecentSummariesSoon, t]);
      openDeckRef.current = openDeck;
      const saveNow = (0, import_react6.useCallback)(async () => {
        const current = deckRef.current;
        if (!current) return true;
        if (conflictRef.current) return false;
        if (current.content === current.savedContent) return true;
        if (savePromiseRef.current) {
          await savePromiseRef.current;
          const latest = deckRef.current;
          if (!latest) return true;
          if (conflictRef.current) return false;
          if (latest.content === latest.savedContent) return true;
          return saveNowRef.current ? saveNowRef.current() : false;
        }
        const contentToSave = current.content;
        const expectedRevision = current.revision;
        setSaveState({ status: "saving" });
        saveInFlightRef.current = true;
        const promise = (async () => {
          try {
            const result = await apiRequest("/save", {
              method: "POST",
              body: {
                path: current.path,
                content: contentToSave,
                expectedRevision
              }
            });
            const latest = deckRef.current;
            if (latest !== null && latest.path === current.path) {
              applyDeck({
                ...latest,
                revision: result.revision,
                mtimeMs: result.mtimeMs,
                savedContent: contentToSave
              });
              const stored = storeRef.current.decks[current.path] ?? {};
              storeRef.current.decks[current.path] = {
                ...stored,
                fingerprints: slideFingerprints(contentToSave),
                updatedAt: Date.now()
              };
              persistStore();
              summarizeOpenDeck();
              refreshRecentSummariesSoon();
              removeDraft(current.path);
              setRecoveredDraft((draft) => draft?.path === current.path ? null : draft);
            }
            setSaveState({ status: "saved" });
            return true;
          } catch (error) {
            if (error?.status === 409) {
              const nextConflict = {
                message: describeError(t, error),
                revision: error.payload?.revision ?? "",
                mtimeMs: error.payload?.mtimeMs ?? 0
              };
              changeConflict(nextConflict);
              setSaveState({ status: "error", message: nextConflict.message });
            } else {
              setSaveState({ status: "error", message: describeError(t, error) });
            }
            return false;
          }
        })();
        savePromiseRef.current = promise;
        try {
          return await promise;
        } finally {
          if (savePromiseRef.current === promise) {
            savePromiseRef.current = null;
            saveInFlightRef.current = false;
          }
        }
      }, [applyDeck, changeConflict, persistStore, refreshRecentSummariesSoon, t]);
      saveNowRef.current = saveNow;
      const reloadFromDisk = (0, import_react6.useCallback)(async () => {
        const current = deckRef.current;
        if (!current) return;
        setReloading(true);
        setReloadError("");
        try {
          const result = await apiRequest(`/deck?path=${encodeURIComponent(current.path)}`);
          if (deckRef.current?.path !== current.path) return;
          const staleDraft = readDrafts()[result.deck.path];
          if (staleDraft && staleDraft.content !== result.deck.content) removeDraft(result.deck.path);
          const next = adoptDeckRef.current?.(result.deck, { focus: true });
          if (next === void 0) return;
          clearConflict();
          setConfirmReload(false);
          setReloadError("");
          removeDraft(current.path);
          setRecoveredDraft((draft) => draft?.path === current.path ? null : draft);
          forceLatestTrayRevision(current.path, result.deck);
          setSaveState({ status: "idle" });
          setRenderError(null);
          setRenderedHtml(null);
          setPendingHtml(null);
          resetIncrementalRenderState();
          iframeReadyRef.current = false;
          renderSeqRef.current += 1;
          setRenderNonce((nonce) => nonce + 1);
        } catch (error) {
          setReloadError(`${t("reloadFailed")}: ${describeError(t, error)}`);
        } finally {
          setReloading(false);
        }
      }, [clearConflict, forceLatestTrayRevision, t]);
      (0, import_react6.useEffect)(() => {
        setConflict((currentConflict) => {
          if (!currentConflict && conflictRef.current) return null;
          return currentConflict;
        });
      }, [trayStateTick]);
      function changeMode(next) {
        if (next === mode) return;
        if (next !== "preview" && mode === "preview" && deckRef.current) {
          const cursor = lastCursorRef.current;
          const current = deckRef.current;
          const start = offsetForLineColumn(current.content, cursor.line, cursor.column);
          setSelectionRequest({
            id: ++selectionSeqRef.current,
            path: current.path,
            line: cursor.line,
            column: cursor.column,
            start,
            end: start,
            focus: true,
            scroll: true
          });
        }
        setMode(next);
        storeRef.current.mode = next;
        schedulePersist();
      }
      const goToSlide = (0, import_react6.useCallback)((index) => {
        moveEditorToSlideRef.current?.(index, { focus: false });
      }, []);
      const moveEditorToSlide = (0, import_react6.useCallback)((index, options = {}) => {
        const current = deckRef.current;
        if (!current) return;
        const focus = options.focus !== false;
        const fromPreviewScroll = options.fromPreviewScroll === true;
        const ranges = slideRanges(current.content);
        const next = Math.max(0, Math.min(index, Math.max(0, ranges.length - 1)));
        const line = firstContentLineForSlide(current.content, next);
        const start = offsetForLineColumn(current.content, line, 0);
        lastCursorRef.current = { line, column: 0 };
        cursorSlideRef.current = next;
        activeSlideRef.current = next;
        setActiveSlide(next);
        rememberCursor(current.path, line, 0, next);
        if (!fromPreviewScroll) scrollToSlide(next, true);
        setSelectionRequest({
          id: ++selectionSeqRef.current,
          path: current.path,
          line,
          column: 0,
          start,
          end: start,
          focus,
          scroll: true
        });
        if (focus && mode === "preview") {
          setMode("split");
          storeRef.current.mode = "split";
          schedulePersist();
        }
      }, [mode, rememberCursor, schedulePersist, scrollToSlide]);
      moveEditorToSlideRef.current = moveEditorToSlide;
      const summarizeOpenDeckRef = (0, import_react6.useRef)(null);
      function restoreRecoveredDraft() {
        const draft = recoveredDraft;
        const current = deckRef.current;
        if (!draft || !current || draft.path !== current.path) return;
        applyDeck({ ...current, content: draft.content, revision: draft.revision || current.revision });
        setRecoveredDraft(null);
        setSaveState({ status: "idle" });
        const line = Math.min(lastCursorRef.current.line, Math.max(0, splitLines(draft.content).length - 1));
        const start = offsetForLineColumn(draft.content, line, 0);
        const slide = slideIndexForLine(slideRanges(draft.content), line);
        cursorSlideRef.current = slide;
        activeSlideRef.current = slide;
        setActiveSlide(slide);
        if (mode === "preview") {
          setMode("split");
          storeRef.current.mode = "split";
          schedulePersist();
        }
        setSelectionRequest({
          id: ++selectionSeqRef.current,
          path: current.path,
          line,
          column: 0,
          start,
          end: start,
          focus: true,
          scroll: true
        });
      }
      function copyDeckText(text) {
        window.clearTimeout(copyTimerRef.current);
        const fallbackCopy = () => {
          const area = document.createElement("textarea");
          area.value = text;
          area.setAttribute("readonly", "");
          area.style.position = "fixed";
          area.style.left = "-9999px";
          document.body.appendChild(area);
          area.select();
          let copied = false;
          try {
            copied = typeof document.execCommand === "function" && document.execCommand("copy");
          } catch {
            copied = false;
          }
          area.remove();
          return copied;
        };
        const showResult = (ok) => {
          setCopiedEdits(ok ? "copied" : "failed");
          copyTimerRef.current = window.setTimeout(() => setCopiedEdits(""), 2200);
        };
        try {
          const write = navigator.clipboard?.writeText(text);
          if (!write) {
            showResult(fallbackCopy());
            return;
          }
          void write.then(
            () => showResult(true),
            () => showResult(fallbackCopy())
          );
        } catch {
          showResult(fallbackCopy());
        }
      }
      const openLibrary = (0, import_react6.useCallback)(() => {
        setLibraryQuery("");
        setOpenError(null);
        setExplorerOpen(false);
        setLibraryOpen(true);
        if (!decksLoaded && !decksLoading) void loadDeckList();
      }, [decksLoaded, decksLoading, loadDeckList]);
      openLibraryRef.current = openLibrary;
      const refreshExplorerSoon = (0, import_react6.useCallback)(() => {
        window.clearTimeout(explorerRefreshTimer.current);
        explorerRefreshTimer.current = window.setTimeout(() => {
          void Promise.all([loadDeckList(), loadProjectFiles()]);
        }, 500);
      }, [loadDeckList, loadProjectFiles]);
      const refreshExplorerRef = (0, import_react6.useRef)(refreshExplorerSoon);
      refreshExplorerRef.current = refreshExplorerSoon;
      const summarizeOpenDeck = (0, import_react6.useCallback)(() => {
        const current = deckRef.current;
        if (!current) return;
        const draft = readDrafts()[current.path];
        const conflictState = conflictRef.current;
        const stored = storeRef.current.decks[current.path] ?? {};
        const trayEntry = storeRef.current.openDecksState?.[current.path] ?? {};
        const saveStatus = conflictState ? "conflict" : current.content !== current.savedContent ? "unsaved" : stored.conflict ? "conflict" : "saved";
        const savedDeck = storeRef.current.decks[current.path] ?? {};
        const currentState = storeRef.current.openDecksState?.[current.path] ?? {};
        const nextSlideCount = slideRanges(current.content).length;
        const changedSinceLastTraySave = current.savedContent !== current.content && JSON.stringify(currentState.fingerprint ?? []) !== JSON.stringify(slideFingerprints(current.savedContent));
        storeRef.current.openDecksState = {
          ...storeRef.current.openDecksState ?? {},
          [current.path]: {
            ...currentState,
            path: current.path,
            name: current.name,
            relativePath: current.relativePath,
            workspaceTitle: current.workspaceTitle,
            line: lastCursorRef.current.line,
            slide: activeSlideRef.current,
            fingerprint: slideFingerprints(current.content),
            slideCount: nextSlideCount,
            changedSlide: changedSinceLastTraySave ? firstChangedSlide(currentState.fingerprint, slideFingerprints(current.savedContent)) : currentState.changedSlide,
            conflict: saveStatus === "conflict" || Boolean(trayEntry.conflict && current.content === current.savedContent && !conflictState),
            draft: Boolean(conflictState || trayEntry.draft || draft && draft.content !== current.savedContent && draft.content !== current.content),
            unsaved: current.content !== current.savedContent,
            updatedAt: Date.now()
          }
        };
        persistStore();
        setTrayStateTick((tick) => tick + 1);
      }, [persistStore]);
      summarizeOpenDeckRef.current = summarizeOpenDeck;
      const leaveDeckForTray = (0, import_react6.useCallback)(() => {
        const current = deckRef.current;
        if (!current) return;
        summarizeOpenDeck();
        const state = storeRef.current.openDecksState?.[current.path];
        if (state) {
          storeRef.current.openDecksState[current.path] = {
            ...state,
            draft: current.content !== current.savedContent || Boolean(conflictRef.current),
            unsaved: current.content !== current.savedContent
          };
          persistStore();
        }
        if (!conflictRef.current && current.content !== current.savedContent) {
          stashDraft(current.path, current.content, current.revision);
        }
      }, [summarizeOpenDeck]);
      const selectTrayDeck = (0, import_react6.useCallback)(async (path) => {
        if (!path || path === deckRef.current?.path) return;
        leaveDeckForTray();
        await openDeckRef.current?.(path);
      }, [leaveDeckForTray]);
      const closeTrayDeck = (0, import_react6.useCallback)((path) => {
        const current = deckRef.current;
        if (current?.path === path) {
          if (current.content !== current.savedContent) stashDraft(path, current.content, current.revision);
          applyDeck(null);
          conflictRef.current = null;
          setConflict(null);
          setRenderedHtml(null);
          setPendingHtml(null);
          resetIncrementalRenderState();
          setRecoveredDraft(null);
          iframeReadyRef.current = false;
          frameSyncedRef.current = false;
          openSeqRef.current += 1;
          setLoadingDeck(false);
          storeRef.current.lastDeckPath = null;
          persistStore();
        }
        removeOpenDeck(path);
        if (storeRef.current.openDecksState) {
          delete storeRef.current.openDecksState[path];
          persistStore();
        }
        refreshRecentSummariesSoon();
      }, [applyDeck, persistStore, refreshRecentSummariesSoon, removeOpenDeck]);
      function closeLibrary() {
        setLibraryOpen(false);
        setOpenError(null);
        window.setTimeout(() => deckButtonRef.current?.focus(), 0);
      }
      function handleEditorChange(event) {
        const current = deckRef.current;
        if (!current) return;
        const value = event.target.value;
        applyDeck({ ...current, content: value });
        stashDraft(current.path, value, current.revision);
        if (saveState.status !== "idle") setSaveState({ status: "idle" });
        updateCursorFromEditor(value, event.target.selectionStart);
        summarizeOpenDeck();
      }
      function handleEditorSelect() {
        const element = textareaRef.current;
        const current = deckRef.current;
        if (!element || !current) return;
        if (eventPaintFrame.current === null) eventPaintFrame.current = window.requestAnimationFrame(() => {
          eventPaintFrame.current = null;
          const liveDeck = deckRef.current;
          const liveEditor = textareaRef.current;
          if (!liveDeck || !liveEditor || document.activeElement !== liveEditor) return;
          updateCursorFromEditor(liveDeck.content, liveEditor.selectionStart);
        });
      }
      function handleEditorKeyDown(event) {
        if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "z") {
          event.preventDefault();
          event.stopPropagation();
          const element2 = event.currentTarget;
          const current2 = deckRef.current;
          if (!current2) return;
          const history = current2.history ?? [];
          if (history.length === 0) return;
          const before = history[history.length - 1];
          const after = {
            value: element2.value,
            start: element2.selectionStart,
            end: element2.selectionEnd
          };
          const restore = event.shiftKey ? before : before.undo;
          const nextHistory = event.shiftKey ? [...history, { ...before, undo: after }] : history.slice(0, -1);
          applyDeck({ ...current2, content: restore.value, history: nextHistory });
          stashDraft(current2.path, restore.value, current2.revision);
          setSaveState({ status: "idle" });
          updateCursorFromEditor(restore.value, restore.start);
          const cursor = lineColumnAtOffset(restore.value, restore.start);
          setSelectionRequest({
            id: ++selectionSeqRef.current,
            path: current2.path,
            line: cursor.line,
            column: cursor.column,
            start: restore.start,
            end: restore.end,
            focus: true,
            scroll: true
          });
          return;
        }
        if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "s") {
          event.preventDefault();
          event.stopPropagation();
          void saveNowRef.current?.();
          return;
        }
        if (event.key === "Escape") {
          event.currentTarget.blur();
          return;
        }
        if (event.key !== "Tab") return;
        if (conflictRef.current || recoveredDraft) return;
        const current = deckRef.current;
        if (!current) return;
        event.preventDefault();
        const element = event.currentTarget;
        const value = element.value;
        const start = element.selectionStart;
        const end = element.selectionEnd;
        const edit = indentEdit(value, start, end, event.shiftKey);
        if (!edit.changed) return;
        const { value: next, start: nextStart, end: nextEnd } = edit;
        applyDeck({ ...current, content: next, history: void 0 });
        stashDraft(current.path, next, current.revision);
        setSaveState({ status: "idle" });
        updateCursorFromEditor(next, nextStart);
        const nextCursor = lineColumnAtOffset(next, nextStart);
        setSelectionRequest({
          id: ++selectionSeqRef.current,
          path: current.path,
          line: nextCursor.line,
          column: nextCursor.column,
          start: nextStart,
          end: nextEnd,
          focus: true,
          scroll: false
        });
      }
      function handleEditorScroll(event) {
        const element = event.currentTarget;
        if (gutterRef.current) gutterRef.current.scrollTop = element.scrollTop;
        if (highlightRef.current) {
          highlightRef.current.scrollTop = element.scrollTop;
          highlightRef.current.scrollLeft = element.scrollLeft;
        }
      }
      async function openDeckTerminal() {
        const current = deckRef.current;
        if (!current || terminalOpeningRef.current) return;
        terminalOpeningRef.current = true;
        setTerminalOpening(true);
        setTerminalError("");
        try {
          await apiRequest("/terminal", { method: "POST", body: { path: current.path } });
        } catch (error) {
          setTerminalError(describeError(t, error));
        } finally {
          terminalOpeningRef.current = false;
          setTerminalOpening(false);
        }
      }
      async function exportDeck(format = "html") {
        const current = deckRef.current;
        if (!current || exportInFlightRef.current) return;
        const selectedFormat = ["html", "pptx", "pdf"].includes(format) ? format : "html";
        exportInFlightRef.current = true;
        setExportState({ status: "working", format: selectedFormat, message: "", detail: "", result: null });
        try {
          const payload = await apiRequest("/export", {
            method: "POST",
            body: { path: current.path, format: selectedFormat, content: current.content }
          });
          setExportState({ status: "success", format: selectedFormat, message: "", detail: "", result: payload.export });
        } catch (error) {
          const message = error?.code === "network_error" ? t("errNetwork") : error?.message || describeError(t, error);
          const detail = typeof error?.payload?.detail === "string" ? error.payload.detail : "";
          setExportState({ status: "error", format: selectedFormat, message, detail, result: null });
        } finally {
          exportInFlightRef.current = false;
        }
      }
      function openNewDeckDialog() {
        if (!projectFiles.workspace?.id || !chatBridge?.sessions) return;
        setLibraryOpen(false);
        setLibraryQuery("");
        setExplorerOpen(false);
        setOpenError(null);
        setNewDeckCreated(null);
        setNewDeckWorksheet(null);
        newDeckBaselineRef.current = new Set(decks.map((item) => item.path));
        newDeckBaselinePdfRef.current = new Set(projectFiles.entries.filter(isWorksheetPdfEntry).map((entry) => entry.path));
        newDeckAutoOpenedRef.current = "";
        newDeckAgent.reset();
        setNewDeckOpen(true);
      }
      function closeNewDeckDialog() {
        setNewDeckOpen(false);
        setNewDeckCreated(null);
        setNewDeckWorksheet(null);
        newDeckAgent.reset();
        window.setTimeout(() => newDeckButtonRef.current?.focus(), 0);
      }
      function openGithubDialog() {
        setLibraryOpen(false);
        setLibraryQuery("");
        setExplorerOpen(false);
        setOpenError(null);
        setGithubOpen(true);
      }
      function closeGithubDialog() {
        setGithubOpen(false);
        window.setTimeout(() => githubButtonRef.current?.focus(), 0);
      }
      async function openCreatedNewDeck(createdOverride = null) {
        const created = createdOverride ?? newDeckCreated;
        if (!created) return;
        if (newDeckAgent.sessionId) chats.adoptSession(created.path, newDeckAgent.sessionId, created, newDeckAgent.preset);
        await openDeckRef.current?.(created.path);
        if (deckRef.current?.path !== created.path) return;
        setNewDeckOpen(false);
        setNewDeckCreated(null);
        setNewDeckWorksheet(null);
        newDeckAgent.reset();
        setMode("split");
        storeRef.current.mode = "split";
        schedulePersist();
        await Promise.all([loadDeckList(), loadProjectFiles()]);
      }
      openCreatedNewDeckRef.current = openCreatedNewDeck;
      (0, import_react6.useLayoutEffect)(() => {
        const element = textareaRef.current;
        if (!element || !highlightRef.current) return;
        highlightRef.current.scrollTop = element.scrollTop;
        highlightRef.current.scrollLeft = element.scrollLeft;
      }, [deck?.content, mode, codeTheme]);
      const selectDeck = (0, import_react6.useCallback)(async (path) => {
        if (!path) return;
        const current = deckRef.current;
        if (current && current.path === path) {
          setLibraryOpen(false);
          setExplorerOpen(false);
          return;
        }
        if (current) {
          if (conflictRef.current) {
            setOpenError(t("conflictBeforeSwitch"));
            return;
          }
          if (current.content !== current.savedContent) {
            const saved = await saveNowRef.current?.();
            const latest = deckRef.current;
            if (!saved || !latest || conflictRef.current || latest.content !== latest.savedContent) {
              setOpenError(t("saveBeforeSwitchFailed"));
              return;
            }
          }
        }
        await openDeckRef.current?.(path);
      }, [t]);
      const slideFacts = (0, import_react6.useMemo)(() => {
        return deck ? { ranges: slideRanges(deck.content) } : { ranges: [] };
      }, [deck?.content]);
      const lineCount = (0, import_react6.useMemo)(() => {
        if (!deck) return 0;
        return splitLines(deck.content).length;
      }, [deck?.content]);
      const slideCount2 = slideFacts.ranges.length;
      const currentSlide = Math.max(0, Math.min(activeSlide, Math.max(0, slideCount2 - 1)));
      const activeRange = slideCount2 > 0 ? slideFacts.ranges[currentSlide] : null;
      const dirty = deck !== null && deck.content !== deck.savedContent;
      (0, import_react6.useEffect)(() => {
        let cancelled = false;
        const boot = async () => {
          setHomeLoading(true);
          const storedHomeId = readHomeId();
          try {
            if (storedHomeId) {
              try {
                const selected = await apiRequest("/home", { method: "POST", body: { workspaceId: storedHomeId } });
                if (cancelled) return;
                setHome(selected.home);
                setHomeWorkspaces(Array.isArray(selected.workspaces) ? selected.workspaces : []);
                setHomeError("");
                setHomeLoading(false);
                await beginHomeSession();
                return;
              } catch (error) {
                if (cancelled) return;
                if (error?.status !== 404) throw error;
                writeHomeId(null);
              }
            }
            const info = await apiRequest("/home");
            if (cancelled) return;
            writeStore(emptyStore());
            writeDrafts({});
            storeRef.current = emptyStore();
            openDecksRef.current = [];
            setSelectedTabs([]);
            setRecentSummaries([]);
            setHome(null);
            setHomeWorkspaces(Array.isArray(info.workspaces) ? info.workspaces : []);
            setHomeError(storedHomeId ? t("homePreviousMissing") : "");
            setHomeLoading(false);
            setInitializing(false);
          } catch (error) {
            if (cancelled) return;
            setHomeError(t("homeLoadFailed", { message: error?.message || describeError(t, error) }));
            setHomeLoading(false);
            setInitializing(false);
          }
        };
        void boot();
        return () => {
          cancelled = true;
        };
      }, [beginHomeSession, t]);
      (0, import_react6.useEffect)(() => {
        if (!libraryOpen && !newDeckOpen && !githubOpen && !homeChooserOpen) return void 0;
        const header = headerRef.current;
        const background = contentRef.current;
        const tray = rootRef.current?.querySelector(".mp-deck-tray");
        header?.setAttribute("inert", "");
        background?.setAttribute("inert", "");
        tray?.setAttribute("inert", "");
        const onKeyDown = (event) => {
          if (event.key === "Escape") {
            if (homeChooserOpen) {
              event.stopPropagation();
              if (choosingHomeId === null) setHomeChooserOpen(false);
            } else if (libraryOpen) {
              event.stopPropagation();
              closeLibrary();
            } else if (githubOpen) {
              event.stopPropagation();
              closeGithubDialog();
            }
            return;
          }
          if (event.key !== "Tab") return;
          const overlay = homeChooserOpen ? rootRef.current?.querySelector(".mp-home-card") : libraryOpen ? overlayRef.current : newDeckOpen ? newDeckOverlayRef.current : githubOverlayRef.current;
          if (!overlay) return;
          const focusable = Array.from(overlay.querySelectorAll(
            'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
          )).filter((element) => element.getClientRects().length > 0);
          if (focusable.length === 0) return;
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          const active = document.activeElement;
          if (event.shiftKey) {
            if (active === first || !overlay.contains(active)) {
              event.preventDefault();
              last.focus();
            }
          } else if (active === last || !overlay.contains(active)) {
            event.preventDefault();
            first.focus();
          }
        };
        window.addEventListener("keydown", onKeyDown, true);
        return () => {
          window.removeEventListener("keydown", onKeyDown, true);
          header?.removeAttribute("inert");
          background?.removeAttribute("inert");
          tray?.removeAttribute("inert");
        };
      }, [libraryOpen, newDeckOpen, githubOpen, homeChooserOpen, choosingHomeId]);
      (0, import_react6.useEffect)(() => {
        if (!explorerOpen) return void 0;
        const onKeyDown = (event) => {
          if (event.key !== "Escape") return;
          event.stopPropagation();
          setExplorerOpen(false);
          window.setTimeout(() => filesButtonRef.current?.focus(), 0);
        };
        window.addEventListener("keydown", onKeyDown, true);
        return () => window.removeEventListener("keydown", onKeyDown, true);
      }, [explorerOpen]);
      (0, import_react6.useEffect)(() => {
        return () => {
          window.clearTimeout(persistTimerRef.current);
          window.clearTimeout(noticeTimerRef.current);
          window.clearTimeout(copyTimerRef.current);
          window.clearTimeout(trayRefreshTimer.current);
          window.clearTimeout(summaryTimerRef.current);
          window.clearTimeout(explorerRefreshTimer.current);
          persistStore();
          const latest = deckRef.current;
          if (latest && latest.content !== latest.savedContent) {
            stashDraft(latest.path, latest.content, latest.revision);
            if (!conflictRef.current) void saveNowRef.current?.();
          }
        };
      }, [persistStore]);
      (0, import_react6.useEffect)(() => {
        if (!dirty) return void 0;
        const onBeforeUnload = (event) => {
          event.preventDefault();
          event.returnValue = "";
        };
        const onPageHide = () => {
          const current = deckRef.current;
          if (!current || conflictRef.current || current.content === current.savedContent) return;
          if (typeof navigator.sendBeacon !== "function") return;
          const body = JSON.stringify({
            path: current.path,
            content: current.content,
            expectedRevision: current.revision
          });
          navigator.sendBeacon(`${API_BASE}/save`, new Blob([body], { type: "application/json" }));
        };
        const onVisibilityChange = () => {
          if (document.visibilityState === "hidden") void saveNowRef.current?.();
        };
        window.addEventListener("beforeunload", onBeforeUnload);
        window.addEventListener("pagehide", onPageHide);
        document.addEventListener("visibilitychange", onVisibilityChange);
        return () => {
          window.removeEventListener("beforeunload", onBeforeUnload);
          window.removeEventListener("pagehide", onPageHide);
          document.removeEventListener("visibilitychange", onVisibilityChange);
        };
      }, [dirty]);
      (0, import_react6.useEffect)(() => {
        if (!deck || deck.content === deck.savedContent || conflict) return void 0;
        const timer = window.setTimeout(() => {
          void saveNowRef.current?.();
        }, SAVE_DELAY_MS);
        return () => window.clearTimeout(timer);
      }, [deck?.content, deck?.savedContent, deck?.path, conflict]);
      (0, import_react6.useEffect)(() => {
        if (!deck) return;
        if (activeSlideRef.current >= slideFacts.ranges.length) {
          const next = Math.max(0, slideFacts.ranges.length - 1);
          activeSlideRef.current = next;
          setActiveSlide(next);
        }
      }, [deck?.content, slideFacts.ranges.length]);
      function cancelPatchWait() {
        if (patchTimerRef.current) window.clearTimeout(patchTimerRef.current);
        patchTimerRef.current = 0;
        patchInFlightRef.current = null;
      }
      function triggerFullRender() {
        pendingPatchRef.current = null;
        forceFullRenderRef.current = true;
        setRenderNonce((nonce) => nonce + 1);
      }
      function resetIncrementalRenderState() {
        cancelPatchWait();
        pendingPatchRef.current = null;
        appliedRenderIdRef.current = "";
        forceFullRenderRef.current = false;
      }
      function dispatchIncrementalPatch(result) {
        if (!result || result.incremental !== true) return;
        if (patchInFlightRef.current) {
          pendingPatchRef.current = result;
          return;
        }
        if (result.baseRenderId !== appliedRenderIdRef.current) {
          pendingPatchRef.current = result;
          if (!pendingHtmlRef.current) triggerFullRender();
          return;
        }
        const hasChanges = Array.isArray(result.changedSlides) && result.changedSlides.length > 0;
        const hasCssChange = result.cssChanged === true && typeof result.css === "string";
        if (!hasChanges && !hasCssChange) {
          appliedRenderIdRef.current = result.renderId;
          setRenderError(null);
          setRendering(false);
          return;
        }
        const frame = iframeRef.current;
        if (!frame?.contentWindow || !frameSyncedRef.current) {
          pendingPatchRef.current = result;
          if (!pendingHtmlRef.current) triggerFullRender();
          return;
        }
        const patchId = ++patchSeqRef.current;
        cancelPatchWait();
        patchInFlightRef.current = { patchId, result };
        frame.contentWindow.postMessage({
          source: "dsh-marp-live-preview",
          type: "patch",
          patchId,
          patch: {
            changedSlides: Array.isArray(result.changedSlides) ? result.changedSlides : [],
            ...hasCssChange ? { css: result.css } : {}
          }
        }, "*");
        patchTimerRef.current = window.setTimeout(() => {
          if (patchInFlightRef.current?.patchId === patchId) {
            cancelPatchWait();
            triggerFullRender();
          }
        }, 5e3);
      }
      function finishIncrementalPatch(patchId, ok) {
        const inFlight = patchInFlightRef.current;
        if (!inFlight || inFlight.patchId !== patchId) return;
        cancelPatchWait();
        if (!ok || renderedHtmlRef.current === null) {
          triggerFullRender();
          return;
        }
        appliedRenderIdRef.current = inFlight.result.renderId;
        setRenderError(null);
        const queued = pendingPatchRef.current;
        pendingPatchRef.current = null;
        if (queued) dispatchIncrementalPatch(queued);
        else setRendering(false);
      }
      (0, import_react6.useEffect)(() => {
        if (!deck) return void 0;
        if (renderedDeckPathRef.current !== deck.path || renderedHtmlRef.current === null) {
          renderedDeckPathRef.current = deck.path;
          resetIncrementalRenderState();
        }
        const seq = ++renderSeqRef.current;
        setRendering(true);
        const timer = window.setTimeout(async () => {
          try {
            const useFull = forceFullRenderRef.current || !appliedRenderIdRef.current;
            const baseRenderId = appliedRenderIdRef.current;
            forceFullRenderRef.current = false;
            const result = await apiRequest("/render", {
              method: "POST",
              body: { path: deck.path, content: deck.content, ...useFull ? {} : { baseRenderId } }
            });
            if (seq !== renderSeqRef.current) return;
            if (result.incremental === true) {
              setRenderError(null);
              if (pendingHtmlRef.current) {
                pendingHtmlRef.current = null;
                setPendingHtml(null);
              }
              dispatchIncrementalPatch(result);
              return;
            }
            if (renderedHtmlRef.current?.html === result.html) {
              appliedRenderIdRef.current = result.renderId || appliedRenderIdRef.current;
              pendingPatchRef.current = null;
              setPendingHtml(null);
              setRenderError(null);
              setRendering(false);
              return;
            }
            if (pendingHtmlRef.current?.html === result.html) return;
            pendingPatchRef.current = null;
            previewSeqRef.current += 1;
            setPendingHtml({ html: result.html, id: previewSeqRef.current, revision: deck.revision, renderId: result.renderId || "" });
            setRenderError(null);
          } catch (error) {
            if (seq !== renderSeqRef.current) return;
            setRenderError(describeError(t, error));
            setRendering(false);
          }
        }, 240);
        return () => window.clearTimeout(timer);
      }, [deck?.path, deck?.content, renderNonce, t]);
      (0, import_react6.useEffect)(() => {
        const onMessage = (event) => {
          const frame = iframeRef.current;
          const pendingFrame = pendingFrameRef.current;
          const fromPending = Boolean(pendingFrame && event.source === pendingFrame.contentWindow);
          if ((!frame || event.source !== frame.contentWindow) && !fromPending) return;
          const data = event.data;
          if (!data || data.source !== "dsh-marp-live-preview-frame") return;
          if (fromPending) {
            if (data.type === "active-confirmed") commitPendingPreview(pendingHtmlRef.current?.id);
            return;
          }
          if (!frame) return;
          if (data.type === "needs-sync") {
            iframeReadyRef.current = true;
            frameSyncedRef.current = true;
            sendFrameTheme();
            scrollToSlide(activeSlideRef.current, false);
          } else if (data.type === "active-confirmed") {
            if (!frameSyncedRef.current) return;
            const next = Number(data.index);
            if (Number.isInteger(next) && next !== activeSlideRef.current) {
              activeSlideRef.current = next;
              cursorSlideRef.current = next;
              setActiveSlide(next);
            }
          } else if (data.type === "visible") {
            if (!frameSyncedRef.current) return;
            const next = Number(data.index);
            if (Number.isInteger(next) && next !== activeSlideRef.current) {
              activeSlideRef.current = next;
              cursorSlideRef.current = next;
              setActiveSlide(next);
            }
          } else if (data.type === "patched") {
            finishIncrementalPatch(data.patchId, data.ok === true);
          } else if (data.type === "edit") {
            moveEditorToSlideRef.current?.(Number(data.index));
          } else if (data.type === "navigate") {
            moveEditorToSlideRef.current?.(Number(data.index), { focus: false, fromPreviewScroll: true });
          }
        };
        window.addEventListener("message", onMessage);
        return () => window.removeEventListener("message", onMessage);
      }, [scrollToSlide, sendFrameTheme]);
      (0, import_react6.useEffect)(() => {
        const path = deck?.path;
        if (!path) return void 0;
        let cancelled = false;
        let checking = false;
        let pendingCheck = false;
        let stream = null;
        let retryTimer = 0;
        let retryAttempt = 0;
        const copyToOpened = (source) => ({
          path: source.path,
          workspaceId: source.workspaceId,
          workspaceTitle: source.workspaceTitle,
          relativePath: source.relativePath,
          name: source.name,
          baseHref: source.baseHref,
          content: source.content,
          eol: source.eol,
          revision: source.revision,
          mtimeMs: source.mtimeMs,
          slideCount: source.slideCount
        });
        const synchronize = async () => {
          if (cancelled) return;
          if (checking) {
            pendingCheck = true;
            return;
          }
          checking = true;
          try {
            while (!cancelled) {
              const opened = deckRef.current;
              if (!opened || opened.path !== path) return;
              if (saveInFlightRef.current) return;
              const fresh = await apiRequest(`/deck?path=${encodeURIComponent(path)}`);
              if (cancelled) return;
              const latest = deckRef.current;
              if (!latest || latest.path !== path) return;
              if (fresh.deck.revision === latest.revision) {
                if (conflictRef.current) {
                  if (latest.content !== latest.savedContent) removeDraft(latest.path);
                  clearConflict();
                  setConfirmReload(false);
                  setSaveState({ status: "idle" });
                }
                return;
              }
              if (latest.content !== latest.savedContent) {
                changeConflict({
                  message: t("changedOnDiskBody"),
                  revision: fresh.deck.revision,
                  mtimeMs: fresh.deck.mtimeMs
                });
                return;
              }
              const next = copyToOpened(fresh.deck);
              adoptDeckRef.current?.(next, { focus: false });
              clearConflict();
              setSaveState({ status: "idle" });
              setRenderError(null);
              setExternalNotice(true);
              refreshExplorerRef.current?.();
              window.clearTimeout(noticeTimerRef.current);
              noticeTimerRef.current = window.setTimeout(() => setExternalNotice(false), 3500);
              setRenderNonce((nonce) => nonce + 1);
              const after = deckRef.current;
              if (!after || after.path !== path || after.revision !== next.revision) return;
            }
          } catch {
            if (!cancelled) {
              window.clearTimeout(retryTimer);
              retryTimer = window.setTimeout(() => {
                void synchronize();
              }, retryAttempt === 0 ? 1e3 : Math.min(5e3, 300 * 2 ** retryAttempt));
            }
          } finally {
            checking = false;
            if (pendingCheck && !cancelled) {
              pendingCheck = false;
              void synchronize();
            }
          }
        };
        const connect = () => {
          if (cancelled) return;
          try {
            stream?.close();
          } catch {
          }
          stream = new EventSource(`${API_BASE}/watch?path=${encodeURIComponent(path)}`);
          stream.addEventListener("revision", () => {
            retryAttempt = 0;
            void synchronize();
          });
          stream.addEventListener("failure", (event) => {
            if (cancelled) return;
            try {
              const data = JSON.parse(event.data);
              if (data?.code === "not_found") setOpenError(t("errNotFound"));
            } catch {
            }
          });
          stream.onerror = () => {
            if (cancelled) return;
            stream?.close();
            stream = null;
            const delay = Math.min(5e3, 300 * 2 ** retryAttempt);
            retryAttempt += 1;
            retryTimer = window.setTimeout(connect, delay);
          };
        };
        connect();
        const convergence = window.setInterval(() => {
          void synchronize();
        }, 5e3);
        return () => {
          cancelled = true;
          window.clearInterval(convergence);
          window.clearTimeout(retryTimer);
          try {
            stream?.close();
          } catch {
          }
        };
      }, [deck?.path, adoptDeckRef, changeConflict, clearConflict, t]);
      (0, import_react6.useEffect)(() => {
        const body = document.body;
        const html = document.documentElement;
        const observer = new MutationObserver(() => sendFrameTheme());
        observer.observe(body, { attributes: true, attributeFilter: ["style", "class", "data-ds-dark-theme"] });
        observer.observe(html, { attributes: true, attributeFilter: ["style", "class", "data-ds-dark-theme"] });
        return () => observer.disconnect();
      }, [sendFrameTheme]);
      (0, import_react6.useLayoutEffect)(() => {
        if (!selectionRequest) return;
        const element = textareaRef.current;
        if (!element || !deck || deck.path !== selectionRequest.path) return;
        if (selectionRequest.focus) element.focus({ preventScroll: true });
        element.setSelectionRange(selectionRequest.start, selectionRequest.end);
        if (selectionRequest.scroll) {
          const top = Math.max(0, selectionRequest.line * LINE_HEIGHT);
          element.scrollTop = top;
          if (gutterRef.current) gutterRef.current.scrollTop = top;
          if (highlightRef.current) {
            highlightRef.current.scrollTop = element.scrollTop;
            highlightRef.current.scrollLeft = element.scrollLeft;
          }
        }
        setSelectionRequest(null);
      }, [deck, mode, selectionRequest]);
      function handleIframeLoad() {
        iframeReadyRef.current = true;
        frameSyncedRef.current = true;
        const frame = iframeRef.current;
        if (!frame) return;
        window.setTimeout(() => {
          if (iframeRef.current !== frame) return;
          frame.contentWindow?.postMessage({
            source: "dsh-marp-live-preview",
            type: "scroll",
            index: activeSlideRef.current,
            smooth: false
          }, "*");
          sendFrameTheme();
        }, 0);
      }
      function commitPendingPreview(id) {
        const pending = pendingHtmlRef.current;
        if (!pending || pending.id !== id) return;
        const queued = pendingPatchRef.current;
        pendingPatchRef.current = null;
        cancelPatchWait();
        appliedRenderIdRef.current = pending.renderId || "";
        if (pendingFrameRef.current) iframeRef.current = pendingFrameRef.current;
        setRenderedHtml(pending);
        setPendingHtml(null);
        setRendering(Boolean(queued && queued.renderId !== appliedRenderIdRef.current));
        iframeReadyRef.current = true;
        frameSyncedRef.current = true;
        if (queued) {
          if (queued.baseRenderId === appliedRenderIdRef.current) {
            dispatchIncrementalPatch(queued);
          } else if (queued.renderId !== appliedRenderIdRef.current) {
            triggerFullRender();
          }
        }
      }
      function handlePendingPreviewLoad(id) {
        const pending = pendingHtmlRef.current;
        const frame = pendingFrameRef.current;
        if (!pending || pending.id !== id || !frame?.contentWindow) return;
        frame.contentWindow.postMessage({
          source: "dsh-marp-live-preview",
          type: "scroll",
          index: activeSlideRef.current,
          smooth: false
        }, "*");
        sendFrameTheme(frame);
        window.setTimeout(() => {
          if (pendingHtmlRef.current?.id !== id) return;
          const pendingFrame = pendingFrameRef.current;
          if (pendingFrame?.contentDocument?.querySelector(".marp-slide-shell.is-active")) commitPendingPreview(id);
        }, 320);
      }
      (0, import_react6.useLayoutEffect)(() => {
        if (!renderedHtml) return void 0;
        const frame = iframeRef.current;
        if (!frame) return void 0;
        iframeReadyRef.current = true;
        frameSyncedRef.current = true;
        const timer = window.setTimeout(() => {
          if (iframeRef.current !== frame) return;
          scrollToSlide(activeSlideRef.current, false);
          sendFrameTheme();
        }, 0);
        return () => window.clearTimeout(timer);
      }, [renderedHtml, scrollToSlide, sendFrameTheme]);
      const retryInitialLoad = () => {
        const path = lastAttemptedPathRef.current;
        if (path) void openDeckRef.current?.(path, { initial: true });
        else {
          setLoadError(null);
          void loadDeckList();
        }
      };
      const chooseAnotherDeck = () => {
        setLoadError(null);
        void loadDeckList();
      };
      let saveKind = "saved";
      let saveLabel = t("saved");
      if (conflict) {
        saveKind = "error";
        saveLabel = t("changedOnDiskTitle");
      } else if (dirty) {
        if (saveState.status === "saving") {
          saveKind = "saving";
          saveLabel = t("saving");
        } else if (saveState.status === "error") {
          saveKind = "error";
          saveLabel = t("saveFailed");
        } else {
          saveKind = "dirty";
          saveLabel = t("unsaved");
        }
      }
      const recent = Array.isArray(storeRef.current.recent) ? storeRef.current.recent : [];
      const emptyHome = decksLoaded && !decksError && decks.length === 0;
      const chatSetupBar = deck ? /* @__PURE__ */ (0, import_react6.createElement)(
        ChatSetupBar,
        {
          t,
          guidanceState,
          activePreset: chats.active?.preset ?? null,
          staleGuidance,
          onFreshChat: () => {
            const workspaceId = deck?.workspaceId ?? projectFiles.workspace?.id;
            if (workspaceId) forgetWorkspaceGuidanceTemplate(workspaceId);
            if (deck.path) void chats.retry(deck.path);
          },
          strictGuidance,
          onStrictGuidanceChange: setStrictGuidance,
          deck,
          canReference: chats.canReference,
          onReference: (text) => chats.addDeckReference(deck.path, text),
          checksDeckPath: deck.path
        }
      ) : null;
      let content;
      if (!home) {
        content = /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-home-page", "data-home-state": "blank" }, /* @__PURE__ */ (0, import_react6.createElement)(
          HomeChooser,
          {
            t,
            workspaces: homeWorkspaces,
            home: null,
            loading: homeLoading,
            error: homeError,
            choosingId: choosingHomeId,
            onChoose: (workspace) => {
              void chooseHomeFolder(workspace);
            },
            onRefresh: () => {
              void refreshHomeWorkspaces();
            },
            inline: true
          }
        ));
      } else if (initializing) {
        content = /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-empty-state", role: "status", "aria-live": "polite" }, /* @__PURE__ */ (0, import_react6.createElement)(Spin, { large: true }), /* @__PURE__ */ (0, import_react6.createElement)("span", null, t("loadingDeck")));
      } else if (loadError) {
        content = /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-empty-state", role: "alert" }, /* @__PURE__ */ (0, import_react6.createElement)(AlertIcon, { size: 24 }), /* @__PURE__ */ (0, import_react6.createElement)("h2", null, t("couldNotOpenDeck")), /* @__PURE__ */ (0, import_react6.createElement)("p", null, loadError), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-empty-actions" }, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-primary-button", onClick: retryInitialLoad }, t("retry")), /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-quiet-button", onClick: chooseAnotherDeck }, t("chooseAnotherDeck"))));
      } else if (!deck) {
        content = /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-empty" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-empty-inner" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-empty-hero" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-empty-icon" }, /* @__PURE__ */ (0, import_react6.createElement)(MarpGlyph, { size: 26 })), /* @__PURE__ */ (0, import_react6.createElement)("div", null, /* @__PURE__ */ (0, import_react6.createElement)("h1", { className: "mp-empty-title" }, t(emptyHome ? "homeBlankTitle" : "homeReadyTitle")), /* @__PURE__ */ (0, import_react6.createElement)("p", { className: "mp-empty-description" }, t(emptyHome ? "homeBlankDescription" : "homeReadyDescription")))), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-empty-home-actions" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-empty-actions" }, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-primary-button mp-example-button", onClick: () => {
          void addExampleDeck();
        }, disabled: exampleWorking }, exampleWorking ? /* @__PURE__ */ (0, import_react6.createElement)(Spin, null) : /* @__PURE__ */ (0, import_react6.createElement)(PlusIcon, { size: 14 }), t(exampleWorking ? "exampleAdding" : "exampleAdd")), /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-quiet-button", onClick: () => {
          void loadDeckList();
        }, disabled: decksLoading }, decksLoading ? /* @__PURE__ */ (0, import_react6.createElement)(Spin, null) : /* @__PURE__ */ (0, import_react6.createElement)(RefreshIcon, { size: 13 }), " ", t("refreshDecks"))), /* @__PURE__ */ (0, import_react6.createElement)("p", { className: "mp-example-hint" }, t("exampleAddHint")), exampleError && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-home-error", role: "alert" }, /* @__PURE__ */ (0, import_react6.createElement)(AlertIcon, { size: 15 }), /* @__PURE__ */ (0, import_react6.createElement)("span", null, exampleError))), !emptyHome && /* @__PURE__ */ (0, import_react6.createElement)(
          LibraryView,
          {
            t,
            title: t("otherDecks"),
            decks,
            recent,
            loading: decksLoading,
            loaded: decksLoaded,
            error: decksError,
            openError,
            query: libraryQuery,
            onQueryChange: setLibraryQuery,
            onPick: selectDeck,
            onRetry: () => {
              void loadDeckList();
            }
          }
        )));
      } else {
        content = /* @__PURE__ */ (0, import_react6.createElement)(import_react6.Fragment, null, recoveredDraft && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner", role: "alert" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-main" }, /* @__PURE__ */ (0, import_react6.createElement)(AlertIcon, { size: 15, className: "mp-banner-icon" }), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-copy" }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-banner-title" }, t("draftFoundTitle")), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-banner-hint" }, t("draftFoundHint")))), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-actions" }, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-quiet-button", onClick: () => copyDeckText(recoveredDraft.content) }, copiedEdits === "copied" ? t("copiedEdits") : copiedEdits === "failed" ? t("copyFailed") : t("copyMyEdits")), /* @__PURE__ */ (0, import_react6.createElement)(
          "button",
          {
            type: "button",
            className: "mp-quiet-button",
            onClick: () => {
              removeDraft(recoveredDraft.path);
              setRecoveredDraft(null);
            }
          },
          t("discardDraft")
        ), /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-primary-button", onClick: restoreRecoveredDraft }, t("restoreDraft")))), conflict && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner", role: "alert" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-main" }, /* @__PURE__ */ (0, import_react6.createElement)(AlertIcon, { size: 15, className: "mp-banner-icon" }), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-copy" }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-banner-title" }, t("changedOnDiskTitle")), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-banner-hint" }, confirmReload ? t("confirmReload") : `${t("changedOnDiskBody")} ${t("reloadWarning")}`), reloadError && /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-banner-hint", role: "alert" }, reloadError))), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-actions" }, confirmReload ? /* @__PURE__ */ (0, import_react6.createElement)(import_react6.Fragment, null, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-primary-button", onClick: () => {
          void reloadFromDisk();
        }, disabled: reloading }, reloading ? /* @__PURE__ */ (0, import_react6.createElement)(Spin, null) : null, t("discardAndReload")), /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-quiet-button", onClick: () => setConfirmReload(false), disabled: reloading }, t("cancel"))) : /* @__PURE__ */ (0, import_react6.createElement)(import_react6.Fragment, null, /* @__PURE__ */ (0, import_react6.createElement)(
          "button",
          {
            type: "button",
            className: "mp-quiet-button",
            onClick: () => copyDeckText(deck.content)
          },
          copiedEdits === "copied" ? t("copiedEdits") : copiedEdits === "failed" ? t("copyFailed") : t("copyMyEdits")
        ), /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-primary-button", onClick: () => setConfirmReload(true) }, t("reloadFromDisk"))))), saveState.status === "error" && !conflict && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner", role: "alert" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-main" }, /* @__PURE__ */ (0, import_react6.createElement)(AlertIcon, { size: 15, className: "mp-banner-icon" }), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-copy" }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-banner-title" }, t("saveFailed")), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-banner-hint" }, saveState.message, " ", t("saveErrorHint")))), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-actions" }, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-primary-button", onClick: () => {
          void saveNowRef.current?.();
        } }, t("retry")))), terminalError && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner", role: "alert" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-main" }, /* @__PURE__ */ (0, import_react6.createElement)(AlertIcon, { size: 15, className: "mp-banner-icon" }), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-copy" }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-banner-title" }, t("terminalFailed")), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-banner-hint" }, terminalError))), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-actions" }, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-quiet-button", onClick: () => setTerminalError("") }, t("closeNotice")))), exportState.status === "working" && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner mp-banner-info", role: "status", "aria-live": "polite" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-main" }, /* @__PURE__ */ (0, import_react6.createElement)(Spin, null), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-copy" }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-banner-title" }, t(exportActivity(exportState.format).title)), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-banner-hint" }, t(exportActivity(exportState.format).hint))))), exportState.status === "success" && exportState.result && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner mp-banner-info", role: "status", "aria-live": "polite" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-main" }, /* @__PURE__ */ (0, import_react6.createElement)(CheckIcon, { size: 15, className: "mp-banner-icon" }), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-copy" }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-banner-title" }, t("exportSuccessTitle", { fileName: exportState.result.fileName, format: exportFormatLabel(exportState.result.format) })), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-banner-hint", title: exportState.result.path }, t("exportSavedTo", { path: exportState.result.relativePath }), exportState.result.replaced ? ` ${t("exportReplaced")}` : "", " \xB7 ", formatFileSize(exportState.result.bytes), exportState.result.opened ? ` \xB7 ${t("exportOpenedIn", { application: exportState.result.application || exportFormatLabel(exportState.result.format) })}` : "", exportState.result.openError ? ` \xB7 ${t("exportOpenFailed", { message: exportState.result.openError })}` : ""))), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-actions" }, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-icon-button", onClick: () => setExportState({ status: "idle", format: "html", message: "", detail: "", result: null }), "aria-label": t("closeNotice"), title: t("closeNotice") }, /* @__PURE__ */ (0, import_react6.createElement)(CloseIcon, { size: 13 })))), exportState.status === "error" && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner mp-export-error", role: "alert" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-main" }, /* @__PURE__ */ (0, import_react6.createElement)(AlertIcon, { size: 15, className: "mp-banner-icon" }), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-copy" }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-banner-title" }, t("exportFailedTitle")), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-banner-hint" }, exportState.message), exportState.detail && /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-banner-detail" }, exportState.detail))), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-actions" }, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-primary-button", onClick: () => {
          void exportDeck(exportState.format);
        } }, t("retry")), /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-quiet-button", onClick: () => setExportState({ status: "idle", format: "html", message: "", detail: "", result: null }) }, t("closeNotice")))), externalNotice && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner mp-banner-info", role: "status", "aria-live": "polite" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-main" }, /* @__PURE__ */ (0, import_react6.createElement)(CheckIcon, { size: 15, className: "mp-banner-icon" }), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-banner-title" }, t("updatedFromDisk"))), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-banner-actions" }, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-icon-button", onClick: () => setExternalNotice(false), "aria-label": t("closeNotice"), title: t("closeNotice") }, /* @__PURE__ */ (0, import_react6.createElement)(CloseIcon, { size: 13 })))), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-workspace", "data-mode": mode, "data-three-pane": true }, mode !== "preview" && /* @__PURE__ */ (0, import_react6.createElement)("section", { className: "mp-pane mp-editor-pane", "aria-label": t("source") }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-pane-head" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-pane-title" }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-file-badge" }, "MD"), /* @__PURE__ */ (0, import_react6.createElement)("span", null, t("source"))), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-pane-meta" }, t("lines", { count: String(lineCount) }))), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-editor-wrap mp-code-theme", "data-code-theme": codeTheme, "data-highlight-ready": "true" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-gutter", ref: gutterRef, "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react6.createElement)(
          GutterLines,
          {
            lineCount,
            activeStart: activeRange?.start ?? -1,
            activeEnd: activeRange?.end ?? -1
          }
        )), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-editor-stage" }, /* @__PURE__ */ (0, import_react6.createElement)("pre", { className: "mp-editor-highlight", "aria-hidden": "true", ref: highlightRef, "data-highlight-theme": codeTheme }, /* @__PURE__ */ (0, import_react6.createElement)("code", null, /* @__PURE__ */ (0, import_react6.createElement)(HighlightTokens, { source: deck.content, tokens: codeTokens, palette: codePalette }))), /* @__PURE__ */ (0, import_react6.createElement)(
          "textarea",
          {
            ref: textareaRef,
            className: "mp-editor",
            value: deck.content,
            onChange: handleEditorChange,
            onSelect: handleEditorSelect,
            onScroll: handleEditorScroll,
            onKeyDown: handleEditorKeyDown,
            readOnly: conflict !== null || recoveredDraft !== null,
            spellCheck: false,
            autoCapitalize: "off",
            autoCorrect: "off",
            wrap: "off",
            "aria-label": t("editorLabel"),
            "aria-readonly": conflict !== null || recoveredDraft !== null || void 0
          }
        )))), mode !== "source" && /* @__PURE__ */ (0, import_react6.createElement)("section", { className: "mp-pane mp-preview-pane", "aria-label": t("preview") }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-pane-head mp-preview-toolbar" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-pane-title" }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-file-badge" }, "MARP"), /* @__PURE__ */ (0, import_react6.createElement)("span", null, t("preview"))), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-preview-controls" }, /* @__PURE__ */ (0, import_react6.createElement)(
          "button",
          {
            type: "button",
            className: "mp-icon-button",
            onClick: () => goToSlide(currentSlide - 1),
            disabled: currentSlide <= 0 || slideCount2 === 0,
            "aria-label": t("previousSlide"),
            title: t("previousSlide")
          },
          /* @__PURE__ */ (0, import_react6.createElement)(ChevronLeftIcon, null)
        ), /* @__PURE__ */ (0, import_react6.createElement)(
          SlideNumberInput,
          {
            current: currentSlide,
            total: slideCount2,
            onJump: goToSlide,
            prefix: t("slideJumpPrefix"),
            ariaLabel: t("slideJumpLabel"),
            title: t("slideJumpHint", { total: String(slideCount2) })
          }
        ), /* @__PURE__ */ (0, import_react6.createElement)(
          "button",
          {
            type: "button",
            className: "mp-icon-button",
            onClick: () => goToSlide(currentSlide + 1),
            disabled: currentSlide >= slideCount2 - 1 || slideCount2 === 0,
            "aria-label": t("nextSlide"),
            title: t("nextSlide")
          },
          /* @__PURE__ */ (0, import_react6.createElement)(ChevronRightIcon, null)
        ), /* @__PURE__ */ (0, import_react6.createElement)(
          "button",
          {
            type: "button",
            className: "mp-tool-button",
            "aria-pressed": linkedScroll,
            onClick: () => setLinkedScroll((value) => !value),
            title: "Keep the source cursor, active slide and preview scroll aligned"
          },
          /* @__PURE__ */ (0, import_react6.createElement)(FollowIcon, null),
          /* @__PURE__ */ (0, import_react6.createElement)("span", null, "Linked scroll")
        ), /* @__PURE__ */ (0, import_react6.createElement)(
          "button",
          {
            type: "button",
            className: "mp-tool-button",
            onClick: () => moveEditorToSlide(currentSlide),
            title: t("editSlideTooltip"),
            disabled: slideCount2 === 0
          },
          /* @__PURE__ */ (0, import_react6.createElement)(EditIcon, null),
          /* @__PURE__ */ (0, import_react6.createElement)("span", null, t("editSlide"))
        ))), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-preview-stage" }, renderError && renderedHtml !== null && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-preview-error", role: "alert" }, /* @__PURE__ */ (0, import_react6.createElement)(AlertIcon, { size: 15, className: "mp-preview-error-icon" }), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-preview-error-copy" }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-preview-error-title" }, t("previewFailed")), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-preview-error-text" }, renderError), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-preview-error-hint" }, t("renderErrorHint")))), renderedHtml === null && renderError === null && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-preview-state", role: "status", "aria-live": "polite" }, /* @__PURE__ */ (0, import_react6.createElement)(Spin, { large: true }), /* @__PURE__ */ (0, import_react6.createElement)("span", null, t("renderingSlides"))), renderedHtml === null && renderError !== null && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-preview-state", role: "alert" }, /* @__PURE__ */ (0, import_react6.createElement)(AlertIcon, { size: 24 }), /* @__PURE__ */ (0, import_react6.createElement)("strong", null, t("previewFailed")), /* @__PURE__ */ (0, import_react6.createElement)("p", null, renderError), /* @__PURE__ */ (0, import_react6.createElement)("p", null, t("renderErrorInitial"))), (renderedHtml !== null || pendingHtml !== null) && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-preview-frames" }, renderedHtml !== null && /* @__PURE__ */ (0, import_react6.createElement)(
          "iframe",
          {
            key: renderedHtml.id,
            ref: iframeRef,
            className: "mp-iframe",
            title: t("previewLabel"),
            sandbox: "allow-scripts allow-same-origin",
            srcDoc: renderedHtml.html,
            onLoad: handleIframeLoad
          }
        ), pendingHtml !== null && /* @__PURE__ */ (0, import_react6.createElement)(
          "iframe",
          {
            key: pendingHtml.id,
            ref: pendingFrameRef,
            className: "mp-iframe mp-iframe-pending",
            "aria-hidden": "true",
            tabIndex: -1,
            title: "",
            sandbox: "allow-scripts allow-same-origin",
            srcDoc: pendingHtml.html,
            onLoad: () => handlePendingPreviewLoad(pendingHtml.id)
          }
        )), rendering && renderedHtml !== null && !renderError && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-render-badge", role: "status", "aria-live": "polite" }, /* @__PURE__ */ (0, import_react6.createElement)(Spin, null), /* @__PURE__ */ (0, import_react6.createElement)("span", null, t("updatingPreview"))))), deck && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-workbench-side is-chat" }, nativeChat ? /* @__PURE__ */ (0, import_react6.createElement)("section", { className: "mp-pane mp-chat-pane", "aria-label": "Deck agent chat" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-pane-head" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-pane-title" }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-chat-mark", "aria-hidden": "true" }, "\u2726"), " Agent chat"), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: `mp-agent-state ${chats.active?.running ? "is-running" : ""}`, "aria-live": "polite" }, chats.active?.running ? "Working" : chats.active?.ready ? "Ready" : chats.active?.state === "idle" ? t("agentIdle") : chats.active?.warming ? t("agentPreparing") : chats.active?.state === "error" ? "Unavailable" : t("agentStarting"))), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-chat-context", title: deck.path }, `Talking to the agent about ${deck.name}`, Object.values(chats.sessions).filter((entry) => entry?.running).length > 1 ? ` \xB7 ${Object.values(chats.sessions).filter((entry) => entry?.running).length} agents working` : ""), chatSetupBar, chats.active?.reference ? /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-chat-native" }, /* @__PURE__ */ (0, import_react6.createElement)(SessionProvider, { session: chats.active.reference }, renderSlot("marp-preview.chat", {}))) : /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-chat-native-state", role: "status" }, chats.active?.error ? /* @__PURE__ */ (0, import_react6.createElement)(import_react6.Fragment, null, /* @__PURE__ */ (0, import_react6.createElement)("span", null, `The deck agent could not start: ${chats.active.error}`), /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-quiet-button", onClick: () => {
          void chats.retry(deck.path);
        } }, t("retry"))) : chats.active?.state === "idle" ? /* @__PURE__ */ (0, import_react6.createElement)(import_react6.Fragment, null, /* @__PURE__ */ (0, import_react6.createElement)("strong", null, t("agentIdleTitle")), /* @__PURE__ */ (0, import_react6.createElement)("span", null, t("agentIdleHint")), /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-primary-button", onClick: () => {
          void chats.start(deck.path);
        } }, t("startDeckChat"))) : chats.active?.warming ? t("agentWarming") : t("agentStarting"))) : /* @__PURE__ */ (0, import_react6.createElement)(AgentChat, { chats, deck, engine: chats.engine, onCancel: chats.cancel, onPrompt: chats.prompt, labels: warmingLabels, t, onStart: chats.start, meta: chatSetupBar }))));
      }
      return /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-root", ref: rootRef, "data-deck-path": deck?.path ?? void 0, "data-home-id": home?.id ?? void 0, "data-home-state": home ? "selected" : "blank" }, /* @__PURE__ */ (0, import_react6.createElement)("style", null, styles), /* @__PURE__ */ (0, import_react6.createElement)("header", { className: "mp-topbar", ref: headerRef }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-brand" }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-brand-mark" }, /* @__PURE__ */ (0, import_react6.createElement)(MarpGlyph, { size: 19 })), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-brand-title" }, t("panelTitle"))), home && /* @__PURE__ */ (0, import_react6.createElement)(import_react6.Fragment, null, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-vsep", "aria-hidden": "true" }), /* @__PURE__ */ (0, import_react6.createElement)(
        "button",
        {
          type: "button",
          className: "mp-files-button mp-home-button",
          onClick: () => {
            setHomeError("");
            setHomeChooserOpen(true);
          },
          "aria-haspopup": "dialog",
          "aria-expanded": homeChooserOpen,
          "aria-label": t("homeSwitch"),
          title: t("homeButtonTitle", { workspace: home.title })
        },
        /* @__PURE__ */ (0, import_react6.createElement)(FilesIcon, { size: 14 }),
        /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-home-button-name" }, home.title)
      ), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-vsep", "aria-hidden": "true" }), /* @__PURE__ */ (0, import_react6.createElement)(
        "button",
        {
          ref: deckButtonRef,
          type: "button",
          className: "mp-deck-button",
          onClick: () => {
            if (libraryOpen) closeLibrary();
            else openLibraryRef.current?.();
          },
          "aria-haspopup": "dialog",
          "aria-expanded": libraryOpen
        },
        /* @__PURE__ */ (0, import_react6.createElement)(DeckIcon, null),
        /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-deck-button-name" }, deck ? deck.name : t("openDeck")),
        /* @__PURE__ */ (0, import_react6.createElement)(ChevronDownIcon, null)
      ), /* @__PURE__ */ (0, import_react6.createElement)(
        "button",
        {
          ref: newDeckButtonRef,
          type: "button",
          className: "mp-files-button mp-newdeck-button",
          onClick: openNewDeckDialog,
          "aria-haspopup": "dialog",
          "aria-expanded": newDeckOpen,
          title: t("newDeck")
        },
        /* @__PURE__ */ (0, import_react6.createElement)(PlusIcon, { size: 14 }),
        /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-newdeck-label" }, t("newDeck"))
      ), deck && /* @__PURE__ */ (0, import_react6.createElement)(
        "button",
        {
          ref: filesButtonRef,
          type: "button",
          className: "mp-files-button",
          "aria-expanded": explorerOpen,
          "aria-controls": "mp-explorer-drawer",
          "aria-label": t("openFiles"),
          title: t("openFiles"),
          onClick: () => {
            if (!explorerOpen && !projectFiles.loaded && !projectFiles.loading) void loadProjectFiles();
            setExplorerOpen((open) => !open);
          }
        },
        /* @__PURE__ */ (0, import_react6.createElement)(FilesIcon, { size: 14 }),
        /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-files-label" }, t("filesButton"))
      ), deck && /* @__PURE__ */ (0, import_react6.createElement)(
        "button",
        {
          type: "button",
          className: "mp-files-button mp-terminal-button",
          "aria-label": t("openTerminal"),
          "aria-busy": terminalOpening || void 0,
          title: terminalOpening ? t("openingTerminal") : t("openTerminal"),
          onClick: () => {
            void openDeckTerminal();
          }
        },
        /* @__PURE__ */ (0, import_react6.createElement)(TerminalIcon, { size: 14 }),
        /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-files-label" }, terminalOpening ? t("openingTerminal") : t("terminalButton"))
      ), deck && /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-deck-path", title: deck.path }, deck.relativePath)), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-topbar-spacer" }), deck && /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-theme-control", onClick: () => setCodeTheme((value) => value === "dark" ? "light" : "dark"), title: codeTheme === "dark" ? t("lightCode") : t("darkCode"), "aria-label": codeTheme === "dark" ? t("lightCode") : t("darkCode") }, codeTheme === "dark" ? "Dark+" : "Light+"), deck && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-topbar-right" }, /* @__PURE__ */ (0, import_react6.createElement)(
        SaveStatus,
        {
          label: saveLabel,
          kind: saveKind,
          errorMessage: saveState.status === "error" ? saveState.message : "",
          onSave: () => {
            void saveNowRef.current?.();
          },
          onRetry: conflict ? void 0 : () => {
            void saveNowRef.current?.();
          },
          saveLabel: t("save"),
          retryLabel: t("retry")
        }
      ), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-mode-switch", role: "group", "aria-label": t("layout") }, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-mode-button", "aria-pressed": mode === "source", onClick: () => changeMode("source") }, t("source")), /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-mode-button", "aria-pressed": mode === "split", onClick: () => changeMode("split") }, t("split")), /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-mode-button", "aria-pressed": mode === "preview", onClick: () => changeMode("preview") }, t("preview"))))), home && !libraryOpen && /* @__PURE__ */ (0, import_react6.createElement)(
        OpenDeckTray,
        {
          t,
          paths: selectedTabs,
          state: storeRef.current.openDecksState,
          summaries: recentSummaries,
          activePath: deck?.path,
          activeSlide,
          activeSlideCount: slideCount2,
          recent,
          chatStates: chats.sessions,
          onChange: selectTrayDeck,
          onClose: closeTrayDeck,
          onNew: openNewDeckDialog,
          onGithub: openGithubDialog,
          githubButtonRef,
          onExport: (format) => {
            void exportDeck(format);
          },
          exporting: exportState.status === "working"
        }
      ), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-shell" }, explorerOpen && deck && /* @__PURE__ */ (0, import_react6.createElement)(import_react6.Fragment, null, /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-explorer-scrim", "aria-label": t("closeFiles"), tabIndex: -1, onClick: () => setExplorerOpen(false) }), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-explorer-drawer", id: "mp-explorer-drawer" }, /* @__PURE__ */ (0, import_react6.createElement)(
        DeckExplorer,
        {
          t,
          workspace: projectFiles.workspace,
          entries: projectFiles.entries,
          truncated: projectFiles.truncated,
          decks,
          loading: projectFiles.loading,
          error: projectFiles.error,
          loaded: projectFiles.loaded,
          activePath: deck.path,
          onRefresh: () => {
            void Promise.all([loadDeckList(), loadProjectFiles()]);
          },
          onPick: (path) => {
            setExplorerOpen(false);
            void selectTrayDeck(path);
          },
          onClose: () => setExplorerOpen(false)
        }
      ))), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-content", ref: contentRef }, content)), home && homeChooserOpen && /* @__PURE__ */ (0, import_react6.createElement)(
        "div",
        {
          className: "mp-overlay mp-home-overlay",
          onMouseDown: (event) => {
            if (event.target === event.currentTarget && choosingHomeId === null) setHomeChooserOpen(false);
          }
        },
        /* @__PURE__ */ (0, import_react6.createElement)(
          HomeChooser,
          {
            t,
            workspaces: homeWorkspaces,
            home,
            loading: homeLoading,
            error: homeError,
            choosingId: choosingHomeId,
            onChoose: (workspace) => {
              void chooseHomeFolder(workspace);
            },
            onRefresh: () => {
              void refreshHomeWorkspaces();
            },
            onClose: () => {
              if (choosingHomeId === null) setHomeChooserOpen(false);
            }
          }
        )
      ), libraryOpen && /* @__PURE__ */ (0, import_react6.createElement)(
        "div",
        {
          className: "mp-overlay",
          ref: overlayRef,
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) closeLibrary();
          }
        },
        /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-overlay-inner" }, /* @__PURE__ */ (0, import_react6.createElement)(
          LibraryView,
          {
            t,
            title: t("deckLibrary"),
            decks,
            recent,
            loading: decksLoading || loadingDeck,
            loaded: decksLoaded,
            error: decksError,
            openError,
            query: libraryQuery,
            onQueryChange: setLibraryQuery,
            onPick: selectDeck,
            onRetry: () => {
              void loadDeckList();
            },
            onClose: closeLibrary,
            overlay: true
          }
        ))
      ), newDeckOpen && /* @__PURE__ */ (0, import_react6.createElement)(
        "section",
        {
          className: "mp-agent-window",
          ref: newDeckOverlayRef,
          role: "dialog",
          "aria-modal": "true",
          "aria-labelledby": "mp-newdeck-agent-title"
        },
        /* @__PURE__ */ (0, import_react6.createElement)("header", { className: "mp-agent-window-head" }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-agent-window-title-group" }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-agent-window-mark", "aria-hidden": "true" }, "\u2726"), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-agent-window-titles" }, /* @__PURE__ */ (0, import_react6.createElement)("h2", { id: "mp-newdeck-agent-title" }, t("newDeckTitle")), /* @__PURE__ */ (0, import_react6.createElement)("p", null, t("newDeckAgentSubtitle", { workspace: projectFiles.workspace?.title || "your home folder" })))), /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-quiet-button mp-agent-window-back", onClick: closeNewDeckDialog }, "\u2190 ", t("backToPreview"))),
        newDeckCreated && /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-agent-created", role: "status" }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-agent-created-mark", "aria-hidden": "true" }, "\u2726"), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-agent-created-copy" }, /* @__PURE__ */ (0, import_react6.createElement)("strong", null, t("newDeckCreatedTitle")), /* @__PURE__ */ (0, import_react6.createElement)("span", { title: newDeckCreated.path }, newDeckCreated.relativePath)), /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-primary-button", onClick: () => {
          void openCreatedNewDeck();
        } }, t("openCreatedDeck"))),
        /* @__PURE__ */ (0, import_react6.createElement)("div", { className: `mp-agent-window-body${newDeckWorksheet ? " is-worksheet" : ""}`, "data-worksheet": newDeckWorksheet ? "true" : void 0 }, newDeckWorksheet && /* @__PURE__ */ (0, import_react6.createElement)("section", { className: "mp-worksheet-pdf-pane", "aria-label": t("worksheetPreview") }, /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-worksheet-pdf-head" }, /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-worksheet-pdf-badge", "aria-hidden": "true" }, "PDF"), /* @__PURE__ */ (0, import_react6.createElement)("strong", { className: "mp-worksheet-pdf-title" }, t("worksheetPreview")), /* @__PURE__ */ (0, import_react6.createElement)("span", { className: "mp-worksheet-pdf-name", title: newDeckWorksheet.path }, newDeckWorksheet.name)), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-worksheet-pdf-hint" }, t("worksheetPreviewHint")), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-worksheet-pdf-stage" }, /* @__PURE__ */ (0, import_react6.createElement)(
          "iframe",
          {
            key: `${newDeckWorksheet.path}:${newDeckWorksheet.mtimeMs}:${newDeckWorksheet.size}`,
            className: "mp-worksheet-pdf-frame",
            src: worksheetPreviewUrl(newDeckWorksheet),
            title: t("worksheetPreview")
          }
        ))), /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-agent-window-chat", "aria-label": t("newDeckTitle") }, nativeChat ? newDeckAgent.reference ? /* @__PURE__ */ (0, import_react6.createElement)(SessionProvider, { session: newDeckAgent.reference }, renderSlot("marp-preview.newdeck-chat", {})) : /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-agent-window-starting", role: "status" }, newDeckAgent.error ? /* @__PURE__ */ (0, import_react6.createElement)(import_react6.Fragment, null, /* @__PURE__ */ (0, import_react6.createElement)(AlertIcon, { size: 17 }), /* @__PURE__ */ (0, import_react6.createElement)("span", null, t("newDeckAgentStartFailed", { message: newDeckAgent.error })), /* @__PURE__ */ (0, import_react6.createElement)("button", { type: "button", className: "mp-quiet-button", onClick: newDeckAgent.retry }, t("retry"))) : /* @__PURE__ */ (0, import_react6.createElement)(import_react6.Fragment, null, /* @__PURE__ */ (0, import_react6.createElement)(Spin, null), /* @__PURE__ */ (0, import_react6.createElement)("span", null, newDeckAgent.state === "starting" ? t("startingDeckAgent") : newDeckAgent.state === "warming" ? t("agentWarming") : t("loadingAgent")))) : /* @__PURE__ */ (0, import_react6.createElement)("div", { className: "mp-agent-window-starting" }, /* @__PURE__ */ (0, import_react6.createElement)("span", null, t("newDeckAgentUnavailable")))))
      ), githubOpen && /* @__PURE__ */ (0, import_react6.createElement)(
        "div",
        {
          className: "mp-overlay mp-github-overlay",
          ref: githubOverlayRef,
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) closeGithubDialog();
          }
        },
        /* @__PURE__ */ (0, import_react6.createElement)(
          GithubSyncDialog,
          {
            t,
            onClose: closeGithubDialog,
            workspaceId: deck?.workspaceId ?? projectFiles.workspace?.id ?? null,
            beforeSync: async () => await saveNowRef.current?.() !== false
          }
        )
      ));
    }
    function MarpPanelIcon({ size = 16 }) {
      return /* @__PURE__ */ (0, import_react6.createElement)("span", { style: { display: "inline-grid", placeItems: "center", width: size, height: size } }, /* @__PURE__ */ (0, import_react6.createElement)(MarpGlyph, { size }));
    }
    var inject = ["slots", "locale", "sessions", "remote", "remote.session", "remote.agentPresets", "modelDirectories", "conversation", "uiWorkspace"];
    function apply(ctx) {
      ctx.effect(
        () => ctx.locale.register(NS, { en, zh }),
        "marp-live-preview: dictionaries"
      );
      const t = ctx.locale.bind(NS);
      const conversationInjected = {
        openWorkspace: (workspaceId, adopt) => ctx.uiWorkspace.openWorkspace(workspaceId, adopt)
      };
      ctx.effect(() => ctx.slots.inject("main", () => ctx.slots.register({
        name: "main",
        key: PANEL_ID,
        children: {
          "marp-preview.chat": { kind: "single", scope: "session", inject: conversationInjected },
          "marp-preview.newdeck-chat": { kind: "single", scope: "session", inject: conversationInjected }
        },
        inject: () => ({ t, chatServices: () => ctx })
      }, MarpPanel)), "marp-live-preview: main panel");
      ctx.effect(() => ctx.slots.inject("marp-preview.chat", () => ctx.slots.register({
        name: "marp-preview.chat"
      }, DeckConversationHost)), "marp-live-preview: embedded deck chat");
      ctx.effect(() => ctx.slots.inject("marp-preview.newdeck-chat", () => ctx.slots.register({
        name: "marp-preview.newdeck-chat"
      }, NewDeckConversationHost)), "marp-live-preview: new deck chat");
      ctx.effect(() => ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
        name: "sidebar.panellist",
        id: PANEL_ID,
        order: 12,
        label: () => t("sidebarTitle")
      }, MarpPanelIcon)), "marp-live-preview: sidebar entry");
    }

    return module.exports;
  },
});
