// voldia_test_linewidth.js — 【テスト用・あとで外す】PDF描画の「極細線の最低線幅」(PDF_MIN_LINE_PT)を画面のスライダーで変えて見比べるためのもの。 53回目
// 外し方: ①このファイルを消す ②Voldia_v0182.html の <script src="js/voldia_test_linewidth.js"> の1行を消す ③js/voldia_main.js の `let PDF_MIN_LINE_PT` を `const` に戻す(戻さなくても動く)。
// 動き: 右パネルの一番下に「【テスト】PDFの最低線幅」を追加。スライダーを離すと、今のPDFを描き直す(縮小キャッシュも作り直し)。値はこのブラウザに覚えておき、次回起動・次のPDF読込にも使う。
//  ・描き直しは「今開いているPDFのページ」を同じ大きさで描くだけ。図形・座標・縮尺・ズームは変わらない。
//  ・回転の焼き込み後や、Vold(背景画像)・方眼紙では描き直せない(次に読み込むPDFから反映)。
(function(){
  'use strict';
  const KEY='voldia_test_minlinept';
  const sb=document.getElementById('sb');
  if(!sb||typeof PDF_MIN_LINE_PT==='undefined')return;
  try{ const sv=parseFloat(localStorage.getItem(KEY)); if(isFinite(sv)&&sv>=0&&sv<=2)PDF_MIN_LINE_PT=sv; }catch(_e){}
  const card=document.createElement('div');card.className='card';card.id='test-lw-card';card.style.cssText='font-size:.78em;line-height:1.7;border:1px dashed #b06;';
  card.innerHTML='<div style="color:#f6a;font-weight:700;margin-bottom:4px;">【テスト】PDFの最低線幅</div>'
   +'<div style="display:flex;align-items:center;gap:8px;"><input type="range" id="test-lw-slider" min="0" max="1" step="0.05" style="flex:1;"><span id="test-lw-val" style="min-width:92px;text-align:right;color:#cde;"></span></div>'
   +'<div style="display:flex;gap:6px;margin-top:4px;"><button type="button" id="test-lw-reset" style="flex:1;padding:3px;font-size:.95em;color:#cde;background:#2a2a3a;border:1px solid #556;border-radius:5px;cursor:pointer;">0.5に戻す</button><button type="button" id="test-lw-zero" style="flex:1;padding:3px;font-size:.95em;color:#cde;background:#2a2a3a;border:1px solid #556;border-radius:5px;cursor:pointer;">0(元の線幅)</button></div>'
   +'<div id="test-lw-note" style="color:#999;margin-top:4px;">離すと描き直します。上げるほど細線が太く濃くなります。</div>';
  sb.appendChild(card);
  const sl=card.querySelector('#test-lw-slider'),val=card.querySelector('#test-lw-val'),note=card.querySelector('#test-lw-note');
  function label(){ val.textContent=PDF_MIN_LINE_PT.toFixed(2)+'pt (≒'+(PDF_MIN_LINE_PT*RS).toFixed(1)+'px)'; }
  sl.value=PDF_MIN_LINE_PT;label();
  let busy=false,again=false;
  async function rerender(){
    if(busy){again=true;return;}
    if(!pdfDoc||!_rotPage){note.textContent='今は描き直せません(PDF未読込/Vold/方眼紙)。次に読み込むPDFから反映されます。';return;}
    busy=true;
    try{
      const vp=_rotPage.getViewport({scale:RS});
      if(Math.abs(vp.width-pdfCv.width)>2||Math.abs(vp.height-pdfCv.height)>2){note.textContent='回転の焼き込み後は描き直せません。PDFを読み込み直してください。';return;}
      note.textContent='描き直し中…';document.getElementById('loading').style.display='block';
      const orig=pdfCtx.__proto__.stroke;
      pdfCtx.stroke=function(){ if(this.lineWidth<PDF_MIN_LINE_PT)this.lineWidth=PDF_MIN_LINE_PT; orig.apply(this,arguments); };
      try{ await _rotPage.render({canvasContext:pdfCtx,viewport:vp}).promise; } finally{ delete pdfCtx.stroke; }
      try{_lzc.rebuild();}catch(_e){}
      note.textContent='反映しました: '+PDF_MIN_LINE_PT.toFixed(2)+'pt';
    }catch(err){ note.textContent='描き直しに失敗: '+err.message; }
    finally{ document.getElementById('loading').style.display='none';busy=false; if(again){again=false;rerender();} }
  }
  function apply(v){ PDF_MIN_LINE_PT=v;sl.value=v;label(); try{localStorage.setItem(KEY,String(v));}catch(_e){} rerender(); }
  sl.addEventListener('input',()=>{PDF_MIN_LINE_PT=parseFloat(sl.value);label();});
  sl.addEventListener('change',()=>apply(parseFloat(sl.value)));
  card.querySelector('#test-lw-reset').addEventListener('click',()=>apply(0.5));
  card.querySelector('#test-lw-zero').addEventListener('click',()=>apply(0));
  window._testLwRerender=rerender; // 動作確認用
})();
