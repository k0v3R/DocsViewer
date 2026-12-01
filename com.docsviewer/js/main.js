/*
  Docs Viewer — panel logic (vanilla ES2017, no external dependencies).

  Docs Viewer is a read-only Google Docs viewer: links outside docs.google.com
  are rejected, and every document is loaded exclusively in its /preview
  (read-only) form — the panel never opens an editable URL (ADR-0006).
  Document titles are resolved through Premiere's embedded Node runtime
  (cep_node) and are unavailable outside CEP; the dev-browser fallback is
  "Untitled document". JS baseline is Chromium 76 (CEP 10): no optional
  chaining, no nullish coalescing.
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

  var ZOOM_MIN = 0.25;         // 25 %
  var ZOOM_MAX = 3;            // 300 %
  var ZOOM_STEP = 0.25;        // exact in binary, no float drift
  var ZOOM_DEFAULT = 1;        // 100 %

  var GOOGLE_HOST = 'docs.google.com';
  // /<type>/d/<id> with any suffix (edit/view/preview/copy/none/mobilebasic...)
  var GOOGLE_DOC_RE = /^\/(document|spreadsheets|presentation|drawings)\/d\/([A-Za-z0-9_-]+)(?:\/|$)/;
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
  var viewport = document.getElementById('viewport');
  var homePanel = document.getElementById('home');
  var docList = document.getElementById('doc-list');
  var zoomer = document.getElementById('zoomer');
  var view = document.getElementById('view');

  // --------------------------------------------------------------------- state

  var historyStack = [];   // opened entries, in opening order
  var histPos = -1;        // position in historyStack; -1 = nothing opened yet
  var currentEntry = null; // snapshot of historyStack[histPos] when a doc is shown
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

  function forgetLegacyKeys() {
    try {
      window.localStorage.removeItem(STORAGE_PREFIX + 'recents');
      window.localStorage.removeItem(STORAGE_PREFIX + 'lastUrl');
    } catch (e) { /* nothing to clean */ }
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

  // ------------------------------------------------------------- docs store

  /*
    Entries: { id, type, title, url, pinned, openedAt }. Canonical order:
    pinned first, then most recently opened; unpinned entries are capped at
    RECENTS_MAX, pinned entries stay forever (ADR-0006). normalizeDocs() is
    applied on every read AND write, so the invariant holds no matter how the
    store was touched.
  */
  function sortDocs(list) {
    return list.slice().sort(function (a, b) {
      if (a.pinned !== b.pinned) { return a.pinned ? -1 : 1; }
      return (b.openedAt || 0) - (a.openedAt || 0);
    });
  }

  function normalizeDocs(list) {
    var pinned = list.filter(function (d) { return d.pinned; });
    var unpinned = sortDocs(list.filter(function (d) { return !d.pinned; })).slice(0, RECENTS_MAX);
    return sortDocs(pinned.concat(unpinned));
  }

  function persistDocs(list) {
    store('docs', normalizeDocs(list));
  }

  function getDocs() {
    var list = recall('docs', []);
    return Array.isArray(list) ? normalizeDocs(list) : [];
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

  function showViewer() {
    addressRow.classList.add('hidden');
    docBar.classList.remove('hidden');
    homePanel.classList.add('hidden');
    zoomer.classList.remove('hidden');
  }

  function showHome() {
    addressRow.classList.remove('hidden');
    docBar.classList.add('hidden');
    homePanel.classList.remove('hidden');
    zoomer.classList.add('hidden');
    renderHome();
  }

  /*
    The frame itself decides which mode is shown: an inspectable about:blank
    (initial state, after Home/×, or Back past the first document) means home;
    anything cross-origin means a document is on screen (ADR-0002).
  */
  function syncViewMode() {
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
          blank = false;                                    // cross-origin: real content
        }
      }
    } catch (e) {
      blank = false;
    }
    if (blank) { showHome(); } else { showViewer(); }
  }

  // ------------------------------------------------------------------ doc bar

  function docIconSvg(type) {
    var color = TYPE_COLORS[type] || TYPE_COLORS.document;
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

    // Browser-like: opening from the past truncates the forward branch.
    historyStack = historyStack.slice(0, histPos + 1);
    historyStack.push(entry);
    histPos = historyStack.length - 1;

    currentEntry = entry;
    setDocBar(entry);
    view.src = entry.url;
    showViewer();
    hideNotice();
    store('lastDoc', entry.id);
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

  function reload() {
    if (histPos >= 0 && historyStack[histPos]) { view.src = historyStack[histPos].url; }
  }

  function homeVisible() {
    return !homePanel.classList.contains('hidden');
  }

  /*
    Home / ×: show the start page over the stack. The traversal position is
    deliberately untouched; the start page becomes the resume point: lastDoc
    is cleared (SPEC §3.5).
  */
  function goHomeState() {
    if (homeVisible()) { return; }
    currentEntry = null;
    input.value = '';
    store('lastDoc', null);
    view.src = 'about:blank';
    showHome();
    hideNotice();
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
    return text
      .replace(/&#(\d+);/g, function (all, code) {
        try { return String.fromCharCode(parseInt(code, 10)); } catch (e) { return all; }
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
    for (var i = 0; i < historyStack.length; i++) {
      if (historyStack[i].id === id) { historyStack[i].title = title; }
    }
    if (currentEntry && currentEntry.id === id) { setDocBar(currentEntry); }
    renderHome();
  }

  /* One plain GET of the /preview page per opened document. Titles still
     showing the fallback OR a previously mis-decoded (mojibake) name are
     re-fetched. No cookies are sent, no login is involved (ADR-0006). */
  function fetchDocTitle(id, url, redirectsLeft) {
    var https = nodeRequire('https');
    if (!https) { return; }
    var known = findDoc(id);
    if (known && known.title !== TITLE_FALLBACK && !looksMojibake(known.title)) { return; }

    var bufferMod = nodeRequire('buffer');
    if (!bufferMod || !bufferMod.Buffer) { return; }

    var finished = false;
    var chunks = [];
    var received = 0;
    function finish() {
      if (finished) { return; }
      finished = true;
      try { request.destroy(); } catch (e) { /* already gone */ }
      if (chunks.length) {
        applyTitle(id, extractTitle(bufferMod.Buffer.concat(chunks).toString('utf8')));
      }
    }

    var request;
    try {
      request = https.get(url, function (res) {
        if (finished) { return; }
        var status = res.statusCode || 0;
        var location = res.headers && res.headers.location;
        if (status >= 300 && status < 400 && location && (redirectsLeft || TITLE_REDIRECTS_MAX) > 0) {
          finished = true;
          res.resume();
          try { request.destroy(); } catch (e) { /* gone */ }
          var modUrl = nodeRequire('url');
          var next = location;
          if (modUrl && modUrl.resolve) { next = modUrl.resolve(url, location); }
          fetchDocTitle(id, next, (redirectsLeft || TITLE_REDIRECTS_MAX) - 1);
          return;
        }
        if (status !== 200) { finished = true; res.resume(); return; }
        res.on('data', function (chunk) {
          if (finished) { return; }
          chunks.push(chunk);
          received += chunk.length;
          var head = bufferMod.Buffer.concat(chunks).toString('utf8');
          if (/<\/title>/i.test(head) || received > TITLE_MAX_BYTES) {
            finish();
            res.destroy();
          }
        });
        res.on('end', finish);
        res.on('error', function () { finished = true; });
      });
      request.on('error', function () { finished = true; });
      setTimeout(function () {
        if (!finished) { finished = true; try { request.destroy(); } catch (e) { /* gone */ } }
      }, TITLE_TIMEOUT_MS);
    } catch (e) { /* Node runtime unavailable or broken */ }
  }

  // ---------------------------------------------------------------- home list

  function renderHome() {
    var list = getDocs();
    docList.textContent = '';

    if (!list.length) {
      var empty = document.createElement('div');
      empty.className = 'home-empty';
      empty.textContent = 'No documents yet.';
      docList.appendChild(empty);
      return;
    }

    // Pinned block first, then a divider, then the rest (the list is already
    // normalized: pinned first, most recent next — SPEC §3.6).
    var pinnedLeft = list.filter(function (d) { return d.pinned; }).length;

    list.forEach(function (doc) {
      var row = document.createElement('div');
      row.className = 'doc-row';
      row.setAttribute('role', 'listitem');
      row.title = doc.title;

      var icon = document.createElement('span');
      icon.className = 'row-icon';
      icon.innerHTML = docIconSvg(doc.type);
      row.appendChild(icon);

      var name = document.createElement('span');
      name.className = 'row-title';
      name.textContent = doc.title;
      row.appendChild(name);

      var pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'pin-btn' + (doc.pinned ? ' pinned' : '');
      pin.title = doc.pinned ? 'Unpin' : 'Pin (keep at the top of the list)';
      pin.setAttribute('aria-label', pin.title);
      pin.innerHTML = '<svg viewBox="0 0 16 16"><path d="M10.9 1.1l4 4c.2.2.2.5 0 .7l-.7.7c-.2.2-.5.2-.7 0l-.3-.3-2.9 2.2.3 2.6c0 .2-.1.4-.2.5l-.7.7c-.2.2-.5.2-.7 0L6 9.1l-3.4 3.4c-.1.1-.3.1-.4 0l-.7-.7c-.1-.1-.1-.3 0-.4L4.9 8 2.1 5.2c-.2-.2-.2-.5 0-.7l.7-.7c.1-.1.3-.2.5-.2l2.6.3 2.2-2.9-.3-.3c-.2-.2-.2-.5 0-.7l.7-.7c.2-.2.5-.2.7 0z"/></svg>';
      pin.addEventListener('click', function (event) {
        event.stopPropagation();
        togglePin(doc.id);
      });
      row.appendChild(pin);

      row.addEventListener('click', function () {
        load(doc.url);
      });

      docList.appendChild(row);

      if (doc.pinned) {
        pinnedLeft--;
        if (pinnedLeft === 0 && list.length > pinnedLeft + 1) {
          var divider = document.createElement('div');
          divider.className = 'doc-list-divider';
          divider.setAttribute('role', 'separator');
          docList.appendChild(divider);
        }
      }
    });
  }

  // -------------------------------------------------------------- open in browser

  function openInBrowser() {
    if (!currentEntry) {
      showNotice('Open a document first.');
      return;
    }
    if (window.cep && window.cep.util && typeof window.cep.util.openURLInDefaultBrowser === 'function') {
      window.cep.util.openURLInDefaultBrowser(currentEntry.url);
    } else {
      showNotice('This host does not support opening external browsers.');
    }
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

  function applyHostTheme() {
    try {
      if (typeof CSInterface !== 'function') { return; }
      var skin = new CSInterface().getHostEnvironment().appSkinInfo;
      if (!skin) { return; }
      var panel = toRgb(skin.panelBackgroundColorSRGB) || toRgb(skin.panelBackgroundColor);
      if (!panel) { return; }

      var dark = luminance(panel) < 0.5;
      var root = document.documentElement.style;

      // Uniform surfaces: page and toolbars share ONE background — the host
      // panel color (ADR-0007). The address input keeps its black inset
      // (#000000) and separators stay at #0e0e0e — both are FIXED values,
      // independent of the host appearance.
      root.setProperty('--bg', cssColor(panel));
      root.setProperty('--bg-toolbar', cssColor(panel));
      root.setProperty('--fg', dark ? '#d0d0d0' : '#2b2b2b');
      root.setProperty('--fg-dim', dark ? '#8f8f8f' : '#6e6e6e');
    } catch (e) { /* defaults already dark */ }
  }

  // ------------------------------------------------------------------ keyboard

  function onKeyDown(event) {
    if (!event.ctrlKey) { return; }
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
    renderHome();
    showHome();

    btnGo.addEventListener('click', goFromInput);
    btnCloseDoc.addEventListener('click', goHomeState);
    btnReload.addEventListener('click', reload);
    btnZoomIn.addEventListener('click', function () { setZoom(zoom + ZOOM_STEP); });
    btnZoomOut.addEventListener('click', function () { setZoom(zoom - ZOOM_STEP); });
    btnZoomLabel.addEventListener('click', function () { setZoom(ZOOM_DEFAULT); });
    btnExternal.addEventListener('click', openInBrowser);

    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') { event.preventDefault(); goFromInput(); }
    });

    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', function () { if (histPos === -1) { renderHome(); } });

    view.addEventListener('load', syncViewMode);

    // Re-apply host palette when Premiere's appearance changes live (N2)
    try {
      var cs = new CSInterface();
      cs.addEventListener(CSInterface.THEME_COLOR_CHANGED_EVENT, applyHostTheme);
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
