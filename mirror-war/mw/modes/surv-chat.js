/* 거울전쟁 서바이벌 — 대화방 (README 688, 2026-12-06 사용자 "개발자소식(패치노트)을 전하고 의견남기기", "유저들끼리도 봤으면", "명예의 전당에서 쓰는 방식으로",
   "제목없이 채팅창 대화로 주고받는 피드처럼 계속 이어지는 컨셉")
   서버: 명예의 전당과 같은 워커(analysis/cloud/rank/worker.js 의 /chat). 닉네임·기기 ID 도 명예의 전당 것(mwdef.nick·mwdef.did)을 같이 쓴다.
   화면: 캔버스 위에 뜨는 DOM 창(글을 입력받아야 해서). 맨 위 = 최신 개발자 소식(패치노트) 고정 · 가운데 = 말풍선 피드(내 말 오른쪽, 개발자 금빛, 자동 소식 = 명예의 전당 10분 넘긴 기록 회색 한 줄) · 아래 = 닉네임·한마디·보내기.
   열려 있는 동안만 8초마다 새 말을 받는다. 말풍선을 누르면 [신고] — 3번이면 서버가 숨긴다.
   서바이벌 쪽 연결(survival.js): 캐릭터 고르기 화면 오른쪽 위 대화 단추 · 일시정지 메뉴 [대화방] · 결과 화면 오른쪽 위 대화 단추. 새 개발자 소식이 있으면 빨간 점(C.isNew) + 업데이트 뒤 첫 진입에 소식 카드 한 번(C.card).
   디펜스 쪽에는 아무것도 넣지 않는다(서바이벌을 떼기 쉽게 — 이 파일 하나와 survival.js 의 고리만).
   시험: ?chatapi=http://127.0.0.1:8766 (cloud/rank/dev.mjs) */
(function (root) {
  'use strict';
  var MWE = root.MWE, DG = MWE && MWE.DefenseGame, doc = root.document; if (!DG || !doc) return;
  var LS = { nick: 'mwdef.nick', did: 'mwdef.did', seen: 'mwsurv.newsSeen', best: 'mwsurv.best', dev: 'mwsurv.devKey' };
  /* 개발자 모드 (689번, 2026-12-06 사용자 "개발자 모드 만들어줘. 보안 크게 신경 안써도됨"): 입력칸에 '/dev 비밀번호' → 서버(관리 list)로 맞는지 보고 이 기기에 기억(mwsurv.devKey).
     켜져 있으면 보내는 말 = 👑 개발자(/chat/admin say), [📜 소식] 을 켜고 보내면 패치노트(news, 맨 위 고정 · '\n' 은 줄바꿈), 말풍선을 누르면 [숨기기]·[차단]. '/dev off' 로 끈다 */
  function devKey() { return lsGet(LS.dev); }
  var POLL = 8000, NEWS_DAYS = 14;
  var CLSN = { venom: '대도', shadow: '무사', marcher: '마법궁수', lancer: '마법창병', thief: '도둑', archer: '궁수' }, STN = { 0: '대도', 1: '무사', 3: '마법궁수', 4: '마법창병' };
  function lsGet(k) { try { return root.localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { root.localStorage.setItem(k, v); } catch (e) {} }
  function did() { var d = lsGet(LS.did); if (!/^[A-Za-z0-9_-]{8,40}$/.test(d)) { d = ''; var A = 'abcdefghijklmnopqrstuvwxyz0123456789'; for (var i = 0; i < 20; i++) d += A[Math.floor(Math.random() * A.length)]; lsSet(LS.did, d); } return d; }
  function api() { var m = /[?&]chatapi=([^&]+)/.exec(root.location.search); return m ? decodeURIComponent(m[1]) : (DG.RANK && DG.RANK.api) || ''; }
  function call(method, path, body) { var AU = root.MWE && root.MWE.SurvAuth, hd = body ? { 'Content-Type': 'application/json' } : {}; if (AU) hd = AU.hdr(hd); return root.fetch(api() + path, { method: method, headers: hd, body: body ? JSON.stringify(body) : undefined }).then(function (r) { return r.json(); }); }
  function el(tag, css, txt) { var e = doc.createElement(tag); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; return e; }
  function mmss(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  /* 기록 값(scores.time 과 같은 규칙 — defense-rank.js svTime): 1~599 버틴 초 · 600 완주 · 601 보스전 · 2001~ 보스 처치(3000 − 걸린 초) */
  function bestTxt(t) { t = t | 0; return t >= 2000 ? '보스 클리어' : t > 600 ? '보스전' : t >= 600 ? '10분 완주' : t > 0 ? mmss(t) : ''; }
  function ago(at, now) { var s = Math.max(0, now - at); return s < 60 ? '방금' : s < 3600 ? Math.floor(s / 60) + '분 전' : s < 86400 ? Math.floor(s / 3600) + '시간 전' : Math.floor(s / 86400) + '일 전'; }
  var plateCss = function (g, bw) { var cv = doc.createElement('canvas'), old = g.ctx; cv.width = cv.height = 96; g.ctx = cv.getContext('2d'); try { g._plate(0, 0, 96, 96, 6, false); } finally { g.ctx = old; } return 'border:' + bw + 'px solid transparent;border-image:url(' + cv.toDataURL() + ') 32 fill / ' + bw + 'px stretch;'; };
  var BTN0 = 'font:bold 13px MWFont,sans-serif;padding:2px 6px;background:none;color:#ffd36e;cursor:pointer;';
  var STOP = ['keydown', 'keyup', 'pointerdown', 'pointerup', 'pointermove', 'wheel', 'touchstart', 'click'];

  /* 패치노트 기록 (696번 — 서버에 못 올려도 비지 않게 게임에 넣어 둔다). 유저가 관심 가질 변화(캐릭터·스킬·난이도 등)만 간단히 — 그림·UI 손질은 올리지 않는다(727번 사용자 지시), 새 버전이 나가면 맨 위에 한 칸 더한다 (700번) */
  var NOTES = [
    ['1.3.51', ['무사 연속 베기 한 번 피해 110~140% → 132~168%', '무사 회오리 베기 피해 90~140% → 108~168%']],
    ['1.3.50', ['무사 연속 베기 한 번 피해 60~90% → 110~140%']],
    ['1.3.49', ['무사의 모든 공격 피해 약 2배 (공격 배수 0.7 → 1.5 — 기본 베기·검술·궁극기·그레이트 거츠)', '대도 더블 드로잉 추가 타격 횟수 2·4·6·8·10 → 1·2·3·4·5']],
    ['1.3.48', ['레벨업 때 회복량 최대 체력의 10% → 30%', '부활하면 궁극기 쿨타임 초기화']],
    ['1.3.47', ['공유된 링크로 들어왔을 때 기록을 명예의 전당에 못 올리던 문제 수정', '명예의 전당 기록을 버전마다 하나씩 올릴 수 있음 (줄마다 버전 표시)', '웨이브 6부터 적이 주는 경험치 증가 — 웨이브 6 ×1.3, 웨이브 7·최후의 3분·보스전 ×1.55']],
    ['1.3.45', ['마법창병 다크 웨폰 삭제', '마법창병 새 패시브 3개 — 포위 돌파(가까운 적 한 명마다 받는 피해 감소), 배수진(잃은 체력 10%마다 모든 피해 증가), 롱 리치(창 찌르기 사거리 증가)']],
    ['1.3.44', ['마법창병 래피드 스팅거 각성 변경: 래피드 팽(끝난 뒤 공격 속도 증가) → 약점 노출(찔린 적이 4초 동안 모든 공격에 받는 피해 +20%)']],
    ['1.3.43', ['레벨 20까지 스킬 카드에 액티브 스킬이 더 자주 나옴 (모든 캐릭터)']],
    ['1.3.42', ['마법궁수 빅 스패로우를 멈춰 겨누지 않고 바로 쏨']],
    ['1.3.24', ['계정(코드 로그인) 추가 — 시작할 때 로그인·게스트 선택, 코드 6자로 다른 기기에서도 기록과 이름이 이어짐. 마이 메뉴에서 닉네임 변경']],
    ['1.3.23', ['쓰러졌을 때 받은 피해를 적·공격별로 볼 수 있음 — 결과 화면의 「받은 피해 ▸」를 누르면 마지막 열 대와 판 전체 기록']],
    ['1.3.22', ['적 치유 지원 유닛(성령사·사제)이 더 나오지 않음']],
    ['1.3.21', ['디코이 폭발의 석화 범위가 피해 범위의 2배로 넓어짐']],
    ['1.3.16', ['필드 폭탄 아이템의 폭발 범위를 캐릭터 주변으로 줄임']],
    ['1.3.15', ['마법궁수 글레이셜 샤드가 중간보스·보스도 얼림(절반 시간)']],
    ['1.3.14', ['마법궁수 헌터즈 아이 강화 — 모든 피해·치명타 상승, 적을 쓰러뜨리면 일정 확률로 회복 물약']],
    ['1.3.13', ['마법궁수 소울 하베스트 — 멀리 있는 적 조건 삭제(어디서 쓰러뜨려도 혼이 날아옴)']],
    ['1.3.12', ['집중 회피율 +50% (마스터 10% → 15%)']],
    ['1.3.11', ['마법궁수 글라이딩 파이어·글레이셜 샤드 위력 2배(피해·화상·서리 지대 피해)']],
    ['1.3.10', ['마법궁수 화염 폭우 강화 — 레벨이 오를수록 불화살 수(40→최대 70발)와 피해(최대 ×2.5)가 늘어남']],
    ['1.3.8', ['대도·마법궁수(궁수) 기본 공격 간격 감소 폭 확대 — 5레벨 72% → 60%']],
    ['1.3.7', ['무사 수직 베기 피해 상향 — 다른 직업 기본 공격과 같은 비율(2레벨 115% → 120%, 5레벨 170% → 190%)']],
    ['1.3.6', ['보우 스트라이킹 개편 — 공격 간격 감소 삭제, 대신 치명타·더블 크리티컬 확률 상승(피해 상승은 그대로)']],
    ['1.3.5', ['스프레드 애로우 시작 피해 상향(기본 공격과 같은 출발선)']],
    ['1.3.4', ['마법궁수 글레이셜 샤드 시작 피해 상향(기본 공격과 같은 출발선)']],
    ['1.3.3', ['마법궁수 궁극기 화염 폭우 재사용 대기 45초 → 40초']],
    ['1.3.1', ['7웨이브 이후(최후의 3분 포함) 체력이 낮을 때 회복 물약이 더 자주 나옴']],
    ['1.3.0', ['보스방으로 넘어갈 때 체력이 가득 참', '공유하고 부활: 쓰러진 자리·시간 그대로 이어서 부활(전에는 그 단계 처음으로 돌아갔음)']],
    ['1.2.94', ['최후의 3분 난이도 완화 — 나오는 적 수 감소']],
    ['1.2.93', ['마법창병 궁극기 강화 — 가디언 포스트 기둥 안에서는 모든 공격 회피']],
    ['1.2.92', ['아이폰에서 소리가 끊기던 문제 수정', '배경음 크기를 효과음에 맞게 낮춤']],
    ['1.2.89', ['무사: 검기 숙련 — 스킬 대기 시간 감소', '최후의 3분에 플레임 헬·중간 우두머리급 적 추가']]
  ];

  var C = MWE.SurvChat = { news: null, isNew: false, isOpen: false };

  /* 이 판의 기록을 기기에 남긴다 — 말풍선 꼬리표의 '최고' (가장 좋은 값 하나) */
  C.noteBest = function (t) { t = t | 0; if (t > (+lsGet(LS.best) || 0)) lsSet(LS.best, String(t)); };

  /* 최신 개발자 소식만 가볍게 받아 빨간 점을 정한다 (말·자동 소식은 받지 않는다) */
  C.peek = function () {
    return call('GET', '/chat?after=999999999999&since=9999999999').then(function (d) {
      if (!d || !d.ok) return; C.news = d.news || null; var n = C.news;
      C.isNew = !!(n && n.id > (+lsGet(LS.seen) || 0) && (d.now - n.at) < NEWS_DAYS * 86400);
    }).catch(function () {});
  };
  C.markSeen = function () { if (C.news) lsSet(LS.seen, String(C.news.id)); C.isNew = false; };

  /* 업데이트 뒤 첫 진입: 개발자 소식 카드 한 번 — [대화방 열기] [닫기] */
  C.card = function (g, opt) {
    var n = C.news; if (!n || !C.isNew || C.isOpen) return false; opt = opt || {};
    var ov = el('div', 'position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;background:rgba(6,8,12,.66);touch-action:manipulation;');
    var cb = el('div', 'box-sizing:border-box;width:min(330px,90vw);max-height:80vh;display:flex;flex-direction:column;gap:8px;padding:4px 2px;color:#dfe6f5;font:13px MWFont,sans-serif;' + plateCss(g, 16));
    var cv0 = /^v?(\d+(?:\.\d+)+)\s*$/i.exec(String(n.msg).split('\n')[0].trim()), cver = cv0 ? cv0[1] : n.ver;
    cb.appendChild(el('div', 'font:bold 16px MWFont,sans-serif;color:#ffd36e;text-align:center;', '개발소식' + (cver ? ' · v' + cver : '')));
    cb.appendChild(el('div', 'flex:1 1 auto;overflow-y:auto;white-space:pre-wrap;line-height:1.6;padding:8px 6px;background:#0e0a07;border:1px solid #3a2a18;', n.msg));
    var row = el('div', 'display:flex;gap:8px;justify-content:center;'), BTN = BTN0 + plateCss(g, 8), go = el('button', BTN, '대화방 열기'), cl = el('button', BTN + 'color:#c9b48a;', '닫기');
    row.appendChild(go); row.appendChild(cl); cb.appendChild(row); ov.appendChild(cb); doc.body.appendChild(ov);
    var shut = function () { if (ov.parentNode) ov.parentNode.removeChild(ov); C.markSeen(); };
    cl.onclick = shut; go.onclick = function () { shut(); C.open(g, opt); }; ov.addEventListener('pointerdown', function (e) { if (e.target === ov) shut(); });
    STOP.forEach(function (t) { ov.addEventListener(t, function (e) { e.stopPropagation(); }); });
    return true;
  };

  /* 대화방 창. opt = { tag: { c: 갈래, lv }, focus: 입력칸에 바로 커서, onClose } */
  C.open = function (g, opt) {
    if (C.isOpen) return; opt = opt || {}; C.isOpen = true; C.markSeen();
    var PL = plateCss(g, 16), BTN = BTN0 + plateCss(g, 8), me = did();
    var wrap = el('div', 'position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;background:rgba(6,8,12,.72);touch-action:manipulation;');
    var box = el('div', 'box-sizing:border-box;width:min(380px,96vw);height:min(640px,94vh);height:min(640px,94dvh);display:flex;flex-direction:column;gap:6px;padding:2px;color:#dfe6f5;font:13px MWFont,sans-serif;' + PL);
    var head = el('div', 'display:flex;align-items:center;justify-content:space-between;'), ttl = el('b', 'font-size:17px;color:#ffd36e;', '개발소식'); head.appendChild(ttl);
    var closeB = el('button', BTN, '닫기'); head.appendChild(closeB); box.appendChild(head);
    var tab = opt.news ? 'patch' : 'chat', tabs = el('div', 'display:flex;gap:6px;'), tabB = {};   /* 696번: 탭 둘 — 패치노트 / 대화방 */
    [['patch', '패치노트'], ['chat', '대화방']].forEach(function (t) { var b = el('button', BTN0 + plateCss(g, 8) + 'flex:1;', t[1]); b.onclick = function () { tab = t[0]; applyTab(); if (tab === 'chat' && list) list.scrollTop = list.scrollHeight; }; tabB[t[0]] = b; tabs.appendChild(b); }); box.appendChild(tabs);
    var pin = el('div', 'display:none;padding:6px 8px;background:#2a1f10;border:1px solid #6b5326;color:#ffe9b0;cursor:pointer;line-height:1.5;'); box.appendChild(pin);
    var list = el('div', 'flex:1 1 auto;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:7px;padding:8px 6px;background:#0e0a07;border:1px solid #3a2a18;-webkit-overflow-scrolling:touch;scrollbar-width:thin;scrollbar-color:#6b5326 #0e0a07;'); box.appendChild(list);
    var msgL = el('div', 'min-height:15px;font-size:11px;color:#c9b48a;text-align:center;'); box.appendChild(msgL);
    var foot = el('div', 'display:flex;gap:5px;align-items:stretch;');
    var IN = 'box-sizing:border-box;min-width:0;padding:7px 7px;border:1px solid #4a3a26;background:#0e0a07;color:#fff;font:14px MWFont,sans-serif;';
    if (!doc.getElementById('mwchat-css')) { var st = el('style'); st.id = 'mwchat-css'; st.textContent = '.mwchat-in::placeholder{color:#a08f6c;opacity:1}'; doc.head.appendChild(st); }   /* 689번: 안내 글자가 배경에 묻혀 빈 칸처럼 보였다 */
    var nickI = el('input', IN + 'flex:0 0 76px;'); nickI.className = 'mwchat-in'; nickI.maxLength = 12; nickI.placeholder = '닉네임'; var AU = root.MWE && root.MWE.SurvAuth; nickI.value = AU ? AU.nickFor() : lsGet(LS.nick); nickI.autocomplete = 'off'; if (AU) { nickI.readOnly = true; nickI.style.opacity = '.75'; }   /* 닉네임은 직접 쓰지 않는다 — 계정은 서버가, 게스트는 뽑아 준 별명 (README 734) */   /* 계정이면 서버가 계정 닉으로 확정 (README 731) */
    var nickMark = function () { nickI.style.borderColor = nickI.value.trim() ? '#4a3a26' : '#c9a44a'; }; nickI.addEventListener('input', nickMark); nickMark();   /* 닉네임이 비어 있으면 금빛 테 — 어디에 넣는지 보이게 */
    var inp = el('input', IN + 'flex:1 1 auto;'); inp.className = 'mwchat-in'; inp.maxLength = 100; inp.placeholder = '한마디 남기기 (100자)'; inp.autocomplete = 'off'; inp.enterKeyHint = 'send';
    var send = el('button', BTN, '보내기'), devTag = el('div', 'display:none;flex:0 0 auto;align-items:center;padding:5px 0;color:#ffd36e;font:bold 13px MWFont,sans-serif;', '👑 개발자'), newsB = el('button', 'display:none;flex:0 0 auto;font:11px MWFont,sans-serif;background:none;border:1px solid #4a3a26;color:#8f7f60;padding:0 5px;cursor:pointer;', '📜 소식'), newsOn = false;
    /* 689번(사용자 "채팅창에서 닉네임이 보여야함"): 아래를 두 줄로 — 첫 줄 '닉네임 [  ]'(개발자 모드면 '👑 개발자'), 둘째 줄 한마디·보내기 */
    var nickRow = el('div', 'display:flex;gap:6px;align-items:center;'), nickLb = el('span', 'flex:0 0 auto;color:#c9b48a;font-size:12px;', '닉네임');
    nickI.style.flex = '0 1 150px'; nickRow.appendChild(nickLb); nickRow.appendChild(nickI); if (AU && !AU.isAcct()) { var dice = el('button', 'font:11px MWFont,sans-serif;background:none;border:1px solid #6b5326;color:#c9b48a;padding:2px 6px;cursor:pointer;', '다시 뽑기'); dice.onclick = function () { nickI.value = AU.reroll(); nickMark(); }; nickRow.appendChild(dice); } nickRow.appendChild(devTag); box.appendChild(nickRow);
    /* 690번(2026-12-06 사용자 "개발자 모드끄기 버튼도"): 개발자 모드일 때 닉네임 줄 오른쪽에 [개발자 모드 끄기] — '/dev off' 와 같다 */
    var devOff = el('button', 'display:none;margin-left:auto;font:11px MWFont,sans-serif;background:none;border:1px solid #6b5326;color:#c9b48a;padding:2px 8px;cursor:pointer;', '개발자 모드 끄기'); nickRow.appendChild(devOff);
    devOff.onclick = function () { try { root.localStorage.removeItem(LS.dev); } catch (e) {} devUi(); render(); say('개발자 모드를 껐습니다'); };
    foot.appendChild(newsB); foot.appendChild(inp); foot.appendChild(send); box.appendChild(foot);
    newsB.onclick = function () { newsOn = !newsOn; newsB.style.color = newsOn ? '#ffd36e' : '#8f7f60'; newsB.style.borderColor = newsOn ? '#c9a44a' : '#4a3a26'; inp.placeholder = newsOn ? '패치노트 (\\n = 줄바꿈, 600자)' : '개발자로 한마디'; inp.focus(); };
    var devUi = function () { var on = !!devKey(); ttl.textContent = on ? '개발소식 · 개발자 모드' : '개발소식'; nickI.style.display = on ? 'none' : ''; devTag.style.display = on ? 'flex' : 'none'; devOff.style.display = on ? '' : 'none'; newsB.style.display = on ? '' : 'none'; inp.maxLength = on ? 600 : 100; if (!on) newsOn = false; inp.placeholder = on ? (newsOn ? '패치노트 (\\n = 줄바꿈, 600자)' : '개발자로 한마디') : '한마디 남기기 (100자)'; };
    devUi();
    wrap.appendChild(box); doc.body.appendChild(wrap);
    STOP.forEach(function (t) { box.addEventListener(t, function (e) { e.stopPropagation(); }); });

    var msgs = {}, recs = [], lastId = 0, firstId = 0, since = null, now = Math.floor(Date.now() / 1000), more = true, timer = 0, busy = false, actOpen = null;
    var say = function (s, bad) { msgL.style.color = bad ? '#ff9a8a' : '#c9b48a'; msgL.textContent = s || ''; };
    var nearBottom = function () { return list.scrollHeight - list.scrollTop - list.clientHeight < 60; };
    var curNews = C.news || null;
    var showPin = function (n) {
      curNews = n; if (tab !== 'patch') { pin.style.display = 'none'; return; }
      pin.style.display = 'block'; pin.textContent = '';
      var H = 'color:#ffd36e;font-weight:bold;font-size:15px;margin:2px 0 4px;', B = 'white-space:pre-wrap;color:#dfe6f5;line-height:1.7;';
      if (n) {   /* 서버에 올린 최신 소식(개발자 모드) — 맨 위 */
        var L = String(n.msg).split('\n'), pv = n.ver, vm = /^v?(\d+(?:\.\d+)+)\s*$/i.exec(L[0].trim()), body = n.msg;
        if (L.length > 1 && vm) { pv = vm[1]; body = L.slice(1).join('\n'); }   /* 첫 줄이 버전뿐이면 제목에 쓰고 본문에서 뺀다 */
        pin.appendChild(el('div', H, '📜 최신 소식' + (pv ? ' v' + pv : ''))); pin.appendChild(el('div', B + 'margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid #3a2a18;', body)); }
      NOTES.forEach(function (v) { pin.appendChild(el('div', H + 'margin-top:8px;', 'v' + v[0])); pin.appendChild(el('div', B, v[1].map(function (t) { return '- ' + t; }).join('\n'))); });
    };
    var applyTab = function () {
      var pt = tab === 'patch'; Object.keys(tabB).forEach(function (k) { tabB[k].style.color = k === tab ? '#ffd36e' : '#8f7f60'; tabB[k].style.opacity = k === tab ? '1' : '.7'; });
      pin.style.cssText = 'display:none;flex:1 1 auto;min-height:0;overflow-y:auto;padding:10px 10px;background:#0e0a07;border:1px solid #3a2a18;color:#ffe9b0;-webkit-overflow-scrolling:touch;';
      list.style.display = pt ? 'none' : 'flex'; msgL.style.display = pt ? 'none' : ''; foot.style.display = pt ? 'none' : 'flex'; nickRow.style.display = pt ? 'none' : 'flex'; showPin(curNews); };
    var bubble = function (m) {
      var mine = m.me, dev = m.dev > 0, row = el('div', 'display:flex;flex-direction:column;align-items:' + (mine ? 'flex-end' : 'flex-start') + ';max-width:100%;');
      if (!mine) { var t = m.tag || {}, bits = [];
        if (!dev) { if (t.c && CLSN[t.c]) bits.push(CLSN[t.c] + (t.lv ? ' Lv' + t.lv : '')); if (t.best) bits.push('최고 ' + bestTxt(t.best)); }
        var nm = el('div', 'font-size:11px;margin:0 4px 2px;color:' + (dev ? '#ffd36e' : '#c9b48a') + ';');
        var tb = !dev && DG.RANK && DG.RANK.ti ? DG.RANK.ti(m.ti, 9) : null; if (tb) nm.appendChild(tb); nm.appendChild(el('b', '', (dev ? '👑 ' : '') + m.nick + (m.acc ? ' ✓' : ''))); if (bits.length) nm.appendChild(el('span', 'color:#8f7f60;', ' · ' + bits.join(' · '))); nm.appendChild(el('span', 'color:#6f6248;', ' · ' + ago(m.at, now))); row.appendChild(nm); }
      var bub = el('div', 'max-width:82%;padding:6px 10px;line-height:1.45;word-break:break-word;white-space:pre-wrap;cursor:pointer;' + (m.dev === 2 ? 'background:#2a1f10;border:1px solid #c9a44a;color:#ffe9b0;' : dev ? 'background:#2a1f10;border:1px solid #c9a44a;color:#fff2d0;' : mine ? 'background:#3a2f18;border:1px solid #6b5326;color:#fff;' : 'background:#1d1812;border:1px solid #3a2a18;color:#dfe6f5;'), (m.dev === 2 ? '📜 ' : '') + m.msg);
      row.appendChild(bub);
      if (mine) row.appendChild(el('div', 'font-size:10px;color:#6f6248;margin:1px 4px 0;', m.nick + ' · ' + ago(m.at, now)));   /* 689번(사용자 "닉네임은 안보이던데"): 내 말에도 내 닉네임 */
      var ABTN = 'font:11px MWFont,sans-serif;background:none;border:1px solid #6b3a2a;color:#ff9a8a;padding:1px 8px;cursor:pointer;margin-right:4px;', DK = devKey();
      if (DK || (!mine && !dev)) {
        var act = el('div', 'display:none;margin:2px 4px 0;'); row.appendChild(act);
        bub.onclick = function () { if (actOpen && actOpen !== act) actOpen.style.display = 'none'; act.style.display = act.style.display === 'none' ? 'block' : 'none'; actOpen = act; };
        var adm = function (b, op, done) { b.onclick = function () { b.disabled = true; call('POST', '/chat/admin', { key: DK, op: op, id: m.id }).then(function (d) { if (!d || !d.ok) throw new Error('x'); done(); }).catch(function () { b.disabled = false; say('처리하지 못했습니다', true); }); }; };
        if (DK) {   /* 개발자 모드: 숨기기(내 개발자 말도) · 차단(유저 말만 — 그 기기의 말을 다 숨기고 글쓰기를 막는다) */
          var hb = el('button', ABTN, '숨기기'); act.appendChild(hb); adm(hb, 'hide', function () { delete msgs[m.id]; render(); });
          if (!dev) { var bb = el('button', ABTN, '차단'); act.appendChild(bb); adm(bb, 'ban', function () { say(m.nick + ' 기기를 막았습니다 (말은 다음 새로고침에서 사라집니다)'); delete msgs[m.id]; render(); });
            /* 쪽지 · 복구 (README 746): 이 글을 쓴 기기로 쪽지를 보낸다. 복구 = 입력한 닉네임 계정의 코드를 새로 만들어 이 기기에 쪽지로 (옛 코드·로그인 무효) — 코드는 대화방에 쓰지 않는다 */
            var dmB = el('button', ABTN, '쪽지'); act.appendChild(dmB); dmB.onclick = function () { var t = root.prompt('이 글을 쓴 기기로 보낼 쪽지 (300자)'); if (!t || !t.trim()) return; call('POST', '/chat/admin', { key: DK, op: 'dm', id: m.id, msg: t.trim() }).then(function (d) { say(d && d.ok ? '쪽지를 보냈습니다 — 그 사람이 게임이나 대화방을 열면 보입니다' : '보내지 못했습니다', !(d && d.ok)); }).catch(function () { say('보내지 못했습니다', true); }); };
            var rcB = el('button', ABTN, '복구'); act.appendChild(rcB); rcB.onclick = function () { var n = root.prompt('복구할 계정 닉네임 (코드가 새로 바뀌고 이 글을 쓴 기기로 쪽지가 갑니다)'); if (!n || !n.trim()) return;
              var fail = function (d) { say(d && d.err === 'no acct' ? '그 닉네임의 계정이 없습니다' : '처리하지 못했습니다', true); };
              call('POST', '/chat/admin', { key: DK, op: 'recover', id: m.id, nick: n.trim(), dry: 1 }).then(function (d) { if (!d || !d.ok) return fail(d);   /* 먼저 일치 여부만 보고, 운영자가 확인하면 실제로 */
                if (!root.confirm(d.nick + ' 계정 — ' + (d.self ? '이 글은 계정 본인 기기에서 썼습니다' : d.match ? '이 글은 그 계정에서 로그아웃한 기기에서 썼습니다(일치)' : '로그아웃 기록과 일치하지 않습니다 — 본인 확인이 필요합니다') + '\n코드를 새로 만들어 이 기기로 보낼까요?')) return;
                call('POST', '/chat/admin', { key: DK, op: 'recover', id: m.id, nick: n.trim() }).then(function (d2) { if (d2 && d2.ok) say(d2.nick + ' 계정의 새 코드를 쪽지로 보냈습니다 — 그 사람이 게임이나 대화방을 열면 보입니다'); else fail(d2); }).catch(function () { fail(null); }); }).catch(function () { fail(null); }); }; }
        } else {
          var rep = el('button', ABTN, '🚩 신고'); act.appendChild(rep);
          rep.onclick = function () { rep.disabled = true; call('POST', '/chat/report', { did: me, id: m.id }).then(function () { rep.textContent = '신고했습니다'; }).catch(function () { rep.disabled = false; say('신고하지 못했습니다', true); }); };
        }
      }
      return row;
    };
    var recLine = function (r) {
      var who = STN[r.stage] || '서바이벌', what = r.time >= 2000 ? '보스전 클리어 (' + mmss(3000 - r.time) + ')' : r.time > 600 ? '보스전 도달' + (r.base ? ' (피해 ' + Number(r.base).toLocaleString() + ')' : '') : '10분 완주';
      return el('div', 'align-self:center;max-width:94%;font-size:11px;color:#9a8c70;text-align:center;padding:1px 6px;', '⚔ ' + r.nick + '님이 ' + who + (((who.charCodeAt(who.length - 1) - 0xac00) % 28) > 0 && ((who.charCodeAt(who.length - 1) - 0xac00) % 28) !== 8 ? '으로 ' : '로 ') + what + ' · ' + ago(r.at, now));
    };
    var render = function (keep) {
      var atB = nearBottom(), oldH = list.scrollHeight, oldT = list.scrollTop;
      var items = Object.keys(msgs).filter(function (k) { return msgs[k].dev !== 2; }).map(function (k) { return { at: msgs[k].at, id: msgs[k].id, m: msgs[k] }; })   /* 701번: 패치노트(dev 2)는 패치노트 탭에만 — 대화 피드에는 안 보인다 */.concat(recs.filter(function (r) { return !firstId || !more || r.at >= (msgs[firstId] ? msgs[firstId].at : 0); }).map(function (r) { return { at: r.at, id: 0, r: r }; }));
      items.sort(function (a, b) { return a.at - b.at || (a.id - b.id); });
      list.textContent = '';
      if (more && firstId) { var mb = el('button', 'align-self:center;font:11px MWFont,sans-serif;background:none;border:1px solid #4a3a26;color:#c9b48a;padding:2px 10px;cursor:pointer;', '이전 대화 더 보기'); mb.onclick = older; list.appendChild(mb); }
      if (!items.length) list.appendChild(el('div', 'margin:auto;color:#8f7f60;text-align:center;line-height:1.7;', '아직 대화가 없습니다.\n첫 마디를 남겨 보세요!'));
      items.forEach(function (it) { list.appendChild(it.m ? bubble(it.m) : recLine(it.r)); });
      if (keep === 'top') list.scrollTop = list.scrollHeight - oldH + oldT; else if (keep === 'bottom' || atB) list.scrollTop = list.scrollHeight; else list.scrollTop = oldT;
    };
    var take = function (d) { (d.msgs || []).forEach(function (m) { msgs[m.id] = m; if (m.id > lastId) lastId = m.id; if (!firstId || m.id < firstId) firstId = m.id; }); if (d.recs) recs = recs.concat(d.recs); if (d.now) { now = d.now; since = d.now; } if ('news' in d) showPin(d.news); };
    var load = function () {
      list.textContent = ''; list.appendChild(el('div', 'margin:auto;color:#a08f6c;', '불러오는 중…'));
      call('GET', '/chat?did=' + me).then(function (d) { if (!C.isOpen) return; if (!d || !d.ok) throw new Error('x'); take(d); more = (d.msgs || []).length >= 40; render('bottom'); if (opt.focus) inp.focus(); })
        .catch(function () { if (!C.isOpen) return; list.textContent = ''; list.appendChild(el('div', 'margin:auto;color:#ff9a8a;', '대화방 서버에 연결하지 못했습니다')); });
    };
    var poll = function () {
      if (busy || doc.hidden || !C.isOpen) return; busy = true;
      call('GET', '/chat?did=' + me + '&after=' + lastId + (since != null ? '&since=' + since : '')).then(function (d) { busy = false; if (!C.isOpen || !d || !d.ok) return; var n0 = Object.keys(msgs).length, r0 = recs.length; take(d); if (Object.keys(msgs).length !== n0 || recs.length !== r0) render(); })
        .catch(function () { busy = false; });
    };
    var older = function () {
      if (!firstId) return; call('GET', '/chat?did=' + me + '&before=' + firstId).then(function (d) { if (!d || !d.ok) return; more = (d.msgs || []).length >= 30; take(d); render('top'); }).catch(function () { say('이전 대화를 불러오지 못했습니다', true); });
    };
    var ERR = { slow: '조금 뒤에 다시 보내 주세요', link: '링크는 보낼 수 없습니다', nick: '그 닉네임은 쓸 수 없습니다', ban: '이 기기는 글쓰기가 막혀 있습니다', auth: '로그인이 풀렸습니다 — 마이 메뉴에서 다시 로그인해 주세요', day: '오늘은 더 보낼 수 없습니다' };
    var go = function () {
      var raw = inp.value.trim(), dm = /^\/dev\s*(.*)$/i.exec(raw);
      if (dm) {   /* '/dev 비밀번호' 켜기 · '/dev off' 끄기 */
        var pw = dm[1].trim(); inp.value = '';
        if (!pw || /^off$/i.test(pw)) { try { root.localStorage.removeItem(LS.dev); } catch (e) {} devUi(); render(); say('개발자 모드를 껐습니다'); return; }
        say('확인하는 중…'); call('POST', '/chat/admin', { key: pw, op: 'list' }).then(function (d) {
          if (!d || !d.ok) { say('비밀번호가 맞지 않습니다', true); return; } lsSet(LS.dev, pw); devUi(); render(); say('개발자 모드를 켰습니다 — 말풍선을 누르면 숨기기·차단');
        }).catch(function () { say('서버에 연결하지 못했습니다', true); });
        return;
      }
      if (devKey()) {   /* 개발자 말 · 패치노트 */
        if (!raw) { inp.focus(); return; } send.disabled = true; say('보내는 중…');
        call('POST', '/chat/admin', { key: devKey(), op: newsOn ? 'news' : 'say', msg: newsOn ? raw.replace(/\\n/g, '\n') : raw, ver: DG.GAME_VER || '' }).then(function (d) {
          send.disabled = false; if (!d || !d.ok) { say(d && d.err === 'key' ? '비밀번호가 바뀌었습니다 — /dev 로 다시 켜 주세요' : '보내지 못했습니다', true); return; }
          say(newsOn ? '패치노트를 올렸습니다 (맨 위 고정)' : ''); inp.value = ''; msgs[d.msg.id] = d.msg; if (!firstId) firstId = d.msg.id; if (newsOn) { showPin(d.msg); newsB.onclick(); } render('bottom'); poll();
        }).catch(function () { send.disabled = false; say('보내지 못했습니다', true); });
        return;
      }
      var nick = nickI.value.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12), text = inp.value.replace(/[\u0000-\u001f]/g, ' ').trim();
      if (!nick) { say('닉네임을 입력하세요', true); nickI.focus(); return; } if (!text) { inp.focus(); return; }
      lsSet(LS.nick, nick); send.disabled = true; say('보내는 중…');
      var t = opt.tag || {};
      call('POST', '/chat', { did: me, nick: nick, msg: text, tag: { c: t.c || '', lv: t.lv || 0, best: +lsGet(LS.best) || 0 }, ver: DG.GAME_VER || '' }).then(function (d) {
        send.disabled = false;
        if (!d || !d.ok) { say((ERR[d && d.err] || '보내지 못했습니다') + (d && d.wait ? ' (' + d.wait + '초)' : ''), true); if (d && d.err === 'nick') { nickI.style.borderColor = '#ff6a50'; nickI.focus(); nickI.select(); } return; }
        say(''); inp.value = ''; msgs[d.msg.id] = d.msg; /* lastId 는 올리지 않는다 — 그 사이의 남의 말을 바로 다음 poll 이 함께 가져온다(같은 id 는 덮어쓰기) */ if (!firstId) firstId = d.msg.id; render('bottom'); poll();
      }).catch(function () { send.disabled = false; say('보내지 못했습니다. 잠시 뒤 다시 눌러 주세요', true); });
    };
    send.onclick = go; inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) go(); });
    var close = function () { if (!C.isOpen) return; C.isOpen = false; root.clearInterval(timer); if (wrap.parentNode) wrap.parentNode.removeChild(wrap); if (opt.onClose) opt.onClose(); };
    closeB.onclick = close; wrap.addEventListener('pointerdown', function (e) { if (e.target === wrap) close(); });
    root.addEventListener('keydown', function esc(e) { if (!C.isOpen) { root.removeEventListener('keydown', esc, true); return; } if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } }, true);
    timer = root.setInterval(function () { now += POLL / 1000; poll(); }, POLL);
    applyTab(); load();
  };
})(typeof window !== 'undefined' ? window : globalThis);
