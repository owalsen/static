/* 거울전쟁 서바이벌 — 코드 로그인 · 게스트 · 마이 메뉴 (README 731, 설계 spec/LOGIN-PLAN.md)
   로그인 = 코드 6자(영문 대문자+숫자)만. 코드는 서버(cloud/rank/auth.js)가 무작위로 발급하고, 이 기기에도 저장해 두어 「내 코드 보기」로 다시 볼 수 있다.
   게스트와 계정은 같은 기기 ID(mwdef.did)를 쓴다 — 계정이 되면 그 기록이 그대로 따라오고, 다른 기기에서 코드로 로그인하면 이 기기의 did 가 계정 did 로 바뀐다.
   저장: mwauth.mode(acct·guest, 없으면 처음) · mwauth.token(30일) · mwauth.code. 이름은 계정이면 서버가 정하며 mwdef.nick 에 맞춰 둔다(공유·대화방·명예의 전당이 그 값을 읽는다).
   화면은 DOM 판(원작 틀 _plate 를 border-image 로) — 키패드는 왼쪽 알파벳·오른쪽 숫자 두 영역, 단추 크기 같게. 긴 내용은 본문만 스크롤 */
(function (root) {
  'use strict';
  var MWE = root.MWE = root.MWE || {}, doc = root.document;
  var K = { mode: 'mwauth.mode', token: 'mwauth.token', code: 'mwauth.code' }, NICK = 'mwdef.nick', DID = 'mwdef.did';
  var LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', DIGITS = '1234567890';
  function lsGet(k) { try { return root.localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { if (v == null || v === '') root.localStorage.removeItem(k); else root.localStorage.setItem(k, v); } catch (e) {} }
  function newDid() { var d = '', A = 'abcdefghijklmnopqrstuvwxyz0123456789'; for (var i = 0; i < 20; i++) d += A[Math.floor(Math.random() * A.length)]; return d; }
  function did() { var d = lsGet(DID); if (!/^[A-Za-z0-9_-]{8,40}$/.test(d)) { d = newDid(); lsSet(DID, d); } return d; }
  function api() { var m = /[?&]chatapi=([^&]+)/.exec(root.location.search); return m ? decodeURIComponent(m[1]) : (MWE.DefenseGame && MWE.DefenseGame.RANK && MWE.DefenseGame.RANK.api) || ''; }
  function el(tag, css, txt) { var e = doc.createElement(tag); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; return e; }
  function exp() { var t = lsGet(K.token).split('.'); return t.length === 4 ? +t[1] : 0; }

  var A = MWE.SurvAuth = {};
  A.isAcct = function () { return lsGet(K.mode) === 'acct' && !!lsGet(K.token); };
  A.token = function () { return lsGet(K.token); };
  A.nick = function () { return lsGet(NICK); };
  A.hdr = function (h) { h = h || {}; var t = lsGet(K.token); if (t && lsGet(K.mode) === 'acct') h.Authorization = 'Bearer ' + t; return h; };
  A.chip = function () { var n = lsGet(NICK); return A.isAcct() ? (n || '계정') + ' ✓' : '게스트'; };
  A.did = did;
  /* 게스트 닉네임 (README 734): 직접 쓰지 않고 한글 별명을 뽑아 준다 — 「형용사 + 동물·사물 + 두 자리 수」(최대 11자). 이미 쓰던 닉네임이 있으면 그대로 둔다 */
  var ADJ = ['용감한', '졸린', '배고픈', '수줍은', '날쌘', '엉뚱한', '느긋한', '씩씩한', '따끈한', '새침한', '듬직한', '반짝이는', '심심한', '든든한', '수상한', '명랑한', '얼어붙은', '불타는', '떠돌이', '고독한', '말많은', '빠른', '조용한', '당당한', '허기진', '신난', '깜찍한', '무뚝뚝', '눈부신', '장난꾸러기'],
    NOUN = ['호랑이', '두꺼비', '다람쥐', '부엉이', '고래', '도깨비', '너구리', '수달', '거북이', '독수리', '여우', '펭귄', '멧돼지', '고슴도치', '해파리', '까마귀', '곰돌이', '사마귀', '낙타', '청설모', '칼잡이', '방랑자', '파수꾼', '궁수', '대장장이', '약초꾼', '떡볶이', '호빵', '감자', '주먹밥'];
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  A.rollNick = function () { var n; for (var i = 0; i < 20; i++) { n = pick(ADJ) + ' ' + pick(NOUN) + (10 + Math.floor(Math.random() * 90)); if (n.length <= 12) break; } return n.slice(0, 12); };
  A.nickFor = function () { var n = lsGet(NICK); if (!n) { n = A.rollNick(); lsSet(NICK, n); } return n; };
  A.reroll = function () { var n = A.rollNick(); lsSet(NICK, n); return n; };

  function req(method, path, body) {
    var h = A.hdr(body ? { 'Content-Type': 'application/json' } : {});
    return root.fetch(api() + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined }).then(function (r) { return r.json(); });
  }
  A.req = req;

  /* 로그인 성공 — 이 기기를 계정으로 */
  function setAcct(d, code) { lsSet(DID, d.did || did()); lsSet(NICK, d.nick); lsSet(K.token, d.token); if (code) lsSet(K.code, code); lsSet(K.mode, 'acct'); }
  /* 로그아웃 / 풀림 — 계정 did 는 기기를 떠나고 새 게스트 did 를 만든다 (이름은 남겨 둔다) */
  function leave(mode, nd) { lsSet(K.token, ''); lsSet(K.code, ''); lsSet(DID, nd || newDid()); lsSet(NICK, A.rollNick());   /* 로그아웃한 기기에 계정 닉이 남지 않게 — 새 게스트 별명 (README 744) */ lsSet(K.mode, mode || 'guest'); }

  /* 토큰이 없거나 곧 만료면 저장해 둔 코드로 조용히 다시 로그인한다. 코드가 무효(다른 기기에서 새로 받음)면 처음 상태로 */
  A.ensure = function () {
    if (lsGet(K.mode) !== 'acct') return Promise.resolve(false);
    if (lsGet(K.token) && exp() > Date.now() / 1000 + 2 * 86400) return Promise.resolve(true);
    var code = lsGet(K.code); if (!code) { leave(''); return Promise.resolve(false); }
    return req('POST', '/auth/login', { code: code }).then(function (d) {
      if (d && d.ok) { setAcct(d, code); return true; }
      if (d && d.err === 'code') leave('');
      return false;
    }).catch(function () { return false; });
  };

  /* ───── 화면 ───── */
  var F = 'font-family:MWFont,sans-serif;', STOP = ['keydown', 'keyup', 'pointerdown', 'pointerup', 'pointermove', 'wheel', 'touchstart', 'click', 'mousedown', 'mouseup'];
  function plate(D, bw, hot) {
    var cv = doc.createElement('canvas'), old = D.ctx; cv.width = cv.height = 96; D.ctx = cv.getContext('2d');
    try { D._plate(0, 0, 96, 96, 6, !!hot); } finally { D.ctx = old; }
    return 'border:' + bw + 'px solid transparent;border-image:url(' + cv.toDataURL() + ') 32 fill / ' + bw + 'px stretch;';
  }

  /* S = 서바이벌 게임, done = 닫힌 뒤 부르는 함수 */
  function open(S, screen, done, arg) {
    var D = S.D, PL = plate(D, 14), PB = plate(D, 7), PH = plate(D, 9, true), ov, box, closed = false, busy = false, keyH = null, pasteH = null;
    var close = function () { if (closed) return; closed = true; if (keyH) doc.removeEventListener('keydown', keyH, true); if (pasteH) doc.removeEventListener('paste', pasteH, true); if (ov.parentNode) ov.parentNode.removeChild(ov); if (done) done(); };
    ov = el('div', 'position:fixed;inset:0;z-index:99990;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.6);' + F);
    STOP.forEach(function (t) { ov.addEventListener(t, function (e) { e.stopPropagation(); }); });
    var st = el('style'); st.textContent = '.mwau-sc::-webkit-scrollbar{width:6px}.mwau-sc::-webkit-scrollbar-track{background:rgba(0,0,0,.35);border-radius:3px}.mwau-sc::-webkit-scrollbar-thumb{background:#c9954a;border-radius:3px}'; ov.appendChild(st);
    box = el('div', 'box-sizing:border-box;width:min(340px,94vw);max-height:92vh;display:flex;flex-direction:column;gap:10px;padding:2px;color:#dfe6f5;font-size:13px;' + PL);
    ov.appendChild(box); doc.body.appendChild(ov);

    var clear = function () { box.textContent = ''; if (keyH) { doc.removeEventListener('keydown', keyH, true); keyH = null; } if (pasteH) { doc.removeEventListener('paste', pasteH, true); pasteH = null; } busy = false; };
    var btn = function (txt, fn, o) { o = o || {}; var b = el('div', (o.hot ? PH : PB) + 'box-sizing:border-box;text-align:center;color:' + (o.col || (o.hot ? '#ffe9b0' : '#ffd36e')) + ';font-size:' + (o.fs || 15) + 'px;cursor:pointer;user-select:none;-webkit-user-select:none;' + (o.css || ''), txt); if (fn) b.addEventListener('click', function () { if (!busy) fn(b); }); return b; };
    var note = function (t, col) { return el('div', 'text-align:center;font-size:12px;color:' + (col || '#a08f6c') + ';line-height:1.5;min-height:18px;', t); };
    var title = function (t, sub) { var h = el('div', 'text-align:center;flex:none;'); h.appendChild(el('div', 'font-size:19px;color:#ffd36e;', t)); if (sub) h.appendChild(el('div', 'font-size:12px;color:#8fb6e8;margin-top:3px;', sub)); box.appendChild(h); };
    var back = function (fn) { var r = el('div', 'display:flex;justify-content:center;flex:none;'); r.appendChild(btn('뒤로', fn || close, { fs: 13, css: 'padding:3px 22px;' })); return r; };
    var slots = function (str) { var r = el('div', 'display:flex;gap:6px;justify-content:center;margin:2px 0;'); for (var i = 0; i < 6; i++) r.appendChild(el('div', (i === str.length ? PH : PB) + 'box-sizing:border-box;width:40px;height:44px;display:flex;align-items:center;justify-content:center;font-size:24px;color:#ffe9b0;', str[i] || '')); return r; };
    var field = function (label, val) { var r = el('div', 'display:flex;align-items:center;gap:8px;flex:none;'); r.appendChild(el('div', 'width:52px;color:#e0b060;font-size:13px;', label)); r.appendChild(el('div', PB + 'box-sizing:border-box;flex:1;color:#ffe9b0;font-size:16px;min-height:32px;display:flex;align-items:center;overflow:hidden;', val)); return r; };
    var input = function (val, ph) { var i = el('input', PB + 'box-sizing:border-box;flex:1;min-width:0;min-height:32px;background:rgba(0,0,0,.35);color:#ffe9b0;font:16px MWFont,sans-serif;outline:none;'); i.maxLength = 12; i.value = val || ''; i.placeholder = ph || ''; i.autocomplete = 'off'; return i; };
    var scrollBody = function () { var b = el('div', 'flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding-right:4px;'); b.className = 'mwau-sc'; return b; };

    /* 키패드: 왼쪽 알파벳 · 오른쪽 숫자, 단추 크기·줄 수 같게. 좁은 폰에서는 둘 다 같이 줄인다 */
    var pad = function (onKey, onBack) {
      var inner = Math.min(340, root.innerWidth * 0.94) - 28, b = Math.max(26, Math.min(36, Math.floor((inner - 44) / 7))), w = el('div', 'display:flex;gap:12px;justify-content:center;align-items:flex-start;flex:none;');
      var key = function (ch, col) { var k = btn(ch, function () { onKey(ch); }, { fs: b < 30 ? 13 : 15, css: 'width:' + b + 'px;height:' + b + 'px;display:flex;align-items:center;justify-content:center;padding:0;' + (col || '') }); return k; };
      var L = el('div', 'display:grid;grid-template-columns:repeat(5,' + b + 'px);grid-auto-rows:' + b + 'px;gap:4px;'), R = el('div', 'display:grid;grid-template-columns:repeat(2,' + b + 'px);grid-auto-rows:' + b + 'px;gap:4px;padding-left:12px;border-left:1px solid rgba(224,176,96,.35);');
      LETTERS.split('').forEach(function (c) { L.appendChild(key(c)); }); DIGITS.split('').forEach(function (c) { R.appendChild(key(c)); });
      R.appendChild(btn('⌫ 지우기', onBack, { fs: 12, col: '#e8a090', css: 'grid-column:1 / span 2;display:flex;align-items:center;justify-content:center;padding:0;' }));
      var lw = el('div', 'display:flex;flex-direction:column;gap:4px;'), rw = el('div', 'display:flex;flex-direction:column;gap:4px;');
      lw.appendChild(el('div', 'text-align:center;color:#a08f6c;font-size:11px;', '알파벳')); lw.appendChild(L); rw.appendChild(el('div', 'text-align:center;color:#a08f6c;font-size:11px;', '숫자')); rw.appendChild(R);
      w.appendChild(lw); w.appendChild(rw); return w;
    };

    var scr = {};
    scr.start = function () {
      clear(); title('거울전쟁 서바이벌', '어떻게 시작할까요?');
      box.appendChild(btn('로그인', scr.login, { hot: 1, fs: 18, css: 'padding:11px 0;' }));
      box.appendChild(btn('게스트로 시작', function () { lsSet(K.mode, 'guest'); close(); }, { fs: 18, css: 'padding:11px 0;' }));
      box.appendChild(btn('계정 만들기', scr.make, { css: 'padding:8px 0;' }));
      box.appendChild(note('계정이 있으면 기록과 이름이 기기를 옮겨도 이어집니다. 게스트도 명예의 전당과 대화방을 쓸 수 있어요.'));
    };
    scr.login = function (msg, red) {
      if (typeof msg !== 'string') msg = '';   /* 단추가 눌린 단추를 넘겨 줄 때 */
      clear(); title('로그인', '코드 6자를 눌러 주세요');
      var v = '', row = el('div', 'flex:none;'), nt = note(msg || '6칸이 차면 자동으로 로그인합니다', red ? '#e89090' : ''), draw = function () { row.textContent = ''; row.appendChild(slots(v)); };
      var press = function (ch) {
        if (busy || v.length >= 6) return; v += ch; draw();
        if (v.length === 6) { busy = true; nt.style.color = '#a08f6c'; nt.textContent = '확인 중…';
          req('POST', '/auth/login', { code: v, did: did() }).then(function (d) {
            if (d && d.ok) { setAcct(d, v); close(); return; }
            if (d && d.err === 'lock') return scr.lock(d.wait);
            if (d && d.err === 'off') return scr.login('지금은 로그인을 쓸 수 없어요. 게스트로 시작해 주세요', 1);
            scr.login(d && d.err === 'code' ? '코드가 맞지 않습니다 — 남은 기회 ' + d.left + '번' : '코드를 확인하지 못했어요', 1);
          }).catch(function () { scr.login('연결할 수 없어요. 게스트로 시작할 수 있어요', 1); }); }
      }, del = function () { if (busy) return; v = v.slice(0, -1); draw(); };
      /* 붙여넣기 (README 747): 영문·숫자만 골라 대문자로 6자 — 6칸이 차면 바로 로그인. PC 는 Ctrl/⌘+V, 터치 기기는 [붙여넣기] 단추(클립보드 읽기 허용 필요) */
      var pasteIn = function (t) { t = String(t || ''); var m6 = /(?:^|[^A-Za-z0-9])([A-Za-z0-9]{6})(?![A-Za-z0-9])/.exec(t); t = (m6 ? m6[1] : t).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);   /* 「Code: AB12CD」처럼 다른 영문이 섞여도 떨어진 6자 덩어리를 먼저 */ if (busy) return; if (!t) { nt.style.color = '#e89090'; nt.textContent = '붙여 넣은 글에 코드가 없어요'; return; } v = ''; draw(); t.split('').forEach(press); if (v.length < 6) { nt.style.color = '#a08f6c'; nt.textContent = '나머지 ' + (6 - v.length) + '자를 눌러 주세요'; } };
      var pb = el('div', 'display:flex;justify-content:center;flex:none;'); pb.appendChild(btn('붙여넣기', function () { try { root.navigator.clipboard.readText().then(pasteIn, function () { nt.style.color = '#e89090'; nt.textContent = '붙여넣기를 허용하지 않았어요 — 키패드로 눌러 주세요'; }); } catch (e) { nt.style.color = '#e89090'; nt.textContent = '이 브라우저는 붙여넣기 단추를 못 써요 — 키패드로 눌러 주세요'; } }, { fs: 13, css: 'padding:3px 18px;' }));
      draw(); box.appendChild(row); box.appendChild(nt); box.appendChild(pb); box.appendChild(pad(press, del)); box.appendChild(back(S_back));
      pasteH = function (e) { var t = (e.clipboardData || root.clipboardData); t = t ? t.getData('text') : ''; e.preventDefault(); e.stopPropagation(); pasteIn(t); }; doc.addEventListener('paste', pasteH, true);
      keyH = function (e) { if (busy || e.ctrlKey || e.metaKey || e.altKey) return; var k = e.key; if (k === 'Backspace') { del(); e.preventDefault(); e.stopPropagation(); } else if (/^[A-Za-z0-9]$/.test(k)) { press(k.toUpperCase()); e.preventDefault(); e.stopPropagation(); } };
      doc.addEventListener('keydown', keyH, true);
    };
    scr.lock = function (wait) { clear(); title('로그인'); box.appendChild(el('div', PB + 'box-sizing:border-box;padding:16px 8px;text-align:center;color:#e89090;font-size:14px;line-height:1.7;', '틀린 횟수가 많아 잠시 쉽니다\n' + Math.max(1, Math.ceil(wait / 60)) + '분 뒤에 다시 시도할 수 있어요')); box.lastChild.style.whiteSpace = 'pre-line'; box.appendChild(note('이미 로그인된 기기는 그대로 쓸 수 있어요')); box.appendChild(back(S_back)); };
    scr.make = function () {
      clear(); title('계정 만들기', '코드를 받는 중…'); busy = true;
      req('POST', '/auth/register', { did: did(), nick: lsGet(NICK) }).then(function (d) {
        if (d && d.ok) { setAcct({ did: did(), nick: d.nick, token: d.token }, d.code); return scr.code(d.code); }
        clear(); title('계정 만들기'); box.appendChild(note(d && d.err === 'many' ? '오늘은 더 만들 수 없어요. 내일 다시 시도해 주세요' : d && d.err === 'off' ? '지금은 계정을 만들 수 없어요' : '계정을 만들지 못했어요', '#e89090')); box.appendChild(back(S_back));
      }).catch(function () { clear(); title('계정 만들기'); box.appendChild(note('연결할 수 없어요. 잠시 뒤 다시 시도해 주세요', '#e89090')); box.appendChild(back(S_back)); });
    };
    scr.code = function (code) {
      clear(); title('계정 만들기', '1/2 — 당신의 코드가 나왔어요'); box.appendChild(slots(code));
      box.appendChild(note('이 코드가 로그인 열쇠입니다', '#e0b060'));
      box.appendChild(note('꼭 적어 두거나 화면을 캡처해 두세요. 다른 기기에서 이 코드만 누르면 내 기록이 이어집니다.'));
      box.appendChild(btn('확인했어요', scr.nick, { hot: 1, fs: 17, css: 'padding:10px 0;' }));
      /* 가입 취소 (README 738): 방금 만든 계정만 서버에서 지우고(기록은 게스트 것으로 남음) 게스트로 돌아간다 */
      box.appendChild(btn('가입 취소', function () { if (busy) return; busy = true;
        req('POST', '/me/cancel').then(function (d) { busy = false; if (d && d.ok) { lsSet(K.token, ''); lsSet(K.code, ''); lsSet(K.mode, 'guest'); S_back(); } else scr.code(code); }).catch(function () { busy = false; });
      }, { fs: 13, col: '#a08f6c', css: 'padding:6px 0;' }));
      /* 다시 뽑기 (README 733): 마음에 안 들면 새 코드를 받는다 — 옛 코드는 바로 무효. 마이 메뉴의 「새로 받기」와 같은 서버 길 */
      box.appendChild(btn('다시 뽑기', function () { if (busy) return; busy = true;
        req('POST', '/me/recode').then(function (d) { busy = false; if (d && d.ok) { lsSet(K.code, d.code); lsSet(K.token, d.token); scr.code(d.code); } }).catch(function () { busy = false; });
      }, { fs: 14, css: 'padding:7px 0;' }));
    };
    scr.nick = function () {
      clear(); title('계정 만들기', '2/2 — 이름을 정하세요');
      var cur = lsGet(NICK), inp = input(cur, '이름 (12자까지)'), r = el('div', 'display:flex;align-items:center;gap:8px;flex:none;'), nt = note('이름은 명예의 전당·대화방·초대 링크에 나옵니다. 나중에 마이에서 7일에 한 번 바꿀 수 있어요.');
      r.appendChild(el('div', 'width:52px;color:#e0b060;font-size:13px;', '닉네임')); r.appendChild(inp); box.appendChild(r); box.appendChild(nt);
      box.appendChild(btn('시작하기', function () {
        var n = inp.value.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12); if (n.length < 2) { nt.style.color = '#e89090'; nt.textContent = '이름은 2자 이상이에요'; return; }
        if (n === cur) { close(); return; } busy = true; nt.style.color = '#a08f6c'; nt.textContent = '저장 중…';
        req('POST', '/me/nick', { nick: n }).then(function (d) { busy = false; if (d && d.ok) { lsSet(NICK, d.nick); close(); } else { nt.style.color = '#e89090'; nt.textContent = d && d.err === 'taken' ? '이미 쓰는 이름이에요' : d && d.err === 'nick' ? '쓸 수 없는 이름이에요' : '저장하지 못했어요'; } }).catch(function () { busy = false; nt.style.color = '#e89090'; nt.textContent = '연결할 수 없어요'; });
      }, { hot: 1, fs: 17, css: 'padding:10px 0;' }));
      box.appendChild(back(function () { close(); }));
    };

    /* 마이 */
    scr.my = function (info) {
      if (info && info.nodeType) info = null;
      clear(); var acct = A.isAcct(); title('마이', acct ? '계정 · ' + lsGet(NICK) + ' ✓' : '게스트');
      var body = scrollBody(), nt = note(''); box.appendChild(body);
      body.appendChild(field('닉네임', lsGet(NICK) || '(없음)'));
      var edit = btn(!acct ? '이름 다시 뽑기' : info && info.wait > 0 ? '이름 바꾸기 (' + Math.ceil(info.wait / 86400) + '일 뒤 가능)' : '이름 바꾸기', function () { if (!acct) { A.reroll(); return scr.my(info); } if (info && info.wait > 0) return; renick(); }, { fs: 14, col: acct && info && info.wait > 0 ? '#a08f6c' : '', css: 'padding:8px 0;' });
      body.appendChild(edit);
      var renick = function () {
        body.removeChild(edit); var r = el('div', 'display:flex;gap:6px;'), inp = input(lsGet(NICK)); r.appendChild(inp); r.appendChild(btn('저장', function () {
          var n = inp.value.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12); if (n.length < 2) { nt.style.color = '#e89090'; nt.textContent = '이름은 2자 이상이에요'; return; }
          if (!acct) { lsSet(NICK, n); return scr.my(info); } busy = true;
          req('POST', '/me/nick', { nick: n }).then(function (d) { busy = false; if (d && d.ok) { lsSet(NICK, d.nick); load(); } else { nt.style.color = '#e89090'; nt.textContent = d && d.err === 'taken' ? '이미 쓰는 이름이에요' : d && d.err === 'nick' ? '쓸 수 없는 이름이에요' : d && d.err === 'wait' ? Math.ceil(d.wait / 86400) + '일 뒤에 바꿀 수 있어요' : '저장하지 못했어요'; } }).catch(function () { busy = false; nt.textContent = '연결할 수 없어요'; });
        }, { fs: 14, css: 'padding:0 14px;display:flex;align-items:center;' })); body.insertBefore(r, body.children[1]); inp.focus();
      };
      var load = function () { if (acct) req('GET', '/me').then(function (d) { if (d && d.ok) scr.my(d); }).catch(function () {}); else scr.my(null); };
      var addRecs = function () {
        var recs = el('div', PB + 'box-sizing:border-box;padding:8px 10px;color:#cfd8ea;font-size:13px;line-height:1.7;'), NM = { 0: '대도', 1: '무사', 3: '마법궁수', 4: '마법창병' };
        recs.appendChild(el('div', 'color:#e0b060;', '내 기록'));
        /* 내 기록 (README 737): 칭호 · 전적 · 갈래별 최고 기록(결과·레벨·처치·순위) — 서버 /profile?did= (게스트도 자기 기기 ID 로 본다) */
        var fill = el('div', 'display:flex;flex-direction:column;gap:3px;'); fill.appendChild(el('div', 'color:#8f7f60;', '불러오는 중…')); recs.appendChild(fill);
        var res = function (t) { return t >= 2000 ? '보스 클리어' : t > 600 ? '보스전' : t >= 600 ? '10분 완주' : Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); };
        req('GET', '/profile?did=' + encodeURIComponent(did())).then(function (d) {
          fill.textContent = '';
          if (!d || !d.ok) { fill.appendChild(el('div', 'color:#8f7f60;', '불러오지 못했어요')); return; }
          var TIf = MWE.DefenseGame && MWE.DefenseGame.RANK && MWE.DefenseGame.RANK.ti, tb = TIf && d.ti ? TIf(d.ti, 11) : null;
          if (tb) { var tr = el('div', ''); tr.appendChild(tb); fill.appendChild(tr); }
          if (d.st) { var t = d.st, hh = Math.floor(t.secs / 3600), mm = Math.floor(t.secs % 3600 / 60);
            fill.appendChild(el('div', 'color:#ffe9b0;font-size:12px;', '판 ' + t.games + ' · 처치 ' + Number(t.kills).toLocaleString() + ' · 버틴 ' + (hh ? hh + '시간 ' : '') + mm + '분 · 완주 ' + t.full + ' · 보스 ' + t.boss)); }
          if (!d.recs.length) fill.appendChild(el('div', 'color:#8f7f60;', '아직 올린 기록이 없어요'));
          d.recs.forEach(function (r) { var ln = el('div', 'display:flex;gap:8px;align-items:baseline;'); ln.appendChild(el('span', 'width:56px;color:#ffe9b0;', NM[r.stage] || '?')); ln.appendChild(el('span', 'flex:1;', res(r.time))); ln.appendChild(el('span', 'color:#9cc0ff;font-size:11px;', 'Lv ' + r.lost)); ln.appendChild(el('span', 'color:#ffd36e;font-size:11px;', r.rank + '위')); fill.appendChild(ln); });
        }).catch(function () { fill.textContent = ''; fill.appendChild(el('div', 'color:#8f7f60;', '불러오지 못했어요')); });
        body.appendChild(recs);
      };
      if (acct) {
        var shown = false, cb = btn('내 코드 보기', function () { shown = !shown; cb.textContent = shown ? lsGet(K.code) || '(이 기기에 없음)' : '내 코드 보기'; cb.style.letterSpacing = shown ? '4px' : ''; }, { fs: 14, css: 'flex:1.6;padding:8px 0;' });
        var rc = btn('새로 받기', function (b) { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '정말요?'; root.setTimeout(function () { b.dataset.sure = ''; b.textContent = '새로 받기'; }, 3000); return; }
          busy = true; req('POST', '/me/recode').then(function (d) { busy = false; if (d && d.ok) { lsSet(K.code, d.code); lsSet(K.token, d.token); shown = true; cb.textContent = d.code; cb.style.letterSpacing = '4px'; nt.style.color = '#8fd09a'; nt.textContent = '새 코드예요. 옛 코드는 더 쓸 수 없어요'; b.textContent = '새로 받기'; b.dataset.sure = ''; } else nt.textContent = '받지 못했어요'; }).catch(function () { busy = false; nt.textContent = '연결할 수 없어요'; }); }, { fs: 14, css: 'flex:1;padding:8px 0;' });
        var cr = el('div', 'display:flex;gap:8px;'); cr.appendChild(cb); cr.appendChild(rc); body.appendChild(cr);
        addRecs();
      } else {
        addRecs();
        body.appendChild(btn('계정 만들기 — 지금 기록을 계정으로', scr.make, { hot: 1, fs: 14, css: 'padding:9px 0;' }));
        body.appendChild(btn('로그인', scr.login, { fs: 14, css: 'padding:8px 0;' }));
      }
      body.appendChild(nt);
      var ft = el('div', 'flex:none;display:flex;flex-direction:column;gap:8px;');
      if (acct) { var r2 = el('div', 'display:flex;gap:8px;');
        r2.appendChild(btn('로그아웃', function () { scr.out(); }, { css: 'flex:1;padding:8px 0;' }));   /* 바로 나가지 않고 확인 창 (README 746) */
        r2.appendChild(btn('계정 삭제', function (b) { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '기록도 사라져요 — 한 번 더'; root.setTimeout(function () { b.dataset.sure = ''; b.textContent = '계정 삭제'; }, 3500); return; }
          busy = true; req('POST', '/me/delete').then(function (d) { busy = false; if (d && d.ok) { leave('guest'); close(); } else { nt.style.color = '#e89090'; nt.textContent = '지우지 못했어요'; } }).catch(function () { busy = false; nt.textContent = '연결할 수 없어요'; }); }, { col: '#e8a090', fs: 13, css: 'flex:1;padding:8px 0;' }));
        ft.appendChild(r2); }
      ft.appendChild(back(close)); box.appendChild(ft);
      if (acct && !info) load();
    };
    /* 로그아웃 확인 (README 746): 이 기기에서 코드가 지워진다는 것을 알리고 코드를 보여 준다(복사·공유). 로그아웃하면 새 게스트 did 를 서버에 이어 둔다(복구 때 그 기기인지 확인용) */
    scr.out = function () {
      clear(); title('로그아웃'); var code = lsGet(K.code), nt2 = note('');
      box.appendChild(note('이 기기에서 코드가 지워져요. 다시 들어오려면 이 코드가 필요해요', '#e0b060'));
      if (code) { box.appendChild(slots(code)); var cr = el('div', 'display:flex;gap:8px;flex:none;');
        cr.appendChild(btn('복사', function () { try { root.navigator.clipboard.writeText(code).then(function () { nt2.textContent = '복사했어요'; }, function () { nt2.textContent = '복사하지 못했어요 — 직접 적어 두세요'; }); } catch (e) { nt2.textContent = '복사하지 못했어요 — 직접 적어 두세요'; } }, { fs: 14, css: 'flex:1;padding:8px 0;' }));
        cr.appendChild(btn('공유로 저장', function () { var t = '거울전쟁 서바이벌 로그인 코드: ' + code; if (root.navigator.share) root.navigator.share({ text: t }).catch(function () {}); else { try { root.navigator.clipboard.writeText(t); nt2.textContent = '공유를 못 해서 복사했어요'; } catch (e) {} } }, { fs: 14, css: 'flex:1;padding:8px 0;' }));
        box.appendChild(cr); }
      else box.appendChild(note('이 기기에는 코드가 없어요. 다른 기기에서 확인하거나, 취소하고 마이의 [새로 받기]로 새 코드를 받아 두세요', '#e89090'));
      box.appendChild(nt2);
      var r3 = el('div', 'display:flex;gap:8px;flex:none;');
      r3.appendChild(btn('로그아웃', function () { busy = true; var nd = newDid(); req('POST', '/me/logout', { did: nd }).catch(function () {}).then(function () { busy = false; leave('guest', nd); close(); }); }, { hot: 1, css: 'flex:1;padding:8px 0;' }));
      r3.appendChild(btn('취소', function () { scr.my(null); }, { css: 'flex:1;padding:8px 0;' }));
      box.appendChild(r3);
    };
    /* 쪽지 (README 746): 운영자가 보낸 것 — code = 복구 코드(이 코드로 로그인하면 쓴 것으로 지워짐, 아니면 24시간 뒤), msg = 쪽지(확인하면 지움) */
    scr.inbox = function (list) {
      clear(); title('쪽지', '운영자가 보냈어요'); var body = scrollBody(), nt2 = note(''), me = did(); box.appendChild(body);
      (list || []).forEach(function (m) {
        var p = el('div', PB + 'box-sizing:border-box;padding:10px;display:flex;flex-direction:column;gap:8px;');
        if (m.kind === 'code') {
          p.appendChild(el('div', 'color:#e0b060;', '새 로그인 코드예요')); p.appendChild(slots(m.msg));
          p.appendChild(el('div', 'font-size:12px;color:#a08f6c;line-height:1.5;', '옛 코드는 더 쓸 수 없어요. 아래 단추로 바로 로그인하고, 코드는 꼭 저장해 두세요'));
          p.appendChild(btn('이 코드로 로그인', function () { busy = true;
            Promise.all((list || []).filter(function (x) { return x.kind !== 'code'; }).map(function (x) { return req('POST', '/inbox/read', { did: me, id: x.id }).catch(function () {}); }))   /* 함께 본 쪽지는 읽은 것으로(로그인하면 계정으로 옮겨지기 전에) */
            .then(function () { return req('POST', '/auth/login', { code: m.msg, did: me }); }).then(function (d) { busy = false; if (d && d.ok) { setAcct(d, m.msg); close(); } else { nt2.style.color = '#e89090'; nt2.textContent = '로그인하지 못했어요 — 코드가 바뀌었을 수 있어요'; } }).catch(function () { busy = false; nt2.textContent = '연결할 수 없어요'; });
          }, { hot: 1, fs: 15, css: 'padding:8px 0;' }));
        } else p.appendChild(el('div', 'color:#dfe6f5;line-height:1.6;white-space:pre-wrap;word-break:break-all;', m.msg));
        body.appendChild(p);
      });
      box.appendChild(nt2);
      box.appendChild(btn('확인', function () { (list || []).forEach(function (m) { if (m.kind !== 'code') req('POST', '/inbox/read', { did: me, id: m.id }).catch(function () {}); }); close(); }, { fs: 15, css: 'padding:8px 0;flex:none;' }));
    };
    var S_back = function () { if (screen === 'my') scr.my(null); else if (screen === 'make' || screen === 'login') close(); else scr.start(); };
    if (screen === 'my') scr.my(null); else if (screen === 'make') scr.make(); else if (screen === 'login') scr.login(); else if (screen === 'inbox') scr.inbox(arg); else scr.start();
  }

  /* 서바이벌이 캐릭터 고르는 화면을 열 때 부른다: 처음이면 로그인·게스트 판, 계정이면 조용히 토큰 갱신 */
  /* 쪽지 확인 (README 746): 게임 시작(캐릭터 고르기)·대화방을 열 때. 계정이면 토큰을 먼저 새로 받고 */
  A.checkInbox = function (S) {
    if (!api() || S._authOpen) return;
    var go = function () { req('GET', '/inbox?did=' + encodeURIComponent(did())).then(function (d) { if (!d || !d.ok || !d.list) return;
      var mine = lsGet(K.code); d.list = d.list.filter(function (m) { if (m.kind === 'code' && m.msg === mine) { req('POST', '/inbox/read', { did: did(), id: m.id }).catch(function () {}); return false; } return true; });   /* 이미 이 기기의 코드면 다 쓴 복구 쪽지 — 지우고 안 띄운다 (README 748) */
      if (!d.list.length || S._authOpen) return; S._authOpen = true; open(S, 'inbox', function () { S._authOpen = false; }, d.list); }).catch(function () {}); };
    if (lsGet(K.mode) === 'acct') A.ensure().then(function (ok) { if (ok) go(); }); else go();
  };
  A.gate = function (S) {
    if (!MWE.DefenseGame || !api()) return;
    var m = lsGet(K.mode);
    A.nickFor();
    if (m === 'acct' || m === 'guest') { A.checkInbox(S); return; }
    if (S._authOpen) return; S._authOpen = true;
    open(S, 'start', function () { S._authOpen = false; });
  };
  /* 기록을 올리다가 가입 (README 735): 계정 만들기 화면부터 열고, 끝나면(닫으면) cb */
  A.openMake = function (S, cb) { if (S._authOpen) return; S._authOpen = true; open(S, 'make', function () { S._authOpen = false; if (cb) cb(); }); };
  /* 기록 올리다가 로그인 (README 743): 이미 계정이 있는데 이 기기만 게스트인 경우 */
  A.openLogin = function (S, cb) { if (S._authOpen) return; S._authOpen = true; open(S, 'login', function () { S._authOpen = false; if (cb) cb(); }); };
  A.openMy = function (S) { if (S._authOpen) return; S._authOpen = true; open(S, 'my', function () { S._authOpen = false; }); };
})(typeof window !== 'undefined' ? window : globalThis);
