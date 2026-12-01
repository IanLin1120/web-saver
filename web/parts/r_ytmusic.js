/* ============================================================
   YouTube Music 播放介面：跟「離線音樂」同一套（下方小播放列＋正在播放面板＋同步歌詞）
   YouTube Music 網頁負責找歌、播放（沒有廣告）；播放控制、進度、佇列都在 App 介面，點擊立即反應。
   ============================================================ */
var YTMU = {st: null, t0: 0, sheet: null, queue: [], it: null, tmr: 0, own: lsGet('ws.ytmuOwn', true)};
function ytmuOn(){ return isApp && YTMU.own && NAT.has('muCmd'); }
YTMU.cmd = function(c, a){ if(isApp && NAT.has('muCmd')) NAT.call('muCmd', c, a == null ? '' : String(a)); };
/* 目前播放秒數：用最後一次回報的時間往前推算（不用一直問網頁，介面才順） */
YTMU.time = function(){
  var s = this.st; if(!s) return 0;
  var t = s.cur + (s.playing ? (Date.now() - this.t0) / 1000 : 0);
  return s.dur ? Math.min(t, s.dur) : t;
};
YTMU.syncTry = function(it, delay){
  if(it.__syncTried) return; 
  var n = 0;
  (function go(){
    setTimeout(function(){
      if(YTMU.it !== it || it.__syncTried) return;
      if(!it.dur && n++ < 6){ var s = YTMU.st; if(s && s.vid === it.vid && s.dur) it.dur = s.dur; else return go(); }
      it.__syncTried = true;
      Lyrics.auto(it, true).then(function(l){ if(l && Lyrics.isSynced(l) && YTMU.it === it){ CFG.lyr.ytView = CFG.lyr.ytView || 'lyrics'; YTMU.draw(true); } }).catch(function(){});
    }, delay);
  })();
};
YTMU.sysMeta = function(){
  if(!isApp || !NAT.has('mediaMeta')) return;
  var s = this.st;
  if(!this.active()){ if(!Music.queue.length) NAT.call('mediaMeta', '{}'); return; }
  var k = [s.vid, s.title, s.artist, s.art, s.dur, s.playing, Math.round(this.time() / 5)].join('|');
  if(k === this.metaK) return; this.metaK = k;
  NAT.call('mediaMeta', JSON.stringify({title: s.title, artist: s.artist || 'YouTube Music', art: s.art || '', dur: s.dur || 0, pos: this.time(), playing: !!s.playing}));
};
YTMU.active = function(){ var s = this.st; return !!(s && !s.off && s.title); };
/* 給歌詞用的「假檔案」：同一首歌（影片 ID）共用，歌詞存在快取 */
YTMU.item = function(){
  var s = this.st; if(!s || !s.vid) return null;
  if(this.it && this.it.vid === s.vid){ this.it.title = s.title; this.it.name = s.title; this.it.artist = s.artist; if(s.dur) this.it.dur = s.dur; return this.it; }
  var c = lsGet('ws.ytmLrc', {})[s.vid] || {};
  this.it = {ytm: true, vid: s.vid, id: 'ytm_' + s.vid, name: s.title, title: s.title, artist: s.artist, dur: s.dur, lrc: c.lrc || '', lrcSrc: c.src || '', lrcOff: !!c.off, lrcOffset: c.offset || 0};
  var it = this.it;
  /* 先拿 YouTube Music 自己的歌詞；同時找有時間軸的同步歌詞（找到就用同步的，歌詞會跟著捲動） */
  if(!it.lrc && !it.lrcOff) this.cmd('lyrics', s.vid);
  /* 沒有歌詞，或只有不會動的純文字歌詞（YouTube Music 內建的）：找有時間軸的同步歌詞來換，找到就會跟著唱到哪句移動 */
  if(!it.lrcOff && !Lyrics.isSynced(it.lrc || '') && (!it.lrc || /^YouTube Music/.test(it.lrcSrc || ''))) YTMU.syncTry(it, 1500);
  return it;
};

on('muState', function(d){
  if(typeof d === 'string') try{ d = JSON.parse(d); }catch(e){ return; }
  if(!d) return;
  if(d.lyrics){
    var L = d.lyrics, it = YTMU.it;
    if(it && it.vid === L.vid && L.text && !Lyrics.isSynced(it.lrc) && !it.lrcOff){ Lyrics.save(it, L.text, 'YouTube Music' + (L.src ? '：' + L.src.replace(/^(資料來源|Source)\s*[:：]\s*/i, '') : '')); YTMU.draw(true); }
    return;
  }
  if(d.fqIdx != null){ if(typeof favQState === 'function') favQState(d); return; }
  if(d.diag){ var ta = h('textarea', {readOnly: true, class: 'sel-text', style: {width: '100%', minHeight: '50vh', font: '11px/1.4 ui-monospace,monospace'}}); ta.value = d.diag;
    openSheet({title: 'YouTube Music 診斷資訊', icon: 'info', body: h('div', null, h('div', {class: 'sub', style: {marginBottom: '8px'}, text: '請截圖或按「複製」傳給 Claude'}), ta, h('div', {class: 'btn-row'}, h('button', {class: 'btn pri sm', html: icon('copy', 'sm') + '複製', onclick: function(){ copyText(d.diag); }}))), tall: true}); return; }
  /* 在 YouTube Music 點了一首歌：馬上打開播放面板（先用清單上的歌名、封面），等真的開始播再更新 */
  if(d.tap){
    if(!ytmuOn()) return;
    if(typeof FAVQ !== 'undefined' && FAVQ && Date.now() - (FAVQ.lock || 0) > 4000) favQClear();   /* 自己在 YouTube Music 點了別首：收藏的連續播放結束 */
    var base = YTMU.st || {};
    YTMU.st = Object.assign({}, base, {off: false, vid: base.vid || '', title: d.title || base.title || '載入中…', artist: d.artist || '', art: d.art || base.art || '', cur: 0, dur: 0, playing: true, pend: Date.now()});
    YTMU.t0 = Date.now();
    if((Music.queue || []).length) Music.stop();
    YTMU.mini();
    if(curView === 'yt' && !Sheets.stack.length) YTMU.openPlayer(); else YTMU.draw();
    return;
  }
  var prev = YTMU.st || {};
  /* 剛點歌還在載入：舊歌的回報不要蓋掉新歌的畫面 */
  if(prev.pend && Date.now() - prev.pend < 6000 && d.vid === prev.vid && !d.open && d.title !== prev.title){ if(d.queue) YTMU.queue = d.queue; return; }
  if(d.queue) YTMU.queue = d.queue;
  YTMU.st = d; YTMU.t0 = Date.now();
  if(typeof favQState === 'function') try{ favQState(d); }catch(e){}
  /* YouTube Music 開始播放：離線音樂整個關掉（不留兩個播放列） */
  if(d.playing && (Music.queue || []).length) Music.stop();
  var big = !prev.title || prev.vid !== d.vid || prev.playing !== d.playing || prev.off !== d.off || prev.like !== d.like || prev.repeat !== d.repeat || prev.shuffle !== d.shuffle || prev.art !== d.art || !!d.queue;
  YTMU.sysMeta();
  if(big){ YTMU.mini(); YTMU.draw(prev.like !== d.like || prev.repeat !== d.repeat || prev.shuffle !== d.shuffle); } else YTMU.progress();
  if(d.vid !== prev.vid && typeof fabSync === 'function'){ fabSync.k = null; fabSync(); }
});
/* 離線音樂開始播放：YouTube Music 暫停 */
Music.el.addEventListener('play', function(){ if(YTMU.active()) YTMU.stop(); });
/* 之前 YouTube Music 面板切到「封面」時會連帶改到離線音樂：恢復一次 */
if(!lsGet('ws.lyrMig1', false)){ CFG.lyr.view = 'lyrics'; saveCfg(); lsSet('ws.lyrMig1', true); }

/* 按下去立刻更新畫面（不等網頁回報），網頁回報後再校正 */
YTMU.toggle = function(){
  var s = this.st; if(!s) return;
  s.cur = this.time(); this.t0 = Date.now(); s.playing = !s.playing;
  this.cmd(s.playing ? 'play' : 'pause'); buzz(8);
  this.mini(); this.soft(); this.sysMeta();
};
YTMU.next = function(){ buzz(8); if(typeof favQGo === 'function' && favQGo(1)) return; this.cmd('next'); };
YTMU.prev = function(){ buzz(8); if(typeof favQGo === 'function' && (YTMU.time() < 4) && favQGo(-1)) return; this.cmd('prev'); };
/* 點播放畫面上的歌手名字：在 YouTube Music 打開這位歌手的頁面（沒有連結就用名字搜尋歌手） */
YTMU.openArtist = async function(s){
  var name = String(s.artist || '').split(/[、,&]| x | feat\.? /i)[0].trim(), id = '';
  var m = String(s.aurl || '').match(/(?:channel|browse)\/(UC[\w-]+)/); if(m) id = m[1];
  if(!id && name && isApp){
    try{
      var j = await ytmApi('search', {query: name});
      (function walk(n, d){ if(!n || typeof n !== 'object' || d > 16 || id) return; if(Array.isArray(n)){ n.forEach(function(x){ walk(x, d + 1); }); return; }
        var be = n.browseEndpoint; if(be && /^UC/.test(be.browseId || '')){ id = be.browseId; return; } Object.keys(n).forEach(function(k){ walk(n[k], d + 1); }); })(j, 0);
    }catch(e){}
  }
  if(this.sheet) this.sheet.close();
  YTB.fav = false; YTB.modeMusic = true; YTB.modeHold = Date.now(); ytModeUi(); if(typeof favShow === 'function') favShow();
  if(curView !== 'yt') showView('yt');
  /* 正在播 YouTube Music：在網頁裡面換頁，歌不會中斷 */
  if(isApp && NAT.has('muCmd') && YTMU.active()){ if(NAT.has('ytSwitch')){ YTB.started = true; NAT.call('ytSwitch', true, ''); ytUpdateVisible(); } NAT.call('muCmd', 'artist', id || name); }
  else {
    var url = id ? 'https://music.youtube.com/channel/' + id : 'https://music.youtube.com/search?q=' + encodeURIComponent(name || s.artist);
    if(isApp && NAT.has('ytSwitch')){ YTB.started = true; NAT.call('ytSwitch', true, url); NAT.call('ytLoad', url); ytUpdateVisible(); } else ytEnsure(url);
  }
  toast('打開「' + (name || s.artist) + '」的歌手頁');
};
YTMU.seek = function(t){ var s = this.st; if(!s) return; s.cur = t; this.t0 = Date.now(); this.cmd('seek', t); this.progress(); };
YTMU.stop = function(){
  this.cmd('stop'); buzz(12);
  if(this.st){ this.st.off = true; this.st.playing = false; }
  Dock.remove('ytmu'); document.body.classList.remove('ytmuDock');
  if(this.sheet && !this.sheet.closed) this.sheet.close();
  this.metaK = ''; this.sysMeta();
};

var YM_PAUSE = '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>';
YTMU.mini = function(){
  if(!ytmuOn() || !this.active()){ if(Dock.cards.ytmu){ Dock.remove('ytmu'); document.body.classList.remove('ytmuDock'); } this.miniEl = null; return; }
  var s = this.st, self = this, m = this.miniEl;
  /* 已經有播放列：只更新內容，不重建（重建會閃一下，也會讓 YouTube 畫面重新排版） */
  if(m && Dock.cards.ytmu === m){
    if(m.__art !== s.art){ m.__art = s.art; m.__th.style.backgroundImage = s.art ? 'url("' + s.art + '")' : ''; m.__th.innerHTML = s.art ? '' : icon('audio'); }
    if(m.__title.textContent !== s.title) m.__title.textContent = s.title;
    var pi = '<svg class="i fill" viewBox="0 0 24 24">' + (s.playing ? YM_PAUSE : IC.play) + '</svg>';
    if(m.__pi !== pi){ m.__pi = pi; m.__play.innerHTML = pi; }
    this.progress(); return;
  }
  var th = h('div', {class: 'th', style: Object.assign({width: '40px', height: '40px', borderRadius: '10px'}, s.art ? {backgroundImage: 'url("' + s.art + '")'} : {background: 'var(--c-audio)'}), html: s.art ? '' : icon('audio')});
  var title = h('b', {text: s.title});
  var play = h('button', {class: 'ib', html: '<svg class="i fill" viewBox="0 0 24 24">' + (s.playing ? YM_PAUSE : IC.play) + '</svg>', onclick: function(e){ e.stopPropagation(); self.toggle(); }});
  m = h('div', {class: 'dockCard glass ytmuCard', style: {padding: '6px 8px', position: 'relative', overflow: 'hidden'}, onclick: function(){ self.openPlayer(); }},
    h('div', {class: 'lrow', style: {padding: 0, border: 0, background: 'none', flex: 1, minWidth: 0}}, th, h('div', {class: 't'}, title, h('div', {class: 'sub ell', id: 'ymMiniSub', text: s.artist || 'YouTube Music'}))),
    play,
    h('button', {class: 'ib', html: icon('fwd'), onclick: function(e){ e.stopPropagation(); self.next(); }}),
    h('button', {class: 'ib', title: '停止播放', html: icon('x', 'sm'), onclick: function(e){ e.stopPropagation(); self.stop(); }}),
    h('div', {style: {position: 'absolute', left: 0, bottom: 0, height: '3px', background: 'var(--accent)', width: '0%'}, id: 'ymMiniBar'}));
  m.__th = th; m.__title = title; m.__play = play; m.__art = s.art; m.__pi = play.innerHTML;
  this.miniEl = m;
  Dock.set('ytmu', m);
  document.body.classList.add('ytmuDock');
  this.progress();
};
YTMU.progress = function(){
  var s = this.st; if(!s) return;
  var t = this.time(), d = s.dur || 0;
  var mb = $('ymMiniBar'); if(mb) mb.style.width = (d ? 100 * t / d : 0) + '%';
  var pb = $('ymProg'); if(pb && !pb.__drag){ pb.max = d || 1; pb.value = t; }
  var a = $('ymT1'), b = $('ymT2'); if(a && !(pb && pb.__drag)) a.textContent = fmtDur(t); if(b) b.textContent = fmtDur(d);
  var ms = $('ymMiniSub'); if(ms && this.it && this.it.vid === s.vid){ var cl = ytmuLyricNow(this.it); ms.textContent = cl || s.artist || 'YouTube Music'; }
};
function ytmuLyricNow(it){
  var lrc = Lyrics.of(it); if(!Lyrics.isSynced(lrc)) return '';
  if(!it.__lines) it.__lines = Lyrics.parse(lrc);
  var t = YTMU.time() - (it.lrcOffset || 0), out = '';
  for(var k = 0; k < it.__lines.length; k++){ if(it.__lines[k].t <= t + 0.15) out = it.__lines[k].text; else break; }
  return out;
}
/* 播放中每 0.5 秒更新進度條（只改數字，不重畫） */
setInterval(function(){ if(YTMU.st && YTMU.st.playing && !document.hidden) YTMU.progress(); }, 500);

YTMU.openPlayer = function(){
  if(!this.active()) return;
  if(this.sheet && !this.sheet.closed) return;
  var body = h('div', {id: 'ymBody'});
  this.sheet = openSheet({title: 'YouTube Music', icon: 'audio', body: body, tall: true, onClose: function(){ YTMU.sheet = null; }});
  this.draw();
};
YTMU.draw = function(force){
  var body = $('ymBody'); if(!body || !this.sheet || this.sheet.closed) return;
  var s = this.st, self = this;
  /* 只有換歌、換封面、佇列或歌詞改變才整個重畫；播放／暫停等只更新按鈕（畫面不閃） */
  var Q0 = this.queue || [], it0 = this.active() ? this.item() : null;
  var key = [this.active(), s && s.vid, s && s.title, s && s.art, Q0.length, Q0.length && Q0[0].t, Q0.map(function(q){ return q.on ? 1 : 0; }).join(''), it0 && Lyrics.of(it0).length, it0 && it0.lrcOff, CFG.lyr.ytView].join('|');
  if(!force && key === this.drawKey && body.firstChild){ this.soft(); return; }
  this.drawKey = key;
  var keep = body.querySelector('.list'), sc = keep ? keep.scrollTop : 0;
  body.textContent = '';
  if(!this.active()){ body.appendChild(h('div', {class: 'empty', text: '沒有播放中的歌曲'})); return; }
  var it = this.item();
  var showLyr = CFG.lyr.show !== false && CFG.lyr.ytView !== 'cover' && !(it && it.lrcOff);
  var stage = h('div', {class: 'mpStage'});
  if(showLyr && it) LyrView.mount(stage, it, {time: function(){ return YTMU.time(); }, seek: function(t){ YTMU.seek(t); if(!YTMU.st.playing) YTMU.toggle(); }, redraw: function(){ YTMU.draw(true); }});
  else stage.appendChild(h('div', {class: 'art', style: s.art ? {backgroundImage: 'url("' + s.art + '")'} : null, html: s.art ? '' : icon('audio', 'lg'), onclick: function(){ CFG.lyr.ytView = 'lyrics'; CFG.lyr.show = true; saveCfg(); self.draw(true); }}));
  body.appendChild(stage);
  body.appendChild(h('div', {class: 'row', style: {gap: '10px', marginTop: '10px'}},
    h('div', {class: 'th', style: Object.assign({width: '46px', height: '46px', borderRadius: '12px', flex: 'none', backgroundSize: 'cover'}, s.art ? {backgroundImage: 'url("' + s.art + '")'} : {background: 'var(--c-audio)'})}),
    h('div', {class: 'grow'}, h('b', {text: s.title, style: {fontSize: '17px', display: 'block'}, class: 'ell'}),
      h('div', {class: 'sub ell ymArtist', text: [s.artist, s.album].filter(Boolean).join('・') + (it && it.lrcSrc ? '・歌詞：' + it.lrcSrc.split('：')[0] : ''), onclick: s.artist ? function(){ buzz(10); YTMU.openArtist(s); } : null})),
    s.vid ? h('button', {class: 'ib', title: '下載', html: icon('download'), onclick: function(){ self.sheet.close(); openYt(s.vid); }}) : null));
  var tb = h('div', {class: 'mpTools'});
  var tbtn = function(ic, label, fn){ tb.appendChild(h('button', {class: 'chip', style: {background: 'var(--surface-3)', color: 'var(--text)', border: '1px solid var(--border-soft)'}, html: icon(ic, 'sm') + label, onclick: fn})); };
  /* 收藏：放進以歌手命名的收藏夾（放在「歌詞」左邊） */
  if(s.vid) tbtn(typeof favHas === 'function' && favHas('ytm', s.vid) ? 'star' : 'star', typeof favHas === 'function' && favHas('ytm', s.vid) ? '已收藏' : '收藏', function(){
    favAdd('ytm', {id: s.vid, title: s.title, author: s.artist, thumb: s.art, dur: s.dur});
    setTimeout(function(){ self.draw(true); }, 300);
  });
  tbtn(showLyr ? 'image' : 'type', showLyr ? '封面' : '歌詞', function(){ CFG.lyr.ytView = showLyr ? 'cover' : 'lyrics'; if(!showLyr) CFG.lyr.show = true; saveCfg(); self.draw(true); });
  if(it) tbtn('search', '找歌詞', function(){ it.lrcOff = false; lyricsSearchSheet(it, function(){ self.draw(true); }); });
  if(it && Lyrics.of(it)) tbtn('trash', '移除歌詞', function(){ it.lrcOff = true; Lyrics.save(it, '', ''); toast('已移除歌詞'); self.draw(true); });
  tbtn('palette', '樣式', function(){ lyricsStyleSheet(function(){ if(LyrView.el) LyrView.el.setAttribute('style', lyrStyle()); }); });
  if(it && Lyrics.isSynced(Lyrics.of(it))){
    var shift = function(d){ it.lrcOffset = Math.round(((it.lrcOffset || 0) + d) * 10) / 10; var c = lsGet('ws.ytmLrc', {}); if(c[it.vid]){ c[it.vid].offset = it.lrcOffset; lsSet('ws.ytmLrc', c); } toast('歌詞時間 ' + (it.lrcOffset > 0 ? '+' : '') + it.lrcOffset + ' 秒'); LyrView.idx = -2; };
    tbtn('back', '早 0.5 秒', function(){ shift(-0.5); });
    tbtn('fwd', '晚 0.5 秒', function(){ shift(0.5); });
  }
  body.appendChild(tb);
  var prog = h('input', {type: 'range', id: 'ymProg', min: 0, max: s.dur || 1, step: .1, value: this.time()});
  prog.addEventListener('input', function(){ prog.__drag = true; $('ymT1').textContent = fmtDur(prog.value); });
  prog.addEventListener('change', function(){ prog.__drag = false; self.seek(+prog.value); });
  body.appendChild(h('div', {style: {margin: '14px 6px 0'}}, prog, h('div', {class: 'row', style: {justifyContent: 'space-between', fontSize: '12px', color: 'var(--text-muted)'}}, h('span', {id: 'ymT1', text: fmtDur(this.time())}), h('span', {id: 'ymT2', text: fmtDur(s.dur || 0)}))));
  var big = function(svg, fn, on){ return h('button', {class: 'ib' + (on ? ' on' : ''), html: svg, onclick: fn}); };
  body.appendChild(h('div', {class: 'row', style: {justifyContent: 'center', gap: '14px', margin: '6px 0 14px'}},
    big('<svg class="i" viewBox="0 0 24 24"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>', function(){ s.shuffle = !s.shuffle; self.cmd('shuffle'); toast(s.shuffle ? '隨機播放' : '依序播放'); self.draw(true); }, s.shuffle),
    big(icon('back', 'lg'), function(){ self.prev(); }),
    h('button', {class: 'btn pri', id: 'ymPlay', style: {width: '64px', height: '64px', borderRadius: '50%', padding: 0}, html: '<svg class="i fill lg" viewBox="0 0 24 24">' + (s.playing ? YM_PAUSE : IC.play) + '</svg>', onclick: function(){ self.toggle(); }}),
    big(icon('fwd', 'lg'), function(){ self.next(); }),
    big('<svg class="i" viewBox="0 0 24 24"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>' + (s.repeat === 'one' ? '<text x="10" y="15" font-size="8" fill="currentColor" stroke="none">1</text>' : '') + '</svg>', function(){
      s.repeat = s.repeat === 'off' ? 'all' : s.repeat === 'all' ? 'one' : 'off'; self.cmd('repeat');
      toast({all: '全部循環', one: '單曲循環', off: '不循環'}[s.repeat]); self.draw(true); }, s.repeat !== 'off')));
  var Q = this.queue || [];
  body.appendChild(h('div', {class: 'sect-h', style: {margin: '6px 2px'}}, h('span', {text: Q.length ? '播放佇列 ' + Q.length + ' 首' : '播放佇列'})));
  var list = h('div', {class: 'list'});
  if(!Q.length) list.appendChild(h('div', {class: 'sub', style: {padding: '8px 4px'}, text: '佇列載入中…（YouTube Music 會自動接著播放相關歌曲）'}));
  Q.forEach(function(q){
    var on = q.on || (q.t === s.title);
    list.appendChild(h('div', {class: 'lrow' + (on ? ' on' : ''), onclick: function(){ self.cmd('q', q.i); buzz(8); }},
      h('div', {class: 'th', style: q.img ? {backgroundImage: 'url("' + q.img + '")', width: '42px', height: '42px'} : {background: 'var(--c-audio)', width: '42px', height: '42px'}, html: q.img ? '' : icon('audio')}),
      h('div', {class: 't'}, h('b', {text: q.t, style: on ? {color: 'var(--accent)'} : null}), h('div', {class: 'sub', text: (q.a || '') + (q.d ? '・' + q.d : '')}))));
  });
  body.appendChild(list);
  paintIcons(body);
  if(sc) list.scrollTop = sc;
};
/* 設定：切換「App 的播放介面」與 YouTube Music 原本的介面 */
YTMU.soft = function(){
  var s = this.st; if(!s) return;
  var p = $('ymPlay'); if(p){ var html = '<svg class="i fill lg" viewBox="0 0 24 24">' + (s.playing ? YM_PAUSE : IC.play) + '</svg>'; if(p.__h !== html){ p.__h = html; p.innerHTML = html; } }
  this.progress();
};
YTMU.setOwn = function(on){ YTMU.own = !!on; lsSet('ws.ytmuOwn', YTMU.own); YTMU.cmd('own', on ? '1' : '0'); YTMU.mini(); };

/* ============================================================
   聽歌辨識：聽 10 秒，交給 Gemini 聽出歌名（聽不出歌名就用聽到的歌詞），再到 YouTube Music／YouTube 搜尋
   ============================================================ */
function ytmuSearch(q){
  var u = 'https://music.youtube.com/search?q=' + encodeURIComponent(q);
  showView('yt'); YTB.modeMusic = true; YTB.modeHold = Date.now(); ytModeUi();
  if(isApp && NAT.has('ytSwitch') && NAT.call('ytHas', true)){ YTB.started = true; NAT.call('ytSwitch', true, u); NAT.call('ytLoad', u); }
  else ytEnsure(u);
  ytUpdateVisible();
}
/* 聽歌辨識
   來源兩種：'tap' 直接旁聽 App 裡 YouTube／YouTube Music 正在播的聲音（不經麥克風）；'mic' 用麥克風聽周圍。
   兩種都不會暫停正在播的影片或音樂。 */
var LSN = {cb: null};
on('tapAudio', function(d){ if(LSN.cb) LSN.cb(d || {}); });
var LSN_JSON = '只回傳 JSON：{"lyrics": "實際聽到的歌詞（原文逐字照寫，最多兩三句；聽不清楚的字不要自己補；沒有人聲就留空）", "found": true 或 false, "title": "歌名（原文）", "artist": "歌手／演出者（原文）", "lyrics_match": true 或 false（你確定聽到的歌詞就是這首歌的原歌詞才填 true）, "confidence": 0 到 1 的數字, "lang": "這首歌演唱的語言：zh、en、ja、ko 其中之一，都不是就填 other", "note": "一句話說明（繁體中文）"}\n' +
  '規則：先專心聽寫歌詞，再判斷是哪首歌。只有在歌詞（或非常有名、你完全認得的旋律）明確對得上某首歌時 found 才填 true；只是曲風、語言、聲線、節奏像，都不算。不要拿同一位歌手的其他歌充數。翻唱或現場版填原曲名稱並在 note 說明。寧可 found 填 false 也不要猜錯；但只要聽得到歌詞，lyrics 一定要照實寫下來（我會用歌詞去搜尋）。';
/* 判斷結果：只有很確定（而且歌詞對得上）才直接給歌名；不確定時優先用聽到的歌詞搜尋，猜的歌名只當「可能是」 */
function lsnDecide(r){
  r = r || {};
  var title = String(r.title || '').trim(), artist = String(r.artist || '').trim(), ly = String(r.lyrics || '').trim();
  var conf = r.confidence == null ? 0.6 : +r.confidence;
  var sure = !!(r.found && title && conf >= 0.85 && (r.lyrics_match === true || !ly));
  var lyQ = ly ? ly.split(/[\n。！？!?]/)[0].slice(0, 40) : '';
  var guess = r.found && title && conf >= 0.5 ? (title + ' ' + artist).trim() : '';
  var q = sure ? (title + ' ' + artist).trim() : lyQ || guess;
  return {sure: sure, q: q, title: title, artist: artist, lyQ: lyQ, guess: sure ? '' : guess, note: r.note || ''};
}
function lsnPrompt(mode){ return (mode === 'tap' ? '這是一段從影片或音樂直接錄下的聲音（可能同時有人講話、音效或背景音樂）。請辨識裡面的音樂是哪一首歌。\n' : '這是一段用手機麥克風錄下的音樂（可能有環境雜音，也可能是有人在哼唱）。請辨識這是哪一首歌。\n') + LSN_JSON; }
/* 懸浮聽歌：浮在其他 App 上的 ♫ 按鈕，點一下聽手機正在播的聲音（不支援或沒聲音就用麥克風） */
/* 手機有內建的歌曲搜尋（Google）就預設用它：懸浮按鈕點一下打開內建的歌曲搜尋 */
if(CFG.lsnSys === undefined && isApp && NAT.has('sysLsnOk')){ try{ if(NAT.call('sysLsnOk')){ CFG.lsnSys = true; saveCfg(); } }catch(e){} }
function lsnFloatToggle(){
  if(!isApp || !NAT.has('lsnFloat')){ toast('懸浮聽歌需要新版 App（請安裝最新的 APK）', true); return; }
  if(NAT.call('lsnFloatOn')){ NAT.call('lsnFloat', 'stop', ''); return; }
  /* 用手機內建的歌曲搜尋：懸浮按鈕點一下就打開它（不需要 Gemini 金鑰和麥克風） */
  if(CFG.lsnSys && NAT.has('songSearchSys') && (!AICFG.gkey || !NAT.call('audioOk'))){ NAT.call('lsnFloat', 'start', lsnFloatCfg()); return; }   /* 沒有 Gemini 金鑰：只用 Google 歌曲搜尋 */
  if(!AICFG.gkey){ toast('聽歌辨識要用 Gemini：請先到「AI 摘要」設定 Gemini 金鑰', true); return; }
  if(!NAT.call('audioOk')){ NAT.call('audioAsk'); toast('請允許使用麥克風，再按一次'); return; }
  NAT.call('lsnFloat', 'start', lsnFloatCfg());
}
function lsnFloatCfg(){
  var dead = lsGet('ws.aiGDead', {}), chain = [AICFG.gmodel || AI_GFALLBACK[0]];
  AI_GFALLBACK.forEach(function(m){ if(chain.indexOf(m) < 0 && !dead[m]) chain.push(m); });
  return JSON.stringify({key: AICFG.gkey, chain: chain, pTap: lsnPrompt('tap'), pMic: lsnPrompt('mic'), sys: !!CFG.lsnSys});
}
/* 通知欄快速設定的「聽歌辨識」開關：開啟懸浮按鈕並馬上聽 */
on('lsnTile', function(){
  if(!isApp || !NAT.has('lsnFloat')) return;
  var sys = CFG.lsnSys && NAT.has('sysLsnAt');
  if(!sys && !AICFG.gkey){ toast('聽歌辨識要用 Gemini：請先到「AI 摘要」設定 Gemini 金鑰', true); return; }
  if(!sys && !NAT.call('audioOk')){ NAT.call('audioAsk'); toast('請允許使用麥克風，再從通知欄按一次', true); return; }
  NAT.call('lsnFloat', 'startListen', lsnFloatCfg());
});
on('lsnFloat', function(d){ if(d && d.msg) toast(d.msg, d.st === 'err' || d.st === 'need'); });
on('lsnSearch', function(d){
  if(!d || !d.q) return;
  if(d.where === 'play'){ lsnDrain(); lsnPlay(LSNH.items.filter(function(x){ return x.q === d.q; })[0] || {q: d.q}); return; }
  if(d.where === 'mu') ytmuSearch(d.q);
  else { showView('yt'); ytEnsure('https://m.youtube.com/results?search_query=' + encodeURIComponent(d.q)); }
});
/* 首頁的「聽歌辨識」：直接開懸浮按鈕（浮在 App 和其他 App 上面，不會跳回桌面）；已經開著就馬上聽一次。
   手機不支援懸浮按鈕時才用原本的視窗 */
function lsnHome(){
  if(CFG.lsnSys && isApp && NAT.has('songSearchSys') && !NAT.has('sysLsnAt')){ lsnSys(); return; }   /* 舊版 App：直接打開 */
  if(isApp && NAT.has('lsnFloat') && NAT.has('lsnDrain')){
    if(NAT.call('lsnFloatOn')){ var c = JSON.parse(lsnFloatCfg()); c.quiet = true; NAT.call('lsnFloat', 'start', JSON.stringify(c)); NAT.call('lsnFloat', 'listen', ''); return; }   /* 先更新模式（內建歌曲搜尋／App 辨識）再聽 */
    lsnFloatToggle(); return;
  }
  ytmuListen();
}
/* ============================================================
   聽歌辨識紀錄：每次辨識出來的結果（App 裡的視窗、懸浮按鈕都算）依時間排列，可依語言篩選；點一下到 YouTube Music 播放
   跟「YouTube／YouTube Music 收藏」是分開的兩份資料，互不影響
   ============================================================ */
var LSNH = {items: lsGet('ws.lsnHist', []), tab: ''};
if(!Array.isArray(LSNH.items)) LSNH.items = [];
LSNH.save = function(){ lsSet('ws.lsnHist', LSNH.items); fire('lsnHist'); };
var LSN_LANGS = [['', '全部'], ['zh', '中文'], ['en', '英文'], ['ja', '日文'], ['ko', '韓文'], ['other', '其他']];
function lsnLang(o){
  var t = (o.title || '') + ' ' + (o.lyQ || '') + ' ' + (o.sure ? '' : (o.guess || o.q || '')), a = o.artist || '';
  /* 先看歌名／歌詞實際用的文字，再參考 Gemini 說的語言 */
  if(/[\uac00-\ud7af\u1100-\u11ff]/.test(t)) return 'ko';
  if(/[\u3040-\u30ff]/.test(t)) return 'ja';
  var g = String(o.lang || '').toLowerCase().slice(0, 2);
  if(g === 'zh' || g === 'en' || g === 'ja' || g === 'ko') return g;
  if(/[\u3400-\u9fff]/.test(t)) return 'zh';
  if(/[\uac00-\ud7af]/.test(a)) return 'ko';
  if(/[\u3040-\u30ff]/.test(a)) return 'ja';
  if(/[\u3400-\u9fff]/.test(a)) return 'zh';
  return /[A-Za-z]/.test(t) ? 'en' : 'other';
}
function lsnRecAdd(o){
  if(!o || !o.q) return;
  var r = {id: 'l' + uid(), t: +o.t || Date.now(), title: o.title || '', artist: o.artist || '', q: o.q, sure: !!o.sure, lyQ: o.lyQ || '', guess: o.guess || '', mode: o.mode || '', src: o.src || '', vid: ''};
  r.lang = lsnLang(o);
  /* 同一首連續辨識（5 分鐘內）只留一筆 */
  var dup = LSNH.items.filter(function(x){ return x.q === r.q && Math.abs(x.t - r.t) < 300000; })[0];
  if(dup){ dup.t = Math.max(dup.t, r.t); }
  else LSNH.items.push(r);
  LSNH.items.sort(function(a, b){ return b.t - a.t; });
  if(LSNH.items.length > 500) LSNH.items.length = 500;
  LSNH.save();
}
function lsnDrain(){
  if(!isApp || !NAT.has('lsnDrain')) return;
  try{ var arr = JSON.parse(NAT.call('lsnDrain') || '[]'); (arr || []).forEach(lsnRecAdd); }catch(e){}
}
on('lsnRec', lsnDrain);
setTimeout(lsnDrain, 1200);
function lsnRecName(r){ return r.sure && r.title ? r.title : r.lyQ ? '「' + r.lyQ + '」' : r.q; }
/* 播放紀錄裡的歌：切到 YouTube Music；知道是哪一首（播過一次就記得）直接播，否則搜尋後播第一個結果 */
function lsnPlay(r){
  if(!r || !r.q) return;
  buzz(14);
  var byId = !!r.vid, u = byId ? 'https://music.youtube.com/watch?v=' + r.vid : 'https://music.youtube.com/search?q=' + encodeURIComponent(r.q);
  showView('yt'); YTB.fav = false; YTB.modeMusic = true; YTB.modeHold = Date.now(); ytModeUi(); if(typeof favShow === 'function') favShow();
  if(isApp && NAT.has('ytSwitch')){ YTB.started = true; NAT.call('ytSwitch', true, u); NAT.call('ytLoad', u); ytUpdateVisible(); } else { ytEnsure(u); return; }
  if(!NAT.has('muCmd')) return;
  var tok = lsnPlay.tok = Date.now();
  [1200, 3000, 5500, 9000].forEach(function(ms){ setTimeout(function(){ if(lsnPlay.tok === tok && YTB.modeMusic && !YTB.fav) NAT.call('muCmd', byId ? 'playVid' : 'playQuery', byId ? r.vid : r.q); }, ms); });
  if(byId) return;
  /* 記下這次實際播的是哪一首，下次直接播 */
  var before = YTMU.it && YTMU.it.vid, n = 0;
  var tm = setInterval(function(){
    var v = YTMU.it && YTMU.it.vid;
    if(lsnPlay.tok !== tok || ++n > 30){ clearInterval(tm); return; }
    if(n > 3 && v && v !== before && LSNH.items.indexOf(r) >= 0){ r.vid = v; LSNH.save(); clearInterval(tm); }
  }, 1000);
}
/* ---------- 手機內建的歌曲搜尋（Google）：辨識結果按「分享」→ Terra 瀏覽器，就帶到 YouTube Music 播放並記錄 ---------- */
function lsnSys(){
  buzz(12);
  if(!NAT.call('songSearchSys')){ toast('這支手機找不到內建的歌曲搜尋（需要 Google App）', true); return false; }
  lsSet('ws.sysLsnAt', Date.now());
  if(!lsGet('ws.sysLsnTip', 0)){ lsSet('ws.sysLsnTip', 1); setTimeout(function(){ toast('辨識出來後，在結果頁按「分享」→ 選 Terra 瀏覽器，就會到 YouTube Music 播放並記錄'); }, 600); }
  return true;
}
/* 分享進來的 Google 搜尋結果：是歌曲搜尋的結果就當成辨識結果 */
function lsnGoogleQ(u){
  var m = String(u).match(/^https?:\/\/(?:www\.)?google\.[a-z.]+\/search\?([^#]*)/i);
  if(!m) return null;
  var p = new URLSearchParams(m[1]), q = (p.get('q') || '').trim();
  return q ? {q: q, kg: !!(p.get('kgmid') || p.get('stick'))} : null;
}
function lsnSysRecent(){ var t = Math.max(+lsGet('ws.sysLsnAt', 0) || 0, isApp && NAT.has('sysLsnAt') ? (+NAT.call('sysLsnAt') || 0) : 0); return Date.now() - t < 30 * 60000; }
on('lsnSysGo', function(){ lsSet('ws.sysLsnAt', Date.now()); });
/* 內建歌曲搜尋的結果頁按「YouTube Music」並選用 Terra 開啟：當成辨識結果記下來並播放 */
function lsnYtVid(u){ var m = String(u).match(/^https?:\/\/(?:music\.|m\.|www\.)?youtube\.com\/watch\?(?:.*&)?v=([\w-]{11})/i) || String(u).match(/^https?:\/\/youtu\.be\/([\w-]{11})/i); return m ? m[1] : ''; }
async function lsnFromYtLink(u){
  var vid = lsnYtVid(u); if(!vid) return false;
  var title = '', artist = '';
  try{ var pj = await ytmApi('player', {videoId: vid}), vd = (pj && pj.videoDetails) || {}; title = vd.title || ''; artist = String(vd.author || '').replace(/\s*-\s*Topic$/i, ''); }catch(e){}
  var rec = {q: (artist ? artist + ' ' : '') + (title || vid), title: title || vid, artist: artist, sure: true, src: 'Google', mode: 'sys', t: Date.now()};
  lsnRecAdd(rec);
  var it = LSNH.items.filter(function(x){ return x.q === rec.q; })[0];
  if(it){ it.vid = vid; LSNH.save(); }
  lsSet('ws.sysLsnAt', 0);
  lsnPlay(it || Object.assign(rec, {vid: vid}));
  return true;
}
async function lsnFromGoogle(u){
  var g = lsnGoogleQ(u), q = g && g.q;
  if(!q && /^https?:\/\/g\.co\/kgs\//i.test(u) && isApp){
    try{ var r = await natHttp('GET', u, {'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36', 'Accept-Language': 'zh-TW,zh;q=0.9'}, '', false);
      var t = (String(r.body || '').match(/<title>([^<]+)<\/title>/i) || [])[1] || '';
      q = t.replace(/\s*[-–]\s*Google\s*(搜尋|搜索|Search|検索|검색).*$/i, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim();
    }catch(e){}
  }
  if(!q){ toast('看不出是哪首歌', true); return; }
  toast('在 YouTube Music 找「' + q + '」…');
  var hit = null;
  try{ var L = await ytmSearchSongs(q); hit = L[0] || null; }catch(e){}
  var rec = {q: q, title: hit ? hit.name : q, artist: hit ? hit.artist : '', sure: !!hit, src: 'Google', mode: 'sys', t: Date.now()};
  lsnRecAdd(rec);
  var it = LSNH.items.filter(function(x){ return x.q === q; })[0];
  if(it && hit && hit.vid){ it.vid = hit.vid; LSNH.save(); }
  lsnPlay(it || rec);
}
function openLsnHist(){
  lsnDrain();
  var body = h('div', {class: 'lsnHist'}), chips = h('div', {class: 'chips'}), list = h('div', {class: 'lsnHList'});
  if(isApp && NAT.has('songSearchSys')){
    var sysIn = h('input', {type: 'checkbox'}); sysIn.checked = !!CFG.lsnSys;
    sysIn.onchange = function(){ buzz(10); setCfg('lsnSys', sysIn.checked); if(NAT.has('lsnFloatOn') && NAT.call('lsnFloatOn')){ NAT.call('lsnFloat', 'stop', ''); setTimeout(lsnFloatToggle, 300); } toast(sysIn.checked ? '首頁「聽歌辨識」改用手機內建的歌曲搜尋' : '首頁「聽歌辨識」改回 App 的辨識'); };
    body.appendChild(h('label', {class: 'lab', style: {marginBottom: '8px'}}, h('span', null, '使用手機內建的歌曲搜尋', h('span', {class: 'sub', text: '首頁「聽歌辨識」一樣跳出懸浮按鈕，點它就打開 Google 的歌曲搜尋；辨識出來後在結果頁按「分享」→ Terra 瀏覽器，就會到 YouTube Music 播放並記在這裡'})), h('span', {class: 'sw'}, sysIn, h('span'))));
    body.appendChild(h('button', {class: 'btn block', style: {marginBottom: '10px'}, html: icon('listen', 'sm') + '現在用內建歌曲搜尋聽一首', onclick: function(){ sheet.close(); lsnSys(); }}));
  }
  body.appendChild(chips); body.appendChild(list);
  var clrB = h('button', {class: 'ib', title: '清空紀錄', html: icon('trash'), onclick: async function(){
    if(!LSNH.items.length) return;
    if(!(await confirmDlg('清空聽歌辨識紀錄？', '全部 ' + LSNH.items.length + ' 筆都會刪除，不能復原。', '清空', true))) return;
    buzz(14); LSNH.items = []; LSNH.save(); draw();
  }});
  var sheet = openSheet({title: '辨識紀錄', icon: 'history', body: body, headExtra: clrB});
  function draw(){
    chips.textContent = ''; list.textContent = '';
    LSN_LANGS.forEach(function(L){
      var n = L[0] ? LSNH.items.filter(function(x){ return x.lang === L[0]; }).length : LSNH.items.length;
      if(L[0] === 'other' && !n) return;
      chips.appendChild(h('button', {class: 'fchip' + (LSNH.tab === L[0] ? ' on' : ''), onclick: function(){ buzz(10); LSNH.tab = L[0]; draw(); }}, L[1] + ' ', h('span', {class: 'c', text: n})));
    });
    var items = LSNH.items.filter(function(x){ return !LSNH.tab || x.lang === LSNH.tab; });
    if(!items.length){ list.appendChild(h('div', {class: 'empty', html: '<div class="big">♫</div>' + (LSNH.items.length ? '這個語言還沒有紀錄' : '還沒有辨識紀錄') + '<br><span class="sub">每次聽歌辨識出來的結果都會記在這裡，點一下就到 YouTube Music 播放</span>'})); return; }
    items.forEach(function(r){
      var lg = LSN_LANGS.filter(function(L){ return L[0] === r.lang; })[0];
      list.appendChild(h('div', {class: 'bmItem', onclick: function(){ sheet.close(); lsnPlay(r); }},
        h('div', {class: 'fav sm', html: icon(r.sure ? 'audio' : 'search')}),
        h('div', {class: 't'}, h('b', {text: lsnRecName(r)}),
          h('div', {class: 'sub', text: (r.sure ? (r.artist || '') : '不確定' + (r.guess ? '・可能是 ' + r.guess : '')) + (lg && !LSNH.tab ? '・' + lg[1] : '') + '・' + fmtDate(r.t)})),
        h('button', {class: 'ib', html: icon('more'), onclick: function(e){ e.stopPropagation(); buzz(10);
          menu(lsnRecName(r), [
            ['play', '在 YouTube Music 播放', function(){ sheet.close(); lsnPlay(r); }],
            ['audio', '在 YouTube Music 搜尋', function(){ buzz(10); sheet.close(); ytmuSearch(r.sure ? (r.title + ' ' + r.artist).trim() : r.q); }],
            ['video', '在 YouTube 搜尋', function(){ buzz(10); sheet.close(); showView('yt'); YTB.fav = false; YTB.modeMusic = false; ytModeUi(); if(typeof favShow === 'function') favShow(); ytEnsure('https://m.youtube.com/results?search_query=' + encodeURIComponent(r.sure ? (r.title + ' ' + r.artist).trim() : r.q)); }],
            ['copy', '複製歌名', function(){ buzz(10); copyText(r.sure ? (r.title + ' ' + r.artist).trim() : r.q); }],
            ['folder', '改語言分類', function(){ menu('改語言分類', LSN_LANGS.slice(1).map(function(L){ return [r.lang === L[0] ? 'check' : 'folder', L[1], function(){ buzz(10); r.lang = L[0]; LSNH.save(); draw(); }]; })); }],
            ['trash', '刪除這筆', function(){ buzz(14); LSNH.items = LSNH.items.filter(function(x){ return x !== r; }); LSNH.save(); draw(); }]
          ]); }})));
    });
    paintIcons(body);
  }
  draw();
}
function ytmuListen(force){
  if(!isApp || !NAT.has('micStart')){ toast('聽歌辨識需要新版 App（請安裝最新的 APK）', true); return; }
  if(!AICFG.gkey){ toast('聽歌辨識要用 Gemini：請先到「AI 摘要」設定 Gemini 金鑰', true, ['去設定', function(){ showView('ai'); if(typeof aiSettings === 'function') aiSettings(); }]); return; }
  var inMusic = YTB.modeMusic != null ? YTB.modeMusic : ytIsMusic(YTB.url);
  var canTap = NAT.has('ytTap') && YTB.started;
  var mode = force || (canTap ? 'tap' : 'mic');
  if(mode === 'mic' && !NAT.call('audioOk')){ NAT.call('audioAsk'); toast('請允許使用麥克風，再按一次'); return; }
  var SEC_N = 10, body = h('div', {class: 'lsnBox'}), ctl = new AbortController(), done = false, tmr = 0, t0 = 0, recOn = false, tapOn = false;
  var sheet = openSheet({title: '聽歌辨識', icon: 'listen', body: body, onClose: function(){
    done = true; clearInterval(tmr); LSN.cb = null; try{ ctl.abort(); }catch(e){}
    if(recOn){ recOn = false; NAT.call('micStop'); }
    if(tapOn){ tapOn = false; NAT.call('ytTap', 'cancel'); }
  }});
  var again = function(m){ sheet.close(); setTimeout(function(){ ytmuListen(m); }, 250); };
  var swapB = function(){ return mode === 'tap'
    ? h('button', {class: 'btn', html: icon('mic', 'sm') + '改聽周圍的聲音', onclick: function(){ again('mic'); }})
    : canTap ? h('button', {class: 'btn', html: icon('listen', 'sm') + '改聽手機正在播的', onclick: function(){ again('tap'); }}) : null; };
  function view(big, sub, extra){
    body.textContent = '';
    body.appendChild(h('div', {class: 'lsnOrb' + (recOn || tapOn ? ' on' : ''), html: icon(mode === 'tap' ? 'listen' : 'mic', 'lg')}));
    body.appendChild(h('b', {class: 'lsnBig', text: big}));
    if(sub) body.appendChild(h('div', {class: 'sub', style: {textAlign: 'center'}, text: sub}));
    if(extra) body.appendChild(extra);
    if(NAT.has('lsnFloat')) body.appendChild(h('button', {class: 'btn ghost', style: {margin: '14px auto 0', display: 'flex'}, html: icon('listen', 'sm') + (NAT.call('lsnFloatOn') ? '關閉懸浮聽歌按鈕' : '開啟懸浮聽歌（切到其他 App 也能用）'), onclick: function(){ sheet.close(); lsnFloatToggle(); }}));
    paintIcons(body);
  }
  function fail(msg){ view('沒有辨識出來', msg, h('div', {class: 'btn-row', style: {justifyContent: 'center', flexWrap: 'wrap'}}, h('button', {class: 'btn pri', html: icon('listen', 'sm') + '再聽一次', onclick: function(){ again(mode); }}), swapB())); }
  async function ask(audio){
    if(done) return;
    view('辨識中…', '交給 Gemini 聽這段音樂');
    try{
      var r = await aiAskGemini(lsnPrompt(mode),
        {audio: audio, signal: ctl.signal});
      if(done) return;
      r = r || {};
      var D = lsnDecide(r), sure = D.sure, q = D.q, title = D.title, artist = D.artist;
      if(!q){ fail(r.note || '聽不出是哪首歌，也沒有聽到歌詞。等唱到人聲時再試一次。'); return; }
      buzz(15);
      lsnRecAdd({t: Date.now(), title: sure ? title : '', artist: artist, q: q, sure: sure, lang: r.lang || '', mode: mode, lyQ: D.lyQ, guess: D.guess, src: 'app'});
      var goMu = function(){ if(!done) sheet.close(); ytmuSearch(q); };
      var goYt = function(){ if(!done) sheet.close(); showView('yt'); ytEnsure('https://m.youtube.com/results?search_query=' + encodeURIComponent(q)); };
      /* 在 YouTube Music 裡：自動去搜尋（不會中斷正在播的歌）。在 YouTube 看影片時：只顯示結果，不自動跳頁，影片繼續播 */
      var goGuess = function(){ if(!done) sheet.close(); ytmuSearch(D.guess); };
      view(sure ? title : D.lyQ ? '用聽到的歌詞搜尋' : '可能是這首（不確定）', sure ? (artist || '') : D.lyQ ? '「' + q + '」' : q,
        h('div', null,
          !sure && D.lyQ && D.guess ? h('div', {class: 'sub', style: {textAlign: 'center', margin: '6px 0'}}, '可能是：', h('a', {href: '#', text: D.guess, onclick: function(e){ e.preventDefault(); goGuess(); }}), '（不確定）') : null,
          r.note ? h('div', {class: 'sub', style: {textAlign: 'center', margin: '6px 0'}, text: r.note}) : null,
          h('div', {class: 'btn-row', style: {justifyContent: 'center', flexWrap: 'wrap'}},
            h('button', {class: 'btn pri', html: icon('play', 'sm') + '播放這首', onclick: function(){ if(!done) sheet.close(); lsnPlay(LSNH.items[0] || {q: q}); }}),
            h('button', {class: 'btn', html: icon('audio', 'sm') + '在 YouTube Music 搜尋', onclick: goMu}),
            inMusic ? null : h('button', {class: 'btn', html: icon('video', 'sm') + '在 YouTube 搜尋', onclick: goYt}),
            h('button', {class: 'btn', html: icon('copy', 'sm') + '複製', onclick: function(){ copyText(q); }}),
            h('button', {class: 'btn', html: icon('listen', 'sm') + '再聽一次', onclick: function(){ again(mode); }})),
          inMusic ? null : h('div', {class: 'sub', style: {textAlign: 'center', marginTop: '8px'}, text: '影片會繼續播放；按上面的按鈕才會跳去搜尋'})));
      if(inMusic) setTimeout(function(){ if(!done) goMu(); }, sure ? 1400 : 2200);
    }catch(e){ if(!done) fail((e && e.message) || '辨識失敗'); }
  }
  function countdown(label){
    t0 = Date.now();
    var stopB = h('div', {class: 'btn-row', style: {justifyContent: 'center', flexWrap: 'wrap'}},
      h('button', {class: 'btn', text: '聽夠了，開始辨識', onclick: function(){ if(Date.now() - t0 > 3000) finish(); else toast('再多聽幾秒'); }}), swapB());
    view('正在聽…', label + '，還有 ' + SEC_N + ' 秒', stopB);
    clearInterval(tmr);
    tmr = setInterval(function(){
      var left = SEC_N - Math.floor((Date.now() - t0) / 1000);
      if(left <= 0){ if(mode === 'mic') finish(); else { var s0 = body.querySelector('.sub'); if(s0) s0.textContent = '整理聲音中…'; if(left < -4){ clearInterval(tmr); LSN.cb && LSN.cb({err: 'timeout'}); } } return; }
      var s = body.querySelector('.sub'); if(s) s.textContent = label + '，還有 ' + left + ' 秒';
    }, 300);
  }
  function finish(){
    if(done) return;
    if(mode === 'tap'){ NAT.call('ytTap', 'finish'); return; }
    clearInterval(tmr); recOn = false;
    var b64 = NAT.call('micStop');
    if(!b64){ fail('沒有錄到聲音，請確認麥克風權限'); return; }
    ask({mime: 'audio/aac', b64: b64});
  }
  function toMic(why){
    /* 旁聽不到（沒有東西在播、或這支手機的瀏覽器元件不支援）：改用麥克風，不用使用者再按一次 */
    tapOn = false; LSN.cb = null; clearInterval(tmr);
    if(!NAT.call('audioOk')){ view(why, '可以改用麥克風聽周圍的聲音', h('div', {class: 'btn-row', style: {justifyContent: 'center'}}, h('button', {class: 'btn pri', html: icon('mic', 'sm') + '用麥克風聽', onclick: function(){ again('mic'); }}))); return; }
    toast(why + '，改用麥克風聽周圍的聲音'); again('mic');
  }
  if(mode === 'tap'){
    tapOn = true;
    view('準備中…', '正在接上手機裡播放的聲音');
    var guard = setTimeout(function(){ if(!done && tapOn && !t0) toMic('接不上正在播的聲音'); }, 2500);
    LSN.cb = function(d){
      if(done) return;
      if(d.started){ clearTimeout(guard); countdown('直接聽 App 裡正在播的聲音（不用麥克風，播放不會中斷）'); return; }
      clearTimeout(guard); clearInterval(tmr);
      if(d.ok && d.b64){ tapOn = false; LSN.cb = null; ask({mime: d.mime || 'audio/wav', b64: d.b64}); return; }
      if(d.err === 'noplay'){ toMic('App 裡現在沒有影片或音樂在播'); return; }
      if(d.err === 'silent'){ tapOn = false; fail('錄到的是靜音。請確認影片有聲音、沒有被靜音，再試一次；或改聽周圍的聲音。'); return; }
      if(d.err === 'short' || d.err === 'timeout'){ tapOn = false; fail('沒有錄到足夠的聲音，再試一次；或改聽周圍的聲音。'); return; }
      toMic('這個畫面沒辦法直接旁聽');
    };
    NAT.call('ytTap', 'start:' + SEC_N);
    return;
  }
  if(!NAT.call('micStart')){ view('無法使用麥克風', '請到手機設定允許「Terra 瀏覽器」使用麥克風'); return; }
  recOn = true;
  countdown('用麥克風聽周圍的聲音（正在播的不會暫停）');
}
