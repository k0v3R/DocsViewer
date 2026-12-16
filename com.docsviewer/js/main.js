/*
  Docs Viewer — panel logic (vanilla ES2017, no external dependencies).

  Docs Viewer is a read-only Google Docs viewer: links outside docs.google.com
  are rejected, and every document is loaded exclusively in its /preview
  (read-only) form — the panel never opens an editable URL (ADR-0006).
  Document titles are resolved through Premiere's embedded Node runtime
  (cep_node) and are unavailable outside CEP; the dev-browser fallback is
  "Untitled document". Reading view re-renders the document's HTML export with
  the panel's own stylesheet in a sandboxed same-origin frame (ADR-0008).
  JS baseline is Chromium 74 (CEP 10): no optional chaining, no nullish
  coalescing.
*/
(function () {
  'use strict';

  // ---------------------------------------------------------------- constants

  var STORAGE_PREFIX = 'docsviewer.';
  var RECENTS_MAX = 10;             // unpinned entries kept (pinned are never pruned)
  var TITLE_FALLBACK = 'Untitled document';
  var TITLE_MAX_BYTES = 256 * 1024; // stop reading the preview page after this
  var TITLE_TIMEOUT_MS = 8000;
  var TITLE_REDIRECTS_MAX = 3;

  /* Footer tag button tooltip: keep in sync with the manifest bundle
     version — CI (ci.yml, "Versions are consistent") enforces it. */
  var CURRENT_VERSION = '0.3.3';
  var AUTHOR_URL = 'https://github.com/k0v3R';
  var RELEASES_URL = 'https://github.com/k0v3R/DocsViewer/releases';

  var ZOOM_MIN = 0.25;         // 25 %
  var ZOOM_MAX = 3;            // 300 %
  var ZOOM_STEP = 0.25;        // exact in binary, no float drift
  var ZOOM_DEFAULT = 1;        // 100 %

  // Reader mode (ADR-0008): the exported document is re-rendered with our own
  // stylesheet; only colors, font size and font family change.
  var FONT_MIN = 10;           // reader font size range, px
  var FONT_MAX = 32;
  var FONT_DEFAULT = 12;       // default reading size; one size for all text
                               // (READER_CSS sets font-size: var(--rd-size))
  var LINE_MIN = 1;            // reader line spacing range (Aa popover)
  var LINE_MAX = 3;
  var LINE_STEP = 0.25;
  var LINE_DEFAULT = 1.5;
  // Reader font presets (the data-font buttons in the Aa popover): the
  // whitelist drives validation; rd-<font> maps to the family stacks in
  // READER_CSS below (sans is the implicit default, no class needed).
  var READER_FONTS = { sans: 1, serif: 1, mono: 1 };
  var FAMILY_DEFAULT = 'serif';
  var EXPORT_MAX_BYTES = 4 * 1024 * 1024;
  var EXPORT_TIMEOUT_MS = 15000;
  var READER_THEMES = {
    light: { bg: '#ffffff', fg: '#202124',
             thumb: 'rgba(0,0,0,0.22)', thumbHover: 'rgba(0,0,0,0.34)' },
    sepia: { bg: '#f6efdd', fg: '#5b4636',
             thumb: 'rgba(91,70,54,0.30)', thumbHover: 'rgba(91,70,54,0.45)' },
    dark:  { bg: '#1d1d1d', fg: '#d0d0d0',
             thumb: 'rgba(255,255,255,0.22)', thumbHover: 'rgba(255,255,255,0.34)' }
  };

  var GOOGLE_HOST = 'docs.google.com';
  // /<type>/d/<id> with any suffix (edit/view/preview/copy/none/mobilebasic...);
  // the optional /u/<n>/ segment is the multi-account path Google hands out.
  // The (?!e(?:\/|$)) lookahead rejects the published-doc shape
  // /document/d/e/<token>/pub: its "id" is the literal e, and its /preview
  // form is broken — those links must hit the rejection notice instead.
  var GOOGLE_DOC_RE = /^\/(document|spreadsheets|presentation|drawings)\/(?:u\/\d+\/)?d\/(?!e(?:\/|$))([A-Za-z0-9_-]+)(?:\/|$)/;
  var TYPE_COLORS = {
    document: '#1A73E8',
    spreadsheets: '#0F9D58',
    presentation: '#F4B400',
    drawings: '#EA4335'
  };

  // ------------------------------------------------------------------ DOM refs

  var addressRow = document.getElementById('address-row');
  var input = document.getElementById('address');
  var btnGo = document.getElementById('btn-go');
  var btnClear = document.getElementById('btn-clear');
  var docBar = document.getElementById('doc-bar');
  var docIcon = document.getElementById('doc-icon');
  var docTitle = document.getElementById('doc-title');
  var btnCloseDoc = document.getElementById('btn-close-doc');
  var btnReload = document.getElementById('btn-reload');
  var btnZoomOut = document.getElementById('btn-zoom-out');
  var btnZoomLabel = document.getElementById('btn-zoom-label');
  var btnZoomIn = document.getElementById('btn-zoom-in');
  var btnExternal = document.getElementById('btn-external');
  var notice = document.getElementById('notice');
  var docError = document.getElementById('doc-error');
  var controlsRow = document.getElementById('controls-row');
  var appEl = document.getElementById('app');
  var zoomGroup = document.getElementById('zoom-group');
  var btnFontOut = document.getElementById('btn-font-out');
  var btnFontLabel = document.getElementById('btn-font-label');
  var btnFontIn = document.getElementById('btn-font-in');
  var btnReader = document.getElementById('btn-reader');
  var btnAppearance = document.getElementById('btn-appearance');
  var appearancePop = document.getElementById('appearance-pop');
  var btnRelease = document.getElementById('btn-release');
  var releasePop = document.getElementById('release-pop');
  var btnAuthor = document.getElementById('btn-author');
  var btnReleases = document.getElementById('btn-releases');
  var btnLineDown = document.getElementById('line-down');
  var btnLineUp = document.getElementById('line-up');
  var btnLineValue = document.getElementById('line-value');
  var viewport = document.getElementById('viewport');
  var homePanel = document.getElementById('home');
  var homeHint = document.getElementById('home-hint');
  var docList = document.getElementById('doc-list');
  var zoomer = document.getElementById('zoomer');
  var view = document.getElementById('view');

  // --------------------------------------------------------------------- state

  var currentEntry = null; // the document currently shown (null = start page)
  var noticeTimer = null;
  var zoom = ZOOM_DEFAULT;

  var appearance = normalizeAppearance(recall('appearance', null));
  var readerActive = false;     // reading view is on for the current document
  var readerRequestSeq = 0;     // invalidates stale export fetches
  var readerPrevZoom = ZOOM_DEFAULT; // preview zoom, restored when leaving reader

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

  function forgetLegacyKeys() {
    try {
      window.localStorage.removeItem(STORAGE_PREFIX + 'recents');
      window.localStorage.removeItem(STORAGE_PREFIX + 'lastUrl');
    } catch (e) { /* nothing to clean */ }
  }

  // ------------------------------------------------------------------- notices

  /* Every notice auto-hides after 3 seconds; the sticky flag is the one
     exception — used only by the reader's loading state, which must stay
     up until the view is ready or falls back to the preview. */
  var NOTICE_TIMEOUT_MS = 3000;

  function showNotice(message, sticky, info) {
    notice.textContent = message;
    notice.classList.toggle('notice-info', !!info);
    // Errors announce assertively, info notices politely (SPEC §3.5).
    notice.setAttribute('role', info ? 'status' : 'alert');
    notice.classList.remove('hidden');
    if (noticeTimer) { clearTimeout(noticeTimer); noticeTimer = null; }
    if (!sticky) {
      noticeTimer = setTimeout(function () {
        notice.classList.add('hidden');
        noticeTimer = null;
      }, NOTICE_TIMEOUT_MS);
    }
  }

  function hideNotice() {
    if (noticeTimer) { clearTimeout(noticeTimer); noticeTimer = null; }
    notice.classList.add('hidden');
  }

  /* Not-shared-publicly interstitial: an opaque panel over the viewer area —
     it covers the sign-in page Google serves for a private document (the
     panel cannot log in, so the form must never be shown). */
  function showDocError() {
    docError.classList.remove('hidden');
  }

  function hideDocError() {
    docError.classList.add('hidden');
  }

  // ------------------------------------------------------------- docs store

  /* Own-property lookup: READER_THEMES['constructor'] must never resolve. */
  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  /*
    Entries: { id, type, title, url, pinned, openedAt }. Canonical order:
    pinned first, then most recently opened; unpinned entries are capped at
    RECENTS_MAX, pinned entries stay forever (ADR-0006). normalizeDocs() is
    applied on every read AND write: it re-derives every URL through
    parseGoogleDoc() and drops invalid entries, so a hand-edited docs store
    cannot smuggle a non-canonical (e.g. editable) URL into the panel
    (SECURITY.md, "Local state injection").
  */
  function sortDocs(list) {
    return list.slice().sort(function (a, b) {
      if (a.pinned !== b.pinned) { return a.pinned ? -1 : 1; }
      return (b.openedAt || 0) - (a.openedAt || 0);
    });
  }

  function normalizeDocs(list) {
    if (!Array.isArray(list)) { return []; }
    var seen = {};
    var valid = [];
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      if (!d || typeof d !== 'object') { continue; }
      var parsed = parseGoogleDoc(d.url);
      if (!parsed || seen[parsed.id]) { continue; }
      seen[parsed.id] = true;
      valid.push({
        id: parsed.id,
        type: parsed.type,
        title: (typeof d.title === 'string' && d.title && !looksMojibake(d.title))
          ? d.title.slice(0, 200)
          : TITLE_FALLBACK,
        url: parsed.url,
        pinned: !!d.pinned,
        openedAt: isFinite(d.openedAt) ? d.openedAt : 0
      });
    }
    var pinned = valid.filter(function (d) { return d.pinned; });
    var unpinned = sortDocs(valid.filter(function (d) { return !d.pinned; })).slice(0, RECENTS_MAX);
    return sortDocs(pinned.concat(unpinned));
  }

  function persistDocs(list) {
    store('docs', normalizeDocs(list));
  }

  function getDocs() {
    return normalizeDocs(recall('docs', []));
  }

  function findDoc(id) {
    var list = getDocs();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) { return list[i]; }
    }
    return null;
  }

  function upsertDoc(entry) {
    var list = getDocs();
    var now = Date.now();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === entry.id) {
        list[i].type = entry.type;
        list[i].url = entry.url;
        list[i].openedAt = now;
        if (list[i].title === TITLE_FALLBACK && entry.title !== TITLE_FALLBACK) {
          list[i].title = entry.title;
        }
        persistDocs(list);
        return;
      }
    }
    list.push({
      id: entry.id,
      type: entry.type,
      title: entry.title || TITLE_FALLBACK,
      url: entry.url,
      pinned: false,
      openedAt: now
    });
    persistDocs(list);
  }

  function setDocTitle(id, title) {
    var list = getDocs();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) { list[i].title = title; }
    }
    persistDocs(list);
  }

  function togglePin(id) {
    var list = getDocs();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) { list[i].pinned = !list[i].pinned; }
    }
    persistDocs(list);
    renderHome();
  }

  /* × on a start-page row: forget the document entirely (SPEC §3.6). */
  function removeDoc(id) {
    var list = getDocs().filter(function (d) { return d.id !== id; });
    persistDocs(list);
    if (recall('lastDoc', null) === id) { store('lastDoc', null); }
    renderHome();
  }

  // ------------------------------------------------------------- URL pipeline

  /*
    Google Docs links only. Accepts any docs.google.com URL that contains
    /<type>/d/<id> (any suffix) and returns the canonical READ-ONLY form:
    https://docs.google.com/<type>/d/<id>/preview with only resourcekey kept
    from the query. This is the enforcement of the prime rule — the panel
    never loads an editable URL (ADR-0006). Returns null for anything else.
  */
  function parseGoogleDoc(raw) {
    var text = String(raw || '').trim();
    if (!text) { return null; }
    if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) { text = 'https://' + text; }
    var url = null;
    try { url = new URL(text); } catch (e) { return null; }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') { return null; }
    if (url.hostname !== GOOGLE_HOST) { return null; }

    var m = GOOGLE_DOC_RE.exec(url.pathname);
    if (!m) { return null; }

    var canonical = 'https://' + GOOGLE_HOST + '/' + m[1] + '/d/' + m[2] + '/preview';
    var resourceKey = url.searchParams.get('resourcekey');
    if (resourceKey) { canonical += '?resourcekey=' + encodeURIComponent(resourceKey); }

    return { id: m[2], type: m[1], url: canonical };
  }

  // -------------------------------------------------------------------- modes

  /* The bottom bar is visible in both modes (SPEC §3.5): the left cluster
     and the reading-view toggle belong to an open document, the release
     tag to the start page. */
  function setControlsMode(docMode) {
    btnExternal.classList.toggle('hidden', !docMode);
    btnReload.classList.toggle('hidden', !docMode);
    btnReader.classList.toggle('hidden', !docMode);
    btnRelease.classList.toggle('hidden', docMode);
  }

  function showViewer() {
    toggleReleasePop(false);
    addressRow.classList.add('hidden');
    docBar.classList.remove('hidden');
    homePanel.classList.add('hidden');
    zoomer.classList.remove('hidden');
    controlsRow.classList.remove('hidden');
    setControlsMode(true);
    updateReaderUi();
  }

  function showHome() {
    addressRow.classList.remove('hidden');
    docBar.classList.add('hidden');
    homePanel.classList.remove('hidden');
    zoomer.classList.add('hidden');
    controlsRow.classList.remove('hidden');   // hosts the release tag
    setControlsMode(false);
    updateReaderUi();
    renderHome();
  }

  /*
    The frame itself decides which mode is shown: an inspectable about:blank
    (initial state, after Home/×, or Back past the first document) means home;
    anything cross-origin means a document is on screen (ADR-0002).
  */
  function syncViewMode() {
    // The reader document is about:srcdoc, which the blank check below would
    // read as "home" — while the reader is active the viewer is always shown.
    if (readerActive) { showViewer(); return; }
    var blank = true;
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
          // contentDocument is null AND the window location throws: either a
          // REAL cross-origin document (the Google preview) or the transient
          // state while a same-origin navigation is being installed (observed
          // right after view.src = 'about:blank': no document yet). The src
          // attribute tells them apart — nothing cross-origin can be on
          // screen while it still points at about:blank / nothing.
          var target = view.getAttribute('src') || '';
          blank = (target === 'about:blank' || target === '');
        }
      }
    } catch (e) {
      blank = false;
    }
    if (blank) { showHome(); } else { showViewer(); }
  }

  // ------------------------------------------------------------------ doc bar

  function docIconSvg(type) {
    var color = hasOwn(TYPE_COLORS, type) ? TYPE_COLORS[type] : TYPE_COLORS.document;
    return '<svg viewBox="0 0 16 16" width="16" height="16">' +
      '<path fill="' + color + '" d="M3 1.5h6.2L13 5.3V14a.9.9 0 0 1-.9.9H3.9A.9.9 0 0 1 3 14V1.5z"/>' +
      '<path fill="#fff" opacity=".35" d="M9.2 1.5 13 5.3H9.2z"/>' +
      '<path stroke="#fff" stroke-width="1.1" fill="none" stroke-linecap="round" d="M5.4 8.4h5.2M5.4 10.6h5.2M5.4 6.2h2.6"/>' +
      '</svg>';
  }

  function setDocBar(entry) {
    docIcon.innerHTML = docIconSvg(entry.type);
    docTitle.textContent = entry.title;
    docTitle.title = entry.title;
  }

  // ----------------------------------------------------------------- opening

  function openEntry(parsed, title) {
    var entry = {
      id: parsed.id,
      type: parsed.type,
      title: title || TITLE_FALLBACK,
      url: parsed.url,
      pinned: false
    };
    upsertDoc(entry);
    currentEntry = entry;
    setDocBar(entry);
    showViewer();
    hideNotice();
    hideDocError();
    store('lastDoc', entry.id);
    if (appearance.reader && entry.type === 'document') {
      enterReader(entry);
    } else {
      clearReaderState();
      loadEntryUrl(entry);
    }
    fetchDocTitle(entry.id, entry.url);
  }

  function load(raw) {
    var parsed = parseGoogleDoc(raw);
    if (!parsed) {
      showNotice('Only Google Docs links (docs.google.com/…/d/…) can be opened here.');
      return;
    }
    var known = findDoc(parsed.id);
    openEntry(parsed, known ? known.title : TITLE_FALLBACK);
  }

  function goFromInput() {
    var text = input.value.trim();
    if (!text) { return; }
    load(text);
  }

  /* The × inside the address input: visible only while there is text. */
  function updateClearBtn() {
    btnClear.classList.toggle('hidden', input.value === '');
  }

  function reload() {
    if (!currentEntry) { return; }
    hideDocError();                      // fresh attempt
    if (readerActive) {
      enterReader(currentEntry);         // re-fetch the export
    } else {
      view.src = currentEntry.url;
    }
  }

  function homeVisible() {
    return !homePanel.classList.contains('hidden');
  }

  /* Home / ×: show the start page; lastDoc is cleared, so the start page
     becomes the resume point (SPEC §3.5). */
  function goHomeState() {
    if (homeVisible()) { return; }
    currentEntry = null;
    input.value = '';
    updateClearBtn();
    store('lastDoc', null);
    clearReaderState();
    view.removeAttribute('sandbox');
    view.removeAttribute('srcdoc');
    view.src = 'about:blank';
    showHome();
    hideNotice();
    hideDocError();
  }

  // ------------------------------------------------- title resolution (Node)

  /* Premiere embeds its own Node runtime (CEP 12 = Node 17); --enable-nodejs
     exposes it to this frame as window.cep_node (separate context — never a
     bare global require). Outside CEP (dev browser) this returns null and the
     title fallback stays (ADR-0006). */
  function nodeRequire(module) {
    try {
      if (window.cep_node && typeof window.cep_node.require === 'function') {
        return window.cep_node.require(module);
      }
    } catch (e) { /* not running under CEP */ }
    return null;
  }

  function decodeEntities(text) {
    var named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
    function codePoint(raw, radix) {
      var n = parseInt(raw, radix);
      // fromCodePoint keeps emoji / astral characters intact (Chromium 41+)
      return (n >= 0 && n <= 0x10FFFF && !(n >= 0xD800 && n <= 0xDFFF))
        ? String.fromCodePoint(n) : null;
    }
    return text
      .replace(/&#x([0-9a-f]+);/gi, function (all, code) {
        var ch = codePoint(code, 16);
        return ch === null ? all : ch;
      })
      .replace(/&#(\d+);/g, function (all, code) {
        var ch = codePoint(code, 10);
        return ch === null ? all : ch;
      })
      .replace(/&([a-z]+);/gi, function (all, name) {
        return named[name.toLowerCase()] || all;
      });
  }

  /* Preview pages title their document "<Name> - Google Docs" (suffix may be
     localized); keep the name only. */
  function extractTitle(html) {
    var m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    if (!m) { return null; }
    var t = decodeEntities(m[1].replace(/\s+/g, ' ')).trim();
    t = t.replace(/\s+[-–—]\s+Google\s+\S+$/i, '').trim();
    return t || null;
  }

  /* UTF-8 bytes mis-decoded as Latin-1 (the 0.1.1 fetch bug) produce exactly
     this pattern: an accented-Latin-range char followed by a continuation
     byte. Stored titles matching it are treated as unresolved and re-fetched. */
  function looksMojibake(text) {
    return /[\u00c0-\u00ff][\u0080-\u00bf]/.test(text);
  }

  function applyTitle(id, title) {
    if (!title || looksMojibake(title)) { return; }
    setDocTitle(id, title);
    if (currentEntry && currentEntry.id === id) {
      currentEntry.title = title;
      setDocBar(currentEntry);
    }
    if (homeVisible()) { renderHome(); }
  }

  /* One plain GET per document (no cookies, no login — ADR-0006): the
     /preview page for the title, or the HTML export for reader mode.
     Redirects are followed up to `redirectsLeft`, https docs.google.com
     targets only — any off-host target is Google's sign-in redirect, and a
     401/403 answer is its no-redirect form: both mark a document that is
     not link-shared and surface as a 'sign-in required' error.
     The body is capped and the request aborts after `timeoutMs`.
     cb(err, text) — text is null on error. With a stopPattern (title
     look-ups may end before the cap) an over-cap body is still returned;
     without one (the export) an over-cap body is an ERROR, so a truncated
     document can never reach the reader (SPEC §4). The body is decoded
     incrementally: string_decoder keeps multi-byte UTF-8 across chunks. */
  function httpsGetText(url, options, redirectsLeft, cb) {
    try {
      var https = nodeRequire('https');
      if (!https) { cb(new Error('node unavailable'), null); return; }
      var bufferMod = nodeRequire('buffer');
      if (!bufferMod || !bufferMod.Buffer) { cb(new Error('buffer unavailable'), null); return; }
      var decoderMod = nodeRequire('string_decoder');

      var finished = false;
      var chunks = [];
      var received = 0;    // bytes
      var text = '';       // decoded so far
      var decoder = null;
      var request;
      var timer = setTimeout(function () {
        if (finished) { return; }
        finished = true;
        try { request.destroy(); } catch (e) { /* gone */ }
        cb(new Error('timeout'), null);
      }, options.timeoutMs);

      function stop(err, result) {
        if (finished) { return; }
        finished = true;
        clearTimeout(timer);
        try { request.destroy(); } catch (e) { /* gone */ }
        cb(err, result);
      }

      request = https.get(url, function (res) {
        if (finished) { return; }
        var status = res.statusCode || 0;
        var location = res.headers && res.headers.location;
        if (status >= 300 && status < 400 && location && redirectsLeft > 0) {
          var next = null;
          try { next = new URL(location, url); }       // url.resolve is deprecated
          catch (badLocation) { next = null; }
          if (!next || next.protocol !== 'https:') {   // never follow a downgrade
            res.resume();
            stop(new Error('bad redirect'), null);
            return;
          }
          // The panel only ever talks to docs.google.com (PRIVACY.md): any
          // off-host target is Google's sign-in redirect — the document is
          // not link-shared. Report it instead of following.
          if (next.hostname !== GOOGLE_HOST) {
            res.resume();
            stop(new Error('sign-in required'), null);
            return;
          }
          finished = true;
          clearTimeout(timer);
          res.resume();
          try { request.destroy(); } catch (e) { /* gone */ }
          httpsGetText(next.href, options, redirectsLeft - 1, cb);
          return;
        }
        if (status !== 200) {
          res.resume();
          // A private (not link-shared) document gets 401/403 straight from
          // docs.google.com — the same "sign in" page the frame renders.
          if (status === 401 || status === 403) {
            stop(new Error('sign-in required'), null);
          } else {
            stop(new Error('status ' + status), null);
          }
          return;
        }
        if (decoderMod) { decoder = new decoderMod.StringDecoder('utf8'); }
        res.on('data', function (chunk) {
          if (finished) { return; }
          chunks.push(chunk);
          received += chunk.length;
          if (decoder) { text += decoder.write(chunk); }
          if (options.stopPattern) {
            // scan only the fresh region (+ overlap for matches split across chunks)
            var from = Math.max(0, text.length - chunk.length - 64);
            if (options.stopPattern.test(text.slice(from))) {
              res.destroy();
              stop(null, text);
              return;
            }
            if (received > options.maxBytes) {         // cap: return what we have
              res.destroy();
              stop(null, text);
            }
            return;
          }
          if (received > options.maxBytes) {           // export: over-cap is fatal
            stop(new Error('maxBytes exceeded'), null);
          }
        });
        res.on('end', function () {
          if (finished) { return; }
          if (decoder) {
            text += decoder.end();
            decoder = null;
          } else if (chunks.length) {
            text = bufferMod.Buffer.concat(chunks).toString('utf8');
          }
          if (received > options.maxBytes) { stop(new Error('maxBytes exceeded'), null); return; }
          stop(null, text);
        });
        res.on('error', function () { stop(new Error('response error'), null); });
      });
      request.on('error', function () { stop(new Error('request error'), null); });
    } catch (e) {
      // A synchronous throw (e.g. from https.get itself) must end the fetch
      // exactly once: mark finished, drop the timer and any half-built
      // request, then report — the timer callback must never fire again.
      finished = true;
      if (timer) { clearTimeout(timer); }
      try { if (request) { request.destroy(); } } catch (gone) { /* nothing */ }
      cb(e, null);
    }
  }

  /* Titles still showing the fallback OR a previously mis-decoded (mojibake)
     name are re-fetched from the /preview page. A sign-in redirect (the
     document is not link-shared) is reported with a clear notice — the frame
     itself would just show Google's refused-to-connect page. */
  function fetchDocTitle(id, url) {
    var known = findDoc(id);
    if (known && known.title !== TITLE_FALLBACK && !looksMojibake(known.title)) { return; }
    httpsGetText(url, {
      maxBytes: TITLE_MAX_BYTES,
      timeoutMs: TITLE_TIMEOUT_MS,
      stopPattern: /<\/title>/i
    }, TITLE_REDIRECTS_MAX, function (err, text) {
      if (err) {
        if (isSignInError(err)) { showDocError(); }
        return;
      }
      if (!text) { return; }
      applyTitle(id, extractTitle(text));
    });
  }

  /* httpsGetText reports Google's sign-in wall — the off-host redirect it
     refuses to follow, or the direct 401/403 answer — for a document that
     is not link-shared. */
  function isSignInError(err) {
    return !!err && err.message === 'sign-in required';
  }

  // ------------------------------------------------------------ reader mode

  /*
    Reading view (ADR-0008). The Google preview is a cross-origin frame, so its
    CSS cannot be overridden. Instead the document's HTML export — readable
    without auth for link-shared docs — is re-rendered in a sandboxed
    same-origin frame with OUR stylesheet: background, font size and font
    family are ours, the original formatting (bold/italic/strikethrough,
    headings, lists, tables, images) is kept intact.
  */

  var READER_CSS = [
    /* The export's own page metrics are ignored (!important beats both its
       element/class rules and any body attributes): its body class carries
       padding 72pt AND max-width 451.4pt (the Google page width) — the width
       cap is why the right margin used to stop changing on wide panels.
       7 % sides, 5 % top/bottom (vertical % resolve against width). */
    'html, body { background: var(--rd-bg, #1d1d1d) !important;',
    '  margin: 0 !important; padding: 0 !important;',
    '  max-width: none !important; width: auto !important; }',
    'body { padding: 5% 7% !important; overflow-wrap: break-word; }',
    /* Typography: one line-spacing value everywhere (var(--rd-line, 1.5));
       the document's own paragraph
       spacing (padding/margins) is replaced by a 1.5-em gap between
       top-level blocks — horizontal padding (list indents) is kept.
       Text COLOR is overridden only on the dark/sepia presets (rd-recolor):
       the Light theme keeps the document's original colors. */
    'body, body * { font-family: "Segoe UI", "Helvetica Neue", Arial, sans-serif !important;',
    '  line-height: var(--rd-line, 1.5) !important;',
    '  font-size: var(--rd-size, 12px) !important; }',
    'body { color: var(--rd-fg, #d0d0d0) !important; }',
    'html.rd-recolor body, html.rd-recolor body * { color: var(--rd-fg, #d0d0d0) !important; }',
    'body > * { margin-top: 1.5em !important; margin-bottom: 0 !important;',
    '  padding-top: 0 !important; padding-bottom: 0 !important; }',
    'body > *:first-child { margin-top: 0 !important; }',
    'html.rd-serif body, html.rd-serif body * {',
    '  font-family: Georgia, "Times New Roman", serif !important; }',
    'html.rd-mono body, html.rd-mono body * {',
    '  font-family: Consolas, "Cascadia Mono", "Lucida Console", monospace !important; }',
    'a { text-decoration: underline; }',
    'img { max-width: 100%; height: auto; }',
    'table { border-collapse: collapse; max-width: 100%; }',
    'pre { white-space: pre-wrap; }',
    'iframe, object, embed, form, input, button, textarea, select { display: none; }',
    /* Premiere-style scrollbar: thin, SQUARE thumb filling the full width,
       no arrow buttons, theme-aware colors. */
    '::-webkit-scrollbar { width: 10px; height: 10px; }',
    '::-webkit-scrollbar-track { background: transparent; }',
    '::-webkit-scrollbar-thumb { background: var(--rd-thumb, rgba(255,255,255,0.22));',
    '  border-radius: 0; }',
    '::-webkit-scrollbar-thumb:hover { background-color: var(--rd-thumb-hover, rgba(255,255,255,0.34)); }',
    '::-webkit-scrollbar-corner { background: transparent; }'
  ].join('\n');

  /* Dev-browser stand-in (no cep_node ⇒ no export fetch): shows the reader UI
     and the formatting rules without Premiere; never used inside CEP. */
  var DEMO_DOC_HTML = [
    '<html><head><title>Reader preview</title>',
    '<style>.c0{font-weight:700}.c1{font-style:italic}.c2{text-decoration:line-through}',
    '.c3{font-size:9pt}.c4{font-size:14pt;font-weight:700}</style></head><body>',
    '<p class="c4">Reader mode demo</p>',
    '<p>This placeholder is shown outside Adobe Premiere — the embedded Node',
    ' runtime that fetches the real export is absent here. <span class="c0">Bold</span>,',
    ' <span class="c1">italic</span>, <span class="c2">strikethrough</span> and',
    ' <span class="c3">smaller text</span> must survive; only colors, font size',
    ' and the font family change.</p>',
    '<p>The Google preview is untouched — the panel renders its own copy of the',
    ' document (ADR-0008).</p>',
    '<table><tbody><tr><td><span class="c0">Cell A</span></td><td>Cell B</td></tr>',
    '<tr><td>Cell C</td><td><span class="c1">Cell D</span></td></tr></tbody></table>',
    '<p><a href="https://docs.google.com/">Links open in the default browser.</a></p>',
    '</body></html>'
  ].join('\n');

  function normalizeAppearance(raw) {
    var a = (raw && typeof raw === 'object') ? raw : {};
    var fontSize = (a.fontSize === null || a.fontSize === undefined)
      ? FONT_DEFAULT                      // null must not clamp to the minimum
      : Math.round(Number(a.fontSize));
    if (!isFinite(fontSize)) { fontSize = FONT_DEFAULT; }
    var lineHeight = (a.lineHeight === null || a.lineHeight === undefined)
      ? LINE_DEFAULT
      : Number(a.lineHeight);
    if (!isFinite(lineHeight)) { lineHeight = LINE_DEFAULT; }
    lineHeight = Math.min(LINE_MAX, Math.max(LINE_MIN,
      Math.round(lineHeight / LINE_STEP) * LINE_STEP));
    var theme = a.theme;
    // The old "panel" preset is gone; anything unknown (including it) → Dark.
    if (!hasOwn(READER_THEMES, theme)) { theme = 'dark'; }
    // Font: whitelist-validated preset. The pre-Mono boolean `serif`
    // migrates (false meant Sans); anything unknown → Serif.
    var font = hasOwn(READER_FONTS, a.font) ? a.font
      : (a.serif === false ? 'sans' : FAMILY_DEFAULT);
    return {
      // Reading view is the default for documents; only an explicit
      // user toggle-off turns it off.
      reader: a.reader !== false,
      theme: theme,
      fontSize: Math.min(FONT_MAX, Math.max(FONT_MIN, fontSize)),
      lineHeight: lineHeight,
      font: font
    };
  }

  function exportUrl(entry) {
    var url = 'https://docs.google.com/document/d/' + entry.id + '/export?format=html';
    var m = /[?&]resourcekey=([^&]+)/.exec(entry.url || '');
    if (m) { url += '&resourcekey=' + m[1]; }
    return url;
  }

  /* Keep the export's <body> (with its class list) and its <style> blocks —
     the class CSS is what preserves bold/italic/strikethrough. Sanitizing
     happens on the parsed DOM (DOMParser), so ordinary text that merely
     LOOKS like markup (" one=1", "JavaScript: basics") is never touched:
     dangerous elements are removed, on* attributes and javascript: URLs are
     stripped element-wise. This is defence in depth; the script-less sandbox
     on the frame is the actual guarantee. Google Docs comments are not
     document content: the in-text [a] superscript markers and the comment
     blocks appended at the end of the export (each a <div><p><a
     href="#cmnt_ref…">…) go too. */
  function sanitizeExport(html) {
    var parsed = new DOMParser().parseFromString(html, 'text/html');

    // <base> would re-anchor every relative URL inside the reader; it goes
    // together with the rest of the document-structure metadata.
    var dead = parsed.querySelectorAll('script, noscript, iframe, link, meta, base');
    for (var i = 0; i < dead.length; i++) {
      if (dead[i].parentNode) { dead[i].parentNode.removeChild(dead[i]); }
    }

    var markers = parsed.querySelectorAll('sup a[href^="#cmnt"]');
    for (var mk = 0; mk < markers.length; mk++) {
      var sup = markers[mk].parentNode;
      if (sup && sup.nodeName === 'SUP' && sup.parentNode) {
        sup.parentNode.removeChild(sup);
      }
    }
    var refs = parsed.querySelectorAll('a[href^="#cmnt_ref"]');
    for (var rf = 0; rf < refs.length; rf++) {
      var p = refs[rf].parentNode;
      var block = p ? p.parentNode : null;
      if (p && p.nodeName === 'P' && block && block.nodeName === 'DIV' && block.parentNode) {
        block.parentNode.removeChild(block);
      }
    }

    var all = parsed.body.getElementsByTagName('*');
    for (var el = 0; el < all.length; el++) {
      var attrs = all[el].attributes;
      for (var k = attrs.length - 1; k >= 0; k--) {
        var name = attrs[k].name.toLowerCase();
        var value = attrs[k].value;
        if (/^on/i.test(name) ||
            ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(value))) {
          all[el].removeAttribute(attrs[k].name);
        }
      }
    }

    var styles = parsed.querySelectorAll('style');
    var cssParts = [];
    for (var st = 0; st < styles.length; st++) { cssParts.push(styles[st].textContent); }
    var css = cssParts.join('\n').replace(/@import[^;]+;/gi, '');

    var bodyAttrs = parsed.body.attributes;
    var attrText = '';
    for (var ba = 0; ba < bodyAttrs.length; ba++) {
      attrText += ' ' + bodyAttrs[ba].name + '="' + escapeHtml(bodyAttrs[ba].value) + '"';
    }

    return { attrs: attrText, body: parsed.body.innerHTML, css: css };
  }

  function escapeHtml(text) {
    return String(text || '').replace(/[<>&"]/g, function (ch) {
      return ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '&' ? '&amp;' : '&quot;';
    });
  }

  function buildReaderDocument(exportHtml, title) {
    var parts = sanitizeExport(exportHtml);
    var colors = readerThemeColors();
    var vars = '--rd-bg:' + colors.bg + ';--rd-fg:' + colors.fg +
      ';--rd-thumb:' + colors.thumb + ';--rd-thumb-hover:' + colors.thumbHover +
      ';--rd-size:' + appearance.fontSize + 'px' +
      ';--rd-line:' + appearance.lineHeight;
    var cls = [];
    if (appearance.font !== 'sans') { cls.push('rd-' + appearance.font); }
    if (appearance.theme !== 'light') { cls.push('rd-recolor'); }
    return '<!doctype html><html class="' + cls.join(' ') + '" style="' + vars + '"><head><meta charset="utf-8">' +
      '<title>' + escapeHtml(title) + '</title>' +
      '<style>' + parts.css + '</style>' +
      '<style>' + READER_CSS + '</style>' +
      '</head><body' + parts.attrs + '>' + parts.body + '</body></html>';
  }

  function readerDoc() {
    try { return view.contentDocument || null; } catch (e) { return null; }
  }

  /* Reader presets are fixed colors (SPEC §3.8); default Dark. */
  function readerThemeColors() {
    return hasOwn(READER_THEMES, appearance.theme)
      ? READER_THEMES[appearance.theme] : READER_THEMES.dark;
  }

  function applyReaderTheme() {
    var doc = readerDoc();
    if (!doc || !doc.documentElement) { return; }
    var colors = readerThemeColors();
    var root = doc.documentElement;
    root.style.setProperty('--rd-bg', colors.bg);
    root.style.setProperty('--rd-fg', colors.fg);
    root.style.setProperty('--rd-thumb', colors.thumb);
    root.style.setProperty('--rd-thumb-hover', colors.thumbHover);
    root.style.setProperty('--rd-size', appearance.fontSize + 'px');
    root.style.setProperty('--rd-line', String(appearance.lineHeight));
    root.classList.toggle('rd-serif', appearance.font === 'serif');
    root.classList.toggle('rd-mono', appearance.font === 'mono');
    // Light keeps the document's own text colors; dark/sepia recolor it.
    root.classList.toggle('rd-recolor', appearance.theme !== 'light');
    // The frame itself gets the theme color: no white flash around the content.
    view.style.background = colors.bg;
  }

  /*
    Font size is ONE global value: READER_CSS gives every element
    `font-size: var(--rd-size) !important`, so the chosen size applies to the
    whole text — fragments that carry their own sizes in the export are
    normalized too (no per-element scaling, no leftover odd sizes).
  */
  function applyReaderFontSize() {
    var doc = readerDoc();
    if (!doc || !doc.documentElement) { return; }
    doc.documentElement.style.setProperty('--rd-size', appearance.fontSize + 'px');
  }

  /* Links inside the reader never navigate the frame — they open in the
     default browser through the same path as the toolbar button. */
  function interceptReaderLinks(doc) {
    if (!doc || doc.__dvReaderLinks) { return; }
    doc.__dvReaderLinks = true;
    // The browser context menu is meaningless here (Back/Forward/Print/View
    // source). Hide it — except on selected text, where right-clicking must
    // keep the selection and offer Copy (SPEC §3.8).
    doc.addEventListener('contextmenu', function (event) {
      var sel = doc.getSelection ? doc.getSelection() : null;
      var hasSelection = !!(sel && !sel.isCollapsed && /\S/.test(sel.toString()));
      if (!hasSelection) { event.preventDefault(); }
    });

    doc.addEventListener('click', function (event) {
      // Any click inside the document closes the appearance popover — the
      // frame's events never reach the panel's own document handler.
      toggleAppearancePop(false);
      var node = event.target;
      while (node && node.nodeName !== 'A') { node = node.parentNode; }
      if (!node) { return; }
      var href = node.getAttribute('href') || '';
      if (href.charAt(0) === '#') { return; } // in-document anchor: let it scroll
      event.preventDefault();
      if (/^https?:\/\//i.test(href)) { openExternalUrl(href); }
    }, true);

    // Same-origin frame: forward keys so Ctrl =/−/0 and Escape keep working
    // after the user clicks into the text (the cross-origin preview cannot).
    doc.addEventListener('keydown', onKeyDown);
  }

  function onReaderFrameLoad() {
    if (!readerActive) { return; }
    var doc = readerDoc();
    if (!doc || !doc.body) { return; }
    // Only the reader document itself counts: an about:blank load can fire
    // while the export request is still in flight (open → Home → open fast).
    if (!doc.location || doc.location.href !== 'about:srcdoc') { return; }
    hideNotice();
    applyReaderTheme();
    applyReaderFontSize();
    interceptReaderLinks(doc);
    updateReaderUi();
  }

  function renderReader(exportHtml, entry) {
    var built = buildReaderDocument(exportHtml, entry.title);
    view.setAttribute('sandbox', 'allow-same-origin'); // no allow-scripts
    view.removeAttribute('src');
    view.srcdoc = built;
  }

  function enterReader(entry) {
    if (!entry || entry.type !== 'document') { return; }
    if (!readerActive) { readerPrevZoom = zoom; }
    readerActive = true;
    readerRequestSeq++;
    var seq = readerRequestSeq;
    setZoom(1, false); // reader uses font size, not zoom; saved zoom is kept
    showViewer();      // also syncs the reader UI
    showNotice('Loading reader view…', true, true);

    if (!window.cep_node) {
      renderReader(DEMO_DOC_HTML, entry);           // dev browser: demo document
      return;
    }

    httpsGetText(exportUrl(entry), {
      maxBytes: EXPORT_MAX_BYTES,
      timeoutMs: EXPORT_TIMEOUT_MS
    }, TITLE_REDIRECTS_MAX, function (err, text) {
      if (seq !== readerRequestSeq || !readerActive) { return; }
      if (err || !text || !/<body[\s>]/i.test(text)) {
        readerActive = false;
        setZoom(readerPrevZoom, false);
        updateReaderUi();
        loadEntryUrl(entry);
        if (isSignInError(err)) {
          hideNotice();
          showDocError();                    // covers the frame; carries the message
        } else {
          showNotice('Reader view is unavailable for this document — showing the Google preview.');
        }
        return;
      }
      renderReader(text, entry);
    });
  }

  /* Plain navigation target: clear the reader document, load the preview. */
  function loadEntryUrl(entry) {
    view.removeAttribute('sandbox');
    view.removeAttribute('srcdoc');
    view.src = entry.url;
  }

  function clearReaderState() {
    var wasReader = readerActive;
    readerActive = false;
    readerRequestSeq++;
    if (wasReader) { setZoom(readerPrevZoom, false); }
    updateReaderUi();
  }

  function setReader(on) {
    if (!currentEntry) { return; }
    if (currentEntry.type !== 'document') {
      showNotice('Reading view is available for Google Docs documents only.');
      return;
    }
    appearance.reader = !!on;
    store('appearance', appearance);
    if (on && !readerActive) {
      enterReader(currentEntry);
    } else if (!on && readerActive) {
      clearReaderState();
      loadEntryUrl(currentEntry);
      hideNotice();
    }
    updateReaderUi();
  }

  function setFontSize(value) {
    var next = Math.min(FONT_MAX, Math.max(FONT_MIN, Math.round(value)));
    if (next === appearance.fontSize) { return; }
    appearance.fontSize = next;
    store('appearance', appearance);
    applyReaderFontSize();
    renderAppearanceUi();
  }

  function formatLine(value) {
    return String(Math.round(value * 100) / 100);
  }

  /* Line spacing: one global value, 1–3 in 0.25 steps (Aa popover). */
  function setLineHeight(value) {
    var next = Math.min(LINE_MAX, Math.max(LINE_MIN,
      Math.round(value / LINE_STEP) * LINE_STEP));
    if (next === appearance.lineHeight) { return; }
    appearance.lineHeight = next;
    store('appearance', appearance);
    var doc = readerDoc();
    if (doc && doc.documentElement) {
      doc.documentElement.style.setProperty('--rd-line', String(next));
    }
    updateLineUi();
  }

  function updateLineUi() {
    btnLineValue.textContent = formatLine(appearance.lineHeight);
    btnLineDown.disabled = appearance.lineHeight <= LINE_MIN + 0.001;
    btnLineUp.disabled = appearance.lineHeight >= LINE_MAX - 0.001;
  }

  function setReaderTheme(theme) {
    if (!hasOwn(READER_THEMES, theme)) { theme = 'dark'; }
    appearance.theme = theme;
    store('appearance', appearance);
    applyReaderTheme();
    renderAppearanceUi();
  }

  function setReaderFont(font) {
    if (!hasOwn(READER_FONTS, font)) { font = FAMILY_DEFAULT; }
    appearance.font = font;
    store('appearance', appearance);
    applyReaderTheme();
    renderAppearanceUi();
  }

  function renderAppearanceUi() {
    var swatches = appearancePop.querySelectorAll('[data-theme]');
    for (var i = 0; i < swatches.length; i++) {
      var themeOn = swatches[i].getAttribute('data-theme') === appearance.theme;
      swatches[i].classList.toggle('active', themeOn);
      swatches[i].setAttribute('aria-pressed', themeOn ? 'true' : 'false');
    }
    var segs = appearancePop.querySelectorAll('[data-font]');
    for (var j = 0; j < segs.length; j++) {
      var fontOn = segs[j].getAttribute('data-font') === appearance.font;
      segs[j].classList.toggle('active', fontOn);
      segs[j].setAttribute('aria-pressed', fontOn ? 'true' : 'false');
    }
    btnFontLabel.textContent = appearance.fontSize + ' px';
    updateLineUi();
  }

  /* Popover focus management (SPEC §3.8): opening moves focus into the
     popover (tabindex="-1" on the container, Tab cycles inside), and a close
     from Escape or an outside click returns focus to the trigger button —
     but only when focus had not already moved elsewhere (e.g. into the
     reader document), so it never yanks focus from the user. */
  function focusInPopover(pop) {
    pop.setAttribute('tabindex', '-1');
    pop.focus();
  }

  function restorePopoverFocus(pop, trigger) {
    if (pop.contains(document.activeElement) &&
        trigger && !trigger.classList.contains('hidden')) {
      trigger.focus();
    }
  }

  function cyclePopoverTab(pop) {
    pop.addEventListener('keydown', function (event) {
      if (event.key !== 'Tab') { return; }
      var items = pop.querySelectorAll('button');
      if (!items.length) { return; }
      var first = items[0];
      var last = items[items.length - 1];
      var active = document.activeElement;
      if (event.shiftKey && (active === first || active === pop)) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault(); first.focus();
      }
    });
  }

  function toggleAppearancePop(show) {
    var on = (typeof show === 'boolean') ? show : appearancePop.classList.contains('hidden');
    appearancePop.classList.toggle('hidden', !on);
    btnAppearance.classList.toggle('active', on);
    btnAppearance.setAttribute('aria-expanded', on ? 'true' : 'false');
    if (on) { focusInPopover(appearancePop); }
    else { restorePopoverFocus(appearancePop, btnAppearance); }
  }

  function updateReaderUi() {
    var isDoc = !!(currentEntry && currentEntry.type === 'document');
    var inReader = readerActive && isDoc;
    btnReader.disabled = !isDoc;
    btnReader.classList.toggle('active', inReader);
    btnReader.setAttribute('aria-pressed', inReader ? 'true' : 'false');
    var label = !isDoc
      ? 'Reading view is available for Google Docs documents only'
      : (inReader ? 'Exit reading view' : 'Reading view');
    btnReader.title = label;
    btnReader.setAttribute('aria-label', label);
    btnAppearance.classList.toggle('hidden', !inReader);
    // The zoom group needs a document to scale: hidden in the reading view
    // AND on the start page (the bar itself is visible in both modes).
    zoomGroup.classList.toggle('hidden', inReader || !currentEntry);
    if (inReader) { appEl.setAttribute('data-reader', '1'); }
    else { appEl.removeAttribute('data-reader'); view.style.background = ''; }
    if (!inReader) { toggleAppearancePop(false); }
  }

  // ---------------------------------------------------------------- home list

  function renderHome() {
    var list = getDocs();
    docList.textContent = '';

    // The hint block IS the empty state: it shows only while no document
    // has been added yet and returns when the last entry is removed.
    homeHint.classList.toggle('hidden', list.length > 0);

    // Pinned block first, then a divider, then the rest (the list is already
    // normalized: pinned first, most recent next — SPEC §3.6).
    var pinnedLeft = list.filter(function (d) { return d.pinned; }).length;
    var pinnedTotal = pinnedLeft;

    list.forEach(function (doc) {
      var row = document.createElement('div');
      row.className = 'doc-row';
      row.setAttribute('role', 'listitem');
      row.setAttribute('tabindex', '0');   // keyboard-reachable (SPEC §3.6)
      row.title = doc.title;

      var icon = document.createElement('span');
      icon.className = 'row-icon';
      icon.innerHTML = docIconSvg(doc.type);
      row.appendChild(icon);

      var name = document.createElement('span');
      name.className = 'row-title';
      name.textContent = doc.title;
      row.appendChild(name);

      // Row actions (Feather icons) — shown on row hover only; the width is
      // always reserved so the title does not shift. × (left) removes the
      // document from recents, ★ toggles the pin.
      var actions = document.createElement('span');
      actions.className = 'row-actions';

      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'row-btn';
      remove.title = 'Remove from recent';
      remove.setAttribute('aria-label', remove.title);
      remove.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
      remove.addEventListener('click', function (event) {
        event.stopPropagation();
        removeDoc(doc.id);
      });
      actions.appendChild(remove);

      var pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'row-btn' + (doc.pinned ? ' pinned' : '');
      pin.title = doc.pinned ? 'Unpin' : 'Pin (keep at the top of the list)';
      pin.setAttribute('aria-label', pin.title);
      pin.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
      pin.addEventListener('click', function (event) {
        event.stopPropagation();
        togglePin(doc.id);
      });
      actions.appendChild(pin);

      row.appendChild(actions);

      row.addEventListener('click', function () {
        load(doc.url);
      });
      // Enter/Space activate the row itself; the row's own buttons handle
      // their keys natively and must not double-fire (hence the target check).
      row.addEventListener('keydown', function (event) {
        if (event.target !== row) { return; }
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          load(doc.url);
        }
      });

      docList.appendChild(row);

      if (doc.pinned) {
        pinnedLeft--;
        if (pinnedLeft === 0 && pinnedTotal < list.length) {
          var divider = document.createElement('div');
          divider.className = 'doc-list-divider';
          divider.setAttribute('role', 'separator');
          docList.appendChild(divider);
        }
      }
    });
  }

  // -------------------------------------------------------------- open in browser

  function openExternalUrl(url) {
    if (window.cep && window.cep.util && typeof window.cep.util.openURLInDefaultBrowser === 'function') {
      window.cep.util.openURLInDefaultBrowser(url);
    } else if (typeof window.open === 'function') {
      window.open(url, '_blank');
    } else {
      showNotice(url, true, true);
    }
  }

  function openInBrowser() {
    if (!currentEntry) {
      showNotice('Open a document first.');
      return;
    }
    openExternalUrl(currentEntry.url);
  }

  // ------------------------------------------------- release popover & links

  /* The bottom bar's tag button (start page only) shows the running version
     on hover and opens the release popover on click: two plain links — the
     author's GitHub profile and the releases page. No version check, no
     network requests from the panel itself. */

  function toggleReleasePop(show) {
    if (!homeVisible()) { return; }   // start page only
    var on = (typeof show === 'boolean') ? show : releasePop.classList.contains('hidden');
    releasePop.classList.toggle('hidden', !on);
    btnRelease.classList.toggle('active', on);
    btnRelease.setAttribute('aria-expanded', on ? 'true' : 'false');
    if (on) { toggleAppearancePop(false); focusInPopover(releasePop); }
    else { restorePopoverFocus(releasePop, btnRelease); }
  }

  function openReleases() {
    openExternalUrl(RELEASES_URL);
  }

  function openAuthor() {
    openExternalUrl(AUTHOR_URL);
  }

  // ------------------------------------------------------------------- theming

  function clamp255(value) { return Math.max(0, Math.min(255, Math.round(value))); }

  function cssColor(color) {
    return 'rgb(' + clamp255(color.red) + ',' + clamp255(color.green) + ',' + clamp255(color.blue) + ')';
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

  /* One CSInterface instance for the panel's lifetime. */
  var csInterface = null;

  function getCSInterface() {
    if (!csInterface && typeof CSInterface === 'function') {
      try { csInterface = new CSInterface(); } catch (e) { /* not under CEP */ }
    }
    return csInterface;
  }

  function applyHostTheme() {
    try {
      var cs = getCSInterface();
      if (!cs) { return; }
      var hostEnv = cs.getHostEnvironment();
      if (!hostEnv || !hostEnv.appSkinInfo) { return; }
      var skin = hostEnv.appSkinInfo;
      var panel = toRgb(skin.panelBackgroundColorSRGB) || toRgb(skin.panelBackgroundColor);
      if (!panel) { return; }

      var dark = luminance(panel) < 0.5;
      var root = document.documentElement.style;

      // Uniform surfaces: page and toolbars share ONE background — the host
      // panel color (ADR-0007). The address input keeps its black inset
      // (#000000, outline #303030 / #4b4b4b on hover) and separators stay
      // at #0e0e0e — all FIXED values, independent of the host appearance.
      root.setProperty('--bg', cssColor(panel));
      root.setProperty('--bg-toolbar', cssColor(panel));
      root.setProperty('--fg', dark ? '#d0d0d0' : '#2b2b2b');
      root.setProperty('--fg-dim', dark ? '#8f8f8f' : '#6e6e6e');
      // Hover overlays and scrollbar thumbs must stay visible on light skins.
      root.setProperty('--overlay', dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)');
      root.setProperty('--overlay-soft', dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)');
      root.setProperty('--overlay-strong', dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)');
      root.setProperty('--thumb', dark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.25)');
      root.setProperty('--thumb-hover', dark ? 'rgba(255,255,255,0.32)' : 'rgba(0,0,0,0.40)');
      // The notice color follows the skin too: on a light Premiere theme the
      // fixed orange is too pale — the darker tone keeps the text readable.
      root.setProperty('--danger', dark ? '#e5804b' : '#a34e0f');
    } catch (e) { /* defaults already dark */ }
  }

  // ------------------------------------------------------------------ keyboard

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      if (!appearancePop.classList.contains('hidden')) { toggleAppearancePop(false); return; }
      if (!releasePop.classList.contains('hidden')) { toggleReleasePop(false); return; }
    }
    if (!event.ctrlKey) { return; }
    if (readerActive) {
      // Reader mode: the same keys control the font size instead of zoom.
      if (event.key === '=' || event.key === '+') { event.preventDefault(); setFontSize(appearance.fontSize + 1); }
      else if (event.key === '-' || event.key === '_') { event.preventDefault(); setFontSize(appearance.fontSize - 1); }
      else if (event.key === '0') { event.preventDefault(); setFontSize(FONT_DEFAULT); }
      return;
    }
    if (event.key === '=' || event.key === '+') { event.preventDefault(); setZoom(zoom + ZOOM_STEP); }
    else if (event.key === '-' || event.key === '_') { event.preventDefault(); setZoom(zoom - ZOOM_STEP); }
    else if (event.key === '0') { event.preventDefault(); setZoom(ZOOM_DEFAULT); }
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

  // ------------------------------------------------------------------ wire up

  function init() {
    setZoom(recall('zoom', ZOOM_DEFAULT));
    applyHostTheme();
    forgetLegacyKeys();
    showHome();   // renders the start page itself
    renderAppearanceUi();
    btnRelease.title = 'Docs Viewer v' + CURRENT_VERSION;

    btnGo.addEventListener('click', goFromInput);
    btnClear.addEventListener('click', function () {
      input.value = '';
      updateClearBtn();
      input.focus();
    });
    input.addEventListener('input', updateClearBtn);
    btnCloseDoc.addEventListener('click', goHomeState);
    btnReload.addEventListener('click', reload);
    btnZoomIn.addEventListener('click', function () { setZoom(zoom + ZOOM_STEP); });
    btnZoomOut.addEventListener('click', function () { setZoom(zoom - ZOOM_STEP); });
    btnZoomLabel.addEventListener('click', function () { setZoom(ZOOM_DEFAULT); });
    btnExternal.addEventListener('click', openInBrowser);

    btnFontIn.addEventListener('click', function () { setFontSize(appearance.fontSize + 1); });
    btnFontOut.addEventListener('click', function () { setFontSize(appearance.fontSize - 1); });
    btnFontLabel.addEventListener('click', function () { setFontSize(FONT_DEFAULT); });

    btnLineUp.addEventListener('click', function () { setLineHeight(appearance.lineHeight + LINE_STEP); });
    btnLineDown.addEventListener('click', function () { setLineHeight(appearance.lineHeight - LINE_STEP); });
    btnLineValue.addEventListener('click', function () { setLineHeight(LINE_DEFAULT); });
    btnReader.addEventListener('click', function () { setReader(!readerActive); });
    btnAppearance.addEventListener('click', function (event) {
      event.stopPropagation();
      toggleAppearancePop();
    });

    var themeBtns = appearancePop.querySelectorAll('[data-theme]');
    for (var i = 0; i < themeBtns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () { setReaderTheme(btn.getAttribute('data-theme')); });
      })(themeBtns[i]);
    }
    var fontBtns = appearancePop.querySelectorAll('[data-font]');
    for (var j = 0; j < fontBtns.length; j++) {
      (function (btn) {
        btn.addEventListener('click', function () { setReaderFont(btn.getAttribute('data-font')); });
      })(fontBtns[j]);
    }
    cyclePopoverTab(appearancePop);
    cyclePopoverTab(releasePop);
    btnRelease.addEventListener('click', function (event) {
      event.stopPropagation();
      toggleReleasePop();
    });
    btnAuthor.addEventListener('click', openAuthor);
    btnReleases.addEventListener('click', openReleases);
    document.addEventListener('click', function (event) {
      if (!appearancePop.classList.contains('hidden') &&
          !appearancePop.contains(event.target) && !btnAppearance.contains(event.target)) {
        toggleAppearancePop(false);
      }
      if (!releasePop.classList.contains('hidden') &&
          !releasePop.contains(event.target) && !btnRelease.contains(event.target)) {
        toggleReleasePop(false);
      }
    });

    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') { event.preventDefault(); goFromInput(); }
    });

    // Start page: no right-click (context) menu. The address input sits
    // outside #home, so pasting into it keeps the normal menu; the document
    // area is untouched (SPEC §3.5).
    homePanel.addEventListener('contextmenu', function (event) { event.preventDefault(); });
    docError.addEventListener('contextmenu', function (event) { event.preventDefault(); });

    document.addEventListener('keydown', onKeyDown);

    view.addEventListener('load', syncViewMode);
    view.addEventListener('load', onReaderFrameLoad);

    // Re-apply host palette when Premiere's appearance changes live (N2)
    try {
      var cs = getCSInterface();
      if (cs) { cs.addEventListener(CSInterface.THEME_COLOR_CHANGED_EVENT, applyHostTheme); }
    } catch (e) { /* event unavailable in this host */ }

    // Resume: reopen the last document (by id), if it is still in the store.
    var lastId = recall('lastDoc', null);
    if (lastId) {
      var known = findDoc(lastId);
      if (known) { openEntry(known, known.title); }
    }
  }

  init();
})();
