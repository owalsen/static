/* 거울전쟁 디펜스 — 순위·기록 올리기 (2026-11-18 사용자 요청, README 248)
   서버: Cloudflare Workers + D1 (analysis/cloud/rank — worker.js·schema.sql). 순위 기준 = 클리어 시간(빠른 순), 같으면 남은 기지 체력.
   기기마다 진영·스테이지별 가장 빠른 기록 하나만 남는다. 시즌 구분 없음(버전은 참고로만 보낸다), 조작 방지 없음(사용자 결정).
   보내는 것: 닉네임(12자), 무작위 기기 ID(localStorage — 개인정보 아님), 진영·스테이지, 시간·남은 기지 체력·잃은 아군·처치, 소환 집계, 고른 카드, 버전.
   화면: 게임 캔버스 위에 뜨는 DOM 창(닉네임을 입력받아야 해서 캔버스가 아니라 DOM). 여는 곳 = 스테이지 고르기의 [순위 보기], 끝난 화면의 [기록 올리기 · 순위].
   defense.js 쪽 연결: this._rankShow(이겼는가) · this.rankOpen(떠 있는 동안 단축키 막기) · this.rankBtn */
(function (root) {
  'use strict';
  var MWE = root.MWE, DG = MWE && MWE.DefenseGame; if (!DG || !root.document) return;
  var P = DG.prototype, doc = root.document;
  var API = 'https://mw-rank.zardbird.workers.dev';           // 배포한 Workers 주소 (analysis/cloud/rank)
  var VER = '350';                                           // 게임 버전 = README 번호 (참고용 — 밸런스를 바꾼 배포 때 올린다)
  DG.RANK = { api: API, ver: VER, surv: true };   /* surv = 서바이벌 판을 서버가 받는가 — 워커(cloud/rank/worker.js, README 350)를 2026-11-23 에 올려서 켰다. false 면 서바이벌 탭과 끝 화면 버튼이 나오지 않는다 */
  var LS = { nick: 'mwdef.nick', did: 'mwdef.did' };
  function lsGet(k) { try { return root.localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { root.localStorage.setItem(k, v); } catch (e) {} }
  function did() { var d = lsGet(LS.did); if (!/^[A-Za-z0-9_-]{8,40}$/.test(d)) { d = ''; var A = 'abcdefghijklmnopqrstuvwxyz0123456789'; for (var i = 0; i < 20; i++) d += A[Math.floor(Math.random() * A.length)]; lsSet(LS.did, d); } return d; }
  function mmss(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  /* 서바이벌 기록의 표시 (README 417): time 1~600 = 버틴 시간 · 601 = 보스전에서 쓰러짐(base = 보스에게 준 피해) · 2001~ = 보스 처치(3000 − 걸린 초) */
  function svTime(t, base) { t = Math.round(t); return t >= 2000 ? '보스전 클리어 ' + mmss(3000 - t) : t > 600 ? (base != null ? '보스전 ' + Number(base).toLocaleString() : '보스전') : mmss(t); }
  /* 칭호 (README 733): 서바이벌 기록으로 서버가 계산한 모양 — 능력치와 상관없다. 1 10분 완주 · 2 보스전 · 3 보스 처치 · 4 전천후(네 갈래 모두 10분 완주 이상). 대화방도 같은 걸 쓴다 */
  var TI = [null, ['10분 완주', '#9fd0a0'], ['보스전', '#9cc0ff'], ['보스 처치', '#ffb35a'], ['전천후', '#ffd36e']];
  DG.RANK.ti = function (n, sz) { var t = TI[n | 0]; if (!t) return null; var e = doc.createElement('span'); e.textContent = t[0]; e.style.cssText = 'color:' + t[1] + ';font-size:' + (sz || 10) + 'px;border:1px solid ' + t[1] + ';padding:0 3px;margin-right:4px;white-space:nowrap;opacity:.9;'; return e; };
  function el(tag, css, txt) { var e = doc.createElement(tag); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; return e; }
  function call(method, path, body) {
    var AU = root.MWE && root.MWE.SurvAuth, hd = body ? { 'Content-Type': 'application/json' } : {}; if (AU) hd = AU.hdr(hd);   /* 계정이면 토큰을 싣는다 (README 731) */
    return root.fetch(DG.RANK.api + path, { method: method, headers: hd, body: body ? JSON.stringify(body) : undefined }).then(function (r) { return r.json(); });
  }

  /* 이번 판의 기록 (이긴 화면에서만) */
  P._rankResult = function () {
    if (this.screen !== 'win' || !this.rep) return null;
    var R = this.rep, units = Object.keys(R.sum).map(function (k) { return [R.sum[k].name, R.sum[k].n]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 40);
    return { fac: this.faction, stage: this.stageI, time: Math.max(1, Math.round(R.end)), base: Math.max(0, Math.ceil(this.baseHp)), lost: R.lost || 0, kills: this.kills || 0, units: units, cards: (R.cards || []).slice(0, 60) };
  };

  /* 547번(2026-12-04 사용자 "명예의 전당 모달도 게임풍으로"): 창·단추의 바탕을 게임 화면과 같은 원작 틀(_plate)로 — 틀을 작은 캔버스에 한 번 그려 CSS border-image 로 늘려 쓴다 */
  var plateCss = function (g, bw) { var cv = doc.createElement('canvas'), old = g.ctx; cv.width = cv.height = 96; g.ctx = cv.getContext('2d'); try { g._plate(0, 0, 96, 96, 6, false); } finally { g.ctx = old; } return 'border:' + bw + 'px solid transparent;border-image:url(' + cv.toDataURL() + ') 32 fill / ' + bw + 'px stretch;'; };
  var BTN0 = 'font:bold 13px MWFont,sans-serif;padding:2px 6px;background:none;color:#ffd36e;cursor:pointer;', BTN = BTN0;
  var TAB0 = 'font:12px MWFont,sans-serif;padding:1px 4px;background:none;color:#a08f6c;cursor:pointer;white-space:nowrap;', TAB = TAB0;
  var TAB_ON0 = 'font:12px MWFont,sans-serif;padding:1px 4px;background:none;color:#ffe9b0;cursor:pointer;white-space:nowrap;filter:brightness(1.45);', TAB_ON = TAB_ON0;   /* 552번: 탭도 원작 틀 — 고른 탭은 밝게 */

  /* 순위 창을 연다. won = 이긴 화면에서 열었다(이번 기록을 올릴 수 있다).
     sv = 서바이벌에서 열었다 (README 350): { stage: 0 대도의 길 | 1 무사의 길, res: 올릴 기록 또는 null } — 서바이벌 판은 오래 버틴 순이고 줄에는 레벨·처치·스킬이 나온다 */
  var SURV = { name: '서바이벌', stages: [{ name: '대도' }, { name: '무사' }, { name: '', soon: true }, { name: '마법궁수' }, { name: '마법창병' }] };   /* 3·4 = 궁수 계열 (README 478) */   /* soon = 탭을 숨긴다. 2번 칸은 폐기된 성전사 자리 — 서버의 판 번호(3·4)를 지키려고 빈 칸으로 둔다 (README 484) */
  P._rankShow = function (won, sv) {
    var g = this; if (g.rankOpen) return; var PL = plateCss(g, 16); BTN = BTN0 + plateCss(g, 8); TAB = TAB0 + plateCss(g, 7); TAB_ON = TAB_ON0 + plateCss(g, 7);
    var F = {}; if (sv) F.surv = SURV; else Object.keys(DG.FACTIONS).forEach(function (k) { F[k] = DG.FACTIONS[k]; });   /* 406번(2026-11-26 사용자 "명예의 전당은 서바이벌은 서바이벌만 나오게, 디펜스는 그것만 나오게"): 서바이벌에서 열면 서바이벌 판만, 디펜스에서 열면 진영 판만 — 전에는 두 쪽 탭이 다 나왔다 */
    var res = sv ? sv.res : won ? g._rankResult() : null, view = sv ? { fac: 'surv', stage: sv.stage || 0 } : { fac: g.faction, stage: g.stageI || 0 }, sentKey = res ? res.fac + ':' + res.stage + ':' + res.time + ':' + res.kills + ':' + res.base : '';
    var wrap = el('div', 'position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;background:rgba(6,8,12,.72);touch-action:manipulation;');
    var box = el('div', 'box-sizing:border-box;width:min(360px,94vw);max-height:92vh;display:flex;flex-direction:column;gap:8px;padding:2px;color:#dfe6f5;font:13px MWFont,sans-serif;' + PL);
    var head = el('div', 'display:flex;align-items:center;justify-content:space-between;');
    head.appendChild(el('b', 'font-size:17px;color:#ffd36e;', sv ? '명예의 전당' : '순위'));
    var closeB = el('button', BTN, '닫기'); head.appendChild(closeB); box.appendChild(head);
    var subBox = el('div', 'display:none;flex-direction:column;gap:6px;padding:8px;background:#221912;border:1px solid #4a3620;'); box.appendChild(subBox);
    var facRow = el('div', 'display:flex;gap:6px;flex-wrap:wrap;'), stRow = el('div', 'display:flex;gap:6px;flex-wrap:wrap;'); box.appendChild(facRow); box.appendChild(stRow);
    var list = el('div', 'flex:1 1 auto;min-height:120px;overflow-y:auto;background:#0e0a07;border:1px solid #3a2a18;'); box.appendChild(list);
    var foot = el('div', 'min-height:16px;color:#c9b48a;font-size:12px;text-align:center;'); box.appendChild(foot);
    wrap.appendChild(box); doc.body.appendChild(wrap); g.rankOpen = true;
    var close = function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); g.rankOpen = false; };
    closeB.onclick = close; wrap.addEventListener('pointerdown', function (e) { if (e.target === wrap) close(); });
    ['keydown', 'keyup', 'pointerdown', 'pointerup', 'pointermove', 'wheel', 'touchstart'].forEach(function (t) { box.addEventListener(t, function (e) { e.stopPropagation(); }); });

    /* 기록 카드 (README 380, 2026-11-26 사용자 "명예의 전당 리스트의 아이템을 누르면 펼쳐지는데, 그 상태에서 내용을 한 번 더 누르면 카드가 나오도록. 카드의 스킬 아이콘을 길게 누르면 스킬 레벨과 설명"):
       서바이벌 기록 한 줄을 결과 화면 같은 카드로 — 서버에 있는 것만(시간·처치·레벨·적 레벨·스킬·버전. 준 피해 같은 것은 올리지 않는다). 스킬 그림·설명은 survival.js 의 SK 에서 이름으로 찾는다(디펜스에서 열었으면 그때 받는다, 못 찾는 옛 이름은 글자로) */
    var needSK = function (cb) {
      if (MWE.SurvivalGame) { cb(MWE.SurvivalGame.SK); return; }
      var base = '../mw/modes/', tags = doc.getElementsByTagName('script'), ti; for (ti = 0; ti < tags.length; ti++) { var m = /^(.*\/)defense\.js(\?.*)?$/.exec(tags[ti].getAttribute('src') || ''); if (m && /modes\/$/.test(m[1])) base = m[1]; }
      var sc = doc.createElement('script'); sc.src = base + 'survival.js'; sc.onload = function () { cb(MWE.SurvivalGame ? MWE.SurvivalGame.SK : null); }; sc.onerror = function () { cb(null); }; doc.head.appendChild(sc);
    };
    var card = function (r, rank, stg) {
      var ST = stg == null ? view.stage : stg, CK = ['venom', 'shadow', '', 'marcher', 'lancer'][ST] || 'venom', NOSEL = '-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;';
      var ov = el('div', 'position:fixed;inset:0;z-index:51;display:flex;align-items:center;justify-content:center;background:rgba(6,8,12,.78);touch-action:manipulation;' + NOSEL);
      var cb = el('div', 'box-sizing:border-box;width:min(340px,92vw);max-height:92vh;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding:2px;color:#dfe6f5;font:13px MWFont,sans-serif;' + PL);
      var hd = el('div', 'display:flex;align-items:center;justify-content:space-between;gap:8px;'), nm = el('div', 'flex:1 1 auto;min-width:0;');
      nm.appendChild(el('div', 'font:bold 18px MWFont,sans-serif;color:#ffd36e;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;', r.nick));
      var sub = el('div', 'font-size:11px;color:#c9b48a;margin-top:2px;'), tb = DG.RANK.ti(r.ti); if (tb) sub.appendChild(tb); sub.appendChild(doc.createTextNode('서바이벌 · ' + SURV.stages[ST].name + ' · ' + (rank + 1) + '위')); nm.appendChild(sub);
      var cl = el('button', BTN, '닫기'); hd.appendChild(nm); hd.appendChild(cl); cb.appendChild(hd);
      var rows = [r.time > 600 ? ['보스전', r.time >= 2000 ? '클리어 ' + mmss(3000 - r.time) : '피해 ' + Number(r.base).toLocaleString()] : ['생존 시간', mmss(r.time) + (r.time >= 600 ? '  (완주)' : '')], ['처치', String(r.kills)], ['레벨', String(r.lost)]];
      (r.cards || []).slice(0, 3).forEach(function (c) { var m2 = /^(적 레벨)\s*(.+)$/.exec(c); if (m2) rows.push([m2[1], m2[2]]); });
      if (r.ver) rows.push(['버전', (/\./.test(r.ver) ? 'v' : '') + r.ver]);
      var tb = el('div', 'display:flex;flex-direction:column;gap:5px;padding:8px 4px;border-top:1px solid rgba(168,130,58,.5);border-bottom:1px solid rgba(168,130,58,.5);');
      rows.forEach(function (rw) { var ln = el('div', 'display:flex;justify-content:space-between;'); ln.appendChild(el('span', 'color:#c9b48a;', rw[0])); ln.appendChild(el('span', 'color:#ffe9b0;font-weight:bold;', rw[1])); tb.appendChild(ln); }); cb.appendChild(tb);
      var sh = el('div', 'display:flex;justify-content:space-between;align-items:baseline;'); sh.appendChild(el('span', 'color:#c9b48a;', '스킬')); sh.appendChild(el('span', 'color:#8f7f60;font-size:11px;', '길게 누르면 설명')); cb.appendChild(sh);
      var grid = el('div', 'display:flex;flex-wrap:wrap;gap:6px;min-height:44px;'); cb.appendChild(grid);
      var tip = el('div', 'display:none;flex-direction:column;gap:4px;padding:9px;background:#0e0a07;border:1px solid #4a3a26;'); cb.appendChild(tip);
      ov.appendChild(cb); doc.body.appendChild(ov);
      var shut = function () { if (ov.parentNode) ov.parentNode.removeChild(ov); };
      cl.onclick = shut; ov.addEventListener('pointerdown', function (e) { if (e.target === ov) shut(); });
      ['keydown', 'keyup', 'pointerdown', 'pointerup', 'pointermove', 'wheel', 'touchstart', 'click'].forEach(function (t) { ov.addEventListener(t, function (e) { e.stopPropagation(); }); });
      ov.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      var showTip = function (name, lv, s, ev) {
        tip.textContent = ''; tip.style.display = 'flex';
        var t1 = el('div', 'display:flex;justify-content:space-between;align-items:baseline;'); t1.appendChild(el('b', 'color:#ffe9b0;font-size:14px;', name)); t1.appendChild(el('span', 'color:#9cc0ff;font-weight:bold;font-size:12px;', 'Lv ' + lv + (lv >= 5 ? ' (최대)' : ''))); tip.appendChild(t1);
        var d = ''; try { d = s && s.desc ? String(s.desc(Math.max(1, Math.min(5, lv)), ev)) : ''; } catch (e) {}
        tip.appendChild(el('div', 'color:#dfe6f5;font-size:12px;line-height:1.5;', d || '설명을 찾지 못했습니다 (지금 판에는 없는 스킬)'));
      };
      /* 프로필 (README 733): 이 영웅의 다른 갈래 기록 — 누르면 그 기록의 카드 */
      var pf = el('div', 'display:none;flex-direction:column;gap:5px;padding-top:6px;border-top:1px solid rgba(168,130,58,.5);'); cb.appendChild(pf);
      call('GET', '/profile?stage=' + ST + '&nick=' + encodeURIComponent(r.nick) + '&time=' + r.time).then(function (d) {
        if (!ov.parentNode || !d || !d.ok) return;
        var o = d.recs.filter(function (q) { return q.stage !== ST; }); if (!o.length && !d.st) return;
        pf.style.display = 'flex';
        if (d.st) { var t = d.st, h = Math.floor(t.secs / 3600), m2 = Math.floor(t.secs % 3600 / 60);   /* 전적: 판 수·처치·버틴 시간·완주·보스 처치 */
          pf.appendChild(el('div', 'color:#c9b48a;', '전적'));
          var sg = el('div', 'display:flex;flex-wrap:wrap;gap:4px 12px;color:#ffe9b0;font-size:12px;');
          [['판', t.games], ['처치', Number(t.kills).toLocaleString()], ['버틴 시간', (h ? h + '시간 ' : '') + m2 + '분'], ['10분 완주', t.full], ['보스 처치', t.boss]].forEach(function (x) { var c = el('span', '', ''); c.appendChild(el('span', 'color:#a08f6c;', x[0] + ' ')); c.appendChild(doc.createTextNode(String(x[1]))); sg.appendChild(c); }); pf.appendChild(sg); }
        if (o.length) pf.appendChild(el('div', 'color:#c9b48a;', '다른 갈래 기록'));
        o.forEach(function (q) { q.nick = d.nick; q.ti = d.ti;
          var ln = el('div', 'display:flex;align-items:baseline;gap:8px;padding:5px 6px;background:#0e0a07;border:1px solid #3a2a18;cursor:pointer;');
          ln.appendChild(el('span', 'width:56px;color:#ffe9b0;', SURV.stages[q.stage].name)); ln.appendChild(el('span', 'flex:1 1 auto;color:#dfe6f5;', svTime(q.time, q.base))); ln.appendChild(el('span', 'color:#9cc0ff;font-size:11px;', 'Lv ' + q.lost)); ln.appendChild(el('span', 'color:#ffd36e;font-size:11px;', q.rank + '위'));
          ln.onclick = function () { shut(); card(q, q.rank - 1, q.stage); }; pf.appendChild(ln); });
      }).catch(function () {});
      grid.appendChild(el('span', 'color:#a08f6c;font-size:12px;', '불러오는 중…'));
      needSK(function (SK) {
        if (!ov.parentNode) return; grid.textContent = '';
        var byName = {}; if (SK) Object.keys(SK).forEach(function (k) { var s = SK[k]; if (s.name && !byName[s.name]) byName[String(s.name).slice(0, 16)] = k; if (s.evo && s.evo.name && !byName[s.evo.name]) byName[String(s.evo.name).slice(0, 16)] = k; });
        var IC = g.data && g.data.fx && g.data.fx.icon, icons = g.assets && g.assets.get('acticons');
        var isP = function (u) { var k0 = byName[u[0]]; return !!(k0 && SK[k0].tree === 'pas'); }, US = (r.units || []).filter(function (u) { return !isP(u); }).concat((r.units || []).filter(isP));   /* 408번(2026-11-26 사용자 "명예의 전당에서 카드 보기도 패시브와 액티브 소팅"): 액티브 먼저, 패시브 뒤 — 올릴 때의 차례가 섞여 있는 옛 기록도 여기서 가른다 (이름을 못 찾는 옛 스킬은 액티브 쪽) */
        US.forEach(function (u) {
          var k = byName[u[0]], s = k && SK[k], lv = u[1] | 0, ev = !!(s && s.evo && s.evo.cls === CK), name = s ? (ev ? s.evo.name : s.name) : u[0];
          var cell = el('div', 'position:relative;width:38px;height:42px;cursor:pointer;touch-action:none;' + NOSEL);
          if (s && (s.art || (ev && s.evo && s.evo.art) || (IC && icons))) { var cv = doc.createElement('canvas'); cv.width = 72; cv.height = 80; cv.style.cssText = 'width:36px;height:40px;display:block;pointer-events:none;'; var cx = cv.getContext('2d'); cx.scale(2, 2);
            try { var fi = s.icon * 2; var SG = MWE.SurvivalGame, gp = SG.isPas ? SG.isPas(s) : s.tree === 'pas'; if (SG.artOf ? SG.artOf(s, ev) : s.art) { if (SG.skArt) SG.skArt(s, cx, 0, 1, 34, 34, ev); else s.art(cx, 0, 1, 34, 34); } else cx.drawImage(gp && SG.greenSheet ? SG.greenSheet(icons) : icons, (fi % IC.cols) * IC.w, Math.floor(fi / IC.cols) * IC.h, IC.w, IC.h, 0, 0, 34, 37); } catch (e) {} cell.appendChild(cv); }
          else { cell.style.cssText += 'width:auto;height:auto;padding:4px 6px;border:1px solid #4a3a26;color:#c9b48a;font-size:11px;'; cell.appendChild(el('span', 'pointer-events:none;', u[0])); }
          cell.appendChild(el('span', 'position:absolute;right:0;bottom:0;font:bold 10px MWFont,sans-serif;color:' + (ev ? '#ffd36e' : '#fff') + ';text-shadow:0 0 2px #000,0 0 2px #000,1px 1px 0 #000;pointer-events:none;', String(lv)));
          var tmr = 0, stop = function () { if (tmr) { root.clearTimeout(tmr); tmr = 0; } };
          cell.addEventListener('pointerdown', function () { stop(); tmr = root.setTimeout(function () { tmr = 0; cell.style.outline = '1px solid #ffd36e'; root.setTimeout(function () { cell.style.outline = ''; }, 600); showTip(name, lv, s, ev); }, 350); });
          ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (t) { cell.addEventListener(t, stop); });
          grid.appendChild(cell);
        });
        if (!(r.units || []).length) grid.appendChild(el('span', 'color:#a08f6c;font-size:12px;', '기록된 스킬이 없습니다'));
      });
    };

    var seq = 0;
    var load = function () {
      var my = ++seq; list.textContent = ''; list.appendChild(el('div', 'padding:18px;text-align:center;color:#a08f6c;', '불러오는 중…')); foot.textContent = '';
      var GV = DG.GAME_VER || DG.RANK.ver;   /* README 756: 서바이벌은 버전마다 한 줄 — 아래 '내 기록'은 지금 버전의 내 줄 */
      call('GET', '/top?fac=' + view.fac + '&stage=' + view.stage + '&did=' + did() + (view.fac === 'surv' ? '&ver=' + encodeURIComponent(GV) : '')).then(function (d) {
        if (my !== seq) return; list.textContent = '';
        if (!d || !d.ok) { list.appendChild(el('div', 'padding:18px;text-align:center;color:#ff9a8a;', '순위를 불러오지 못했습니다')); return; }
        if (!d.top.length) list.appendChild(el('div', 'padding:18px;text-align:center;color:#a08f6c;', '아직 기록이 없습니다. 첫 기록의 주인공이 되어 보세요.'));
        d.top.forEach(function (r, i) {
          var row = el('div', 'padding:7px 9px;border-bottom:1px solid #221912;cursor:pointer;' + (r.me ? 'background:#22301f;' : ''));
          var top = el('div', 'display:flex;align-items:baseline;gap:8px;');
          top.appendChild(el('span', 'width:22px;text-align:right;color:' + (i < 3 ? '#ffd36e' : '#a08f6c') + ';font-weight:bold;', String(i + 1)));
          var nmE = el('span', 'flex:1 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:' + (r.me ? '#8fe89a' : '#dfe6f5') + ';'), tb = DG.RANK.ti(r.ti, 9); if (tb) nmE.appendChild(tb); nmE.appendChild(doc.createTextNode(r.nick + (r.me ? ' (나)' : ''))); top.appendChild(nmE);
          top.appendChild(el('span', 'color:#ffe9b0;font-weight:bold;', view.fac === 'surv' ? svTime(r.time, r.base) : mmss(r.time)));
          if (view.fac === 'surv' && r.ver) top.appendChild(el('span', 'flex:0 0 auto;color:#8f7f60;font-size:10px;', (/\./.test(r.ver) ? 'v' : '') + r.ver));   /* 줄마다 버전 (README 756) */
          row.appendChild(top);
          var more = el('div', 'display:none;margin:5px 0 0 30px;color:#c9b48a;font-size:11px;line-height:1.5;');
          var sv2 = view.fac === 'surv';
          more.appendChild(el('div', '', sv2 ? '레벨 ' + r.lost + ' · 처치 ' + r.kills + (r.cards && r.cards.length ? ' · ' + r.cards.slice(0, 3).join(' · ') : '') : '남은 기지 ' + r.base + ' · 잃은 아군 ' + r.lost + ' · 처치 ' + r.kills));
          if (r.units && r.units.length) more.appendChild(el('div', '', (sv2 ? '스킬: ' : '소환: ') + r.units.slice(0, sv2 ? 16 : 8).map(function (u) { return u[0] + ' ' + u[1]; }).join(', ')));
          if (!sv2 && r.cards && r.cards.length) more.appendChild(el('div', '', '카드: ' + r.cards.slice(0, 10).join(', ')));
          if (r.ver) more.appendChild(el('div', 'color:#8f7f60;', (/\./.test(r.ver) ? '버전 v' : '버전 ') + r.ver)); row.appendChild(more);
          if (sv2) { more.appendChild(el('div', 'color:#c9a44a;', '카드 ▸')); more.onclick = function (e) { e.stopPropagation(); card(r, i); }; }   /* 펼친 내용을 한 번 더 누르면 그 기록의 카드 (README 380) */
          row.onclick = function () { more.style.display = more.style.display === 'none' ? 'block' : 'none'; };
          list.appendChild(row);
        });
        var sv3 = view.fac === 'surv', unit = sv3 ? '줄' : '명';
        foot.textContent = d.me ? '내 기록' + (sv3 ? '(v' + GV + ')' : '') + ' ' + (sv3 ? svTime(d.me.time) : mmss(d.me.time)) + ' — ' + d.me.rank + '위 / ' + d.total + unit : d.total ? '기록 ' + d.total + unit : '';
      }).catch(function () { if (my !== seq) return; list.textContent = ''; list.appendChild(el('div', 'padding:18px;text-align:center;color:#ff9a8a;', '순위 서버에 연결하지 못했습니다')); });
    };
    var tabs = function () {
      facRow.textContent = ''; stRow.textContent = '';
      facRow.style.display = Object.keys(F).length > 1 ? 'flex' : 'none';   /* 탭이 하나뿐이면(서바이벌) 그 줄은 숨긴다 */ Object.keys(F).forEach(function (k) { var b = el('button', k === view.fac ? TAB_ON : TAB, F[k].name); b.onclick = function () { view.fac = k; view.stage = 0; tabs(); load(); }; facRow.appendChild(b); });
      var tabN = 0; (F[view.fac].stages || []).forEach(function (S, i) { if (S.soon) return; var b = el('button', i === view.stage ? TAB_ON : TAB, (++tabN) + '. ' + S.name); b.onclick = function () { view.stage = i; tabs(); load(); }; stRow.appendChild(b); });
    };

    /* 이번 기록 올리기 (이긴 화면에서만, 같은 판은 한 번) */
    if (res && g._rankSent !== sentKey) {
      subBox.style.display = 'flex';
      subBox.appendChild(el('div', 'color:#8fe89a;font-weight:bold;', res.fac === 'surv' ? '서바이벌 ' + SURV.stages[res.stage].name + ' — ' + (res.time > 600 ? svTime(res.time, res.base) : mmss(res.time) + (res.time >= 600 ? ' 완주' : ' 생존')) : F[res.fac].name + ' ' + (res.stage + 1) + '단계 클리어 — ' + mmss(res.time)));
      var line = el('div', 'display:flex;gap:6px;');
      var inp = el('input', 'flex:1 1 auto;min-width:0;box-sizing:border-box;padding:7px 8px;border:1px solid #4a3a26;background:#0e0a07;color:#fff;font:14px MWFont,sans-serif;');
      inp.maxLength = 12; inp.placeholder = '닉네임 (12자까지)'; inp.value = root.MWE && root.MWE.SurvAuth && res.fac === 'surv' ? root.MWE.SurvAuth.nickFor() : lsGet(LS.nick); inp.autocomplete = 'off';
      var AU = root.MWE && root.MWE.SurvAuth, dice = null;
      if (AU && res.fac === 'surv') { inp.readOnly = true; inp.style.opacity = '.75'; inp.title = AU.isAcct() ? '계정 이름은 마이 메뉴에서 바꿉니다' : '게스트 이름은 뽑아 줍니다';   /* 서바이벌은 닉네임을 직접 쓰지 않는다 (README 734) */
        if (!AU.isAcct()) { dice = el('button', BTN + 'white-space:nowrap;flex:0 0 auto;', '다시 뽑기'); dice.onclick = function () { inp.value = AU.reroll(); }; } }   /* 계정이면 이름은 서버가 계정 닉으로 정한다 (README 731) */
      var send = el('button', BTN + 'white-space:nowrap;flex:0 0 auto;', '기록 올리기'); line.appendChild(inp); if (dice) line.appendChild(dice); line.appendChild(send); subBox.appendChild(line);
      /* 게스트가 서바이벌 기록을 올릴 때: [가입하고 올리기](계정 만들기 → 올리기) 또는 [그냥 올리기] (README 735) */
      var joinB = null, loginB = null, must = !!(AU && res.fac === 'surv' && !AU.isAcct() && res.time >= 600);   /* 10분 완주 이상은 가입해야 올린다 (README 742) */
      if (AU && res.fac === 'surv' && !AU.isAcct()) { send.textContent = '그냥 올리기'; joinB = el('button', BTN, '가입하고 올리기'); joinB.style.width = '100%'; subBox.appendChild(joinB); loginB = el('button', BTN, '이미 계정이 있어요 — 로그인하고 올리기'); loginB.style.width = '100%'; subBox.appendChild(loginB);
        if (must) { send.style.display = 'none'; if (dice) dice.style.display = 'none'; } }
      var msg = el('div', 'min-height:15px;font-size:12px;color:#c9b48a;', res.fac === 'surv' ? (must ? '10분 완주 이상의 기록은 가입해야 올릴 수 있어요. 가입하면 이 기록이 바로 올라갑니다' : '닉네임·기록·스킬이 순위표에 공개됩니다') : '닉네임·기록·편성이 순위표에 공개됩니다'); subBox.appendChild(msg);
      var go = function () {
        var nick = inp.value.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12); if (!nick) { msg.style.color = '#ff9a8a'; msg.textContent = '닉네임을 입력하세요'; inp.focus(); return; }
        lsSet(LS.nick, nick); send.disabled = true; msg.style.color = '#c9b48a'; msg.textContent = '올리는 중…';
        call('POST', '/score', { did: did(), nick: nick, fac: res.fac, stage: res.stage, time: res.time, base: res.base, lost: res.lost, kills: res.kills, units: res.units, cards: res.cards, ver: DG.GAME_VER || DG.RANK.ver })   /* 버전 = 그 판의 게임 버전(화면 왼쪽 위 숫자)이 저절로 들어간다 (2026-11-23 사용자) — 전에는 손으로 올리던 README 번호 */.then(function (d) {
          if (d && d.err === 'login') { send.disabled = false; msg.style.color = '#ff9a8a'; msg.textContent = '10분 완주 이상의 기록은 가입해야 올릴 수 있어요'; return; }
          if (d && d.err === 'auth') { send.disabled = false; msg.style.color = '#ff9a8a'; msg.textContent = '로그인이 풀렸습니다 — 마이 메뉴에서 다시 로그인해 주세요'; return; }
          if (!d || !d.ok) throw new Error('fail');
          g._rankSent = sentKey; msg.style.color = '#8fe89a';
          var sv4 = res.fac === 'surv', un = sv4 ? '줄' : '명';
          msg.textContent = d.best ? d.rank + '위 / ' + d.total + un + ' — ' + (sv4 ? '이 버전의 내 최고 기록입니다' : '내 최고 기록입니다') : (sv4 ? '이 버전에 ' : '') + '전에 올린 기록(' + (sv4 ? svTime(d.time) : mmss(d.time)) + ')이 더 ' + (sv4 ? '좋습니다' : '빠릅니다') + ' — ' + d.rank + '위 / ' + d.total + un;
          line.style.display = 'none'; view.fac = res.fac; view.stage = res.stage; tabs(); load();
        }).catch(function () { send.disabled = false; msg.style.color = '#ff9a8a'; msg.textContent = '올리지 못했습니다. 잠시 뒤 다시 눌러 주세요'; });
      };
      var after = function () { if (AU.isAcct()) { inp.value = AU.nick(); inp.title = '계정 이름은 마이 메뉴에서 바꿉니다'; if (dice) dice.style.display = 'none'; joinB.style.display = 'none'; if (loginB) loginB.style.display = 'none'; send.style.display = ''; send.textContent = '기록 올리기'; go(); } };
      if (loginB) loginB.onclick = function () { AU.openLogin({ D: g }, after); };
      if (joinB) joinB.onclick = function () { AU.openMake({ D: g }, after); };
      send.onclick = go; inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
    }
    if (sv && !res && sv.msg) { subBox.style.display = 'flex'; subBox.appendChild(el('div', 'color:#c9b48a;font-size:12px;', sv.msg)); }   /* 올릴 수 없는 판: 까닭 한 줄 */
    tabs(); load();
  };
})(typeof window !== 'undefined' ? window : globalThis);
