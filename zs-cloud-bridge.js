/* ש.ז האחים זוהיר פרוייקטים בע"מ – גשר ענן מאוחד לכל הכלים (DB + GREEN-API + Gmail + Blobs)
   מחליף את claude-local.js:
   - אפס נתונים פרטיים בקבצי האתר: הנתונים נטענים רק מהענן הפרטי של זוהיר עם המפתח האישי (#k=...)
   - סנכרון חי בין כל המכשירים (אייפון, אנדרואיד, מחשב, טלוויזיה, ואחיו ביומן מחסן)
   - שליחה אמיתית בוואטסאפ (GREEN-API) ובמייל (Gmail) כולל קריאת טפסי 101 וצירוף קבצים וסרטון תודה
*/
(function () {
  'use strict';

  var scriptEl = document.currentScript;
  var TOOL = (scriptEl && scriptEl.getAttribute('data-tool')) || 'tool';
  var TITLE = (scriptEl && scriptEl.getAttribute('data-title')) || document.title || TOOL;
  var DEFAULT_API = (scriptEl && scriptEl.getAttribute('data-api')) || 'https://script.google.com/macros/s/AKfycbx4nmyTxEF_csPbtWgSfrEFK44EfY1pUafxjJYDlcbNrse9xVLH9E0PPweN0RU8vtHZ/exec';

  // Parse #k=<key>&api=<url> (also supports ?k= for fallback)
  function parseParams(str) {
    var out = {};
    if (!str) return out;
    str.replace(/^[#?]/, '').split('&').forEach(function (part) {
      if (!part) return;
      var i = part.indexOf('=');
      var k = decodeURIComponent(i >= 0 ? part.slice(0, i) : part);
      var v = decodeURIComponent(i >= 0 ? part.slice(i + 1) : '');
      if (k) out[k] = v;
    });
    return out;
  }

  var hp = parseParams(location.hash);
  var qp = parseParams(location.search);
  var KEY_STORE = 'zsc:key:' + TOOL;
  var API_STORE = 'zsc:api:global';

  if (hp.k || qp.k) {
    try { localStorage.setItem(KEY_STORE, hp.k || qp.k); } catch (e) {}
  }
  if (hp.api || qp.api) {
    try { localStorage.setItem(API_STORE, hp.api || qp.api); } catch (e) {}
  }
  // IMPORTANT: Do NOT strip #k= from location.hash — iPhone/Android "Add to Home Screen"
  // saves the exact current URL (including #k=) into the standalone app container!

  var ACCESS_KEY = '';
  var API_URL = DEFAULT_API;
  try {
    ACCESS_KEY = localStorage.getItem(KEY_STORE) || hp.k || qp.k || '';
    if (!API_URL) API_URL = localStorage.getItem(API_STORE) || hp.api || qp.api || '';
  } catch (e) {
    ACCESS_KEY = hp.k || qp.k || '';
    if (!API_URL) API_URL = hp.api || qp.api || '';
  }

  // If no access key at all, block UI cleanly so unauthorized visitors see zero company tool data
  if (!ACCESS_KEY) {
    var st = document.createElement('style');
    st.textContent = 'html,body{margin:0!important;padding:0!important;background:#00182B!important;overflow:hidden!important}body>*:not(#zs-lock-gate){display:none!important}';
    document.head.appendChild(st);
    function showLocked() {
      if (document.getElementById('zs-lock-gate')) return;
      document.documentElement.dir = 'rtl';
      var gate = document.createElement('div');
      gate.id = 'zs-lock-gate';
      gate.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:#00182B;color:#eef6fa;font-family:Heebo,Arial,sans-serif;padding:20px;box-sizing:border-box';
      gate.innerHTML =
        '<div style="max-width:420px;width:100%;background:#082840;border:1px solid #1d4e6e;border-radius:18px;padding:28px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.4)">' +
        '<div style="width:56px;height:56px;margin:0 auto 14px;border-radius:14px;background:rgba(62,194,230,.14);border:1px solid rgba(62,194,230,.4);display:flex;align-items:center;justify-content:center;font-size:26px">🔒</div>' +
        '<h1 style="margin:0 0 8px;font-size:21px;color:#fff">' + TITLE.replace(/</g, '&lt;') + '</h1>' +
        '<p style="margin:0 0 18px;font-size:14px;color:#b2cedf;line-height:1.6">הכלי הזה פרטי לש.ז האחים זוהיר פרוייקטים.<br>כדי להיכנס, פתח אותו מהקישור האישי שלך או הזן את מפתח הכלי:</p>' +
        '<input id="zk_in" dir="ltr" placeholder="מפתח גישה אישי" style="width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:1px solid #2a6284;background:#031524;color:#fff;font-size:15px;margin-bottom:10px">' +
        '<button id="zk_go" style="width:100%;padding:13px;border:0;border-radius:10px;background:#2898B8;color:#fff;font-size:16px;font-weight:700;cursor:pointer">כניסה לכלי</button>' +
        '</div>';
      document.body.appendChild(gate);
      var btn = document.getElementById('zk_go');
      if (btn) btn.onclick = function () {
        var v = (document.getElementById('zk_in').value || '').trim();
        var m = v.match(/[#?&]k=([^&#]+)/);
        if (m) v = decodeURIComponent(m[1]);
        if (!v) return;
        try { localStorage.setItem(KEY_STORE, v); } catch (e) {}
        location.hash = '#k=' + encodeURIComponent(v);
        location.reload();
      };
    }
    if (document.body) showLocked(); else document.addEventListener('DOMContentLoaded', showLocked);
    window.addEventListener('load', showLocked);
    window.claude = { use: async function () { return null; } };
    return;
  }

  var PRE = 'zl:' + TOOL + ':';
  var FILES_KEY = 'zsc:files:' + TOOL;
  var META_SYNC_KEY = 'zsc:syncAt:' + TOOL;
  var subs = [];
  var filesCache = {};
  try { filesCache = JSON.parse(localStorage.getItem(FILES_KEY) || '{}') || {}; } catch (e) { filesCache = {}; }
  var cloudCaps = { wa: true, gmailRead: true, gmailSend: true, sample: false };
  var syncStatus = 'init'; // init | synced | syncing | offline | need_api
  var statusEl = null;

  var clone = function (x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); };
  function b64ToBytes(b) {
    var s = atob(b), u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  function bytesToB64(u8) {
    var s = '', CHUNK = 8192;
    for (var i = 0; i < u8.length; i += CHUNK) {
      s += String.fromCharCode.apply(null, u8.subarray(i, i + CHUNK));
    }
    return btoa(s);
  }
  async function blobToB64(blob) {
    var buf = await blob.arrayBuffer();
    return bytesToB64(new Uint8Array(buf));
  }
  function rnd() {
    var a = new Uint8Array(16);
    crypto.getRandomValues(a);
    return Array.from(a, function (x) { return x.toString(16).padStart(2, '0'); }).join('');
  }

  function setStatus(st, label) {
    syncStatus = st;
    if (!statusEl) return;
    var map = {
      synced:  { txt: 'מסונכרן', bg: '#0c3b2e', bd: '#22c55e', fg: '#86efac' },
      syncing: { txt: 'מסנכרן…', bg: '#0c2d42', bd: '#3EC2E6', fg: '#bae6fd' },
      offline: { txt: 'מקומי (אין רשת)', bg: '#3b240c', bd: '#f59e0b', fg: '#fde68a' },
      need_api:{ txt: 'חבר שרת ענן', bg: '#3b1515', bd: '#ef4444', fg: '#fecaca' }
    };
    var cfg = map[st] || map.syncing;
    statusEl.textContent = label || cfg.txt;
    statusEl.style.background = cfg.bg;
    statusEl.style.borderColor = cfg.bd;
    statusEl.style.color = cfg.fg;
  }

  var realFetch = window.fetch && window.fetch.bind(window);

  async function apiCall(payload) {
    if (!API_URL) {
      setStatus('need_api');
      throw { code: 'server_not_connected', message: 'שרת הכלים עדיין לא חובר. פתח את הקישור הראשי אחרי הגדרת השרת.' };
    }
    var body = Object.assign({ tool: TOOL, key: ACCESS_KEY }, payload);
    var res = await realFetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      redirect: 'follow'
    });
    var txt = await res.text();
    var j;
    try { j = JSON.parse(txt); } catch (e) {
      throw { code: 'tool_error', message: 'תשובה לא תקינה מהשרת (' + res.status + ')' };
    }
    if (!j || !j.ok) {
      throw { code: (j && j.code) || 'tool_error', message: (j && j.error) || 'שגיאת שרת' };
    }
    return j;
  }

  // Local storage helpers
  function readLocal(p) {
    var s = localStorage.getItem(PRE + p);
    if (s !== null) {
      var o = JSON.parse(s);
      return o.x ? undefined : o.d;
    }
    return undefined;
  }
  function writeLocal(p, d) {
    localStorage.setItem(PRE + p, JSON.stringify(d === undefined ? { x: 1 } : { d: d }));
    fire();
  }
  function allPaths() {
    var s = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && k.indexOf(PRE) === 0) s[k.slice(PRE.length)] = 1;
    }
    return Object.keys(s);
  }

  // Pending patch queue for atomic cloud sync
  var pendingSet = {}, pendingDel = {}, pushTimer = null, pushing = false;
  function queuePatch(p, d) {
    if (d === undefined) {
      delete pendingSet[p];
      pendingDel[p] = 1;
    } else {
      delete pendingDel[p];
      pendingSet[p] = d;
    }
    if (!API_URL) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(flushPush, 350);
  }

  async function flushPush() {
    if (pushing || !API_URL) return;
    var sets = pendingSet, dels = Object.keys(pendingDel);
    if (!Object.keys(sets).length && !dels.length) return;
    pendingSet = {}; pendingDel = {};
    pushing = true;
    setStatus('syncing', 'שומר בענן…');
    try {
      var r = await apiCall({ action: 'db_patch', set: sets, del: dels });
      if (r.updatedAt) localStorage.setItem(META_SYNC_KEY, String(r.updatedAt));
      setStatus('synced');
    } catch (e) {
      // Re-queue failed writes
      Object.keys(sets).forEach(function (k) { if (!(k in pendingSet) && !(k in pendingDel)) pendingSet[k] = sets[k]; });
      dels.forEach(function (k) { if (!(k in pendingSet)) pendingDel[k] = 1; });
      setStatus('offline');
    } finally {
      pushing = false;
      if (Object.keys(pendingSet).length || Object.keys(pendingDel).length) {
        clearTimeout(pushTimer);
        pushTimer = setTimeout(flushPush, 4000);
      }
    }
  }

  var initialPullDone = false;
  var initialPullPromise = (async function pullCloud() {
    if (!API_URL) {
      initialPullDone = true;
      setStatus('need_api');
      return;
    }
    setStatus('syncing', 'טוען נתונים…');
    try {
      var r = await apiCall({ action: 'db_pull' });
      if (r.caps) cloudCaps = r.caps;
      if (r.files && Object.keys(r.files).length) {
        filesCache = r.files;
        try { localStorage.setItem(FILES_KEY, JSON.stringify(filesCache)); } catch (e) {}
      }
      var cloudDb = r.db || {};
      var cloudKeys = Object.keys(cloudDb);
      // Merge cloud into local (respecting unsent local edits in pendingSet/pendingDel)
      var seen = {};
      cloudKeys.forEach(function (p) {
        seen[p] = 1;
        if (p in pendingSet || p in pendingDel) return;
        localStorage.setItem(PRE + p, JSON.stringify({ d: cloudDb[p] }));
      });
      // Remove local keys that were deleted in cloud (unless queued locally)
      allPaths().forEach(function (p) {
        if (!seen[p] && !(p in pendingSet)) {
          localStorage.removeItem(PRE + p);
        }
      });
      if (r.updatedAt) localStorage.setItem(META_SYNC_KEY, String(r.updatedAt));
      initialPullDone = true;
      setStatus('synced');
      fire();
    } catch (e) {
      initialPullDone = true;
      if (e && e.code === 'unauthorized') {
        try { localStorage.removeItem(KEY_STORE); } catch (_) {}
        location.reload();
        return;
      }
      setStatus('offline');
    }
  })();

  // Live background refresh every 15s when tab is active
  async function refreshCloud() {
    if (!API_URL || document.hidden || pushing) return;
    if (Object.keys(pendingSet).length || Object.keys(pendingDel).length) {
      await flushPush();
      return;
    }
    try {
      var r = await apiCall({ action: 'db_pull' });
      var prevAt = Number(localStorage.getItem(META_SYNC_KEY) || '0');
      if (r.updatedAt && r.updatedAt === prevAt) { setStatus('synced'); return; }
      var cloudDb = r.db || {};
      var seen = {};
      Object.keys(cloudDb).forEach(function (p) {
        seen[p] = 1;
        if (p in pendingSet || p in pendingDel) return;
        localStorage.setItem(PRE + p, JSON.stringify({ d: cloudDb[p] }));
      });
      allPaths().forEach(function (p) {
        if (!seen[p] && !(p in pendingSet)) localStorage.removeItem(PRE + p);
      });
      if (r.updatedAt) localStorage.setItem(META_SYNC_KEY, String(r.updatedAt));
      setStatus('synced');
      fire();
    } catch (e) {
      setStatus('offline');
    }
  }
  setInterval(refreshCloud, 15000);
  window.addEventListener('focus', refreshCloud);
  window.addEventListener('online', function () { flushPush(); refreshCloud(); });

  var META = { fromCache: false, hasPendingWrites: false };
  function snapDoc(p, d) {
    return {
      id: p.split('/').pop(),
      ref: doc(p),
      exists: d !== undefined,
      metadata: META,
      data: function () { return clone(d); },
      get: function (f) { return d && clone(d[f]); }
    };
  }
  function doc(p) {
    return {
      id: p.split('/').pop(),
      path: p,
      get: async function () {
        if (!initialPullDone) await initialPullPromise;
        return snapDoc(p, readLocal(p));
      },
      set: async function (d, o) {
        d = clone(d);
        var val = o && o.merge ? Object.assign({}, readLocal(p), d) : d;
        writeLocal(p, val);
        queuePatch(p, val);
      },
      update: async function (d) {
        var c = readLocal(p);
        if (c === undefined) throw Object.assign(new Error('not found'), { code: 'not_found' });
        var val = Object.assign(c, clone(d));
        writeLocal(p, val);
        queuePatch(p, val);
      },
      delete: async function () {
        writeLocal(p, undefined);
        queuePatch(p, undefined);
      },
      collection: function (n) { return col(p + '/' + n, []); },
      onSnapshot: function (cb) { return sub(function () { return snapDoc(p, readLocal(p)); }, cb); }
    };
  }
  var OPS = {
    '==': function (a, b) { return a === b; },
    '!=': function (a, b) { return a !== b; },
    '<': function (a, b) { return a < b; },
    '<=': function (a, b) { return a <= b; },
    '>': function (a, b) { return a > b; },
    '>=': function (a, b) { return a >= b; },
    'in': function (a, b) { return b.indexOf(a) >= 0; },
    'array-contains': function (a, b) { return Array.isArray(a) && a.indexOf(b) >= 0; }
  };
  function col(c, q) {
    function run() {
      var n = c.split('/').length + 1;
      var r = allPaths()
        .filter(function (p) { return p.indexOf(c + '/') === 0 && p.split('/').length === n; })
        .sort()
        .map(function (p) { return snapDoc(p, readLocal(p)); })
        .filter(function (s) { return s.exists; });
      q.forEach(function (x) {
        if (x[0] === 'w') r = r.filter(function (s) { return OPS[x[2]]((s.data() || {})[x[1]], x[3]); });
        if (x[0] === 'o') r.sort(function (a, b) { var u = a.data()[x[1]], v = b.data()[x[1]]; return (u < v ? -1 : u > v ? 1 : 0) * (x[2] === 'desc' ? -1 : 1); });
        if (x[0] === 'l') r = r.slice(0, x[1]);
      });
      return { docs: r, size: r.length, empty: !r.length, metadata: META, forEach: function (f) { r.forEach(f); } };
    }
    return {
      path: c,
      get: async function () {
        if (!initialPullDone) await initialPullPromise;
        return run();
      },
      doc: function (i) { return doc(c + '/' + (i || rnd().slice(0, 20))); },
      add: async function (d) { var r = doc(c + '/' + rnd().slice(0, 20)); await r.set(d); return r; },
      where: function (f, o, v) { return col(c, q.concat([['w', f, o, v]])); },
      orderBy: function (f, d) { return col(c, q.concat([['o', f, d]])); },
      limit: function (n) { return col(c, q.concat([['l', n]])); },
      onSnapshot: function (cb) { return sub(run, cb); }
    };
  }
  function sub(run, cb) {
    var last, s = function (first) {
      var v = run();
      var k = JSON.stringify(v.docs ? v.docs.map(function (d) { return [d.id, d.data()]; }) : [v.exists, v.data()]);
      if (first || k !== last) { last = k; cb(v); }
    };
    subs.push(s);
    initialPullPromise.then(function () { s(true); });
    return function () { subs = subs.filter(function (x) { return x !== s; }); };
  }
  function fire() { setTimeout(function () { subs.slice().forEach(function (s) { s(false); }); }, 0); }
  window.addEventListener('storage', fire);

  // IndexedDB cache for binary blobs (PDFs, thank-you video, etc.)
  function idb() {
    return new Promise(function (ok, no) {
      var r = indexedDB.open('zl-files', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('f'); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { no(r.error); };
    });
  }
  async function store(mode, fn) {
    var d = await idb();
    return new Promise(function (ok, no) {
      var t = d.transaction('f', mode), r = fn(t.objectStore('f'));
      t.oncomplete = function () { ok(r && r.result); };
      t.onerror = function () { no(t.error); };
    });
  }

  var assets = {
    upload: async function (b, o) {
      var id = rnd();
      var mime = (o && o.type) || b.type || 'application/octet-stream';
      await store('readwrite', function (s) { return s.put(b, id); });
      if (API_URL) {
        try {
          var b64 = await blobToB64(b);
          await apiCall({ action: 'blob_put', id: id, contentType: mime, base64: b64 });
        } catch (e) {}
      }
      return { id: id, url: '/_blob/' + id, sizeBytes: b.size, contentType: mime };
    },
    delete: async function (id) {
      await store('readwrite', function (s) { return s.delete(id); });
    }
  };

  // Intercept /_blob/<id> and static data files (data.json, seed.json, live/2026-12.json)
  window.fetch = async function (u, o) {
    var s = typeof u === 'string' ? u : (u && u.url) || String(u);
    var m = /\/_blob\/([^?#]+)/.exec(s);
    if (m) {
      var id = decodeURIComponent(m[1]);
      var cached = await store('readonly', function (x) { return x.get(id); }).catch(function () { return null; });
      if (cached) return new Response(cached);
      if (API_URL) {
        try {
          var r = await apiCall({ action: 'blob_get', id: id });
          var blob = new Blob([b64ToBytes(r.base64)], { type: r.contentType || 'application/octet-stream' });
          store('readwrite', function (x) { return x.put(blob, id); }).catch(function () {});
          return new Response(blob);
        } catch (e) {
          return new Response('', { status: 404 });
        }
      }
      return new Response('', { status: 404 });
    }
    var n = s.split('?')[0].replace(/^\.\//, '');
    if (!/^[a-z]+:/i.test(s) && (n === 'data.json' || n === 'seed.json' || n.indexOf('live/') === 0)) {
      if (!initialPullDone) await initialPullPromise;
      if (filesCache[n]) {
        return new Response(new Blob([b64ToBytes(filesCache[n].b)], { type: filesCache[n].t || 'application/json' }));
      }
    }
    return realFetch(u, o);
  };

  // Real MCP bridge (GREEN-API + Gmail)
  var mcp = {
    listTools: async function () {
      return {
        fileArgs: false,
        tools: [
          { server: 'GREEN-API', name: 'whatsapp_send_file_by_upload' },
          { server: 'GREEN-API', name: 'whatsapp_send_message' },
          { server: 'Gmail', name: 'search_threads' },
          { server: 'Gmail', name: 'get_thread' },
          { server: 'Gmail', name: 'send_message' }
        ]
      };
    },
    callTool: async function (server, toolName, args) {
      var cleanArgs = Object.assign({}, args || {});
      // Convert any {$file: {data: Blob}} attachments automatically to base64
      if (Array.isArray(cleanArgs.attachments)) {
        cleanArgs.attachments = await Promise.all(cleanArgs.attachments.map(async function (att) {
          if (att && att.content && att.content.$file && att.content.$file.data instanceof Blob) {
            return Object.assign({}, att, { content: await blobToB64(att.content.$file.data) });
          }
          return att;
        }));
      }
      var res = await apiCall({ action: 'mcp_call', server: server, mcpTool: toolName, args: cleanArgs });
      return res.result || { payload: {} };
    }
  };

  // Sample bridge (optional Gemini Vision OCR for דפי שעות)
  var sample = {
    limits: async function () {
      if (!initialPullDone) await initialPullPromise;
      if (!cloudCaps.sample) return { images: null };
      return { images: { maxCount: 6, maxBytes: 4000000 } };
    },
    json: async function (promptText, opts) {
      var imgs = [];
      if (opts && Array.isArray(opts.images)) {
        for (var i = 0; i < opts.images.length; i++) {
          var it = opts.images[i];
          if (it instanceof Blob) {
            imgs.push({ mimeType: it.type || 'image/jpeg', data: await blobToB64(it) });
          } else {
            imgs.push(it);
          }
        }
      }
      var res = await apiCall({ action: 'sample_json', prompt: promptText, images: imgs });
      return res.data || {};
    }
  };

  var caps = {
    db: { doc: doc, collection: function (c) { return col(c, []); } },
    mcp: mcp,
    assets: assets,
    sample: sample,
    downloads: {
      save: async function (f) {
        var d = f.data;
        var blob = d instanceof Blob ? d : new Blob([d]);
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = f.filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
      }
    },
    user: {
      id: function () { return 'zoher'; },
      can: async function () { return true; }
    }
  };

  window.claude = {
    use: async function (n) {
      if (n === 'db' && !initialPullDone) await initialPullPromise;
      return caps[n] || null;
    }
  };

  // Clean unobtrusive floating sync status & backup bar
  function mountBar() {
    var h = document.createElement('div');
    h.style.cssText = 'position:fixed;left:10px;bottom:max(10px,env(safe-area-inset-bottom));z-index:2147483000';
    var r = h.attachShadow({ mode: 'open' });
    r.innerHTML =
      '<style>' +
      '.wrap{display:flex;align-items:center;gap:5px;direction:rtl;font-family:Heebo,Arial,sans-serif}' +
      '.pill{font:700 11px Heebo,Arial,sans-serif;border:1px solid #3EC2E6;background:#0c2d42;color:#bae6fd;border-radius:999px;padding:4px 9px;cursor:pointer;white-space:nowrap}' +
      'button.act{font:600 11px Heebo,Arial,sans-serif;border:1px solid #2898B8;background:#fff;color:#00182B;border-radius:999px;padding:4px 9px;cursor:pointer}' +
      '@media print{.wrap{display:none}}' +
      '</style>' +
      '<div class="wrap">' +
      '<span id="st" class="pill" title="לחץ לסנכרון מיידי">מסנכרן…</span>' +
      '<button id="bk" class="act" title="גיבוי קובץ מקומי">גיבוי</button>' +
      '</div>';
    statusEl = r.getElementById('st');
    setStatus(syncStatus);
    statusEl.onclick = function () {
      if (!API_URL) {
        var u = prompt('הדבק את כתובת שרת הכלים (Google Apps Script /exec):', '');
        if (u && u.indexOf('https://') === 0) {
          localStorage.setItem(API_STORE, u.trim());
          location.reload();
        }
        return;
      }
      setStatus('syncing', 'מרענן…');
      flushPush().then(refreshCloud);
    };
    r.getElementById('bk').onclick = function () {
      var o = {};
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(PRE) === 0) o[k.slice(PRE.length)] = JSON.parse(localStorage.getItem(k));
      }
      caps.downloads.save({
        filename: 'גיבוי-' + TOOL + '-' + new Date().toISOString().slice(0, 10) + '.json',
        data: new Blob([JSON.stringify({ tool: TOOL, changes: o })], { type: 'application/json' })
      });
    };
    document.body.appendChild(h);
  }
  if (document.body) mountBar(); else document.addEventListener('DOMContentLoaded', mountBar);
})();
