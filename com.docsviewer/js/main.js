/*
  Docs Viewer — panel logic (vanilla ES2017, no dependencies).

  Pipeline, zoom model and design constraints are documented in
  docs/ARCHITECTURE.md and docs/adr/. JS baseline is Chromium 76 (CEP 10):
  no optional chaining, no nullish coalescing.
*/
(function () {
  'use strict';

  // ---------------------------------------------------------------- constants

  var STORAGE_PREFIX = 'docsviewer.';
  var RECENTS_MAX = 10;

  var ZOOM_MIN = 0.25;         // 25 %
  var ZOOM_MAX = 3;            // 300 %
  var ZOOM_STEP = 0.25;        // exact in binary, no float drift
  var ZOOM_DEFAULT = 1;       // 100 %

  var GOOGLE_DOCS_HOST = 'docs.google.com';
  // .../document|spreadsheets|presentation|drawings/d/<id>/edit|view|copy[/]
  var GOOGLE_DOCS_PATH = /^\/(?:document|spreadsheets|presentation|drawings)\/d\/[^/]+\/(edit|view|copy)\/?$/;

  // ------------------------------------------------------------------ DOM refs

  var input = document.getElementById('address');
  var btnGo = document.getElementById('btn-go');
  var btnRecents = document.getElementById('btn-recents');
  var recentsBox = document.getElementById('recents');
  var btnBack = document.getElementById('btn-back');
  var btnForward = document.getElementById('btn-forward');
  var btnReload = document.getElementById('btn-reload');
  var btnZoomOut = document.getElementById('btn-zoom-out');
  var btnZoomLabel = document.getElementById('btn-zoom-label');
  var btnZoomIn = document.getElementById('btn-zoom-in');
  var btnExternal = document.getElementById('btn-external');
  var notice = document.getElementById('notice');
  var viewport = document.getElementById('viewport');
  var emptyState = document.getElementById('empty');
  var zoomer = document.getElementById('zoomer');
  var view = document.getElementById('view');

  // --------------------------------------------------------------------- state

  var currentUrl = null;   // URL actually loaded into the iframe (post-transform)
  var noticeTimer = null;
  var zoom = ZOOM_DEFAULT;

  // ---------------------------------------------------------- localStorage (optional)

  function store(key, value) {
    try { window.localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value)); } catch (e) { /* SPEC §4 */ }
  }

  function recall(key, fallback) {
    try {
      var raw = window.localStorage.getItem(STORAGE_PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) { return fallback; }
  }

  // ------------------------------------------------------------------- notices

  function showNotice(message, sticky) {
    notice.textContent = message;
    notice.classList.remove('hidden');
    if (noticeTimer) { clearTimeout(noticeTimer); noticeTimer = null; }
    if (!sticky) {
      noticeTimer = setTimeout(function () { notice.classList.add('hidden'); }, 4000);
    }
  }

  function hideNotice() {
    if (noticeTimer) { clearTimeout(noticeTimer); noticeTimer = null; }
    notice.classList.add('hidden');
  }

  // ------------------------------------------------------------- URL pipeline

  /*
    Returns a normalized absolute https/http URL, or null when the input is
    empty or uses a disallowed scheme (SPEC §3.1).
  */
  function normalizeUrl(raw) {
    var text = String(raw || '').trim();
    if (!text) { return null; }
    if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) { text = 'https://' + text; }
    var url = null;
    try { url = new URL(text); } catch (e) { return null; }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') { return null; }
    return url;
  }

  /*
    Google Docs /edit|/view|/copy URLs refuse framing; /preview is the
    embeddable read-only form (ADR-0002). Query (incl. resourcekey) is kept.
    Takes a URL object, mutates pathname, returns href.
  */
  function transformUrl(url) {
    if (url.hostname === GOOGLE_DOCS_HOST && GOOGLE_DOCS_PATH.test(url.pathname)) {
      url.pathname = url.pathname.replace(/\/(edit|view|copy)\/?$/, '/preview');
    }
    return url.href;
  }

  // -------------------------------------------------------------------- loading

  function showEmpty(empty) {
    emptyState.classList.toggle('hidden', !empty);
    zoomer.classList.toggle('hidden', empty);
  }

  /*
    The empty state can be restored by history.back() past the first loaded
    document: the iframe then holds about:blank (same-origin, inspectable).
    Real cross-origin loads (or refused frames -> CEF error pages) yield a
    null contentDocument and/or throw on window.location access, which means
    "content is there" (ADR-0002).
  */
  function syncEmptyState() {
    var blank = !currentUrl;
    if (currentUrl) {
      try {
        var doc = view.contentDocument;
        if (doc && doc.location) {
          var href = doc.location.href;
          blank = (href === 'about:blank' || href === '' || href === 'about:srcdoc');
        } else {
          try {
            var winHref = view.contentWindow.location.href;   // SecurityError when cross-origin
            blank = (winHref === 'about:blank' || winHref === '');
          } catch (crossOrigin) {
            blank = false;                                    // cross-origin: real content
          }
        }
      } catch (e) {
        blank = false;
      }
    }
    showEmpty(blank);
  }

  function load(rawUrl) {
    var url = normalizeUrl(rawUrl);
    if (!url) {
      showNotice('Only http(s) links can be opened here.');
      return;
    }
    currentUrl = transformUrl(url);
    input.value = currentUrl;
    view.src = currentUrl;
    showEmpty(false);
    hideNotice();
    addRecent(currentUrl);
    store('lastUrl', currentUrl);
  }

  function goFromInput() {
    var text = input.value.trim();
    if (!text) { return; }
    load(text);
  }

  function reload() {
    if (currentUrl) { view.src = currentUrl; }
  }

  // ---------------------------------------------------------------------- zoom

  function setZoom(value, save) {
    zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(value / ZOOM_STEP) * ZOOM_STEP));
    var root = document.documentElement.style;
    root.setProperty('--zoom', String(zoom));
    // Panel-sized box when zoomed in (no reflow, text grows); counter-widened
    // box when zoomed out so the document reflows wider (ADR-0003).
    root.setProperty('--zoom-fit', String(1 / Math.min(zoom, 1)));
    btnZoomLabel.textContent = Math.round(zoom * 100) + '%';
    if (save !== false) { store('zoom', zoom); }
  }

  function zoomIn()  { setZoom(zoom + ZOOM_STEP); }
  function zoomOut() { setZoom(zoom - ZOOM_STEP); }
  function zoomReset() { setZoom(ZOOM_DEFAULT); }

  // ------------------------------------------------------------------- recents

  function getRecents() {
    var list = recall('recents', []);
    return Array.isArray(list) ? list : [];
  }

  function addRecent(url) {
    var list = getRecents().filter(function (item) { return item !== url; });
    list.unshift(url);
    if (list.length > RECENTS_MAX) { list.length = RECENTS_MAX; }
    store('recents', list);
  }

  function closeRecents() {
    recentsBox.classList.add('hidden');
    btnRecents.setAttribute('aria-expanded', 'false');
  }

  function openRecents() {
    var list = getRecents();
    recentsBox.textContent = '';

    if (!list.length) {
      var emptyNote = document.createElement('div');
      emptyNote.className = 'empty-note';
      emptyNote.textContent = 'No recent links yet.';
      recentsBox.appendChild(emptyNote);
    } else {
      list.forEach(function (url) {
        var item = document.createElement('div');
        item.className = 'item';
        item.setAttribute('role', 'option');
        item.textContent = url;
        item.addEventListener('click', function () {
          closeRecents();
          load(url);
        });
        recentsBox.appendChild(item);
      });
    }

    // Position under the address row (position:fixed, SPEC §3.6)
    var rect = input.getBoundingClientRect();
    var rowRect = input.parentElement.getBoundingClientRect();
    recentsBox.style.left = rect.left + 'px';
    recentsBox.style.top = (rowRect.bottom + 4) + 'px';
    recentsBox.style.width = (rowRect.width - 12) + 'px';

    recentsBox.classList.remove('hidden');
    btnRecents.setAttribute('aria-expanded', 'true');
  }

  // -------------------------------------------------------------- open in browser

  function openInBrowser() {
    if (!currentUrl) {
      showNotice('Open a link first.');
      return;
    }
    if (window.cep && window.cep.util && typeof window.cep.util.openURLInDefaultBrowser === 'function') {
      window.cep.util.openURLInDefaultBrowser(currentUrl);
    } else {
      showNotice('This host does not support opening external browsers.');
    }
  }

  // ------------------------------------------------------------------- theming

  function clamp255(value) { return Math.max(0, Math.min(255, Math.round(value))); }

  function cssColor(color) {
    return 'rgb(' + clamp255(color.red) + ',' + clamp255(color.green) + ',' + clamp255(color.blue) + ')';
  }

  /* Dark-mode-aware lighten/darken toward the panel background (SPEC §3.7). */
  function shiftColor(color, dark, amount) {
    var target = dark ? 255 : 0;
    var mix = function (channel) { return channel + (target - channel) * amount; };
    return 'rgb(' + clamp255(mix(color.red)) + ',' + clamp255(mix(color.green)) + ',' + clamp255(mix(color.blue)) + ')';
  }

  function luminance(color) {
    return (0.299 * color.red + 0.587 * color.green + 0.114 * color.blue) / 255;
  }

  /* appSkinInfo panel colors may arrive as a plain RGBColor or wrapped in a
     UIColor ({type, color}); accept both (SPEC §3.7). */
  function toRgb(value) {
    if (!value) { return null; }
    var c = (typeof value.red === 'number') ? value : value.color;
    return (c && typeof c.red === 'number') ? c : null;
  }

  function applyHostTheme() {
    try {
      if (typeof CSInterface !== 'function') { return; }
      var skin = new CSInterface().getHostEnvironment().appSkinInfo;
      if (!skin) { return; }
      var panel = toRgb(skin.panelBackgroundColorSRGB) || toRgb(skin.panelBackgroundColor);
      if (!panel) { return; }

      var dark = luminance(panel) < 0.5;
      var root = document.documentElement.style;

      root.setProperty('--bg', cssColor(panel));
      root.setProperty('--bg-toolbar', shiftColor(panel, dark, dark ? 0.07 : 0.04));
      root.setProperty('--bg-input', shiftColor(panel, dark, dark ? -0.06 : 0.08));
      root.setProperty('--fg', dark ? '#d0d0d0' : '#2b2b2b');
      root.setProperty('--fg-dim', dark ? '#8f8f8f' : '#6e6e6e');
      root.setProperty('--border', dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.18)');
    } catch (e) { /* defaults already dark */ }
  }

  // ------------------------------------------------------------------ keyboard

  function onKeyDown(event) {
    if (!event.ctrlKey) { return; }
    if (event.key === '=' || event.key === '+') { event.preventDefault(); zoomIn(); }
    else if (event.key === '-' || event.key === '_') { event.preventDefault(); zoomOut(); }
    else if (event.key === '0') { event.preventDefault(); zoomReset(); }
  }

  // ------------------------------------------------------------------ wire up

  function init() {
    setZoom(recall('zoom', ZOOM_DEFAULT));
    applyHostTheme();
    showEmpty(true);

    btnGo.addEventListener('click', goFromInput);
    btnRecents.addEventListener('click', function () {
      if (recentsBox.classList.contains('hidden')) { openRecents(); } else { closeRecents(); }
    });
    btnBack.addEventListener('click', function () { window.history.back(); });
    btnForward.addEventListener('click', function () { window.history.forward(); });
    btnReload.addEventListener('click', reload);
    btnZoomIn.addEventListener('click', zoomIn);
    btnZoomOut.addEventListener('click', zoomOut);
    btnZoomLabel.addEventListener('click', zoomReset);
    btnExternal.addEventListener('click', openInBrowser);

    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') { event.preventDefault(); goFromInput(); }
      else if (event.key === 'Escape') { closeRecents(); }
    });

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', function (event) {
      if (!recentsBox.contains(event.target) && event.target !== btnRecents) { closeRecents(); }
    }, true);
    window.addEventListener('resize', closeRecents);

    view.addEventListener('load', syncEmptyState);

    // Re-apply host palette when Premiere's appearance changes live (N3)
    try {
      var cs = new CSInterface();
      cs.addEventListener(CSInterface.THEME_COLOR_CHANGED_EVENT, applyHostTheme);
    } catch (e) { /* event unavailable in this host */ }

    var lastUrl = recall('lastUrl', null);
    if (lastUrl) { load(lastUrl); }
  }

  init();
})();
