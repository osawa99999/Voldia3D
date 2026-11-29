// voldia_manualdl.js — 「マニュアルダウンロード」ボタン 53回目(議題B)
// 姉妹アプリArecal(Arecal_Touch_A112 の A093〜A100)のマニュアルDL(確認中バー→「○年○月○日版の…ダウンロードしますか？」→ブラウザ標準のDL)をそのまま移植。
// 中身(manualInfo〜クリック処理)は無改造。Arecalとの差=ファイル名(MANUAL_FILE)・ボタンの置き場所(#hg-btn-row=右パネル下)だけ。直す時はVoldia側だけで直さずマスターに報告。
// 並び: [簡単な説明（F1）=HelpGuideが作る #hg-work-btn] [マニュアルダウンロード=ここで作る #manual-dl-btn]。読込順: voldia_helpguide.js より後。
(function(){
  'use strict';
  const MANUAL_FILE='voldia_manual.pdf'; // アプリ(HTML)と同じフォルダに置く
  const row=document.getElementById('hg-btn-row');
  if(!row)return;
  const touch=/iPhone|iPad|Android/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Mac/.test(navigator.platform)); // HelpGuideのisTouchと同じ
  const toast=function(m,d){ if(typeof window.toast==='function')window.toast(m,d); else console.log('[manualdl]',m); };
  // 「簡単な説明（F1）」ボタンはPCだけ2行(簡単な説明/（F1）)にして、マニュアルDLボタンと高さ・見た目を揃える(Arecalと同じ表記)
  const wb=document.getElementById('hg-work-btn');
  if(wb&&!touch)wb.innerHTML='簡単な説明<br>（F1）';
  const mb=document.createElement('button');mb.id='manual-dl-btn';mb.type='button';
  mb.innerHTML='マニュアル<br>ダウンロード';
    // A100: マニュアルDL。①「最新版を確認中…」(プログレスバー＋キャンセル) → ②日付が取れたら「○年○月○日版の/マニュアルをダウンロードしますか？」
    // 日付はPDF内メタデータの保存日時。PDF全体は落とさず、pdf.jsの部分読み込み(Range)で必要な所だけ取得する。
    const manualInfo=(url)=>{
      let task=null;
      const promise=(async()=>{
        try{
          if(typeof pdfjsLib==='undefined')return{date:'',missing:false};
          task=pdfjsLib.getDocument({url:url,rangeChunkSize:65536,disableAutoFetch:true});
          const doc=await Promise.race([task.promise,new Promise((_,rj)=>setTimeout(()=>rj(new Error('timeout')),20000))]);
          let info={};try{info=(await doc.getMetadata()).info||{};}catch(e){}
          try{doc.destroy();}catch(e){}
          const s=String(info.ModDate||info.CreationDate||'');
          const m=s.match(/D:(\d{4})(\d{2})(\d{2})/);
          if(!m)return{date:'',missing:false};
          const y=+m[1],mo=+m[2],d=+m[3];
          if(y<2000||mo<1||mo>12||d<1||d>31)return{date:'',missing:false};
          return{date:y+'年'+mo+'月'+d+'日版',missing:false};
        }catch(e){
          try{if(task)task.destroy();}catch(_){}
          return{date:'',missing:!!(e&&e.name==='MissingPDFException')};
        }
      })();
      return{promise,cancel:()=>{try{if(task)task.destroy();}catch(e){}}};
    };
    const BOX='background:#1e1e2e;border:1px solid #4488cc;border-radius:10px;padding:28px 32px;min-width:320px;text-align:center;';
    const P_ST='color:#cde;font-size:.97em;white-space:pre-wrap;margin:0 0 20px;';
    const B_NO='padding:8px 28px;background:#333;border:1px solid #666;color:#CACACA;border-radius:6px;cursor:pointer;';
    const B_YES='padding:8px 28px;background:#1a55cc;border:1px solid #4488ff;color:#fff;border-radius:6px;cursor:pointer;';
    let mdKey=null;
    const mdOverlay=()=>{
      let d=document.getElementById('_manualDl');
      if(!d){d=document.createElement('div');d.id='_manualDl';
        d.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:99000;display:flex;align-items:center;justify-content:center;';
        document.body.appendChild(d);}
      d.style.display='flex';return d;
    };
    const mdKeyOn=()=>{
      if(mdKey)return;
      mdKey=e=>{
        const k=(e.key||'').toLowerCase();let ids=null;
        if(k==='escape')ids=['_md_no','_md_cancel'];
        else if(!touch&&k==='y')ids=['_md_yes'];
        else if(!touch&&k==='n')ids=['_md_no'];
        if(!ids)return;
        const btn=ids.map(i=>document.getElementById(i)).find(Boolean);
        if(!btn)return;
        e.preventDefault();e.stopPropagation();btn.click();
      };
      document.addEventListener('keydown',mdKey,true);
    };
    const mdClose=()=>{
      const d=document.getElementById('_manualDl');if(d)d.style.display='none';
      if(mdKey){document.removeEventListener('keydown',mdKey,true);mdKey=null;}
    };
    mb.addEventListener('click',()=>{
      if(mb.disabled)return;
      mb.disabled=true; // 連打防止(キャンセル/「いいえ」で再び押せる)
      const fname=MANUAL_FILE, base='./'+fname;
      const dl=(target)=>{const a=document.createElement('a');a.href=base+'?t='+Date.now();a.download=fname;if(target)a.target=target;a.rel='noopener';document.body.appendChild(a);a.click();a.remove();};
      if(location.protocol==='file:'){dl('_blank');return;} // ローカル実行時は日付を読めないので従来どおり開く
      let alive=true;
      const info=manualInfo(base+'?t='+Date.now());
      // ① 確認中(プログレスバー＋キャンセル)
      const d=mdOverlay();
      d.innerHTML='<div style="'+BOX+'"><p style="'+P_ST+'">マニュアルの最新版を確認中…</p>'
        +'<div class="mdl-bar"><i></i></div>'
        +'<div style="display:flex;gap:12px;justify-content:center;"><button id="_md_cancel" style="'+B_NO+'">キャンセル</button></div></div>';
      mdKeyOn();
      document.getElementById('_md_cancel').onclick=()=>{alive=false;info.cancel();mdClose();mb.disabled=false;};
      // 確認が一瞬で終わっても「確認している」ことが見えるよう、最短0.7秒は表示する
      Promise.all([info.promise,new Promise(r=>setTimeout(r,700))]).then(([r])=>{
        if(!alive)return;
        if(r.missing){mdClose();mb.disabled=false;toast('⚠ マニュアルが見つかりません',3000);return;}
        // ② 日付が取れたら確認(取れなければ日付なしで確認)
        const msg=(r.date?r.date+'の\n':'')+'マニュアルをダウンロードしますか？';
        d.innerHTML='<div style="'+BOX+'"><p style="'+P_ST+'"></p>'
          +'<div style="display:flex;gap:12px;justify-content:center;">'
          +'<button id="_md_no" style="'+B_NO+'">キャンセル</button><button id="_md_yes" style="'+B_YES+'">OK</button></div></div>';
        d.querySelector('p').textContent=msg;
        document.getElementById('_md_no').onclick=()=>{alive=false;mdClose();mb.disabled=false;};
        document.getElementById('_md_yes').onclick=()=>{alive=false;mdClose();dl();toast('⬇ マニュアルのダウンロードを開始しました',2500);}; // 保存はブラウザ標準のダウンロードに任せる
      });
    });
  row.appendChild(mb);
})();
