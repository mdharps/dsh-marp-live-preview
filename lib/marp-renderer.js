import { Marp } from '@marp-team/marp-core'
import { IncrementalMarp } from './incremental-engine.js'
import { allowsRawHtml } from '../shared/slides.js'

/**
 * KaTeX fonts are served by the plugin, so formulas render without requesting
 * anything from a CDN. The class is reusable and keeps Marp Core's parsed
 * themes and packed CSS warm between debounced renders. IncrementalMarp is
 * pinned to Marp Core 4.4.0's token/CSS internals; see
 * `lib/incremental-engine.js` before upgrading that dependency.
 */
const marp = new IncrementalMarp({
  math: {
    lib: 'katex',
    katexFontPath: '/api/marp-preview/katex-fonts/',
  },
  emoji: {
    shortcode: true,
    unicode: false,
  },
  minifyCSS: true,
})

let rawHtmlMarp
/**
 * Raw HTML is opt-in per deck (`html: true`), matching the project's policy
 * for embedded activities. Keep it on a separate engine so other decks retain
 * Marp Core's safe allowlist.
 */
function rawHtmlEngine() {
  rawHtmlMarp ??= new IncrementalMarp({
    math: {
      lib: 'katex',
      katexFontPath: '/api/marp-preview/katex-fonts/',
    },
    emoji: {
      shortcode: true,
      unicode: false,
    },
    minifyCSS: true,
    html: true,
  })
  return rawHtmlMarp
}

const PREVIEW_CSS = `
html, body {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  background: var(--mp-frame-bg, transparent);
}
html {
  color-scheme: light;
  overflow: hidden;
}
body {
  overflow: hidden;
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
}
.marpit {
  display: flex;
  flex-direction: row;
  flex-wrap: nowrap;
  align-items: center;
  gap: 18px;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 16px calc((100vw - var(--mp-slide-w, 700px)) / 2);
  overflow-x: auto;
  overflow-y: hidden;
  overscroll-behavior: none;
  scroll-behavior: auto;
  scrollbar-width: none;
  -ms-overflow-style: none;
  touch-action: pan-x;
}
.marpit::-webkit-scrollbar {
  display: none;
  width: 0;
  height: 0;
}
.marp-slide-shell {
  display: block;
  position: relative;
  flex: 0 0 auto;
  width: calc(var(--mp-slide-w, 700px) * 0.56);
  overflow: hidden;
  border-radius: 8px;
  opacity: 0.58;
  filter: saturate(0.72);
  box-shadow:
    0 0 0 1px color-mix(in srgb, var(--mp-border, currentColor) 65%, transparent),
    0 12px 34px color-mix(in srgb, var(--mp-border, currentColor) 20%, transparent);
  cursor: pointer;
  transition:
    width 260ms cubic-bezier(0.33, 1, 0.68, 1),
    opacity 200ms cubic-bezier(0.33, 1, 0.68, 1),
    filter 220ms cubic-bezier(0.33, 1, 0.68, 1),
    box-shadow 240ms cubic-bezier(0.33, 1, 0.68, 1);
}
.marp-slide-shell.is-active {
  width: var(--mp-slide-w, 700px);
  opacity: 1;
  filter: none;
  box-shadow: 0 0 0 2px var(--mp-accent, currentColor);
}
div.marpit > svg[data-marpit-svg],
div.marpit > .marp-slide-shell > svg[data-marpit-svg] {
  display: block;
  width: 100%;
  height: auto;
}
.marp-slide-shell > svg[data-marpit-svg] {
  display: block;
  width: 100%;
  height: auto;
}
@media (max-width: 640px) { .marpit { padding-block: 8px; } }
@media (prefers-reduced-motion: reduce) {
  .marp-slide-shell {
    transition: none;
  }
}
`

/**
 * Runs in the srcdoc frame before its body paints. The host page and the
 * preview are separate documents, so the iframe's default canvas would stay
 * white in a dark DSH window until the configure message arrived. Reading the
 * parent's theme here avoids that flash; the live configure message keeps the
 * frame background in sync when the user changes theme later.
 */
const PREVIEW_THEME_BOOT = `
(function () {
  'use strict';
  try {
    var parentWindow = window.parent;
    if (!parentWindow || parentWindow === window) return;
    var parentDocument = parentWindow.document;
    var body = parentDocument.body;
    var root = parentDocument.documentElement;
    var dark = body.hasAttribute('data-ds-dark-theme') || body.classList.contains('dark')
      || root.classList.contains('dark') || root.getAttribute('data-theme') === 'dark'
      || root.getAttribute('data-color-scheme') === 'dark';
    if (!dark) return;
    var background = '';
    var frameElement = window.frameElement;
    var stage = frameElement && frameElement.closest ? frameElement.closest('.mp-preview-stage') : null;
    if (stage) background = parentWindow.getComputedStyle(stage).backgroundColor;
    if (!background || background === 'rgba(0, 0, 0, 0)') {
      background = parentWindow.getComputedStyle(body).getPropertyValue('--dsw-alias-bg-base').trim();
    }
    document.documentElement.style.colorScheme = 'dark';
    if (background) document.documentElement.style.setProperty('--mp-frame-bg', background);
  } catch (error) {}
})();
`

/**
 * The preview frame owns slide wrapping, scrolling, and the tiny parent
 * protocol. All messages are tagged so unrelated postMessage traffic is ignored.
 */
const PREVIEW_SCRIPT = String.raw`
(function () {
  'use strict';

  var SOURCE = 'dsh-marp-live-preview-frame';
  var root = document.querySelector('.marpit');
  if (!root) return;
  var deckStyle = document.querySelector('style[data-marp-deck-css]');

  var svgs = Array.prototype.slice.call(root.children).filter(function (child) {
    return child.tagName && child.tagName.toLowerCase() === 'svg';
  });
  var shells = svgs.map(function (svg, index) {
    var shell = document.createElement('div');
    shell.className = 'marp-slide-shell';
    shell.setAttribute('data-slide-index', String(index));
    // Reference the slide index for click-to-edit routing. Marp's generated
    // selectors stay untouched; the iframe's presentation CSS below restores
    // their intended cascade despite the wrapper used for scrolling.
    root.insertBefore(shell, svg);
    shell.appendChild(svg);
    return shell;
  });

  var activeIndex = -1;
  var syncedByParent = false;
  var settleTimer = 0;
  var settleFrame = 0;
  var settling = false;
  var settleToken = 0;
  var fitQueued = false;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clampIndex(index) {
    var numeric = Number(index);
    if (!Number.isFinite(numeric)) return 0;
    return Math.max(0, Math.min(shells.length - 1, Math.trunc(numeric)));
  }

  function setActive(index) {
    activeIndex = clampIndex(index);
    for (var i = 0; i < shells.length; i += 1) {
      shells[i].classList.toggle('is-active', i === activeIndex);
      if (i === activeIndex) shells[i].setAttribute('data-marp-active', 'true');
      else shells[i].removeAttribute('data-marp-active');
    }
  }

  // The target is derived from the final active geometry. Reading
  // getBoundingClientRect() while the CSS width transition is running would
  // return an in-between width and leave the promoted slide off-centre.
  function finalScrollTarget(index) {
    var rootStyle = window.getComputedStyle(root);
    var width = parseFloat(rootStyle.getPropertyValue('--mp-slide-w')) || 700;
    var mini = width * 0.56;
    var gap = parseFloat(rootStyle.columnGap || rootStyle.gap) || 18;
    var padding = (root.clientWidth - width) / 2;
    var center = padding + index * (mini + gap) + width / 2;
    var max = Math.max(0, root.scrollWidth - root.clientWidth);
    return Math.max(0, Math.min(max, center - root.clientWidth / 2));
  }

  function cancelSettleAnimation() {
    if (settleFrame) {
      window.cancelAnimationFrame(settleFrame);
      settleFrame = 0;
    }
    if (settling) {
      settling = false;
      settleToken += 1;
    }
  }

  function cancelSettle() {
    window.clearTimeout(settleTimer);
    settleTimer = 0;
    cancelSettleAnimation();
  }

  // Soft, cancellable recentre. The CSS width transition and this tween use
  // the same ease-out family so the promoted slide grows around the viewport
  // centre instead of jumping sideways and then gliding back.
  function animateCenter(index) {
    var shell = shells[index];
    if (!shell) return;
    if (reduceMotion) {
      centerSlide(index, false);
      return;
    }
    var start = root.scrollLeft;
    var target = finalScrollTarget(index);
    var delta = target - start;
    cancelSettleAnimation();
    if (Math.abs(delta) < 0.5) {
      root.scrollLeft = target;
      return;
    }
    settling = true;
    var token = ++settleToken;
    var startedAt = window.performance.now();
    var duration = Math.max(240, Math.min(420, 160 + Math.abs(delta) * 0.8));
    function step(now) {
      if (token !== settleToken || !settling) return;
      var progress = Math.max(0, Math.min(1, (now - startedAt) / duration));
      var eased = 1 - Math.pow(1 - progress, 3);
      root.scrollLeft = start + delta * eased;
      if (progress < 1) {
        settleFrame = window.requestAnimationFrame(step);
        return;
      }
      settleFrame = 0;
      root.scrollLeft = finalScrollTarget(index);
      settling = false;
      settleToken += 1;
    }
    settleFrame = window.requestAnimationFrame(step);
  }

  function centerSlide(index, smooth) {
    var shell = shells[index];
    if (!shell) return;
    if (smooth && !reduceMotion) {
      animateCenter(index);
      return;
    }
    root.scrollLeft = finalScrollTarget(index);
  }

  function fitActive() {
    fitQueued = false;
    var rootStyle = window.getComputedStyle(root);
    var verticalPadding = parseFloat(rootStyle.paddingTop || '0') + parseFloat(rootStyle.paddingBottom || '0');
    var availableWidth = root.clientWidth - 32;
    var availableHeight = root.clientHeight - verticalPadding;
    if (availableWidth <= 0 || availableHeight <= 0) return;
    var shell = shells[activeIndex >= 0 ? activeIndex : 0];
    if (!shell) return;
    var svg = shell.querySelector('svg');
    var viewBox = svg && svg.viewBox && svg.viewBox.baseVal;
    var ratio = viewBox && viewBox.width > 0 && viewBox.height > 0 ? viewBox.width / viewBox.height : 16 / 9;
    var width = Math.min(availableWidth, availableHeight * ratio, 1280);
    // A resize/refit wins over an in-flight glide: stop the tween, apply the
    // fitted width and recentre instantly. Pending idle timers are left alone
    // so a wheel gesture that is still settling can finish after the refit.
    cancelSettleAnimation();
    root.style.setProperty('--mp-slide-w', Math.floor(width) + 'px');
    if (activeIndex >= 0) centerSlide(activeIndex, false);
  }
  function queueFit() {
    if (fitQueued) return;
    fitQueued = true;
    window.requestAnimationFrame(fitActive);
  }
  window.addEventListener('resize', queueFit);
  if (window.ResizeObserver) new ResizeObserver(queueFit).observe(root);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(queueFit).catch(function () {});

  function visibleShare(shell, viewport) {
    var rect = shell.getBoundingClientRect();
    var width = Math.max(0, Math.min(rect.right, viewport.right) - Math.max(rect.left, viewport.left));
    var height = Math.max(0, Math.min(rect.bottom, viewport.bottom) - Math.max(rect.top, viewport.top));
    return {
      share: (width * height) / Math.max(1, rect.width * rect.height),
      distance: Math.abs((rect.left + rect.width / 2) - (viewport.left + viewport.width / 2)),
    };
  }

  function bestVisibleIndex() {
    var viewport = root.getBoundingClientRect();
    var best = activeIndex >= 0 ? activeIndex : 0;
    var bestShare = -1;
    var bestDistance = Infinity;
    for (var i = 0; i < shells.length; i += 1) {
      var seen = visibleShare(shells[i], viewport);
      if (seen.share > bestShare + 0.001 || (Math.abs(seen.share - bestShare) <= 0.001 && seen.distance < bestDistance)) {
        best = i;
        bestShare = seen.share;
        bestDistance = seen.distance;
      }
    }
    return best;
  }

  function settleAfterScroll() {
    settleTimer = 0;
    if (!syncedByParent || settling) return;
    var best = bestVisibleIndex();
    if (best !== activeIndex) {
      setActive(best);
      animateCenter(best);
      window.parent.postMessage({ source: SOURCE, type: 'navigate', index: best }, '*');
    } else if (Math.abs(root.scrollLeft - finalScrollTarget(best)) > 0.75) {
      animateCenter(best);
    }
  }

  function scheduleSettle() {
    if (!syncedByParent) return;
    // Scroll events fired by our own tween must not restart the idle timer.
    if (settling) return;
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(settleAfterScroll, 110);
  }
  root.addEventListener('scroll', scheduleSettle, { passive: true });

  // A two-finger trackpad scroll is usually a vertical wheel stream. Translate
  // either axis into horizontal carousel movement so the gesture always works;
  // never let it escape into page/browser back-navigation. The OS momentum is
  // kept verbatim; settleAfterScroll supplies the soft final recentre.
  root.addEventListener('wheel', function (event) {
    if (event.ctrlKey) return;
    var delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (!delta) return;
    if (event.deltaMode === 1) delta *= 20;
    else if (event.deltaMode === 2) delta *= root.clientWidth;
    event.preventDefault();
    // Direct manipulation wins: cancel any settle tween/timer, apply the
    // gesture verbatim, then restart the short idle window.
    cancelSettle();
    root.scrollLeft += delta;
    scheduleSettle();
  }, { passive: false });

  // A new pointer/touch/key gesture also takes ownership. Re-arm the idle
  // timer so a click that does not start a scroll still recentres the slide.
  function interruptSettle() {
    cancelSettle();
    scheduleSettle();
  }
  root.addEventListener('pointerdown', interruptSettle, { passive: true });
  root.addEventListener('touchstart', interruptSettle, { passive: true });
  window.addEventListener('keydown', function (event) {
    if (!event.key || !/^(Arrow|Page|Home|End| |Spacebar$)/.test(event.key)) return;
    interruptSettle();
  }, true);

  function scrollToSlide(index, smooth) {
    if (shells.length === 0) return;
    var safeIndex = clampIndex(index);
    cancelSettle();
    setActive(safeIndex);
    centerSlide(safeIndex, smooth !== false);
    window.parent.postMessage({ source: SOURCE, type: 'active-confirmed', index: safeIndex }, '*');
  }

  function requestParentSync(event) {
    if (event || syncedByParent) return;
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ source: SOURCE, type: 'needs-sync' }, '*');
      }
    } catch (e) {
      // A frame being torn down has no parent to notify.
    }
  }

  function applyPreviewPatch(patch) {
    if (!patch || !Array.isArray(patch.changedSlides)) return { ok: false, reason: 'invalid-patch' };
    var css = typeof patch.css === 'string' ? patch.css : null;
    if (css !== null && !deckStyle) return { ok: false, reason: 'missing-deck-style' };

    // Validate and parse everything before touching the live DOM. The parent
    // falls back to a full staged-iframe load when a patch reports ok:false.
    var seen = Object.create(null);
    var replacements = [];
    for (var i = 0; i < patch.changedSlides.length; i += 1) {
      var item = patch.changedSlides[i];
      var index = Number(item && item.index);
      if (!Number.isInteger(index) || index < 0 || index >= shells.length) {
        return { ok: false, reason: 'invalid-index' };
      }
      if (seen[index]) return { ok: false, reason: 'duplicate-index' };
      seen[index] = true;
      if (typeof item.svg !== 'string' || item.svg.trim() === '') return { ok: false, reason: 'invalid-svg' };
      var template = document.createElement('template');
      template.innerHTML = item.svg;
      var next = template.content.firstElementChild;
      if (!next || next.tagName.toLowerCase() !== 'svg' || !next.hasAttribute('data-marpit-svg')) {
        return { ok: false, reason: 'invalid-svg' };
      }
      replacements.push({ shell: shells[index], next: next });
    }

    if (css !== null) deckStyle.textContent = css;
    for (var j = 0; j < replacements.length; j += 1) {
      var shell = replacements[j].shell;
      var previous = shell.querySelector('svg');
      if (!previous) return { ok: false, reason: 'missing-slide' };
      shell.replaceChild(replacements[j].next, previous);
    }
    // Shell nodes (active class, data-slide-index, click routing) stay put;
    // only their SVG contents change. Re-fit immediately so a changed active
    // slide or stylesheet settles at the right size/scroll position.
    fitActive();
    queueFit();
    return { ok: true };
  }

  window.addEventListener('message', function (event) {
    // srcdoc frames have an opaque serialized origin ("null"), so compare
    // the sending window rather than event.origin with window.location.origin.
    if (event.source !== window.parent) return;
    var data = event.data;
    if (!data || data.source !== 'dsh-marp-live-preview') return;

    if (data.type === 'configure') {
      if (typeof data.accent === 'string') document.documentElement.style.setProperty('--mp-accent', data.accent);
      if (typeof data.border === 'string') document.documentElement.style.setProperty('--mp-border', data.border);
      if (data.colorScheme === 'light') {
        document.documentElement.style.colorScheme = 'light';
        document.documentElement.style.removeProperty('--mp-frame-bg');
      } else if (data.colorScheme === 'dark') {
        document.documentElement.style.colorScheme = 'dark';
        if (typeof data.background === 'string' && data.background) {
          document.documentElement.style.setProperty('--mp-frame-bg', data.background);
        }
      }
      return;
    }

    if (data.type === 'scroll' || data.type === 'sync') {
      syncedByParent = true;
      scrollToSlide(data.index, data.smooth !== false);
      return;
    }

    if (data.type === 'active') {
      setActive(data.index);
    }

    if (data.type === 'patch') {
      var outcome;
      try {
        outcome = applyPreviewPatch(data.patch);
      } catch (error) {
        outcome = { ok: false, reason: 'patch-exception' };
      }
      window.parent.postMessage({
        source: SOURCE,
        type: 'patched',
        patchId: data.patchId,
        ok: outcome.ok,
        reason: outcome.ok ? undefined : outcome.reason,
      }, '*');
      return;
    }
  });

  document.addEventListener('click', function (event) {
    var target = event.target;
    if (!target || !target.closest) return;
    if (target.closest('a, button, input, select, textarea, summary, label, video, audio')) return;
    var shell = target.closest('.marp-slide-shell');
    if (!shell) return;
    window.parent.postMessage({
      source: SOURCE,
      type: 'edit',
      index: Number(shell.getAttribute('data-slide-index')),
    }, '*');
  }, true);

  document.addEventListener('click', function (event) {
    var target = event.target;
    if (!target || !target.closest) return;
    var link = target.closest('a[href^="#"]');
    if (!link) return;
    event.preventDefault();
    var id = link.getAttribute('href').slice(1);
    if (!id) return;
    var destination = document.getElementById(id) || document.getElementsByName(id)[0];
    if (destination && destination.scrollIntoView) destination.scrollIntoView({ block: 'center' });
  }, true);

  document.documentElement.setAttribute('data-marp-preview-ready', 'true');
  requestParentSync();
})();
`

/** @param {string} value */
function escapeAttribute(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
}

/**
 * Marp Core 4.4 writes selectors for `div.marpit > svg > foreignObject >
 * section`. The preview inserts a scroll shell between the SVG and section,
 * so a browser correctly sees `div.marpit > div > svg`, and every deck rule
 * that relies on Marp's direct-child selector disappears. Scope its own CSS
 * to the shell as well, without rewriting any author stylesheet or altering
 * selector case (raw HTML may include SVG foreignObject elements too).
 * Marp Core emits selectors scoped under `.marpit > svg > section`. Our
 * scroll wrapper inserts a div between the visible SVG and `.marpit`, so
 * those selectors stop matching. Scope Marp's generated CSS to our shell
 * while keeping the entire selector (including direct-child `table` rules,
 * classes and pseudo-elements) intact. The wrapper is one-to-one with the
 * slides and is not referenced by any author stylesheet.
 * @param {string} css
 */
export function scopePreviewCss(css) {
  return css.replaceAll(
    'div.marpit > svg > foreignObject > section',
    'div.marpit .marp-slide-shell > svg > foreignObject > section',
  )
}

/**
 * Render one deck through the persistent incremental engine. `previous` is a
 * snapshot produced by an earlier call for the same HTML mode; unlike
 * `buildPreviewDocument`, this can reuse unchanged slide HTML and packed CSS.
 * @param {{content:string, previous?: ({slides?:string[], tokenDigests?:string[], mode?:string}|null)}} input
 */
export function renderForPreview({ content, previous = null }) {
  const mode = allowsRawHtml(content) ? 'raw' : 'safe'
  const engine = mode === 'raw' ? rawHtmlEngine() : marp
  // Never reuse a digest/HTML snapshot made by the other HTML policy engine.
  const compatible = previous && (previous.mode === undefined || previous.mode === mode) ? previous : null
  const rendered = engine.renderIncremental(content, compatible)
  return {
    ...rendered,
    mode,
    scopedCss: scopePreviewCss(rendered.css),
  }
}

/**
 * Compose a complete isolated preview document from already-rendered slide
 * SVGs and scoped deck CSS. The deck `<style>` is marked so an incremental
 * patch message can replace only it, leaving PREVIEW_CSS and slide shells
 * untouched.
 * @param {{slides:string[], scopedCss:string, baseHref:string}} input
 */
export function assemblePreviewDocument({ slides, scopedCss, baseHref }) {
  return {
    html: `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<base href="${escapeAttribute(baseHref)}">
<script>${PREVIEW_THEME_BOOT}</script>
<style data-marp-deck-css>${scopedCss}</style>
<style>${PREVIEW_CSS}</style>
</head>
<body>
<div class="marpit">${slides.join('')}</div>
<script>${PREVIEW_SCRIPT}</script>
</body>
</html>`,
    slideCount: slides.length,
  }
}

/**
 * Compile Marp Markdown to a complete isolated preview document. This is the
 * full-document entry point used by existing callers/tests; it always renders
 * all slides and returns no incremental metadata.
 * @param {{content:string, baseHref:string}} input
 */
export function buildPreviewDocument({ content, baseHref }) {
  const rendered = renderForPreview({ content })
  return assemblePreviewDocument({ slides: rendered.slides, scopedCss: rendered.scopedCss, baseHref })
}

export { Marp }
