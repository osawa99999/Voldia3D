// voldia_sliverfix.js r001(59回目): 土量計算(Land Logic)の出力 3D_DXF・GLB・LANDXML の直前に挟む「スリバー(高さ1mm未満の細い三角形)除去」の共通部品。
//   目的: 幅0.000007m(7μm)のような細い三角形が出力に残る問題の解消。重機MGが誤認するTINは商品にならない(マスターの最終目標=LANDXML)。
//   方式: ★頂点の座標は一切動かさない。三角形の「つなぎ方」だけを直す=XMLの0.1mm格子の上に乗ったまま直る(丸め直しで新しいスリバーが出ない)。
//     ・平ら型(長い辺の上に頂点がほぼ乗っている形): 最長辺の向こう側の三角形とペアで、辺を付け替える(フリップ)。面数は変わらず、形も変わらない。
//       向こう側が無い(縁)時は、その三角形をそのまま捨てる(縁の線は元の形のまま)。
//     ・針型(短い辺が1mm未満): 短い辺をつぶして頂点を1つにまとめる(エッジコラプス)。面は減る。頂点の移動は1mm未満(片方の頂点がもう片方へ)。
//   安全装置: 向きが大きく変わる(法線の内積<0.3)操作・非多様体になる操作・位相が壊れる操作(リンク条件)はしない。直せない形はそのまま残す(増やさない)。
//   しきい値: 既定 高さ1mm(window._sliverFixTolMm で変更可)。「高さ」=三角形の最長辺から向かい側の頂点までの距離。
//   即時切り戻し: コンソールで window._sliverFix=false (次の出力から従来どおり)。このscript行を消しても従来に戻る。
//   呼び出し元(voldia_landlogic.js r022): GLB・3D_DXFは _sliverFixApply(positions, indices, ラベル) / LANDXMLは _llMeshToLandXML の中で _sliverFixFaces(verts, faces)。
//   対象外: 通常計算(土量計算でない)のDXF/GLB・3D表示・配置モードの地形(buildVoldiaGLBBytes)は触らない。
(function(){
  'use strict';

  function _tolM(){ const mm = (typeof window._sliverFixTolMm === 'number' && window._sliverFixTolMm > 0) ? window._sliverFixTolMm : 1; return mm / 1000; }
  function _enabled(){ return window._sliverFix !== false; }

  // P: x,y,z が連続した配列(Float32Array可・変更しない)。faces: [[a,b,c],...](0始まり)。戻り: {faces, stats}
  function fixFaces(P, faces, tol){
    const nV = P.length / 3, K = nV + 1;
    const tris = faces.map(function(f){ return [f[0], f[1], f[2]]; });
    const emap = new Map();                 // 辺(小,大) → 三角形番号の配列
    const vt = new Array(nV);               // 頂点 → 三角形番号のSet
    for(let i = 0; i < nV; i++) vt[i] = new Set();
    const ek = function(u, v){ return u < v ? u * K + v : v * K + u; };
    function addT(i){
      const t = tris[i];
      for(let k = 0; k < 3; k++){
        const a = t[k], b = t[(k + 1) % 3], key = ek(a, b);
        let l = emap.get(key); if(!l){ l = []; emap.set(key, l); }
        l.push(i); vt[a].add(i);
      }
    }
    function delT(i){
      const t = tris[i];
      for(let k = 0; k < 3; k++){
        const a = t[k], b = t[(k + 1) % 3], key = ek(a, b), l = emap.get(key);
        if(l){ const j = l.indexOf(i); if(j >= 0) l.splice(j, 1); if(!l.length) emap.delete(key); }
        vt[a].delete(i);
      }
      tris[i] = null;
    }
    for(let i = 0; i < tris.length; i++) addT(i);

    function cross(a, b, c){
      const ax = P[a*3], ay = P[a*3+1], az = P[a*3+2];
      const ux = P[b*3] - ax, uy = P[b*3+1] - ay, uz = P[b*3+2] - az, vx = P[c*3] - ax, vy = P[c*3+1] - ay, vz = P[c*3+2] - az;
      return [uy*vz - uz*vy, uz*vx - ux*vz, ux*vy - uy*vx];
    }
    function len(a, b){ const dx = P[a*3] - P[b*3], dy = P[a*3+1] - P[b*3+1], dz = P[a*3+2] - P[b*3+2]; return Math.sqrt(dx*dx + dy*dy + dz*dz); }
    function hOf(a, b, c){
      const n = cross(a, b, c), area2 = Math.sqrt(n[0]*n[0] + n[1]*n[1] + n[2]*n[2]);
      const L = Math.max(len(a, b), len(b, c), len(c, a));
      return L > 0 ? area2 / L : 0;
    }
    function unitN(a, b, c){ const n = cross(a, b, c), l = Math.sqrt(n[0]*n[0] + n[1]*n[1] + n[2]*n[2]); return l > 0 ? [n[0]/l, n[1]/l, n[2]/l] : null; }
    function dotOK(n1, n2){ return !!(n1 && n2) && (n1[0]*n2[0] + n1[1]*n2[1] + n1[2]*n2[2]) >= 0.3; }
    function nbrs(x){ const s = new Set(); vt[x].forEach(function(j){ const t = tris[j]; for(let k = 0; k < 3; k++) if(t[k] !== x) s.add(t[k]); }); return s; }
    function isBoundaryV(x){
      let b = false;
      vt[x].forEach(function(j){ if(b) return; const t = tris[j]; for(let k = 0; k < 3; k++){ if(t[k] !== x) continue; const l1 = emap.get(ek(x, t[(k+1)%3])), l2 = emap.get(ek(x, t[(k+2)%3])); if((l1 && l1.length === 1) || (l2 && l2.length === 1)) b = true; } });
      return b;
    }

    const st = { slivers0: 0, slivers1: 0, flip: 0, collapse: 0, dropBoundary: 0, skip: 0, maxMoveM: 0 };
    const sliverNow = function(i){ const t = tris[i]; return !!t && hOf(t[0], t[1], t[2]) < tol; };
    for(let i = 0; i < tris.length; i++) if(sliverNow(i)) st.slivers0++;
    if(!st.slivers0){ st.slivers1 = 0; return { faces: faces, stats: st, changed: false }; }

    function collapse(i, k){
      const t = tris[i], u = t[k], v = t[(k + 1) % 3];
      const S = (emap.get(ek(u, v)) || []).slice();
      if(S.length < 1 || S.length > 2) return false;
      const opp = new Set(); S.forEach(function(j){ tris[j].forEach(function(w){ if(w !== u && w !== v) opp.add(w); }); });
      const nu = nbrs(u), nv = nbrs(v); let common = 0, bad = false;
      nu.forEach(function(w){ if(nv.has(w)){ common++; if(!opp.has(w)) bad = true; } });
      if(bad || common !== opp.size) return false;                      // リンク条件(位相が壊れる)
      const bu = isBoundaryV(u), bv = isBoundaryV(v);
      if(bu && bv && S.length === 2) return false;                      // 縁の2点を内側の辺でつなぐと縁が閉じてしまう
      let keep, move;
      if(bu && !bv){ keep = u; move = v; } else if(bv && !bu){ keep = v; move = u; } else { keep = vt[u].size >= vt[v].size ? u : v; move = keep === u ? v : u; }
      const SS = new Set(S), repl = [];
      for(const j of vt[move]){
        if(SS.has(j)) continue;
        const o = tris[j], nw = o.map(function(x){ return x === move ? keep : x; });
        if(new Set(nw).size < 3) return false;
        if(!dotOK(unitN(o[0], o[1], o[2]), unitN(nw[0], nw[1], nw[2]))) return false;   // 向きが大きく変わる(折り返し)はしない
        repl.push([j, nw]);
      }
      S.forEach(function(j){ delT(j); });
      repl.forEach(function(r){ delT(r[0]); tris[r[0]] = r[1]; addT(r[0]); });
      st.collapse++; const mv = len(u, v); if(mv > st.maxMoveM) st.maxMoveM = mv;
      return true;
    }

    function flip(i, k, h){
      const t = tris[i], u = t[k], v = t[(k + 1) % 3], m = t[(k + 2) % 3];
      const others = (emap.get(ek(u, v)) || []).filter(function(j){ return j !== i; });
      if(others.length === 0){ delT(i); st.dropBoundary++; return true; }   // 縁の細い三角形: そのまま捨てる(縁の線は元の形)
      if(others.length !== 1){ st.skip++; return false; }                    // 3枚以上が1本の辺を共有(非多様体)=触らない
      const j = others[0], nt = tris[j];
      let kk = -1; for(let q = 0; q < 3; q++){ const a = nt[q], b = nt[(q + 1) % 3]; if((a === u && b === v) || (a === v && b === u)){ kk = q; break; } }
      if(kk < 0) return false;
      const p = nt[kk], q2 = nt[(kk + 1) % 3], x = nt[(kk + 2) % 3];
      if(x === m || emap.has(ek(m, x))) return false;                        // 新しい辺(m,x)が既にある=重なるのでしない
      const A = [p, m, x], B = [m, q2, x];
      if(Math.min(hOf(A[0], A[1], A[2]), hOf(B[0], B[1], B[2])) <= h) return false;   // 良くならないなら付け替えない
      const n0 = unitN(nt[0], nt[1], nt[2]);
      if(!dotOK(n0, unitN(A[0], A[1], A[2])) || !dotOK(n0, unitN(B[0], B[1], B[2]))) return false;
      delT(i); delT(j); tris[i] = A; addT(i); tris[j] = B; addT(j);
      st.flip++;
      return true;
    }

    for(let pass = 0; pass < 20; pass++){
      const cand = [];
      for(let i = 0; i < tris.length; i++){ const t = tris[i]; if(!t) continue; const h = hOf(t[0], t[1], t[2]); if(h < tol) cand.push([h, i]); }
      if(!cand.length) break;
      cand.sort(function(a, b){ return a[0] - b[0]; });
      let changed = false;
      for(const c of cand){
        const i = c[1], t = tris[i]; if(!t) continue;
        const h = hOf(t[0], t[1], t[2]); if(h >= tol) continue;
        const e = [len(t[0], t[1]), len(t[1], t[2]), len(t[2], t[0])];
        let kmin = 0, kmax = 0; for(let k = 1; k < 3; k++){ if(e[k] < e[kmin]) kmin = k; if(e[k] > e[kmax]) kmax = k; }
        if(e[kmin] < tol && collapse(i, kmin)){ changed = true; continue; }
        if(flip(i, kmax, h)) changed = true;
      }
      if(!changed) break;
    }
    const out = []; for(let i = 0; i < tris.length; i++){ const t = tris[i]; if(!t) continue; out.push(t); if(hOf(t[0], t[1], t[2]) < tol) st.slivers1++; }
    return { faces: out, stats: st, changed: true };
  }

  function _log(label, st, nBefore, nAfter){
    console.log('[SLIVER-FIX] ' + label + ': 三角形 ' + nBefore + '→' + nAfter + ' / 高さ' + (_tolM() * 1000) + 'mm未満のスリバー ' + st.slivers0 + '→' + st.slivers1 +
      ' (辺の付け替え=' + st.flip + ' つぶし=' + st.collapse + ' 縁で捨てた=' + st.dropBoundary + ' 触れない=' + st.skip + ' / 頂点の最大移動=' + (st.maxMoveM * 1000).toFixed(3) + 'mm)');
  }

  // GLB・3D_DXF用。positions=Float32Array(x,y,z[m])・indices=Uint32Array。直す物が無い/切り戻し中は null を返す(呼び出し側は元のまま使う)。
  window._sliverFixApply = function(positions, indices, label){
    if(!_enabled()) return null;
    try{
      const nT = Math.floor(indices.length / 3), faces = new Array(nT);
      for(let i = 0; i < nT; i++) faces[i] = [indices[i*3], indices[i*3+1], indices[i*3+2]];
      const r = fixFaces(positions, faces, _tolM());
      if(!r.changed){ console.log('[SLIVER-FIX] ' + label + ': スリバーなし(三角形' + nT + ')'); return null; }
      const used = new Map(), np = [], ni = new Uint32Array(r.faces.length * 3);
      r.faces.forEach(function(f, fi){ for(let k = 0; k < 3; k++){ const o = f[k]; let id = used.get(o); if(id === undefined){ id = used.size; used.set(o, id); np.push(positions[o*3], positions[o*3+1], positions[o*3+2]); } ni[fi*3+k] = id; } });
      _log(label, r.stats, nT, r.faces.length);
      window._lastSliverFixStats = r.stats;
      return { positions: new Float32Array(np), indices: ni, stats: r.stats };
    }catch(err){ console.warn('[SLIVER-FIX] ' + label + ' で例外のため元のまま出力します:', err); return null; }
  };

  // LANDXML用。verts=[{n,e,z,...}](0.1mm丸め済み)・faces=[[a,b,c],...](1始まり)。変更後の faces(1始まり)を返す。直す物が無い/切り戻し中は null。
  window._sliverFixFaces = function(verts, faces){
    if(!_enabled()) return null;
    try{
      const P = new Float64Array(verts.length * 3);
      for(let i = 0; i < verts.length; i++){ P[i*3] = verts[i].e; P[i*3+1] = verts[i].n; P[i*3+2] = verts[i].z; }
      const f0 = faces.map(function(f){ return [f[0] - 1, f[1] - 1, f[2] - 1]; });
      const r = fixFaces(P, f0, _tolM());
      if(!r.changed){ console.log('[SLIVER-FIX] LANDXML: スリバーなし(三角形' + faces.length + ')'); return null; }
      _log('LANDXML', r.stats, faces.length, r.faces.length);
      window._lastSliverFixStats = r.stats;
      return { faces: r.faces.map(function(f){ return [f[0] + 1, f[1] + 1, f[2] + 1]; }), stats: r.stats };
    }catch(err){ console.warn('[SLIVER-FIX] LANDXML で例外のため元のまま出力します:', err); return null; }
  };
  window._sliverFixCore = fixFaces;   // 検証用
})();
