export const styles = `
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
`
