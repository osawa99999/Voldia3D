/* js/voldia_depthpad.js r004 (61回目・依頼B)
 * r004: 画面の横幅が狭くてダイアログの左右にパッドを置けない時、入力欄を隠さないように配置する(入力欄の左隣 → 右隣 → 下/上)。
 * 数値入力欄に、画面上のテンキーを出す。入力欄にフォーカスがある間だけ表示(PC・タッチとも)。
 *  対象: ① 2D左UI(#sb-left)の「天端」「下端」(.depth-inp)
 *        ② 3D生成方法ダイアログの「現状地盤GL」「捨コン+砕石」「余掘り」(#gl-offset-mm / #conc-thick / #global-overdig)
 *        ③ 縮尺の数値入力(#sc-init-in)・縮尺の任意入力(#su-custom)・手動縮尺調整の実距離(#scal-input)
 *  r003: ③を追加。この3欄は type="number" で、ブラウザが「0.」や「.」を不正値として空文字にリセットする(r025と同じ原因)ため、
 *        パッドは入力途中の文字列を内部バッファ(buf)に持ち、type=number の欄には有効な形だけを書き戻す(欄の型・見た目は変えない)。
 *        Enterで閉じるダイアログでフォーカス喪失イベントが出ない場合の取り残しを防ぐため、表示中は0.25秒ごとに状態を点検して消す。
 *  r002: 3D生成方法ダイアログの3欄に対応。捨コン・余掘り・縮尺・実距離は負の値が使えないので +/- キーを無効化。
 *  ・パッドのボタンを押しても入力欄がフォーカスを失わない(mousedownを止める)ので「入力中」のまま保たれる。
 *  ・値の単位は欄ごと(depth/GL/捨コン/余掘り/実距離=m、縮尺=分母)。確定は各欄が元々持っている 'change'/読み取り処理をそのまま使う
 *    =丸め(1mm・四捨五入)・チェック・内部mm化は、キーボード入力と完全に同じ経路。
 *  ・voldia_main.js は書き換えない。この script 行(HTML)を消せば従来どおり。
 *  ・キー配置は配置モードのH鋼杭ダイアログ(7-9/4-6/1-3/-,0,./+,C,⌫)と同じ。最初の1打は今の値を置き換える。
 *  ・タッチ端末では OS のキーボードが同時に出ないよう inputmode="none" にする(物理キーボードでの入力は従来どおり可)。
 *  ・Enter=その欄が元々持つ処理(depth系はblur)。Esc=取り消して元の値に戻す。パッドの「決定」は入力欄を閉じるだけ(ダイアログの実行はしない)。
 */
(function () {
  'use strict';
  var pad = null, dispEl = null, titleEl = null, preEl = null, unitEl = null;
  var cur = null;          // 今入力中の欄
  var curInfo = null;      // その欄の設定 {t:題名, pre:数値の前の表示, u:単位, signed:符号を使える, dec:小数の最大桁}
  var buf = '';            // 入力途中の文字列(type=numberの欄は「0.」のような途中経過を欄に持てないため、ここで持つ)
  var fresh = false;       // 最初の1打は今の値を置き換える
  var dirty = false;       // パッドで値を変えたが、まだ 'change' を出していない
  var startVal = '';       // フォーカスした時の値(Escで戻す)
  var down = false;        // パッドを押している最中(フォーカスを手放さない)
  var timer = null;        // 表示中の点検用
  var MAX_INT = 5, MAX_DEC = 3;

  // テンキー対象の欄(id指定)。signed:false は +/- キーを無効にする
  var FIELDS = {
    'gl-offset-mm':   { t: '現状地盤GL (m)',  pre: '',    u: 'm', signed: true,  dec: 3 },
    'conc-thick':     { t: '捨コン+砕石 (m)',  pre: '',    u: 'm', signed: false, dec: 3 },
    'global-overdig': { t: '余掘り (m)',       pre: '',    u: 'm', signed: false, dec: 3 },
    'sc-init-in':     { t: '縮尺 (1/分母)',    pre: '1 /', u: '',  signed: false, dec: 1 },
    'su-custom':      { t: '縮尺 任意入力',    pre: '1 /', u: '',  signed: false, dec: 1 },
    'scal-input':     { t: '実際の距離 (m)',   pre: '',    u: 'm', signed: false, dec: 3 }
  };
  function info(el) {
    if (!el || !el.classList) return null;
    if (el.classList.contains('depth-inp')) return { t: (el.getAttribute('data-key') === 'topLevel' ? '天端' : '下端') + ' (m)', pre: '', u: 'm', signed: true, dec: 3 };
    if (el.tagName === 'INPUT' && el.id && Object.prototype.hasOwnProperty.call(FIELDS, el.id)) return FIELDS[el.id];
    return null;
  }
  function isPadField(el) { return !!info(el); }

  function injectCss() {
    if (document.getElementById('dep-pad-css')) return;
    var st = document.createElement('style'); st.id = 'dep-pad-css';
    st.textContent =
      '#dep-pad{position:fixed;display:none;z-index:20000;width:196px;box-sizing:border-box;padding:10px;background:#16202a;border:1px solid #3a5a7a;border-radius:8px;box-shadow:0 6px 24px rgba(0,0,0,.55);user-select:none;-webkit-user-select:none;touch-action:manipulation;}' +
      '#dep-pad .dp-title{font-size:.85em;color:#a5d6a7;font-weight:bold;text-align:center;}' +
      '#dep-pad .dp-disp{background:#0b1116;border:1px solid #333;color:#fff;font-family:Consolas,monospace;font-size:1.25em;text-align:right;padding:4px 8px;border-radius:4px;margin:6px 0 8px;min-height:1.4em;}' +
      '#dep-pad .dp-disp i{font-style:normal;color:#8a9bb0;font-size:.8em;margin-left:4px;}' +
      '#dep-pad .dp-disp .dp-pre{color:#8a9bb0;font-size:.8em;margin-right:6px;}' +
      '#dep-pad .dp-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;}' +
      '#dep-pad button{height:44px;font-size:1.1em;color:#fff;background:#2b3a47;border:1px solid #3a5a7a;border-radius:6px;cursor:pointer;padding:0;font-family:inherit;}' +
      '#dep-pad button:hover:not(:disabled){background:#3a5a7a;}' +
      '#dep-pad button:disabled{opacity:.3;cursor:not-allowed;}' +
      '#dep-pad button:active:not(:disabled){background:#4a7aa5;}' +
      '#dep-pad .dp-ok{grid-column:1/-1;background:#2e7d32;border-color:#4caf50;font-weight:bold;font-size:1em;margin-top:2px;}' +
      '#dep-pad .dp-ok:hover{background:#388e3c;}';
    document.head.appendChild(st);
  }

  function build() {
    if (pad) return;
    injectCss();
    pad = document.createElement('div'); pad.id = 'dep-pad';
    var keys = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '-', '0', '.', '+', 'C', '\u232b'];
    var h = '<div class="dp-title"></div><div class="dp-disp"><span class="dp-pre"></span><span class="dp-v">0</span><i class="dp-u">m</i></div><div class="dp-grid">';
    for (var i = 0; i < keys.length; i++) h += '<button type="button" tabindex="-1" data-k="' + keys[i] + '">' + keys[i] + '</button>';
    h += '<button type="button" tabindex="-1" class="dp-ok" data-ok="1">決 定</button></div>';
    pad.innerHTML = h;
    titleEl = pad.querySelector('.dp-title'); dispEl = pad.querySelector('.dp-v');
    preEl = pad.querySelector('.dp-pre'); unitEl = pad.querySelector('.dp-u');
    // パッドを押してもテキストボックスのフォーカスを外さない(これが「入力中だけ表示」の要)
    pad.addEventListener('mousedown', function (e) { e.preventDefault(); down = true; });
    pad.addEventListener('pointerdown', function () { down = true; });
    pad.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null;
      if (!b) return;
      if (b.getAttribute('data-ok')) { down = false; if (cur) cur.blur(); return; }
      press(b.getAttribute('data-k'));
    });
    document.body.appendChild(pad);
  }

  function place() {
    if (!cur || !pad) return;
    var r = cur.getBoundingClientRect();
    var pw = pad.offsetWidth || 196, ph = pad.offsetHeight || 330;
    var W = window.innerWidth, H = window.innerHeight, x, y;
    var dl = cur.closest ? cur.closest('.modal-c, #su-dlg, #gm-dlg') : null;   // ダイアログ内の欄
    if (dl) {
      var dr = dl.getBoundingClientRect();
      if (dr.right + 12 + pw <= W - 8) x = dr.right + 12;                      // ダイアログの右隣
      else if (dr.left - 12 - pw >= 8) x = dr.left - 12 - pw;                  // 左隣
      else if (r.left - 12 - pw >= 8) x = r.left - 12 - pw;                    // 横幅が足りない: 入力欄の左隣(ラベル側)。入力欄は隠さない
      else if (r.right + 12 + pw <= W - 8) x = r.right + 12;                   // 入力欄の右隣
      else x = Math.max(8, W - pw - 8);                                        // それでも無理なら端に寄せる(下で入力欄との重なりを避ける)
    } else {                                      // 2D左UI: サイドバーの右隣
      var sb = document.getElementById('sb-left'), sr = sb ? sb.getBoundingClientRect() : r;
      x = sr.right + 8;
      if (x + pw > W - 8) x = Math.max(8, W - pw - 8);
    }
    y = Math.max(8, Math.min(r.top, H - ph - 8));
    // 入力欄と重なってしまう場合は、入力欄の下 → 上へ逃がす(入力中の値が見えなくならないように)
    var ox = x < r.right + 4 && x + pw > r.left - 4, oy = y < r.bottom + 4 && y + ph > r.top - 4;
    if (ox && oy) {
      if (r.bottom + 8 + ph <= H - 8) y = r.bottom + 8;
      else if (r.top - 8 - ph >= 8) y = r.top - 8 - ph;
    }
    pad.style.left = x + 'px'; pad.style.top = y + 'px';
  }

  function showDisp() { if (dispEl) { var t = buf.replace(/\u00b1/g, ''); dispEl.textContent = (t === '' ? '0' : t); } }

  // バッファ→入力欄。type=number の欄はブラウザが「0.」「+」などを不正値として空にするので、有効な形に直して書く
  function writeBack() {
    if (!cur) return;
    if (cur.type === 'number') {
      var v = buf.replace(/\u00b1/g, '').replace(/^\+/, '').replace(/\.$/, '');
      if (v === '' || v === '-') v = '';
      cur.value = v;
    } else {
      cur.value = buf;
    }
  }

  function elVisible(el) {
    for (var e = el; e && e !== document.documentElement; e = e.parentElement) {
      var cs = window.getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    }
    return true;
  }
  function startWatch() {
    stopWatch();
    // Enterで閉じるダイアログ(手動縮尺調整など)やdisplay:noneではフォーカス喪失イベントが出ない場合があるため、表示中だけ状態を点検する
    timer = setInterval(function () {
      if (!cur) { stopWatch(); return; }
      if (!document.contains(cur) || !elVisible(cur) || (!down && document.activeElement !== cur)) hide();
    }, 250);
  }
  function stopWatch() { if (timer) { clearInterval(timer); timer = null; } }

  function show(inp) {
    build();
    cur = inp; curInfo = info(inp); fresh = true; dirty = false; startVal = inp.value; buf = inp.value;
    titleEl.textContent = curInfo.t;
    preEl.textContent = curInfo.pre || ''; preEl.style.display = curInfo.pre ? '' : 'none';
    unitEl.textContent = curInfo.u || ''; unitEl.style.display = curInfo.u ? '' : 'none';
    var sg = pad.querySelectorAll('button[data-k="+"],button[data-k="-"]');   // 負の値が使えない欄では符号キーを無効にする
    for (var q = 0; q < sg.length; q++) sg[q].disabled = !curInfo.signed;
    pad.style.display = 'block';
    place();
    startWatch();
    // main側のfocus処理(∞→実値への切替・select)が終わった後に、表示と選択を合わせる
    setTimeout(function () {
      if (cur !== inp || document.activeElement !== inp) return;
      if (!dirty) buf = inp.value;
      showDisp(); inp.select(); place();
    }, 0);
  }

  function hide() { stopWatch(); if (pad) pad.style.display = 'none'; cur = null; curInfo = null; fresh = false; down = false; buf = ''; }

  function press(k) {
    if (!cur || !document.contains(cur)) { hide(); return; }
    if (curInfo && !curInfo.signed && (k === '+' || k === '-')) return;
    var t = buf.replace(/\u00b1/g, '');         // 「±0」表示は 0 として扱う
    if (fresh && k !== '\u232b') { t = ''; }    // 最初の1打は今の値を置き換える(H鋼杭ダイアログと同じ)
    fresh = false;
    var md = (curInfo && curInfo.dec !== undefined) ? curInfo.dec : MAX_DEC;
    var m = /^([+-]?)(.*)$/.exec(t), sign = m[1], body = m[2];
    if (k >= '0' && k <= '9' && k.length === 1) {
      var dot = body.indexOf('.');
      if (dot >= 0) { if (body.length - dot - 1 >= md) return; body += k; }
      else { if (body.length >= MAX_INT) return; body = (body === '0') ? k : body + k; }
      t = sign + body;
    } else if (k === '.') {
      if (md === 0 || body.indexOf('.') >= 0) return;
      t = sign + (body === '' ? '0.' : body + '.');
    } else if (k === '-' || k === '+') {
      t = k + body;
    } else if (k === 'C') {
      t = '';
    } else if (k === '\u232b') {
      t = t.slice(0, -1);
    } else { return; }
    buf = t; dirty = true;
    writeBack();
    try { cur.setSelectionRange(cur.value.length, cur.value.length); } catch (e) {}   // type=number では使えない(無視)
    showDisp();
  }

  // ---- 入力欄のフォーカスに合わせて出す/消す ----
  document.addEventListener('pointerdown', function (e) {   // タッチ端末でOSキーボードを出さない(物理キーボードは従来どおり使える)
    if (isPadField(e.target)) { try { e.target.inputMode = 'none'; } catch (x) {} }
  }, true);
  document.addEventListener('focusin', function (e) {
    var t = e.target; if (!isPadField(t)) return;
    if (cur === t && pad && pad.style.display === 'block') return;   // パッドを押した拍子の再フォーカス: 状態は維持
    show(t);
  });
  document.addEventListener('focusout', function (e) {
    var t = e.target; if (!isPadField(t) || t !== cur) return;
    if (down && pad && pad.style.display === 'block') {              // パッドを押している最中に外れた場合は戻す(保険)
      setTimeout(function () { if (cur === t && document.contains(t)) t.focus(); }, 0);
      return;
    }
    if (dirty) {                                                     // パッドで変えた値は、プログラムからの変更なので change が出ない=ここで出す
      dirty = false;
      t.dispatchEvent(new Event('change', { bubbles: true }));       // = 各欄の既存処理(commit・丸め・チェック)が走る
    }
    hide();
  });
  document.addEventListener('input', function (e) {                  // キーボードで打ったら、その内容を入力途中の文字列にする
    if (cur && e.target === cur) { buf = cur.value; fresh = false; showDisp(); }
  }, true);
  document.addEventListener('change', function (e) { if (isPadField(e.target)) dirty = false; }, true);   // キーボード入力で change が出たなら二重に出さない
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isPadField(e.target) && e.target === cur) {
      cur.value = startVal; dirty = false; down = false; e.stopPropagation(); cur.blur();
    }
  }, true);
  document.addEventListener('pointerup', function () { setTimeout(function () { down = false; }, 0); }, true);
  document.addEventListener('pointercancel', function () { setTimeout(function () { down = false; }, 0); }, true);
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, true);
})();
