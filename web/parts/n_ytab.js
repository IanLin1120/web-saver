/* ============================================================
   YouTube 分頁：獨立的 YouTube 瀏覽器（固定手機版），沒有廣告、背景播放、
   Morphe 風格手勢播放器（頁面腳本 yt.js），右上角一鍵下載（Snaptube 風格下載面板）
   ============================================================ */
var YTB = {url: '', title: '', back: false, progress: 100, started: false, fs: false};
var YT_HOME = 'https://m.youtube.com/';
var YT_MUSIC = 'https://music.youtube.com/';
/* YouTube ⇄ YouTube Music：同一個分頁切換，各自記住上次看到的頁面 */
YTB.last = lsGet('ws.ytLast', {yt: '', music: ''});
if(/\/watch/.test(YTB.last.music || '')){ YTB.last.music = YT_MUSIC; lsSet('ws.ytLast', YTB.last); }
function ytIsMusic(u){ return /^https?:\/\/music\.youtube\.com/i.test(u || ''); }
function ytModeUi(){
  var mu = YTB.modeMusic != null ? YTB.modeMusic : ytIsMusic(YTB.url);
  var b = $('ytModeB'); if(!b) return;
  b.classList.toggle('music', !!mu && !YTB.fav);
  b.classList.toggle('favm', !!YTB.fav);
  b.title = YTB.fav ? '目前是收藏，點 ▶ 或 ♪ 回到 YouTube／YouTube Music' : mu ? '目前是 YouTube Music' : '目前是 YouTube';
}

function ytSyncLayout(){
  if(!isApp) return;
  /* 換分頁時畫面有 6px 的滑入動畫：扣掉動畫位移，量到的才是最後的位置（之前會偏下、蓋到下方分頁列） */
  var vo = $('v-yt').getBoundingClientRect().top;
  var tb = $('ytTop').getBoundingClientRect();
  if(tb.height) document.documentElement.style.setProperty('--ytTop', Math.round((tb.bottom - vo) / uiZoom() + 6) + 'px');
  requestAnimationFrame(function(){
    var off = $('v-yt').getBoundingClientRect().top, a = $('ytArea').getBoundingClientRect();
    NAT.call('ytRect', a.top - off, Math.max(0, innerHeight - (a.bottom - off)), a.left, Math.max(0, innerWidth - a.right));
    ytUpdateVisible();
  });
}
function ytUpdateVisible(){
  if(!isApp) return;
  var on = curView === 'yt' && YTB.started && !Viewer.isOpen() && !YTB.fav;
  NAT.call('ytShow', on);
}
function ytEnsure(url){
  if(!isApp){ renderYtStart(); return; }
  if(!YTB.started || url){ YTB.started = true; NAT.call('ytLoad', url || YT_HOME); YTB.progress = 5; renderYt(); }
  ytUpdateVisible();
  ytSyncLayout();
}
function ytOpen(url){
  if(curView !== 'yt') showView('yt');
  if(url) YTB.modeMusic = ytIsMusic(url);
  ytEnsure(url || YT_HOME);
  ytModeUi();
}
/* 首頁的觀看視窗正在看的影片（網址列還是首頁） */
on('ytFrame', function(d){
  if(typeof d === 'string') try{ d = JSON.parse(d); }catch(e){ d = {}; }
  var prev = YTB.frame;
  YTB.frame = d && (d.id || d.s) ? d : null;
  if(YTB.frame && YTB.frame.title) YTB.title = YTB.frame.title;
  /* 觀看視窗看的影片也記到瀏覽紀錄 */
  var f = YTB.frame;
  if(f && f.id && typeof Hist !== 'undefined'){
    var u = 'https://m.youtube.com/watch?v=' + f.id;
    if(!prev || prev.id !== f.id) Hist.add(u, f.title || '', 'yt');
    else if(f.title && f.title !== prev.title) Hist.title(u, f.title);
  }
  renderYt();
});
/* 觀看視窗診斷資訊 */
on('ytDiag', function(t){
  if(typeof t !== 'string') t = String(t || '');
  if(t[0] === '"') try{ t = JSON.parse(t); }catch(e){}
  var pre = h('pre', {style: {whiteSpace: 'pre-wrap', wordBreak: 'break-all', fontSize: '12px', margin: 0, userSelect: 'text'}, text: t});
  openSheet({title: 'YouTube 觀看視窗診斷', icon: 'info', body: h('div', {class: 'card glass', style: {padding: '10px 12px'}}, pre),
    foot: h('div', {class: 'btn-row'}, h('button', {class: 'btn pri', text: '複製', onclick: function(){ copyText(t); }}))});
});
function ytCurId(){
  var id = YT.idOf(YTB.url); if(id) return id;
  if(YTB.frame && YTB.frame.id && !ytIsMusic(YTB.url)) return YTB.frame.id;
  /* YouTube Music 播放器縮小後網址就沒有影片 ID：改用正在播放的歌（懸浮下載按鈕才不會消失） */
  if(ytIsMusic(YTB.url) && typeof YTMU !== 'undefined' && YTMU.active()) return YTMU.st.vid || '';
  return '';
}
function renderYt(){
  var id = ytCurId(), mu = ytIsMusic(YTB.url);
  $('ytBack').disabled = !YTB.back;
  if(mu) $('ytT').textContent = id && YTB.title ? YTB.title.replace(/ - YouTube Music$/, '') : 'YouTube Music';
  else $('ytT').textContent = id ? (YTB.title || 'YouTube').replace(/ - YouTube$/, '') : 'YouTube';
  ytModeUi();
  var bar = $('ytBar'), loading = YTB.progress < 100;
  bar.classList.toggle('on', loading); bar.firstChild.style.width = (loading ? Math.max(8, YTB.progress) : 100) + '%';
  $('ytReload').innerHTML = icon(loading ? 'stop' : 'reload');
  $('ytStart').classList.toggle('gone', isApp && YTB.started && !!YTB.url && YTB.progress >= 60);
}
function renderYtStart(){
  var st = $('ytStart'); st.textContent = '';
  if(isApp){
    st.appendChild(h('div', {class: 'ringBox'}, h('div', {class: 'spin'}), h('div', {class: 'sub', text: '正在開啟 YouTube…'})));
    return;
  }
  st.appendChild(h('div', {class: 'empty', html: '<div class="big">▶</div><b>YouTube 分頁需要 APK 版</b><br><span class="sub">網頁版受瀏覽器限制，無法嵌入 YouTube 網站。<br>APK 版提供：沒有廣告、背景播放、子母畫面、手勢播放器、SponsorBlock、一鍵下載影片與音樂。</span>'}));
  st.appendChild(h('div', {class: 'btn-row', style: {justifyContent: 'center'}}, h('button', {class: 'btn pri', html: icon('open', 'sm') + '在新分頁開啟 YouTube', onclick: function(){ openExternal(YT_HOME); }})));
  paintIcons(st);
}
on('ytbr', function(d){
  if(!d) return;
  var changed = d.url !== YTB.url;
  YTB.url = d.url || ''; YTB.title = d.title || ''; YTB.back = d.back; YTB.progress = d.progress; YTB.fs = !!d.fs;
  if(/^https?:\/\/[\w.]*youtube\.com/i.test(YTB.url)){
    var isMu = ytIsMusic(YTB.url);
    /* 剛按切換的幾秒內，舊頁面送來的狀態不能把按鈕切回去（之前會紅粉來回閃） */
    if(YTB.modeHold && Date.now() - YTB.modeHold < 4000 && isMu !== YTB.modeMusic){ renderYt(); return; }
    YTB.modeHold = 0; YTB.modeMusic = isMu;
    /* YouTube Music 不記播放頁（/watch）：下次打開從首頁開始，避免一打開就是播放頁、清單被藏起來 */
    var keepU = isMu && /\/watch/.test(YTB.url) ? (YTB.last.music && !/\/watch/.test(YTB.last.music) ? YTB.last.music : YT_MUSIC) : YTB.url;
    if(YTB.last[isMu ? 'music' : 'yt'] !== keepU){ YTB.last[isMu ? 'music' : 'yt'] = keepU; lsSet('ws.ytLast', YTB.last); }
  }
  if(changed && /^https?:/.test(YTB.url)) Hist.add(YTB.url, YTB.title, 'yt');
  else if(YTB.title && YTB.title !== YTB.lastTitle) Hist.title(YTB.url, YTB.title);
  YTB.lastTitle = YTB.title;
  renderYt(); fabSync();
});
/* 離開網頁（回首頁）或切換分頁時，清空懸浮按鈕上殘留的偵測結果 */
function fabClear(){ if(isApp) NAT.call('brMediaClear'); BR.mediaN = 0; fabSync(); }
on('view', function(e){
  if(e.prev === 'browse' && e.v !== 'browse') fabClear();
  if(e.v === 'yt'){ ytEnsure(); if(!YTB.started) renderYtStart(); }
  ytSyncLayout(); ytUpdateVisible(); fabSync.k = null; fabSync();
  clearTimeout(ytSyncLayout.v); ytSyncLayout.v = setTimeout(ytSyncLayout, 300);
  if(e.prev === 'yt' && e.v !== 'yt' && isApp) NAT.call('ytNav', 'fsOff');
});
on('layout', ytSyncLayout);
window.addEventListener('resize', function(){ clearTimeout(ytSyncLayout.t); ytSyncLayout.t = setTimeout(ytSyncLayout, 60); });
$('ytBack').addEventListener('click', function(){ NAT.call('ytNav', 'back'); });
$('ytHomeB').addEventListener('click', function(){ ytEnsure(ytIsMusic(YTB.url) ? YT_MUSIC : YT_HOME); });
$('ytReload').addEventListener('click', function(){ NAT.call('ytNav', YTB.progress < 100 ? 'stop' : 'reload'); });
$('ytModeB').addEventListener('click', function(e){
  /* 三段切換：YouTube／YouTube Music／收藏；點按鈕空白處＝在 YouTube 和 Music 之間切換 */
  var seg = e.target.closest && e.target.closest('[data-m]'), m = seg ? seg.getAttribute('data-m') : '';
  /* 三區切換的震動一樣大 */
  buzz(26);
  if(m === 'fav'){ if(YTB.fav) return; YTB.fav = true; ytModeUi(); favShow(); return; }
  var wasFav = !!YTB.fav;
  var curMu = YTB.modeMusic != null ? YTB.modeMusic : ytIsMusic(YTB.url);
  var toMusic = m ? m === 'mu' : !curMu;
  if(wasFav){ YTB.fav = false; favShow(); if(toMusic === curMu){ ytModeUi(); ytEnsure(); return; } }
  else if(m && toMusic === curMu) return;
  YTB.modeMusic = toMusic; YTB.modeHold = Date.now(); ytModeUi();
  var url = toMusic ? (YTB.last.music || YT_MUSIC) : (YTB.last.yt || YT_HOME);
  /* APK：YouTube 與 YouTube Music 各用一個瀏覽器，切換只是換顯示，不重新載入 */
  /* 剛才在背景用 YouTube 讀過下載資訊（停在那部影片）：切到 YouTube 時回首頁 */
  var home = !toMusic && YTB.bgUsed; if(!toMusic) YTB.bgUsed = false;
  if(home) url = YT_HOME;
  if(isApp && NAT.has('ytSwitch')){ YTB.started = true; NAT.call('ytSwitch', toMusic, url); if(home) NAT.call('ytLoad', YT_HOME); ytUpdateVisible(); }
  else ytEnsure(url);
});
$('ytMore').addEventListener('click', function(){
  var id = ytCurId();
  menu('YouTube', [
    ytIsMusic(YTB.url) ? ['info', 'YouTube Music 診斷資訊', function(){ if(isApp && NAT.has('muCmd')) NAT.call('muCmd', 'diag', ''); }, false, '有問題時截圖傳給 Claude（v' + APP_VERSION + '）'] : null,
    ['download', '下載這部影片', function(){ if(id) openYt(id); else toast('先打開一部影片', true); }, false, id ? '' : '目前不在影片頁'],
    ['sparkle', 'AI 摘要這部影片', function(){ if(id){ NAT.call('ytNav', 'pause'); aiChoose(id, YTB.title || ''); } else showView('ai'); }, false, id ? '摘要、章節、針對影片提問' : '目前不在影片頁'],
    NAT.has('lsnFloat') ? ['listen', NAT.call('lsnFloatOn') ? '關閉懸浮聽歌' : '懸浮聽歌（在其他 App 上用）', function(){ lsnFloatToggle(); }, false, '浮在其他 App 上的 ♫ 按鈕，點一下就辨識手機正在播的歌；長按按鈕關閉'] : null,
    ['gear', 'YouTube 播放器設定', function(){ openYtSettings(); }, false, '去廣告、背景播放、手勢、SponsorBlock、畫質…'],
    ['open', '開啟應用程式設定', function(){ openYtAppSettings(); }, false, (YT_APP.yt || YT_APP.music) ? '已指定：' + [YT_APP.yt && YT_APP.yt.label, YT_APP.music && YT_APP.music.label].filter(Boolean).join('、') : '「開啟應用程式」要用哪個 App'],
    ['search', '貼上 YouTube 網址', async function(){
      var t = '';
      try{ t = (await navigator.clipboard.readText() || '').trim(); }catch(e){}
      if(!YT.idOf(t)) t = await promptDlg('貼上 YouTube 網址', t, 'https://youtu.be/…');
      if(t && YT.idOf(t)) ytOpen('https://m.youtube.com/watch?v=' + YT.idOf(t)); else if(t) toast('這不是 YouTube 影片網址', true);
    }],
    ['copy', '複製網址', function(){ copyText(YTB.url || YT_HOME); }],
    ['globe', '在「瀏覽」分頁開啟', function(){ if(YTB.url) navigate(YTB.url); }],
    ['history', '瀏覽記錄', function(){ openHistory('yt'); }]
  ]);
});
on('ytOpen', function(u){ ytOpen(String(u)); });

/* ---------- YouTube 網頁上的「開啟應用程式」：選要用哪個 App 開（可以記住，之後在設定裡修改） ---------- */
var YT_APP = lsGet('ws.ytApp', {});   /* {yt: {pkg, label}, music: {pkg, label}} */
var YT_KIND = {yt: 'YouTube', music: 'YouTube Music'};
on('ytOpenApp', function(d){
  if(typeof d === 'string') d = {url: d};
  d = d || {};
  var kind = d.music ? 'music' : 'yt', url = d.url || (kind === 'music' ? YT_MUSIC : YT_HOME), sv = YT_APP[kind];
  if(sv && sv.pkg){
    if(NAT.call('openWith', sv.pkg, url)){ toast('用「' + sv.label + '」開啟', false, ['換 App', function(){ pickYtApp(kind, url); }]); return; }
    toast('「' + sv.label + '」好像已經移除了，請重新選擇', true);
    delete YT_APP[kind]; lsSet('ws.ytApp', YT_APP);
  }
  pickYtApp(kind, url);
});
/* url 為空：只是在設定裡指定，不馬上開啟 */
function pickYtApp(kind, url){
  if(!isApp || !NAT.has('viewApps')){ toast('需要 APK 版', true); return; }
  var probe = url || (kind === 'music' ? 'https://music.youtube.com/watch?v=dQw4w9WgXcQ' : 'https://m.youtube.com/watch?v=dQw4w9WgXcQ');
  var apps = []; try{ apps = JSON.parse(NAT.call('viewApps', probe) || '[]'); }catch(e){}
  var sv = YT_APP[kind] || {}, body = h('div'), remember = !!sv.pkg || !url;
  var q = h('input', {type: 'search', placeholder: '搜尋 App…', style: {width: '100%', marginBottom: '8px'}});
  var chk = h('input', {type: 'checkbox', checked: remember, onchange: function(){ remember = this.checked; }});
  var listBox = h('div');
  var s = openSheet({title: '用哪個 App 開啟 ' + YT_KIND[kind] + '？', icon: 'open', body: body, tall: true,
    foot: url ? h('label', {class: 'opt', style: {margin: 0, flex: 1}}, chk, h('div', {class: 'grow'}, h('b', {text: '記住我的選擇'}), h('div', {class: 'sub', text: '之後直接開，不再詢問（可在「⋯ → 開啟應用程式設定」修改）'}))) : null});
  function row(a){
    var cur = sv.pkg === a.pkg;
    return h('div', {class: 'setRow', onclick: function(){
      if(remember || !url){ YT_APP[kind] = {pkg: a.pkg, label: a.label}; lsSet('ws.ytApp', YT_APP); }
      s.close();
      if(url){ if(!NAT.call('openWith', a.pkg, url)) toast('無法用「' + a.label + '」開啟', true); }
      else toast('之後「開啟應用程式」會用「' + a.label + '」');
    }},
      a.icon ? h('img', {src: a.icon, style: {width: '38px', height: '38px', borderRadius: '10px', flex: 'none'}}) : h('span', {class: 'ic', html: icon('open')}),
      h('div', {class: 'grow', style: {minWidth: 0}}, h('b', {class: 'ell', style: {display: 'block'}, text: a.label}), h('div', {class: 'sub ell', text: cur ? '✓ 目前指定' : a.pkg})),
      h('span', {class: 'chev', text: '›'}));
  }
  function draw(){
    var t = q.value.trim().toLowerCase();
    var L = apps.filter(function(a){ return !t || (a.label + ' ' + a.pkg).toLowerCase().indexOf(t) >= 0; });
    var yt = L.filter(function(a){ return /youtube|morphe|revanced|vanced|music/i.test(a.label + a.pkg); });
    var view = L.filter(function(a){ return a.view && yt.indexOf(a) < 0; });
    var rest = L.filter(function(a){ return !a.view && yt.indexOf(a) < 0; }).sort(function(x, y){ return x.label.localeCompare(y.label, 'zh-Hant'); });
    listBox.textContent = '';
    if(yt.length){ listBox.appendChild(h('div', {class: 'ydSect', text: 'YouTube 相關'})); yt.forEach(function(a){ listBox.appendChild(row(a)); }); }
    if(view.length){ listBox.appendChild(h('div', {class: 'ydSect', text: '可以開這個網址'})); view.forEach(function(a){ listBox.appendChild(row(a)); }); }
    if(rest.length){ listBox.appendChild(h('div', {class: 'ydSect', text: '其他 App（直接打開 App）'})); rest.forEach(function(a){ listBox.appendChild(row(a)); }); }
    if(!L.length) listBox.appendChild(h('div', {class: 'empty', text: '找不到 App'}));
    paintIcons(listBox);
  }
  q.addEventListener('input', draw);
  body.appendChild(q);
  if(sv.pkg) body.appendChild(h('div', {class: 'btn-row', style: {marginBottom: '6px'}}, h('button', {class: 'btn sm ghost', html: icon('x', 'sm') + '取消記住（下次再問）', onclick: function(){ delete YT_APP[kind]; lsSet('ws.ytApp', YT_APP); s.close(); toast('已取消，下次會再詢問'); }})));
  body.appendChild(listBox);
  draw();
}
function openYtAppSettings(){
  var body = h('div');
  var s = openSheet({title: '開啟應用程式', icon: 'open', body: body});
  function draw(){
    body.textContent = '';
    body.appendChild(h('div', {class: 'sub', style: {lineHeight: '1.7', marginBottom: '10px'}, text: 'YouTube／YouTube Music 網頁上的「開啟應用程式」按鈕要用哪個 App 開。沒有指定時，每次都會詢問。'}));
    ['yt', 'music'].forEach(function(k){
      var sv = YT_APP[k];
      body.appendChild(h('div', {class: 'setRow', onclick: function(){ s.close(); pickYtApp(k, ''); }},
        h('span', {class: 'ic', html: icon(k === 'music' ? 'audio' : 'ytplay')}),
        h('div', {class: 'grow'}, h('b', {text: YT_KIND[k]}), h('div', {class: 'sub', text: sv ? '用「' + sv.label + '」開啟' : '每次詢問'})),
        sv ? h('button', {class: 'btn sm ghost', text: '每次詢問', onclick: function(e){ e.stopPropagation(); delete YT_APP[k]; lsSet('ws.ytApp', YT_APP); draw(); }}) : h('span', {class: 'chev', text: '›'})));
    });
    paintIcons(body);
  }
  draw();
}

/* 手機轉橫向時自動全螢幕播放，轉回直向自動離開（像 YouTube App） */
var YT_AUTOFS = false;
function ytOrient(){
  if(!isApp) return;
  var land = innerWidth > innerHeight * 1.1;
  if(land && curView === 'yt' && ytCurId() && !YTB.fs && !Sheets.stack.length){ YT_AUTOFS = true; NAT.call('ytNav', 'fsOn'); }
  else if(!land && YTB.fs && YT_AUTOFS){ YT_AUTOFS = false; NAT.call('ytNav', 'fsOff'); }
  if(!YTB.fs && !land) YT_AUTOFS = false;
}
window.addEventListener('resize', function(){ clearTimeout(ytOrient.t); ytOrient.t = setTimeout(ytOrient, 250); });

/* ---------- 從其他 App 分享進來 ---------- */
/* 「用Terra 瀏覽器下載」：YouTube 連結 → 在 YouTube 分頁打開並直接跳出下載面板；其他網址 → 打開並偵測媒體 */
on('shareDl', function(u){
  u = String(u || '');
  var id = YT.idOf(u);
  if(id){ ytOpen('https://m.youtube.com/watch?v=' + id); openYt(id); return; }
  /* 從 IG、FB、Threads 等 App 分享進來：讓你選用內建下載還是交給其他 App 下載 */
  if(curView !== 'browse') showView('browse');
  postDlSheet(u, '', 'app');
});
/* ---------- 分享進來的貼文（IG、FB、Threads、TikTok、X…）：選擇怎麼下載 ---------- */
on('pageShare', function(d){
  if(!d || !d.url) return;
  if(d.via !== 'share' && CFG.shareAsk === false) return;
  postDlSheet(d.url, d.title || '', d.via || 'copy');
});
function postDlInternal(url){
  var same = BR.url && BR.url.split(/[?#]/)[0].replace(/\/$/, '') === url.split(/[?#]/)[0].replace(/\/$/, '');
  if(same){ openMedia(true); return; }
  navigate(url);
  toast('打開貼文中，載入後會自動偵測圖片和影片…');
  var t0 = Date.now(), seenLoad = false;
  var iv = setInterval(function(){
    if(BR.progress < 100) seenLoad = true;
    var ok = seenLoad && BR.progress >= 100 && BR.url && !BR.home;
    if(ok || Date.now() - t0 > 15000){ clearInterval(iv); setTimeout(function(){ openMedia(true); }, ok ? 2200 : 0); }
  }, 400);
}
function postDlSheet(url, title, via){
  var host = hostOf(url).replace(/^(www|m)\./, '');
  var body = h('div');
  var s = openSheet({title: '下載這則貼文', icon: 'download', body: body, buzz: true});
  body.appendChild(h('div', {class: 'card glass', style: {padding: '10px 12px', marginBottom: '12px'}},
    h('b', {class: 'ell', style: {display: 'block'}, text: title || host}),
    h('div', {class: 'sub', style: {wordBreak: 'break-all', fontSize: '12px', marginTop: '2px'}, text: url})));
  body.appendChild(h('div', {class: 'setRow', onclick: function(){ s.close(); postDlInternal(url); }},
    h('span', {class: 'ic', html: icon('download')}),
    h('div', {class: 'grow'}, h('b', {text: '用 App 內建下載'}), h('div', {class: 'sub', text: '打開這則貼文，偵測裡面的圖片和影片讓你挑選（畫質、格式、檔名都能選）'})),
    h('span', {class: 'chev', text: '›'})));
  var ho = handOffButtons(url, function(){ s.close(); });
  if(ho) body.appendChild(h('div', {style: {marginTop: '8px'}}, ho));
  var foot = h('div', {class: 'btn-row', style: {marginTop: '12px'}},
    h('button', {class: 'btn', html: icon('copy', 'sm') + (via === 'copy' ? '已複製連結' : '複製連結'), onclick: function(){ copyText(url); s.close(); }}),
    isApp ? h('button', {class: 'btn', html: icon('share', 'sm') + '分享到其他 App', onclick: function(){ s.close(); NAT.call('share', title || '', url); }}) : null);
  body.appendChild(foot);
  if(via === 'copy'){
    var ask = h('input', {type: 'checkbox', checked: CFG.shareAsk === false, onchange: function(){ setCfg('shareAsk', !this.checked); }});
    body.appendChild(h('label', {class: 'opt', style: {marginTop: '8px'}}, ask, h('div', {class: 'grow'}, h('b', {text: '複製連結時不要再詢問'}), h('div', {class: 'sub', text: '之後按網站的「分享」鈕還是會詢問；也可以到設定重新打開'}))));
  }
  paintIcons(body);
}

/* ---------- 懸浮下載按鈕（浮在所有畫面與彈出視窗上，可拖曳） ---------- */
var FAB = {popup: false};
function fabSync(){
  if(!isApp) return;
  var on = false, label = '';
  if(CFG.fab && !SREC.on){
    /* YouTube／YouTube Music 分頁不放懸浮按鈕：播放器、Shorts 上方、音樂播放面板各有自己的下載按鈕 */
    if(curView === 'yt') on = false;
    else if(curView === 'browse'){ on = (!BR.home && BR.loaded && !!BR.url && !/^(about|data):/.test(BR.url)) || document.body.classList.contains('brFull'); label = on && BR.mediaN ? String(BR.mediaN > 99 ? '99+' : BR.mediaN) : ''; }
  }
  /* 狀態沒變就不呼叫原生（YouTube Music 換歌、播放時事件很多） */
  var k = on + '|' + label; if(fabSync.k === k) return; fabSync.k = k;
  NAT.call('fab', on, label);
}
on('br', fabSync); on('mediaCount', fabSync); on('cfg', function(p){ if(p === 'fab') fabSync(); });
on('popup', function(d){ FAB.popup = !!(d && d.open); fabSync(); });
on('fab', function(where){
  var busy = Tasks.list().length;
  if(where === 'yt' || curView === 'yt'){ var id = ytCurId(); if(id && !busy){ openYt(id); return; } if(busy){ openFabMenu(id); return; } }
  if(curView !== 'browse'){ if(busy){ openFabMenu(); return; } showView('browse'); }
  if(document.body.classList.contains('brFull')){ openFabMenu(); return; }
  if(YT.idOf(BR.url)){ openYt(YT.idOf(BR.url)); return; }
  openFabMenu();
});
/* 懸浮按鈕的選單：所有進行中的工作（可各自取消）＋下載影片、擷取網頁 */
function openFabMenu(ytId){
  var body = h('div'), tasks = h('div');
  function drawTasks(){
    tasks.textContent = '';
    var L = Tasks.list();
    if(!L.length) return;
    tasks.appendChild(h('div', {class: 'ydSect', text: '進行中（' + L.length + '）'}));
    L.forEach(function(x){
      tasks.appendChild(h('div', {class: 'card glass', style: {padding: '10px 12px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '12px'}},
        x.pct == null || x.pct < 0 ? h('div', {class: 'spin'}) : h('span', {html: ring(x.pct)}),
        h('div', {class: 'grow', style: {minWidth: 0}}, h('b', {class: 'ell', style: {display: 'block'}, text: x.title}), h('div', {class: 'sub ell', text: x.sub || ''})),
        x.cancel ? h('button', {class: 'btn sm ghost', text: '取消', onclick: function(){ x.cancel(); toast('正在取消…'); }}) : null));
    });
  }
  drawTasks();
  on('tasks', drawTasks);
  var off = function(){ BUS.tasks = (BUS.tasks || []).filter(function(f){ return f !== drawTasks; }); };
  body.appendChild(tasks);
  function big(ic, color, title, sub, fn, dis){
    body.appendChild(h('button', {class: 'fabBig', disabled: !!dis, onclick: function(){ s.close(); setTimeout(fn, 80); }},
      h('span', {class: 'oi', style: {background: color}, html: icon(ic)}), h('div', {class: 'grow'}, h('b', {text: title}), h('div', {class: 'sub', text: sub}))));
  }
  var page = curView === 'browse' && !BR.home && BR.loaded;
  if(document.body.classList.contains('brFull')) big('shrink', 'var(--ink-2, #6b5a48)', '離開滿版瀏覽', '回到一般版面（顯示網址列與下方分頁）', function(){ setBrFull(false); });
  if(ytId) big('download', 'var(--c-video)', '下載這部 YouTube 影片', '影片、音樂、字幕', function(){ openYt(ytId); });
  if(curView === 'browse'){
    big('film', 'var(--c-video)', '下載這個網頁的影片', BR.mediaN ? '偵測到 ' + BR.mediaN + ' 個媒體・正在播放的影片會排在最前面' : '先播放網頁裡的影片，比較容易抓到', function(){ openMedia(); }, !page);
    big('download', 'var(--accent)', '擷取網頁', '存成離線 HTML／PDF（可選無縫圖片 PDF）', function(){ openCapture(); }, !page);
    big('scissors', 'var(--olive)', '手動清理', '點選要移除的區塊（廣告、浮動視窗）', function(){ $('bZap').click(); }, !page);
  }
  body.appendChild(h('div', {class: 'sub', style: {fontSize: '12px', margin: '6px 2px 0'}, text: '同時下載數：' + (isApp && NAT.has('dlMaxGet') ? NAT.call('dlMaxGet') : 3) + ' 個（在「設定 → 下載」調整）'}));
  var s = openSheet({title: Tasks.list().length && curView !== 'browse' ? '進行中的工作' : '下載與擷取', icon: 'download', body: body, buzz: true, onClose: function(){ if(off) off(); }});
}

/* ---------- 交給外部下載 App（Snaptube、Quetta、影片下載工具…），下載完自動搬回檔案庫並刪掉原檔 ---------- */
function watchDirs(){ try{ return isApp && NAT.has('watchDirs') ? JSON.parse(NAT.call('watchDirs') || '[]') : []; }catch(e){ return []; } }
var SHARE_APPS = null;
function shareApps(){ if(!SHARE_APPS){ try{ SHARE_APPS = JSON.parse(NAT.call('shareApps') || '[]'); }catch(e){ SHARE_APPS = []; } } return SHARE_APPS; }
/* 剛裝好 Snaptube 等 App 回來：清掉快取重新讀取已安裝的 App，畫面上的按鈕跟著更新 */
function shareAppsReset(){ SHARE_APPS = null; fire('shareApps'); }
on('resume', shareAppsReset);
document.addEventListener('visibilitychange', function(){ if(!document.hidden) shareAppsReset(); });
var DL_APPS = [['com.snaptube.premium', 'Snaptube'], ['com.snaptube.premium.lite', 'Snaptube'], ['com.quetta.browser', 'Quetta']];
function appDir(pkg){ return watchDirs().filter(function(d){ return d.pkg === pkg; })[0] || null; }
/* 下載面板上的「交給 App」按鈕：已設定資料夾的 App、已安裝的常見下載工具各自一顆，最後是「其他 App…」 */
function handOffButtons(url, before){
  if(!isApp || !NAT.has('shareApps')) return null;
  var row = h('div', {class: 'hoRow'});
  function fill(){
    var apps = shareApps(), list = [], seen = {};
    row.textContent = '';
    watchDirs().forEach(function(d){ if(d.pkg && !seen[d.pkg]){ var a = apps.filter(function(x){ return x.pkg === d.pkg; })[0]; if(a){ seen[d.pkg] = 1; list.push(a); } } });
    DL_APPS.forEach(function(k){
      var a = apps.filter(function(x){ return x.pkg === k[0] || x.label === k[1]; })[0];
      /* 有裝但沒出現在分享清單（舊版 Android 的套件可見性）：仍然提供按鈕 */
      if(!a && NAT.has('pkgInstalled') && NAT.call('pkgInstalled', k[0])) a = {pkg: k[0], label: k[1], icon: ''};
      if(a && !seen[a.pkg]){ seen[a.pkg] = 1; list.push(a); }
    });
    list.forEach(function(a){
      row.appendChild(h('button', {class: 'hoBtn', onclick: function(){ if(before) before(); handOff(url, a.pkg, a.label); }},
        a.icon ? h('img', {src: a.icon, alt: ''}) : h('span', {html: icon('download')}), h('span', {class: 'ell', text: a.label})));
    });
    /* 沒裝 Snaptube：提供 Snaptube 官方放在 OneDrive 的安裝檔連結 */
    var SNAPTUBE_DL = 'https://1drv.ms/u/c/bbba28619ef92f91/IQBFJF1V6wAhR6rHaAh_t_npAdQPGLvLd9SI3AagEVw1qC0';
    if(!list.some(function(a){ return /snaptube/i.test(a.pkg + ' ' + a.label); }))
      row.appendChild(h('button', {class: 'hoBtn', onclick: function(){
        dialog('還沒安裝 Snaptube', '要用 Snaptube 下載，請先下載安裝 Snaptube（Google Play 沒有上架）。下載完打開安裝檔，Android 會詢問是否允許安裝未知來源的 App，選允許。<br><br>裝好後回來，這裡就會自動換成 Snaptube 按鈕。', [['下載 Snaptube', function(){ openExternal(SNAPTUBE_DL); }], ['取消', null, '']]);
      }}, h('span', {class: 'more', html: icon('download')}), h('span', {class: 'ell', text: '取得 Snaptube'})));
    row.appendChild(h('button', {class: 'hoBtn', onclick: function(){ if(before) before(); pickShareApp(url); }}, h('span', {class: 'more', html: icon('more')}), h('span', {text: '其他 App…'})));
  }
  fill();
  var live = function(){ if(row.isConnected) fill(); else BUS.shareApps = (BUS.shareApps || []).filter(function(f){ return f !== live; }); };
  on('shareApps', live);
  return h('div', null, h('div', {class: 'ydSect', text: '交給其他 App 下載（下載完自動搬回、刪除原檔）'}), row);
}
function pickShareApp(url, then){
  var apps = shareApps(), body = h('div');
  var s = openSheet({title: '交給哪個 App？', icon: 'share', body: body, tall: true});
  apps.forEach(function(a){
    var d = appDir(a.pkg);
    body.appendChild(h('div', {class: 'setRow', onclick: function(){ s.close(); if(then) then(a); else handOff(url, a.pkg, a.label); }},
      a.icon ? h('img', {src: a.icon, style: {width: '36px', height: '36px', borderRadius: '9px', flex: 'none'}}) : h('span', {class: 'ic', html: icon('download')}),
      h('div', {class: 'grow'}, h('b', {text: a.label}), h('div', {class: 'sub ell', text: d ? '下載資料夾：' + d.name : a.pkg})), h('span', {class: 'chev', text: '›'})));
  });
  if(!apps.length) body.appendChild(h('div', {class: 'empty', text: '找不到可以接收網址的 App'}));
}
function handOff(url, pkg, label){
  if(!isApp || !NAT.has('shareDl')){ toast('需要 APK 版', true); return; }
  label = label || pkg;
  function go(){ if(!NAT.call('sendTo', pkg, url)) toast('沒有安裝 ' + label, true); }
  if(!appDir(pkg)){
    dialog('設定「' + esc(label) + '」的下載資料夾', '要讓 ' + esc(label) + ' 下載完的影片自動回到這裡，請選一次它存放下載檔案的資料夾（每個 App 各設定一次）。<br><br>' +
      (/snaptube/i.test(pkg + label) ? '・Snaptube：內部儲存空間 → <b>snaptube</b> → <b>download</b><br>' : '・不知道在哪：打開 ' + esc(label) + ' 的設定，找「下載位置／儲存路徑」<br>') +
      '<br>之後 App 回到前景時會自動把下載完的影片、音樂、字幕搬進檔案庫，並刪掉原檔。',
      [['選擇資料夾', function(){ NAT.call('watchAddFor', pkg, label); waitEv('watchDirs', null, 120000).then(function(){ if(appDir(pkg)) go(); }); }], ['先不要，直接傳過去', go], ['取消', null, '']]);
    return;
  }
  go();
}
on('imported', function(d){
  var items = (d && d.items) || [];
  Lib.refresh(); flashLib();
  if(items.length){
    var vids = items.filter(function(x){ return !/\.(srt|vtt|ass)$/i.test(x.name); });
    toast('✓ 已從其他 App 搬回 ' + vids.length + ' 個檔案' + (items.length > vids.length ? '（含字幕 ' + (items.length - vids.length) + ' 個）' : ''), false,
      ['查看', function(){ if(vids.length === 1) Viewer.open(Lib.byId(vids[0].id) || vids[0]); else showView('lib'); }]);
  }
  if(d && d.err) toast('匯入時有問題：' + d.err.split('\n')[0], true);
});
function openWatchSettings(){
  var body = h('div');
  var s = openSheet({title: '其他 App 下載自動搬回', icon: 'download', body: body, tall: true});
  function draw(){
    body.textContent = '';
    body.appendChild(h('div', {class: 'sub', style: {lineHeight: '1.7', marginBottom: '10px'}, text: '每個下載 App 可以設定一個或好幾個下載資料夾（例如影片、音樂分開的資料夾都加進來）。用它們下載完的影片、音樂、字幕會自動搬進檔案庫（字幕接在影片上），搬完刪掉原檔。App 回到前景時會檢查，交給其他 App 下載後的 3 小時內也會每 15 秒檢查一次。'}));
    var apps = shareApps(), ds = watchDirs();
    if(!ds.length) body.appendChild(h('div', {class: 'empty', html: '還沒有設定任何 App'}));
    /* 依 App 分組：同一個 App 可以設定好幾個資料夾（例如 Snaptube 的影片、音樂分開存） */
    var groups = [], byPkg = {};
    ds.forEach(function(d){ var k = d.pkg || ''; if(!byPkg[k]){ byPkg[k] = {pkg: k, label: d.label, dirs: []}; groups.push(byPkg[k]); } byPkg[k].dirs.push(d); });
    groups.forEach(function(g){
      var a = apps.filter(function(x){ return x.pkg === g.pkg; })[0];
      var card = h('div', {class: 'card glass', style: {padding: '10px 12px', marginBottom: '10px'}});
      card.appendChild(h('div', {style: {display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px'}},
        a && a.icon ? h('img', {src: a.icon, style: {width: '34px', height: '34px', borderRadius: '9px', flex: 'none'}}) : h('span', {class: 'ic', html: icon('folder')}),
        h('b', {class: 'grow', text: g.label || (a && a.label) || '（不指定 App）'}),
        h('button', {class: 'btn sm', html: icon('plus', 'sm') + '加資料夾', onclick: function(){ NAT.call('watchAddFor', g.pkg, g.label || (a && a.label) || ''); }})));
      g.dirs.forEach(function(d){
        card.appendChild(h('div', {style: {display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 0', borderTop: '1px solid var(--line)'}},
          h('span', {html: icon('folder', 'sm')}), h('div', {class: 'grow sub ell', style: {minWidth: 0}, text: d.name}),
          h('button', {class: 'btn sm ghost', text: '移除', onclick: function(){ NAT.call('watchRemoveFor', d.uri, d.pkg || ''); }})));
      });
      body.appendChild(card);
    });
    var del = h('input', {type: 'checkbox', checked: NAT.call('importDelGet'), onchange: function(){ NAT.call('importDel', this.checked); }});
    body.appendChild(h('label', {class: 'opt'}, del, h('div', {class: 'grow'}, h('b', {text: '搬回後刪除原檔'}), h('div', {class: 'sub', text: '避免手機裡存兩份'}))));
    body.appendChild(h('div', {class: 'btn-row'},
      h('button', {class: 'btn pri', html: icon('plus', 'sm') + '新增 App', onclick: function(){ pickShareApp('', function(a){ NAT.call('watchAddFor', a.pkg, a.label); }); }}),
      h('button', {class: 'btn', html: icon('reload', 'sm') + '立即檢查', onclick: function(){ NAT.call('watchScan'); toast('檢查中…'); }})));
    paintIcons(body);
  }
  draw();
  on('watchDirs', function(){ if(!s.closed) draw(); });
}

/* 瀏覽分頁裡點到 YouTube 連結：不開新視窗、不播切換動畫，直接到 YouTube 分頁打開 */
on('brToYt', function(u){
  u = String(u || '');
  var id = ytIsMusic(u) ? '' : YT.idOf(u);
  var url = ytIsMusic(u) ? u : id ? 'https://m.youtube.com/watch?v=' + id + ((u.match(/[?&#]t=(\d+)/) || [])[1] ? '&t=' + u.match(/[?&#]t=(\d+)/)[1] + 's' : '') : u.replace(/^https?:\/\/(www\.)?youtube\.com/, 'https://m.youtube.com');
  var de = document.documentElement;
  de.classList.add('no-motion');
  showView('yt');
  YTB.modeMusic = ytIsMusic(url); ytModeUi();
  ytEnsure(url);
  setTimeout(function(){ de.classList.remove('no-motion'); }, 400);
});
