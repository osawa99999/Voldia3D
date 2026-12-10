// voldia_quant0.js r001(58回目): 3D生成(3Dイメージ・GLB出力・データ出力・エビル)の頂点量子化を「0(生座標)」で一貫させる。
//   目的: 3D DXF/LandXML(Land Logic)と同じ作り方(丸めなし・誤差0の間引き)をGLB側にも持ち込み、同じ平面がバラバラの面に割れる/扇ができる問題を減らす。
//   背景: 3D表示・GLBは頂点を10mm格子に丸めて(q=10)から5mm許容で間引いていた。丸めで同一平面の三角形の法線が傾き、間引きが効かず面が増えていた。
//         3D DXFは q=0 で作るため面数が少ない(例: 斜面クラック問題 GLB82面 / DXF66面)。全22ケースを q=0 で通して悪化ゼロ・扇/逆勾配は減ることを確認済み。
//   方式: 本体のJS(voldia3d.js等)は書き換えない。入口の関数(runCalc・initThree_watertight・handle3DBuildFailure・buildVoldiaGLBBytes)を包み、実行している間だけ window._vertexQuantMm を 0 にして、
//         終わったら必ず元に戻す(例外でも戻す)。入れ子でも最も外側だけが切り替える。
//   即時切り戻し: コンソールで window._quant0For3D=false (次の計算から従来の10mmに戻る)。ファイルごと外す(HTMLのscript行を消す)でも戻る。
//   尊重: 画面の「頂点丸め」ボタンでマスターが10以外を選んでいる時は、何もしない(選んだ値のまま)。
//   安全網: q=0 でbuildManifoldUnionGeom/buildSimpleExtrudeGeomが例外またはnullを返した時は、その1回だけ従来の10mmでやり直す(Land Logicの_buildLLと同じ考え方)。
//   Land Logic(3D DXF・LandXML・単体GLB)は自分で量子化0にして構築する。この範囲(包んだ入口の外)では何も変えない。
(function(){
  'use strict';
  if (window.__voldiaQuant0Installed) return; window.__voldiaQuant0Installed = true;
  if (typeof window._quant0For3D === 'undefined') window._quant0For3D = true;   // false で従来(10mm)に即戻せる
  const DEFAULT_Q = 10;           // アプリの既定(voldia_main.js)。これ以外はマスターがUIで選んだ値なので触らない
  let depth = 0, savedQ = null;

  function inScope(){ return depth > 0; }
  function enter(){
    if (window._quant0For3D !== true) return false;
    if (depth === 0) {
      if (window._vertexQuantMm !== DEFAULT_Q) return false;   // 既定以外(UIで変更済み)は尊重
      savedQ = window._vertexQuantMm; window._vertexQuantMm = 0;
      console.log('[QUANT0] 3D生成の頂点量子化を 10mm → 0mm(生座標)にして実行します(window._quant0For3D=false で従来どおり)');
    }
    depth++; return true;
  }
  function leave(){
    depth--;
    if (depth === 0) {
      // 実行中にマスターがUIで値を変えていたら、その値を残す
      if (window._vertexQuantMm === 0) window._vertexQuantMm = savedQ;
      savedQ = null;
    }
  }

  // 入口の関数を包む(async/同期どちらの関数でも、結果をそのまま返す)
  function wrapScope(name){
    const orig = window[name];
    if (typeof orig !== 'function') { console.warn('[QUANT0] ' + name + ' が見つからないため包みません'); return; }
    window[name] = function(){
      if (!enter()) return orig.apply(this, arguments);
      let r;
      try { r = orig.apply(this, arguments); }
      catch (e) { leave(); throw e; }
      if (r && typeof r.then === 'function') return r.then(v => { leave(); return v; }, e => { leave(); throw e; });
      leave(); return r;
    };
  }

  // 葉の関数(3Dの形を作る所): q=0 で失敗(例外/null)したら、その1回だけ従来の量子化でやり直す
  function wrapLeaf(name){
    const orig = window[name];
    if (typeof orig !== 'function') { console.warn('[QUANT0] ' + name + ' が見つからないため包みません'); return; }
    window[name] = async function(){
      if (!inScope() || window._vertexQuantMm !== 0) return orig.apply(this, arguments);
      let res = null, err = null;
      try { res = await orig.apply(this, arguments); } catch (e) { err = e; }
      if (res) return res;
      // フォールバック: 従来の量子化(既定10mm)で1回だけやり直す
      console.warn('[QUANT0] ' + name + ' が量子化0で' + (err ? ('失敗(' + (err.message || err) + ')') : '結果なし') + ' → 従来の' + DEFAULT_Q + 'mmでやり直します');
      window._vertexQuantMm = DEFAULT_Q;
      try { return await orig.apply(this, arguments); }
      finally { window._vertexQuantMm = 0; }
    };
  }

  // 3D生成に入る入口。runCalcは計算(合体の事前チェック等)、initThree_watertightは3D表示の構築(runCalcの中で setTimeout 80ms 後に呼ばれるので、runCalcを包むだけでは足りない)、
  //   handle3DBuildFailureは失敗時の切り分け、buildVoldiaGLBBytesはGLB/データ出力で3Dを作り直す時。全部同じ量子化にそろえる。
  ['runCalc', 'initThree_watertight', 'handle3DBuildFailure', 'buildVoldiaGLBBytes'].forEach(wrapScope);
  ['buildManifoldUnionGeom', 'buildSimpleExtrudeGeom'].forEach(wrapLeaf);
  console.log('[QUANT0] r001 読み込み完了 (3D生成の頂点量子化を0にします。window._quant0For3D=false で従来どおり)');
})();
