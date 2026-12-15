/* 60回目(続き): 方眼紙モードでは「📐 手動調整」ボタンを隠す(syncManualBtn)。クリック時の警告は念のため残してある */
/* js/voldia_scalecal.js r001 (60回目)
 * 縮尺の手動調整(Arecal「📐 手動縮尺調整」の移植)。別アカ作成の提案書 Voldia_縮尺手動調整_移植提案書_v4.md の第4章のコードをベースに、現行コード(Voldia_v0209・voldia_main.js)と突き合わせて取り込んだ。
 * 図面上の2点を指定→その実距離[m]を入力→縮尺分母を k 倍して確定する(確定は既存の applyScale() を使う。分母は丸めない)。
 * voldia_main.js は書き換えない。このscript行(HTML)を消せば従来どおり。
 * 前提(確認済み): 使う名前はすべて voldia_main.js のトップレベル宣言(getLogi/getSnap/logiToClient/pxToMm/applyScale/s90/toast/setStatus/isToolsLocked/_startToolEndCooldown/scaleDenom/shiftDown/spaceDown/panning/drawing/distMode/surveyMode/selUnionMode/subMode/editMode/yamadomeEditMode/_gridPaperActive/pdfW/drawCv/cvWrap/redraw/window.cancelAllTools)。
 * 3D・出力側(voldia3d.js・voldia_landlogic.js)の scaleDenom は呼ばれた時に読む作りで、控えは持っていない(grep確認済み)。
 */
(function () {
  'use strict';
  var IS_TOUCH = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  var active = false, pts = [], mouse = null, snapPt = null, raf = 0, ov = null, ctx = null;

  function $(id) { return document.getElementById(id); }
  var SNAP_LABEL = { endpoint: '端点', survey: '測点', midpoint: '中点', online: '線上', intersect: '交点',
                     vector_endpoint: '元図端点', vector_intersect: '元図交点', vector_online: '元図線上' };

  /* ---------- 画面座標(#cv-wrap左上基準) ---------- */
  function toScreen(p) {
    var c = logiToClient(p.x, p.y), r = cvWrap.getBoundingClientRect();
    return { x: c.cx - r.left, y: c.cy - r.top };
  }

  /* ---------- 他ツールが動いているか ---------- */
  function busy() {
    return !!(drawing || distMode || surveyMode || selUnionMode || subMode || editMode || yamadomeEditMode);
  }

  /* ---------- オーバーレイcanvas(1点目マーカー・ゴムライン・スナップ表示) ---------- */
  function ensureOverlay() {
    if (ov) return;
    ov = document.createElement('canvas'); ov.id = 'scal-cv';
    ov.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;z-index:12;pointer-events:none;display:none;';
    cvWrap.appendChild(ov); ctx = ov.getContext('2d');
  }
  function frame() {
    if (!active) return;
    var dpr = window.devicePixelRatio || 1, w = cvWrap.clientWidth, h = cvWrap.clientHeight;
    if (ov.width !== Math.round(w * dpr) || ov.height !== Math.round(h * dpr)) { ov.width = Math.round(w * dpr); ov.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    var pr = IS_TOUCH ? 14 : 9;
    if (pts.length === 1 && mouse) {                              // ゴムライン(オレンジ点線)
      var s0 = toScreen(pts[0]), sm = toScreen(snapPt || mouse);
      ctx.save(); ctx.beginPath(); ctx.moveTo(s0.x, s0.y); ctx.lineTo(sm.x, sm.y);
      ctx.strokeStyle = '#ffaa00'; ctx.lineWidth = 3; ctx.setLineDash([8, 5]); ctx.stroke(); ctx.restore();
    }
    if (pts.length >= 1) {                                        // 1点目マーカー(十字+オレンジ丸+中心点)
      var p0 = toScreen(pts[0]);
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(p0.x - pr * 2.2, p0.y); ctx.lineTo(p0.x + pr * 2.2, p0.y);
      ctx.moveTo(p0.x, p0.y - pr * 2.2); ctx.lineTo(p0.x, p0.y + pr * 2.2); ctx.stroke();
      ctx.beginPath(); ctx.arc(p0.x, p0.y, pr, 0, Math.PI * 2); ctx.fillStyle = '#ffaa00'; ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.arc(p0.x, p0.y, pr * 0.22, 0, Math.PI * 2); ctx.fillStyle = '#5a3300'; ctx.fill();
      ctx.restore();
    }
    if (snapPt && snapPt.type) {                                  // スナップ表示(リング+種別)
      var sp = toScreen(snapPt);
      ctx.save(); ctx.beginPath(); ctx.arc(sp.x, sp.y, 7, 0, Math.PI * 2);
      ctx.strokeStyle = '#00e5ff'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.font = 'bold 12px sans-serif'; ctx.fillStyle = '#00e5ff'; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineWidth = 3;
      var t = SNAP_LABEL[snapPt.type] || 'Snap'; ctx.strokeText(t, sp.x + 12, sp.y - 10); ctx.fillText(t, sp.x + 12, sp.y - 10);
      ctx.restore();
    }
    raf = requestAnimationFrame(frame);                           // ズーム・パン・回転に追従(モード中だけ毎フレーム)
  }

  /* ---------- モード ON/OFF ---------- */
  function msg1() { return IS_TOUCH ? '📐 手動縮尺調整: 1点目をタップ' : '📐 手動縮尺調整: 1点目をクリック（SHIFTで直交モード）'; }
  function msg2() { return IS_TOUCH ? '📐 縮尺調整: 2点目をタップ' : '📐 縮尺調整: 2点目をクリック（Shiftで直交拘束）'; }
  function endCooldown() { if (typeof _startToolEndCooldown === 'function') _startToolEndCooldown(); }  // 2クリック直後のダブルクリックで山留が消えるのを防ぐ(main.js 1207行付近と同じ手当)

  function setMode(on, keepPts) {
    if (on) {
      if (typeof window.cancelAllTools === 'function') window.cancelAllTools();   // 他ツールを全部止める(main.js 2549行)
      ensureOverlay();
      active = true; pts = []; mouse = null; snapPt = null;
      ov.style.display = 'block'; cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
      setStatus(msg1());
      toast(IS_TOUCH ? '📐 正確な寸法がわかる2点をタップしてください' : '📐 正確な寸法がわかる2点をクリックしてください\n（SHIFTキーで直交モード）', 3500);
    } else {
      var was = active;
      active = false; if (!keepPts) pts = []; snapPt = null; mouse = null;
      cancelAnimationFrame(raf); if (ov) ov.style.display = 'none';
      setStatus('');
      if (was) endCooldown();
    }
  }

  /* ---------- 入力イベント ---------- */
  function pick(e) {                                              // Shift直交 → スナップ の順(Arecalと同じ)
    var p = getLogi(e), x = p.x, y = p.y;
    if (shiftDown && pts.length === 1) { var o = s90(pts[0].x, pts[0].y, x, y); x = o.x; y = o.y; }
    var sn = getSnap(x, y);
    return { pt: sn ? { x: sn.x, y: sn.y } : { x: x, y: y }, snap: sn || null };
  }

  function bind() {
    // 左クリック(capture): モード中だけ横取り。パン操作(中ボタン/Space+左)・各種ダイアログ表示中は素通し
    cvWrap.addEventListener('mousedown', function (e) {
      if (!active || e.button !== 0 || spaceDown || panning) return;
      if (isToolsLocked()) return;
      e.preventDefault(); e.stopImmediatePropagation();
      var r = pick(e); pts.push(r.pt);
      if (pts.length === 1) { setStatus(msg2()); return; }
      var dpx = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (!(dpx > 1e-6)) {                                         // 同じ点
        pts.pop();
        toast(IS_TOUCH ? '⚠ 同じ場所をタップしました。2点目を再度タップしてください' : '⚠ 同じ場所をクリックしました。2点目を再度クリックしてください', 2500);
        setStatus(msg2()); return;
      }
      $('scal-info').textContent = '現在の縮尺で測った2点間の距離: ' + (pxToMm(dpx) / 1000).toFixed(3) + ' m';
      $('scal-input').value = '';
      $('scal-modal').style.display = 'flex';
      setTimeout(function () { $('scal-input').focus(); }, 50);
      setMode(false, true);                                        // 2点を保持したままモード解除
    }, true);

    // マウス移動(capture・横取りしない): プレビュー用の位置とスナップだけ更新
    cvWrap.addEventListener('mousemove', function (e) {
      if (!active) return;
      var r = pick(e); mouse = r.pt; snapPt = r.snap ? { x: r.snap.x, y: r.snap.y, type: r.snap.type } : null;
    }, true);

    // 右クリック(capture): 1点戻る/モード解除。main.js側のcontextmenu(window・target===drawCv)へは渡さない
    cvWrap.addEventListener('contextmenu', function (e) {
      if (!active) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (pts.length > 0) {
        pts.pop();
        if (pts.length === 0) { setStatus(msg1()); toast('↩ 1点目に戻りました', 800); } else setStatus(msg2());
        return;
      }
      setMode(false); toast('↩ 手動縮尺調整をキャンセル', 800);
    }, true);

    // キーボード(capture): Esc / モード中のUndo・Redo抑止
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        var md = $('scal-modal');
        if (md && md.style.display === 'flex') { e.stopPropagation(); e.preventDefault(); md.style.display = 'none'; pts = []; setStatus(''); endCooldown(); return; }
        if (active) { e.stopPropagation(); e.preventDefault(); setMode(false); toast('↩ 手動縮尺調整をキャンセル', 800); return; }
      }
      if (active && (e.ctrlKey || e.metaKey) && /^[zyZY]$/.test(e.key)) { e.stopPropagation(); e.preventDefault(); }
    }, true);

    // 他のボタンを押したらモード解除(ボタン自体の処理は止めない)
    document.addEventListener('click', function (e) {
      if (!active) return;
      var b = e.target && e.target.closest && e.target.closest('button');
      if (b) { setMode(false); toast('↩ 手動縮尺調整をキャンセル', 800); }
    }, true);

    // 3D画面・配置モードへの遷移時(main.jsが呼ぶ共通の全キャンセル)でも解除する
    var _orig = window.cancelAllTools;
    window.cancelAllTools = function () { if (active) setMode(false); if (_orig) return _orig.apply(this, arguments); };

    // 60回目(マスター要望): 方眼紙モードでは手動調整できないので、縮尺ダイアログを開いた時にボタン自体を隠す(押してから警告を出すより迷わない)。
    //   ダイアログの開閉は voldia_main.js が #sc-modal の display を切り替えるので、その変化を見て毎回そろえる(main.jsは書き換えない)。
    function syncManualBtn() {
      var b = $('sc-manual-btn'); if (!b) return;
      var grid = (typeof _gridPaperActive !== 'undefined' && _gridPaperActive);
      var row = b.parentNode; (row && row.classList && row.classList.contains('row') ? row : b).style.display = grid ? 'none' : '';
    }
    syncManualBtn();
    if (window.MutationObserver && $('sc-modal')) new MutationObserver(syncManualBtn).observe($('sc-modal'), { attributes: true, attributeFilter: ['style', 'class'] });

    // 入口: 縮尺ダイアログの「📐 手動調整」
    $('sc-manual-btn').addEventListener('click', function () {
      if (typeof _gridPaperActive !== 'undefined' && _gridPaperActive) { toast('⚠ 方眼紙モードでは手動調整できません'); return; }
      if (!pdfW) { toast('⚠ PDFを読み込んでから行ってください'); return; }
      $('sc-modal').style.display = 'none';
      setMode(true);
    });

    // 距離入力ダイアログ
    function closeDlg() { $('scal-modal').style.display = 'none'; pts = []; setStatus(''); endCooldown(); }
    $('scal-cancel').addEventListener('click', closeDlg);
    $('scal-modal').addEventListener('contextmenu', function (e) { e.preventDefault(); closeDlg(); });   // 右クリック=キャンセル(Voldiaの他ダイアログと同じ流儀)
    $('scal-input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) $('scal-ok').click();
    });
    $('scal-ok').addEventListener('click', function () {
      var m = parseFloat($('scal-input').value);
      if (!m || m <= 0) { toast('⚠ 正しい距離を入力してください'); return; }
      if (pts.length !== 2) { closeDlg(); return; }                // 防御(Arecalには無いガード)
      var measured = pxToMm(Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)) / 1000;
      if (!(measured > 0)) { toast('⚠ 2点間の距離が0です。やり直してください'); return; }
      var newDenom = scaleDenom * (m / measured);
      $('scal-modal').style.display = 'none'; pts = []; endCooldown();
      applyScale('1/' + newDenom);                                 // 既存処理に任せる(分母は丸められない。図形の面積再計算・サイドバー更新もここ)
      var r = Math.round(scaleDenom * 10) / 10, disp = '1/' + (Number.isInteger(r) ? r : r.toFixed(1));
      $('sc-d').textContent = disp;                                // applyScaleは文字列そのまま表示するので、表示だけ小数第1位に整える(内部のscaleDenomは丸めない)
      if ($('sc-input')) $('sc-input').value = disp;               // 60回目: 右パネルの縮尺入力欄も同じ表示に(長い小数が出ないように)
      redraw();
      toast('✅ 縮尺調整完了: ' + disp + ' (実測値: ' + m + 'm)', 4000);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind); else bind();
})();