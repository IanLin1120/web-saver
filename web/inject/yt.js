/* YouTube 去廣告（概念同 Morphe／ReVanced 的「隱藏廣告」：把播放資料裡的廣告欄位拿掉，畫面上的廣告元素隱藏，漏網的影片廣告自動跳過）
   由 App 插在 YouTube 網頁 <head> 最前面，比 YouTube 自己的程式更早執行。 */
(function () {
  'use strict';
  /* 被其他 App 打斷的暫停：回報給 App，等手機安靜下來再接著播（你自己按的暫停不算） */
  (function () {
    if (window.__wsIntHook) return;
    var PB = window.WSPage;
    if (!PB || !PB.mediaInt) return;
    window.__wsIntHook = 1;
    var tapT = 0;
    ['pointerdown', 'touchstart', 'keydown', 'click'].forEach(function (t) { document.addEventListener(t, function () { tapT = Date.now(); }, true); });
    document.addEventListener('pause', function (e) {
      var v = e.target;
      if (!v || (v.tagName !== 'VIDEO' && v.tagName !== 'AUDIO')) return;
      var src = v.currentSrc || v.src;
      if (!src || Date.now() - tapT < 2000) return;
      setTimeout(function () {
        if (!v.paused || v.ended || (v.currentSrc || v.src) !== src) return;
        if (Date.now() - tapT < 2500 || window.__wsBgQuiet || window.__wsRecPaused || window.__wsMuStopped) return;
        if (isFinite(v.duration) && v.duration - v.currentTime < 1.5) return;
        if (document.querySelector('.ad-showing, .ad-interrupting')) return;
        window.__wsIntEl = v; window.__wsIntSrc = src;
        try { PB.mediaInt(''); } catch (x) {}
      }, 1200);
    }, true);
    window.__wsIntResume = function () {
      var v = window.__wsIntEl;
      if (!v || !v.isConnected || !v.paused || (v.currentSrc || v.src) !== window.__wsIntSrc) return;
      try { var p = v.play(); if (p && p.catch) p.catch(function () {}); } catch (x) {}
    };
  })();
  if (window.__wsYT) return;
  window.__wsYT = 1;
  var KEYS = ['adPlacements', 'playerAds', 'adSlots', 'adBreakHeartbeatParams', 'adBreakParams'];
  var PR = window.__wsPR = window.__wsPR || {};
  /* 直播：不改串流、不限制編碼（直播常常只有 H.264＋AAC，限制了就會「發生錯誤」） */
  var LIVE = window.__wsLIVE = window.__wsLIVE || {};
  /* 安全模式：某部影片在我們的修改下播放出錯時，自動重新載入並對這部影片停用所有串流／編碼修改 */
  function curVid() { try { var u = new URL(location.href); return u.searchParams.get('v') || ((u.pathname.match(/\/(shorts|live)\/([\w-]{11})/) || [])[2]) || ''; } catch (e) { return ''; } }
  function safeNow() { try { var id = curVid(); return !!id && sessionStorage.getItem('__wsSafe') === id; } catch (e) { return false; } }
  function liveNow() {
    if (safeNow()) return true;
    try {
      if (/^\/live\//.test(location.pathname)) return true;
      var id = new URL(location.href).searchParams.get('v');
      return !!(id && LIVE[id]);
    } catch (e) { return false; }
  }
  function prune(o, depth) {
    if (!o || typeof o !== 'object' || (depth || 0) > 6) return o;
    try { if (o.streamingData && o.videoDetails && o.videoDetails.videoId) PR[o.videoDetails.videoId] = o; } catch (e) {}
    /* 有傳統串流網址時，關掉 SABR 新串流，讓播放器改用一般網址（App 才攔截得到可下載的完整網址） */
    try {
      var sd0 = o.streamingData;
      var live0 = o.videoDetails && (o.videoDetails.isLive || o.videoDetails.isLiveContent || o.videoDetails.isPostLiveDvr);
      if (live0 && o.videoDetails.videoId) LIVE[o.videoDetails.videoId] = 1;
      /* 2026-12：YouTube 對舊式串流網址加了驗證（播一陣子就 403），關掉 SABR 會播到一半卡住、YouTube Music 一直跳下一首。
         現在預設保留 SABR（YouTube 自己的播放方式）；只有設定明確要求（yt.sabr === false）才改用舊式網址 */
      if (sd0 && sd0.serverAbrStreamingUrl && !live0 && !safeNow() && window.__wsCfg && window.__wsCfg.yt && window.__wsCfg.yt.sabr === false) {
        var af0 = sd0.adaptiveFormats || [];
        if (af0.length && af0.every(function (f) { return f.url || f.signatureCipher || f.cipher; })) delete sd0.serverAbrStreamingUrl;
      }
    } catch (e) {}
    for (var i = 0; i < KEYS.length; i++) if (KEYS[i] in o) { try { delete o[KEYS[i]]; } catch (e) {} }
    if (o.playerResponse) prune(o.playerResponse, (depth || 0) + 1);
    if (o.response && o.response.playerResponse) prune(o.response.playerResponse, (depth || 0) + 1);
    if (Array.isArray(o)) for (var j = 0; j < o.length && j < 20; j++) prune(o[j], (depth || 0) + 1);
    /* 首頁／搜尋結果裡的贊助內容 */
    if (o.contents && o.contents.sectionListRenderer) cleanList(o.contents.sectionListRenderer.contents);
    return o;
  }
  function cleanList(arr) {
    if (!Array.isArray(arr)) return;
    for (var i = arr.length - 1; i >= 0; i--) {
      var it = arr[i], s = it ? JSON.stringify(Object.keys(it)) : '';
      if (/adSlotRenderer|promotedSparklesWebRenderer|promotedVideoRenderer|compactPromotedVideoRenderer|displayAdRenderer|statementBannerRenderer|inFeedAdLayoutRenderer/.test(s)) arr.splice(i, 1);
    }
  }
  var JP = JSON.parse;
  JSON.parse = function (t, r) {
    var o = JP.call(this, t, r);
    try { if (o && typeof o === 'object' && (o.adPlacements || o.playerAds || o.adSlots || o.playerResponse || o.contents || o.streamingData)) prune(o); } catch (e) {}
    return o;
  };
  try {
    var RJ = Response.prototype.json;
    Response.prototype.json = function () { return RJ.call(this).then(function (o) { try { prune(o); } catch (e) {} return o; }); };
  } catch (e) {}
  ['ytInitialPlayerResponse', 'ytInitialData'].forEach(function (name) {
    var v = window[name];
    try {
      Object.defineProperty(window, name, {configurable: true, get: function () { return v; }, set: function (x) { v = prune(x); }});
      if (v) prune(v);
    } catch (e) {}
  });

  /* 畫面上的廣告元素 */
  var CSS = [
    'ytd-ad-slot-renderer', 'ytm-promoted-sparkles-web-renderer', 'ytd-promoted-sparkles-web-renderer', 'ytm-companion-ad-renderer', 'ytd-companion-slot-renderer',
    'ad-slot-renderer', 'ytm-ad-slot-renderer', 'ytd-in-feed-ad-layout-renderer', 'ytd-banner-promo-renderer', 'ytm-promoted-video-renderer', 'ytd-promoted-video-renderer',
    'ytd-display-ad-renderer', 'ytm-display-ad-renderer', 'ytd-statement-banner-renderer', 'ytm-statement-banner-renderer', 'ytd-video-masthead-ad-v3-renderer',
    'ytd-primetime-promo-renderer', 'ytd-player-legacy-desktop-watch-ads-renderer', '#player-ads', '#masthead-ad', '.ytp-ad-module', '.video-ads', '.ytp-ad-overlay-container',
    '.ytp-ad-image-overlay', 'ytm-item-section-renderer:has(> lazy-list > ad-slot-renderer)', 'ytd-rich-item-renderer:has(ytd-ad-slot-renderer)', 'ytd-merch-shelf-renderer',
    'ytm-merch-shelf-renderer', 'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"]', 'tp-yt-paper-dialog:has(ytd-mealbar-promo-renderer)', 'ytm-mealbar-promo-renderer'
  ].join(',') + '{display:none!important}';
  function addCss() {
    if (document.getElementById('__ws_ytcss')) return;
    var st = document.createElement('style'); st.id = '__ws_ytcss'; st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }
  if (document.documentElement) addCss(); else document.addEventListener('readystatechange', addCss);
  document.addEventListener('DOMContentLoaded', addCss);

  /* 漏網的影片廣告：靜音、快轉到結尾、按「略過」 */
  var skipped = 0;
  function skipNow() {
    addCss();
    var p = document.querySelector('.ad-showing, .ad-interrupting');
    if (!p) {
      if (window.__wsYTmuted) { var mv = document.querySelector('video'); if (mv) { mv.muted = false; mv.playbackRate = 1; } window.__wsYTmuted = 0; }
      return;
    }
    var v = p.querySelector('video') || document.querySelector('video');
    if (v && isFinite(v.duration) && v.duration > 0) { if (!v.muted) window.__wsYTmuted = 1; v.muted = true; try { v.currentTime = Math.max(0, v.duration - 0.05); } catch (e) {} v.playbackRate = 16; }
    var b = document.querySelector('.ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button, .ytm-skip-ad-button, button[class*="skip-ad"], .ytp-ad-skip-button-container button');
    if (b) b.click();
    skipped++;
  }
  /* YouTube Music：取消雙擊縮放的等待（點歌更靈敏），檢查廣告的頻率放慢一點 */
  var isMusic = /^music\./.test(location.hostname);
  if (isMusic) {
    var tm = document.createElement('style'); tm.textContent = 'html,body{touch-action:manipulation!important}*{-webkit-tap-highlight-color:transparent}';
    (document.head || document.documentElement).appendChild(tm);
  }
  setInterval(skipNow, isMusic ? 300 : 120);
  var moAd = new MutationObserver(function () { if (document.querySelector('.ad-showing, .ad-interrupting')) skipNow(); });
  function watchPlayer() { var pl = document.querySelector('.html5-video-player, #movie_player'); if (pl && !pl.__wsObs) { pl.__wsObs = 1; moAd.observe(pl, {attributes: true, attributeFilter: ['class']}); } }
  setInterval(watchPlayer, 500);
  window.__wsYTskipped = function () { return skipped; };

  /* ============================================================
     播放器強化（Morphe 風格）：背景播放、子母畫面、播放速度、循環、
     SponsorBlock 自動跳過贊助片段、預設最高畫質、手勢調亮度／音量、一鍵下載
     ============================================================ */
  var O = Object.assign({bg: true, pip: true, sb: true, q: 'max', gest: true, bar: true, speed: true}, (window.__wsCfg && window.__wsCfg.yt) || {});
  var B = window.WSPage;
  /* 背景播放：讓 YouTube 以為畫面一直在前景，不會自動暫停 */
  if (O.bg) {
    try {
      Object.defineProperty(document, 'hidden', {configurable: true, get: function () { return false; }});
      Object.defineProperty(document, 'visibilityState', {configurable: true, get: function () { return 'visible'; }});
      Object.defineProperty(document, 'webkitHidden', {configurable: true, get: function () { return false; }});
      ['visibilitychange', 'webkitvisibilitychange', 'pagehide', 'blur'].forEach(function (ev) {
        var stop = function (e) { if (e.target === window || e.target === document) e.stopImmediatePropagation(); };
        window.addEventListener(ev, stop, true); document.addEventListener(ev, stop, true);
      });
    } catch (e) {}
  }
  function vid() { return document.querySelector('.html5-video-player video, video'); }
  /* Shorts：在上方放大鏡的右邊放一顆下載按鈕（Shorts 沒有 App 的播放控制層）。
     用畫面位置找出右上角那排按鈕：最右邊是「⋮」，它左邊那顆是搜尋；把下載鈕插在搜尋後面，搜尋就會往左讓位。
     插不進去（版面不是並排）時，改成固定浮在搜尋鈕的左邊。 */
  function shortsDl() {
    var on = /^\/shorts\//.test(location.pathname), b = document.getElementById('__ws_sdl');
    if (!on) { if (b) b.remove(); return; }
    var W = innerWidth, list = [], els = document.querySelectorAll('button, a, [role="button"]');
    for (var i = 0; i < els.length; i++) {
      var e = els[i]; if (e.id === '__ws_sdl' || !e.querySelector('svg, yt-icon, c3-icon')) continue;
      var r = e.getBoundingClientRect();
      if (r.width < 20 || r.width > 80 || r.height < 20 || r.top < 0 || r.top > 90 || r.left < W * 0.55) continue;
      if (list.some(function (x) { return x.e.contains(e) || e.contains(x.e); })) continue;
      list.push({e: e, r: r});
    }
    list.sort(function (x, y) { return x.r.left - y.r.left; });
    var srch = null;
    for (var k = 0; k < list.length; k++) { var lb = (list[k].e.getAttribute('aria-label') || '') + (list[k].e.title || ''); if (/搜尋|搜索|search/i.test(lb)) srch = list[k]; }
    if (!srch) srch = list.length >= 2 ? list[list.length - 2] : null;
    if (!srch) { if (b && b.dataset.fix) return; if (b) b.remove(); return; }
    if (b && b.isConnected && (b.dataset.fix || b.previousElementSibling === srch.e)) {
      if (b.dataset.fix) { b.style.left = Math.max(4, srch.r.left - 46) + 'px'; b.style.top = (srch.r.top + (srch.r.height - 44) / 2) + 'px'; }
      return;
    }
    if (b) b.remove();
    b = document.createElement('button'); b.id = '__ws_sdl'; b.setAttribute('aria-label', '下載');
    b.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 1px 2px rgba(0,0,0,.6))"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>';
    b.setAttribute('style', 'all:unset;box-sizing:border-box;width:44px;height:44px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:none;z-index:2147483000;-webkit-tap-highlight-color:transparent');
    var fire = function (ev) { ev.preventDefault(); ev.stopPropagation(); try { B.ytDl(videoId()); } catch (x) {} };
    b.addEventListener('click', fire, true);
    b.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); }, true);
    b.addEventListener('touchstart', function (ev) { ev.stopPropagation(); }, {capture: true, passive: true});
    srch.e.insertAdjacentElement('afterend', b);
    var r2 = b.getBoundingClientRect();
    /* 檢查有沒有真的排在搜尋鈕右邊同一排；沒有就改用固定位置 */
    if (!(r2.width > 20 && Math.abs(r2.top - srch.r.top) < 30 && r2.left >= srch.r.left)) {
      b.remove(); b.dataset.fix = '1';
      b.style.position = 'fixed'; b.style.left = Math.max(4, srch.r.left - 46) + 'px'; b.style.top = (srch.r.top + (srch.r.height - 44) / 2) + 'px';
      document.documentElement.appendChild(b);
    }
  }
  function videoId() { try { var u = new URL(location.href); return u.searchParams.get('v') || ((u.pathname.match(/\/(shorts|live)\/([\w-]{11})/) || [])[2]) || ''; } catch (e) { return ''; } }
  function toastIn(msg) {
    var pl = document.querySelector('.html5-video-player, #player-container-id') || document.body;
    var t = document.createElement('div');
    t.textContent = msg;
    t.setAttribute('style', 'position:absolute;left:50%;top:14%;transform:translateX(-50%);z-index:2147483646;background:rgba(0,0,0,.72);color:#fff;font:600 13px/1.4 -apple-system,"Noto Sans TC",sans-serif;padding:6px 14px;border-radius:99px;pointer-events:none;transition:opacity .4s');
    pl.appendChild(t); setTimeout(function () { t.style.opacity = 0; }, 1400); setTimeout(function () { t.remove(); }, 1900);
  }
  /* 播放狀態回報給 App（子母畫面、背景播放用）＋速度、畫質、SponsorBlock */
  var lastV = null;
  function hook() {
    var v = vid(); if (!v || v === lastV) return;
    lastV = v;
    ['play', 'playing', 'pause', 'ended', 'loadedmetadata'].forEach(function (ev) {
      v.addEventListener(ev, function () {
        try { if (B && B.video) B.video(!v.paused && !v.ended && !document.querySelector('.ad-showing'), v.videoWidth || 0, v.videoHeight || 0); } catch (e) {}
        if (ev === 'loadedmetadata' && !MUSIC()) { applySpeed(); setQuality(); loadSB(); }
      });
    });
    /* YouTube Music：不強制最高畫質、不改速度、不跳 SponsorBlock 片段（之前強制最高畫質讓 Music 播放卡頓） */
    if (MUSIC()) return;
    v.addEventListener('timeupdate', sbCheck);
    applySpeed(); setQuality(); loadSB();
  }
  function MUSIC() { return /^music\./.test(location.hostname); }
  function getSpeed() { try { return +localStorage.getItem('__wsSpeed') || 1; } catch (e) { return 1; } }
  function setSpeed(n) { try { localStorage.setItem('__wsSpeed', n); } catch (e) {} applySpeed(); }
  function applySpeed() { var v = vid(); if (v && !document.querySelector('.ad-showing') && !W.hold) { var sp = getSpeed(); if (v.playbackRate !== sp) v.playbackRate = sp; } }
  var QMAP = {max: 'highres', 2160: 'hd2160', 1440: 'hd1440', 1080: 'hd1080', 720: 'hd720', 480: 'large', 360: 'medium'};
  var QNAME = {highres: '最高', hd2160: '2160p 4K', hd1440: '1440p', hd1080: '1080p', hd720: '720p', large: '480p', medium: '360p', small: '240p', tiny: '144p', auto: '自動'};
  function ytp() { return document.getElementById('movie_player') || document.querySelector('.html5-video-player'); }
  var UQ = {id: '', q: ''};
  function setQuality(q, user) {
    /* 你手動選的畫質優先（之前會被自動設定蓋回最高畫質） */
    if (user) { UQ.id = videoId(); UQ.q = q; }
    if (!q && UQ.q && UQ.id === videoId()) q = UQ.q;
    q = q || (O.q && O.q !== 'auto' ? QMAP[O.q] || 'highres' : '');
    if (!q) return;
    var p = ytp();
    try {
      if (q === 'highres' && p && p.getAvailableQualityLevels) { var L = p.getAvailableQualityLevels(); if (L && L.length) q = L[0]; }
      if (p && p.setPlaybackQualityRange) p.setPlaybackQualityRange(q, q);
      if (p && p.setPlaybackQuality) p.setPlaybackQuality(q);
      if (user) {
        var HQ2 = {tiny: 144, small: 240, medium: 360, large: 480, hd720: 720, hd1080: 1080, hd1440: 1440, hd2160: 2160, highres: 4320}, now = Date.now();
        localStorage.setItem('yt-player-quality', JSON.stringify({data: JSON.stringify({quality: HQ2[q] || 720, previousQuality: HQ2[q] || 720}), expiration: now + 30 * 864e5, creation: now}));
        /* 有些版本切換後要跳一下才會真的換：往回跳 0.1 秒觸發重新載入 */
        var v = vid(); if (v) setTimeout(function () { try { v.currentTime = Math.max(0, v.currentTime - 0.1); } catch (e) {} }, 300);
      }
    } catch (e) {}
  }
  var SB = {id: '', segs: []};
  function loadSB() {
    if (!O.sb) return;
    var id = videoId(); if (!id || SB.id === id) return;
    SB.id = id; SB.segs = [];
    fetch('https://sponsor.ajay.app/api/skipSegments?videoID=' + id + '&categories=' + encodeURIComponent('["sponsor","selfpromo","interaction","intro","outro","preview","music_offtopic"]'))
      .then(function (r) { return r.ok ? r.json() : []; }).then(function (a) { if (SB.id === id) { SB.segs = (a || []).map(function (x) { return {s: x.segment[0], e: x.segment[1], c: x.category, done: false}; }); W.drawSegs && W.drawSegs(); } }).catch(function () {});
  }
  var SBNAME = {sponsor: '業配', selfpromo: '自我推廣', interaction: '訂閱提醒', intro: '開場', outro: '片尾', preview: '預告', music_offtopic: '非音樂片段'};
  var SBCOL = {sponsor: '#00d400', selfpromo: '#ffff00', interaction: '#cc00ff', intro: '#00ffff', outro: '#0202ed', preview: '#008fd6', music_offtopic: '#ff9900'};
  function sbCheck() {
    var v = this; if (!O.sb || !SB.segs.length || document.querySelector('.ad-showing')) return;
    var t = v.currentTime;
    for (var i = 0; i < SB.segs.length; i++) {
      var g = SB.segs[i];
      if (t >= g.s && t < g.e - 0.3) { v.currentTime = g.e; if (!g.done) { g.done = true; W.flash('已跳過' + (SBNAME[g.c] || '片段')); } break; }
    }
  }
  /* YouTube 內建的 Gemini「詢問」與「生成影片摘要」：App 有自己的 AI 摘要，這些按鈕和面板一律藏起來（之前點說明欄會跑出來） */
  var ASK_RE = /^(詢問|询问|Ask|提問|生成影片摘要|生成视频摘要|產生影片摘要|Summarize( this)? video|Summarise( this)? video|問問 Gemini|询问 Gemini|Ask Gemini|動画を要約|동영상 요약)$/i;
  function hideAsk() {
    if (/^music\./.test(location.hostname)) return;
    var els = document.querySelectorAll('button,[role="button"],ytm-button-renderer,yt-button-view-model,ytm-chip-cloud-chip-renderer,.yt-spec-button-shape-next');
    for (var i = 0; i < els.length; i++) {
      var el = els[i]; if (el.__wsAsk) continue;
      var t = (el.getAttribute('aria-label') || el.textContent || '').trim();
      if (t.length < 40 && ASK_RE.test(t)) {
        el.__wsAsk = 1;
        var box = el.closest('ytm-button-renderer,yt-button-view-model,button-view-model,ytm-chip-cloud-chip-renderer,.ytm-chip') || el;
        box.style.setProperty('display', 'none', 'important');
      }
    }
    /* 已經打開的「詢問關於這部影片的問題」面板：關掉 */
    var hs = document.querySelectorAll('ytm-engagement-panel-title-header-renderer, .engagement-panel-section-list-header, h2, h3');
    for (var j = 0; j < hs.length; j++) {
      var tx = (hs[j].textContent || '').trim();
      if (/^(詢問關於這部影片的問題|询问关于此视频的问题|Ask about this video|Ask questions about this video)/i.test(tx)) {
        var pn = hs[j].closest('ytm-engagement-panel, ytm-engagement-panel-section-list-renderer, .engagement-panel-container, bottom-sheet-container, [role="dialog"]');
        if (pn) { var cl = pn.querySelector('button[aria-label*="關閉"], button[aria-label*="Close"], button[aria-label*="关闭"]'); if (cl) cl.click(); else pn.style.setProperty('display', 'none', 'important'); }
      }
    }
  }
  setInterval(function () { hook(); skin(); try { hideAsk(); } catch (e) {} }, 600);

  /* 子母畫面時，只顯示影片 */
  var pipCss = null;
  window.__wsYTpip = function (on) {
    if (on) {
      if (!pipCss) { pipCss = document.createElement('style'); pipCss.textContent = 'html.__wspip video{position:fixed!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;z-index:2147483647!important;object-fit:contain!important;background:#000!important;transform:none!important}html.__wspip,html.__wspip body{overflow:hidden!important;background:#000!important}html.__wspip #__ws_skin{display:none!important}'; document.documentElement.appendChild(pipCss); }
      document.documentElement.classList.add('__wspip');
    } else document.documentElement.classList.remove('__wspip');
  };

  /* ============================================================
     影片編碼偏好：不用 AV1（手機上很多無法合併存檔）；「相容模式」只用 H.264＋AAC（下載成 MP4）
     ============================================================ */
  try {
    var GC = window.__wsCfg && window.__wsCfg.grab;
    var CODEC = GC ? (GC.codec === 'mp4' ? 'mp4' : 'webm') : (O.codec || 'vp9');
    [window.MediaSource, window.ManagedMediaSource].forEach(function (MS) {
      if (!MS || !MS.isTypeSupported || MS.__wsPatched) return;
      var its = MS.isTypeSupported.bind(MS);
      MS.isTypeSupported = function (t) {
        t = String(t || '');
        if (!GC && liveNow()) return its(t);
        /* mp4：H.264／AV1＋AAC（4K 用 AV1 才能放進 MP4）；webm：VP9＋Opus；h264：只用 H.264（最高 1080p） */
        if (CODEC === 'mp4') { if (/webm|vp0?9|vp8|opus/i.test(t)) return false; return its(t); }
        if (/av01/i.test(t)) return false;
        if (CODEC === 'h264' && /webm|vp0?9|vp8|opus/i.test(t)) return false;
        if (CODEC === 'webm' && /mp4|avc1|mp4a/i.test(t)) return false;
        return its(t);
      };
      MS.__wsPatched = 1;
    });
  } catch (e) {}

  /* ============================================================
     串流嗅探備援：YouTube 播放器實際抓的影像／聲音網址，交給 App 下載用
     ============================================================ */
  var seenS = {};
  function noteStream(u) {
    try {
      u = String(u && u.url || u || '');
      if (u.indexOf('googlevideo.com/videoplayback') < 0) return;
      var m = u.match(/[?&]itag=(\d+)/), k = (m ? m[1] : '') + '|' + videoId();
      if (seenS[k] && Date.now() - seenS[k] < 20000) return;
      seenS[k] = Date.now();
      if (B && B.ytStream) B.ytStream(u);
    } catch (e) {}
  }
  try {
    var XO = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (m, u) { noteStream(u); return XO.apply(this, arguments); };
    var F0 = window.fetch;
    if (F0) window.fetch = function (r) { noteStream(r); return F0.apply(this, arguments); };
  } catch (e) {}

  /* 影片資訊（各畫質、大小、編碼）回報給 App 的下載面板 */
  window.__wsYTinfo = function () {
    var id = videoId(); if (!id) return;
    var r = null;
    try { var p = ytp(); if (p && p.getPlayerResponse) r = p.getPlayerResponse(); } catch (e) {}
    if (!r || !r.videoDetails || r.videoDetails.videoId !== id) r = PR[id] || null;
    if (!r) { try { var ip = window.ytInitialPlayerResponse; if (ip && ip.videoDetails && ip.videoDetails.videoId === id) r = ip; } catch (e) {} }
    var v = vid(), out = {id: id, details: {}, formats: [], hls: '', live: false, levels: []};
    if (r) {
      var vd = r.videoDetails || {}, sd = r.streamingData || {};
      out.details = {title: vd.title || '', author: vd.author || '', lengthSeconds: +vd.lengthSeconds || 0};
      out.formats = (sd.adaptiveFormats || []).concat(sd.formats || []).map(function (f) {
        return {itag: f.itag, mimeType: f.mimeType || '', height: f.height || 0, width: f.width || 0, fps: f.fps || 0, bitrate: f.bitrate || 0, contentLength: +f.contentLength || 0,
          approxDurationMs: +f.approxDurationMs || 0, qualityLabel: f.qualityLabel || '', audioQuality: f.audioQuality || '', direct: !!f.url};
      });
      out.hls = sd.hlsManifestUrl || '';
      out.live = !!vd.isLive;
      try { out.visitor = (window.ytcfg && ytcfg.get && ytcfg.get('VISITOR_DATA')) || ''; } catch (e) {}
      out.sabr = !!sd.serverAbrStreamingUrl;
      try {
        out.captions = (((r.captions || {}).playerCaptionsTracklistRenderer || {}).captionTracks || []).map(function (t) {
          return {lang: t.languageCode, kind: t.kind || '', url: t.baseUrl, name: t.name && (t.name.simpleText || (t.name.runs || []).map(function (x) { return x.text; }).join(''))};
        });
      } catch (e) {}
    }
    if (!out.details.title) { var tt = document.querySelector('.slim-video-information-title, h1.title, h2.slim-video-metadata-title-modern'); out.details.title = tt ? tt.textContent.trim() : (document.title || '').replace(/ - YouTube$/, ''); }
    if (!out.details.lengthSeconds && v && isFinite(v.duration)) out.details.lengthSeconds = Math.round(v.duration);
    try { out.levels = ytp().getAvailableQualityLevels() || []; } catch (e) {}
    try { if (B && B.ytInfo) B.ytInfo(id, JSON.stringify(out)); } catch (e) {}
    return out;
  };

  /* 下載前準備：請播放器切到指定畫質、靜音播放幾秒，讓 App 攔截到該畫質的串流網址，之後恢復原狀 */
  var prepT = 0, prepSt = null;
  window.__wsYTprep = function (q) {
    if (q === '__done') { window.__wsYTprepDone(); return 'done'; }
    var p = ytp(), v = vid(); if (!v) return 'noplayer';
    if (!prepSt) prepSt = {muted: v.muted, paused: v.paused, t: v.currentTime, q: ''};
    try { prepSt.q = prepSt.q || (p.getPlaybackQuality ? p.getPlaybackQuality() : ''); } catch (e) {}
    v.muted = true;
    try { if (q && p && p.setPlaybackQualityRange) { p.setPlaybackQualityRange(q, q); if (p.setPlaybackQuality) p.setPlaybackQuality(q); } } catch (e) {}
    var pr = v.play(); if (pr && pr.catch) pr.catch(function () {});
    setTimeout(function () {
      try {
        var b = v.buffered, end = b.length ? b.end(b.length - 1) : v.currentTime, d = v.duration || 0;
        var to = end - v.currentTime > 20 ? v.currentTime + 45 : end + 2;
        if (d && to < d - 3) v.currentTime = to;
      } catch (e) {}
    }, 500);
    clearTimeout(prepT);
    prepT = setTimeout(window.__wsYTprepDone, 12000);
    return 'ok';
  };
  window.__wsYTprepDone = function () {
    clearTimeout(prepT);
    var v = vid(), st = prepSt; prepSt = null;
    if (!v || !st) return;
    try { v.currentTime = st.t; } catch (e) {}
    v.muted = st.muted;
    if (st.paused) v.pause();
    setQuality();
  };

  /* Return YouTube Dislike：顯示按讚／倒讚數 */
  var RYD = {id: '', txt: ''};
  function loadRyd() {
    if (O.ryd === false) return;
    var id = videoId(); if (!id || RYD.id === id) return;
    RYD.id = id; RYD.txt = '';
    fetch('https://returnyoutubedislikeapi.com/votes?videoId=' + id).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (j && RYD.id === id) RYD.txt = '👍 ' + num(j.likes) + '　👎 ' + num(j.dislikes);
    }).catch(function () {});
  }
  function num(n) { n = +n || 0; return n >= 1e8 ? (n / 1e8).toFixed(1) + '億' : n >= 1e4 ? (n / 1e4).toFixed(n >= 1e5 ? 0 : 1) + '萬' : String(n); }

  /* 隱藏 Shorts（可在設定關閉） */
  if (O.noShorts) {
    var shc = document.createElement('style');
    shc.textContent = 'ytm-reel-shelf-renderer,ytm-shorts-lockup-view-model,ytd-reel-shelf-renderer,ytm-pivot-bar-item-renderer:has(.pivot-shorts),ytd-rich-shelf-renderer[is-shorts],grid-shelf-view-model:has(ytm-shorts-lockup-view-model){display:none!important}';
    (document.head || document.documentElement).appendChild(shc);
  }

  /* ============================================================
     播放器（Morphe 風格）：控制層獨立放在整個網頁最上層，不會被 YouTube 自己的觸控攔截。
     點一下顯示／隱藏控制列、兩側雙擊快退／快轉（可連點累加）、長按 2 倍速、左右滑拖曳進度、
     左半邊上下滑調亮度、右半邊上下滑調音量、中間往上滑全螢幕／往下滑離開全螢幕、
     速度、畫質、循環、子母畫面、下載、SponsorBlock 片段標示、全螢幕（App 原生橫向）
     ============================================================ */
  /* YouTube 啟用 Trusted Types，直接設 innerHTML 會被擋（這是之前控制列完全沒出現的原因）：
     先試建立允許的政策，不行就用自己的小型解析器逐一建立元素 */
  var TTP = null;
  try { if (window.trustedTypes && trustedTypes.createPolicy) TTP = trustedTypes.createPolicy('wsskin' + Math.random().toString(36).slice(2, 7), {createHTML: function (x) { return x; }}); } catch (e) { TTP = null; }
  function buildInto(root, html) {
    var re = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g, m, stack = [root], NS = 'http://www.w3.org/2000/svg';
    while ((m = re.exec(html))) {
      var top = stack[stack.length - 1];
      if (m[5] != null) { top.appendChild(document.createTextNode(m[5].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'))); continue; }
      if (m[1]) { if (stack.length > 1) stack.pop(); continue; }
      var tag = m[2], svg = tag === 'svg' || top.namespaceURI === NS;
      var el = svg ? document.createElementNS(NS, tag) : document.createElement(tag), ar = /([\w:-]+)(?:="([^"]*)")?/g, a;
      while ((a = ar.exec(m[3]))) el.setAttribute(a[1], a[2] == null ? '' : a[2]);
      top.appendChild(el);
      if (!m[4] && !/^(br|img|input|hr)$/i.test(tag)) stack.push(el);
    }
  }
  function setH(el, html) {
    if (TTP) { try { el.innerHTML = TTP.createHTML(html); return; } catch (e) {} }
    try { el.innerHTML = html; return; } catch (e) {}
    while (el.firstChild) el.removeChild(el.firstChild);
    buildInto(el, html);
  }
  window.__wsSetH = setH;
  /* 不讓 YouTube 的 Service Worker 接管頁面（否則 App 沒辦法在頁面載入時插入去廣告與播放器程式） */
  try {
    if (navigator.serviceWorker) {
      navigator.serviceWorker.register = function () { return Promise.reject(new Error('disabled')); };
      navigator.serviceWorker.getRegistrations().then(function (rs) { rs.forEach(function (r) { r.unregister(); }); }).catch(function () {});
    }
  } catch (e) {}

  var W = {flash: function (m) { var f = W.sh && W.sh.getElementById('flash'); if (!f) return; f.textContent = m; f.classList.add('on'); clearTimeout(W.ft); W.ft = setTimeout(function () { f.classList.remove('on'); }, 1300); }};
  var ICON = {
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/>',
    rew0: '<path d="M12 6.2a6.8 6.8 0 1 1-6.8 6.8"/><path d="M12.6 2.8 9.2 6.2l3.4 3.4"/>',
    fwd0: '<path d="M12 6.2a6.8 6.8 0 1 0 6.8 6.8"/><path d="M11.4 2.8l3.4 3.4-3.4 3.4"/>',
    rew10: '<path d="M12 5.4A7.6 7.6 0 1 1 5.4 9.2" stroke-width="1.9"/><path d="M8.7 5.4 12.7 2.9v5z" fill="currentColor" stroke="currentColor" stroke-width=".8" stroke-linejoin="round"/><text x="12" y="15.7" text-anchor="middle" font-size="7.2" font-weight="800" font-family="system-ui,-apple-system,Roboto,sans-serif" fill="currentColor" stroke="none" letter-spacing="-.3">10</text>',
    fwd10: '<path d="M12 5.4A7.6 7.6 0 1 0 18.6 9.2" stroke-width="1.9"/><path d="M15.3 5.4 11.3 2.9v5z" fill="currentColor" stroke="currentColor" stroke-width=".8" stroke-linejoin="round"/><text x="12" y="15.7" text-anchor="middle" font-size="7.2" font-weight="800" font-family="system-ui,-apple-system,Roboto,sans-serif" fill="currentColor" stroke="none" letter-spacing="-.3">10</text>',
    full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', exit: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M2.5 12h3M18.5 12h3M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1"/>',
    loop: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
    pip: '<rect x="2.5" y="4" width="19" height="16" rx="2"/><rect x="12" y="11" width="7" height="6" rx="1" fill="currentColor"/>',
    dl: '<path d="M12 4v11M7 10l5 5 5-5"/><path d="M5 20h14"/>', next: '<path d="M6 5l9 7-9 7z" fill="currentColor" stroke="none"/><path d="M18 5v14"/>',
    prev: '<path d="M18 5L9 12l9 7z" fill="currentColor" stroke="none"/><path d="M6 5v14"/>',
    fill: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10V8.5h2M17 10V8.5h-2M7 14v1.5h2M17 14v1.5h-2"/>',
    cc: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M10.5 10.2a2.4 2.4 0 1 0 0 3.6M17 10.2a2.4 2.4 0 1 0 0 3.6"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    fav: '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
    favOn: '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="currentColor"/>',
    mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke-linejoin="round"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
    vol: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke-linejoin="round"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>', more: '<circle cx="12" cy="5.5" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="18.5" r="1.4" fill="currentColor"/>'
  };
  function ic(n) { return '<svg viewBox="0 0 24 24">' + ICON[n] + '</svg>'; }
  function fmt(t) { t = Math.max(0, Math.floor(t || 0)); var hh = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), ss = t % 60; return (hh ? hh + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (ss < 10 ? '0' : '') + ss; }
  var skinCss = null, FS = {on: false, saved: []};
  function playerEl() { return ytp() || (vid() && vid().parentElement); }

  /* 全螢幕：把 YouTube 的播放器固定成整個畫面，App 端同時把這個瀏覽器放大到全螢幕並轉橫向 */
  function setFs(on, fromNative) {
    if (FS.on === on) return;
    FS.on = on;
    var p = playerEl();
    if (on) {
      FS.saved = [];
      window.scrollTo(0, 0);
      for (var el = p; el && el !== document.documentElement && el !== document.body; el = el.parentElement) {
        FS.saved.push([el, el.getAttribute('style')]);
        el.style.setProperty('transform', 'none', 'important');
        el.style.setProperty('filter', 'none', 'important');
        el.style.setProperty('contain', 'none', 'important');
        el.style.setProperty('will-change', 'auto', 'important');
        el.style.setProperty('z-index', '2147483000', 'important');
      }
      if (p) ['position:fixed', 'left:0', 'top:0', 'right:0', 'bottom:0', 'width:100vw', 'height:100vh', 'max-width:none', 'max-height:none', 'margin:0', 'background:#000'].forEach(function (d) { var kv = d.split(':'); p.style.setProperty(kv[0], kv[1], 'important'); });
      document.documentElement.classList.add('__wsfs');
    } else {
      FS.saved.forEach(function (x) { if (x[1] == null) x[0].removeAttribute('style'); else x[0].setAttribute('style', x[1]); });
      FS.saved = [];
      document.documentElement.classList.remove('__wsfs');
    }
    var v = vid();
    try { if (!fromNative && B && B.fullscreen) B.fullscreen(on, !v || !v.videoHeight || v.videoWidth >= v.videoHeight); } catch (e) {}
    setTimeout(function () { try { window.dispatchEvent(new Event('resize')); } catch (e) {} }, 250);
    if (W.syncFs) W.syncFs();
  }
  window.__wsYTfs = function (on) { setFs(!!on, true); };

  function skin() {
    var host = document.getElementById('__ws_skin');
    var p = playerEl();
    /* Shorts 用 YouTube 自己的介面（愛心、留言、分享、訂閱都要能按），不蓋上 App 的播放控制 */
    var shorts = /^\/shorts\//.test(location.pathname) || /^music\./.test(location.hostname);   /* YouTube Music 也用它自己的播放介面 */
    document.documentElement.classList.toggle('__wsshorts', /^\/shorts\//.test(location.pathname));
    try { shortsDl(); } catch (e) {}
    if (O.skin === false || !videoId() || !p || shorts) {
      if (host) host.style.display = 'none';
      document.documentElement.classList.remove('__wsskin');
      if (FS.on && (!videoId() || shorts)) setFs(false);
      return;
    }
    if (!skinCss) {
      skinCss = document.createElement('style');
      skinCss.textContent = 'html.__wsskin .player-controls-background,html.__wsskin .player-controls-content,html.__wsskin .player-controls-top,html.__wsskin .player-controls-bottom,html.__wsskin .player-controls-middle,' +
        'html.__wsskin .ytp-chrome-bottom,html.__wsskin .ytp-chrome-top,html.__wsskin .ytp-gradient-top,html.__wsskin .ytp-gradient-bottom,html.__wsskin .ytp-large-play-button,html.__wsskin .ytm-autonav-bar,' +
        'html.__wsskin .player-middle-controls,html.__wsskin .ytwPlayerMiddleControlsHost,html.__wsskin ytm-player-controls-overlay,html.__wsskin .ytp-paid-content-overlay,html.__wsskin .ytp-ce-element,html.__wsskin .ytp-pause-overlay,' +
        'html.__wsskin .ytp-spinner,html.__wsskin .ytm-player-error-overlay-renderer-host:empty{display:none!important}' +
        'html.__wsskin.__wsad video{opacity:0!important}' +
        'html.__wsfs,html.__wsfs body{overflow:hidden!important;background:#000!important}' +
        'html.__wsfs .html5-video-container{position:absolute!important;inset:0!important;width:100%!important;height:100%!important}' +
        'html.__wsfs .html5-video-player video{position:absolute!important;left:0!important;top:0!important;width:100%!important;height:100%!important;object-fit:contain!important;transform:none!important}' +
        'html.__wsfs.__wsfill .html5-video-player video{object-fit:cover!important}' +
        'html.__wsshorts #__ws_skin{display:none!important;pointer-events:none!important}' +
        /* YouTube 自己的「取消靜音」小框（被 App 的播放控制蓋住按不到）：改用 App 的 */
        'html.__wsskin .ytp-unmute,html.__wsskin .ytmUnmuteButton,html.__wsskin ytm-unmute-button,html.__wsskin .ytp-unmute-inner,html.__wsskin .unmute-button,html.__wsskin .ytwPlayerUnmuteButtonHost{display:none!important}' +
        'html.__wserr #__ws_skin{display:none!important}html.__wserr.__wsskin .ytm-player-error-overlay-renderer-host{display:block!important}';
      (document.head || document.documentElement).appendChild(skinCss);
    }
    document.documentElement.classList.add('__wsskin');
    if (host) { if (host.parentNode !== document.documentElement) document.documentElement.appendChild(host); return; }
    host = document.createElement('div'); host.id = '__ws_skin';
    host.setAttribute('style', 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483646;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;display:none');
    /* 觸控事件只給我們的播放器，不讓 YouTube 收到（避免被它攔截） */
    ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu'].forEach(function (ev) {
      host.addEventListener(ev, function (e) { e.stopPropagation(); if (ev === 'contextmenu') e.preventDefault(); });
    });
    var sh = host.attachShadow({mode: 'open'}); W.sh = sh;
    setH(sh, '<style>' +
      ':host{all:initial}*{box-sizing:border-box;font-family:-apple-system,"Noto Sans TC",Roboto,sans-serif}' +
      '.root{position:absolute;inset:0;color:#fff;overflow:hidden;touch-action:none}' +
      '.ui{position:absolute;inset:0;opacity:0;transition:opacity .2s;pointer-events:none;background:rgba(0,0,0,.42)}' +
      '.root.show .ui{opacity:1;pointer-events:auto}' +
      'button{border:0;background:none;color:#fff;padding:0;display:grid;place-items:center;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
      'svg{width:22px;height:22px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
      '.top{position:absolute;left:6px;right:6px;top:4px;display:flex;align-items:center;gap:2px}' +
      '.top .t{flex:1;min-width:0;padding-left:6px}.top .t b{display:block;font:600 13.5px/1.3 sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 3px #000}' +
      '.top .t small{display:block;font:500 11px/1.3 sans-serif;opacity:.85;white-space:nowrap}' +
      '.top button{width:38px;height:38px;border-radius:50%}.top button:active,.row button:active{background:rgba(255,255,255,.2)}' +
      '.chip{font:800 12px/1 sans-serif;padding:7px 9px!important;width:auto!important;height:auto!important;border-radius:99px!important;background:rgba(255,255,255,.16)!important}.chip.on{background:#fff!important;color:#111}' +
      '.mid{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;align-items:center;gap:clamp(6px,3.2vw,34px);max-width:100%}' +
      '.mid button{flex:none;width:clamp(38px,11vw,48px);height:clamp(38px,11vw,48px);border-radius:50%;background:rgba(0,0,0,.34);box-shadow:0 2px 10px rgba(0,0,0,.25);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}' +
      '.mid button svg{width:55%;height:55%}.mid .pp{width:clamp(54px,16vw,66px);height:clamp(54px,16vw,66px);background:rgba(0,0,0,.45)}.mid .pp svg{width:50%;height:50%}' +
      '.mid .sk{position:relative;width:clamp(44px,12.5vw,54px);height:clamp(44px,12.5vw,54px)}.mid .sk svg{width:70%;height:70%;overflow:visible}' +
      '.mid .sk i{position:absolute;left:0;right:0;top:57%;transform:translateY(-50%);text-align:center;font:800 clamp(8.5px,2.4vw,11px)/1 sans-serif;font-style:normal;letter-spacing:-.3px;pointer-events:none}' +
      '.mid .nv svg{width:46%;height:46%}' +
      '.bot{position:absolute;left:0;right:0;bottom:0;padding:0 12px 4px}' +
      '.row{display:flex;align-items:center;gap:6px;font:600 12px/1 sans-serif;text-shadow:0 1px 2px #000}.row .g{flex:1}.row button{width:38px;height:38px;border-radius:50%}' +
      '.bar{position:relative;height:24px;display:flex;align-items:center;cursor:pointer}' +
      '.tr{position:absolute;left:0;right:0;height:3px;border-radius:3px;background:rgba(255,255,255,.3);overflow:hidden;transition:height .15s}.bar.drag .tr{height:6px}' +
      '.bf{position:absolute;left:0;top:0;bottom:0;background:rgba(255,255,255,.45)}.pl{position:absolute;left:0;top:0;bottom:0;background:#f03}' +
      '.sg{position:absolute;top:0;bottom:0;opacity:.9}' +
      '.kn{position:absolute;width:13px;height:13px;border-radius:50%;background:#f03;margin-left:-6.5px;transition:transform .15s}.bar.drag .kn{transform:scale(1.4)}' +
      '.root:not(.show) .mini{opacity:1}.mini{position:absolute;left:0;right:0;bottom:0;height:2px;background:rgba(255,255,255,.2);opacity:0;pointer-events:none}.mini i{position:absolute;left:0;top:0;bottom:0;background:#f03}' +
      '.ripple{position:absolute;top:0;bottom:0;width:40%;display:flex;align-items:center;justify-content:center;font:800 13px/1.3 sans-serif;background:rgba(255,255,255,.14);opacity:0;transition:opacity .3s;pointer-events:none;flex-direction:column;gap:6px;text-align:center}' +
      '.ripple.l{left:0;border-radius:0 50% 50% 0/0 50% 50% 0}.ripple.r{right:0;border-radius:50% 0 0 50%/50% 0 0 50%}.ripple.on{opacity:1}.ripple svg{width:30px;height:30px}' +
      '.lvl{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);background:rgba(0,0,0,.6);border-radius:14px;padding:10px 16px;display:none;align-items:center;gap:10px;font:700 13px/1 sans-serif;pointer-events:none}.lvl.on{display:flex}' +
      '.lvl .tk{width:110px;height:4px;border-radius:4px;background:rgba(255,255,255,.3);overflow:hidden}.lvl .tk i{display:block;height:100%;background:#fff}' +
      '.flash{position:absolute;left:50%;top:16%;transform:translateX(-50%);background:rgba(0,0,0,.72);padding:7px 14px;border-radius:99px;font:700 13px/1.3 sans-serif;opacity:0;transition:opacity .25s;pointer-events:none;white-space:nowrap}.flash.on{opacity:1}' +
      '.spin{position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px;border-radius:50%;border:4px solid rgba(255,255,255,.25);border-top-color:#fff;animation:sp .8s linear infinite;display:none;pointer-events:none}.spin.on{display:block}@keyframes sp{to{transform:rotate(360deg)}}' +
      '.adc{position:absolute;inset:0;z-index:5;background:#000;display:none;align-items:center;justify-content:center;font:700 14px/1.5 sans-serif;color:#ddd;flex-direction:column;gap:10px}.adc.on{display:flex}' +
      '.sheet{position:absolute;left:0;right:0;bottom:0;max-height:78%;overflow:auto;background:rgba(24,24,24,.97);border-radius:16px 16px 0 0;padding:6px 6px 10px;transform:translateY(105%);transition:transform .22s;z-index:6}.sheet.on{transform:none}' +
      '.sheet h4{margin:6px 12px 8px;font:800 14px/1.3 sans-serif}.sheet button{width:100%;justify-content:flex-start;display:flex;gap:12px;font:600 14px/1 sans-serif;padding:12px 14px;border-radius:10px;text-align:left}.sheet button.on{color:#ff6b6b}.sheet button:active{background:rgba(255,255,255,.1)}' +
      '.sheet .sub{margin-left:auto;opacity:.6;font-weight:500}' +
      '.scrim{position:absolute;inset:0;z-index:5;display:none}.scrim.on{display:block}' +
      '.prev{position:absolute;bottom:52px;left:50%;transform:translateX(-50%);font:800 22px/1 sans-serif;text-shadow:0 2px 6px #000;opacity:0;pointer-events:none;background:rgba(0,0,0,.5);padding:8px 14px;border-radius:12px}.prev.on{opacity:1}' +
      '.lockb{position:absolute;left:12px;top:50%;transform:translateY(-50%);width:42px;height:42px;border-radius:50%;background:rgba(0,0,0,.4);display:none}.root.locked .lockb{display:grid}.root.locked .ui{display:none}' +
      '.fsOnly{display:none!important}:host(.fs) .fsOnly{display:grid!important}' +
      '.mutb{position:absolute;left:10px;top:50px;z-index:4;display:none!important;align-items:center;gap:6px;width:auto!important;height:34px;padding:0 12px 0 9px!important;border-radius:99px;background:rgba(0,0,0,.62)!important;font:700 12.5px/1 sans-serif;color:#fff}' +
      '.mutb.on{display:flex!important}.mutb svg{width:19px;height:19px}.root.show .mutb span{display:none}.root.show .mutb{padding:0 9px!important}' +
      '#fav.on{color:#ffcf4a}' +
      '</style><div class="root" id="root">' +
      '<div class="ripple l" id="rl"></div><div class="ripple r" id="rr"></div>' +
      '<div class="lvl" id="lvl"><span id="lvlI"></span><div class="tk"><i id="lvlB"></i></div><span id="lvlT"></span></div><div class="spin" id="spin"></div>' +
      '<div class="adc" id="adc"><div class="spin on" style="position:static;margin:0"></div>正在略過廣告…</div>' +
      '<div class="ui" id="ui"><div class="top"><button id="mn" class="fsOnly" title="離開全螢幕">' + ic('down') + '</button><div class="t"><b id="tt"></b><small id="tl"></small></div>' +
      '<button class="chip" id="sp">1×</button><button id="lp" title="循環">' + ic('loop') + '</button>' +
      '<button id="pp2" title="子母畫面">' + ic('pip') + '</button><button id="dl" title="下載">' + ic('dl') + '</button><button id="mo" title="更多">' + ic('more') + '</button></div>' +
      '<div class="mid"><button id="pv2" class="nv" title="上一部">' + ic('prev') + '</button><button class="sk" id="rw">' + ic('rew10') + '</button><button class="pp" id="pp">' + ic('play') + '</button><button class="sk" id="fw">' + ic('fwd10') + '</button><button id="nx" class="nv" title="下一部">' + ic('next') + '</button></div>' +
      '<div class="bot"><div class="bar" id="bar"><div class="tr"><div class="bf" id="bf"></div><div id="segs"></div><div class="pl" id="pl"></div></div><div class="kn" id="kn"></div></div>' +
      '<div class="row"><span id="tm">0:00 / 0:00</span><span class="g"></span><span id="sb"></span><button id="fill" class="fsOnly" title="填滿螢幕">' + ic('fill') + '</button><button id="lk" class="fsOnly" title="鎖定畫面">' + ic('lock') + '</button><button id="cc" title="字幕">' + ic('cc') + '</button><button id="q" title="畫質">' + ic('gear') + '</button><button id="fav" title="收藏">' + ic('fav') + '</button><button id="fs" title="全螢幕">' + ic('full') + '</button></div></div></div>' +
      '<div class="mini" id="mini"><i id="miniB"></i></div><button class="lockb" id="ulk">' + ic('unlock') + '</button><button class="mutb" id="mutb" title="取消靜音">' + ic('mute') + '<span>點一下開聲音</span></button>' +
      '<div class="scrim" id="scrim"></div><div class="sheet" id="sheet"></div><div class="prev" id="pvw"></div><div class="flash" id="flash"></div></div>');
    document.documentElement.appendChild(host);
    var $ = function (id) { return sh.getElementById(id); };
    var root = $('root'), hideT = 0;
    function show(keep) { root.classList.add('show'); clearTimeout(hideT); if (!keep) hideT = setTimeout(function () { var v = vid(); if (v && !v.paused && !$('sheet').classList.contains('on')) root.classList.remove('show'); }, 3000); }
    function hide() { root.classList.remove('show'); closeSheet(); }
    W.show = show;
    function toggle() { var v = vid(); if (!v) return; if (v.paused) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } else v.pause(); }
    function seekBy(d) { var v = vid(); if (v) v.currentTime = Math.max(0, Math.min((v.duration || 0) - 0.5, v.currentTime + d)); }
    function clickYt(sel) { var b = document.querySelector(sel); if (b) { b.click(); return true; } return false; }
    $('pp').onclick = function (e) { e.stopPropagation(); toggle(); show(); };
    $('rw').onclick = function (e) { e.stopPropagation(); seekBy(-10); W.flash('-10 秒'); show(); };
    $('fw').onclick = function (e) { e.stopPropagation(); seekBy(10); W.flash('+10 秒'); show(); };
    $('nx').onclick = function (e) { e.stopPropagation(); var p = ytp(); try { if (p && p.nextVideo) p.nextVideo(); else clickYt('.player-controls-middle-core-buttons button:last-child, .ytp-next-button'); } catch (x) {} };
    $('pv2').onclick = function (e) { e.stopPropagation(); var v = vid(); if (v && v.currentTime > 5) { v.currentTime = 0; return; } try { history.back(); } catch (x) {} };
    function spTxt() { var s = getSpeed(); $('sp').textContent = s + '×'; $('sp').classList.toggle('on', s !== 1); }
    spTxt();
    function closeSheet() { $('sheet').classList.remove('on'); $('scrim').classList.remove('on'); }
    $('scrim').onclick = function (e) { e.stopPropagation(); closeSheet(); };
    function sheet(title, items) {
      var m = $('sheet'); while (m.firstChild) m.removeChild(m.firstChild); m.appendChild(document.createElement('h4')); m.firstChild.textContent = title;
      items.forEach(function (it) {
        var b = document.createElement('button'); b.textContent = it[0]; if (it[2]) b.className = 'on';
        if (it[3]) { var s2 = document.createElement('span'); s2.className = 'sub'; s2.textContent = it[3]; b.appendChild(s2); }
        b.onclick = function (e) { e.stopPropagation(); closeSheet(); it[1](); show(); }; m.appendChild(b);
      });
      m.classList.add('on'); $('scrim').classList.add('on'); show(true);
    }
    $('sp').onclick = function (e) { e.stopPropagation(); var cur = getSpeed(); sheet('播放速度', [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4].map(function (n) { return [n + '×' + (n === 1 ? '（正常）' : ''), function () { setSpeed(n); spTxt(); W.flash('播放速度 ' + n + '×'); }, n === cur]; })); };
    $('q').onclick = function (e) {
      e.stopPropagation(); var p = ytp(), L = [], cur = '';
      try { L = p.getAvailableQualityLevels() || []; cur = p.getPlaybackQuality(); } catch (x) {}
      if (!L.length) { W.flash('這部影片無法選擇畫質'); return; }
      sheet('畫質', L.map(function (q) { return [QNAME[q] || q, function () { setQuality(q, true); W.flash('畫質：' + (QNAME[q] || q)); }, q === cur]; }));
    };
    $('cc').onclick = function (e) {
      e.stopPropagation(); var p = ytp(), list = [], cur = null;
      try { p.loadModule('captions'); list = p.getOption('captions', 'tracklist') || []; cur = p.getOption('captions', 'track'); } catch (x) {}
      if (!list.length) {
        try {
          var r = PR[videoId()] || (p.getPlayerResponse && p.getPlayerResponse());
          list = ((r.captions || {}).playerCaptionsTracklistRenderer || {}).captionTracks || [];
          list = list.map(function (t) { return {languageCode: t.languageCode, displayName: t.name && (t.name.simpleText || (t.name.runs || []).map(function (x) { return x.text; }).join('')), kind: t.kind, vss_id: t.vssId}; });
        } catch (x) {}
      }
      if (!list.length) {
        var yb = document.querySelector('.ytp-subtitles-button, button.ytm-closed-captioning-button, button[aria-label*="字幕"], button[aria-label*="aption"]');
        if (yb) { yb.click(); W.flash('已切換字幕'); } else W.flash('這部影片沒有字幕');
        return;
      }
      var on = cur && cur.languageCode;
      function setT(t, tr) {
        try {
          p.loadModule('captions');
          var o = {languageCode: t.languageCode}; if (t.kind) o.kind = t.kind; if (t.vss_id) o.vss_id = t.vss_id; if (tr) o.translationLanguage = {languageCode: tr, languageName: '中文（繁體）'};
          p.setOption('captions', 'track', o); localStorage.setItem('__wsCC', t.languageCode);
          W.flash('字幕：' + (t.displayName || t.languageName || t.languageCode) + (tr ? ' → 中文（繁體）' : ''));
        } catch (x) { W.flash('無法切換字幕'); }
      }
      var items = [['關閉字幕', function () { try { p.setOption('captions', 'track', {}); p.unloadModule('captions'); } catch (x) {} localStorage.removeItem('__wsCC'); W.flash('字幕：關'); }, !on]];
      list.forEach(function (t) { items.push([t.displayName || t.languageName || t.languageCode, function () { setT(t); }, on === t.languageCode, t.kind === 'asr' ? '自動產生' : '']); });
      var zh = list.some(function (t) { return /^zh/.test(t.languageCode); });
      if (!zh) items.push(['自動翻譯成中文（繁體）', function () { setT(list[0], 'zh-Hant'); }, false, '由 ' + (list[0].displayName || list[0].languageCode)]);
      sheet('字幕', items);
    };
    $('lp').onclick = function (e) { e.stopPropagation(); var v = vid(); if (!v) return; v.loop = !v.loop; $('lp').style.color = v.loop ? '#ff6b6b' : '#fff'; W.flash(v.loop ? '循環播放：開' : '循環播放：關'); show(); };
    $('pp2').onclick = function (e) { e.stopPropagation(); try { B.pip(); } catch (x) { W.flash('需要 App 才能使用子母畫面'); } };
    $('dl').onclick = function (e) { e.stopPropagation(); if (FS.on) setFs(false); try { B.ytDl(videoId()); } catch (x) {} };
    /* ★ 收藏：交給 App 放進以創作者命名的收藏夾 */
    $('fav').onclick = function (e) {
      e.stopPropagation();
      var id = videoId(), r = PR[id] || {}, vd = r.videoDetails || {}, v = vid();
      var tt = document.querySelector('.slim-video-information-title, h1.title, h2.slim-video-metadata-title-modern');
      var ch = document.querySelector('.slim-owner-channel-name, .slim-owner-bylines h3, ytm-slim-owner-renderer .yt-core-attributed-string, a.slim-owner-icon-and-title h3');
      var info = {id: id, title: vd.title || (tt ? tt.textContent.trim() : (document.title || '').replace(/ - YouTube$/, '')), author: vd.author || (ch ? ch.textContent.trim() : ''),
        authorId: vd.channelId || '', dur: +vd.lengthSeconds || (v && isFinite(v.duration) ? v.duration : 0), thumb: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'};
      try { if (B.ytFav) { B.ytFav(JSON.stringify(info)); $('fav').classList.add('on'); setH($('fav'), ic('favOn')); if (FS.on) setFs(false); } else W.flash('需要新版 App'); } catch (x) {}
      show();
    };
    /* 靜音：YouTube 播放器自己也記著靜音狀態，要用它的 API 一起解除，只改 video 的話它會再把聲音關掉（之前按了沒反應的原因） */
    function setMute(m, user) {
      var p = ytp(), v = vid();
      try { if (p) { if (m) { if (p.mute) p.mute(); } else { if (p.unMute) p.unMute(); if (p.getVolume && p.setVolume && p.getVolume() < 5) p.setVolume(100); } } } catch (x) {}
      if (v) { v.muted = m; if (!m && v.volume < 0.05) v.volume = 1; }
      if (user) W.userMuted = m;
      W.syncMute();
    }
    W.setMute = setMute;
    window.__wsUnmute = function () { if (!W.userMuted) setMute(false); };
    W.syncMute = function () { var v = vid(); $('mutb').classList.toggle('on', !!(v && v.muted && !prepSt && !document.querySelector('.ad-showing'))); };
    $('mutb').onclick = function (e) { e.stopPropagation(); setMute(false, true); W.flash('聲音：開'); show(); };
    $('mo').onclick = function (e) {
      e.stopPropagation(); var v = vid();
      sheet('更多', [
        [(v && v.muted ? '🔊  取消靜音' : '🔇  靜音'), function () { var m = !(v && v.muted); setMute(m, true); W.flash(m ? '已靜音' : '聲音：開'); }],
        ['★  收藏這部影片', function () { $('fav').onclick(e); }],
        ['⬇  下載影片／音樂', function () { if (FS.on) setFs(false); try { B.ytDl(videoId()); } catch (x) {} }],
        ['🔗  複製目前時間點的連結', function () { var u = 'https://youtu.be/' + videoId() + (v ? '?t=' + Math.floor(v.currentTime) : ''); try { navigator.clipboard.writeText(u); W.flash('已複製連結'); } catch (x) { W.flash(u); } }],
        ['⏩  跳過 SponsorBlock 片段：' + (O.sb ? '開' : '關'), function () { O.sb = !O.sb; W.flash('SponsorBlock：' + (O.sb ? '開' : '關')); }],
        ['🔁  循環播放：' + (v && v.loop ? '開' : '關'), function () { $('lp').onclick(e); }],
        ['🌙  睡眠計時：30 分鐘後暫停', function () { clearTimeout(W.sleepT); W.sleepT = setTimeout(function () { var vv = vid(); if (vv) vv.pause(); }, 30 * 60e3); W.flash('30 分鐘後自動暫停'); }]
      ]);
    };
    function isFs() { return FS.on; }
    W.syncFs = function () { setH($('fs'), ic(isFs() ? 'exit' : 'full')); if (isFs()) host.classList.add('fs'); else { host.classList.remove('fs'); root.classList.remove('locked'); } };
    $('fs').onclick = function (e) { e.stopPropagation(); setFs(!isFs()); show(); };
    $('mn').onclick = function (e) { e.stopPropagation(); setFs(false); };
    $('fill').onclick = function (e) {
      e.stopPropagation(); var on = !document.documentElement.classList.contains('__wsfill');
      document.documentElement.classList.toggle('__wsfill', on); try { localStorage.setItem('__wsFill', on ? '1' : ''); } catch (x) {}
      W.flash(on ? '填滿螢幕（裁掉上下或左右）' : '完整畫面（保留黑邊）'); show();
    };
    try { if (localStorage.getItem('__wsFill')) document.documentElement.classList.add('__wsfill'); } catch (x) {}
    $('lk').onclick = function (e) { e.stopPropagation(); root.classList.add('locked'); hide(); W.flash('已鎖定畫面，點左邊的鎖頭解除'); };
    $('ulk').onclick = function (e) { e.stopPropagation(); root.classList.remove('locked'); show(); };
    /* 進度條 */
    var bar = $('bar'), dragging = false;
    function barPos(x) { var r = bar.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / r.width)); }
    bar.addEventListener('pointerdown', function (e) { e.stopPropagation(); dragging = true; bar.classList.add('drag'); try { bar.setPointerCapture(e.pointerId); } catch (x) {} scrub(e); show(true); });
    bar.addEventListener('pointermove', function (e) { if (dragging) { e.stopPropagation(); scrub(e); } });
    function scrub(e) { var v = vid(); if (!v || !v.duration) return; var f = barPos(e.clientX); $('pl').style.width = f * 100 + '%'; $('kn').style.left = f * 100 + '%'; $('pvw').textContent = fmt(f * v.duration); $('pvw').classList.add('on'); W.scrubTo = f * v.duration; }
    function endScrub(e) { if (!dragging) return; e.stopPropagation(); dragging = false; bar.classList.remove('drag'); $('pvw').classList.remove('on'); var v = vid(); if (v && W.scrubTo != null) v.currentTime = W.scrubTo; W.scrubTo = null; show(); }
    bar.addEventListener('pointerup', endScrub); bar.addEventListener('pointercancel', endScrub);
    W.drawSegs = function () {
      var v = vid(), box = $('segs'); if (!box) return; while (box.firstChild) box.removeChild(box.firstChild);
      if (!v || !v.duration) return;
      SB.segs.forEach(function (g) { var d = document.createElement('div'); d.className = 'sg'; d.style.left = (100 * g.s / v.duration) + '%'; d.style.width = Math.max(0.4, 100 * (g.e - g.s) / v.duration) + '%'; d.style.background = SBCOL[g.c] || '#0f0'; box.appendChild(d); });
      $('sb').textContent = SB.segs.length ? 'SponsorBlock ' + SB.segs.length + ' 段' : '';
    };
    /* 手勢 */
    var G = null, lastTap = {t: 0, side: ''}, tapT = 0, combo = {n: 0, side: '', t: 0}, bright = 0.5;
    function lvl(kind, f) { $('lvl').classList.add('on'); $('lvlI').textContent = kind === 'vol' ? '🔊' : '☀'; $('lvlB').style.width = Math.round(f * 100) + '%'; $('lvlT').textContent = Math.round(f * 100) + '%'; }
    root.addEventListener('pointerdown', function (e) {
      if (e.target.closest && (e.target.closest('button') || e.target.closest('.bar') || e.target.closest('.sheet') || e.target.closest('.scrim'))) return;
      if (root.classList.contains('locked')) { $('ulk').style.display = 'grid'; setTimeout(function () { $('ulk').style.display = ''; }, 2500); return; }
      var r = root.getBoundingClientRect(), v = vid(), fx = (e.clientX - r.left) / r.width;
      G = {x: e.clientX, y: e.clientY, t: Date.now(), w: r.width, h: r.height, zone: fx < 0.33 ? 'l' : fx > 0.67 ? 'r' : 'c', mode: '', v0: v ? (v.muted ? 0 : v.volume) : 1, b0: bright, c0: v ? v.currentTime : 0};
      try { root.setPointerCapture(e.pointerId); } catch (x) {}
      G.lp = setTimeout(function () { if (G && !G.mode) { G.mode = 'hold'; W.hold = true; var vv = vid(); if (vv) vv.playbackRate = 2; W.flash('▶▶ 2 倍速播放中（放開恢復）'); } }, 450);
    });
    root.addEventListener('pointermove', function (e) {
      if (!G) return;
      var dx = e.clientX - G.x, dy = G.y - e.clientY;
      if (!G.mode) {
        if (Math.abs(dy) > 20 && Math.abs(dy) > Math.abs(dx) * 1.4) G.mode = 'fsSwipe'; /* 上下滑：只用來進入／離開全螢幕（不調音量、亮度） */
        else if (Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy) * 1.4) G.mode = 'seek';
        if (G.mode) { clearTimeout(G.lp); if (G.mode !== 'fsSwipe') hide(); }
      }
      var v = vid();
      if (G.mode === 'vol' && v) { if (v.muted && W.setMute) W.setMute(false, true); v.muted = false; v.volume = Math.max(0, Math.min(1, G.v0 + dy / (G.h * 0.75))); lvl('vol', v.volume); }
      if (G.mode === 'bright') { bright = Math.max(0.02, Math.min(1, G.b0 + dy / (G.h * 0.75))); try { B.brightness(bright); } catch (x) {} lvl('bright', bright); }
      if (G.mode === 'seek' && v && v.duration) { var t = Math.max(0, Math.min(v.duration, G.c0 + dx / G.w * Math.min(180, v.duration))); W.scrubTo = t; $('pvw').textContent = fmt(t) + '　' + (t >= G.c0 ? '+' : '-') + fmt(Math.abs(t - G.c0)); $('pvw').classList.add('on'); }
    });
    function endG(e) {
      if (!G) return;
      clearTimeout(G.lp);
      var g = G; G = null;
      $('lvl').classList.remove('on'); $('pvw').classList.remove('on');
      if (g.mode === 'hold') { W.hold = false; var vv = vid(); if (vv) vv.playbackRate = getSpeed(); return; }
      if (g.mode === 'seek') { var v = vid(); if (v && W.scrubTo != null) v.currentTime = W.scrubTo; W.scrubTo = null; return; }
      if (g.mode === 'fsSwipe') { var dyy = g.y - e.clientY; if (dyy > 50 && !isFs()) setFs(true); else if (dyy < -50 && isFs()) setFs(false); else if (dyy < -50 && window.top !== window) { try { window.top.postMessage({ws: 'ytw', c: 'wantMini'}, '*'); } catch (x) {} } return; }
      if (g.mode) return;
      if (Date.now() - g.t > 450) return;
      var now = Date.now(), side = g.zone === 'c' ? '' : g.zone;
      /* 連點：第二下起每一下都快轉／快退 10 秒 */
      var inCombo = side && combo.side === side && now - combo.t < 650;
      if (side && (inCombo || (lastTap.side === side && now - lastTap.t < 320))) {
        clearTimeout(tapT);
        combo.n = inCombo ? combo.n + 1 : 1; combo.side = side; combo.t = now;
        seekBy(side === 'l' ? -10 : 10);
        var rp = $(side === 'l' ? 'rl' : 'rr'); setH(rp, ic(side === 'l' ? 'rew0' : 'fwd0') + '<span>' + (combo.n * 10) + ' 秒</span>'); rp.classList.add('on');
        clearTimeout(rp._t); rp._t = setTimeout(function () { rp.classList.remove('on'); }, 700);
        lastTap = {t: 0, side: ''}; hide(); return;
      }
      lastTap = {t: now, side: side};
      clearTimeout(tapT);
      tapT = setTimeout(function () { if (root.classList.contains('show')) hide(); else show(); }, side ? 300 : 0);
    }
    root.addEventListener('pointerup', endG);
    root.addEventListener('pointercancel', function () { if (G) { clearTimeout(G.lp); if (G.mode === 'hold') { W.hold = false; var vv = vid(); if (vv) vv.playbackRate = getSpeed(); } } G = null; $('lvl').classList.remove('on'); $('pvw').classList.remove('on'); });
    /* 畫面更新：控制層的位置跟著 YouTube 播放器，全螢幕時鋪滿 */
    var lastInfoId = '';
    function covered(pe, r) {
      var box = (pe.closest && pe.closest('#player-container-id,ytm-player,#player-container,.player-container,#player-control-container')) || pe;
      if (box.parentElement && box.parentElement.id === 'player-container-id') box = box.parentElement;
      pe = box;
      var pts = [[0.5, 0.5], [0.3, 0.7], [0.7, 0.3]], hit = 0;
      for (var i = 0; i < pts.length; i++) {
        var x = r.left + r.width * pts[i][0], y = Math.max(1, Math.min(innerHeight - 2, r.top + r.height * pts[i][1]));
        var els = document.elementsFromPoint ? document.elementsFromPoint(x, y) : [];
        var top = null;
        for (var k = 0; k < els.length; k++) { if (els[k] !== host && els[k] !== document.documentElement) { top = els[k]; break; } }
        if (top && !pe.contains(top) && !top.contains(pe)) hit++;
      }
      return hit >= 2;
    }
    function upd() {
      var pe = playerEl(), id = videoId();
      /* Shorts：控制層一律不顯示（以前這裡沒擋，從一般影片滑到 Shorts 時控制層可能又蓋回去，愛心、留言就按不到） */
      if (!pe || !id || O.skin === false || /^\/shorts\//.test(location.pathname)) { host.style.display = 'none'; setTimeout(function () { requestAnimationFrame(upd); }, 300); return; }
      var r = isFs() ? {left: 0, top: 0, width: innerWidth, height: innerHeight, bottom: innerHeight} : pe.getBoundingClientRect();
      var ok = r.width > 80 && r.height > 60 && r.bottom > 30 && r.top < innerHeight - 30 && !document.documentElement.classList.contains('__wspip');
      /* YouTube 自己的視窗（儲存至播放清單、選單、分享…）蓋在影片上時，控制層要讓開，
         不然點到的會是我們的播放控制，選項被擋住按不到 */
      if (ok && !isFs()) { var nt = Date.now(); if (nt - (upd.cvT || 0) > 180) { upd.cvT = nt; upd.cv = covered(pe, r); } if (upd.cv) ok = false; }
      host.style.display = ok ? 'block' : 'none';
      if (ok) {
        /* 只在位置真的改變時才更新樣式（避免每一格都重新排版造成播放卡頓） */
        var key = Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.width) + ',' + Math.round(r.height);
        if (host.__k !== key) { host.__k = key; host.style.left = r.left + 'px'; host.style.top = r.top + 'px'; host.style.width = r.width + 'px'; host.style.height = r.height + 'px'; }
      }
      /* 其餘的畫面更新每 0.25 秒一次就夠了（拖曳進度條時才即時更新） */
      var nowT = Date.now();
      if (!dragging && W.scrubTo == null && nowT - (upd.last || 0) < 250) { setTimeout(function () { requestAnimationFrame(upd); }, 60); return; }
      upd.last = nowT;
      var v = vid();
      if (v && ok) {
        var d = v.duration || 0, t = v.currentTime || 0, f = d ? t / d : 0;
        if (W.scrubTo == null) { $('pl').style.width = f * 100 + '%'; $('kn').style.left = f * 100 + '%'; }
        $('miniB').style.width = f * 100 + '%';
        try { var b = v.buffered; if (b.length) $('bf').style.width = (d ? 100 * b.end(b.length - 1) / d : 0) + '%'; } catch (x) {}
        $('tm').textContent = fmt(t) + ' / ' + fmt(d);
        var pp = v.paused ? 'play' : 'pause'; if ($('pp').dataset.s !== pp) { $('pp').dataset.s = pp; setH($('pp'), ic(pp)); }
        $('spin').classList.toggle('on', !v.paused && v.readyState < 3 && !prepSt);
        /* 剛暫停時自動顯示控制列；之後點一下畫面就能把它收起來（暫停中也可以） */
        if (v.paused && !W.wasPaused && !root.classList.contains('show') && !root.classList.contains('locked') && !prepSt) show(true);
        W.wasPaused = v.paused;
        if ($('segs').childNodes.length !== SB.segs.length && d) W.drawSegs();
        /* 切到 YouTube Music 再回來時，YouTube 會把影片改成靜音播放：不是你自己按的靜音就自動把聲音開回來 */
        if (v.muted && !W.userMuted && !prepSt && !window.__wsYTmuted && !window.__wsBgQuiet && !document.querySelector('.ad-showing, .ad-interrupting') && !document.hidden && nowT - (W.unmT || 0) > 1500) { W.unmT = nowT; setMute(false); }
        W.syncMute();
      }
      if (id !== W.favId) { W.favId = id; $('fav').classList.remove('on'); setH($('fav'), ic('fav')); }
      var ad = !!document.querySelector('.ad-showing, .ad-interrupting');
      $('adc').classList.toggle('on', ad);
      document.documentElement.classList.toggle('__wsad', ad);
      var tt = document.querySelector('.slim-video-information-title, h1.title, .ytd-watch-metadata h1, h2.slim-video-metadata-title-modern');
      var title = tt ? tt.textContent.trim() : (document.title || '').replace(/ - YouTube$/, '');
      if ($('tt').textContent !== title) $('tt').textContent = title;
      if ($('tl').textContent !== RYD.txt) $('tl').textContent = RYD.txt;
      if (id !== lastInfoId && v && v.readyState >= 1) { lastInfoId = id; loadRyd(); setTimeout(function () { window.__wsYTinfo(); }, 800); }
      if (dragging || W.scrubTo != null) requestAnimationFrame(upd); else setTimeout(function () { requestAnimationFrame(upd); }, 60);
    }
    requestAnimationFrame(upd);
    show();
  }
  /* ============================================================
     錄製式下載（只在 App 的背景播放器裡啟用）：
     記錄播放器交給 MediaSource 的影像／聲音資料，依時間順序送回 App 存檔。
     ============================================================ */
  var GR = window.__wsCfg && window.__wsCfg.grab;
  if (GR) (function () {
    var KIND = new WeakMap(), MSOF = new WeakMap(), SBS = [];
    /* 清掉播放器已緩衝的某一段，逼它重新下載（用來補錄或換畫質後從頭錄） */
    function dropBuf(kind, from, to) {
      SBS.forEach(function (sb) {
        if (KIND.get(sb) !== kind) return;
        try { if (!sb.updating) sb.remove(from, to); } catch (e) {}
      });
    }
    var T = {v: {sig: '', bytes: null, last: -1, n: 0, h: 0, other: 0}, a: {sig: '', bytes: null, last: -1, n: 0, other: 0}};
    var phase = 'wait', t0 = Date.now(), lastData = Date.now(), finished = false, reloads = +(sessionStorage.getItem('__wsGrabR') || 0);
    var HQ = {tiny: 144, small: 240, medium: 360, large: 480, hd720: 720, hd1080: 1080, hd1440: 1440, hd2160: 2160};
    /* 讓播放器一開始就用指定畫質 */
    try {
      var now = Date.now(), qh = GR.audio ? 144 : (GR.h || 720);
      localStorage.setItem('yt-player-quality', JSON.stringify({data: JSON.stringify({quality: qh, previousQuality: qh}), expiration: now + 30 * 864e5, creation: now}));
    } catch (e) {}
    function b64(u8) { var s = '', CH = 0x8000; for (var i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH)); return btoa(s); }
    function send(k, u8, reset) {
      var SL = 384 * 1024;
      for (var i = 0; i < u8.length; i += SL) B.grabData(k, b64(u8.subarray(i, Math.min(u8.length, i + SL))), !!reset && i === 0);
      lastData = Date.now();
    }
    function sig(u8) { var h = 2166136261, n = Math.min(u8.length, 8192); for (var i = 0; i < n; i++) { h ^= u8[i]; h = Math.imul(h, 16777619); } return u8.length + ':' + (h >>> 0); }
    function isInit(u8) {
      if (u8.length < 8) return false;
      if (u8[0] === 0x1A && u8[1] === 0x45 && u8[2] === 0xDF && u8[3] === 0xA3) return true;
      var t = String.fromCharCode(u8[4], u8[5], u8[6], u8[7]);
      return t === 'ftyp' || t === 'moov';
    }
    function u32(u8, i) { return ((u8[i] << 24) >>> 0) + (u8[i + 1] << 16) + (u8[i + 2] << 8) + u8[i + 3]; }
    function boxes(u8, s, e, name) {
      for (var i = s; i + 8 <= e;) {
        var sz = u32(u8, i), ty = String.fromCharCode(u8[i + 4], u8[i + 5], u8[i + 6], u8[i + 7]), hd = 8;
        if (sz === 1) { sz = u32(u8, i + 8) * 4294967296 + u32(u8, i + 12); hd = 16; } else if (sz === 0) sz = e - i;
        if (sz < 8) return null;
        if (ty === name) return [i + hd, Math.min(e, i + sz)];
        i += sz;
      }
      return null;
    }
    function vint(u8, i) {
      var b = u8[i], len = 1, m = 0x80;
      while (len <= 8 && !(b & m)) { len++; m >>= 1; }
      var v = b & (m - 1);
      for (var k = 1; k < len; k++) v = v * 256 + u8[i + k];
      return [v, len];
    }
    /* 這一段資料的時間（用來去除重複的片段） */
    function segTs(u8) {
      var mf = boxes(u8, 0, u8.length, 'moof');
      if (mf) {
        var tf = boxes(u8, mf[0], mf[1], 'traf'); if (!tf) return null;
        var dt = boxes(u8, tf[0], tf[1], 'tfdt'); if (!dt) return null;
        return u8[dt[0]] === 1 ? u32(u8, dt[0] + 4) * 4294967296 + u32(u8, dt[0] + 8) : u32(u8, dt[0] + 4);
      }
      for (var i = 0; i + 8 < u8.length && i < 4096; i++) {
        if (u8[i] === 0x1F && u8[i + 1] === 0x43 && u8[i + 2] === 0xB6 && u8[i + 3] === 0x75) {
          var j = i + 4, sz = vint(u8, j); j += sz[1];
          if (u8[j] !== 0xE7) return null;
          var l = vint(u8, j + 1); j += 1 + l[1];
          var v = 0; for (var k = 0; k < l[0]; k++) v = v * 256 + u8[j + k];
          return v;
        }
      }
      return null;
    }
    /* 影像初始化片段裡的畫面高度 */
    function initHeight(u8) {
      var ebml = u8[0] === 0x1A && u8[1] === 0x45 && u8[2] === 0xDF && u8[3] === 0xA3;
      /* WebM：只在 Video 區塊（0xE0）之後找 PixelHeight，避免把 MP4 的資料誤判成高度 */
      var vs = -1;
      if (ebml) for (var q = 0; q + 1 < u8.length; q++) { if (u8[q] === 0xE0 && (u8[q + 1] & 0x80)) { vs = q; break; } }
      for (var i = vs < 0 ? u8.length : vs; i + 3 < u8.length && i < vs + 64; i++) {
        if (u8[i] === 0xBA && (u8[i + 1] & 0x80) && i > 0) {
          var l = u8[i + 1] & 0x7F; if (l < 1 || l > 2) continue;
          var v = l === 1 ? u8[i + 2] : u8[i + 2] * 256 + u8[i + 3];
          if (v >= 90 && v <= 4400 && u8[i - 1] !== 0xBA) { for (var j = Math.max(0, i - 24); j < i; j++) if (u8[j] === 0xB0) return v; }
        }
      }
      if (ebml) return 0;
      var mv = boxes(u8, 0, u8.length, 'moov'); if (!mv) return 0;
      for (var p = mv[0]; p < mv[1];) {
        var tk = boxes(u8, p, mv[1], 'trak'); if (!tk) break;
        var th = boxes(u8, tk[0], tk[1], 'tkhd');
        if (th) { var hh = u32(u8, th[1] - 4) >>> 16; if (hh) return hh; }
        p = tk[1];
      }
      return 0;
    }
    /* MP4 時間單位（mdhd timescale） */
    function mp4Scale(u8) {
      var mv = boxes(u8, 0, u8.length, 'moov'); if (!mv) return 0;
      var tk = boxes(u8, mv[0], mv[1], 'trak'); if (!tk) return 0;
      var md = boxes(u8, tk[0], tk[1], 'mdia'); if (!md) return 0;
      var hd = boxes(u8, md[0], md[1], 'mdhd'); if (!hd) return 0;
      return u8[hd[0]] === 1 ? u32(u8, hd[0] + 20) : u32(u8, hd[0] + 12);
    }
    function secOf(t, ts) { return t.webm ? ts / 1000 : (t.scale ? ts / t.scale : 0); }
    var switches = 0, restart0 = false;
    function take(sb, data) {
      if (finished) return;
      var k = KIND.get(sb); if (!k) return;
      var ms = MSOF.get(sb);
      if (GR.len && ms && isFinite(ms.duration) && ms.duration > 0 && Math.abs(ms.duration - GR.len) > 3) return; /* 廣告 */
      var u8 = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      var t = T[k];
      if (isInit(u8)) {
        var sg = sig(u8);
        if (sg === t.sig) return;
        if (phase === 'run' && t.sig) {
          /* 錄到一半 YouTube 換了畫質：改用新的格式從頭重錄（不把兩種格式混在一起，否則會卡住或只剩幾秒） */
          if (switches >= 3) { t.other++; return; }
          switches++; restart0 = true;
        }
        if (k === 'v') t.h = initHeight(u8);
        t.webm = u8[0] === 0x1A && u8[1] === 0x45; t.scale = t.webm ? 0 : mp4Scale(u8); t.lastSec = 0;
        t.sig = sg; t.bytes = new Uint8Array(u8); t.last = -1; t.n = 0; t.first = null; t.firstSec = null;
        send(k, u8, true);
        var ts0 = segTs(u8); if (ts0 != null) t.last = ts0;
        return;
      }
      if (!t.sig) return;
      if (phase === 'run' && t.other) { /* 正在收別的格式：檢查是不是回到原本格式 */ }
      var ts = segTs(u8);
      if (ts != null) { if (ts <= t.last) return; t.last = ts; t.lastSec = secOf(t, ts); if (t.first == null) { t.first = ts; t.firstSec = secOf(t, ts); } }
      send(k, u8, false); t.n++;
    }
    function hookMS(MS) {
      if (!MS || !MS.prototype || MS.prototype.__wsGrab) return;
      var add = MS.prototype.addSourceBuffer;
      MS.prototype.addSourceBuffer = function (mime) {
        var sb = add.apply(this, arguments), k = /audio/i.test(mime) ? 'a' : 'v';
        KIND.set(sb, k); MSOF.set(sb, this); SBS.push(sb);
        try { B.grabMime(k, String(mime)); } catch (e) {}
        return sb;
      };
      MS.prototype.__wsGrab = 1;
    }
    hookMS(window.MediaSource); hookMS(window.ManagedMediaSource);
    if (window.SourceBuffer) {
      var app = SourceBuffer.prototype.appendBuffer;
      SourceBuffer.prototype.appendBuffer = function (d) { try { take(this, d); } catch (e) {} return app.apply(this, arguments); };
    }
    function done(err) {
      if (finished) return; finished = true;
      sessionStorage.removeItem('__wsGrabR');
      var v = vid(); if (v) v.pause();
      try { B.grabDone(err || ''); } catch (e) {}
    }
    function bufEnd(v) {
      var b = v.buffered, t = v.currentTime;
      for (var i = 0; i < b.length; i++) if (b.start(i) <= t + 0.3 && b.end(i) >= t) return b.end(i);
      return t;
    }
    var stuck = 0, lastBe = -1, qSet = 0, ending = false, maxPct = 0, fills = 0;
    setInterval(function () {
      if (finished || ending) return;
      var v = vid(), p = ytp(), now = Date.now();
      if (now - lastData > 60000) { done(T.v.n + T.a.n ? '背景播放器 60 秒沒有收到新資料' : '背景播放器沒有開始播放（可能需要登入或影片有年齡、地區限制）'); return; }
      if (!v) return;
      v.muted = true;
      if (v.paused && !(v.ended)) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
      if (!document.querySelector('.ad-showing') && p && p.setPlaybackQualityRange && now - qSet > 4000) { qSet = now; try { var q = GR.audio ? 'tiny' : GR.q; p.setPlaybackQualityRange(q, q); } catch (e) {} }
      var d = v.duration;
      if (!d || !isFinite(d) || document.querySelector('.ad-showing')) { B.grabProg(0, '等待播放器'); return; }
      if (phase === 'wait') {
        var vOk = GR.audio || (T.v.sig && T.v.n > 0), aOk = T.a.sig && T.a.n > 0;
        if (!vOk || !aOk) { B.grabProg(0, '等待播放器'); return; }
        if (!GR.audio && T.v.h && GR.h && T.v.h < GR.h * 0.9) {
          /* 播放器一開始不是要的畫質：重新載入（最多兩次），讓它直接用指定畫質開始 */
          var lv = []; try { lv = p.getAvailableQualityLevels(); } catch (e) {}
          var can = lv.some(function (q) { return (HQ[q] || 0) >= GR.h; });
          if (can && reloads < 1) { B.grabProg(0, '重新載入以取得 ' + GR.h + 'p'); sessionStorage.setItem('__wsGrabR', reloads + 1); finished = true; location.reload(); return; }
        }
        /* 必須從開頭收：播放器如果不是從 0 秒開始（例如接續上次觀看位置），清掉重收並跳回開頭 */
        ['v', 'a'].forEach(function (k) {
          var t = T[k];
          if (t.sig && t.first != null && t.first > 50) { send(k, t.bytes, true); t.last = -1; t.first = null; t.n = 0; }
        });
        phase = 'run'; try { v.currentTime = 0; } catch (e) {}
      }
      var be = bufEnd(v);
      var recNow = GR.audio ? (T.a.lastSec || be) : Math.min(T.v.lastSec || be, T.a.lastSec || be);
      maxPct = Math.max(maxPct, Math.min(0.99, Math.min(be, recNow + 10) / d));
      B.grabProg(maxPct, (GR.audio ? '錄製音軌 ' : '錄製 ' + (T.v.h ? T.v.h + 'p ' : '')) + fmt(be) + ' / ' + fmt(d));
      if (restart0) { restart0 = false; maxPct = 0; dropBuf('v', 0, d + 1); try { v.currentTime = 0; } catch (e) {} B.grabProg(0, '畫質改變，重新錄製'); return; }
      /* 結束：要確認影像與聲音都真的錄到結尾，才算完成（之前會把只錄到 19 秒的當成完成） */
      var vEnd = GR.audio ? d : (T.v.lastSec || 0), aEnd = T.a.lastSec || 0, recEnd = Math.min(vEnd, aEnd);
      /* 開頭也要有：如果影像不是從 0 秒開始（例如換畫質後），清掉緩衝從頭重錄 */
      var badStart = ['v', 'a'].filter(function (k) { return !(GR.audio && k === 'v') && T[k].firstSec != null && T[k].firstSec > 1.5; });
      var canCheck = (GR.audio || T.v.webm || T.v.scale) && (T.a.webm || T.a.scale);
      if (be >= d - 0.6 || v.ended || (d - be < 4 && now - lastData > 3000)) {
        if (canCheck && badStart.length && fills < 8) {
          fills++;
          badStart.forEach(function (k) { var t = T[k]; send(k, t.bytes, true); t.last = -1; t.first = null; t.firstSec = null; t.n = 0; dropBuf(k, 0, d + 1); });
          try { v.currentTime = 0; } catch (e) {}
          B.grabProg(0, '補錄開頭');
          return;
        }
        if (canCheck && recEnd < d - 4) {
          /* 還有沒錄到的部分：跳回缺的地方再錄 */
          fills++;
          if (fills > 8) { done('錄製不完整：只錄到 ' + Math.round(100 * recEnd / d) + '%（' + fmt(recEnd) + ' / ' + fmt(d) + '），請再試一次'); return; }
          dropBuf('v', Math.max(0, recEnd - 1), d + 1); dropBuf('a', Math.max(0, recEnd - 1), d + 1);
          try { v.currentTime = Math.max(0, recEnd - 1); } catch (e) {}
          B.grabProg(maxPct, '補錄缺少的部分 ' + fmt(recEnd));
          return;
        }
        if (!ending) { ending = true; setTimeout(function () { done(''); }, 1200); }
        return;
      }
      /* 加速：2 倍速靜音播放，並跳到緩衝的最前端，讓播放器不停地抓下一段
         （太快會讓播放器判定掉格而自動降畫質、重新載入，反而變慢） */
      /* 你正在看 YouTube 時，背景錄製放慢，把網路和效能讓給你的播放 */
      var slow = !!window.__wsGrabSlow, rate = slow ? 1 : 2;
      try { if (v.playbackRate !== rate) v.playbackRate = rate; } catch (e) {}
      if (be - v.currentTime > (slow ? 8 : 2.5)) { try { v.currentTime = Math.max(v.currentTime, be - 0.8); } catch (e) {} }
      if (Math.abs(be - lastBe) < 0.01) stuck++; else stuck = 0;
      lastBe = be;
      if (stuck > 24) { stuck = 0; try { v.currentTime = Math.min(d - 0.2, be + 0.05); } catch (e) {} }
    }, 300);
  })();

  /* ---------- 在 App 的「觀看視窗」裡播放（首頁留在底下不重新整理；可以縮成右下角小視窗） ----------
     這一頁是被首頁用 iframe 開的：回報播放狀態給首頁，收到「縮小」就只留影片畫面 */
  if (window.top !== window && !MUSIC()) (function () {
    if (window.__wsChildInit) return;
    window.__wsChildInit = 1;
    var MI = {on: false, saved: []};
    function post(o) { o.ws = 'ytw'; try { window.top.postMessage(o, '*'); } catch (e) {} }
    /* 觀看視窗裡換影片（點推薦影片）不要留下瀏覽紀錄：返回鍵交給 App（全畫面 → 縮成小視窗） */
    try { var rs = history.replaceState; history.pushState = function (s, t, u) { return rs.call(history, s, t, u); }; } catch (e) {}
    var mcss = document.createElement('style');
    mcss.textContent = 'html.__wsmini #__ws_skin{display:none!important}html.__wsmini,html.__wsmini body{overflow:hidden!important;background:#000!important}' +
      'html.__wsmini .html5-video-container{position:absolute!important;inset:0!important;width:100%!important;height:100%!important}' +
      'html.__wsmini .html5-video-player video{position:absolute!important;left:0!important;top:0!important;width:100%!important;height:100%!important;object-fit:contain!important;transform:none!important}' +
      'html.__wsmini ytm-mobile-topbar-renderer,html.__wsmini .mobile-topbar-header,html.__wsmini #header-bar{display:none!important}';
    (document.head || document.documentElement).appendChild(mcss);
    function setMini(on) {
      if (MI.on === on) return;
      MI.on = on;
      if (on && FS.on) setFs(false);
      var p = playerEl();
      if (on) {
        MI.saved = [];
        MI.y = window.scrollY;
        window.scrollTo(0, 0);
        for (var el = p; el && el !== document.documentElement && el !== document.body; el = el.parentElement) {
          MI.saved.push([el, el.getAttribute('style')]);
          el.style.setProperty('transform', 'none', 'important'); el.style.setProperty('contain', 'none', 'important'); el.style.setProperty('z-index', '2147483000', 'important');
        }
        if (p) ['position:fixed', 'left:0', 'top:0', 'right:0', 'bottom:0', 'width:100vw', 'height:100vh', 'max-width:none', 'max-height:none', 'margin:0', 'background:#000'].forEach(function (d) { var kv = d.split(':'); p.style.setProperty(kv[0], kv[1], 'important'); });
        document.documentElement.classList.add('__wsmini');
      } else {
        MI.saved.forEach(function (x) { if (x[1] == null) x[0].removeAttribute('style'); else x[0].setAttribute('style', x[1]); });
        MI.saved = [];
        document.documentElement.classList.remove('__wsmini');
        if (MI.y) { var yy = MI.y; setTimeout(function () { window.scrollTo(0, yy); }, 60); }
      }
      setTimeout(function () { try { window.dispatchEvent(new Event('resize')); } catch (e) {} }, 200);
    }
    window.addEventListener('message', function (e) {
      var d = e.data || {};
      if (d.ws !== 'ytw-cmd' || e.source !== window.top) return;
      var v = vid();
      if (d.c === 'mini') setMini(!!d.on);
      else if (d.c === 'toggle' && v) { if (v.paused) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } else v.pause(); }
      else if (d.c === 'stop' && v) v.pause();
      else if (d.c === 'ping') { lastK = ''; tick(); }
    });
    /* 網站自己的標題列高度（觀看視窗的「縮小／關閉」列剛好蓋住它） */
    function hdrH() {
      var hd = document.querySelector('ytm-mobile-topbar-renderer,#header-bar,header.mobile-topbar-header');
      if (!hd) return 0;
      var r = hd.getBoundingClientRect();
      return r.height > 20 && r.bottom > 20 && r.top <= 1 ? Math.round(r.bottom) : 0;
    }
    var lastK = '';
    function tick() {
      var v = vid(), o = {c: 'st', playing: !!(v && !v.paused && !v.ended), id: videoId(), title: String(document.title || '').replace(/\s*-\s*YouTube$/, ''), url: location.href, fs: !!FS.on, hh: MI.on ? 0 : hdrH()};
      var k = JSON.stringify(o); if (k === lastK) return; lastK = k; post(o);
    }
    tick();
    setInterval(tick, 400);
  })();
})();

/* ============ YouTube 首頁的「觀看視窗」（像 YouTube App）：
   在首頁／搜尋／頻道點影片 → 影片開在上面一層（首頁留在底下，不會重新整理）；
   按 ⌄、往下滑或按返回 → 縮成右下角小視窗，邊看邊滑首頁找下一部；點小視窗放大；按 ✕ 關掉，首頁原封不動 ============ */
(function () {
  return;   /* 觀看視窗已停用：YouTube 恢復原本的操作方式 */
  if (window.top !== window || window.__wsWatchInit) return;
  if (!/(^|\.)youtube\.com$/.test(location.hostname) || /^music\./.test(location.hostname)) return;
  try { if (window.__wsCfg && window.__wsCfg.grab) return; } catch (e) {}
  window.__wsWatchInit = 1;
  var WVER = 31;
  /* 自己這段程式（App 插在網頁裡的）：觀看視窗萬一沒被插到程式（被轉址等），由首頁補插 */
  var SELF = '';
  try { var cs0 = document.currentScript; if (cs0 && !cs0.src) SELF = cs0.textContent || ''; } catch (e) {}
  var ov = null, ifr = null, state = '', st = {}, css = null, openedAt = 0, gotSt = 0, curSrc = '', wd = 0, lastRep = '';
  var LOG = [];
  function log(s) { try { LOG.push(new Date().toTimeString().slice(0, 8) + ' ' + s); if (LOG.length > 50) LOG.shift(); } catch (e) {} }
  function rep(o) { var k = JSON.stringify(o); if (k === lastRep) return; lastRep = k; try { if (window.WSPage && WSPage.ytFrame) WSPage.ytFrame(k); } catch (x) {} }
  rep({});
  function isWatch() { return /^\/(watch|shorts|live)/.test(location.pathname); }
  function off() { try { if (window.__wsCfg && window.__wsCfg.yt && window.__wsCfg.yt.watchOv === false) return true; return localStorage.getItem('__wsWatchOv') === '0'; } catch (e) { return false; } }
  function addCss() {
    if (css && css.isConnected) return;
    css = document.createElement('style');
    var E = 'cubic-bezier(.2,.8,.2,1)';
    css.textContent = '#__ws_watch{position:fixed;z-index:2147483600;background:#000;overflow:hidden;touch-action:none;transition:left .28s ' + E + ',top .28s ' + E + ',width .28s ' + E + ',height .28s ' + E + ',border-radius .28s}' +
      '#__ws_watch.full{left:0;top:0;width:100vw;height:100vh;border-radius:0;touch-action:auto}' +
      '#__ws_watch.mini{left:calc(100vw - 56vw - 10px);top:calc(100vh - 31.5vw - 64px);width:56vw;height:31.5vw;border-radius:12px;box-shadow:0 10px 28px rgba(0,0,0,.5)}' +
      '#__ws_watch iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:#0f0f0f}' +
      '#__ws_watch .wbar{position:absolute;left:0;right:0;top:0;height:var(--wsh,48px);z-index:3;display:none;align-items:center;gap:4px;padding:0 4px;box-sizing:border-box;background:#0f0f0f;color:#fff;font:600 15px/1.2 Roboto,Arial,sans-serif;touch-action:none}' +
      '#__ws_watch.full .wbar{display:flex}#__ws_watch.full.fs .wbar{display:none}' +
      '#__ws_watch .wbar .tt{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.92}' +
      '#__ws_watch .wbar button{all:unset;flex:none;width:44px;height:44px;display:grid;place-items:center;border-radius:50%;color:#fff;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
      '#__ws_watch .wbar button:active{background:rgba(255,255,255,.18)}' +
      '#__ws_watch svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}' +
      '#__ws_watch .tap{position:absolute;inset:0;display:none;z-index:2}#__ws_watch.mini .tap{display:block}' +
      '#__ws_watch .mb{all:unset;position:absolute;z-index:3;width:36px;height:36px;border-radius:50%;background:rgba(0,0,0,.6);color:#fff;display:none;place-items:center;-webkit-tap-highlight-color:transparent}' +
      '#__ws_watch .mb svg{width:20px;height:20px}' +
      '#__ws_watch.mini .mb{display:grid}#__ws_watch .pp{left:6px;bottom:6px}#__ws_watch .cl{right:6px;top:6px}' +
      '#__ws_watch .wld{position:absolute;inset:0;z-index:1;display:none;place-items:center;pointer-events:none}#__ws_watch.loading .wld{display:grid}' +
      '#__ws_watch .wld i{width:34px;height:34px;border-radius:50%;border:3px solid rgba(255,255,255,.25);border-top-color:#fff;animation:__wsspin 0.8s linear infinite}' +
      '@keyframes __wsspin{to{transform:rotate(360deg)}}' +
      '#__ws_watch.pip{left:0!important;top:0!important;width:100vw!important;height:100vh!important;border-radius:0!important;transition:none!important;box-shadow:none!important}#__ws_watch.pip .wbar,#__ws_watch.pip .tap,#__ws_watch.pip .mb{display:none!important}' +
      'html.__wswfull,html.__wswfull body{overflow:hidden!important}';
    (document.head || document.documentElement).appendChild(css);
  }
  var SV = {pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>', play: '<svg viewBox="0 0 24 24" style="fill:currentColor;stroke:none"><path d="M8 5.5v13l10.5-6.5z"/></svg>', x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>', dn: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>'};
  function cmd(c, extra) { try { var o = {ws: 'ytw-cmd', c: c}; for (var k in extra || {}) o[k] = extra[k]; ifr.contentWindow.postMessage(o, '*'); } catch (e) {} }
  function report() { if (ov) rep({id: st.id || '', title: st.title || '', s: state}); else rep({}); }
  function setState(s) {
    if (!ov) return;
    if (s === 'full') { ov.style.left = ''; ov.style.top = ''; }
    state = s;
    ov.classList.toggle('full', s === 'full'); ov.classList.toggle('mini', s === 'mini');
    document.documentElement.classList.toggle('__wswfull', s === 'full');
    cmd('mini', {on: s === 'mini'});
    log('state ' + s);
    report();
  }
  function close() {
    if (!ov) return;
    cmd('stop');
    var o = ov; ov = null; ifr = null; state = ''; st = {}; curSrc = ''; clearTimeout(wd);
    document.documentElement.classList.remove('__wswfull');
    try { o.remove(); } catch (e) {}
    log('close');
    report();
  }
  /* 首頁正在預覽播放的影片（靜音小預覽）：開觀看視窗時停掉，不然兩個一起播 */
  function pauseMain() {
    try { [].forEach.call(document.querySelectorAll('video'), function (v) { if (!v.paused) v.pause(); }); } catch (e) {}
  }
  function playerVid() { try { var mp = document.getElementById('movie_player'), d = mp && mp.getVideoData && mp.getVideoData(); return (d && d.video_id) || ''; } catch (x) { return ''; } }
  function strip(u) { var x = new URL(u); x.searchParams.delete('wsfr'); return x.toString(); }
  /* 觀看視窗的頁面確認有 App 的程式在跑（會回報狀態）；沒有就補插，再不行就直接在這一頁開影片 */
  function childOk() { try { return !!(ifr && ifr.contentWindow && ifr.contentWindow.__wsChildInit); } catch (e) { return false; } }
  function inject(why) {
    if (!SELF || !ifr) return false;
    try { var w = ifr.contentWindow; if (!w || w.__wsChildInit || !w.document || !w.document.documentElement) return false; w.eval(SELF); log('inject ' + why); return true; } catch (e) { log('inject-fail ' + (e && e.message)); return false; }
  }
  function watchdog(n) {
    clearTimeout(wd);
    wd = setTimeout(function () {
      if (!ov || gotSt) return;
      if (!childOk() && inject('wd' + n)) { cmd('ping'); watchdog(n + 1); return; }
      if (n < 2) { cmd('ping'); watchdog(n + 1); return; }
      /* 等了很久還是沒有回應（被轉到登入／同意頁、網路錯誤…）：改成直接開影片頁 */
      var has = false;
      try { has = !!ifr.contentWindow.document.querySelector('video'); } catch (e) {}
      log('watchdog give-up video=' + has);
      if (has) return;
      var u = curSrc; close();
      if (u) location.href = strip(u);
    }, n ? 6000 : 9000);
  }
  function open(u, how) {
    addCss();
    u = new URL(u.toString());
    u.searchParams.set('wsfr', '1');
    try {
      var v0 = document.querySelector('video');
      if (v0 && !u.searchParams.get('t') && u.searchParams.get('v') === playerVid() && v0.currentTime > 2) u.searchParams.set('t', Math.floor(v0.currentTime) + 's');
    } catch (x) {}
    pauseMain();
    openedAt = Date.now(); gotSt = 0; curSrc = u.toString(); st = {};
    log('open ' + (how || '') + ' ' + u.searchParams.get('v') + (u.searchParams.get('t') ? ' t=' + u.searchParams.get('t') : ''));
    if (ov && ifr) {
      try { ifr.contentWindow.location.replace(curSrc); } catch (e) { ifr.src = curSrc; }
      ov.classList.add('loading');
      setState('full');
      watchdog(0);
      return;
    }
    ov = document.createElement('div'); ov.id = '__ws_watch'; ov.className = 'full loading';
    ifr = document.createElement('iframe');
    ifr.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture; encrypted-media');
    ifr.setAttribute('allowfullscreen', '');
    ifr.addEventListener('load', function () { if (!childOk()) inject('load'); cmd('ping'); });
    ifr.src = curSrc;
    var ld = document.createElement('div'); ld.className = 'wld'; ld.innerHTML = '<i></i>';
    /* 上面一列：⌄ 縮小　影片標題　✕ 關閉（蓋住網站自己的標題列，看起來像 YouTube App） */
    var bar = document.createElement('div'); bar.className = 'wbar';
    var dn = document.createElement('button'); dn.className = 'dn'; dn.innerHTML = SV.dn; dn.setAttribute('aria-label', '縮小');
    var tt = document.createElement('div'); tt.className = 'tt';
    var bx = document.createElement('button'); bx.className = 'bx'; bx.innerHTML = SV.x; bx.setAttribute('aria-label', '關閉');
    bar.appendChild(dn); bar.appendChild(tt); bar.appendChild(bx);
    dn.addEventListener('click', function (e) { e.stopPropagation(); minimize(); });
    bx.addEventListener('click', function (e) { e.stopPropagation(); close(); });
    /* 在上面這一列往下滑 → 縮小 */
    var bs = null;
    bar.addEventListener('pointerdown', function (e) { if (e.target.closest('button')) return; bs = {y: e.clientY, x: e.clientX}; try { bar.setPointerCapture(e.pointerId); } catch (x) {} });
    bar.addEventListener('pointerup', function (e) { var s = bs; bs = null; if (s && e.clientY - s.y > 40 && Math.abs(e.clientX - s.x) < e.clientY - s.y) minimize(); });
    bar.addEventListener('pointercancel', function () { bs = null; });
    var tap = document.createElement('div'); tap.className = 'tap';
    tap.addEventListener('click', function (e) { e.stopPropagation(); if (tap.__skip && Date.now() - tap.__skip < 500) { tap.__skip = 0; return; } setState('full'); });
    var pp = document.createElement('button'); pp.className = 'mb pp'; pp.innerHTML = SV.pause; pp.setAttribute('aria-label', '播放／暫停');
    pp.addEventListener('click', function (e) { e.stopPropagation(); cmd('toggle'); });
    var cl = document.createElement('button'); cl.className = 'mb cl'; cl.innerHTML = SV.x; cl.setAttribute('aria-label', '關閉');
    cl.addEventListener('click', function (e) { e.stopPropagation(); close(); });
    ov.appendChild(ifr); ov.appendChild(ld); ov.appendChild(bar); ov.appendChild(tap); ov.appendChild(pp); ov.appendChild(cl);
    /* 小視窗可以拖到別的位置 */
    var drag = null;
    tap.addEventListener('pointerdown', function (e) { tap.__skip = 0; drag = {x: e.clientX, y: e.clientY, l: ov.offsetLeft, t: ov.offsetTop, moved: false}; try { tap.setPointerCapture(e.pointerId); } catch (x) {} });
    tap.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 10) return;
      drag.moved = true; ov.style.transition = 'none';
      ov.style.left = Math.max(4, Math.min(innerWidth - ov.offsetWidth - 4, drag.l + dx)) + 'px';
      ov.style.top = Math.max(4, Math.min(innerHeight - ov.offsetHeight - 4, drag.t + dy)) + 'px';
    });
    function dragEnd() { var d = drag; drag = null; if (ov) ov.style.transition = ''; if (d && d.moved) tap.__skip = Date.now(); }
    tap.addEventListener('pointerup', dragEnd);
    tap.addEventListener('pointercancel', dragEnd);
    document.documentElement.appendChild(ov);
    setState('full');
    watchdog(0);
  }
  /* 縮小：沒有在看影片（例如在觀看視窗裡點到頻道）就直接關掉 */
  function minimize() { if (!ov) return; if (gotSt && !st.id) { close(); return; } setState('mini'); }
  window.addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.ws !== 'ytw' || !ov || !ifr || e.source !== ifr.contentWindow) return;
    if (d.c === 'wantMini') { if (state === 'full') minimize(); return; }
    if (d.c === 'st') {
      if (!gotSt) log('child ok ' + (Date.now() - openedAt) + 'ms');
      gotSt = Date.now();
      st = d;
      ov.classList.remove('loading');
      ov.classList.toggle('fs', !!d.fs);
      var tt = ov.querySelector('.wbar .tt'); if (tt) tt.textContent = d.title || '';
      if (d.hh >= 36 && d.hh <= 72) ov.style.setProperty('--wsh', d.hh + 'px');
      var pp = ov.querySelector('.pp'); if (pp) pp.innerHTML = d.playing ? SV.pause : SV.play;
      report();
    }
  });
  /* App 原生端控制播放（暫停、子母畫面、下載、全螢幕…）時，找的是觀看視窗裡的影片 */
  function fw() { try { return ov && ifr && ifr.contentWindow && ifr.contentWindow.document ? ifr.contentWindow : null; } catch (e) { return null; } }
  window.__wsVid = function () { var w = fw(), v = w && w.document.querySelector('video'); return v || document.querySelector('video'); };
  window.__wsVids = function (sel) { var w = fw(), a = [].slice.call(document.querySelectorAll(sel)); if (w) a = [].slice.call(w.document.querySelectorAll(sel)).concat(a); return a; };
  ['__wsYTinfo', '__wsYTprep', '__wsYTprepDone', '__wsYTpip', '__wsYTfs', '__wsTap', '__wsUnmute', '__wsIntResume'].forEach(function (n) {
    var own = window[n];
    Object.defineProperty(window, n, {configurable: true, get: function () {
      var w = fw();
      if (w && typeof w[n] === 'function') return function () {
        /* 子母畫面：觀看視窗先鋪滿整個畫面（縮小中也一樣），只留影片 */
        if (n === '__wsYTpip' && ov) ov.classList.toggle('pip', !!arguments[0]);
        return w[n].apply(w, arguments);
      };
      return own;
    }, set: function (f) { own = f; }});
  });
  /* 返回鍵：全畫面 → 縮成小視窗（像 YouTube App）；小視窗時照常回上一頁 */
  window.__wsWatchBack = function () { if (ov && state === 'full' && !st.fs) { minimize(); return 1; } return 0; };
  window.__wsWatchClose = close;
  window.__wsWatchState = function () { return state; };

  /* ---------- 點影片 → 開觀看視窗 ----------
     YouTube 在最外層攔點擊（有的在放開手指時就換頁）；首頁正在預覽播放的影片，點到的是播放器不是連結。
     所以在 window 的最前面（比 YouTube 的程式更早）判斷手指底下是哪一部影片：是「點」影片就不讓 YouTube 收到，改開觀看視窗 */
  var ITEM = 'ytm-media-item,ytm-rich-item-renderer,ytm-video-with-context-renderer,ytm-compact-video-renderer,ytm-video-card-renderer,ytm-large-media-item,ytm-playlist-video-renderer,ytm-reel-item-renderer,yt-lockup-view-model';
  var PLAYER = '#movie_player,.html5-video-player,#player-container-id,[class*="inline-player"],[class*="inline-playback"],ytm-inline-playback-renderer';
  function wurl(href) {
    var u; try { u = new URL(href, location.href); } catch (x) { return null; }
    if (!/(^|\.)youtube\.com$/.test(u.hostname) || u.pathname !== '/watch' || !u.searchParams.get('v')) return null;
    return u;
  }
  function inItem(c) { if (!c) return null; var a = c.querySelector('a[href*="/watch?"]'); return a ? wurl(a.getAttribute('href')) : null; }
  function desc(el) {
    var out = [];
    for (var i = 0; el && el.nodeType === 1 && i < 8; i++, el = el.parentElement) {
      var s = el.tagName.toLowerCase();
      if (el.id) s += '#' + el.id;
      var c = typeof el.className === 'string' ? el.className.trim() : '';
      if (c) s += '.' + c.split(/\s+/).slice(0, 2).join('.');
      if (el.tagName === 'A') s += '[' + String(el.getAttribute('href') || '').slice(0, 30) + ']';
      out.push(s);
    }
    return out.join(' < ');
  }
  /* 手指底下的影片：連結 → 影片卡片 → 首頁預覽播放器 */
  function findWatch(t, x, y) {
    if (!t || !t.closest || t.closest('#__ws_watch,#__ws_skin')) return null;
    var a = t.closest('a[href]');
    if (a) { var u0 = wurl(a.getAttribute('href')); return u0 ? {u: u0, how: 'a'} : null; }
    var inPlayer = t.tagName === 'VIDEO' || !!t.closest(PLAYER);
    var btn = t.closest('button,[role="button"],input,textarea,select,ytm-menu-renderer,ytm-bottom-sheet-renderer,ytm-pivot-bar-renderer,ytm-mobile-topbar-renderer,tp-yt-paper-dialog');
    if (btn && !(inPlayer && btn.contains && btn.getBoundingClientRect().width > 120)) return null;   /* 選單、靜音鈕…照常 */
    if (x != null && document.elementsFromPoint) {
      var els = document.elementsFromPoint(x, y) || [];
      for (var i = 0; i < els.length; i++) {
        var e = els[i];
        if (e.closest && e.closest('#__ws_watch')) continue;
        if (e.tagName === 'A' && e.getAttribute('href')) { var u1 = wurl(e.getAttribute('href')); if (u1) return {u: u1, how: 'pt-a'}; if (!inPlayer) return null; continue; }
        if (e.matches && e.matches(ITEM)) { var u2 = inItem(e); if (u2) return {u: u2, how: 'pt-item'}; }
      }
    }
    var u3 = inItem(t.closest(ITEM));
    if (u3) return {u: u3, how: 'item'};
    if (inPlayer && !isWatch()) { var id = playerVid(); if (/^[\w-]{11}$/.test(id)) return {u: new URL('/watch?v=' + id, location.href), how: 'player'}; }
    return null;
  }
  var TD = null, swallow = 0, swXY = null, lastTouch = 0;
  function pt(e) { return (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]) || e; }
  function down(e) {
    TD = null;
    if (off() || isWatch() || (e.touches && e.touches.length > 1)) return;
    var p = pt(e); if (!p || p.clientX == null) return;
    var f = null;
    try { f = findWatch(e.target, p.clientX, p.clientY); } catch (x) { log('find-err ' + x.message); }
    TD = {x: p.clientX, y: p.clientY, t: Date.now(), f: f, path: location.pathname + location.search};
    if (!f) { var t = e.target; if (t && t.closest && !t.closest('a[href],button,[role="button"],#__ws_watch,#__ws_skin,input,textarea') && t.closest('ytm-browse,ytm-search,ytm-section-list-renderer,ytm-rich-grid-renderer,' + ITEM + ',' + PLAYER)) log('miss ' + desc(t)); }
  }
  function isTap(e) { if (!TD || !TD.f) return false; var p = pt(e); return !!p && Math.abs(p.clientX - TD.x) < 14 && Math.abs(p.clientY - TD.y) < 14 && Date.now() - TD.t < 900; }
  window.addEventListener('touchstart', function (e) { lastTouch = Date.now(); down(e); }, {capture: true, passive: true});
  window.addEventListener('touchmove', function (e) { if (TD && !isTap(e)) TD = null; }, {capture: true, passive: true});
  window.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'touch') down(e); }, true);
  /* 放開手指時 YouTube 可能就換頁了：點的是影片就先擋下 */
  window.addEventListener('pointerup', function (e) { if (isTap(e)) e.stopImmediatePropagation(); }, true);
  window.addEventListener('mouseup', function (e) { if (isTap(e) || swallowed(e)) e.stopImmediatePropagation(); }, true);
  window.addEventListener('mousedown', function (e) { if (swallowed(e)) e.stopImmediatePropagation(); }, true);
  window.addEventListener('touchend', function (e) {
    if (!isTap(e)) return;
    var f = TD.f; TD = null;
    e.stopImmediatePropagation();
    if (e.cancelable) e.preventDefault();   /* 不再產生 click，YouTube 收不到 */
    swallow = Date.now(); swXY = pt(e);
    open(f.u, f.how);
  }, {capture: true, passive: false});
  /* 剛剛那一下點擊（已經開了觀看視窗）之後瀏覽器補送的滑鼠事件／click：不要再交給 YouTube */
  function swallowed(e) { return Date.now() - swallow < 700 && swXY && Math.abs(e.clientX - swXY.clientX) < 30 && Math.abs(e.clientY - swXY.clientY) < 30 && !(e.target && e.target.closest && e.target.closest('#__ws_watch')); }
  window.addEventListener('click', function (e) {
    if (swallowed(e)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (off() || isWatch()) return;
    var f = null;
    if (Date.now() - lastTouch < 1500) {
      /* 手指點的：只認按下去那一刻手指底下的影片（YouTube 可能已經在放開時換頁，click 落到別的東西上） */
      if (TD && TD.f && TD.path === location.pathname + location.search && isTap(e)) f = TD.f;
    } else { try { f = findWatch(e.target, e.clientX, e.clientY); } catch (x) { f = null; } }
    TD = null;
    if (!f) return;
    e.preventDefault(); e.stopImmediatePropagation();
    swallow = Date.now(); swXY = e;
    open(f.u, f.how + '/click');
  }, true);
  /* 保險：萬一 YouTube 還是自己換到影片頁（點的地方沒認出來）→ 改開在觀看視窗，首頁退回原本那一頁 */
  try {
    var ps = history.pushState;
    history.pushState = function () {
      var was = isWatch();
      var r = ps.apply(this, arguments);
      try {
        if (!was && isWatch() && !off()) {
          var u = wurl(location.href);
          if (!u) { log('nav ' + location.pathname); }
          else if (Date.now() - lastTouch > 4000) { log('nav-watch (no tap) ' + u.searchParams.get('v')); }
          else {
            /* 觀看視窗已經開了、YouTube 也跟著換頁：首頁退回原本那一頁就好；沒開 → 改開在觀看視窗 */
            var dup = ov && Date.now() - openedAt < 2500;
            log((dup ? 'nav-dup ' : 'rescue ') + u.searchParams.get('v'));
            var until = Date.now() + 4000;
            (function hush() { pauseMain(); if (Date.now() < until && ov) setTimeout(hush, 150); })();
            if (!dup) open(u, 'rescue');
            setTimeout(function () { try { history.back(); } catch (x) {} }, 30);
          }
        }
      } catch (x) { log('ps-err ' + x.message); }
      return r;
    };
  } catch (e) {}
  window.__wsWatchDiag = function () {
    var fr = '';
    try { var w = ifr && ifr.contentWindow; fr = w ? (w.location.pathname + w.location.search).slice(0, 60) + (w.__wsChildInit ? ' (script ok)' : ' (no script)') : ''; } catch (e) { fr = 'cross-origin'; }
    return '觀看視窗 v' + WVER + '\n狀態：' + (state || '沒有開') + (off() ? '（設定已關閉）' : '') + '\n首頁網址：' + location.pathname + location.search.slice(0, 40) +
      '\n觀看視窗頁面：' + (fr || '-') + '\n影片：' + (st.id || '-') + ' ' + (st.title || '') + '\n補插程式：' + (SELF ? '可' : '不可') +
      '\n紀錄：\n' + LOG.join('\n');
  };
})();

/* 播放出錯（例如直播「發生錯誤，請重新整理」）：自動以安全模式重新載入一次 */
(function () {
  if (window.__wsSafeWatch) return; window.__wsSafeWatch = 1;
  var ST = {t: -1, id: '', ms: 0};
  setInterval(function () {
    try {
      if (window.__wsCfg && window.__wsCfg.grab) return;
      var u = new URL(location.href), id = u.searchParams.get('v') || ((u.pathname.match(/\/(shorts|live)\/([\w-]{11})/) || [])[2]) || '';
      if (!id) return;
      var err = document.querySelector('.ytp-error, ytm-player-error-message-renderer, .player-error-message-container');
      var on = !!(err && err.getClientRects().length);
      /* 播到一半卡住（一直轉圈、時間不動）超過 15 秒：同樣用安全模式從卡住的地方重新載入一次（YouTube Music 不做，免得打斷播放佇列） */
      if (!on && !/^music\./.test(location.hostname) && sessionStorage.getItem('__wsSafe') !== id && !(window.__wsLIVE && window.__wsLIVE[id]) && navigator.onLine !== false) {
        var v = document.querySelector('video');
        if (v && !v.paused && !v.ended && v.readyState < 3 && v.currentTime > 0 && v.currentTime === ST.t && ST.id === id) ST.ms += 1500; else ST.ms = 0;
        ST.t = v ? v.currentTime : -1; ST.id = id;
        if (ST.ms >= 15000) {
          sessionStorage.setItem('__wsSafe', id);
          u.searchParams.set('t', Math.max(0, Math.floor(ST.t) - 2) + 's');
          location.replace(u.toString());
          return;
        }
      }
      document.documentElement.classList.toggle('__wserr', on && sessionStorage.getItem('__wsSafe') === id);
      if (!on) return;
      if (sessionStorage.getItem('__wsSafe') === id) return;
      sessionStorage.setItem('__wsSafe', id);
      location.reload();
    } catch (e) {}
  }, 1500);
})();

/* ============ YouTube Music：明亮大地色外觀＋播放列最左邊的「✕ 關閉」 ============
   只換外觀與加按鈕，YouTube Music 原本的功能（搜尋、播放清單、歌詞、佇列、媒體庫…）全部保留。
   App 更新後會直接重新套用到已開著的頁面（不用重新整理）。 */
(function () {
  'use strict';
  if (!/^music\./.test(location.hostname)) return;
  var VER = 33;
  if (window.__wsMu === VER) return;
  if (window.__wsMuT) clearInterval(window.__wsMuT);
  window.__wsMu = VER;
  var C = {bg: '#f7f0e5', bg2: '#f1e7d8', card: '#fffaf2', s2: '#efe3d0', s3: '#e7d8c2', line: '#e0cfb6', fg: '#3b2f24', fg2: '#5a4a3b', mut: '#857260', acc: '#a2613a', acc2: '#8a4f2c', accFg: '#ffffff', bar: '#fffaf2'};
  var V = [
    /* YouTube Music 內部用的顏色變數：白字→深棕字，黑底→奶油底 */
    '--ytmusic-general-background-a:' + C.bg, '--ytmusic-general-background-b:' + C.bg, '--ytmusic-general-background-c:' + C.bg,
    '--ytmusic-background:' + C.bg, '--ytmusic-brand-background-solid:' + C.card, '--ytmusic-brand-background-translucent:rgba(247,240,229,.94)',
    '--ytmusic-player-bar-background:' + C.bar, '--ytmusic-nav-bar-background:' + C.card, '--ytmusic-search-background:' + C.s2,
    '--ytmusic-color-white1:' + C.fg, '--ytmusic-color-white1-alpha70:rgba(59,47,36,.72)', '--ytmusic-color-white1-alpha50:rgba(59,47,36,.55)',
    '--ytmusic-color-white1-alpha30:rgba(59,47,36,.32)', '--ytmusic-color-white1-alpha20:rgba(59,47,36,.2)', '--ytmusic-color-white1-alpha15:rgba(59,47,36,.14)', '--ytmusic-color-white1-alpha10:rgba(59,47,36,.1)', '--ytmusic-color-white1-alpha05:rgba(59,47,36,.05)',
    '--ytmusic-color-black1:' + C.card, '--ytmusic-color-black2:' + C.bg, '--ytmusic-color-black3:' + C.s2, '--ytmusic-color-black4:' + C.s3, '--ytmusic-color-black5:' + C.line,
    '--ytmusic-color-grey1:' + C.s2, '--ytmusic-color-grey2:' + C.s3, '--ytmusic-color-grey3:' + C.line, '--ytmusic-color-grey4:' + C.mut, '--ytmusic-color-grey5:' + C.fg2,
    '--ytmusic-text-primary:' + C.fg, '--ytmusic-text-secondary:' + C.mut, '--ytmusic-brand-link-text:' + C.acc, '--ytmusic-overlay-background-brand:rgba(162,97,58,.12)',
    '--yt-spec-static-brand-red:' + C.acc, '--yt-spec-brand-button-background:' + C.acc, '--yt-spec-call-to-action:' + C.acc, '--yt-spec-static-overlay-background-brand:' + C.acc,
    '--yt-spec-text-primary:' + C.fg, '--yt-spec-text-secondary:' + C.mut, '--yt-spec-text-disabled:rgba(59,47,36,.4)', '--yt-spec-icon-active-other:' + C.fg, '--yt-spec-icon-inactive:' + C.fg2,
    '--yt-spec-general-background-a:' + C.bg, '--yt-spec-general-background-b:' + C.bg, '--yt-spec-general-background-c:' + C.card, '--yt-spec-base-background:' + C.bg, '--yt-spec-raised-background:' + C.card, '--yt-spec-menu-background:' + C.card,
    '--yt-spec-badge-chip-background:' + C.s3, '--yt-spec-10-percent-layer:' + C.line, '--yt-spec-touch-response:rgba(162,97,58,.15)', '--yt-spec-outline:' + C.line,
    '--yt-spec-mono-filled-hover:' + C.acc2, '--yt-spec-mono-tonal-hover:' + C.s3, '--yt-spec-additive-background:rgba(59,47,36,.07)',
    '--iron-icon-fill-color:' + C.fg, '--yt-icon-color:' + C.fg,
    '--paper-slider-active-color:' + C.acc, '--paper-slider-knob-color:' + C.acc, '--paper-slider-container-color:' + C.line, '--paper-slider-secondary-color:' + C.s3,
    '--paper-progress-active-color:' + C.acc, '--paper-toggle-button-checked-bar-color:' + C.acc, '--paper-toggle-button-checked-button-color:' + C.acc,
    '--paper-input-container-input-color:' + C.fg, '--paper-input-container-color:' + C.mut
  ].join(';');
  var X = 'html.wsMu ';
  var css = [
    'html.wsMu{color-scheme:light;' + V + '}',
    X + 'body,' + X + 'ytmusic-app,' + X + 'ytmusic-app-layout,' + X + '#layout,' + X + '#content,' + X + 'ytmusic-browse-response,' + X + 'ytmusic-search-page,' + X + 'ytmusic-tabbed-search-results-renderer,' + X + 'ytmusic-section-list-renderer{background:' + C.bg + '!important;color:' + C.fg + '!important}',
    X + 'ytmusic-app *{scrollbar-color:' + C.line + ' transparent}',
    /* 文字與圖示 */
    X + 'yt-formatted-string,' + X + '.title,' + X + 'h1,' + X + 'h2,' + X + 'h3,' + X + 'a.yt-simple-endpoint{color:' + C.fg + '}',
    X + '.subtitle,' + X + '.byline,' + X + '.secondary-flex-columns yt-formatted-string,' + X + '.strapline,' + X + '.description,' + X + '.second-subtitle,' + X + '.duration{color:' + C.mut + '!important}',
    X + 'yt-icon,' + X + 'tp-yt-iron-icon,' + X + 'tp-yt-paper-icon-button,' + X + 'yt-icon-button,' + X + '.yt-spec-icon-shape,' + X + 'button{color:' + C.fg + ';fill:currentColor}',
    X + 'svg{fill:currentColor}',
    /* 頁首與選單 */
    X + 'ytmusic-nav-bar,' + X + '#nav-bar-background{background:rgba(255,250,242,.96)!important;border-bottom:1px solid ' + C.line + '!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}',
    X + '#nav-bar-divider{display:none!important}',
    X + 'ytmusic-guide-renderer,' + X + '#guide-wrapper,' + X + '#mini-guide-background,' + X + 'tp-yt-app-drawer #contentContainer{background:' + C.card + '!important}',
    X + 'ytmusic-guide-entry-renderer[active] tp-yt-paper-item,' + X + 'ytmusic-guide-entry-renderer[active] .item{background:' + C.s3 + '!important;border-radius:12px}',
    /* 搜尋框：只有一層圓角框（之前外框、輸入框各畫一層，看起來像兩個疊在一起） */
    X + 'ytmusic-search-box{background:transparent!important;border:0!important;box-shadow:none!important}',
    X + 'ytmusic-search-box .search-box{background:' + C.s2 + '!important;border:1px solid ' + C.line + '!important;border-radius:12px!important;box-shadow:none!important}',
    X + 'ytmusic-search-box #input,' + X + 'ytmusic-search-box input,' + X + 'ytmusic-search-box .search-container,' + X + 'ytmusic-search-box #suggestion-list,' + X + 'ytmusic-search-box tp-yt-paper-input,' + X + 'ytmusic-search-box .input-container{background:transparent!important;border:0!important;box-shadow:none!important;border-radius:0!important;color:' + C.fg + '!important}',
    X + 'ytmusic-search-box input::placeholder{color:' + C.mut + '!important}',
    X + 'ytmusic-search-box[opened] .search-box,' + X + 'ytmusic-search-box[has-query] .search-box{border-radius:12px!important}',
    /* 搜尋結果上方「YouTube Music／媒體庫」分頁列：捲動時固定在上方（像凍結窗格），底色用奶油色、不再變黑，字用深棕色看得清楚 */
    X + 'ytmusic-tabs,' + X + 'ytmusic-tabs.stuck,' + X + 'ytmusic-tabs[stuck],' + X + 'ytmusic-tabs #tabs-container,' + X + 'ytmusic-tabs .tab-container,' + X + 'ytmusic-tabbed-search-results-renderer #tabs,' + X + 'ytmusic-tabbed-search-results-renderer .tab-header-container,' + X + 'ytmusic-tabbed-search-results-renderer tp-yt-paper-tabs{background:' + C.bg + '!important;background-image:none!important;color:' + C.fg + '!important;box-shadow:none!important}',
    X + 'ytmusic-tabs{position:sticky!important;top:var(--ytmusic-nav-bar-height,64px)!important;z-index:3!important;border-bottom:1px solid ' + C.line + '!important}',
    X + 'ytmusic-tabs .tab,' + X + 'ytmusic-tabs yt-formatted-string,' + X + 'ytmusic-tabs tp-yt-paper-tab,' + X + 'ytmusic-tabs .tab yt-formatted-string{color:' + C.mut + '!important;opacity:1!important}',
    X + 'ytmusic-tabs .tab.selected,' + X + 'ytmusic-tabs .tab[aria-selected="true"],' + X + 'ytmusic-tabs .tab.selected yt-formatted-string,' + X + 'ytmusic-tabs tp-yt-paper-tab.iron-selected,' + X + 'ytmusic-tabs .iron-selected yt-formatted-string{color:' + C.fg + '!important;font-weight:800!important}',
    X + 'ytmusic-tabs #selectionBar,' + X + 'ytmusic-tabs .selection-bar,' + X + 'ytmusic-tabs .tab.selected::after{background:' + C.acc + '!important;border-color:' + C.acc + '!important}',
    /* 其他容易跟背景太接近的字：空白結果、說明文字、卡片標題、對話框 */
    X + 'ytmusic-message-renderer,' + X + 'ytmusic-message-renderer yt-formatted-string,' + X + '.empty-state,' + X + 'ytmusic-shelf-renderer .header yt-formatted-string,' + X + 'ytmusic-carousel-shelf-basic-header-renderer yt-formatted-string,' + X + 'ytmusic-card-shelf-renderer yt-formatted-string,' + X + 'ytmusic-detail-header-renderer yt-formatted-string,' + X + 'ytmusic-responsive-header-renderer yt-formatted-string{color:' + C.fg + '!important}',
    X + 'ytmusic-card-shelf-renderer .subtitle,' + X + 'ytmusic-responsive-header-renderer .subtitle,' + X + 'ytmusic-responsive-header-renderer .second-subtitle,' + X + 'ytmusic-detail-header-renderer .subtitle{color:' + C.mut + '!important}',
    X + 'ytmusic-card-shelf-renderer,' + X + 'ytmusic-card-shelf-renderer #card{background:' + C.card + '!important;border:1px solid ' + C.line + '!important;border-radius:12px!important}',
    X + 'ytmusic-card-shelf-renderer [class*="background"],' + X + 'ytmusic-card-shelf-renderer [id*="background"],' + X + 'ytmusic-card-shelf-renderer [class*="gradient"]{background:none!important;background-image:none!important}',
    X + 'ytmusic-card-shelf-renderer .details-container,' + X + 'ytmusic-card-shelf-renderer .card-content-container{background:transparent!important}',
    X + 'ytmusic-search-suggestions-section{background:' + C.card + '!important}',
    /* 頁首大圖的深色漸層 → 奶油漸層 */
    X + 'ytmusic-browse-response > #background::after,' + X + 'ytmusic-browse-response > .background-gradient{background:linear-gradient(rgba(247,240,229,.25),' + C.bg + ')!important}',
    /* 分類標籤 */
    X + 'ytmusic-chip-cloud-chip-renderer a,' + X + 'ytmusic-chip-cloud-chip-renderer .gradient-box{background:' + C.card + '!important;border:1px solid ' + C.line + '!important;color:' + C.fg + '!important;border-radius:10px!important;box-shadow:0 1px 3px rgba(80,50,20,.08)}',
    X + 'ytmusic-chip-cloud-chip-renderer[is-selected] a,' + X + 'ytmusic-chip-cloud-chip-renderer[aria-selected="true"] a,' + X + 'ytmusic-chip-cloud-chip-renderer[chip-style="STYLE_PRIMARY"] a{background:' + C.acc + '!important;border-color:' + C.acc + '!important;color:' + C.accFg + '!important}',
    X + 'ytmusic-chip-cloud-chip-renderer[is-selected] yt-formatted-string,' + X + 'ytmusic-chip-cloud-chip-renderer[chip-style="STYLE_PRIMARY"] yt-formatted-string{color:' + C.accFg + '!important}',
    /* 清單與卡片 */
    X + 'ytmusic-responsive-list-item-renderer{border-radius:10px;transition:background .15s}',
    X + 'ytmusic-responsive-list-item-renderer:active,' + X + 'ytmusic-two-row-item-renderer:active{background:' + C.s2 + '!important}',
    X + 'ytmusic-responsive-list-item-renderer[play-button-state="playing"],' + X + 'ytmusic-responsive-list-item-renderer[play-button-state="paused"]{background:' + C.s2 + '!important}',
    X + 'ytmusic-thumbnail-renderer img,' + X + 'img.yt-img-shadow,' + X + '.thumbnail img{border-radius:10px}',
    X + 'ytmusic-play-button-renderer{--ytmusic-play-button-background-color:' + C.acc + '!important;--ytmusic-play-button-icon-color:#fff!important;--ytmusic-play-button-active-background-color:' + C.acc2 + '!important}',
    X + 'ytmusic-item-thumbnail-overlay-renderer[indexed] #background{background:rgba(59,47,36,.35)!important}',
    /* 卡片縮圖上的圓形播放鈕：不顯示（留在頁面裡、只是看不到也按不到，點縮圖照常打開那一頁） */
    X + 'ytmusic-two-row-item-renderer ytmusic-play-button-renderer,' + X + 'ytmusic-two-row-item-renderer ytmusic-item-thumbnail-overlay-renderer #play-button{opacity:0!important;pointer-events:none!important}',
    /* 按鈕 */
    X + 'yt-button-shape button.yt-spec-button-shape-next--filled,' + X + 'yt-button-shape button.yt-spec-button-shape-next--mono.yt-spec-button-shape-next--filled{background:' + C.acc + '!important;color:' + C.accFg + '!important}',
    X + 'yt-button-shape button.yt-spec-button-shape-next--tonal{background:' + C.s2 + '!important;color:' + C.fg + '!important}',
    X + 'yt-button-shape button.yt-spec-button-shape-next--outline{border-color:' + C.line + '!important;color:' + C.fg + '!important;background:' + C.card + '!important}',
    X + 'yt-button-shape button.yt-spec-button-shape-next--text{color:' + C.acc + '!important}',
    /* 彈出選單、對話框 */
    X + 'tp-yt-paper-listbox,' + X + 'ytmusic-menu-popup-renderer,' + X + 'tp-yt-iron-dropdown,' + X + 'ytmusic-multi-page-menu-renderer,' + X + 'ytmusic-dialog,' + X + 'tp-yt-paper-dialog,' + X + 'ytmusic-toggle-menu-service-item-renderer,' + X + 'ytmusic-menu-navigation-item-renderer,' + X + 'ytmusic-menu-service-item-renderer,' + X + 'tp-yt-paper-toast,' + X + 'ytmusic-notification-action-renderer{background:' + C.card + '!important;color:' + C.fg + '!important}',
    X + 'tp-yt-paper-listbox,' + X + 'ytmusic-menu-popup-renderer,' + X + 'tp-yt-paper-dialog{border-radius:12px!important;box-shadow:0 10px 30px rgba(80,50,20,.22)!important}',
    X + 'tp-yt-iron-overlay-backdrop{background:rgba(59,47,36,.35)!important}',
    /* 進度條 */
    X + '#progress-bar,' + X + 'tp-yt-paper-slider{--paper-slider-active-color:' + C.acc + '!important;--paper-slider-knob-color:' + C.acc + '!important;--paper-slider-knob-start-color:' + C.acc + '!important;--paper-slider-container-color:' + C.line + '!important}',
    /* 下方播放列：卡片樣式＋往右讓出 ✕ 的位置 */
    X + 'ytmusic-player-bar{background:' + C.bar + '!important;border-top:1px solid ' + C.line + '!important;box-shadow:0 -4px 16px rgba(80,50,20,.10)!important;color:' + C.fg + '!important}',
    X + 'ytmusic-player-bar.wsMuShift,' + X + '.wsMuShift{padding-left:46px!important;box-sizing:border-box!important}',
    X + '#player-bar-background{background:' + C.bar + '!important}',
    X + 'ytmusic-player-bar .title,' + X + 'ytmusic-player-bar yt-formatted-string.title{color:' + C.fg + '!important;font-weight:700}',
    X + 'ytmusic-player-bar .byline,' + X + 'ytmusic-player-bar .subtitle{color:' + C.mut + '!important}',
    X + 'ytmusic-player-bar tp-yt-paper-icon-button,' + X + 'ytmusic-player-bar yt-icon-button,' + X + 'ytmusic-player-bar yt-icon{color:' + C.fg + '!important;--iron-icon-fill-color:' + C.fg + '}',
    X + 'ytmusic-player-bar #play-pause-button{color:' + C.acc + '!important;--iron-icon-fill-color:' + C.acc + '}',
    X + 'ytmusic-player-bar .thumbnail-image-wrapper img,' + X + 'ytmusic-player-bar img.image{border-radius:10px!important}',
    /* 播放頁（點開歌曲） */
    X + 'ytmusic-player-page,' + X + '#player-page{background:linear-gradient(' + C.bg2 + ',' + C.bg + ' 60%)!important;color:' + C.fg + '!important}',
    X + 'ytmusic-player-page #side-panel,' + X + 'ytmusic-tab-renderer,' + X + 'ytmusic-player-queue,' + X + 'ytmusic-description-shelf-renderer,' + X + 'tp-yt-paper-tabs{background:transparent!important;color:' + C.fg + '!important}',
    X + 'tp-yt-paper-tab{color:' + C.mut + '!important}',
    X + 'tp-yt-paper-tab.iron-selected{color:' + C.fg + '!important}',
    X + 'tp-yt-paper-tabs{--paper-tabs-selection-bar-color:' + C.acc + '}',
    X + 'ytmusic-player-page #player{border-radius:12px;overflow:hidden;box-shadow:0 10px 28px rgba(80,50,20,.25)}',
    X + 'ytmusic-player-queue-item[selected]{background:' + C.s2 + '!important;border-radius:12px}',
    /* 效能：拿掉耗電的模糊效果與背景動畫 */
    X + '*{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}',
    X + 'ytmusic-browse-response #background,' + X + '.immersive-background{animation:none!important;transition:none!important}',
    /* 介面方正一點：膠囊形的按鈕、標籤改成小圓角（只有圖示的圓形按鈕不動） */
    X + 'yt-button-shape button:not(.yt-spec-button-shape-next--icon-button),' + X + 'a.yt-spec-button-shape-next:not(.yt-spec-button-shape-next--icon-button),' + X + 'ytmusic-chip-cloud-chip-renderer,' + X + 'ytmusic-chip-cloud-chip-renderer .gradient-box,' + X + 'ytmusic-play-button-renderer.ytmusic-card-shelf-renderer,' + X + 'ytmusic-search-suggestions-section,' + X + 'ytmusic-search-box #suggestion-list{border-radius:10px!important}',
    /* 推銷 */
    X + 'ytmusic-mealbar-promo-renderer,' + X + 'ytmusic-statement-banner-renderer,' + X + 'ytmusic-popup-container ytmusic-mealbar-promo-renderer,' + X + '.wsMuHide{display:none!important}',
    /* ✕ 按鈕（固定在播放列最左邊） */
    '#wsMuX{position:fixed;z-index:2147483000;width:34px;height:34px;border-radius:50%;border:0;background:' + C.s2 + ';color:' + C.fg + ';display:none;place-items:center;padding:0;margin:0;cursor:pointer;box-shadow:0 1px 4px rgba(80,50,20,.18);-webkit-tap-highlight-color:transparent;transition:transform .12s,background .12s}',
    '#wsMuX.on{display:grid}',
    '#wsMuX svg{width:16px;height:16px;stroke:currentColor;stroke-width:2.6;fill:none;stroke-linecap:round}',
    '#wsMuX:active{transform:scale(.88);background:' + C.s3 + '}',
    /* 標誌的白字看不清楚：反相（紅色保留） */
    X + 'ytmusic-nav-bar ytmusic-logo img,' + X + 'ytmusic-nav-bar a.ytmusic-logo img,' + X + 'ytmusic-nav-bar #logo img,' + X + 'ytmusic-nav-bar .logo,' + X + 'ytmusic-nav-bar picture img{filter:invert(1) hue-rotate(180deg) saturate(1.3)}',
    X + '[style*="color: rgb(255, 255, 255)"]:not(img):not(a.yt-spec-button-shape-next--filled){color:' + C.fg + '!important}',
    /* 側邊選單的標誌、各種按鈕的白字：改成看得清楚的深棕色（實心重點色按鈕維持白字） */
    X + 'tp-yt-app-drawer ytmusic-logo img,' + X + 'tp-yt-app-drawer picture img,' + X + 'ytmusic-guide-renderer ytmusic-logo img,' + X + '#guide-wrapper .logo img,' + X + 'tp-yt-app-drawer a.ytmusic-logo img{filter:invert(1) hue-rotate(180deg) saturate(1.3)}',
    X + 'yt-button-shape button,' + X + 'button.yt-spec-button-shape-next,' + X + 'a.yt-spec-button-shape-next,' + X + 'ytmusic-guide-renderer button,' + X + 'ytmusic-guide-renderer yt-formatted-string,' + X + 'tp-yt-paper-item,' + X + 'tp-yt-paper-item yt-formatted-string{color:' + C.fg + '!important}',
    X + 'yt-button-shape button .yt-core-attributed-string,' + X + 'yt-button-shape button span,' + X + 'yt-button-shape button yt-icon,' + X + 'a.yt-spec-button-shape-next span{color:inherit!important}',
    X + 'yt-button-shape button.yt-spec-button-shape-next--filled,' + X + 'a.yt-spec-button-shape-next--filled,' + X + 'ytmusic-chip-cloud-chip-renderer[is-selected] a{color:' + C.accFg + '!important}',
    X + 'ytmusic-guide-renderer yt-button-shape button,' + X + 'tp-yt-app-drawer yt-button-shape button{background:' + C.s2 + '!important;border:1px solid ' + C.line + '!important}',
    X + '.wsMuDark{color:' + C.fg + '!important}',
    /* 使用Terra 瀏覽器的播放介面：藏起 YouTube Music 自己的播放列與播放頁（按鈕還在，由 App 控制） */
    'html.wsMuOwn ytmusic-player-bar,html.wsMuOwn #player-bar-background{position:fixed!important;left:-200vw!important;bottom:0!important;opacity:0!important;pointer-events:none!important}',
    /* YouTube Music 播放頁的展開／收合不要動畫（瞬間完成），收合的那一小段時間整頁透明（最多 2.5 秒，時間到一定恢復） */
    /* YouTube Music 自己認為播放頁「已收合」（player-ui-state 不是 PLAYER_PAGE_OPEN）時，播放頁一律不顯示：收合動畫、偶爾卡住沒消失的情況都看不到 */
    'html.wsMuOwn ytmusic-app-layout[player-ui-state]:not([player-ui-state*="PAGE_OPEN"]):not([player-ui-state*="FULLSCREEN"]) ytmusic-player-page{visibility:hidden!important;pointer-events:none!important}',
    'html.wsMuOwn.wsMuCol ytmusic-player-page,html.wsMuOwn.wsMuCol ytmusic-player#player{opacity:0!important}',
    /* 大張卡片：蓋在縮圖上的那層（原本是半透明黑，被換色後變成不透明的奶油色，把縮圖整個蓋住）改回透明 */
    X + 'ytmusic-two-row-item-renderer ytmusic-item-thumbnail-overlay-renderer,' + X + 'ytmusic-two-row-item-renderer ytmusic-item-thumbnail-overlay-renderer #background,' + X + 'ytmusic-two-row-item-renderer ytmusic-item-thumbnail-overlay-renderer #content,' + X + 'ytmusic-two-row-item-renderer .thumbnail-overlay,' + X + 'ytmusic-two-row-item-renderer ytmusic-thumbnail-renderer,' + X + 'ytmusic-two-row-item-renderer .image-wrapper,' + X + 'ytmusic-two-row-item-renderer yt-img-shadow{background:transparent!important;background-image:none!important}',
    X + 'ytmusic-two-row-item-renderer ytmusic-item-thumbnail-overlay-renderer::before,' + X + 'ytmusic-two-row-item-renderer ytmusic-item-thumbnail-overlay-renderer::after,' + X + 'ytmusic-two-row-item-renderer .image-wrapper::before,' + X + 'ytmusic-two-row-item-renderer .image-wrapper::after{background:none!important}',
    X + 'ytmusic-two-row-item-renderer ytmusic-item-thumbnail-overlay-renderer{opacity:1!important}',
    /* 大張卡片的縮圖一定顯示 */
    X + 'ytmusic-two-row-item-renderer ytmusic-thumbnail-renderer img,' + X + 'ytmusic-two-row-item-renderer .image img,' + X + 'ytmusic-two-row-item-renderer yt-img-shadow img,' + X + 'ytmusic-two-row-item-renderer img.wsMuImg{opacity:1!important;visibility:visible!important}',
    X + 'img.wsMuImg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:10px;z-index:0}',
    'html.wsMuOwn ytmusic-app-layout{--ytmusic-player-bar-height:0px!important}',
    /* 小播放器的影片縮圖（YouTube Music 會讓它浮在畫面上跟著捲動）：用 App 的播放列，所以藏起來 */
    'html.wsMuOwn ytmusic-app-layout:not([player-ui-state*="OPEN"]):not([player-ui-state*="FULL"]):not([player-page-open]) ytmusic-player#player{opacity:0!important;pointer-events:none!important}',
    'html.wsMuOwn #wsMuX{display:none!important}',
    'html.wsMuOff ytmusic-player-bar,html.wsMuOff #player-bar-background{visibility:hidden!important;pointer-events:none!important}',
    'html.wsMuOff ytmusic-app-layout{--ytmusic-player-bar-height:0px!important}',
    '.wsMuBlk{pointer-events:none!important}'
  ].join('\n');
  function addCss() {
    var p = document.head || document.documentElement; if (!p) return;
    var s = document.getElementById('wsMuCss');
    if (!s) { s = document.createElement('style'); s.id = 'wsMuCss'; p.appendChild(s); }
    if (s.textContent !== css) s.textContent = css;
    if (s.nextElementSibling && s.parentNode === document.head) document.head.appendChild(s);   /* 放最後，蓋過 YouTube 的樣式 */
    document.documentElement.classList.add('wsMu');
    var meta = document.querySelector('meta[name="theme-color"]'); if (meta && meta.content !== C.card) meta.content = C.card;
  }
  addCss();
  document.addEventListener('DOMContentLoaded', addCss);

  var offAt = 0;
  function collapsePage0() { try { if (window.__wsMuCollapse) window.__wsMuCollapse(); } catch (e) {} }
  function stop() {
    try { var v = document.querySelector('video'); if (v) v.pause(); } catch (e) {}
    offAt = Date.now();
    document.documentElement.classList.add('wsMuOff');
    try { localStorage.setItem('__wsMuStopped', '1'); } catch (e) {}
    collapsePage0();
    try { if (window.WSPage && WSPage.video) WSPage.video(false, 0, 0); } catch (e) {}
    try { if (navigator.mediaSession) { navigator.mediaSession.playbackState = 'none'; navigator.mediaSession.metadata = null; } } catch (e) {}
    place();
  }
  window.__wsMuStop = stop;
  var loadAt = Date.now(), lastPlayAt = 0;
  /* 關掉音樂後重新整理頁面：YouTube Music 會自己接著播，這裡擋下來（你點歌才播） */
  if (window.__wsMuPlayFn) document.removeEventListener('play', window.__wsMuPlayFn, true);
  window.__wsMuPlayFn = function (e) {
    if (!e.target || e.target.tagName !== 'VIDEO') return;
    lastPlayAt = Date.now();
    dlog('video play');
    var stopped = false; try { stopped = localStorage.getItem('__wsMuStopped') === '1'; } catch (x) {}
    /* 只在頁面剛載入的 15 秒內擋（重新整理後 YouTube Music 自己接著播的情況）；之後你按播放一律放行 */
    if (stopped && Date.now() - loadAt < 15000 && !(Date.now() - tapAt < 4000)) { dlog('block auto-resume'); try { e.target.pause(); } catch (x) {} document.documentElement.classList.add('wsMuOff'); }
    else if (stopped) { try { localStorage.removeItem('__wsMuStopped'); } catch (x) {} document.documentElement.classList.remove('wsMuOff'); }
  };
  document.addEventListener('play', window.__wsMuPlayFn, true);
  if (window.__wsMuPlayingFn) document.removeEventListener('playing', window.__wsMuPlayingFn, true);
  window.__wsMuPlayingFn = function () { var st = false; try { st = localStorage.getItem('__wsMuStopped') === '1'; } catch (e) {} if (Date.now() - offAt > 800 && !st) { document.documentElement.classList.remove('wsMuOff'); } };
  document.addEventListener('playing', window.__wsMuPlayingFn, true);


  /* 找下方播放列：先用 YouTube Music 的元件名稱，找不到就找「貼在畫面最下面、跟螢幕一樣寬、裡面有圖片」的元素 */
  function findBar() {
    var b = document.querySelector('ytmusic-player-bar');
    if (b && b.getClientRects().length && b.getBoundingClientRect().height > 20) return b;
    var y = innerHeight - 20, el = document.elementFromPoint(innerWidth / 2, y), best = null;
    for (var n = el; n && n !== document.body; n = n.parentElement) {
      var r = n.getBoundingClientRect();
      if (r.width >= innerWidth * .9 && r.height > 40 && r.height < 140 && r.bottom >= innerHeight - 4 && n.querySelector('img')) { best = n; break; }
    }
    return best;
  }
  var XSVG = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  function btn() {
    var b = document.getElementById('wsMuX');
    if (!b) {
      b = document.createElement('button');
      b.id = 'wsMuX'; b.type = 'button'; b.setAttribute('aria-label', '關閉播放'); b.innerHTML = XSVG;
      ['pointerdown', 'mousedown', 'touchstart', 'touchend'].forEach(function (ev) { b.addEventListener(ev, function (e) { e.stopPropagation(); }, {passive: true}); });
      b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); stop(); }, true);
      (document.body || document.documentElement).appendChild(b);
    }
    return b;
  }
  var lastBar = null;
  function place() {
    var b = btn();
    if (window.__wsMuCmd && (function () { try { return localStorage.getItem('__wsMuOwn') !== '0'; } catch (e) { return true; } })()) { b.classList.remove('on'); if (lastBar) lastBar.classList.remove('wsMuShift'); return; }
    var bar = document.documentElement.classList.contains('wsMuOff') ? null : findBar();
    if (lastBar && lastBar !== bar) lastBar.classList.remove('wsMuShift');
    lastBar = bar;
    if (!bar) { b.classList.remove('on'); return; }
    bar.classList.add('wsMuShift');
    var r = bar.getBoundingClientRect();
    /* 有進度條在播放列上緣時，按鈕對齊播放列內容的中間 */
    var img = bar.querySelector('.thumbnail-image-wrapper img, .middle-controls img, img');
    var ir = img && img.getBoundingClientRect();
    var cy = ir && ir.height > 10 ? ir.top + ir.height / 2 : r.top + r.height / 2;
    b.style.left = (r.left + 7) + 'px';
    b.style.top = Math.round(cy - 17) + 'px';
    b.classList.add('on');
  }
  /* 全面檢查：畫面上的文字如果是白色／很淺，而它後面的底色也是淺色，就改成深棕色（縮圖、實心按鈕上的白字不動） */
  function parseRgb(c) { var m = /rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[,/ ]+([\d.]+))?/.exec(c || ''); return m ? [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]] : null; }
  function lum(c) { return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; }
  function bgLight(el) {
    for (var n = el, g = 0; n && n.nodeType === 1 && g < 14; n = n.parentElement, g++) {
      var cs = getComputedStyle(n);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return /gradient/.test(cs.backgroundImage) ? null : false;
      var b = parseRgb(cs.backgroundColor);
      if (b && b[3] > 0.5) return lum(b) > 0.62;
    }
    return true;   /* 一路都透明：就是頁面的奶油色底 */
  }
  function fixContrast() {
    var els = document.querySelectorAll('yt-formatted-string, .yt-core-attributed-string, tp-yt-paper-item, button, a, span, h1, h2, h3, .title, .subtitle, .text, yt-icon, tp-yt-paper-tab, label, input');
    var n = 0;
    for (var i = 0; i < els.length && n < 500; i++) {
      var el = els[i]; if (el.__wsC === VER) continue;
      var r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight) continue;
      n++; el.__wsC = VER;
      if (el.closest('ytmusic-immersive-header-renderer, ytmusic-visual-header-renderer, ytmusic-fullbleed-thumbnail-renderer, ytmusic-item-thumbnail-overlay-renderer, ytmusic-play-button-renderer, ytmusic-player-page, ytmusic-player-bar, .yt-spec-button-shape-next--filled, ytmusic-thumbnail-renderer, #wsMuX, ytmusic-chip-cloud-chip-renderer[is-selected]')) continue;
      var isIcon = el.tagName === 'YT-ICON';
      if (!isIcon && !(el.childNodes.length && Array.prototype.some.call(el.childNodes, function (x) { return x.nodeType === 3 && x.nodeValue.trim(); })) && el.tagName !== 'INPUT') continue;
      var c = parseRgb(getComputedStyle(el).color); if (!c || c[3] < 0.2) continue;
      if (lum(c) < 0.72) continue;
      var bl = bgLight(el);
      if (bl === true) el.classList.add('wsMuDark');
    }
  }
  /* 不需要的區塊：「繼續收聽」 */
  function hideShelves() {
    qa('ytmusic-carousel-shelf-renderer, ytmusic-shelf-renderer, ytmusic-immersive-carousel-shelf-renderer').forEach(function (sh) {
      if (sh.__wsSh === VER) return;
      var t = txt(q('h2 .title, .header .title, yt-formatted-string.title, h2', sh)); if (!t) return;
      sh.__wsSh = VER;
      if (/^(繼續收聽|继续收听|繼續聆聽|Continue listening|Keep listening)$/i.test(t)) { sh.classList.add('wsMuHide'); dlog('hide shelf ' + t); }
    });
  }
  function hidePromos() {
    try { hideShelves(); } catch (e) {}
    try { fixContrast(); } catch (e) {}
    var nav = document.querySelector('ytmusic-nav-bar'); if (!nav) return;
    nav.querySelectorAll('a,button,yt-button-renderer,yt-button-shape').forEach(function (el) {
      var t = (el.textContent || '').replace(/\s/g, '');
      if (/^(開啟應用程式|开启应用|開啟App|OpenApp|Openapp|使用應用程式|在應用程式中開啟)$/i.test(t)) (el.closest('yt-button-renderer') || el).classList.add('wsMuHide');
    });
  }
  /* ---------- 由 App 的播放介面控制（跟離線音樂播放器同一套） ---------- */
  var B = window.WSPage;
  var DLOG = window.__wsMuLog = window.__wsMuLog || [];
  function dlog(m) { DLOG.push(new Date().toTimeString().slice(0, 8) + ' ' + m); if (DLOG.length > 60) DLOG.shift(); }
  function own() { try { return localStorage.getItem('__wsMuOwn') !== '0'; } catch (e) { return true; } }
  function q(sel, root) { return (root || document).querySelector(sel); }
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function txt(el) { return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
  function lbl(el) { return el ? ((el.getAttribute('aria-label') || el.getAttribute('title') || '') + ' ' + (el.querySelector('[aria-label]') ? el.querySelector('[aria-label]').getAttribute('aria-label') : '')).trim() : ''; }
  function findBtn(list) { for (var i = 0; i < list.length; i++) { var e = q(list[i]); if (e) return e; } return null; }
  function findByLabel(re) { var all = qa('ytmusic-player-bar button,ytmusic-player-bar tp-yt-paper-icon-button,ytmusic-player-bar yt-icon-button,ytmusic-player-page button,ytmusic-player-page tp-yt-paper-icon-button'); for (var i = 0; i < all.length; i++) if (re.test(lbl(all[i]))) return all[i]; return null; }
  function vidNow() { try { var mp = document.getElementById('movie_player'); var d = mp && mp.getVideoData && mp.getVideoData(); if (d && d.video_id) return d.video_id; } catch (e) {} try { return new URL(location.href).searchParams.get('v') || ''; } catch (e) { return ''; } }
  function bigArt(md, fb) {
    var a = md && md.artwork, best = '', bw = 0;
    if (a && a.length) for (var i = 0; i < a.length; i++) { var w = parseInt(String(a[i].sizes || '0').split('x')[0], 10) || 0; if (w >= bw) { bw = w; best = a[i].src; } }
    best = best || fb || '';
    return best.replace(/=w\d+-h\d+[^&]*$/, '=w544-h544-l90-rj');
  }
  function repeatMode() {
    var b = findBtn(['ytmusic-player-bar .repeat', 'ytmusic-player-page .repeat', '.repeat.ytmusic-player-bar']) || findByLabel(/重複|repeat/i);
    var l = lbl(b), m = (b && b.getAttribute('repeat-mode')) || (q('ytmusic-player-bar') && q('ytmusic-player-bar').getAttribute('repeat-mode_')) || '';
    if (/ONE/i.test(m) || /一首|單曲|repeat one/i.test(l)) return 'one';
    if (/ALL/i.test(m) || /全部|所有|repeat all/i.test(l)) return 'all';
    return 'off';
  }
  function queue() {
    var out = [];
    qa('ytmusic-player-queue-item').slice(0, 150).forEach(function (it, i) {
      if (!it.getClientRects && !it.querySelector) return;
      var t = txt(q('.song-title', it)), by = txt(q('.byline', it)), im = q('img', it);
      if (!t) return;
      var src = im ? (im.getAttribute('src') || '') : '';
      if (!src || /^data:/.test(src)) { try { var th = findThumbs(rowData(it), 0); if (th) { src = th[0].url; if (/^\/\//.test(src)) src = 'https:' + src; } } catch (e) {} }
      out.push({i: i, t: t, a: by, img: src, d: txt(q('.duration', it)), on: it.hasAttribute('selected') || it.getAttribute('play-button-state') === 'playing' || it.getAttribute('play-button-state') === 'paused'});
    });
    return out;
  }
  var tapAt = 0, lastTap = 0, lastSent = '', lastQ = '', lastVid = '', lastTime = 0, offState = false;
  function state(force) {
    if (!own() || !B || !B.muState) return;
    var v = q('video'), md = null; try { md = navigator.mediaSession && navigator.mediaSession.metadata; } catch (e) {}
    var bar = q('ytmusic-player-bar');
    var title = (md && md.title) || txt(bar && q('.title', bar));
    var artist = (md && md.artist) || txt(bar && q('.byline', bar)).split('•')[0].trim();
    var vid = vidNow();
    /* 剛打開頁面時 YouTube Music 會載入上次的歌但沒在播：不要當成正在播放 */
    var off = document.documentElement.classList.contains('wsMuOff') || !title || !v || !v.src || !(lastPlayAt > 0 || (v && !v.paused));
    var likeR = q('ytmusic-player-bar ytmusic-like-button-renderer') || q('ytmusic-like-button-renderer');
    var o = {off: off, vid: vid, title: title, artist: artist, album: (md && md.album) || '',
      art: bigArt(md, bar && q('img', bar) && q('img', bar).getAttribute('src')),
      cur: v ? Math.round(v.currentTime * 10) / 10 : 0, dur: v && isFinite(v.duration) ? Math.round(v.duration) : 0,
      playing: !!(v && !v.paused && !v.ended), shuffle: false, repeat: repeatMode(),
      like: likeR ? (likeR.getAttribute('like-status') || '') : ''};
    /* 歌手頁的連結（播放列下方歌手名字的連結），讓 App 點歌手名字可以直接打開歌手頁 */
    var al = bar && q('.byline a[href*="channel/"], .byline a[href*="browse/UC"], .subtitle a[href*="channel/"]', bar); o.aurl = al ? (al.getAttribute('href') || '') : '';
    var sh = findBtn(['ytmusic-player-bar .shuffle', 'ytmusic-player-page .shuffle']); if (sh) o.shuffle = sh.getAttribute('aria-pressed') === 'true' || sh.hasAttribute('active');
    if (vid && vid !== lastVid) { o.open = Date.now() - lastTap < 5000 ? 1 : 0; lastVid = vid; lastTap = 0; }
    var Q = queue(), qk = JSON.stringify(Q);
    if (qk !== lastQ || force) { o.queue = Q; lastQ = qk; }
    var k = JSON.stringify([o.off, o.vid, o.title, o.artist, o.aurl, o.art, o.dur, o.playing, o.shuffle, o.repeat, o.like, Math.floor(o.cur / 15)]);
    if (k === lastSent && !o.queue && !o.open && !force && Date.now() - lastTime < 5000) return;
    lastSent = k; lastTime = Date.now();
    try { B.muState(JSON.stringify(o)); } catch (e) {}
  }
  window.__wsMuState = state;
  /* 點歌後 YouTube Music 會自動打開它自己的播放頁：改由 App 的播放面板顯示，所以把它收起來 */
  var collapseAt = 0;
  function pageOpen() {
    var lay = q('ytmusic-app-layout');
    if (lay) {
      var st = lay.getAttribute('player-ui-state') || lay.getAttribute('player-ui-state_') || '';
      if (st) return /PAGE_OPEN|FULLSCREEN/i.test(st);
      if (lay.hasAttribute('player-page-open') || lay.hasAttribute('player-page-open_')) return true;
    }
    if (/^\/watch/.test(location.pathname)) return true;
    var pp = q('ytmusic-player-page'); if (!pp) return false;
    var r = pp.getBoundingClientRect();
    return r.height > innerHeight * 0.5 && r.top < innerHeight * 0.3 && r.bottom > innerHeight * 0.6;
  }
  /* 清單有沒有真的顯示在畫面上（YouTube Music 的播放頁開著時，會把清單整個藏起來 → 畫面空白） */
  function reallyVisible(el) {
    for (var n = el, g = 0; n && n.nodeType === 1 && g < 30; n = n.parentElement, g++) {
      var cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false;
    }
    return !!el;
  }
  function contentShown() {
    var pts = [[innerWidth / 2, innerHeight * 0.35], [innerWidth / 2, innerHeight * 0.6], [innerWidth * 0.3, innerHeight * 0.5]];
    for (var i = 0; i < pts.length; i++) {
      var el = document.elementFromPoint(pts[i][0], pts[i][1]);
      if (!reallyVisible(el)) continue;
      if (el && el.closest && el.closest('#content, ytmusic-browse-response, ytmusic-section-list-renderer, ytmusic-search-page, ytmusic-tabbed-search-results-renderer, ytmusic-guide-renderer, tp-yt-app-drawer, ytmusic-nav-bar, ytmusic-search-box, tp-yt-iron-dropdown, ytmusic-popup-container, tp-yt-paper-dialog')) return true;
    }
    return false;
  }
  function chevron() {
    var pp = q('ytmusic-player-page'); if (!pp) return null;
    var c = pp.querySelectorAll('[icon*="expand_more"], [icon*="arrow_down"], [icon*="chevron_down"], [icon*="keyboard_arrow_down"], [icon*="collapse"]');
    for (var i = 0; i < c.length; i++) { var b = c[i].closest('button, tp-yt-paper-icon-button, yt-icon-button, yt-button-shape') || c[i]; return b; }
    var bs = pp.querySelectorAll('button, tp-yt-paper-icon-button, yt-icon-button');
    for (var k = 0; k < bs.length; k++) if (/收合|最小化|縮小|收起|關閉|向下|minimi|collapse|close|down/i.test(lbl(bs[k]))) return bs[k];
    return null;
  }
  /* YouTube Music 播放頁左上角的「⌄」收合鍵：用位置找（不同版本名稱不一樣） */
  function pageChevron() {
    var pp = q('ytmusic-player-page'); if (!pp) return null;
    var pr = pp.getBoundingClientRect(); if (pr.height < innerHeight * 0.5 || pr.top > innerHeight * 0.3) return null;
    var pts = [[0.13, 40], [0.12, 30], [0.14, 52], [0.1, 44]];
    for (var i = 0; i < pts.length; i++) {
      var el = document.elementFromPoint(innerWidth * pts[i][0], pr.top + pts[i][1]);
      if (el && pp.contains(el)) { var b = el.closest('button, tp-yt-paper-icon-button, yt-icon-button, yt-button-shape, [role="button"]') || el; return b; }
    }
    var bs = pp.querySelectorAll('button, tp-yt-paper-icon-button, yt-icon-button');
    for (var k = 0; k < bs.length; k++) { var r = bs[k].getBoundingClientRect(); if (r.width > 10 && r.left < innerWidth * 0.3 && r.top - pr.top < 90) return bs[k]; }
    return chevron();
  }
  /* 點歌後：YouTube Music 一打開它的播放頁就按「⌄」收起來（這時 App 的播放面板蓋在上面，看不到過程） */
  var colT = 0;
  var colHideT = 0, colRunning = false;
  function colHide() {
    document.documentElement.classList.add('wsMuCol');
    clearTimeout(colHideT);
    colHideT = setTimeout(function () { document.documentElement.classList.remove('wsMuCol'); }, 2500);
  }
  function collapseSoon() {
    clearInterval(colT);
    colHide();
    var t0 = Date.now(), tries = 0;
    colRunning = true;
    colT = setInterval(function () {
      if (Date.now() - t0 > 6000 || tries > 6) { clearInterval(colT); colRunning = false; return; }
      var b = pageChevron() || q('.toggle-player-page-button');
      if (b && pageOpen()) { tries++; dlog('collapse ' + (tries % 2 ? 'click ' : 'tap ') + (b.tagName || '') + ' try ' + tries); if (tries % 2) click(b); else fakeTap(b, null, null); }
      else if (tries && !pageOpen()) { dlog('collapsed'); clearInterval(colT); colRunning = false; setTimeout(function () { document.documentElement.classList.remove('wsMuCol'); }, 150); }
    }, 120);
  }
  function collapsePage() { collapseSoon(); }
  window.__wsMuCollapse = function () { collapseAt = 0; collapsePage(); };
  function click(el) { if (!el) return false; try { el.click(); return true; } catch (e) { return false; } }
  /* ---------- 收藏連續播放：播放清單存在 YouTube Music 網頁裡（App 在背景、螢幕關著也照樣接下一首）。
     一首播完先攔下 YouTube Music 自己的「自動播放」，改播清單裡的下一首 ---------- */
  function fqGet() { try { return JSON.parse(localStorage.getItem('__wsFQ') || 'null'); } catch (e) { return null; } }
  function fqSet(o) { try { if (o) localStorage.setItem('__wsFQ', JSON.stringify(o)); else localStorage.removeItem('__wsFQ'); } catch (e) {} }
  /* （vidNow 用上面那個：先問播放器正在播哪一首，網址在歌手頁、搜尋頁時也正確） */
  function fqNext(why) {
    var fq = fqGet(); if (!fq || !fq.ids || !fq.ids.length) return false;
    fq.i = (fq.i + 1) % fq.ids.length; fq.t = Date.now(); fqSet(fq);
    dlog('favq next ' + why + ' -> ' + fq.i + ' ' + fq.ids[fq.i]);
    try { B.muState(JSON.stringify({fqIdx: fq.i, fqVid: fq.ids[fq.i]})); } catch (e) {}
    location.href = 'https://music.youtube.com/watch?v=' + fq.ids[fq.i];
    return true;
  }
  if (!window.__wsFQh) {
    window.__wsFQh = 1;
    document.addEventListener('ended', function (e) {
      var t = e.target; if (!t || t.tagName !== 'VIDEO') return;
      var fq = fqGet(); if (!fq || !fq.ids || !fq.ids.length) return;
      var cv = vidNow();
      if (cv && cv !== fq.ids[fq.i]) { dlog('favq stop: playing ' + cv); fqSet(null); return; }   /* 自己換了別首：清單結束 */
      e.stopImmediatePropagation(); e.preventDefault();
      fqNext('ended');
    }, true);
    /* 換頁後：是清單裡的這首就確定開始播 */
    setTimeout(function () { var fq = fqGet(); if (fq && fq.t && Date.now() - fq.t < 30000 && vidNow() === fq.ids[fq.i] && window.__wsMuCmd) window.__wsMuCmd('playVid', fq.ids[fq.i]); }, 1800);
  }
  window.__wsMuCmd = function (c, a) {
    var v = q('video');
    /* 打開歌手頁：在 YouTube Music 裡面換頁（不重新載入網頁），正在播的歌不會中斷，也不會跳出「要離開這個網頁嗎」 */
    if (c === 'artist') {
      var app0 = q('ytmusic-app'), id0 = /^UC[\w-]{10,}$/.test(a || '') ? a : '';
      function nav(ep) { if (!app0) return false; app0.dispatchEvent(new CustomEvent('yt-navigate', {bubbles: true, composed: true, detail: {endpoint: ep}})); return true; }
      if (id0) { dlog('artist nav ' + id0); nav({browseEndpoint: {browseId: id0, browseEndpointContextSupportedConfigs: {browseEndpointContextMusicConfig: {pageType: 'MUSIC_PAGE_TYPE_ARTIST'}}}}); return; }
      var bar0 = q('ytmusic-player-bar'), al0 = bar0 && q('.byline a[href*="channel/"], .byline a[href*="browse/UC"], .subtitle a[href*="channel/"]', bar0);
      if (al0) { dlog('artist link click'); click(al0); return; }
      if (a) { dlog('artist search ' + a); nav({searchEndpoint: {query: a}}); }
      return;
    }
    if (c === 'favq') { var o = null; try { o = a ? JSON.parse(a) : null; } catch (e) {} if (o) o.t = Date.now(); fqSet(o); dlog('favq set ' + (o ? o.i + '/' + o.ids.length : 'off')); return; }
    if (/^(play|playVid|playQuery|toggle|next|prev|q)$/.test(c)) { try { localStorage.removeItem('__wsMuStopped'); } catch (e) {} tapAt = Date.now(); document.documentElement.classList.remove('wsMuOff'); }
    if (c === 'diag') {
      var lay = q('ytmusic-app-layout'), pp = q('ytmusic-player-page'), v0 = q('video'), r0 = pp ? pp.getBoundingClientRect() : null;
      var at = lay ? Array.prototype.map.call(lay.attributes, function (x) { return x.name + (x.value ? '=' + x.value.slice(0, 30) : ''); }).join(' ') : '(無 layout)';
      var info = ['VER ' + VER + ' app ' + (window.__wsCfg && window.__wsCfg.ver || '') + '  url ' + location.pathname + location.search.slice(0, 30), 'hidden=' + document.hidden + ' vis=' + document.visibilityState, 'html.class=' + document.documentElement.className,
        'layout: ' + at, 'playerPage: ' + (r0 ? Math.round(r0.top) + ',' + Math.round(r0.height) + ' vis=' + getComputedStyle(pp).visibility + ' disp=' + getComputedStyle(pp).display : '無'),
        'pageOpen=' + pageOpen() + ' contentShown=' + contentShown(), 'toggleBtn=' + !!q('.toggle-player-page-button') + ' chevron=' + !!chevron(),
        'stack(center)=' + stackAt(innerWidth / 2, innerHeight / 2), 'stack(40%)=' + stackAt(innerWidth / 2, innerHeight * 0.4), 'blk=' + qa('.wsMuBlk').map(desc).join(' | '), 'inert=' + qa('[inert]').map(function (x) { return x.tagName.toLowerCase(); }).join(','), 'dialogs=' + dialogsInfo(), 'center=' + (function () { var e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return e ? e.tagName + '#' + e.id + '.' + String(e.className).slice(0, 40) : 'null'; })(),
        'video: ' + (v0 ? 'paused=' + v0.paused + ' t=' + Math.round(v0.currentTime) + ' src=' + !!v0.src : '無'), 'rows=' + qa('ytmusic-responsive-list-item-renderer').length + ' cards=' + qa('ytmusic-two-row-item-renderer').length + ' queue=' + qa('ytmusic-player-queue-item').length,
        'card: ' + (function () { try { var c = q('ytmusic-two-row-item-renderer'); if (!c) return '無'; var im = q('img', c), ov = q('ytmusic-item-thumbnail-overlay-renderer', c), bg = ov && q('#background', ov);
          return 'img=' + (im ? (im.complete ? 'ok' : 'loading') + ' ' + im.naturalWidth + ' op=' + getComputedStyle(im).opacity + ' src=' + String(im.getAttribute('src') || '').slice(0, 40) : '無') + ' | ov=' + (ov ? getComputedStyle(ov).backgroundColor + ' op=' + getComputedStyle(ov).opacity : '無') + ' | bg=' + (bg ? getComputedStyle(bg).backgroundColor + ' ' + getComputedStyle(bg).backgroundImage.slice(0, 40) : '無') + ' | mine=' + !!q('img.wsMuImg', c) + ' | kids=' + Array.prototype.map.call((q('ytmusic-thumbnail-renderer, .image-wrapper', c) || c).children, function (x) { return x.tagName.toLowerCase() + (x.id ? '#' + x.id : ''); }).join(','); } catch (e) { return 'err ' + e.message; } })(),
        'stopped=' + (function () { try { return localStorage.getItem('__wsMuStopped'); } catch (e) { return '?'; } })(), '--- log ---'].concat(DLOG.slice(-30)).join('\n');
      try { B.muState(JSON.stringify({diag: info})); } catch (e) {}
      return;
    }
    if (c === 'lyrics') { ytLyrics(a).then(function (r) { try { B.muState(JSON.stringify({lyrics: {vid: a, text: r && r.text || '', src: r && r.src || ''}})); } catch (e) {} }); return; }
    if (c === 'own') { try { localStorage.setItem('__wsMuOwn', a === '0' ? '0' : '1'); } catch (e) {} document.documentElement.classList.toggle('wsMuOwn', a !== '0'); state(true); return; }
    /* 從收藏打開歌曲：等頁面載好這首歌之後開始播（最多試 20 秒，開始播就停） */
    if (c === 'playVid') {
      clearInterval(window.__wsPVt); var pn = 0;
      window.__wsPVt = setInterval(function () {
        var v2 = q('video');
        if (++pn > 40 || (a && location.href.indexOf(a) < 0 && pn > 6)) { clearInterval(window.__wsPVt); return; }
        if (!v2) return;
        if (!v2.paused && v2.currentTime > 0.2) { clearInterval(window.__wsPVt); state(true); return; }
        if (v2.paused && pn % 2 === 0) { var pb2 = findBtn(['ytmusic-player-bar #play-pause-button', '#play-pause-button']); if (!(pb2 && click(pb2))) { try { var pr = v2.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {} } }
      }, 500);
      return;
    }
    /* 從辨識紀錄播放：等搜尋結果出來，播最上面那首歌（最佳結果是歌曲／影片就播它，否則播清單第一首） */
    if (c === 'playQuery') {
      if (window.__wsPQ && window.__wsPQ.q === a && Date.now() - window.__wsPQ.t < 30000) return;
      clearInterval(window.__wsPQt); var qn = 0, seen = 0;
      window.__wsPQt = setInterval(function () {
        if (++qn > 50) { clearInterval(window.__wsPQt); return; }
        if (!/^\/search/.test(location.pathname)) return;
        var cur = ''; try { cur = new URLSearchParams(location.search).get('q') || ''; } catch (e) {}
        if (cur !== a) return;
        var card = q('ytmusic-card-shelf-renderer'), cardSong = card && q('a[href*="watch?v="]', card);
        var rows = qa('ytmusic-shelf-renderer ytmusic-responsive-list-item-renderer').filter(function (x) { return q('a[href*="watch?v="]', x); });
        if (!cardSong && !rows.length) return;
        if (++seen < 2) return;
        var box = cardSong ? card : rows[0];
        var pb = q('ytmusic-play-button-renderer', box) || (cardSong ? q('yt-button-shape button, a.yt-spec-button-shape-next', card) : null) || q('a[href*="watch?v="]', box);
        clearInterval(window.__wsPQt);
        window.__wsPQ = {q: a, t: Date.now()};
        click(pb);
        /* 點了之後確認有開始播 */
        setTimeout(function () { var v3 = q('video'); if (v3 && v3.paused && v3.currentSrc) { var p3 = findBtn(['ytmusic-player-bar #play-pause-button', '#play-pause-button']); if (p3) click(p3); } state(true); }, 2500);
      }, 400);
      return;
    }
    if (c === 'toggle' || c === 'play' || c === 'pause') {
      if (!v) return;
      var want = c === 'toggle' ? v.paused : c === 'play';
      var pb = findBtn(['ytmusic-player-bar #play-pause-button', '#play-pause-button']);
      if (pb && want === v.paused) click(pb); else if (want) v.play(); else v.pause();
      setTimeout(function () { if (want && v.paused) v.play(); if (!want && !v.paused) v.pause(); state(true); }, 400);
    }
    else if (c === 'next') { if (!click(findBtn(['ytmusic-player-bar .next-button', '.next-button']) || findByLabel(/下一首|next/i))) {} }
    else if (c === 'prev') { if (v && v.currentTime > 4) v.currentTime = 0; else click(findBtn(['ytmusic-player-bar .previous-button', '.previous-button']) || findByLabel(/上一首|previous/i)); }
    else if (c === 'seek') { if (v) v.currentTime = +a || 0; }
    else if (c === 'shuffle') click(findBtn(['ytmusic-player-bar .shuffle', 'ytmusic-player-page .shuffle']) || findByLabel(/隨機|shuffle/i));
    else if (c === 'repeat') click(findBtn(['ytmusic-player-bar .repeat', 'ytmusic-player-page .repeat']) || findByLabel(/重複|repeat/i));
    else if (c === 'like' || c === 'dislike') { var r = q('ytmusic-player-bar ytmusic-like-button-renderer') || q('ytmusic-like-button-renderer'); if (r) click(q(c === 'like' ? '#button-shape-like button, .like button, .like' : '#button-shape-dislike button, .dislike button, .dislike', r)); }
    else if (c === 'q') { var it = qa('ytmusic-player-queue-item')[+a]; if (it) click(q('ytmusic-play-button-renderer, .song-info, .song-title', it) || it); }
    else if (c === 'stop') { stop(); }
    setTimeout(function () { state(true); }, 350);
  };
  /* 點歌：記下來（新歌開始時 App 自動打開播放介面）；點了沒反應時再補按一次播放 */
  /* 點歌：整列都可以點（不用剛好點到縮圖），按下去 App 立刻打開播放面板，蓋住 YouTube Music 換頁的閃爍 */
  var synth = false;
  /* 模擬手指點縮圖（YouTube Music 只對點縮圖有反應）：送出完整的觸控＋滑鼠事件到縮圖中間那一點 */
  function fakeTap(el, pb, row) {
    var r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    var tgt = document.elementFromPoint(x, y) || el;
    dlog('fakeTap at ' + Math.round(x) + ',' + Math.round(y) + ' hit=' + (tgt.tagName || '') + '.' + String(tgt.className || '').slice(0, 30));
    if (!el.contains(tgt) && !(pb && pb.contains(tgt))) tgt = (pb && (pb.querySelector('#play-button, .content-wrapper, yt-icon') || pb)) || el;
    synth = true;
    try {
      var o = {bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, screenX: x, screenY: y, view: window, button: 0, buttons: 1, pointerId: 1, pointerType: 'touch', isPrimary: true};
      try { var t = new Touch({identifier: Date.now(), target: tgt, clientX: x, clientY: y, screenX: x, screenY: y, pageX: x + scrollX, pageY: y + scrollY}); tgt.dispatchEvent(new TouchEvent('touchstart', {bubbles: true, cancelable: true, composed: true, touches: [t], targetTouches: [t], changedTouches: [t]})); tgt.dispatchEvent(new TouchEvent('touchend', {bubbles: true, cancelable: true, composed: true, touches: [], targetTouches: [], changedTouches: [t]})); } catch (x1) {}
      tgt.dispatchEvent(new PointerEvent('pointerdown', o));
      tgt.dispatchEvent(new MouseEvent('mousedown', o));
      o.buttons = 0;
      tgt.dispatchEvent(new PointerEvent('pointerup', o));
      tgt.dispatchEvent(new MouseEvent('mouseup', o));
      tgt.dispatchEvent(new MouseEvent('click', o));
    } catch (x2) { try { tgt.click(); } catch (x3) {} }
    synth = false;
  }
  function upArt(u) { return String(u || '').replace(/=w\d+-h\d+[^&]*$/, '=w544-h544-l90-rj'); }
  function onTap(e) {
    if (synth) return;
    var t = e.target;
    if (!t || !t.closest) return;
    var row = t.closest('ytmusic-responsive-list-item-renderer, ytmusic-two-row-item-renderer, ytmusic-play-button-renderer');
    if (!row || t.closest('ytmusic-menu-renderer, tp-yt-paper-icon-button.dropdown-trigger, [aria-haspopup], yt-button-renderer.ytmusic-menu-renderer, ytmusic-like-button-renderer, ytmusic-toggle-button-renderer, ytmusic-player-bar, ytmusic-player-page')) return;
    var song = t.closest('ytmusic-responsive-list-item-renderer');
    var onPlayBtn = !!t.closest('ytmusic-play-button-renderer');
    /* 點到歌手／專輯連結：照 YouTube Music 原本的行為打開那一頁 */
    if (!onPlayBtn && t.closest('a[href*="channel/"], a[href*="browse/"]')) return;
    var card = !song && row.closest('ytmusic-two-row-item-renderer');
    if (card && !onPlayBtn) return;            /* 專輯、播放清單卡片：打開那一頁 */
    var box = song || card || row;
    var pb = box.querySelector ? box.querySelector('ytmusic-play-button-renderer') : null;
    lastTap = Date.now(); tapAt = Date.now();
    dlog('tap ' + (song ? 'song' : card ? 'card' : 'btn') + ' onPlayBtn=' + onPlayBtn + ' pb=' + !!pb + ' "' + txt(q('.title', box)).slice(0, 24) + '"');
    document.documentElement.classList.remove('wsMuOff');
    if (own() && B && B.muState) {
      var im = box.querySelector && box.querySelector('img');
      try { B.muState(JSON.stringify({tap: 1, title: txt(q('.title', box)), artist: txt(q('.secondary-flex-columns, .subtitle', box)).split('•')[0].trim(), art: upArt(im && im.getAttribute('src'))})); } catch (x) {}
    }
    if (own()) collapseSoon();
    try { localStorage.removeItem('__wsMuStopped'); } catch (x) {}
    /* 點到文字：先等 YouTube Music 自己反應；0.4 秒內沒開始，就用這首歌的資料直接叫它播放 */
    if (song && !onPlayBtn) playRow(song, pb);
  }
  /* 從清單項目的資料找出「播放」要用的導覽資料（跟點播放鍵一樣，含後面的推薦佇列） */
  function findKey(o, key, d) {
    if (!o || typeof o !== 'object' || d > 9) return null;
    if (o[key]) return o;
    for (var k in o) { if (!Object.prototype.hasOwnProperty.call(o, k) || k === 'menu') continue; var r = findKey(o[k], key, (d || 0) + 1); if (r) return r; }
    return null;
  }
  function rowData(row) { return row.data || (row.__data && row.__data.data) || null; }
  function playRow(row, pb) {
    var d = rowData(row), ep = null;
    if (d) {
      var ov = d.overlay && findKey(d.overlay, 'playNavigationEndpoint', 0);
      ep = (ov && ov.playNavigationEndpoint) || null;
      if (!ep) { var we = findKey(d.flexColumns || d, 'watchEndpoint', 0); if (we) ep = we; }
    }
    var a = row.querySelector('a[href*="watch?v="]');
    var vid = (ep && ep.watchEndpoint && ep.watchEndpoint.videoId) || (d && d.playlistItemData && d.playlistItemData.videoId) || (a && (a.getAttribute('href').match(/[?&]v=([\w-]{11})/) || [])[1]) || '';
    var list = (ep && ep.watchEndpoint && ep.watchEndpoint.playlistId) || '';
    var before = vidNow(), t0 = Date.now();
    var path0 = location.pathname;
    function ok() { return vidNow() !== before || lastPlayAt > t0 || location.pathname !== path0 || /playing|loading/i.test(row.getAttribute('play-button-state') || ''); }
    dlog('playRow vid=' + vid + ' ep=' + !!ep + ' a=' + !!a + ' pb=' + !!pb);
    var steps = [
      function () { if (!ep) return false; row.dispatchEvent(new CustomEvent('yt-navigate', {bubbles: true, composed: true, detail: {endpoint: ep}})); return true; },
      function () { var th = pb || row.querySelector('ytmusic-item-thumbnail-overlay-renderer, ytmusic-thumbnail-renderer, .left-items, img'); if (!th) return false; fakeTap(th, pb, row); return true; },
      function () { if (!a) return false; synth = true; try { a.click(); } catch (x) {} synth = false; return true; },
      function () { if (!vid) return false; try { sessionStorage.setItem('__wsMuAuto', String(Date.now())); } catch (x) {} location.href = '/watch?v=' + vid + (list ? '&list=' + encodeURIComponent(list) : ''); return true; }
    ];
    var i = 0;
    setTimeout(function next() {
      if (ok()) { dlog('playRow ok at step ' + (i - 1)); return; }
      while (i < steps.length) { var f = steps[i++]; var did = false; try { did = f(); } catch (x) { dlog('step err ' + x.message); } if (did) { dlog('playRow step ' + (i - 1)); setTimeout(next, 900); return; } }
      dlog('playRow failed');
    }, 700);
  }
  /* YouTube Music 自己的歌詞（播放頁「歌詞」分頁的內容） */
  function ytLyrics(vid) {
    var cfg = window.ytcfg && ytcfg.get ? ytcfg : null;
    if (!cfg || !vid) return Promise.resolve('');
    var key = cfg.get('INNERTUBE_API_KEY'), ctx = cfg.get('INNERTUBE_CONTEXT');
    function post(path, body) { body.context = ctx; return fetch('/youtubei/v1/' + path + '?prettyPrint=false' + (key ? '&key=' + key : ''), {method: 'POST', credentials: 'include', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)}).then(function (r) { return r.json(); }); }
    return post('next', {videoId: vid}).then(function (j) {
      var tab = null;
      (function walk(o, d) { if (tab || !o || typeof o !== 'object' || d > 14) return; if (o.browseEndpoint && /^MPLY/.test(o.browseEndpoint.browseId || '')) { tab = o.browseEndpoint; return; } for (var k in o) walk(o[k], d + 1); })(j, 0);
      if (!tab) return '';
      return post('browse', {browseId: tab.browseId, browseEndpointContextSupportedConfigs: tab.browseEndpointContextSupportedConfigs}).then(function (b) {
        var sh = findKey(b, 'musicDescriptionShelfRenderer', 0);
        sh = sh && sh.musicDescriptionShelfRenderer; if (!sh) return '';
        var t = ((sh.description || {}).runs || []).map(function (r) { return r.text; }).join('');
        var src = ((sh.footer || {}).runs || []).map(function (r) { return r.text; }).join('');
        return t ? {text: t, src: src} : '';
      });
    }).catch(function (e) { dlog('lyrics err ' + e.message); return ''; });
  }
  /* YouTube Music 用觸控手勢處理點擊（常常不會產生 click 事件），所以改用手指放開的那一刻判斷「點了一下」 */
  var pd = null;
  /* 看不見卻擋住手指的東西（透明的遮罩、卡住沒收起來的透明播放頁…）：整頁點了都沒反應的元兇。
     找出來讓它不吃觸控，這一下點擊直接轉給底下真正的按鈕／歌曲 */
  function desc(el) { if (!el || !el.tagName) return String(el); var cs = getComputedStyle(el); return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + ' op=' + cs.opacity + ' pe=' + cs.pointerEvents; }
  function stackAt(x, y) { try { return Array.prototype.slice.call(document.elementsFromPoint(x, y), 0, 4).map(desc).join(' > '); } catch (e) { return 'err'; } }
  function blockerAt(x, y) {
    var top = document.elementFromPoint(x, y);
    if (!top || top === document.documentElement || top === document.body || reallyVisible(top)) return null;
    if (top.closest('ytmusic-responsive-list-item-renderer, ytmusic-two-row-item-renderer, ytmusic-nav-bar, ytmusic-search-box, ytmusic-chip-cloud-chip-renderer, tp-yt-paper-icon-button, yt-icon-button, button')) return null;
    var n = top, pick = null;
    for (var g = 0; n && n.nodeType === 1 && n !== document.body && g < 25; n = n.parentElement, g++) { if (+getComputedStyle(n).opacity < 0.05) pick = n; }
    pick = pick || top;
    if (pick === document.body || pick === document.documentElement || /^ytmusic-app$/i.test(pick.tagName)) return null;
    var r = pick.getBoundingClientRect();
    return (r.width >= innerWidth * 0.5 && r.height >= innerHeight * 0.2) ? pick : null;
  }
  function unblockStale() { qa('.wsMuBlk').forEach(function (el) { if (reallyVisible(el)) el.classList.remove('wsMuBlk'); }); }
  function tapPoint(x, y) {
    var tgt = document.elementFromPoint(x, y); if (!tgt) return;
    synth = true;
    try {
      var o = {bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, screenX: x, screenY: y, view: window, button: 0, buttons: 1, pointerId: 1, pointerType: 'touch', isPrimary: true};
      try { var t = new Touch({identifier: Date.now(), target: tgt, clientX: x, clientY: y, screenX: x, screenY: y, pageX: x + scrollX, pageY: y + scrollY}); tgt.dispatchEvent(new TouchEvent('touchstart', {bubbles: true, cancelable: true, composed: true, touches: [t], targetTouches: [t], changedTouches: [t]})); tgt.dispatchEvent(new TouchEvent('touchend', {bubbles: true, cancelable: true, composed: true, touches: [], targetTouches: [], changedTouches: [t]})); } catch (x1) {}
      tgt.dispatchEvent(new PointerEvent('pointerdown', o)); tgt.dispatchEvent(new MouseEvent('mousedown', o));
      o.buttons = 0;
      tgt.dispatchEvent(new PointerEvent('pointerup', o)); tgt.dispatchEvent(new MouseEvent('mouseup', o)); tgt.dispatchEvent(new MouseEvent('click', o));
      if (tgt.tagName === 'INPUT' && tgt.focus) tgt.focus();
    } catch (x2) { try { tgt.click(); } catch (x3) {} }
    synth = false;
    return tgt;
  }
  function onDown(e) {
    if (synth) return;
    pd = {x: e.clientX, y: e.clientY, t: Date.now(), tg: e.target};
    try {
      if (document.querySelector('[inert]') && !shownDialog()) { fixInert(true); pd.heal = true; }
      unblockStale();
      var b = blockerAt(e.clientX, e.clientY), k = 0;
      while (b && k++ < 4) { b.classList.add('wsMuBlk'); dlog('blocker ' + desc(b)); pd.heal = true; b = blockerAt(e.clientX, e.clientY); }
      if (pd.heal) pd.tg = document.elementFromPoint(e.clientX, e.clientY) || pd.tg;
    } catch (x) {}
  }
  function onUp(e) {
    if (!pd || synth) return;
    var d = pd; pd = null;
    if (Math.abs(e.clientX - d.x) > 12 || Math.abs(e.clientY - d.y) > 12 || Date.now() - d.t > 700) return;
    dlog('tap ' + Math.round(d.x) + ',' + Math.round(d.y) + ' ' + stackAt(d.x, d.y).slice(0, 160));
    if (d.heal) { var tg = tapPoint(d.x, d.y); if (tg) d.tg = tg; }
    onTap({target: d.tg, preventDefault: function () {}, stopPropagation: function () {}, stopImmediatePropagation: function () {}});
  }
  /* 搜尋結果頁按搜尋框右邊的 ✕：直接回 YouTube Music 首頁（正在打字時的 ✕ 維持原本的清除文字） */
  if (window.__wsMuSX) { document.removeEventListener('pointerdown', window.__wsMuSX.d, true); document.removeEventListener('pointerup', window.__wsMuSX.u, true); }
  var sx = null;
  window.__wsMuSX = {
    d: function (e) {
      sx = null;
      if (!/^\/search/.test(location.pathname)) return;
      var box = e.target && e.target.closest ? e.target.closest('ytmusic-search-box') : null; if (!box) return;
      var ae = document.activeElement; if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA') && box.contains(ae)) return;
      if (e.target.tagName === 'INPUT') return;
      var inner = q('.search-box', box) || box, r = inner.getBoundingClientRect();
      var btn = e.target.closest('button,tp-yt-paper-icon-button,yt-icon-button,[role="button"]');
      var lab = btn ? ((btn.getAttribute('aria-label') || '') + ' ' + (btn.getAttribute('title') || '') + ' ' + (btn.id || '') + ' ' + String(btn.className || '')) : '';
      if (/清除|clear|クリア|지우기/i.test(lab) || e.clientX > r.right - Math.max(52, r.width * 0.18)) sx = {x: e.clientX, y: e.clientY, t: Date.now()};
    },
    u: function (e) {
      var d = sx; sx = null;
      if (!d || Date.now() - d.t > 700 || Math.abs(e.clientX - d.x) > 12 || Math.abs(e.clientY - d.y) > 12) return;
      /* 回首頁一律用 YouTube Music 自己的頁內切換（不重新載入網頁），正在播的音樂不會被中斷：
         先請它切到首頁 → 不行就點標誌 → 還不行就跟按「上一頁」一樣往回退；絕不重新載入 */
      setTimeout(function () {
        var onSearch = function () { return /^\/search/.test(location.pathname); };
        var blur = function () { try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (x) {} };
        var steps = [
          function () { var app = q('ytmusic-app'); if (app) app.dispatchEvent(new CustomEvent('yt-navigate', {bubbles: true, composed: true, detail: {endpoint: {browseEndpoint: {browseId: 'FEmusic_home'}}}})); },
          function () { var lg = q('ytmusic-nav-bar a.ytmusic-logo, ytmusic-nav-bar ytmusic-logo a, ytmusic-nav-bar a[href="/"], a.ytmusic-logo'); if (lg) click(lg); },
          function () { history.back(); }, function () { history.back(); }, function () { history.back(); }
        ];
        var n = 0;
        (function go() {
          blur();
          if (!onSearch() || n >= steps.length) return;
          try { steps[n++](); } catch (x) {}
          setTimeout(go, 550);
        })();
      }, 80);
    }
  };
  document.addEventListener('pointerdown', window.__wsMuSX.d, true);
  document.addEventListener('pointerup', window.__wsMuSX.u, true);
  if (window.__wsMuTap) document.removeEventListener('click', window.__wsMuTap, true);
  if (window.__wsMuDown) document.removeEventListener('pointerdown', window.__wsMuDown, true);
  if (window.__wsMuUp) document.removeEventListener('pointerup', window.__wsMuUp, true);
  window.__wsMuTap = null; window.__wsMuDown = onDown; window.__wsMuUp = onUp;
  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('pointerup', onUp, true);
  if (!window.__wsMuVEv) {
    window.__wsMuVEv = 1;
    ['play', 'pause', 'loadedmetadata', 'durationchange', 'ended', 'emptied', 'seeked'].forEach(function (ev) { document.addEventListener(ev, function (e) { if (e.target && e.target.tagName === 'VIDEO' && window.__wsMuState) setTimeout(function () { window.__wsMuState(ev === 'loadedmetadata'); }, ev === 'loadedmetadata' ? 600 : 30); }, true); });
  }
  /* 大張卡片沒有縮圖：從 YouTube Music 的資料取出圖片網址補上 */
  function findThumbs(o, d) {
    if (!o || typeof o !== 'object' || d > 6) return null;
    if (Array.isArray(o.thumbnails) && o.thumbnails.length && o.thumbnails[0].url) return o.thumbnails;
    for (var k in o) { if (!Object.prototype.hasOwnProperty.call(o, k)) continue; var r = findThumbs(o[k], d + 1); if (r) return r; }
    return null;
  }
  function fixThumbs() {
    qa('ytmusic-two-row-item-renderer').forEach(function (el) {
      if (el.__wsThumb) return;
      var r = el.getBoundingClientRect(); if (r.bottom < -200 || r.top > innerHeight + 400) return;
      var box = q('ytmusic-thumbnail-renderer, .image-wrapper, a.image-wrapper', el) || q('.thumbnail', el); if (!box) return;
      var img = q('img', box);
      if (img && img.complete && img.naturalWidth > 2 && getComputedStyle(img).opacity !== '0' && getComputedStyle(img).visibility !== 'hidden') { el.__wsThumb = 1; return; }
      var d = el.data || (el.__data && el.__data.data) || null, th = d && findThumbs(d.thumbnailRenderer || d, 0);
      if (!th) return;
      var u = th[th.length - 1].url; if (/^\/\//.test(u)) u = 'https:' + u;
      var mine = q('img.wsMuImg', box);
      if (!mine) { mine = document.createElement('img'); mine.className = 'wsMuImg'; mine.alt = ''; if (getComputedStyle(box).position === 'static') box.style.position = 'relative'; box.insertBefore(mine, box.firstChild); }
      if (mine.getAttribute('src') !== u) mine.src = u;
      el.__wsThumb = 1;
    });
  }
  function noSwipe() { var d = q('tp-yt-app-drawer'); if (d && (d.hasAttribute('swipe-open') || d.swipeOpen)) { d.removeAttribute('swipe-open'); try { d.swipeOpen = false; } catch (e) {} } }
  /* 用換頁方式播放時，頁面載入後自動按播放（YouTube Music 會停在「開始播放」） */
  (function () {
    var t = 0; try { t = +sessionStorage.getItem('__wsMuAuto') || 0; sessionStorage.removeItem('__wsMuAuto'); } catch (e) {}
    if (!t || Date.now() - t > 20000) return;
    tapAt = Date.now(); var n = 0;
    var iv = setInterval(function () {
      var v = q('video'); n++;
      if (v && !v.paused && v.currentTime > 0.2) { clearInterval(iv); collapseSoon(); return; }
      if (n > 24) { clearInterval(iv); return; }
      if (v && v.src && v.paused) { tapAt = Date.now(); var pb = q('ytmusic-player-bar #play-pause-button, #play-pause-button'); if (n % 2 && pb) click(pb); else { try { v.play(); } catch (e) {} } }
    }, 500);
  })();
  /* YouTube Music 開了「對話框」（推銷 Premium、條款通知…）時，會把整頁設成 inert（不能點，但還能捲）。
     如果那個對話框其實看不到（被我們藏掉的推銷、或卡住沒關），整頁就永遠點不動：先試著按它的關閉鈕，再解除 inert */
  function dialogsInfo() {
    return qa('tp-yt-paper-dialog, ytmusic-dialog, [role="dialog"], [role="alertdialog"], dialog, ytmusic-popup-container > *').map(function (d) {
      var r = d.getBoundingClientRect(); return d.tagName.toLowerCase() + (d.id ? '#' + d.id : '') + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' vis=' + reallyVisible(d) + ' open=' + (d.hasAttribute('opened') || d.open || '') + ' [' + qa('*', d).slice(0, 40).map(function (x) { return x.tagName.toLowerCase(); }).filter(function (t) { return /renderer$/.test(t); }).slice(0, 3).join(',') + ']';
    }).join(' | ');
  }
  function shownDialog() {
    var ds = qa('tp-yt-paper-dialog, ytmusic-dialog, [role="dialog"], [role="alertdialog"], dialog[open]');
    for (var i = 0; i < ds.length; i++) { var d = ds[i], r = d.getBoundingClientRect(); if (r.width > 60 && r.height > 40 && r.bottom > 0 && r.top < innerHeight && reallyVisible(d) && !d.closest('.wsMuHide')) return d; }
    return null;
  }
  var inertSince = 0;
  function fixInert(now) {
    var els = qa('[inert]'); if (!els.length) { inertSince = 0; return; }
    if (shownDialog()) { inertSince = 0; return; }   /* 真的有看得到的對話框：讓使用者自己按 */
    if (!inertSince) inertSince = Date.now();
    if (!now && Date.now() - inertSince < 600) return;
    /* 看不到的對話框：按它的關閉／不用了（讓 YouTube Music 自己收好） */
    qa('tp-yt-paper-dialog, ytmusic-dialog, [role="dialog"], ytmusic-popup-container > *').forEach(function (d) {
      if (reallyVisible(d) && d.getBoundingClientRect().height > 40) return;
      var b = qa('button, tp-yt-paper-button, yt-button-renderer, [role="button"]', d).filter(function (x) { return /不用了|關閉|关闭|略過|跳過|稍後|以後再說|不，謝謝|No thanks|Not now|Dismiss|Close|Skip|Later|닫기|나중에|閉じる|後で/i.test((x.getAttribute('aria-label') || '') + ' ' + (x.textContent || '')); })[0];
      if (b) { dlog('dismiss hidden dialog ' + d.tagName.toLowerCase()); click(b); }
      if (d.close && d.open) try { d.close(); } catch (x) {}
    });
    els.forEach(function (el) { el.removeAttribute('inert'); try { el.inert = false; } catch (x) {} });
    dlog('removed inert x' + els.length + ' dialogs: ' + dialogsInfo().slice(0, 200));
  }
  if (!window.__wsMuInertObs && window.MutationObserver) {
    window.__wsMuInertObs = new MutationObserver(function () { setTimeout(function () { try { fixInert(false); } catch (e) {} }, 650); });
    window.__wsMuInertObs.observe(document.documentElement, {subtree: true, attributes: true, attributeFilter: ['inert']});
  }
  function tick() {
    var o = own();
    try { fixInert(false); } catch (e) {}
    try { noSwipe(); } catch (e) {}
    try { fixThumbs(); } catch (e) {}
    document.documentElement.classList.toggle('wsMuOwn', o);
    addCss(); if (!o) place(); hidePromos();
    if (o) state(false);
    document.documentElement.classList.remove('wsMuShowPage');
    /* 保險：播放頁不知為何又開著（自動換歌、點佇列…）而且真的看得到「⌄」：再收一次。只按收合鍵，不換頁。 */
    if (o && !colRunning) { try { var v9 = q('video'); if (v9 && v9.src && pageChevron() && pageOpen()) { dlog('watchdog collapse'); collapseSoon(); } } catch (e) {} }
  }
  window.__wsMuT = setInterval(tick, 1000);
  addEventListener('resize', function () { setTimeout(place, 120); });
  var raf = 0; addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(function () { raf = 0; place(); }); }, {passive: true, capture: true});
  tick();
})();


/* ============================================================
   聽歌辨識：直接「旁聽」頁面上正在播的影片／音樂（captureStream，不經麥克風、不暫停播放）
   錄成 16kHz 單聲道 WAV，用 WSPage.tapAudio 傳回 App；WebAudio 不能用時改用 MediaRecorder
   ============================================================ */
(function () {
  if (window.__wsTap) return;
  var cur = null;
  function send(o) { try { WSPage.tapAudio(JSON.stringify(o)); } catch (e) {} }
  function b64(u8) { var s = '', i, n = u8.length; for (i = 0; i < n; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, Math.min(n, i + 0x8000))); return btoa(s); }
  function wav(chunks, rate) {
    var n = 0, i; for (i = 0; i < chunks.length; i++) n += chunks[i].length;
    var R = 16000, k = rate / R, m = Math.floor(n / k), all = new Float32Array(n), o = 0;
    for (i = 0; i < chunks.length; i++) { all.set(chunks[i], o); o += chunks[i].length; }
    var buf = new ArrayBuffer(44 + m * 2), dv = new DataView(buf), peak = 0;
    function w(p, t) { for (var j = 0; j < t.length; j++) dv.setUint8(p + j, t.charCodeAt(j)); }
    w(0, 'RIFF'); dv.setUint32(4, 36 + m * 2, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, R, true); dv.setUint32(28, R * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, m * 2, true);
    for (i = 0; i < m; i++) {
      var a = Math.floor(i * k), b = Math.min(n, Math.floor((i + 1) * k)), sum = 0, c = 0;
      for (var j = a; j < b; j++) { sum += all[j]; c++; }
      var v = c ? sum / c : 0; if (Math.abs(v) > peak) peak = Math.abs(v);
      dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true);
    }
    return {b64: b64(new Uint8Array(buf)), peak: peak, sec: m / R};
  }
  function pick() {
    var vs = document.querySelectorAll('video, audio'), best = null;
    for (var i = 0; i < vs.length; i++) { var v = vs[i]; if (!v.paused && !v.ended && v.readyState > 2 && !v.muted) { if (!best || (v.duration || 0) > (best.duration || 0)) best = v; } }
    return best;
  }
  function cleanup(c) {
    c.dead = true; clearTimeout(c.t); clearTimeout(c.w);
    try { if (c.node) { c.node.onaudioprocess = null; c.node.disconnect(); } } catch (e) {}
    try { if (c.src) c.src.disconnect(); } catch (e) {}
    try { if (c.ctx) c.ctx.close(); } catch (e) {}
    try { if (c.mr && c.mr.state !== 'inactive') c.mr.stop(); } catch (e) {}
    if (cur === c) cur = null;
  }
  function finish(c) {
    if (c.dead) return;
    if (c.mr) { try { c.mr.stop(); } catch (e) { cleanup(c); send({err: 'rec'}); } return; }
    var r = c.chunks.length ? wav(c.chunks, c.ctx.sampleRate) : null;
    cleanup(c);
    if (!r || r.sec < 2) { send({err: 'short'}); return; }
    if (r.peak < 0.003) { send({err: 'silent'}); return; }
    send({ok: 1, mime: 'audio/wav', b64: r.b64, sec: r.sec, how: 'pcm'});
  }
  function startRecorder(c, stream) {
    /* 備援：WebAudio 沒有送資料進來時，改用 MediaRecorder 錄成 webm */
    try {
      var as = new MediaStream(stream.getAudioTracks());
      var mt = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].filter(function (m) { return window.MediaRecorder && MediaRecorder.isTypeSupported(m); })[0];
      if (!mt) throw new Error('nomr');
      var parts = [];
      c.mr = new MediaRecorder(as, {mimeType: mt, audioBitsPerSecond: 64000});
      c.mr.ondataavailable = function (e) { if (e.data && e.data.size) parts.push(e.data); };
      c.mr.onstop = function () {
        var dead = c.dead; cleanup(c); if (dead && !c.want) return;
        var bl = new Blob(parts, {type: mt});
        if (bl.size < 3000) { send({err: 'short'}); return; }
        var fr = new FileReader(); fr.onload = function () { send({ok: 1, mime: mt.split(';')[0], b64: String(fr.result).split(',')[1] || '', how: 'mr'}); }; fr.onerror = function () { send({err: 'read'}); }; fr.readAsDataURL(bl);
      };
      c.mr.start(500);
    } catch (e) { cleanup(c); send({err: 'nocapture', msg: String(e && e.message || e)}); }
  }
  window.__wsTap = function (cmd) {
    if (cmd === 'cancel') { if (cur) cleanup(cur); return; }
    if (cmd === 'finish') { if (cur) { cur.want = true; finish(cur); } else send({err: 'none'}); return; }
    if (cur) cleanup(cur);
    var sec = Math.max(3, Math.min(20, +String(cmd).split(':')[1] || 10));
    var v = pick();
    if (!v) { send({err: 'noplay'}); return; }
    var stream;
    try { stream = v.captureStream ? v.captureStream() : v.mozCaptureStream ? v.mozCaptureStream() : null; } catch (e) { stream = null; }
    if (!stream || !stream.getAudioTracks().length) { send({err: 'nocapture'}); return; }
    var c = cur = {chunks: [], got: 0};
    send({started: 1, title: document.title || ''});
    c.t = setTimeout(function () { c.want = true; finish(c); }, sec * 1000);
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      c.ctx = new AC();
      c.src = c.ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
      c.node = c.ctx.createScriptProcessor(4096, 2, 1);
      var mute = c.ctx.createGain(); mute.gain.value = 0;     /* 只旁聽，不再多放一次聲音 */
      c.node.onaudioprocess = function (e) {
        if (c.dead) return;
        var L = e.inputBuffer.getChannelData(0), Rr = e.inputBuffer.numberOfChannels > 1 ? e.inputBuffer.getChannelData(1) : L, m = new Float32Array(L.length);
        for (var i = 0; i < L.length; i++) m[i] = (L[i] + Rr[i]) / 2;
        c.chunks.push(m); c.got += m.length;
      };
      c.src.connect(c.node); c.node.connect(mute); mute.connect(c.ctx.destination);
      if (c.ctx.state === 'suspended' && c.ctx.resume) c.ctx.resume();
      /* 1.5 秒內沒有資料進來：WebAudio 被擋，改用 MediaRecorder */
      c.w = setTimeout(function () { if (c.dead || c.got > 0) return; try { c.node.onaudioprocess = null; c.node.disconnect(); c.src.disconnect(); c.ctx.close(); } catch (e) {} c.node = c.src = c.ctx = null; startRecorder(c, stream); }, 1500);
    } catch (e) { c.node = c.src = c.ctx = null; startRecorder(c, stream); }
  };
})();
