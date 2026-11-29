// voldia_lowzoomcache.js — 低ズーム用の縮小キャッシュ(LowZoomCache) 53回目(議題A)
// 姉妹アプリArecal(Arecal_Touch_A112)の LZC-BEGIN〜LZC-END をそのまま移植(中身は無改造。直す時はVoldia側だけで直さずマスターに報告してArecalにも反映)。
// アダプタ(create の引数と rebuild/update の呼び出し箇所)は js/voldia_main.js 側。読込順: voldia_main.js より前。
// ==== LZC-BEGIN (A112) ============================================================
//  LowZoomCache: 低ズーム(全体表示など)用の縮小キャッシュ  ※自己完結モジュール(Voldia等へ移植可)
//  ・元canvas(source)から 1/2, 1/4, 1/8 の縮小canvasを作り、ズームに応じて重ねて表示する。
//  ・元canvasは消さない(visibility:hiddenにするだけ)ので、座標・出力・拡大鏡・スナップは一切変わらない。
//  ・元canvasのCSS(transform/filter/opacity)は MutationObserver で自動的に写す。
//  ・元canvasの width/height が変わったら自動で無効化(=従来表示に戻る)。内容を描き直したら rebuild() を呼ぶ。
//  ・安全側設計: キャッシュが無い/作成中/無効のときは従来どおり元canvasが表示される。
//  接点(アダプタ): ①create({source,enabled,log}) ②ズーム変更時 update(zoom) ③描画完了時 rebuild()
const LowZoomCache=(function(){
  function create(opt){
    const src=opt.source;
    const maxLv=opt.maxLevels||3, minPx=opt.minPx||256;
    const hys=(opt.hysteresis!=null)?opt.hysteresis:0.08; // 切替のヒステリシス(log2単位)。ちらつき防止
    const bias=opt.bias||0;                                // +で縮小キャッシュを早めに使う(やや甘くなる)/-で遅く
    const idPrefix=opt.idPrefix||'lzc-';
    const enabled=(typeof opt.enabled==='function')?opt.enabled:function(){return true;};
    const log=(typeof opt.log==='function')?opt.log:function(){};
    let lv=[], cur=0, token=0, timer=0, lastZoom=1, srcW=0, srcH=0, mo=null;
    function _dpr(){return (typeof window!=='undefined'&&window.devicePixelRatio)||1;}
    function _clear(){
      if(timer){clearTimeout(timer);timer=0;}
      token++;
      for(let i=0;i<lv.length;i++){const c=lv[i]; if(c.parentNode)c.parentNode.removeChild(c); c.width=0;c.height=0;}
      lv=[];cur=0;
    }
    // 現在のレベルだけ表示し、元canvasのstyleを写す。値が同じなら代入しない(MutationObserverの空回り防止)
    function _show(){
      for(let i=0;i<lv.length;i++){
        const on=(i+1===cur), st=lv[i].style, d=on?'':'none';
        if(st.display!==d)st.display=d;
        if(on){
          const s=src.style;
          if(st.transform!==s.transform)st.transform=s.transform;
          if(st.filter!==s.filter)st.filter=s.filter;
          if(st.opacity!==s.opacity)st.opacity=s.opacity;
        }
      }
      const vis=cur>0?'hidden':'';
      if(src.style.visibility!==vis)src.style.visibility=vis;
    }
    // ズームから使うレベルを決める。レベルk(1/2^k)は「画面解像度以上」を保てる f>=k のときだけ使う
    function update(zoom){
      if(typeof zoom==='number'&&zoom>0)lastZoom=zoom;
      if(!lv.length){cur=0;_show();return;}
      const f=Math.log2(1/(lastZoom*_dpr()))+bias;
      let L=cur;
      while(L<lv.length&&f>=L+1+hys)L++;
      while(L>0&&f<L-hys)L--;
      cur=L;
      _show();
    }
    // 元canvasの内容を描き終えたら呼ぶ。以前のキャッシュを破棄して、縮小を非同期で順に作る
    function rebuild(){
      _clear();
      if(mo)mo.takeRecords(); // 呼び出し前に起きた width/height 変更は、この再構築で面倒を見るので無効化させない
      srcW=src.width|0;srcH=src.height|0;
      _show();
      if(!enabled()||srcW<minPx*2||srcH<minPx*2)return;
      const my=token;let i=1;
      function step(){
        timer=0;
        if(my!==token)return;
        const w=Math.ceil(srcW/Math.pow(2,i)), h=Math.ceil(srcH/Math.pow(2,i));
        if(i>maxLv||Math.min(w,h)<minPx){
          try{
            let b=0;for(let k=0;k<lv.length;k++)b+=lv[k].width*lv[k].height*4;
            log('[A112] lowzoom cache: '+lv.length+'段 '+lv.map(function(c){return c.width+'x'+c.height;}).join(' / ')+' (+'+Math.round(b/1048576)+'MB)');
          }catch(_e){}
          return;
        }
        const prev=(i===1)?src:lv[i-2];
        const c=document.createElement('canvas');
        c.width=w;c.height=h;c.id=idPrefix+i;
        const x=c.getContext('2d');
        x.imageSmoothingEnabled=true;
        if('imageSmoothingQuality' in x)x.imageSmoothingQuality='high';
        x.drawImage(prev,0,0,prev.width,prev.height,0,0,w,h);
        const st=c.style;
        st.position='absolute';st.left='0';st.top='0';st.transformOrigin='0 0';
        st.pointerEvents='none';st.imageRendering='auto'; // 元canvasはpixelated。縮小側は通常の補間で滑らかに
        st.zIndex=src.style.zIndex||'1';
        st.width=src.style.width||(srcW+'px');st.height=src.style.height||(srcH+'px');
        st.display='none';
        const ref=lv.length?lv[lv.length-1]:src;
        ref.parentNode.insertBefore(c,ref.nextSibling);
        lv.push(c);i++;
        update();
        timer=setTimeout(step,0);
      }
      timer=setTimeout(step,30);
    }
    if(typeof MutationObserver!=='undefined'){
      mo=new MutationObserver(function(recs){
        for(let k=0;k<recs.length;k++){
          const n=recs[k].attributeName;
          if(n==='width'||n==='height'){_clear();_show();return;} // 描き直し中の古いキャッシュを出さない
        }
        _show(); // style変更(transform/filter/opacity/cssText再設定)に追従
      });
      mo.observe(src,{attributes:true,attributeFilter:['style','width','height']});
    }
    return {update:update,rebuild:rebuild,invalidate:function(){_clear();_show();},
            info:function(){return {levels:lv.length,cur:cur,sizes:lv.map(function(c){return [c.width,c.height];})};}};
  }
  return {create:create};
})();
// ==== LZC-END =====================================================================
