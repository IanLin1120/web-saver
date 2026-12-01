var APP_ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="18 18 72 72"><defs><clipPath id="tiClip"><rect x="18" y="18" width="72" height="72" rx="16"/></clipPath></defs><g clip-path="url(#tiClip)"><defs><linearGradient id="tiSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3E6CC"/><stop offset=".6" stop-color="#E9CFA4"/><stop offset="1" stop-color="#DDB483"/></linearGradient></defs><rect width="108" height="108" fill="url(#tiSky)"/><g transform="translate(0,-9)"><path d="M-4 66C14 54 30 56 44 62s30 6 44-2 18-6 24-4v52H-4z" fill="#C98A56"/><path d="M-4 76c16-10 34-10 50-3s34 8 66-7v46H-4z" fill="#A9643C"/><path d="M-4 86c20-9 38-6 54 0s38 6 62-6v32H-4z" fill="#7C8457"/><path d="M-4 97c22-8 44-5 62 0s34 3 54-4v40H-4z" fill="#4F3B2B"/></g><defs><radialGradient id="tiSun" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#E9A066"/><stop offset="1" stop-color="#B9562C"/></radialGradient></defs><circle cx="54" cy="42" r="15" fill="url(#tiSun)"/><g fill="none" stroke="#FBF1DC" stroke-width="1.5" stroke-linecap="round" opacity=".92"><ellipse cx="54" cy="42" rx="6.2" ry="15"/><path d="M39 42h30M41.5 34.5h25M41.5 49.5h25"/></g></g></svg>';
/* ============================================================
   瀏覽頁：網址列、導覽、起始頁、收藏、快速設定、密碼提示
   APK：原生 WebView 疊在 #brArea 上；網頁版：透過代理讀取網頁，顯示在 iframe（不執行網頁程式）
   ============================================================ */
var BR = {url: '', title: '', host: '', progress: 100, back: false, fwd: false, loaded: false, home: true, secure: false, blocked: 0, mediaN: 0, zap: false};

/* ---------- 版面同步（原生瀏覽器的位置） ---------- */
function syncLayout(){
  var vo = $('v-browse').getBoundingClientRect().top;
  var top = $('brTop').getBoundingClientRect();
  document.documentElement.style.setProperty('--brTop', Math.round((top.bottom - vo) / uiZoom() + 6) + 'px');
  if(!isApp) return;
  requestAnimationFrame(function(){
    var off = $('v-browse').getBoundingClientRect().top, a = $('brArea').getBoundingClientRect();
    NAT.call('brRect', a.top - off, Math.max(0, innerHeight - (a.bottom - off)), a.left, Math.max(0, innerWidth - a.right));
    updateBrVisible();
  });
}
function updateBrVisible(){
  if(!isApp) return;
  var on = curView === 'browse' && BR.loaded && !BR.home && !Viewer.isOpen();
  NAT.call('brShow', on);
  $('brArea').classList.toggle('page', BR.loaded && !BR.home);
}
on('layout', syncLayout);
on('view', function(){ syncLayout(); updateBrVisible(); });
window.addEventListener('resize', function(){ clearTimeout(syncLayout.t); syncLayout.t = setTimeout(syncLayout, 60); });
if(window.ResizeObserver) new ResizeObserver(function(){ syncLayout(); }).observe($('brTop'));

/* ---------- 網址列 ---------- */
function looksLikeUrl(s){
  return /^(https?:\/\/|about:|data:)/i.test(s) || (/^[^\s]+\.[a-z]{2,}(:\d+)?([\/?#].*)?$/i.test(s) && !/\s/.test(s)) || /^localhost(:\d+)?/.test(s) || /^\d+\.\d+\.\d+\.\d+/.test(s);
}
function toUrl(s){
  s = (s || '').trim();
  if(!s) return '';
  if(looksLikeUrl(s)){
    if(/^[a-z]+:/i.test(s)) return s;
    /* 沒打 http/https：先用 https；記下來，https 打不開時 App 會自動改試 http（有些公司內部網站只有 http） */
    try{ if(isApp && NAT.has('brAutoHttps')) NAT.call('brAutoHttps', new URL('https://' + s).hostname); }catch(e){}
    return 'https://' + s;
  }
  return (SEARCH[CFG.search] || SEARCH.google)[1] + encodeURIComponent(s);
}
var urlIn = $('urlIn');
function setUrlText(){
  var lk = $('urlLock');
  lk.innerHTML = icon(BR.home || !BR.url ? 'search' : (BR.secure ? 'lock' : 'globe'), 'sm');
  lk.classList.toggle('warn', !BR.secure || BR.home);
  var us = $('urlShow'); if(us) us.textContent = BR.home || !BR.url ? '（首頁）' : decodeURIsafe(BR.url);
  var cp = $('urlCopy'); if(cp) cp.disabled = BR.home || !BR.url;
}
function decodeURIsafe(u){ try{ return decodeURI(u); }catch(e){ return u; } }
/* 「搜尋」鈕：展開／收起網址框 */
function urlPop(open){
  var p = $('urlPop'); if(!p) return;
  if(open == null) open = p.classList.contains('hide');
  p.classList.toggle('hide', !open);
  $('bSearch').classList.toggle('on', open);
  if(open){ setUrlText(); urlIn.value = ''; setTimeout(function(){ urlIn.focus(); }, 60); }
  else if(document.activeElement === urlIn) urlIn.blur();
}
$('bSearch').addEventListener('click', function(){ urlPop(); });
$('urlCopy').addEventListener('click', function(){ if(BR.url && !BR.home){ copyText(BR.url); } });
$('urlGo').addEventListener('mousedown', function(e){ e.preventDefault(); });
$('urlGo').addEventListener('click', function(){ var u = toUrl(urlIn.value); if(!u){ urlIn.focus(); return; } urlPop(false); navigate(u); });
/* 點到網址框以外的地方就收起來 */
document.addEventListener('pointerdown', function(e){
  var p = $('urlPop'); if(!p || p.classList.contains('hide')) return;
  if(p.contains(e.target) || $('bSearch').contains(e.target)) return;
  urlPop(false);
}, true);
/* 兩個開關：懸浮下載鈕、內建播放器（點一下開、再點一下關） */
function toggleFab(){
  var on = !CFG.fab; setCfg('fab', on);
  if(on && isApp && NAT.has('fabReset')) NAT.call('fabReset');
  if(typeof fabSync === 'function'){ fabSync.k = null; fabSync(); }
  syncBrToggles();
  toast(on ? '已顯示懸浮下載按鈕（放回右側預設位置）' : '已隱藏懸浮下載按鈕');
}
function toggleVp(){
  var on = CFG.webVp === false; setCfg('webVp', on);
  if(isApp){
    NAT.call('setPref', 'webVp', on ? '1' : '0');
    if(BR.url && !BR.home) NAT.call('brRun', 'window.__wsCfg&&(window.__wsCfg.vp=' + on + ');' + (on ? 'window.__wsVpOff=0;' : ''), 'vpCfg');
  }
  syncBrToggles();
  toast(on ? '網頁影片改用內建播放器播放' : '網頁影片用網頁自己的播放器');
}
function syncBrToggles(){
  var f = $('bFabT'), v = $('bVpT');
  if(f){ f.classList.toggle('on', !!CFG.fab); f.setAttribute('aria-pressed', !!CFG.fab); f.title = CFG.fab ? '懸浮下載鈕：開（點一下關閉）' : '懸浮下載鈕：關（點一下打開）'; }
  if(v){ var vo = CFG.webVp !== false; v.classList.toggle('on', vo); v.setAttribute('aria-pressed', vo); v.title = vo ? '內建播放器：開（點一下關閉）' : '內建播放器：關（點一下打開）'; }
}
$('bFabT').addEventListener('click', toggleFab);
$('bVpT').addEventListener('click', toggleVp);
if(!isApp){ $('bFabT').classList.add('hide'); $('bVpT').classList.add('hide'); }
setTimeout(syncBrToggles, 0);
urlIn.addEventListener('focus', function(){
  $('urlBox').classList.add('focus');
  if($('urlPop').classList.contains('hide')) urlPop(true);
  setTimeout(function(){ if(document.activeElement === urlIn) urlIn.select(); }, 30);
  $('urlClear').classList.remove('hide');
});
urlIn.addEventListener('blur', function(){ $('urlBox').classList.remove('focus'); setTimeout(function(){ $('urlClear').classList.add('hide'); }, 150); });
urlIn.addEventListener('keydown', function(e){
  if(e.key === 'Enter'){ e.preventDefault(); var u = toUrl(urlIn.value); urlIn.blur(); if(u){ urlPop(false); navigate(u); } }
});
$('urlClear').classList.add('hide');
$('urlClear').addEventListener('mousedown', function(e){ e.preventDefault(); urlIn.value = ''; urlIn.focus(); });
$('urlClear').addEventListener('click', function(){ urlIn.value = ''; urlIn.focus(); });
urlIn.addEventListener('paste', function(){ setTimeout(function(){ var v = urlIn.value.trim(); if(/^https?:\/\/\S+$/.test(v)){ urlIn.blur(); urlPop(false); navigate(v); } }, 10); });
$('urlAct').addEventListener('click', function(){
  if(BR.home){ urlIn.focus(); return; }
  urlPop(false);
  if(BR.progress < 100){ if(isApp) NAT.call('brNav', 'stop'); else WEB.stop(); }
  else { if(isApp) NAT.call('brNav', 'reload'); else WEB.load(BR.url, false); }
});

function navigate(url){
  if(!url) return;
  /* 別人用這套 App 分享的「跨網路傳檔」連結：直接在 App 裡接收、存進檔案庫 */
  if(typeof rlParse === 'function' && rlParse(url)){ relayReceive(url); return; }
  if(curView !== 'browse') showView('browse');
  BR.home = false; BR.loaded = true;
  $('startPage').classList.add('hide');
  rememberRecent(url);
  if(isApp){ NAT.call('brLoad', url); BR.url = url; BR.progress = 5; renderBr(); updateBrVisible(); syncLayout(); }
  else WEB.load(url, true);
}
function goHome(){
  BR.home = true;
  if(typeof fabClear === 'function') fabClear();
  $('startPage').classList.remove('hide');
  renderStart();
  updateBrVisible();
  if(!isApp) $('webFrame').classList.remove('on');
  renderBr();
}
function leaveHome(){
  if(!BR.loaded) return false;
  BR.home = false;
  $('startPage').classList.add('hide');
  if(!isApp) $('webFrame').classList.add('on');
  updateBrVisible(); renderBr(); return true;
}
$('bHome').addEventListener('click', function(){ if(BR.home) leaveHome(); else goHome(); });
$('bBack').addEventListener('click', function(){
  if(BR.home){ leaveHome(); return; }
  if(isApp) NAT.call('brNav', 'back'); else WEB.back();
});
$('bFwd').addEventListener('click', function(){ if(isApp) NAT.call('brNav', 'fwd'); else WEB.fwd(); });

function renderBr(){
  setUrlText();
  var loading = !BR.home && BR.progress < 100;
  $('urlAct').innerHTML = icon(BR.home ? 'search' : loading ? 'stop' : 'reload', 'sm');
  var bar = $('brBar'); bar.classList.toggle('on', loading);
  bar.firstChild.style.width = (loading ? Math.max(8, BR.progress) : 100) + '%';
  $('bBack').disabled = BR.home ? !BR.loaded : !BR.back;
  $('bFwd').disabled = BR.home || !BR.fwd;
  var page = !BR.home && BR.loaded && !!BR.url && !/^(about|data):/.test(BR.url);
  $('bCap').disabled = !page; $('bMedia').disabled = !page; $('bStar').disabled = !page; $('bZap').disabled = !page;
  var bm = page && BM.find(BR.url);
  $('bStar').innerHTML = '<svg class="i' + (bm ? ' fill' : '') + '" viewBox="0 0 24 24">' + IC.star + '</svg>';
  $('bStar').classList.toggle('on', !!bm);
  $('mediaN').textContent = BR.mediaN > 99 ? '99+' : BR.mediaN;
  $('bMode').innerHTML = icon(CFG.mode === 'desktop' ? 'monitor' : CFG.mode === 'reader' ? 'book' : 'phone');
  $('bMode').classList.toggle('on', CFG.mode !== 'mobile');
  $('bZap').classList.toggle('on', BR.zap);
  $('bHome').classList.toggle('on', BR.home);
}

on('br', function(d){
  if(!d) return;
  var urlChanged = d.url !== BR.url;
  BR.url = d.url || ''; BR.title = d.title || ''; BR.host = d.host || hostOf(BR.url); BR.progress = d.progress; BR.back = d.back; BR.fwd = d.fwd; BR.secure = d.secure; BR.blocked = d.blocked || 0;
  if(urlChanged){ BR.mediaN = 0; Dock.remove('credAvail'); if(BR.zap){ BR.zap = false; Dock.remove('zap'); } }
  if(d.tab && d.tab !== BR.tab){
    /* 切換到另一個分頁：空白分頁顯示首頁，有網頁的分頁直接顯示 */
    var first = !BR.tab; BR.tab = d.tab;
    if(!first){
      if(!BR.url || /^about:/.test(BR.url)){ BR.loaded = false; goHome(); }
      else { BR.loaded = true; BR.home = false; $('startPage').classList.add('hide'); updateBrVisible(); }
    }
    tabCount();
  }
  if(BR.url && !/^about:/.test(BR.url) && BR.home && urlChanged && BR.loaded){ BR.home = false; $('startPage').classList.add('hide'); updateBrVisible(); }
  renderBr();
  bmIconFix();
});
on('mediaCount', function(d){ BR.mediaN = (d.dom || 0) + (d.net || 0); renderBr(); });
on('openUrl', function(u){ u = String(u); var gq = typeof lsnGoogleQ === 'function' && lsnGoogleQ(u); if((/^https?:\/\/g\.co\/kgs\//i.test(u) || gq) && typeof lsnFromGoogle === 'function' && lsnSysRecent()){ lsnFromGoogle(u); return; } if(typeof lsnYtVid === 'function' && lsnYtVid(u) && lsnSysRecent()){ lsnFromYtLink(u); return; } if(isApp && YT.idOf(u)){ ytOpen('https://m.youtube.com/watch?v=' + YT.idOf(u)); return; } navigate(u); });

/* ---------- 版面模式（手機版／電腦版／閱讀模式） ---------- */
var MODES = [['mobile', '手機版', 'phone', '一般手機網頁'], ['desktop', '電腦版', 'monitor', '要求網站顯示電腦版版面'], ['reader', '閱讀模式', 'book', '只顯示文章內容，去除干擾']];
function setMode(m){
  setCfg('mode', m);
  renderBr();
  toast('已切換：' + MODES.filter(function(x){ return x[0] === m; })[0][1]);
  if(!isApp && BR.loaded && !BR.home) WEB.load(BR.url, false);
}
$('bMode').addEventListener('click', function(){
  menu('版面模式', MODES.map(function(m){ return [m[2], m[1] + (CFG.mode === m[0] ? '　✓' : ''), function(){ setMode(m[0]); }, false, m[3]]; }));
});

/* ---------- 收藏 ---------- */
/* 收藏的網站圖示：App 給的圖示要是這個網站自己的；沒有就讀網頁宣告的圖示（或 /favicon.ico），縮成小圖存起來 */
var BMICON_CB = null;
on('bmIcon', function(v){ var f = BMICON_CB; BMICON_CB = null; if(f) f(typeof v === 'string' ? v : ''); });
function bmIconNow(cb){
  var nat = isApp ? (NAT.call('brFavicon') || '') : '';
  if(nat){ cb(nat); return; }
  if(!isApp){ cb(''); return; }
  BMICON_CB = function(href){
    if(!href || !/^https?:/.test(href)){ cb(''); return; }
    var img = new Image(); img.crossOrigin = 'anonymous';
    var done = false, end = function(v){ if(!done){ done = true; cb(v); } };
    img.onload = function(){
      try{ var c = document.createElement('canvas'); c.width = c.height = 48; c.getContext('2d').drawImage(img, 0, 0, 48, 48); end(c.toDataURL('image/png')); }catch(e){ end(''); }
    };
    img.onerror = function(){ end(''); };
    setTimeout(function(){ end(''); }, 8000);
    img.src = 'https://wslib.local/px?u=' + encodeURIComponent(href) + '&r=' + encodeURIComponent(BR.url || '');
  };
  NAT.call('brRun', '(function(){var L=[].slice.call(document.querySelectorAll(\'link[rel~="icon"],link[rel="apple-touch-icon"],link[rel="shortcut icon"]\'));' +
    'L.sort(function(a,b){return (parseInt((b.sizes&&b.sizes.value)||"0")||0)-(parseInt((a.sizes&&a.sizes.value)||"0")||0)});' +
    'var l=L.filter(function(x){return !/\\.svg(\\?|$)/i.test(x.href)})[0]||L[0];return l?l.href:location.origin+"/favicon.ico"})()', 'bmIcon');
}
/* 打開收藏過的網站時，順便把圖示換成這個網站自己的（修正之前存錯的圖示） */
var BMICON_LAST = '';
function bmIconFix(){
  if(!isApp || !BR.url || BR.progress < 100 || BMICON_LAST === BR.url) return;
  var host = hostOf(BR.url), L = BM.items.filter(function(x){ return hostOf(x.url) === host; });
  if(!L.length) return;
  BMICON_LAST = BR.url;
  setTimeout(function(){
    bmIconNow(function(ic){
      if(!ic) return;
      var ch = false; L.forEach(function(x){ if(x.icon !== ic){ x.icon = ic; ch = true; } });
      if(ch) BM.save();
    });
  }, 1500);
}
var BM = lsGet('ws.bm', null) || {folders: [{id: 'f_def', name: '未分類', icon: '📁'}, {id: 'f_read', name: '稍後閱讀', icon: '📖'}], items: []};
BM.trash = BM.trash || [];
BM.save = function(){ lsSet('ws.bm', {folders: BM.folders, items: BM.items, trash: BM.trash}); };
/* 刪除收藏：先丟進收藏的垃圾桶 */
BM.remove = function(it){ BM.items = BM.items.filter(function(x){ return x !== it; }); BM.trash.unshift(Object.assign({}, it, {deleted: Date.now()})); BM.save(); };
BM.norm = function(u){ return String(u || '').replace(/#.*$/, '').replace(/\/$/, ''); };
BM.find = function(u){ var n = BM.norm(u); return BM.items.filter(function(x){ return BM.norm(x.url) === n; })[0]; };
BM.folder = function(id){ return BM.folders.filter(function(f){ return f.id === id; })[0] || BM.folders[0]; };
/* 單一收藏夾上鎖：沒解鎖時看不到內容，也不會出現在搜尋結果 */
BM.locked = function(fid){ var f = BM.folders.filter(function(x){ return x.id === fid; })[0]; return !!(f && f.lock && SEC.has() && !SEC.open()); };
/* 收藏夾有沒有上鎖（不論現在是否已解鎖）；刪除上鎖收藏夾裡的東西要先輸入密碼 */
BM.isLockedF = function(fid){ var f = BM.folders.filter(function(x){ return x.id === fid; })[0]; return !!(f && f.lock); };
BM.guardDel = function(items, what){
  if(!SEC.has() || !(items || []).some(function(x){ return x && BM.isLockedF(x.folder); })) return Promise.resolve(true);
  return SEC.verify(what || '刪除上鎖收藏夾裡的收藏，請輸入密碼');
};
BM.count = function(fid){ return BM.items.filter(function(x){ return x.folder === fid; }).length; };
var FOLDER_ICONS = ['📁', '⭐', '📖', '📰', '🛒', '🍳', '🎬', '🎵', '💼', '📚', '✈️', '💡', '🧪', '🏠', '❤️', '🎮', '🏃', '💰', '🧾', '🔧'];
function favEl(it, sm){
  var letter = (it.title || hostOf(it.url) || '?').replace(/^www\./, '').trim().charAt(0).toUpperCase();
  return h('div', {class: 'fav' + (sm ? ' sm' : ''), html: it.icon ? '<img src="' + esc(it.icon) + '" alt="">' : esc(letter)});
}
async function newFolderDlg(){
  var name = await promptDlg('新增收藏夾', '', '例如：食譜、工作、旅遊');
  if(!name) return null;
  var emo = await new Promise(function(res){ iconPicker('「' + name + '」的圖示', '', res, function(){ res(''); }); });
  var f = {id: 'f' + uid(), name: name.slice(0, 30), icon: emo || FOLDER_ICONS[(BM.folders.length + 1) % FOLDER_ICONS.length]};
  BM.folders.push(f); BM.save(); return f;
}
function folderChips(sel, onPick, opts){
  opts = opts || {};
  var box = h('div', {class: 'chips'});
  function draw(){
    box.textContent = '';
    if(opts.all) box.appendChild(h('button', {class: 'fchip' + (sel === '' ? ' on' : ''), onclick: function(){ sel = ''; draw(); onPick(''); }}, '全部 ', h('span', {class: 'c', text: BM.items.length})));
    BM.folders.forEach(function(f){
      var lk = BM.locked(f.id);
      box.appendChild(h('button', {class: 'fchip' + (sel === f.id ? ' on' : ''), onclick: async function(){
        if(!(opts.toggle && sel === f.id) && lk && !(await SEC.need('解鎖收藏夾「' + f.name + '」'))) return;
        sel = opts.toggle && sel === f.id ? '' : f.id; draw(); onPick(sel);
      }}, (lk ? '🔒' : f.icon) + ' ' + f.name + ' ', h('span', {class: 'c', text: lk ? '' : BM.count(f.id)})));
    });
    if(opts.add !== false) box.appendChild(h('button', {class: 'fchip add', html: icon('plus', 'sm') + '新增收藏夾', onclick: async function(){ var f = await newFolderDlg(); if(f){ sel = f.id; draw(); onPick(f.id); } }}));
  }
  draw();
  box.redraw = draw;
  return box;
}
function openStar(){
  if(!BR.url) return;
  var ex = BM.find(BR.url);
  var it = ex || {id: 'b' + uid(), url: BR.url, title: BR.title || BR.host, folder: lsGet('ws.lastFolder', BM.folders[0].id), time: Date.now(), icon: isApp ? (NAT.call('brFavicon') || '') : ''};
  if(!ex && !it.icon) bmIconNow(function(ic){ if(ic){ it.icon = ic; if(BM.items.indexOf(it) >= 0) BM.save(); } });
  var sel = it.folder;
  var title = h('input', {type: 'text', value: it.title});
  var body = h('div', null,
    h('div', {class: 'row', style: {marginBottom: '10px'}}, favEl(it), h('div', {class: 'grow'}, h('div', {class: 'sub ell', text: it.url}))),
    h('div', {class: 'field'}, h('div', {class: 'lbl'}, '名稱'), title),
    h('div', {class: 'field'}, h('div', {class: 'lbl'}, '放到哪個收藏夾'), folderChips(sel, function(id){ sel = id; })));
  var save = h('button', {class: 'btn pri', html: icon('star', 'sm') + (ex ? '更新收藏' : '加入收藏')});
  var foot = [ex ? h('button', {class: 'btn dang', html: icon('trash', 'sm') + '移除', onclick: async function(){ if(!(await BM.guardDel([ex]))) return; BM.remove(ex); s.close(); renderBr(); toast('已移到收藏的垃圾桶'); }}) : null, save];
  var s = openSheet({title: ex ? '編輯收藏' : '加入收藏', icon: 'star', body: body, foot: h('div', {style: {display: 'contents'}}, foot)});
  save.onclick = function(){
    it.title = title.value.trim() || it.title; it.folder = sel;
    if(!ex) BM.items.unshift(it);
    BM.save(); lsSet('ws.lastFolder', sel); s.close(); renderBr();
    toast((ex ? '已更新：' : '已收藏到「') + BM.folder(sel).name + (ex ? '' : '」'));
  };
}
$('bStar').addEventListener('click', openStar);

async function openBmList(startFolder){
  if(SEC.cfg.bm && SEC.has() && !(await SEC.need('解鎖我的收藏'))) return;
  /* 跟檔案庫一樣：先不打開任何收藏夾，點上方的收藏夾才顯示，再點一次收起來（搜尋時會找全部） */
  var sel = startFolder || '', q = '';
  var list = h('div');
  var search = h('input', {type: 'search', placeholder: '搜尋收藏…', style: {width: '100%', marginBottom: '10px'}});
  search.oninput = function(){ q = search.value.trim().toLowerCase(); draw(); };
  var chips = folderChips(sel, function(id){ sel = id; draw(); }, {toggle: true});
  chips.className = 'folderBar';
  /* 長按進入多選（跟檔案庫一樣），可以一次刪除或移動多個 */
  var selMode = false, picked = [];
  var selBar = h('div', {class: 'bmSelBar hide'});
  var body = h('div', null, search, chips, selBar, list);
  function drawSel(){
    selBar.textContent = '';
    selBar.classList.toggle('hide', !selMode);
    if(!selMode) return;
    var shown = curItems();
    selBar.appendChild(h('button', {class: 'ib', html: icon('x'), title: '結束選取', onclick: function(){ exitSel(); }}));
    selBar.appendChild(h('b', {text: picked.length ? '已選 ' + picked.length + ' 個' : '點選收藏'}));
    selBar.appendChild(h('span', {class: 'grow'}));
    selBar.appendChild(h('button', {class: 'chip', text: picked.length === shown.length && shown.length ? '全不選' : '全選', onclick: function(){ picked = picked.length === shown.length ? [] : shown.slice(); draw(); }}));
    selBar.appendChild(h('button', {class: 'ib', html: icon('folder'), title: '移到其他收藏夾', disabled: !picked.length, onclick: function(){
      var s2 = openSheet({title: '移到…', icon: 'folder', body: folderChips('', function(id){ picked.forEach(function(it){ it.folder = id; }); BM.save(); s2.close(); toast('已把 ' + picked.length + ' 個移到「' + BM.folder(id).name + '」'); exitSel(); })});
    }}));
    selBar.appendChild(h('button', {class: 'ib', html: icon('trash'), title: '刪除（移到垃圾桶）', style: {color: 'var(--danger)'}, disabled: !picked.length, onclick: async function(){
      var gone = picked.slice();
      if(!(await BM.guardDel(gone))) return;
      gone.forEach(function(it){ BM.remove(it); });
      toast('已把 ' + gone.length + ' 個收藏移到垃圾桶', false, ['復原', function(){
        BM.trash = BM.trash.filter(function(x){ return !gone.some(function(g){ return g.url === x.url && x.deleted; }); });
        gone.slice().reverse().forEach(function(it){ BM.items.unshift(it); }); BM.save(); chips.redraw(); draw(); renderBr();
      }]);
      /* 刪除後留在選取模式，可以接著選下一個 */
      picked = []; draw(); chips.redraw(); renderBr();
    }}));
    selBar.appendChild(h('button', {class: 'ib', html: icon('x'), title: '取消', onclick: exitSel}));
    paintIcons(selBar);
  }
  function exitSel(){ selMode = false; picked = []; draw(); }
  function curItems(){ return BM.items.filter(function(x){ return !BM.locked(x.folder) && (q || x.folder === sel) && (!q || (x.title + ' ' + x.url).toLowerCase().indexOf(q) >= 0); }); }
  function longPress(el, fn){
    var t = 0, sx = 0, sy = 0;
    el.addEventListener('touchstart', function(e){ var p = e.touches[0]; sx = p.clientX; sy = p.clientY; t = setTimeout(function(){ t = 0; el._lp = true; fn(); if(typeof buzz === 'function') buzz(15); }, 480); }, {passive: true});
    el.addEventListener('touchmove', function(e){ var p = e.touches[0]; if(t && (Math.abs(p.clientX - sx) > 10 || Math.abs(p.clientY - sy) > 10)){ clearTimeout(t); t = 0; } }, {passive: true});
    el.addEventListener('touchend', function(){ if(t){ clearTimeout(t); t = 0; } });
    el.addEventListener('contextmenu', function(e){ e.preventDefault(); if(!el._lp){ el._lp = true; fn(); } });
  }
  var manage = h('span', {style: {display: 'contents'}}, h('button', {class: 'ib', html: icon('trash'), title: '收藏的垃圾桶', onclick: function(){ openBmTrash(function(){ chips.redraw(); draw(); }); }}), h('button', {class: 'ib', html: icon('history'), title: '瀏覽記錄', onclick: function(){ s.close(); openHistory(); }}), h('button', {class: 'ib', html: icon('edit'), title: '管理收藏夾', onclick: function(){ manageFolders(function(){ chips.redraw(); draw(); }); }}));
  var s = openSheet({title: '我的收藏', icon: 'books', body: body, tall: true, headExtra: manage});
  function draw(){
    list.textContent = '';
    drawSel();
    if(!sel && !q){ list.appendChild(h('div', {class: 'libClosed', html: icon('books', 'lg') + '<b>點上方的收藏夾顯示內容</b><span class="sub">再點一次可以收起來；也可以直接搜尋全部收藏</span>'})); paintIcons(list); return; }
    var items = curItems();
    if(!items.length){ list.appendChild(h('div', {class: 'empty', html: '<div class="big">☆</div>' + (BM.items.length ? '這裡沒有符合的收藏' : '還沒有收藏任何網頁<br><span class="sub">瀏覽時按上方的 ☆ 就能收藏，並放進自訂的收藏夾</span>')})); return; }
    items.forEach(function(it){
      var f = BM.folder(it.folder);
      var on = picked.indexOf(it) >= 0;
      var row = h('div', {class: 'bmItem' + (selMode ? ' selMode' : '') + (on ? ' picked' : ''), onclick: function(){
        if(row._lp){ row._lp = false; return; }
        if(selMode){ var i = picked.indexOf(it); if(i >= 0) picked.splice(i, 1); else picked.push(it); draw(); return; }
        s.close(); navigate(it.url);
      }},
        selMode ? h('span', {class: 'bmCk', html: on ? icon('check', 'sm') : ''}) : null,
        favEl(it, true),
        h('div', {class: 't'}, h('b', {text: it.title || it.url}), h('div', {class: 'sub', text: (sel ? '' : f.icon + ' ' + f.name + '・') + hostOf(it.url) + '・' + fmtDate(it.time)})),
        selMode ? null : h('button', {class: 'ib', html: icon('more'), onclick: function(e){ e.stopPropagation(); bmItemMenu(it, draw); }}));
      longPress(row, function(){ if(!selMode){ selMode = true; picked = [it]; } else if(picked.indexOf(it) < 0) picked.push(it); draw(); });
      list.appendChild(row);
    });
  }
  draw();
}
function bmItemMenu(it, redraw){
  menu(it.title || it.url, [
    ['open', '開啟', function(){ Sheets.stack.slice().forEach(function(s){ s.close(); }); navigate(it.url); }],
    ['edit', '重新命名', async function(){ var n = await promptDlg('重新命名', it.title); if(n){ it.title = n; BM.save(); redraw(); } }],
    ['folder', '移到其他收藏夾', function(){
      var s2 = openSheet({title: '移到…', icon: 'folder', body: folderChips(it.folder, function(id){ it.folder = id; BM.save(); s2.close(); redraw(); toast('已移到「' + BM.folder(id).name + '」'); })});
    }],
    ['copy', '複製網址', function(){ copyText(it.url); }],
    ['trash', '刪除收藏（移到垃圾桶）', async function(){ if(!(await BM.guardDel([it]))) return; BM.remove(it); redraw(); renderBr(); toast('已移到垃圾桶', false, ['復原', function(){ BM.trash = BM.trash.filter(function(x){ return !(x.url === it.url && x.deleted); }); BM.items.unshift(it); BM.save(); redraw(); renderBr(); }]); }, true]
  ]);
}
function manageFolders(after){
  var list = h('div');
  var s = openSheet({title: '管理收藏夾', icon: 'folder', body: list, onClose: after,
    foot: h('button', {class: 'btn pri', html: icon('plus', 'sm') + '新增收藏夾', onclick: async function(){ await newFolderDlg(); draw(); }})});
  function draw(){
    list.textContent = '';
    BM.folders.forEach(function(f, i){
      list.appendChild(h('div', {class: 'bmItem bmFold'},
        h('span', {class: 'dsGrip', html: icon('grip', 'sm'), title: '長按上下拖動排序'}),
        h('div', {class: 'fav sm', text: f.icon, title: '點一下換圖示', style: {fontSize: '20px'}, onclick: function(){ iconPicker('「' + f.name + '」的圖示', f.icon, function(ic){ f.icon = ic; BM.save(); draw(); }); }}),
        h('div', {class: 't'}, h('b', {text: f.name}), h('div', {class: 'sub', text: BM.count(f.id) + ' 個網頁'})),
        h('button', {class: 'ib', html: icon(f.lock ? 'lock' : 'key'), title: f.lock ? '解除上鎖' : '上鎖', style: f.lock ? {color: 'var(--accent)'} : null, onclick: async function(){
          if(!SEC.has()){ dialog('還沒有設定密碼', '要先設定一組密碼，才能把收藏夾鎖起來。', [['設定密碼', function(){ setPinFlow(); }], ['取消', null, '']]); return; }
          if(!(await (f.lock ? SEC.verify('解除「' + f.name + '」的上鎖') : SEC.need('上鎖「' + f.name + '」')))) return;
          f.lock = !f.lock; BM.save(); toast(f.lock ? '🔒 已上鎖「' + f.name + '」' : '已解除上鎖'); draw();
        }}),
        h('button', {class: 'ib', html: icon('edit'), title: '重新命名', onclick: async function(){ var n = await promptDlg('重新命名收藏夾', f.name); if(n){ f.name = n.slice(0, 30); BM.save(); draw(); } }}),
        BM.folders.length > 1 ? h('button', {class: 'ib', html: icon('trash'), style: {color: 'var(--danger)'}, onclick: async function(){
          if(f.lock && SEC.has() && !(await SEC.verify('「' + f.name + '」已上鎖，刪除前請輸入密碼'))) return;
          var n = BM.count(f.id);
          if(!(await confirmDlg('刪除「' + esc(f.name) + '」？', n ? '裡面的 ' + n + ' 個收藏會移到「' + esc(BM.folders.filter(function(x){ return x !== f; })[0].name) + '」。' : '這個收藏夾是空的。', '刪除', true))) return;
          var to = BM.folders.filter(function(x){ return x !== f; })[0];
          BM.items.forEach(function(x){ if(x.folder === f.id) x.folder = to.id; });
          BM.folders = BM.folders.filter(function(x){ return x !== f; }); BM.save(); draw();
        }}) : null));
    });
    paintIcons(list);
    /* 長按任一列上下拖動排序 */
    dragSort(list, function(from, to){ var f = BM.folders.splice(from, 1)[0]; BM.folders.splice(to, 0, f); BM.save(); draw(); });
  }
  draw();
}
$('bBm').addEventListener('click', function(){ openBmList(''); });

/* ---------- 最近造訪（網址列建議、起始頁） ---------- */
function rememberRecent(u){
  if(!/^https?:/.test(u) || /google\.com\/search|bing\.com\/search|duckduckgo\.com\/\?q|search\.yahoo/.test(u)) return;
  var r = lsGet('ws.recent', []).filter(function(x){ return x !== u; }); r.unshift(u); lsSet('ws.recent', r.slice(0, 30));
}

/* ---------- 起始頁 ---------- */
function renderStart(){
  var sp = $('startPage'); sp.textContent = '';
  var sects = h('div', {class: 'sects'});
  sp.appendChild(h('div', {class: 'hero'}, h('div', {class: 'mark markImg', html: APP_ICON_SVG}), h('h1', {text: 'Terra 瀏覽器'}), (typeof I18N !== 'undefined' && I18N.on() && I18N.lang !== 'zh-CN') ? null : h('p', {'data-i18n-skip': '', text: 'Terra Browser'}), h('p', {text: '瀏覽、去廣告、翻譯、擷取網頁，影片音樂一鍵下載'})));
  /* 首頁的大搜尋框：直接在這裡輸入文字或貼上網址，按「搜尋」或鍵盤的 Enter 就開啟 */
  var bigIn = h('input', {type: 'search', id: 'startIn', enterkeyhint: 'search', autocomplete: 'off', placeholder: '貼上網址或輸入關鍵字',
    onkeydown: function(e){ if(e.key === 'Enter'){ e.preventDefault(); go(); } },
    onpaste: function(){ var me = this; setTimeout(function(){ var v = me.value.trim(); if(/^https?:\/\/\S+$/.test(v)){ me.blur(); navigate(v); } }, 10); }});
  function go(){ var v = bigIn.value.trim(); if(!v){ bigIn.focus(); return; } var u = toUrl(v); bigIn.blur(); if(u){ bigIn.value = ''; navigate(u); } }
  sp.appendChild(h('div', {class: 'searchBig glass', onclick: function(e){ if(e.target === this) bigIn.focus(); }}, h('span', {class: 'sbIc', html: icon('search', 'sm')}), bigIn,
    h('button', {class: 'btn pri sm', html: icon('search', 'sm') + '搜尋', onclick: function(e){ e.stopPropagation(); go(); }})));
  if(!isApp) sects.appendChild(h('div', {class: 'note', html: '🌐 <b>網頁版</b>：瀏覽器的安全限制讓網頁無法直接開啟其他網站，這裡會透過「代理伺服器」讀取網頁內容（不執行網頁程式、無法登入）。完整的瀏覽、登入、廣告阻擋與影片偵測請使用 <b>APK 版</b>。代理伺服器可在「設定 → 網頁版代理」修改。'}));

  /* 收藏與瀏覽記錄（只放入口按鈕，畫面保持清爽） */
  var tiles = h('div', {class: 'tiles'});
  tiles.appendChild(h('div', {class: 'tile', onclick: function(){ openBmList(''); }}, h('div', {class: 'fav', html: icon('books')}), h('span', {text: '我的收藏'}), h('small', {class: 'sub', text: BM.items.length + ' 個'})));
  tiles.appendChild(h('div', {class: 'tile', onclick: function(){ openHistory(); }}, h('div', {class: 'fav', html: icon('history')}), h('span', {text: '瀏覽記錄'}), h('small', {class: 'sub', text: Hist.items.length + ' 筆'})));
  tiles.appendChild(h('div', {class: 'tile', onclick: function(){ qrScan(); }}, h('div', {class: 'fav', html: icon('qr')}), h('span', {text: '掃 QR Code'}), h('small', {class: 'sub', text: '網址／收檔'})));
  /* 立即上鎖（跟「隱私與安全」裡的按鈕一樣）：有設定密碼才顯示 */
  if(SEC.has()) tiles.appendChild(h('div', {class: 'tile', onclick: function(){ if(isApp) NAT.call('lockRelock'); SEC.webOk = false; fire('secChanged'); toast('🔒 已上鎖'); renderStart(); }},
    h('div', {class: 'fav', html: icon('lock')}), h('span', {text: '立即上鎖'}), h('small', {class: 'sub', text: SEC.open() ? '目前已解鎖' : '目前已上鎖'})));
  /* 第二排：聽歌辨識（懸浮按鈕）、辨識紀錄、無痕模式 */
  tiles.appendChild(h('div', {class: 'tile', style: {gridColumnStart: 1}, onclick: function(){ buzz(10); if(typeof lsnHome === 'function') lsnHome(); }},
    h('div', {class: 'fav', html: icon('listen')}), h('span', {text: '聽歌辨識'}), h('small', {class: 'sub', text: '找出歌名'})));
  tiles.appendChild(h('div', {class: 'tile', onclick: function(){ buzz(10); if(typeof openLsnHist === 'function') openLsnHist(); }},
    h('div', {class: 'fav', html: icon('history')}), h('span', {text: '辨識紀錄'}), h('small', {class: 'sub', text: (typeof LSNH !== 'undefined' ? LSNH.items.length : 0) + ' 首'})));
  tiles.appendChild(h('div', {class: 'tile' + (INCOG.on ? ' on' : ''), onclick: function(){ setIncog(!INCOG.on); setTimeout(renderStart, 300); }},
    h('div', {class: 'fav', html: icon('incog')}), h('span', {text: INCOG.on ? '離開無痕' : '無痕模式'}), h('small', {class: 'sub', text: INCOG.on ? '離開時全部刪除' : '不保留記錄'})));
  /* 關閉全部分頁：問一次再關（無痕時只關無痕的分頁） */
  (function(){
    var n = isApp ? (tabList().length || 1) : 1;
    tiles.appendChild(h('div', {class: 'tile', onclick: async function(){
      buzz(10);
      if(!isApp) return;
      var cnt = tabList().length || 1;
      if(cnt > 1 && !(await confirmDlg('關閉全部分頁？', '目前開著 ' + cnt + ' 個分頁' + (INCOG.on ? '（無痕）' : '') + '，全部關掉後回到首頁。', '全部關閉', true))) return;
      buzz(16); NAT.call('tabCloseAll'); BR.loaded = false; BR.url = ''; goHome(); setTimeout(tabCount, 120); setTimeout(renderStart, 200); toast('已關閉全部分頁');
    }}, h('div', {class: 'fav', html: icon('x')}), h('span', {text: '關閉分頁'}), h('small', {class: 'sub', text: '全部 ' + n + ' 個'})));
  })();
  /* 第三排：新聞（Google 今日新聞，依類別、日期，可收藏） */
  tiles.appendChild(h('div', {class: 'tile', style: {gridColumnStart: 1}, onclick: function(){ buzz(10); if(typeof newsShow === 'function') newsShow(); }},
    h('div', {class: 'fav', html: icon('news')}), h('span', {text: '新聞'}), h('small', {class: 'sub', text: typeof NEWS !== 'undefined' && NEWS.fav.length ? '收藏 ' + NEWS.fav.length + ' 則' : '今日焦點'})));
  sects.appendChild(h('div', {class: 'sect-h'}, h('span', {text: '⭐ 收藏'}), h('button', {text: '管理收藏夾', onclick: function(){ manageFolders(renderStart); }})));
  sects.appendChild(tiles);
  sp.appendChild(sects);
  paintIcons(sp);
}

/* ---------- 快速設定（瀏覽頁右上角） ---------- */
function openQuick(){
  var body = h('div');
  body.appendChild(h('div', {class: 'field'}, h('div', {class: 'lbl'}, '版面模式'), segRow(MODES.map(function(m){ return [m[0], m[1], m[2]]; }), 'mode', function(){ renderBr(); if(!isApp && BR.loaded) WEB.load(BR.url, false); })));
  body.appendChild(rangeRow('網頁文字大小', 'textZoom', 70, 200, 5, function(v){ return v + '%'; }));
  body.appendChild(rangeRow('App 介面大小', 'uiScale', 85, 125, 5, function(v){ return v + '%'; }));
  body.appendChild(h('div', {class: 'field'}, h('div', {class: 'lbl'}, '介面顏色'), segRow([['auto', '跟隨系統'], ['light', '淺色'], ['dark', '深色']], 'theme'), h('div', {style: {height: '10px'}}), paletteRow()));
  var credN = isApp ? ((NAT.json('credList') || {list: []}).list || []).length : 0;
  body.appendChild(h('div', {class: 'card glass', style: {marginTop: '14px', padding: '6px 12px'}},
    h('div', {class: 'setRow', onclick: function(){ openCreds(); }}, h('span', {class: 'ic', html: icon('key')}), h('div', {class: 'grow'}, h('b', {text: '帳號密碼'}), h('div', {class: 'sub', text: isApp ? '已儲存 ' + credN + ' 組・登入時自動詢問、可一鍵填入' : '網頁版無法登入其他網站（需 APK）'})), h('span', {class: 'chev', text: '›'})),
    swRow('登入時詢問是否儲存密碼', '密碼以手機的 Keystore 金鑰加密，只存在這支手機', 'pw'),
    swRow('廣告阻擋', isApp ? '本頁已阻擋 ' + BR.blocked + ' 個廣告請求' : '擷取時移除廣告元素', 'ads'),
    selRow('彈出視窗', [['smart', '聰明模式：允許你點擊開啟的（登入視窗），阻擋自動彈出的'], ['all', '全部允許'], ['block', '全部阻擋']], 'popups')));
  body.appendChild(h('button', {class: 'btn block', style: {marginTop: '6px'}, html: icon('gear', 'sm') + '更多設定', onclick: function(){ Sheets.stack.slice().forEach(function(s){ s.close(); }); showView('set'); }}));
  openSheet({title: '瀏覽設定', icon: 'sliders', body: body, onClose: function(){ renderBr(); }});
}
$('bQuick').addEventListener('click', openQuick);

/* ---------- 帳號密碼管理 ---------- */
/* 帳號密碼：每一組密碼的「查看／複製／修改」都要單獨驗證（密碼或指紋），就算其他地方已經解鎖過；
   顯示的密碼 30 秒後、或離開這個畫面就馬上遮起來 */
async function openCreds(){
  var body = h('div'), timers = [];
  /* App 切到背景（回主畫面、切到別的 App）時，顯示中的密碼馬上遮起來 */
  var onHide = function(){ if(document.hidden) draw(); };
  document.addEventListener('visibilitychange', onHide);
  var s = openSheet({title: '帳號密碼', icon: 'key', body: body, tall: true, onClose: function(){ timers.forEach(clearTimeout); document.removeEventListener('visibilitychange', onHide); body.textContent = ''; }});
  function draw(){
    body.textContent = '';
    if(!isApp){ body.appendChild(h('div', {class: 'note', html: '網頁版無法登入其他網站，也無法替其他網站填入密碼。請使用 APK 版：登入時會詢問是否儲存，下次可一鍵填入。'})); return; }
    var d = NAT.json('credList') || {list: [], never: []};
    if(!SEC.has()) body.appendChild(h('div', {class: 'note', style: {marginBottom: '10px'}, html: '⚠️ 還沒有設定密碼：建議先到「設定 → 隱私與安全」設定密碼，之後查看任何一組密碼都要先驗證。'}));
    var box = h('div', {class: 'card glass'});
    if(!d.list.length) box.appendChild(h('div', {class: 'empty', html: '<div class="big">🔑</div>還沒有儲存任何帳號<br><span class="sub">在網站登入時，下方會跳出「要儲存密碼嗎？」</span>'}));
    d.list.forEach(function(c){
      var pw = h('span', {class: 'sub', text: '••••••••'}), shown = false, tm = 0;
      function hide(){ shown = false; pw.textContent = '••••••••'; eye.innerHTML = icon('eye'); clearTimeout(tm); }
      var eye = h('button', {class: 'ib', html: icon('eye'), title: '查看（要驗證）', onclick: async function(){
        if(shown){ hide(); return; }
        if(!(await SEC.verify('查看「' + c.host + '」的密碼'))) return;
        shown = true; pw.textContent = NAT.call('credReveal', c.host, c.user); eye.innerHTML = icon('eyeOff');
        tm = setTimeout(hide, 30000); timers.push(tm);
      }});
      box.appendChild(h('div', {class: 'credRow'},
        h('div', {class: 'fav sm', text: (c.host.replace(/^www\./, '')[0] || '?').toUpperCase()}),
        h('div', {class: 't'}, h('b', {text: c.user || '（未填帳號）'}), h('div', {class: 'sub ell', text: c.host}), pw),
        eye,
        h('button', {class: 'ib', html: icon('copy'), title: '複製密碼（要驗證）', onclick: async function(){ if(await SEC.verify('複製「' + c.host + '」的密碼')) copyText(NAT.call('credReveal', c.host, c.user)); }}),
        h('button', {class: 'ib', html: icon('edit'), title: '修改（要驗證）', onclick: async function(){ if(await SEC.verify('修改「' + c.host + '」的帳號密碼')) editCred(c, draw); }}),
        h('button', {class: 'ib', html: icon('trash'), style: {color: 'var(--danger)'}, onclick: async function(){
          if(!(await SEC.verify('刪除「' + c.host + '」的帳號密碼'))) return;
          if(await confirmDlg('刪除這組帳號？', esc(c.user) + '<br>' + esc(c.host), '刪除', true)){ NAT.call('credDel', c.host, c.user); draw(); }
        }})));
    });
    body.appendChild(box);
    /* 手動新增 */
    var hIn = h('input', {type: 'text', placeholder: '網站，例如 www.example.com', value: BR.host || ''});
    var uIn = h('input', {type: 'text', placeholder: '帳號／Email', autocomplete: 'off'});
    var pIn = h('input', {type: 'password', placeholder: '密碼', autocomplete: 'new-password'});
    body.appendChild(h('div', {class: 'card glass'}, h('h3', {html: icon('plus') + '手動新增'}),
      h('div', {class: 'field'}, hIn), h('div', {class: 'two'}, uIn, pIn),
      h('div', {class: 'btn-row'}, h('button', {class: 'btn pri', text: '儲存', onclick: function(){
        var host = hIn.value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
        if(!host || !pIn.value){ toast('請填網站與密碼', true); return; }
        NAT.call('credSave', host, uIn.value.trim(), pIn.value); toast('已儲存'); draw();
      }}))));
    if(d.never && d.never.length){
      var nv = h('div', {class: 'card glass'}, h('h3', {html: icon('shield') + '永不儲存的網站'}));
      d.never.forEach(function(host){ nv.appendChild(h('div', {class: 'credRow'}, h('div', {class: 't'}, h('b', {text: host})), h('button', {class: 'btn sm', text: '移除', onclick: function(){ NAT.call('credNever', host, false); draw(); }}))); });
      body.appendChild(nv);
    }
    paintIcons(body);
  }
  draw();
}
/* 修改一組帳號密碼（已經驗證過才會進來）；關掉就清空，不留在畫面上 */
function editCred(c, after){
  var uIn = h('input', {type: 'text', value: c.user || '', autocomplete: 'off'});
  var pIn = h('input', {type: 'password', value: NAT.call('credReveal', c.host, c.user) || '', autocomplete: 'new-password'});
  var showB = h('button', {class: 'btn sm ghost', text: '顯示', onclick: function(){ pIn.type = pIn.type === 'password' ? 'text' : 'password'; showB.textContent = pIn.type === 'password' ? '顯示' : '隱藏'; }});
  var s = openSheet({title: '修改帳號密碼', icon: 'edit', onClose: function(){ pIn.value = ''; },
    body: h('div', null, h('div', {class: 'sub', style: {marginBottom: '10px'}, text: c.host}),
      h('div', {class: 'field'}, h('div', {class: 'lbl'}, '帳號／Email'), uIn),
      h('div', {class: 'field'}, h('div', {class: 'lbl'}, '密碼'), h('div', {style: {display: 'flex', gap: '8px'}}, pIn, showB))),
    foot: h('button', {class: 'btn pri', text: '儲存修改', onclick: function(){
      if(!pIn.value){ toast('密碼不能空白', true); return; }
      var nu = uIn.value.trim();
      if(nu !== (c.user || '')) NAT.call('credDel', c.host, c.user);
      NAT.call('credSave', c.host, nu, pIn.value);
      s.close(); toast('✓ 已修改'); if(after) after();
    }})});
}
on('credAsk', function(d){
  /* 用面板顯示（面板永遠在網頁上面），不會再被網頁蓋住；也不會改變網頁大小 */
  var s = openSheet({title: (d.update ? '更新' : '儲存') + '密碼？', icon: 'key', modal: false,
    body: h('div', null, h('div', {class: 'card glass', style: {padding: '14px'}}, h('b', {text: d.user || '這組帳號'}), h('div', {class: 'sub', text: d.host})),
      h('div', {class: 'sub', style: {margin: '10px 2px'}, text: '密碼以手機的 Keystore 金鑰加密，只存在這支手機。下次登入這個網站時會自動幫你填入。'})),
    foot: h('div', {style: {display: 'contents'}},
      h('button', {class: 'btn ghost', text: '永不', onclick: function(){ NAT.call('credNever', d.host, true); s.close(); }}),
      h('button', {class: 'btn ghost', text: '不要', onclick: function(){ s.close(); }}),
      h('button', {class: 'btn pri', text: d.update ? '更新' : '儲存', onclick: function(){
        var save = function(){ var ok = NAT.call('credSavePending', d.host); toast(ok ? '已儲存密碼' : '儲存失敗', !ok); };
        s.close();
        if(SEC.has()){ save(); return; }
        /* 還沒設定解鎖密碼：一定要先設定，才會儲存帳號密碼（之後查看、複製、修改都要輸入密碼或指紋） */
        dialog('先設定解鎖密碼', '為了保護你儲存的帳號密碼，請先設定一組 6 位數的解鎖密碼。設定完成後才會儲存這組帳號；之後查看、複製、修改已儲存的密碼，都要輸入解鎖密碼或指紋。', [
          ['設定密碼', function(){ SEC._afterSet = save; setPinFlow(); }],
          ['不儲存', function(){ toast('沒有儲存這組密碼'); }, '']]);
      }}))});
});
on('secChanged', function(){ if(SEC._afterSet && SEC.has()){ var f = SEC._afterSet; SEC._afterSet = null; f(); } });
on('credAvail', function(d){
  var users = d.users || [];
  if(!users.length) return;
  Dock.set('credAvail', h('div', {class: 'dockCard glass'}, h('span', {html: icon('key'), style: {color: 'var(--accent)'}}),
    h('div', {class: 't'}, h('b', {text: '填入已儲存的帳號'}), h('div', {class: 'sub', text: users.length === 1 ? (users[0] || '（未填帳號）') : users.length + ' 組帳號'})),
    h('button', {class: 'btn sm ghost', html: icon('x', 'sm'), onclick: function(){ Dock.remove('credAvail'); }}),
    h('button', {class: 'btn sm pri', text: '填入', onclick: function(){
      if(users.length === 1){ NAT.call('brFill', users[0]); Dock.remove('credAvail'); return; }
      menu('選擇帳號', users.map(function(u){ return ['key', u || '（未填帳號）', function(){ NAT.call('brFill', u); Dock.remove('credAvail'); }]; }));
    }})), 'browse');
});

/* ---------- 手動移除元素 ---------- */
$('bZap').addEventListener('click', function(){
  BR.zap = !BR.zap;
  if(isApp) NAT.call('brZap', BR.zap); else WEB.zap(BR.zap);
  if(BR.zap) zapCard(0); else Dock.remove('zap');
  renderBr();
});
function zapCard(n){
  Dock.set('zap', h('div', {class: 'dockCard glass'}, h('span', {html: icon('scissors'), style: {color: 'var(--accent)'}}),
    h('div', {class: 't'}, h('b', {text: '手動清理模式'}), h('div', {class: 'sub', text: n ? '已移除 ' + n + ' 個區塊，擷取時不會包含' : '點網頁上的區塊選取，再按「移除」'})),
    h('button', {class: 'btn sm pri', text: '完成', onclick: function(){ BR.zap = false; if(isApp) NAT.call('brZap', false); else WEB.zap(false); Dock.remove('zap'); renderBr(); }})), 'browse');
}
on('zap', function(d){ if(d.on){ BR.zap = true; zapCard(d.n); } else { BR.zap = false; Dock.remove('zap'); if(d.n) toast('已移除 ' + d.n + ' 個區塊'); } renderBr(); });

/* ============================================================
   網頁版：透過代理讀取網頁
   ============================================================ */
var WEB = {hist: [], idx: -1, doc: null, url: '', ctrl: null, zapStack: [], zapping: false};
function proxyList(){ return String(CFG.proxies || '').split(/\n+/).map(function(s){ return s.trim(); }).filter(Boolean); }
async function proxyFetch(url, type){
  /* type: 'text' | 'blob'；先直接抓（有開放 CORS 的資源），不行再依序試代理 */
  var errs = [];
  var tries = [{u: url, direct: true}].concat(proxyList().map(function(p){ return {u: p.replace('{url}', encodeURIComponent(url))}; }));
  for(var i = 0; i < tries.length; i++){
    try{
      var ctl = new AbortController(); var t = setTimeout(function(){ ctl.abort(); }, tries[i].direct ? 8000 : 20000);
      var r = await fetch(tries[i].u, {signal: ctl.signal, credentials: 'omit', redirect: 'follow'});
      clearTimeout(t);
      if(!r.ok) throw new Error('HTTP ' + r.status);
      var mime = (r.headers.get('content-type') || '').split(';')[0].trim();
      if(type === 'blob') return {blob: await r.blob(), mime: mime, url: url};
      return {text: await r.text(), mime: mime, url: url};
    }catch(e){ errs.push((tries[i].direct ? '直接' : '代理' + i) + '：' + (e.name === 'AbortError' ? '逾時' : e.message)); }
  }
  throw new Error('無法讀取（' + errs.slice(-2).join('；') + '）');
}
WEB.load = async function(url, push){
  var fr = $('webFrame');
  $('webBusy').classList.add('on'); $('webBusyT').textContent = '透過代理讀取 ' + hostOf(url) + '…';
  BR.url = url; BR.host = hostOf(url); BR.progress = 30; BR.secure = /^https:/.test(url); BR.loaded = true; BR.home = false;
  $('startPage').classList.add('hide'); renderBr();
  var my = WEB.seq = (WEB.seq || 0) + 1;
  try{
    var r = await proxyFetch(url, 'text');
    if(my !== WEB.seq) return;
    var doc = new DOMParser().parseFromString(r.text, 'text/html');
    var base = doc.createElement('base'); base.href = url; doc.head.insertBefore(base, doc.head.firstChild);
    doc.querySelectorAll('script,iframe[src*="ads"],noscript').forEach(function(s){
      if(s.tagName === 'NOSCRIPT'){ var d = doc.createElement('div'); d.innerHTML = s.textContent; s.replaceWith(d); } else s.remove();
    });
    /* 懶載入圖片：直接換成真正的網址 */
    doc.querySelectorAll('img').forEach(function(img){ var lz = WSCapture.lazySrc(img, url); if(lz && (WSCapture.isPlaceholder(img.getAttribute('src')) || !img.getAttribute('src'))) img.setAttribute('src', lz); img.removeAttribute('loading'); });
    if(CFG.ads){ var st = doc.createElement('style'); st.textContent = WS_AD.css + '{display:none!important}'; doc.head.appendChild(st); }
    WEB.doc = doc; WEB.url = url;
    BR.title = (doc.title || '').trim() || hostOf(url);
    if(CFG.mode === 'reader'){
      var art = WSReader.extract(doc);
      if(art){ fr.srcdoc = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="' + esc(url) + '"><style>' + WSReader.css + '</style>' + art.html; }
      else { toast('沒有偵測到文章內容，顯示原始頁面'); fr.srcdoc = '<!doctype html>' + doc.documentElement.outerHTML; }
    } else fr.srcdoc = '<!doctype html>' + doc.documentElement.outerHTML;
    fr.classList.add('on');
    if(push !== false){ WEB.hist = WEB.hist.slice(0, WEB.idx + 1); WEB.hist.push(url); WEB.idx = WEB.hist.length - 1; }
    BR.progress = 100; BR.back = WEB.idx > 0; BR.fwd = WEB.idx < WEB.hist.length - 1;
    BR.mediaN = WSMedia.scan(doc, {minPx: CFG.media.minPx, live: false}).length;
    renderBr();
  }catch(e){
    if(my !== WEB.seq) return;
    BR.progress = 100; renderBr();
    fr.srcdoc = '<!doctype html><meta charset="utf-8"><body style="font:15px/1.6 sans-serif;padding:30px;text-align:center;color:#5d4d3a;background:#f4ecdc"><div style="font-size:44px">🌐</div><h3 style="color:#a2613a">無法讀取這個網頁</h3><p style="word-break:break-all">' + esc(url) + '</p><p style="font-size:13px">' + esc(e.message) + '</p><p style="font-size:13px">網頁版需透過代理伺服器讀取，部分網站會拒絕。安裝 APK 版即可直接瀏覽。</p></body>';
    fr.classList.add('on');
  }finally{ if(my === WEB.seq) $('webBusy').classList.remove('on'); }
};
WEB.stop = function(){ WEB.seq++; $('webBusy').classList.remove('on'); BR.progress = 100; renderBr(); };
WEB.back = function(){ if(WEB.idx > 0){ WEB.idx--; WEB.load(WEB.hist[WEB.idx], false); } };
WEB.fwd = function(){ if(WEB.idx < WEB.hist.length - 1){ WEB.idx++; WEB.load(WEB.hist[WEB.idx], false); } };
WEB.zap = function(on){
  WEB.zapping = on;
  var d = $('webFrame').contentDocument; if(!d) return;
  if(on && !d.__wsZap){
    d.__wsZap = true;
    d.addEventListener('click', function(e){
      if(!WEB.zapping) return;
      e.preventDefault(); e.stopPropagation();
      var el = e.target; if(!el || el === d.body || el === d.documentElement) return;
      el.style.setProperty('display', 'none', 'important');
      var orig = WEB.doc && findTwin(el); if(orig) orig.setAttribute('data-ws-zap', '1');
      WEB.zapStack.push(el); zapCard(WEB.zapStack.length);
    }, true);
  }
};
function findTwin(el){
  /* 在解析好的原始文件裡找到對應的元素（用路徑比對） */
  var path = [];
  for(var n = el; n && n.parentElement; n = n.parentElement){ var i = Array.prototype.indexOf.call(n.parentElement.children, n); path.unshift(i); }
  var cur = WEB.doc.documentElement;
  for(var k = 1; k < path.length && cur; k++) cur = cur.children[path[k]];
  return cur;
}
$('webFrame').addEventListener('load', function(){
  var d; try{ d = this.contentDocument; }catch(e){ return; }
  if(!d) return;
  d.addEventListener('click', function(e){
    if(WEB.zapping) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if(!a) return;
    var href = a.getAttribute('href');
    if(!href || href[0] === '#') return;
    e.preventDefault();
    var u; try{ u = new URL(href, WEB.url).href; }catch(x){ return; }
    if(/^https?:/.test(u)) navigate(u);
  });
  d.addEventListener('submit', function(e){
    var f = e.target; e.preventDefault();
    if((f.method || 'get').toLowerCase() !== 'get'){ toast('網頁版無法送出這個表單（需 APK 版）', true); return; }
    var u = new URL(f.getAttribute('action') || WEB.url, WEB.url);
    new FormData(f).forEach(function(v, k){ u.searchParams.set(k, v); });
    navigate(u.href);
  });
});

/* ---------- 功能選單（精簡工具列：原本第二排的按鈕都在這裡） ---------- */
function openToolsMenu(){
  var page = !BR.home && BR.loaded;
  var bm = page && BM.items.some(function(x){ return x.url === BR.url; });
  var grid = h('div', {class: 'qGrid'});
  function b(ic, label, fn, opts){
    opts = opts || {};
    var el = h('button', {class: opts.on ? 'on' : '', disabled: !!opts.dis, html: icon(ic) + '<span>' + esc(label) + '</span>' + (opts.n ? '<span class="n">' + opts.n + '</span>' : ''), onclick: function(){ s.close(); setTimeout(fn, 80); }});
    grid.appendChild(el);
  }
  b('star', bm ? '已收藏' : '收藏此頁', function(){ $('bStar').click(); }, {dis: !page, on: bm});
  b('books', '收藏清單', function(){ $('bBm').click(); });
  b('history', '瀏覽記錄', function(){ openHistory(); });
  b('incog', INCOG.on ? '關閉無痕' : '無痕模式', function(){ setIncog(!INCOG.on); }, {on: INCOG.on});
  b('expand', '滿版瀏覽', function(){ setBrFull(true); }, {dis: !page});
  b('scissors', '手動清理', function(){ $('bZap').click(); }, {dis: !page, on: BR.zap});
  b(CFG.mode === 'desktop' ? 'monitor' : CFG.mode === 'reader' ? 'book' : 'phone', CFG.mode === 'desktop' ? '電腦版' : CFG.mode === 'reader' ? '閱讀模式' : '手機版', function(){ $('bMode').click(); }, {on: CFG.mode !== 'mobile'});
  b('sliders', '瀏覽設定', function(){ $('bQuick').click(); });
  b('sparkle', typeof PTR !== 'undefined' && PTR.on && PTR.url === BR.url ? '翻譯中／原文' : '翻譯網頁', function(){ pageTranslateMenu(); }, {dis: !page, on: typeof PTR !== 'undefined' && PTR.on && PTR.url === BR.url});
  b('film', '下載影片', function(){ openMedia(); }, {dis: !page, n: BR.mediaN ? (BR.mediaN > 99 ? '99+' : BR.mediaN) : ''});
  b('download', '擷取網頁', function(){ openCapture(); }, {dis: !page});
  b('copy', '複製網址', function(){ copyText(BR.url); }, {dis: !page});
  b('share', '分享', function(){ if(isApp) NAT.call('share', BR.title || '', BR.url); else copyText(BR.url); }, {dis: !page});
  b('info', '網頁診斷', function(){ if(isApp && NAT.has('pageDiag')){ toast('檢查中…'); NAT.call('pageDiag'); } }, {dis: !page || !isApp});
  var s = openSheet({title: '功能', icon: 'grid', body: grid});
}
$('bMore').addEventListener('click', openToolsMenu);

/* ---------- 滿版瀏覽：整個螢幕只顯示網頁（隱藏網址列、底部分頁、狀態列）；用懸浮按鈕或返回鍵切回來 ---------- */
function setBrFull(on, quiet){
  document.body.classList.toggle('brFull', !!on);
  if(isApp) NAT.call('uiFull', !!on, false);
  lsSet('ws.brFull', !!on);
  syncLayout(); setTimeout(syncLayout, 250); setTimeout(syncLayout, 700);
  fabSync();
  if(on && !quiet) toast('滿版瀏覽：點懸浮下載按鈕 →「離開滿版瀏覽」切回一般版面');
}
on('view', function(e){ if(e.v !== 'browse' && document.body.classList.contains('brFull')) setBrFull(false); });

/* ---------- 多分頁：網址列旁的「分頁」按鈕，可切換、關閉單一分頁或全部 ---------- */
function tabList(){ try{ return isApp && NAT.has('tabsList') ? JSON.parse(NAT.call('tabsList') || '[]') : []; }catch(e){ return []; } }
function tabCount(){ var n = tabList().length || 1; $('tabN').textContent = n > 99 ? '∞' : n; }
if(!isApp) $('bTabs').classList.add('hide');
on('tabs', function(){ setTimeout(tabCount, 50); });
function newTab(url){
  NAT.call('tabNew', url || '');
  BR.url = ''; BR.loaded = !!url; BR.back = false; BR.fwd = false;
  if(url){ BR.home = false; $('startPage').classList.add('hide'); BR.progress = 5; }
  else goHome();
  setTimeout(tabCount, 80); renderBr();
}
$('bTabs').addEventListener('click', function(){
  var body = h('div');
  var s = openSheet({title: '分頁', icon: 'grid', body: body, tall: true,
    foot: h('div', {style: {display: 'contents'}},
      h('button', {class: 'btn ghost', html: icon('trash', 'sm') + '關閉全部', onclick: function(){ s.close(); NAT.call('tabCloseAll'); BR.loaded = false; BR.url = ''; goHome(); setTimeout(tabCount, 120); toast('已關閉全部分頁'); }}),
      h('button', {class: 'btn pri', html: icon('plus', 'sm') + '新分頁', onclick: function(){ s.close(); newTab(''); }}))});
  function draw(){
    body.textContent = '';
    var L = tabList();
    L.forEach(function(t){
      var blank = !t.url || /^about:/.test(t.url);
      body.appendChild(h('div', {class: 'tabItem' + (t.cur ? ' on' : ''), onclick: function(){
          s.close();
          if(t.cur){ if(blank) goHome(); else leaveHome(); return; }
          NAT.call('tabSwitch', t.id);
        }},
        blank ? h('span', {class: 'oi', html: icon('home')}) : favEl({url: t.url, title: t.title}, true),
        h('div', {class: 't'}, h('b', {text: blank ? '新分頁' : (t.title || hostOf(t.url))}), h('div', {class: 'sub ell', text: blank ? '' : hostOf(t.url)})),
        h('button', {class: 'ib', html: icon('x'), title: '關閉分頁', onclick: function(e){
          e.stopPropagation();
          NAT.call('tabClose', t.id);
          setTimeout(function(){ draw(); tabCount(); if(L.length === 1){ BR.loaded = false; BR.url = ''; goHome(); } }, 150);
        }})));
    });
    paintIcons(body);
  }
  draw();
});

/* ---------- 收藏的垃圾桶 ---------- */
async function openBmTrash(after){
  if(SEC.cfg.trash && SEC.has() && !(await SEC.need('解鎖垃圾桶'))) return;
  var body = h('div');
  var s = openSheet({title: '收藏的垃圾桶', icon: 'trash', body: body, tall: true, onClose: after, foot: h('div', {style: {display: 'contents'}},
    h('button', {class: 'btn ghost', text: '全部還原', onclick: function(){ BM.trash.forEach(function(x){ var y = Object.assign({}, x); delete y.deleted; if(!BM.folders.some(function(f){ return f.id === y.folder; })) y.folder = BM.folders[0].id; BM.items.unshift(y); }); BM.trash = []; BM.save(); renderBr(); draw(); toast('已全部還原'); }}),
    h('button', {class: 'btn dang', text: '清空垃圾桶', onclick: async function(){ if(!BM.trash.length) return; if(!(await BM.guardDel(BM.trash))) return; if(await confirmDlg('永久刪除 ' + BM.trash.length + ' 個收藏？', '刪除後無法復原。', '永久刪除', true)){ BM.trash = []; BM.save(); draw(); } }}))});
  function draw(){
    body.textContent = '';
    var hid = BM.trash.filter(function(x){ return BM.locked(x.folder); }).length;
    if(hid) body.appendChild(h('button', {class: 'btn ghost block', style: {marginBottom: '10px'}, html: icon('lock', 'sm') + '還有 ' + hid + ' 個上鎖收藏夾的收藏（解鎖後顯示）', onclick: async function(){ if(await SEC.need('解鎖垃圾桶裡上鎖的收藏')) draw(); }}));
    if(!BM.trash.length){ body.appendChild(h('div', {class: 'empty', html: '<div class="big">🗑</div>垃圾桶是空的'})); return; }
    BM.trash.forEach(function(it, i){
      if(BM.locked(it.folder)) return;
      body.appendChild(h('div', {class: 'bmItem'}, favEl(it, true),
        h('div', {class: 't'}, h('b', {text: it.title || it.url}), h('div', {class: 'sub', text: hostOf(it.url) + '・刪除於 ' + fmtDate(it.deleted)})),
        h('button', {class: 'ib', html: icon('reload'), title: '還原', onclick: function(){ var y = Object.assign({}, it); delete y.deleted; if(!BM.folders.some(function(f){ return f.id === y.folder; })) y.folder = BM.folders[0].id; BM.items.unshift(y); BM.trash.splice(i, 1); BM.save(); renderBr(); draw(); toast('已還原'); }}),
        h('button', {class: 'ib', html: icon('trash'), title: '永久刪除', style: {color: 'var(--danger)'}, onclick: async function(){ if(!(await BM.guardDel([it]))) return; var k = BM.trash.indexOf(it); if(k >= 0) BM.trash.splice(k, 1); BM.save(); draw(); toast('已永久刪除'); }})));
    });
    paintIcons(body);
  }
  draw();
}
on('secChanged', function(){ try{ renderStart(); }catch(e){} });

/* 網頁診斷的結果：網頁有東西沒顯示（例如信件圖片）時，截圖傳給 Claude 找原因 */
on('pageDiag', function(d){
  if(!d || !d.text) return;
  var ta = h('textarea', {readOnly: true, class: 'sel-text', style: {width: '100%', minHeight: '50vh', font: '11px/1.4 ui-monospace,monospace'}}); ta.value = d.text;
  openSheet({title: '網頁診斷', icon: 'info', body: h('div', null, h('div', {class: 'sub', style: {marginBottom: '8px'}, text: '網頁有東西沒顯示時，請截圖或按「複製」傳給 Claude'}), ta,
    h('div', {class: 'btn-row'}, h('button', {class: 'btn pri sm', html: icon('copy', 'sm') + '複製', onclick: function(){ copyText(d.text); }})))});
});

/* ============================================================
   網站定位：網頁要用你的目前位置時先問你（允許／只有這次／不允許），可以記住
   ============================================================ */
var GEO = {sheets: {}};
function geoHost(o){ try{ return new URL(o).hostname.replace(/^www\./, ''); }catch(e){ return String(o || ''); } }
on('geoAsk', function(d){
  if(!d || !d.id) return;
  var host = geoHost(d.origin), answered = false;
  var remember = h('input', {type: 'checkbox'}); remember.checked = !d.incog;
  var ans = function(allow, rem){ if(answered) return; answered = true; buzz(allow ? 14 : 10); NAT.call('geoAnswer', d.id, allow, rem && !d.incog); s.close(); };
  var body = h('div', null,
    h('div', {class: 'geoAsk'}, h('div', {class: 'geoIc', html: icon('pin')}), h('div', null, h('b', {text: host}), h('div', {class: 'sub', text: '想要使用你的目前位置'}))),
    h('div', {class: 'sub', style: {margin: '10px 2px 12px', lineHeight: '1.6'}, text: '網站會拿到你現在的位置（例如用來找附近的店、在地圖上定位）。不確定這個網站是什麼就選「不允許」。' + (d.incog ? '（無痕模式：離開無痕就會忘記）' : '')}),
    d.incog ? null : h('label', {class: 'lab'}, h('span', {text: '記住這個網站的選擇'}), h('span', {class: 'sw'}, remember, h('span'))),
    h('div', {class: 'btn-row', style: {marginTop: '12px'}},
      h('button', {class: 'btn', onclick: function(){ ans(false, remember.checked); }}, '不允許'),
      h('button', {class: 'btn pri', html: icon('pin', 'sm') + '允許', onclick: function(){ ans(true, remember.checked); }})));
  var s = openSheet({title: '網站要使用位置', icon: 'pin', body: body, onClose: function(){ if(!answered){ answered = true; NAT.call('geoAnswer', d.id, false, false); } }});
  GEO.sheets[d.id] = s;
  paintIcons(body);
});
on('geoHide', function(d){ var s = d && GEO.sheets[d.id]; if(s){ delete GEO.sheets[d.id]; try{ s.close(); }catch(e){} } });
on('geoDenied', function(){ toast('手機沒有給 App 位置權限，網站拿不到位置。可以到手機的「設定 → 應用程式 → Terra 瀏覽器 → 權限 → 位置」開啟', true); });
on('geoOff', function(){ toast('手機的定位沒有開，網站可能拿不到位置', true, ['開啟定位', function(){ NAT.call('geoSettings'); }]); });
function openGeoSites(){
  var list = h('div'), s = openSheet({title: '網站定位', icon: 'pin', body: list, buzz: true});
  function draw(){
    var o = {}; try{ o = JSON.parse(NAT.call('geoList') || '{}'); }catch(e){}
    list.textContent = '';
    var ks = Object.keys(o).sort();
    list.appendChild(h('div', {class: 'sub', style: {margin: '0 2px 10px'}, text: NAT.call('geoPerm') ? '手機已允許 App 使用位置。' : '手機還沒允許 App 使用位置，第一次有網站要用時會問你。'}));
    if(!ks.length){ list.appendChild(h('div', {class: 'empty', text: '還沒有記住任何網站'})); return; }
    ks.forEach(function(k){
      list.appendChild(h('div', {class: 'setRow'}, h('span', {class: 'ic', html: icon(o[k] === 'allow' ? 'pin' : 'x')}),
        h('div', {class: 'grow'}, h('b', {text: geoHost(k)}), h('div', {class: 'sub', text: o[k] === 'allow' ? '允許' : '不允許'})),
        h('button', {class: 'btn sm', text: '移除', onclick: function(){ NAT.call('geoForget', k); toast('已移除，下次會再問你'); draw(); }})));
    });
    list.appendChild(h('button', {class: 'btn', style: {width: '100%', marginTop: '10px'}, text: '全部清除', onclick: function(){ NAT.call('geoForget', ''); toast('已清除，之後每個網站都會再問你'); draw(); }}));
    paintIcons(list);
  }
  draw();
}
setTimeout(function(){ if(isApp && NAT.has('geoOn')) NAT.call('geoOn', CFG.geo !== false); }, 1500);
