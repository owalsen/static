/* 거울전쟁 서바이벌 (2026-11-19 사용자 요청) — 흑마술파 도둑 한 명으로 사방에서 오는 적을 버틴다.
   디펜스(defense.js)와 같은 캔버스·그림·소리·유닛 데이터를 쓴다. 이 파일은 모드 선택 화면(defense-mode.js)에서 [서바이벌]을 고른 뒤에야 받는다 — 디펜스만 하는 사람의 로딩은 늘지 않는다.
   연결: DefenseGame 인스턴스 D 의 D.sub 에 이 게임이 들어가 있는 동안 D._frame 은 sub.frame(dt) 만 부르고, D 의 입력 처리는 쉰다(defense.js 의 `if (self.sub) return`).
         화면 크기(D.W·D.H·D.rs)와 유닛 그리기(D._drawUnit)·체력 바·돌판(_plate)은 D 것을 그대로 빌린다.
   단계: 1 뼈대(이동·카메라·빈 HUD) / 2 전투(사방 스폰·추적·자동 단도·피격·사망) / 3 성장(경험치·레벨업 카드·붉은보석 도둑 스킬 16개·전직 3갈래) / 4 웨이브 10단계·보스·결과 리포트 ← 지금 여기 / 3 성장(레벨업 카드·붉은보석 도둑 스킬·전직) / 4 웨이브 10단계·보스·승패 / 5 마무리
   좌표: 전장 좌표 = 화면 픽셀과 같은 단위(확대 ZOOM 전). 필드는 끝이 없다 — 바닥 조각(D.ground, 448×192)을 가로세로로 이어 깐다. */
(function (root) {
  'use strict';
  var MWE = root.MWE;
  var TESTQ = {};   /* README 755: 주소에서 실제로 읽어 쓴 시험 값 — 명예의 전당 막는 목록(_rankRes). 모르는 값(fbclid·utm_ 등)은 막지 않는다 */
  var q = function (k, d) { var m = new RegExp('[?&]' + k + '=([0-9.]+)').exec(root.location.search); if (m) TESTQ[k] = 1; return m ? +m[1] : d; };
  var CFG = {
    HERO: 55,                    // 도둑 (흑마술파 55 — 체력 120, 다트 던지기)
    ZOOM: q('zoom', 1),          // 전장 확대 배수: 1 = 디펜스와 같은 크기. 시야를 넓히려면 0.8 쯤 (?zoom=0.8 로 견주어 본다 — 폰에서 확인 후 확정)
    HERO_Y: q('heroy', 0.47),   /* 0.42 → 0.47 (372번, 2026-11-23 사용자 "투룡을 위로 쏘면 잘 안 보여서 플레이어 위치를 살짝만 더 아래로") */    // 도둑이 서는 화면 세로 자리 (가운데보다 조금 위 — 끄는 엄지가 아래쪽을 가린다)
    SPEED: q('speed', 1.6),      // 도둑 걷는 속도 = 디펜스의 걷는 속도 × 이 값 (적보다 확실히 빨라야 보고 피한다)
    TIME: 600, SHOWN: 7,   /* 328번: 7웨이브(7분) 뒤 '최후의 3분'(RAGE)까지 한 판 10분 */
    RAGE: { show: 3.4, at: q('rageat', 420), hp: q('ragehp', 2), minHit: q('ragehit', 0.2), spd: 1.2, stageSec: 60, hpS: [1.5, 2, 2.5], minS: [0.1, 0.2, 0.2], spdS: [1.2, 1.2, 1.3], names: ['최후의 3분', '최후의 2분 — 적이 더 단단해진다', '최후의 1분 — 적이 더 빨라진다'], elite: { p: q('elitep', 0.15), hp: q('elitehp', 0.5) } },   /* 684번(2026-12-05 사용자 "(683번으로) 너무 쉬워져서 대신 중간 보스급의 비율을 많이 섞어 줘"): 최후의 3분에 보통 물량으로 나올 적 가운데 elite.p 를 중간 우두머리급으로 — 지금까지 나온 웨이브들의 중간 우두머리 가운데 하나, 체력은 그 중간 우두머리의 elite.hp 배, 피해·걸음·크기는 중간 우두머리와 같다. 알림은 띄우지 않는다(처치 알림도). 물량 자리를 나눠 쓰므로 전체 마릿수는 683번 그대로 */   /* 411번(2026-11-27 사용자, 굴곡 안 1·2·3): 최후의 3분을 **1분씩 세 단계**로 — 7:00 에 한꺼번에(체력 2배·최소 피해 20%·속도 1.2배) 조이던 것을 hpS·minS·spdS 차례로. 처음 1분은 전보다 약하고(1.5배·10%), 마지막 1분은 더 세다(2.5배·속도 1.3배). 봇이 대부분 7:10~7:30 에 쓰러져 '벽에 부딪혀 바로 끝나는' 판이었다 */   /* 2026-11-20 사용자 "7분 이후에는 전체 몹들이 7분대보다 2배 이상 강해져서 10분까지 지속. 한 대 맞으면 1/5 이상은 무조건 닳게. 공속과 걷기 빠르기는 1.2배": at 초부터 적 체력 × hp(그때 살아 있던 적도), 한 대 피해가 적어도 최대 체력 × minHit, 걸음·휘두르기·공격 대기 × spd */         // 한 판 7분, 화면에 보이는 웨이브 7단계 (319번, 2026-11-20 사용자 "10웨이브가 길게 느껴져서 7까지로, 대신 어려움 굴곡은 똑같이"): 아래 WAVE.list 의 난이도 10칸은 그대로 두고 한 칸을 60초 → 42초로 — 같은 굴곡을 7분에 지난다. 화면의 '웨이브 n/7' 은 1분마다
    STICK: { r: 44, dead: 5 },   // 가상 조이스틱: 누른 곳이 중심, r 만큼 끌면 최고 속도, dead 안쪽은 멈춤
    SAFE: { top: 20, bottom: 24 },   // 디펜스의 SAFE 와 같다 (상태 표시줄·홈 막대 자리)
    SLOTS: 6,
    /* 전투 (2단계). 수치는 원작에서 출발: 피해 = 원본 피해 공식(rules.damage), 적 걷는 속도 = 디펜스와 같은 식(walkPx × 틱 × 0.45) */
    ATK: { sec: q('atk', 0.8), lv: q('atklv', 0.016), min: 0.4, range: q('range', 170), shot: q('shot', 840), dmg: q('dmg', 1.32), life: 0.45, anim: 2.4 },   // 단도 던지기: 간격(초)·사거리(화면 폭 절반 안쪽)·단도 속도·피해 배수(원본 공격값 19 → 25: 첫 무리 해골전사(체력 52)·좀비(73) 모두 세 방 — 2026-11-19 사용자 요청, 전에는 2.8 = 53 으로 해골전사 한 방). 도둑의 모든 스킬 피해가 이 값에 곱해진다
    FOE: { dmg: q('edmg', 0.52), hp: q('ehp', 0.7),   /* 496번(2026-12-03 사용자 "전체적으로 몹의 체력을 현재의 70% 정도로. 공격력은 그대로"): 1 → 0.7 — 웨이브의 모든 적(중간 우두머리·우두머리 포함) */ reach: 24, rs: 0.07, rangeMax: 150, from3: 2, range3: q('erange', 210), shot: q('eshot', 190), sep: 20, body: 20, far: 1000 },   // 적: 피해·체력 배수, 근접 닿는 거리, 사거리 배율(디펜스 RANGE_SCALE)·원거리 상한, from3 단계(0부터)부터 원거리 적은 모두 사거리 range3 — 도둑 단도(170) 밖에서 멈춰 쏜다 (2026-11-19 사용자 "적 투사체가 없어서 쉬워, 3단계부터 투사체 날아오게" — 전에는 150 이라 쏘기 전에 단도에 쓰러졌다), 적 발사체 속도(170 → 190), 서로 밀어내는 거리, 이보다 멀어지면 화면 둘레로 다시 보낸다
    CRIT: { p: q('crit', 0.1), mul: 2, p2: q('crit2', 0.15), mul2: 4 },   // 치명타(붉은보석 도둑에서): 확률·피해 배수. 더블 크리티컬 = 치명타가 났을 때 p2 확률로, 피해 mul2 배. 숫자 색: 보통 흰색 · 치명타 노랑 · 더블 붉은색 (NUM)
    BOOM: { touch: 30, radius: 46 },   // 좀비 자폭: 닿으면 터진다
    DEF: { lvk: q('deflv', 0.25), min: q('dmin', 0.3), lateLv: q('latelv', 30), lateK: q('latek', 0.04) },   // lateLv·lateK (343번, 2026-11-20 사용자 "고레벨 이후에는 맞아도 체력이 거의 안 달아서 몹들의 공격이 강해져야"): 도둑 레벨 lateLv 를 넘으면 레벨마다 적 피해 +lateK (레벨 40 ×1.4 · 50 ×1.8 · 60 ×2.2)   // 도둑이 받는 피해 (294·295번): 방어 계산에 넣는 레벨 = 도둑 레벨 × lvk (원작 방어 = def + defGrow×레벨/4 → 레벨 40 이면 25 라 후반 적이 전부 1 을 쳤다. 0.25 면 5 + 레벨/8), min = 방어가 아무리 높아도 적 공격값의 이 비율은 들어간다
    HURT: { inv: 0.25, flash: 0.35 , red: 0.18, blink: 0.07, blinkMax: 1, shake: [2.5, 6], shakeSec: 0.16, gap: 0.3, snd: q('hurtsnd', 5011), vol: 0.45, numLife: 0.9 },  // 도둑이 맞은 뒤 무적 시간(여럿이 한 틱에 겹쳐 치는 것 방지)·화면 가장자리 붉은 빛
    /* 웨이브 10단계 (4단계, 2026-11-19 사용자 안: 처음엔 쉬운 적, 10단계로 갈수록 모든 유닛). 1분에 한 단계.
       add = 그 단계에 새로 나오는 유닛(세 진영 모두 — 기본 공격이 있는 유닛만). 뽑힐 비중: 새로 나온 단계 3 · 한 단계 전 2 · 두 단계 전 1 · 그보다 옛것 0.4 — 10단계는 전부 같은 비중(모든 유닛이 다 나온다).
       rate = 초당 마릿수, cap = 살아 있는 적 상한, hp = 체력 배수. boss = 그 단계가 시작될 때 나오는 우두머리 [유닛, 체력 배수] */
    WAVE: { sec: q('wavesec', 42), margin: 50, shownDmg: { 3: 1.2, 4: 1.2, 5: 1.2 },   /* 522번(2026-12-03 사용자 "3,4,5 몬스터의 공격력을 20% 더 상승" → 어느 3·4·5 인지 묻자 "웨이브"): **화면에 보이는 웨이브**(1분 단위, _shown) 3·4·5 = 2:00~5:00 에 받는 적 피해 × 1.2. 아래 list 의 난이도 칸(42초)과는 다른 단위다 */ capK: q('capk', 0.6),   /* 492번(2026-12-03 사용자 "몬스터가 계속 쌓이고 기기도 느려짐 — 최대 수의 일정 비율을 넘으면 젠이 안 되게"): 화면에 동시에 있는 적의 상한 = 아래 표의 cap × capK. 마법궁수 봇 4판: 3·4·5분 적 수 215·235·295 → 130·175·175 */ list: [
      { add: [28, 31], rate: 1.1, cap: 60, hp: 1, dmg: 0.7 },                         // 1 해골전사 좀비 (2026-11-19 사용자 "초반이 너무 어려워": rate 1.4·cap 80 → 1.1·60, 적 피해 ×0.7 — 체력은 그대로라 첫 무리는 여전히 세 방)
      { add: [43, 46], rate: 1.5, cap: 95, hp: 1, dmg: 0.8, mini: [43, 14] },   // (1.8·110 → 1.5·95, 피해 ×0.8, 중간 우두머리 늑대 체력 25 → 14배)
                                        // 2 늑대 박쥐
      { add: [32, 7, 29, 52], rate: 2.8, cap: 160, hp: 1.35, mini: [29, 20] },   // (사용자 "3,4,5 를 어렵게": 2.5·1.2 → 2.8·1.35)
                                  // 3 유령 격투가 해골기사 궁수(4단계에서 앞당김 — 투사체) (2026-11-19 사용자 "3·4단계 넘어갈 때 더 어렵게": rate 2.3·hp 1 → 2.5·1.2. 2.7·1.3 은 봇 셋 다 쓰러짐)
      { add: [68, 0, 52, 4], rate: 3.4, cap: 190, hp: 1.6, boss: [30, 18], mini: [0, 20] },   // (3.0·1.4 → 3.4·1.6)
               // 4 개미 전사(해방) 전사(흑) 궁수 · 우두머리 듀라한 (2.8·1.1 → 3.0·1.4. 3.3·1.6 은 너무 어려움)
      { add: [36, 35, 11, 6, 33], rate: 3.8, cap: 215, hp: 1.8, mini: [36, 16] },   // (3.3·1.5 → 3.8·1.8, 중간 우두머리는 절대 체력을 그대로)
                          // 5 늑대인간 흡혈귀 정령사 창검사 리치
      { add: [39, 15, 8, 53, 49, 1], rate: 3.8, cap: 230, hp: 2, mini: [39, 20] },                  // 6 데몬 마법전사 무도가 흑전사 흑마술사 기사
      { add: [69, 25, 12, 10, 56, 57, 40], rate: 4.3, cap: 260, hp: 2.6, boss: [47, 16], mini: [57, 18] },   // 7 거미 악령술사 마법사 의적 대도 마기사 데빌 · 우두머리 드래곤
      { add: [30, 44, 45, 2, 16, 50, 26, 5, 66], rate: 4.8, cap: 290, hp: 3.2, mini: [44, 16] },      // 8 듀라한 켈베로스 펜릴 창기사 마법기사 요마술사 강신술사 명궁 구렁이
      { add: [70, 54, 3, 22, 9, 13, 41, 27, 51, 19], rate: 5.4, cap: 320, hp: 3.4, mini: [54, 14] },   /* 411번: 6분대(이 칸과 다음 칸)의 적 체력 4·5 → 3.4·4.2 — 최후의 3분 직전은 '내가 가장 센 순간'이 되게 */  // 9 전갈 흑기사 성기사 엔젤 나이트 도사 장로 사탄 사술사 대마술사 주교
      { add: [47, 67, 21, 59, 61, 62, 20, 58, 63, 64], rate: 6.2, cap: 340, hp: 4.2, boss: [34, 32], mini: [47, 10] } ] },   /* 5단계부터 적 체력 (2026-11-19 사용자 "6단계부터 애들이 너무 빠르게 죽음"): 1.2·1.3·1.4·1.5·1.6·1.8 → 1.5·2·2.6·3.2·4·5 (1.8·2.6·3.4·4.4·5.5·7 은 봇 셋 다 6~8단계에서 쓰러짐). 우두머리·중간 우두머리의 배수는 웨이브 배수와 곱해지므로 그만큼 나눠 절대 체력을 거의 그대로(중간 우두머리는 조금 위로) */   // 10 드래곤 신수사 환술사 인챈터 마녀 소환사 … · 우두머리 다크로드
    /* 돌진 (2026-11-19 사용자 지시 — 뱀서류 분석 글의 "무리 돌진"): 3단계부터 한쪽에서 떼가 줄지어 나타나 곧게 달려 지나간다(도둑을 쫓지 않는다).
       먼저 warn 초 동안 지나갈 길(폭 band)을 붉게 보이고 화면 가장자리에 화살표 → 그 길 밖으로 비키면 된다. 닿으면 한 번에 피해 × dmg, 같은 놈은 0.8초 뒤에야 다시 친다.
       every·n = [3단계 값, 10단계 값] (단계에 따라 고르게 바뀐다), unit = [이 단계부터, 유닛] */
    RUSH: { from: 2, every: [36, 22], n: [12, 30], speed: 150, band: 200, warn: 1.7, dist: 580, dmg: 1.3, touch: 22, dot: q('rushdot', 0.3), tick: 0.25, slowSec: 0.5, slow: q('rushslow', 0.3),   /* 409번(2026-11-26 사용자 "감속 70%로 감속하고 닿는 동안 30% 퍼뎀 감소"): 닿으면 걸음이 **70% 느려진다**(× slow 0.3 — 전에는 냉기탄의 감속을 빌려 썼다), 닿아 있는 동안 잃는 체력 초당 10% → **30%** */   /* 407번(2026-11-26 사용자 "가끔 나오는 늑대 떼들은 때릴 수 없고, 닿으면 슬로우 걸린 것처럼 느려지고 초당 체력 10% 닳도록"): 돌진 떼는 **맞지 않는다**(겨누지도 않는다) — 길에서 비키는 수밖에 없다. 닿아 있는(touch) 동안 걸음이 느려지고(냉기탄과 같은 감속, 떨어진 뒤 slowSec 초까지) tick 초마다 최대 체력 × dot × tick 을 잃는다(초당 10%, 몇 마리가 닿든 같다 · 방어·회피 무시 · 궁극기의 무적 중에는 안 닳는다). 전에는 때려잡을 수 있었고 닿으면 0.8초마다 한 대(× dmg)였다 */ unit: [[0, 43], [5, 36], [8, 44]] },
    /* 포위 (296번, 뱀서류 분석 글의 "포위" — 사용자 승인 순서 2): from 단계(0부터)부터 every 초마다 도둑 둘레 타원(가로 rx·세로 ry — 세로 화면 안에 다 보이게. 처음엔 반경 310 원이었는데 예고 고리가 화면 밖이라 안 보였다)에 n 기가 한꺼번에 나타나 좁혀 온다.
       warn 초 동안 그 자리에 붉은 고리로 예고. 걸음은 × speed(조여 오는 것이 보이게). 돌진처럼 경험치·아이템은 없다. every·n = [시작 단계 값, 10단계 값], unit = [이 단계부터, 유닛] */
    SIEGE: { first: 22,   /* 첫 포위는 3:10(from 단계가 시작되는 2:48 + first) — 411번의 '3분대 고비'. 전에는 every × 0.4 = 3:07 쯤이었다(거의 같다) */ from: q('siegefrom', 4), every: [q('siegeevery', 48), 32], n: [20, 40], rx: 180, ry: 260, warn: 1.8, speed: 0.8, unit: [[0, 28], [5, 29], [8, 54]] },
    /* 치유형·소환형 적 (298번, 사용자 승인 순서 4): 기본 공격이 없어 웨이브 표에 못 들어가던 원작 유닛. 도둑에게서 keep 만큼 떨어져 서서(단도 사거리 170 밖) tick 초마다
       heal = 둘레 r 안 다친 적을 최대 체력의 pct 만큼 회복(우두머리는 1/4) / summon = unit 을 n 기 불러낸다(불러낸 적은 경험치 없음). from 단계부터 every 초마다 하나, 동시에 max 기까지. hp = 체력 배수. 발밑 고리(녹색·보라)로 구별 */
    SUP: { heal: { from: q('supfrom', 5), ids: [[0, 17], [7, 18]], every: q('supevery', 20), max: 3, keep: 190, r: 120, tick: 2.5, pct: 0.12, hp: 2.5, col: '127,227,106' },
           summon: { from: q('supfrom', 7), id: 58, every: q('supevery', 28), max: 2, keep: 230, tick: 6, n: 2, unit: 28, hp: 3, col: '190,120,255' } },
    /* 레벨 스케일링 (318번, 2026-11-20 사용자: "몹들의 공격력과 체력이 플레이어가 강해지는 만큼 강해지는 시스템 — 디아블로4 의 레벨 스케일링처럼. 조절할 수 있게 계수도. 어떤 판은 레벨과 동일하게, 어떤 판은 레벨의 70% 로 약해서 시원하게"):
       적 레벨 = 1 + (도둑 레벨 − 1) × k.   k = 판의 계수 (1 = 도둑과 같은 레벨, 0.7 = 70% — 시원한 판, 1.2 = 더 센 판, 0 = 끔: 예전처럼 웨이브 표의 체력 배수만).
       적 체력 = 기본 × (1 + hp × (적 레벨 − 1)) × 웨이브 체력 배수^wave   (스폰할 때의 적 레벨로 정해진다. 웨이브 배수는 wave 제곱으로 눌러 "시간" 몫을 조금만 남긴다)
       적 피해 = 기본 × (1 + atk × (적 레벨 − 1))                          (맞는 순간의 적 레벨)
       hp·atk = 적 레벨 1당 늘어나는 비율 — 도둑은 레벨 1당 한 방 피해가 약 +5%, 최대 체력이 약 +5% 늘어난다 */
    SCALE: { k: q('scale', 0.85),   /* 412번: 판마다 pool 에서 뽑던 것을 0.85 고정으로(순위가 판 운에 좌우되지 않게 — 굴곡은 PACE 가 맡는다). 랜덤 판은 이제 없다 */ pool: [[0.7, '시원한 판'], [0.85, '보통 판'], [1, '팽팽한 판']],   /* k 가 주소(?scale=)에 없으면 판마다 pool 에서 하나를 고른다 — 첫 웨이브 알림과 결과 화면에 보인다 */ hp: q('scalehp', 0.032), atk: q('scaleatk', 0.003), wave: 0.25 },
    /* 화염 포격 (344번, 2026-11-23 사용자: "5단계 때는 흑마술사 또는 요마술사들의 대부대가 깜짝 등장해서 파이어볼을 다량으로 날리고 그걸 피하는 재미 — 거의 비행기 슈팅게임의 미사일 피하기 하듯"):
       at 초(보이는 5웨이브가 시작되고 조금 뒤)에 warn 초 예고 → 도둑 둘레 타원(rx·ry — 화면 가장자리)에 술사 n 기가 한꺼번에 나타나 sec 초 동안 **제자리에서** 화염구를 쏜다. 술사마다 aim 초에 한 발씩 도둑을 겨누고(서로 엇갈리게), fan 초마다 술사 fanFrom 기가 부채꼴 fanN 발을 흩뿌린다.
       화염구는 느리고(speed — 도둑 걸음 88 보다 조금 빠름) 크게 보인다(플레임 윈드 그림) — 틈을 보고 피한다. 그동안 다른 적이 나오는 수는 × spawnK. 포격이 끝나면 술사들은 보통 적처럼 다가온다. 피해 = 술사의 기본 피해 × dmg */
    BARRAGE: { n: q('barrn', 14), rx: 172, ry: 290, warn: 2.2, sec: q('barrsec', 13), aim: 1.5, fan: 3.4, fanFrom: 3, fanN: 5, spread: 0.22, speed: q('barrspd', 118), life: 4.6, dmg: q('barrdmg', 0.8), spawnK: 0.25, hp: 1, lag: 80,
      /* list = 포격 차례 (346번, 2026-11-23 사용자 "포격을 6에도 넣어 줘 — 장로의 장풍으로. 그런데 포격이 맵을 옮기면 지나치니까 맵 옮길 때마다 가장자리에서 등장하게"): 보이는 5웨이브 = 흑마술사·요마술사의 화염구(fire), 6웨이브 = 장로의 장풍(wind — 조금 빠르고, 부채꼴은 3발을 넓게). 항목에 적은 값은 위의 공통 값을 덮는다.
         술사는 도둑 둘레의 제 자리(각도)를 지킨다 — 도둑이 걸어가 그 자리에서 lag 넘게 벗어나면 **지금 화면의 가장자리 제 자리에 다시 나타난다**(포격을 걸어서 따돌릴 수 없다) */
      list: [{ at: q('barrat0', 130), ids: [4], kind: 'arrow', name: '화살 세례', n: q('arrown', 12), sec: 10, aim: 1.2, fan: 2.6, fanFrom: 4, fanN: 3, spread: 0.16, speed: 175, life: 3.4, dmg: q('arrowdmg', 0.55) },   /* 381번(2026-11-26 사용자 "3 때 다수의 화살이 날아오게"): 보이는 3웨이브(2:10)에 궁수 부대 — 화염구보다 빠르고 약한 화살을 자주 쏜다. 모양은 보통 적 투사체와 같다 */
        { at: q('barrat', 250), ids: [49, 50], kind: 'fire', name: '화염 포격', dmg: q('firedmg', 1.6) },   /* 381번(사용자 "파이어볼도 지금보다 피해량 2배"): 0.8 → 1.6 */ { at: q('barrat2', 310), ids: [13], kind: 'wind', name: '장풍 포격', speed: 132, fanN: 3, spread: 0.34, aim: 1.35, dmg: 0.85 }] },
    /* 후반 적 투사체·마법 (304번, 2026-11-20 사용자 "후반에 갈수록 적의 투사체가 더 강력해지고 마법이 강력하고 더 다양하게"):
       SHOT.k·v = 웨이브별 적 투사체 피해·속도 배수(6단계부터 오른다).
       MAGIC = from 단계(0부터)부터 화면 근처의 마법 유닛(ids) 하나가 every 초마다 마법을 쓴다(every = [시작 단계 값, 10단계 값]). kinds = [이 단계부터, 종류] — 단계가 오를수록 종류가 늘어난다.
         fan 부채꼴 3~5발 · blast 도둑 자리에 붉은 원 예고 뒤 폭발(피하면 안 맞음) · frost 맞으면 느려지는 냉기탄 · orb 천천히 따라오는 큰 구체 · rain 도둑 둘레 여러 곳에 예고 뒤 폭발.
       피해 = 그 유닛의 기본 피해(_foeDmg) × SHOT.k × 종류의 dmg */
    SHOT: { k: [1, 1, 1, 1, 1, 1.15, 1.3, 1.5, 1.7, 2], v: [1, 1, 1, 1, 1, 1.05, 1.1, 1.18, 1.26, 1.35] },
    /* 마법 포격 (README 353, 2026-11-23 사용자 "최후의 3분에선 마법도 맵에 시전되는 위치를 먼저 알려주고 그 후에 광역기 마법 다수가 떨어지는(마치 포격처럼) 단계도 추가. 플레이어에게 알려는 주되 최대한 피하기 어렵게"):
       최후의 3분이 시작되고 first 초 뒤부터 every 초마다 한 차례. 한 차례 = vol 번의 일제 낙하(gap 초 간격), 한 번에 n 자리 — 붉은 원이 warn 초 동안 차오른 뒤 터진다(반경 r, 그 안이면 맞는다. 피해는 최후의 3분의 최소 피해 = 최대 체력의 20%).
       자리: lead = 지금 걷는 방향으로 (warn 초 동안 걸을 거리 × 이 값)만큼 앞 — 서 있는 자리·반쯤 간 자리·끝까지 간 자리를 막아 곧게 걸어서는 못 피한다. 나머지는 둘레 ring[0]~ring[1] 에 고르게 흩어 빠져나갈 틈을 좁힌다 */
    /* 구급 물약 (README 356, 2026-11-23 사용자 "피가 20% 이하로 떨어지면 플레이어의 이동 방향에 미리 포션을 한 개씩 떨궈서 쉽게 죽지 않게"): 체력이 최대의 hp 이하이고 바닥에 구급 물약이 없고 앞의 것을 놓은 지 cd 초가 지났으면, 걷는 방향(서 있으면 마지막으로 걷던 방향)으로 ahead 만큼 앞에 회복 아이템 하나 */
    /* 성소 (README 357, 2026-11-23 사용자 "성소(구조물)를 만들어서 후반 싸움에 도움 얻어 갈 수 있게 — 디아블로2의 체력 채우기나 마법 강화나 물리 공격 강화 등등" → 설계안 → "권장안대로"):
       from 초(4웨이브)부터 every 초마다(최후의 3분에는 everyRage) 주인공에게서 dist 떨어진 곳에 하나. 한 번에 하나, life 초 안에 안 쓰면 사라진다. 닿으면(touch) 바로 발동.
       life = 체력 전부 / war = 주는 피해 × dmg / magic = 스킬 쿨타임이 cd 배로 빨리 돈다 / guard = 받는 피해 × take (최후의 3분의 최소 피해에도 먹힌다) — 뒤 셋은 sec 초. 같은 종류는 시간만 새로, 다른 종류끼리는 함께.
       그림 = 디펜스 건물 시트의 푸른 둥근 지붕 건물(pic)을 scale 배로 + 종류 색 빛. 화면 밖이면 가장자리에 종류 색 화살표 */
    SHRINE: { from: q('shrinefrom', 210), every: q('shrineevery', 70), everyRage: 55, dist: [260, 340], life: 40, warn: 10, touch: 60 /* 618번(사용자 "성소 지나치게 가까이 가야 먹어지는데 닿는 수준으로 해도 먹어지게"): 30 → 60 — 성소 그림 반폭(≈37) + 주인공 발밑 고리(≈22), 닿으면 먹는다 */, sec: q('shrinesec', 12), heal: 0.5,   /* 361번(2026-11-23 사용자 "성소도 제거하지 말고 영향 약하게"): 간격 55·40 → 70·55초, 지속 20 → 12초, 생명 = 전부 → 최대 체력의 heal, 전투 +40 → +25%, 마력 2 → 1.5배, 수호 절반 → 30% 감소 */ pic: 18, scale: 0.34,
      kinds: { life: { name: '생명의 성소', note: '체력 50% 회복', col: '#7be07a', rgb: '110,230,120', icon: 51 }, war: { name: '전투의 성소', note: '피해 +25%', col: '#ff8a6a', rgb: '255,120,80', dmg: 1.25, icon: 0 },
        magic: { name: '마력의 성소', note: '스킬 대기 시간이 1.5배 빨리 줄어듦', col: '#7fbcff', rgb: '110,170,255', cd: 1.5, icon: 50 }, guard: { name: '수호의 성소', note: '받는 피해 −30%', col: '#ffd35a', rgb: '255,205,80', take: 0.7, icon: 1 },
        /* 577번(2026-12-04 사용자 "성소 추가: 파운틴 배리어, 매직 웨폰, 헤이스트. 효과를 먹을 때 효과에 대한 설명 띄우기. 성소 위에 각 효과를 대표하는 아이콘을 둥둥"): icon = 성소 위에 뜨는 원작 스킬 아이콘, tag = 왼쪽 위 남은 시간 줄의 짧은 이름, fx = 켜져 있는 동안 주인공에 붙는 원작 이펙트 칸 */
        barrier: { name: '윈드 실드의 성소', tag: '실드', note: '최대 체력의 50%만큼 피해를 막음', col: '#9fd4ff', rgb: '150,210,255', shield: 0.5, icon: 72, fx: 43 },   /* 581번(사용자 "윈드 실드야"): 원작 마녀의 윈드 실드(행동 72, 이펙트 칸 43) — 580번의 토네이도 실드에서 바꿈 */   /* 580번(2026-12-04 사용자 "파운틴 배리어 말고 매직 실드 이름과 연출로 — 원작에 있을 거야. 효과는 최대 체력의 50%만큼 방어"): 원작에 '매직 실드'라는 스킬은 없다 — 연출·아이콘은 대마술사의 토네이도 실드(행동 59, 이펙트 칸 35). 먹으면 보호막 shSh = 최대 체력 × shield, 다 깎이거나 지속이 끝나면 사라진다. 열쇠는 barrier 그대로 */ mweapon: { name: '매직 웨폰의 성소', tag: '웨폰', note: '피해 +50%', col: '#e8a0ff', rgb: '230,150,255', dmg: 1.5, icon: 21, fx: 9 },
        regen: { name: '회복의 성소', tag: '회복', note: '체력이 서서히 50% 회복', col: '#a8f0c0', rgb: '150,240,190', heal: 0.5, icon: 2 },   /* 579번(2026-12-04 사용자 "체력 회복의 성소 추가: 체력이 서서히 최대 체력의 50%만큼 차오름"): 지속(sec) 동안 고르게 최대 체력의 heal — 생명의 성소(바로 50%)와 따로 */
        haste: { name: '헤이스트의 성소', tag: '헤이스트', note: '이동·공격 속도 +30%', col: '#b8ffb0', rgb: '170,255,160', v: 1.3, icon: 73 /* 원작 마녀의 헤이스트 아이콘 (72 는 윈드 실드) */, fx: 44 } } },
    RESCUE: { hp: q('rescuehp', 0.2), cd: q('rescuecd', 20), p: q('rescuep', 0.35), ahead: 62, late: { hp: 0.3, cd: 9, p: 0.75 } /* 704번(사용자 "7웨이브 이후엔 좀 더 자주"): 7웨이브·최후의 3분엔 체력 30% 이하에서 9초마다 75% */ },   /* 381번(2026-11-26 사용자 "포션이 떨어지는 건 체력이 낮을 때 계속 떨어지면 안 되고 어쩌다 떨어져야"): 조건이 되면 반드시 → cd 초마다 한 번 굴려 p 확률로만 (15초마다 꼭 → 20초마다 35%, 평균 57초에 하나) */   /* 358번(2026-11-23 사용자 "구급 물약 간격을 늘려 줘"): 8 → 15초 — 8초일 때 무사 봇이 처음으로 10분을 버텼다 */
    FHELL: { first: q('fhellat', 6), gap: [q('fhellgap', 2.2), 4], two: 0.3, warn: q('fhellwarn', 0.85), r: 56, dmg: 1, aim: q('fhellaim', 0.6), lead: [0.6, 1.15], ring: [70, 230], sc: 0.72, arm: 27 },   /* 686번(2026-12-05 사용자 "최후의 3분에 플레임 헬도 드문드문 난사할 수 있도록 — 지금은 몹몰이만 잘하면 다 피할 수 있는 상황"): 최후의 3분이 시작되고 first 초 뒤부터 gap[0]~gap[1] 초마다 플레임 헬 한 자리(two 확률로 두 자리). 붉은 원이 warn 초 동안 차오른 뒤 원작 플레임 헬(이펙트 칸 27)이 터진다(반경 r, 피해는 마법 포격과 같다 = 최후의 3분 최소 피해). 자리: aim 확률로 걷는 방향 앞(warn 동안 걸을 거리 × lead) — 곧게 몰고만 다니면 맞는다, 나머지는 둘레 ring 안 아무 데나. 마법 포격이 떨어지는 동안은 쉰다. 327번의 '플레임 헬 모양을 그대로 쓰지 말 것'은 주인공 스킬 이야기라 적 마법인 여기에는 원작 그대로 쓴다 */
    AHEAD: { on: q('ahead', 1), minN: 40, cell: 22, lo: 0.3, hi: 0.6, p: q('aheadp', 0.75), moving: 0.8, spread: 0.45 },   /* 686번(같은 날 사용자 "몬스터가 너무 겹치는 게 의미 없어서 많이 겹칠 때 새 몹이 플레이어를 따라다니지 않고 플레이어의 이동 경로에서 젠 되도록 지능적으로"): 0.5초마다 겹침 정도(crowd = 적이 cell 칸 하나에 셋 이상 몰린 몫)를 잰다. 적이 minN 기 이상이고 crowd 가 lo 를 넘으면 새 적(화면 둘레에서 나오는 보통 적)을 그만큼(hi 에서 p 까지) 걷는 방향 앞의 화면 가장자리에서 — 좌우로 화면 폭 × spread 안에 흩어 — 내보낸다. 걷고 있을 때(moving 초 안에 움직였을 때)만 */
    STORM: { first: q('stormat', 14), every: q('stormevery', 38), vol: q('stormvol', 4), gap: 1.15, n: q('stormn', 8), r: 44, warn: q('stormwarn', 0.95), dmg: 1, lead: [0, 0.55, 1.05], ring: [66, 150], nUp: 1, potion: q('stormpot', 2), potR: [46, 84] },   /* nUp = 차례가 거듭될 때마다 한 번에 떨어지는 자리 +1 (8 → 12). potion = 한 차례가 다 지나가면 주인공 둘레 potR 거리에 회복 아이템(고기)을 이만큼 뿌린다 (2026-11-23 사용자 "한 번 지나면 포션을 두어 개 뿌려서 회복할 수 있게") */
    MAGIC: { from: q('magicfrom', 5), every: [q('magicevery', 7), 3.2], near: 340, ids: [11, 33, 49, 12, 25, 16, 50, 26, 9, 13, 27, 51, 19, 21, 59, 61, 62, 20, 63, 64, 67, 58],
      kinds: [[5, 'fan'], [6, 'blast'], [7, 'frost'], [8, 'orb'], [9, 'rain']],
      fan: { n: [3, 5], spread: 0.26, dmg: 1.1, life: 2.4 }, blast: { r: 48, warn: 1.0, dmg: 2.2 }, frost: { slow: 0.6, sec: 2.2, dmg: 0.9, v: 1.25, life: 2 },
      orb: { speed: 100, turn: 2.0, life: 4.5, dmg: 1.8 }, rain: { n: 5, r: 38, warn: 1.15, spread: 115, dmg: 1.7 } },
    /* 중간 우두머리 (2026-11-19 사용자 "중간보스 더 자주 등장해서 압박"): 2단계부터 단계마다 at 초에 mini: [유닛, 체력 배수] 하나. 우두머리처럼 멈춤·묶임·감속이 안 걸리고 피해 ×BOSS.dmg, 보상은 작다(경험치 gem, 회복 heal, 회복 아이템 확정 없음) */
    MINI: { ats: [q('miniat', 8), 29], hpk: q('minihp', 2), dmg: q('minidmg', 3.2),   /* 320번(2026-11-20 사용자 "중간 보스도 더 자주 나와야 하고 지금보다 2배는 더 강하고 단단해야"): 난이도 칸(42초)마다 한 번 → 두 번(ats 초), 체력 ×hpk, 피해 = 우두머리 배수 1.6 의 두 배 */ at: 21, scale: 1.25, gem: 4, heal: 0 },   // 처음엔 체력 10~16배·경험치 12·회복 10 → 봇이 쉽게 잡아 경험치 보너스가 됐다(셋 다 생존, 3분에 레벨 17) → 체력 20~28배, 경험치 4, 회복 없음
    /* 섀도우 인필트레이터의 근접 검술 (2026-11-19 사용자 "섀도우 스킬이 차별점이 없어 — 근접 위주로, 전직 뒤 스킬셋을 처음부터 다시", 모습은 마법전사): armor = 받는 피해 배수, killHeal = 베어 쓰러뜨릴 때 체력, healCap = 처치 회복의 초당 상한(최대 체력 비율) — 2026-11-19 사용자 "어쌔신이 너무 강해서 후반에는 체력도 안 닳고 스킬도 너무 자주 씀": armor 0.8 → 0.9, killHeal 0.5 → 0.15, 상한 새로, arc = 베기 반각(라디안, 1.2 ≈ 70° — 처음 1.75 는 봇이 5분에 레벨 29, 너무 셌다), comboMax = 연속 베기가 더 치는 적 수(가까운 순), after = 잔상이 다시 베기까지(초), arcLife = 칼자국 보이는 시간 */
    BLADE: { melee: q('bmelee', 60),   /* 40 → 60 (337번, 사용자 "근접 공격 사거리 조금 더 늘려서 좀비 자폭 거리 벗어나게" — 좀비는 30 안에서 터지고 46 안이면 맞는다. 40 이면 벨 때 늘 폭발 범위 안이었다). 수직 베기가 나가는 거리 (329번, 사용자 "적에게 아주 가까이 붙었을 때만 일반 공격해") — 전에는 90 안이면 휘둘렀다 */ atk: q('batk', 1.5), spd: q('bspd', 1.25),   /* 761번(2026-12-09 사용자 "무사가 다른 캐릭보다 공격이 약해서 우두머리급이 쌓임 — 공격 배수를 올려줘" → "1.5 정도로, 전체 스킬도 강해지게"): 0.7 → 1.5 (레벨 50 우두머리 상대 기본 공격만 485 — 대도 904·마법궁수 892·마법창병 2122) */   /* 어쌔신 너프 (315번, 2026-11-20 사용자 "어쌔신 웨이브 4에서부터 너무 세짐. 공속을 낮추고, 공격력도 낮춰 줘"): atk = 어쌔신의 모든 피해 배수(검술·궁극기·기습), spd = 기본 베기 간격 배수(1.25 = 25% 느리게) */ armor: q('barmor', 1),   /* 405번(사용자 "받는 피해는 1.0으로"): 394번의 ×0.8 을 되돌림 — 전직 체력 +70·레벨마다 +8 은 그대로 */   /* 394번(2026-11-26 사용자 "무사가 너무 빨리 죽음" → 권장안대로): 받는 피해 ×1 → ×0.8, 전직 체력 +35 → +70, 레벨마다 +5 → +8 (CLS.shadow). 근접이라 맞는 횟수가 많은데 체력·방어는 대도와 거의 같았다. 회복(처치 회복 한도·비켜 피하기)은 그대로 */ killHeal: 0.1, healCap: q('bheal', 0.012),   /* 381번(2026-11-26 사용자 "무사의 방어력이나 체력을 낮춰야 — 아무것도 안 하고 가만있어도 3단계까지 버텨진다"): 받는 피해 ×0.92 → ×1, 처치 회복 한도 초당 2% → 1.2%, 전직 체력 +50 → +35·레벨마다 +6 → +5 (CLS.shadow) */   /* 320번: 무사의 길 봇이 계수 1 에서 4/4 생존(받은 피해가 최대 체력의 5~8배 — 회복이 과했다) → 0.95·0.06·1.2% 로는 0/4 가 되어 중간값: 받는 피해 −8%, 처치 회복 0.1, 초당 회복 한도 2% */ arc: 1.2, comboMax: 3, after: 0.6, arcLife: 0.24 },
    BOSS: { pace: { on: q('bpace', 1), burst: 2.8, rest: 2.6, restSpd: 0.45 },   /* 완급 (344번, 2026-11-23 사용자 "보스급의 이속·공속이 플레이어보다 항상 빠르지 않고 완급 조절이 필요함 — 붙으면 계속 맞으니까"): 우두머리·중간 우두머리는 burst 초 동안 쫓아와 치고 rest 초 동안 숨을 고른다 — 그동안 걸음 × restSpd, 새 공격을 시작하지 않는다(휘두르던 것은 끝낸다). 박자는 나타난 때부터 센다 */ scale: 1.5, dmg: 1.2, speed: 1.15, gem: 30, heal: 30, chase: q('bchase', 1.1), miniChase: 1.02, swing: 1.3, lunge: 1, reach: 2, hitReach: 2.3, cdK: 0.65,   /* 처음 값(1.25·1.5·1.5·2.4·2.7·0.5)은 봇이 첫 우두머리(2분 6초)에서 전부 쓰러졌다 */ mini: { swing: 1.2, lunge: 0, reach: 1.7, hitReach: 2, cdK: 0.8 } },   /* mini = 중간 우두머리는 덜 (큰 우두머리와 같은 값은 봇이 전부 1분 30초 안에 쓰러졌다 — 2단계부터 나와 레벨 5~8 일 때 만난다) */   /* 327번(2026-11-20 사용자 "보스 몹이 느리고 공속도 느려서 플레이어가 한 대도 안 맞음"): 우두머리·중간 우두머리는 걸음이 적어도 도둑 속도 × chase(중간 우두머리 miniChase), 휘두르는 동작 × swing, 휘두르는 동안 도둑 쪽으로 파고든다(걸음 × lunge), 닿는 거리 × reach(맞는 판정 hitReach), 공격 대기 × cdK */   // 우두머리: 그림 배율, 피해·속도 배수, 떨어뜨리는 경험치, 쓰러뜨리면 도둑 체력 회복
    TS: q('ts', 1)               // 시간 배속 (시험·측정용: ?ts=4)
  };
  /* 숫자 모양 (2026-11-19 붉은보석 도둑 영상을 보고 맞춤): 굵은 기울임 숫자에 오른쪽 아래로 떨어지는 검은 그림자. 보통 = 흰색, 치명타 = 노랑, 더블 크리티컬 = 붉은색 + "Double Critical!!" 글자 */
  var NUM = { n: { size: 14, top: '#ffffff', mid: '#ffffff', bot: '#e4e6ee', life: 0.75, rise: 10 },
    c: { size: 17, top: '#fff66a', mid: '#ffe600', bot: '#ffc400', life: 0.9, rise: 12, label: 'Critical!', lsz: 7, lcol: '#fff3a0', lstk: 'rgba(70,40,0,.85)', lw: 2 },   /* 509번(2026-12-03 사용자 "크리티컬이 터졌다는 시인성이 부족 — 문자로도 표시, 단 더블 크리티컬보다 약하게"): 숫자 아래 작은 노란 글자(더블은 9px 분홍·굵은 테두리) */
    d: { size: 21, top: '#ff5a48', mid: '#ff2616', bot: '#d00000', life: 1.15, rise: 14, label: 'Double Critical!!' },
    e: { size: 14, top: '#e8f7ff', mid: '#7cc2ff', bot: '#2f6fd0', life: 0.75, rise: 10 } };   /* 615번(2026-12-04 사용자 "물리 공격이 아닌 원소 공격의 데미지만큼 나눠져서 데미지 입힌 숫자로 보이게 — 색은 경험치 막대 파란색과 비슷하게, 물리 100·전격 50 이면 100과 50이 연달아 수직 순서로"): 원소(전격) 몫 = 경험치 막대(xpTex)와 같은 파랑 */
  var GW = 448, GH = 192;        // 바닥 조각 크기 (defense.js 의 GW·GH)
  function inBox(b, x, y) { return b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; }
  /* 603번(2026-12-04 사용자 "갑자기 화면이 검게 깜빡이더니 스킬 그림 일부와 메뉴 버튼이 검게 변함. 바닥은 정상"): 아이폰이 보조 캔버스를 비우면(593·601번) 한 번만 그려 두는 그림
     (굳힌 스킬 그림 pixArt · 흰 패시브 시트 · MENU 글자 · 피해 숫자 · 경험치 막대 · 상태 아이콘 …)은 끝까지 빈 채로 남는다 — 전부 버리고 다음에 그릴 때 새로 만들게 한다.
     비워졌는지는 불투명한 점 하나를 찍어 둔 작은 캔버스(지킴이)를 0.5초마다 읽어 알아내고, 못 알아채는 경우에 대비해 8초마다 한 번은 그냥 버린다. 탭으로 돌아왔을 때도 */
  var CVG = { cv: null, chk: 0, all: 0, hid: false };
  /* 673번(2026-12-05 사용자 "동적 로딩 때문인지 검은 화면 깜빡임이 심해지고 음악도 안 켜짐. 이 방식 말고 디펜스·서바이벌 로딩 시트 분리 작업 계획한 거 있으면 진행"): 607번의 그림 내리기(받았다 내렸다 되받기)를 없애고 README 610 의 계획대로 —
     ① 디펜스는 부팅 때 제 유닛 그림·이펙트 시트를 받지 않고 디펜스를 고를 때 받는다(defense.js _defPreload) ② 서바이벌은 쓰는 이펙트 칸만 잘라 묶은 제 시트(sim-assets/surv/fx*.png, tools/survfx.js)에서 그린다.
     SURV_FX = 서바이벌이 그리는 이펙트 칸 목록(한 줄 — tools/survfx.js 가 읽는다). 새 이펙트를 쓰는 스킬을 만들면 칸을 넣고 node tools/survfx.js (dist.js 가 빌드 때마다 돌린다).
     묶음에 없는 프레임은 예전 시트(arms*.png)를 받아 그대로 그린다(안전망 — 안 보이는 일은 없고 메모리만 예전만큼). ?dev=1 이면 빠진 프레임 번호가 window.__survFxMiss 에 쌓인다. ?survfx=0 = 예전 방식 */
  var SURV_FX = [0, 1, 2, 3, 4, 5, 7, 9, 12, 16, 17, 18, 20, 26, 27, 28, 30, 32, 33, 34, 35, 36, 37, 38, 39, 43, 44, 45, 46, 50, 55, 56, 60, 62, 63, 64, 74, 77, 79, 80, 81, 83, 84, 137];
  var SFX = { off: /[?&]survfx=0/.test(root.location.search), dev: /[?&]dev=1/.test(root.location.search), st: 0, map: null, ix: [], force: false, miss: {} };   /* st: 0 = 아직, 1 = 위치표 받는 중, 2 = 준비, -1 = 못 받음(예전 방식) */
  function sfxSheets(A) { var M = SFX.map; for (var i = 0; i < M.sheets; i++) if (!A.img['sfx' + i]) A.load('sfx' + i, 'surv/fx' + i + '.png?v=' + M.v); }
  function sfxInstall(self) {
    var D = self.D, A = D.assets, P0 = Object.getPrototypeOf(D); if (SFX.off) return;
    if (!SFX.st) { SFX.st = 1; var doc = root.document, sc = doc.createElement('script'); sc.src = A.base + 'surv/fx.js?v=' + ((root.MWE && root.MWE.DefenseGame && root.MWE.DefenseGame.GAME_VER) || '');
      sc.onload = function () { if (!root.MW_SURVFX) { SFX.st = -1; return; } SFX.map = root.MW_SURVFX; SFX.st = 2; sfxSheets(A); }; sc.onerror = function () { SFX.st = -1; }; doc.head.appendChild(sc); }
    else if (SFX.st === 2) sfxSheets(A);
    D._loadFxSheet = function (n) { if (SFX.force || SFX.st < 0) return P0._loadFxSheet.call(this, n); };   /* 서바이벌 안의 미리 받기(_need·스킬·보스)는 쉰다 — 묶음에 다 있다 */
    D._fxFrame = function (idx, x, y, add) {
      if (SFX.st < 0) return P0._fxFrame.call(this, idx, x, y, add); if (SFX.st !== 2) return;   /* 위치표(몇 KB)를 받는 동안만 건너뛴다 */
      var c = SFX.ix[idx]; if (c === undefined) { var fr = this.data.fx.frames[idx]; if (!fr) return; var p = SFX.map.m[(fr[6] || 0) + ':' + fr[0] + ':' + fr[1]]; c = SFX.ix[idx] = p ? [p[0], p[1], p[2], fr[2], fr[3], fr[4], fr[5]] : 0; }
      if (!c) { if (SFX.dev && !SFX.miss[idx]) { SFX.miss[idx] = 1; (root.__survFxMiss = root.__survFxMiss || []).push(idx); } SFX.force = true; try { P0._fxFrame.call(this, idx, x, y, add); } finally { SFX.force = false; } return; }
      var im = A.img['sfx' + c[0]], ctx = this.ctx; if (!im || !im.naturalWidth) return;
      if (add) ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(im, c[1], c[2], c[3], c[4], Math.round(x - c[5]), Math.round(y - c[6]), c[3], c[4]); if (add) ctx.globalCompositeOperation = 'source-over'; };
  }
  function sfxRemove(self) { var D = self.D; if (Object.prototype.hasOwnProperty.call(D, '_fxFrame')) delete D._fxFrame; if (Object.prototype.hasOwnProperty.call(D, '_loadFxSheet')) delete D._loadFxSheet; }
  function cvFlush(self) {
    var D = self.D, k, im = D.assets && D.assets.img;
    var z = function (c) { try { if (c && c.getContext && c.width) c.width = c.height = 0; } catch (e) {} };   /* 버리는 캔버스는 크기를 0 으로 — 아이폰은 버린 캔버스의 메모리를 바로 돌려주지 않는다 */
    try { if (pixMap) { pixMap.forEach(function (v) { z(v.n); z(v.p); }); pixMap.clear(); } z(MENU_T); MENU_T = null; z(XPT); XPT = null; for (k in NUM) if (NUM[k] && NUM[k].cv) { z(NUM[k].cv); NUM[k].cv = null; } for (k in SK) if (SK[k] && SK[k]._cv) { z(SK[k]._cv); SK[k]._cv = null; }
      for (k in ST_RED) { z(ST_RED[k]); delete ST_RED[k]; } for (k in BSPR) { z(BSPR[k]); delete BSPR[k]; } if (im) for (k in im) if (im[k] && im[k]._mwGreen) { z(im[k]._mwGreen); im[k]._mwGreen = null; }
      if (self._plant) { z(self._plant.c); self._plant = undefined; } if (self._sword) { z(self._sword); self._sword = undefined; } if (D._plC) { for (k in D._plC.m) z(D._plC.m[k].cv); D._plC = null; } } catch (e) {}
  }
  function cvGuard(self) {
    var now = Date.now(), doc = root.document; if (now - CVG.chk < 500) return; CVG.chk = now;
    var lost = false, hid = !!(doc && doc.hidden); if (CVG.hid && !hid) lost = true; CVG.hid = hid; if (hid) return;
    try { if (!CVG.cv) { CVG.cv = doc.createElement('canvas'); CVG.cv.width = CVG.cv.height = 2; CVG.fill = 1; }
      var g = CVG.cv.getContext('2d'); if (!g) lost = true; else { if (!CVG.fill && g.getImageData(0, 0, 1, 1).data[3] < 200) lost = true; g.fillStyle = '#fff'; g.fillRect(0, 0, 2, 2); CVG.fill = 0; } } catch (e) {}
    if (!CVG.all) CVG.all = now; if (lost || now - CVG.all > 8000) { CVG.all = now; cvFlush(self); }
  }
  /* 그림의 한 색 범위만 다른 색으로: 색상(hue)이 h0~h1 도이고 채도가 있는 픽셀만 shift 도 돌린다 (밝기·채도는 그대로). 결과는 캔버스 — drawImage 에 그대로 쓴다 */
  function recolor(img, h0, h1, shift) {
    var c = document.createElement('canvas'); c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height; var x = c.getContext('2d'); x.drawImage(img, 0, 0);
    var id = x.getImageData(0, 0, c.width, c.height), d = id.data, i;
    for (i = 0; i < d.length; i += 4) { if (d[i + 3] < 8) continue; var r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), dl = mx - mn; if (!dl || dl / mx < 0.2) continue;
      var hh = mx === r ? ((g - b) / dl + 6) % 6 : mx === g ? (b - r) / dl + 2 : (r - g) / dl + 4; hh *= 60; if (hh < h0 || hh > h1) continue;
      hh = ((hh + shift) % 360 + 360) % 360 / 60; var k = function (n) { var t = (n + hh) % 6; return mx - dl * Math.max(0, Math.min(1, Math.min(t, 4 - t))); };   // HSV → RGB (같은 명도·채도)
      d[i] = Math.round(k(5) * 255); d[i + 1] = Math.round(k(3) * 255); d[i + 2] = Math.round(k(1) * 255); }
    x.putImageData(id, 0, 0); return c;
  }
  function mmss(t) { t = Math.max(0, Math.ceil(t)); return (t < 600 ? '0' : '') + Math.floor(t / 60) + ':' + (t % 60 < 10 ? '0' : '') + (t % 60); }

  function SurvivalGame(D) {
    this.D = D; this.keys = {}; this.stick = null; this.menu = false; this.menuT = 0; this.done = false; this.invite = inviteFrom(root.location.search); this.autoOn = /[?&]auto=1(&|$)/.test(root.location.search || ''); devPanel(this);   /* 640번: ?auto=1 이면 처음부터 자동 사냥 */   /* 초대 링크로 들어왔으면 시작 전에 토스트 (379번) */
    var A = D.assets, ids = [CFG.HERO];
    this.fxNeed = {}; sfxInstall(this);
    ids.push(16); CHARS.list.forEach(function (c) { if (c.unit != null && ids.indexOf(c.unit) < 0) ids.push(c.unit); });   /* 673번: 디펜스가 부팅 때 받아 주던 그림 — 캐릭터 고르기의 유닛, 16(그레이트 거츠 아이콘·변신)은 이제 직접 받는다 */
    [26, 64, 27].forEach(function (a) { var d = D.data.fx.arms[a];   /* 27 = 최후의 3분의 플레임 헬 (686번) */ (d && d.sheets || []).forEach(function (n) { D._loadFxSheet(n); }); });   /* 천지파열무의 불꽃: 데빌의 플레임 윈드(26, 불꽃 한 송이)와 폭발 함정의 불구름(64). 플레임 헬(27)은 불꽃 고리 뒤에 별 모양이 나오는 고유한 모양이라 쓰지 않는다 — 사용자 "플레임 헬의 모양을 그대로 갖고 오면 안 되고 불꽃만" (327번) */
    this._need(ids); this._need([56, 15, 59, 68, 47]);   /* 68 = 개미 (트래퍼 궁극기의 폭탄 개미) */   // 59 = 환술사 (트래퍼의 모습)
      // 15 = 마법전사 (섀도우 인필트레이터로 전직하면 이 모습)
    this._need(CFG.WAVE.list[0].add);   // 56 = 대도 (전직하면 이 모습)
    this._need(CFG.WAVE.list[1].add);   // 도둑과 1·2단계 유닛만 먼저 받는다 — 나머지는 한 단계 앞서 받는다 (_need)
    this._theme = D.theme; D.theme = null;                   // 디펜스의 난이도 테마(색조·바닥)는 끈다 — 나갈 때 돌려준다
    this.reset(); this._bind();
  }
  var P = SurvivalGame.prototype;
  SurvivalGame.CFG = CFG;

  P._unit = function (id, side, x, y) {
    var D = this.D; if (!D.assets.img['u' + id]) this._need([id]);   /* 607번: 내려 둔 그림의 유닛이 나오면 다시 받는다 */
    var u = new MWE.Unit(D.types[id], D.types[id].fac, x, y);
    u.side = side; u.rangeK = 1; u.fade = 0; u.stunUntil = 0; D._applyType(u); D._look(u, 1);
    return u;
  };
  P.reset = function () {
    var D = this.D, self = this, rng = D.rng;
    this.t = 0; this.kills = 0; this.stick = null;
    this.hero = this._unit(CFG.HERO, 0, 0, 0); this.hero.hero = false;
    this.speed = this.hero.speedPx * CFG.SPEED;              // 초당 px
    this.cam = { x: 0, y: 0 };
    this.hero.powMul = CFG.ATK.dmg; this.atkCd = 0.4; this.hurtT = -9; this.invUntil = 0; this.fadeUntil = 0; this.fbUntil = 0; this.fbNext = 0;
    this.foes = []; this.shots = []; this.effects = []; this.texts = []; this.nums = []; this.bursts = []; this.gutsUntil = 0; this.gutsSv = null; this.feverUntil = 0; this.feverT0 = 0; this.ringT = -9; this.aimUntil = 0; this.crit = CFG.CRIT.p; this.spawnAcc = 0; this.wave = 0; this.waveOn = false; this.bossWait = null; this.miniDone = -1; this.miniWave = -1; this.miniN = 0; this.rushIn = null; this.rushWarn = null; this.siegeIn = null; this.siegeWarn = null; this.supIn = {}; this.magicIn = null; this.barr = null; this.barrNext = 0; this.rageSt = -1; this.rageOn = false; this.rageSoon = false; this.rageT = -99; this.shownWave = 0; var SP0 = CFG.SCALE.pool[Math.floor(this.D.rng.next() * CFG.SCALE.pool.length)]; this.scaleK = CFG.SCALE.k >= 0 ? CFG.SCALE.k : SP0[0]; this.scaleName = CFG.SCALE.k >= 0 ? '' : SP0[1]; this.shrine = null; this.shrineNext = CFG.SHRINE.from; this.shrineLast = null; this.buff = { war: 0, magic: 0, guard: 0, barrier: 0, mweapon: 0, haste: 0, regen: 0 }; this.storm = null; this.fhellAt = null; this.crowd = 0; this.crowdT = null; this.movT = -9; this.rescueT = 0; this.lastV = null; this.marks = []; this.chillUntil = 0; this.banner = null; this.stat = { dealt: 0, maxHit: 0, taken: 0, crit: 0, dbl: 0, boss: 0, by: {} }; this.hurtL = []; this.hurtOpen = null; this.over = null; this.overT = 0; this.dieSndT = -9; this.revived = false;
    this.bossF = null; this.bossAsk = null; this.bossPre = false; this.padH = 0; this.padV = null; this.padPt = null; this.padI = -1; this.cleared = false; this.bossKill = false; this._growReset(); if (BOSSQ) this._bossPrep();
    var n0 = q('n', 0); for (var i = 0; i < n0; i++) this._spawn();   // ?n=250: 시작하자마자 그만큼 (성능 시험)
  };

  /* ───────── 매 프레임 (D._frame 이 부른다) ───────── */
  P.frame = function (dt) {
    var D = this.D; if (this.over && this.padH) { this.padH = 0; this.padV = null; this.padPt = null; }   /* 결과 화면에는 방향키 판이 없다 */
    if (this.devGod && this.hero && this.hero.state !== 'dead') this.hero.hp = this.hero.maxHp;
    if (this.cards && this.cards.length && !this.cards[0].cls && !(this.pend > 0)) this.cards = null;   /* 641번: 남은 카드가 0 이 되면 카드 화면도 닫는다 — 카드가 떠 있는 동안은 update 가 멈춰 있어 frame 에서 본다 */
    if (this.autoOn) this._autoTick(D.time);   /* 640번: 자동 사냥 — 카드 화면(게임이 멈춘 때)에서도 돈다 */
    if (this.devNoCd && this.tm) { var DCD = 0.25, ck; for (ck in this.tm) if (this.tm[ck] > DCD) this.tm[ck] = DCD; if (this.A && this.A.sweepAt > D.time + DCD) this.A.sweepAt = D.time + DCD; }   /* 637번(사용자 "쿨타임 on/off 버튼도 추가"): DEV 쿨타임 끔 — 모든 스킬·궁극기의 남은 대기를 0.25초로 묶는다(0 이면 매 프레임 쏟아져 멈춘다) */   /* 620번(사용자 "dev 모드에 무적도 넣어줘"): _hitHero 를 거치지 않는 피해(돌진 떼의 닳기 등)도 매 프레임 채워 둔다 */
    cvGuard(this); if (D.time - (D._groundAt || 0) > 0.5 && D.terrain) D._makeGround();   // 아이폰이 보조 캔버스를 비우는 문제의 복구 (defense.js _frame 과 같은 이유)
    var TSv = this.devSpeed != null ? this.devSpeed : CFG.TS, steps = TSv > 0 ? Math.max(1, Math.round(TSv)) : 0, dt0 = dt; dt = steps ? dt0 * TSv / steps : 0;   /* 빠르기: ?ts= 또는 개발 모드의 버튼(devSpeed) — 1 보다 느리면 한 걸음을 짧게, 빠르면 여러 걸음. 0 = 멈춤 */
    for (var k = 0; k < steps; k++) {
      if (!this.menu && !D.paused && this.ready()) { if (this.charPick) this.charPick.t += dt; else if (this.invite) { this.invite.t += dt; if (this.invite.t >= INVITE.sec) this.invite = null; } else if (this.guide) this.guideT += dt; else if (this.cards) this.cardT += dt; else if (this.info) this.infoT += dt; else if (this.bossAsk) this.bossAsk.t += dt;   /* 10:00 의 보스전 선택: 고를 때까지 게임이 멈춘다 */ else if (this.over) { this.overT += dt; if (this.hero.state === 'dead') this.hero.deadT += dt; } else if (this.aim2) { /* 투룡 조준 중: 방향을 찍을 때까지 게임이 멈춘다 (371번) */ } else this.update(dt); }
      D.time += dt; }                                        // D._faceVec·_drawUnit 이 D.time 을 본다
    if (this.devHold > 0 && steps && --this.devHold <= 0) this.devSpeed = 0;   /* 644번: DEV 웨이브 이동 — 몇 프레임만 돌려 웨이브 타이틀(또는 최후의 3분 알림)이 막 뜬 장면에서 멈춘다 */
    dt = dt0; if (this.menu) this.menuT += dt;
    if (this.press && Date.now() - this.press.t0 >= 350 && !this.cards && (!this.over || this.press.over) && !this.menu) { var ik = this.press.key === 'ult' && !this.cls ? null : this.press.key; if (ik) { this.info = { key: ik }; this.infoT = 0; } this.press = null; this.stick = null; this.keys = {}; }   // 스킬 칸을 꾹 누르면 설명 (게임은 멈춘다)
    this.draw();
  };
  P.ready = function () { return this.started || (this.started = this.D.assets.ready() && !!this.D.ground); };   // 처음 한 번만 기다린다 (뒤 단계 유닛 그림은 하면서 받는다)
  /* 유닛 그림과 그 유닛의 이펙트 시트를 받는다 (이미 받은 것은 건너뛴다) */
  P._need = function (ids) { var D = this.D, A = D.assets, NI = this.needIds || (this.needIds = {}); ids.forEach(function (id) { var t = D.types[id]; if (!t) return; NI[id] = 1; if (!A.img['u' + id]) A.load('u' + id, t.img); if (t.img2 && !A.img['u' + id + 'x2']) A.load('u' + id + 'x2', t.img2);
    t.acts.forEach(function (a) { var d = a && a.arm >= 0 && D.data.fx.arms[a.arm]; (d && d.sheets || []).forEach(function (n) { D._loadFxSheet(n); }); }); }); };
  P._has = function (id) { var im = this.D.assets.img['u' + id]; return !!(im && im.complete && im.naturalWidth); };

  P._moveVec = function () {
    if (this.autoOn && this.autoV) return this.autoV;   /* 640번: 자동 사냥 AI 의 방향(아날로그) */
    var K = this.keys, x = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0), y = (K.KeyS || K.ArrowDown ? 1 : 0) - (K.KeyW || K.ArrowUp ? 1 : 0);
    if (x || y) { var d = Math.hypot(x, y); return [x / d, y / d]; }
    if (this.padV) return this.padV;   /* 보스전의 방향키 */
    var S = this.stick; if (!S) return [0, 0];
    var dx = S.x - S.x0, dy = S.y - S.y0, m = Math.hypot(dx, dy); if (m < CFG.STICK.dead) return [0, 0];
    var k = Math.min(1, m / CFG.STICK.r); return [dx / m * k, dy / m * k];
  };
  /* 화면 둘레(보이는 곳 바로 밖)의 한 점 — 적이 나오는 자리 */
  P._edgePoint = function () {
    var D = this.D, rng = D.rng, Z = CFG.ZOOM, M = CFG.WAVE.margin, h = this.hero, l = D.W / 2 / Z + M, up = D.H * CFG.HERO_Y / Z + M + 40, dn = D.H * (1 - CFG.HERO_Y) / Z + M, k = rng.next() * (4 * l + 2 * (up + dn));
    if (k < 2 * l) return [h.x - l + k, h.y - up]; k -= 2 * l;
    if (k < 2 * l) return [h.x - l + k, h.y + dn]; k -= 2 * l;
    if (k < up + dn) return [h.x - l, h.y - up + k]; return [h.x + l, h.y - up + (k - up - dn)];
  };
  /* 지금 단계의 스폰 묶음 [[유닛, 비중] …] — 그림이 다 온 유닛만 */
  P._pool = function () {
    var self = this, WL = CFG.WAVE.list, w = this.wave, out = [], i;
    for (i = 0; i <= w; i++) WL[i].add.forEach(function (id) { if (self._has(id)) out.push([id, w === WL.length - 1 ? 1 : Math.max(0.4, 3 - (w - i))]); });
    return out;
  };
  P._rage = function () { return this.t >= CFG.RAGE.at; };
  P._rageSt = function () { var R = CFG.RAGE; return this.t < R.at ? -1 : Math.min(R.hpS.length - 1, Math.floor((this.t - R.at) / R.stageSec)); };   // 최후의 3분의 단계 (0·1·2, 아니면 −1)
  P._shown = function () { return Math.min(CFG.SHOWN, Math.floor(this.t / (CFG.WAVE.list.length * CFG.WAVE.sec / CFG.SHOWN)) + 1); };   // 화면에 보이는 웨이브 번호 (1~7)
  /* 웨이브 완급 (README 412, 2026-11-27 사용자 "어떤 판은 쉽고 어렵고 굴곡이 있어야" → 웨이브마다 값이 다르되 모든 게임에서 같은 순서): PACE.rate·dmg = 보이는 웨이브 1~7 + 최후의 3분에 곱하는 물량(초당 나오는 수)·적 피해 배수. 3·5·7 을 조이고 4·6 을 푼다.
     적 레벨 비율로는 굴곡이 안 생겼다(봇 — 레벨이 1분에 8~10씩 올라 비율을 낮춰도 적 체력이 안 내려간다). 시험 주소 ?pacer=1,1,1,1,1,1,1,1 · ?paced=… (전부 1 = 완급 끔) */
  var PACE = (function () { var f = function (k) { var m = new RegExp('[?&]' + k + '=([0-9.,]+)').exec(root.location.search); return m ? m[1].split(',').map(Number) : null; }; return { rate: f('pacer') || [1, 1.25, 0.7, 0.45, 0.9, 0.6, 0.92, 0.45], cap: f('pacec') || [1, 1, 0.8, 1, 1, 1, 0.8, 0.45]   /* 695번(2026-12-07 사용자 "최후의 3분 몹 갯수 비율을 현재의 80%로"): 최후의 3분 칸 물량·동시 상한 0.56 → 0.45 (× 0.8), 포위 떼 × 0.7 → 0.56 */   /* 683번(2026-12-05 사용자 "최후의 3분의 등장 몹을 지금의 70% 까지 줄이도록"): 최후의 3분 칸 물량·동시 상한 0.8 · 0.8 → 0.56 · 0.56 (× 0.7). 적 피해는 그대로 */   /* 602번(2026-12-04 사용자 "3웨이브 때 몹들 수 더 제한하고 7웨이브 — 마지막 최후의 3분에서도 현재의 80% 만큼으로만 제한. 공격력은 그대로"): 3웨이브 물량 0.9 → 0.7, 7웨이브·최후의 3분 1.15·1 → 0.92·0.8 (× 0.8). 동시 상한(cap × capK)에도 같은 칸의 cap 배수를 곱한다 — 3·7웨이브·최후의 3분 × 0.8. 적 피해(dmg)는 그대로 */   /* 586번(2026-12-04 사용자 "3,4단계에서 몹 수 좀 더 덜 나오게, 너무 많음"): 3·4웨이브 1.15·0.55 → 0.9·0.45 (576번에서 올린 3웨이브는 원래 값 1 보다도 아래로) */   /* 576번(2026-12-04 사용자 "2~3단계에서 몬스터 갯수를 조금 더 늘려줘 — 너무 뜨문뜨문" · "단 너무 쌓일 만큼은 아니야"): 화면의 웨이브 2·3 물량 1·1 → 1.25·1.15. 3웨이브는 492번에서 1.25 가 쌓여 1 로 내린 전례가 있어 덜 올렸다. 동시 상한(cap × capK)은 그대로 */   /* 492번: 3·5웨이브 물량 1.25·1.15 → 1·0.9 (사용자 "3·4·5에서 엄청 쌓임 — 상한으로 안 되면 웨이브 몹 수 조정") */, dmg: f('paced') || [1, 1, 1.2, 0.6, 1.1, 0.6, 1.1, 1] }; })();
  P._cvFlush = function () { cvFlush(this); };
  P._pace = function (k) { var B = PACE[k]; if (!B) return 1; var v = this._rage() ? B[B.length - 1] : B[Math.min(B.length - 1, this._shown() - 1)]; return v > 0 ? v : 1; };
  /* 웨이브 넘어가는 연출 (README 414, 2026-11-27 사용자 "웨이브 넘어갈 때 표시나 느낌이 없어서 좀 더 임팩트 있게"): 보이는 웨이브가 바뀌면 sec 초 동안 큰 글자 "웨이브 n"(쾅 하고 들어와 줄어든다) + 화면 가장자리 빛 + 소리. 게임은 멈추지 않는다.
     종류는 완급(PACE)에서: hot = 조이는 웨이브(붉은 빛, 비스트 버서커의 포효 5047) · cool = 숨 고르기(푸른 빛, 힐링 5002) · plain = 그 밖(금빛, 천리안 5009). 끄기 ?wavefx=0 */
  var WAVEFX = { on: q('wavefx', 1), sec: 2.6, y: 0.27,
    /* tips = 그 웨이브에 일어나는 일 한 줄 (README 415, 2026-11-27 사용자 "웨이브 타이틀 나올 때 그 웨이브의 특징을 설명 — 5 때 마법사 등장해서 파이어볼 이런 것처럼" → "그냥 명사로 끝나면 좋을 듯" — 글은 모두 명사로 끝낸다). 웨이브 표·포격(BARRAGE.list)·포위(SIEGE)·성소(SHRINE)의 시점을 바꾸면 이 글도 함께 고칠 것 */
    tips: ['해골전사와 좀비 무리', '늑대와 박쥐 — 빠른 적, 돌진 떼', '궁수 부대의 화살 세례 · 우두머리 듀라한', '포위된 밤 · 성소의 빛', '마술사 부대의 화염 포격 · 우두머리 드래곤', '장로 부대의 장풍 포격', '우두머리 다크로드 — 마지막 고비'], hot: { col: '#ff8a6a', rgb: '255,70,40', snd: 5047, vol: 0.6 }, cool: { col: '#9fd8ff', rgb: '70,160,255', snd: 5002, vol: 0.6 }, plain: { col: '#ffe9b0', rgb: '255,205,110', snd: 5009, vol: 0.45 } };
  P._drawWaveFx = function () {
    var F = this.waveFx, D = this.D; if (!F || !WAVEFX.on) return; var a = D.time - F.t0, S = WAVEFX.sec; if (a < 0 || a >= S) return;
    var ctx = D.ctx, W = D.W, H = D.H, K = WAVEFX[F.k], k = Math.min(1, a / 0.1) * Math.min(1, (S - a) / 0.45), cy = Math.round(H * WAVEFX.y), sc = 1 + 1.1 * Math.max(0, 1 - a / 0.2), ga = Math.max(0, 1 - a / 1.1);
    ctx.save();
    if (ga > 0) { var vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.34, W / 2, H / 2, Math.max(W, H) * 0.72); vg.addColorStop(0, 'rgba(' + K.rgb + ',0)'); vg.addColorStop(1, 'rgba(' + K.rgb + ',' + (0.5 * ga).toFixed(3) + ')'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H); }
    ctx.globalAlpha = Math.max(0, k);
    var bg = ctx.createLinearGradient(0, cy - 56, 0, cy + 56); bg.addColorStop(0, 'rgba(0,0,0,0)'); bg.addColorStop(0.5, 'rgba(0,0,0,.66)'); bg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = bg; ctx.fillRect(0, cy - 56, W, 112);
    var lw = W * Math.min(1, a / 0.25); ctx.fillStyle = 'rgba(' + K.rgb + ',.85)'; ctx.fillRect((W - lw) / 2, cy - 36, lw, 2); ctx.fillRect((W - lw) / 2, cy + 36, lw, 2);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.translate(W / 2, cy - (F.tip ? 13 : 0)); ctx.scale(sc, sc);
    ctx.font = 'bold 30px MWFont,sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = '#000'; var ttl = '웨이브 ' + F.n + (F.name ? ' · ' + F.name : ''); ctx.font = 'bold ' + (F.name ? 24 : 30) + 'px MWFont,sans-serif'; ctx.strokeText(ttl, 0, 0); ctx.fillStyle = K.col; ctx.fillText(ttl, 0, 0);
    if (F.tip) { ctx.font = 'bold 14px MWFont,sans-serif'; ctx.lineWidth = 3; ctx.strokeText(F.tip, 0, 27); ctx.fillStyle = '#fff'; ctx.fillText(F.tip, 0, 27); }
    ctx.restore(); };
  /* 608번(2026-12-04 사용자 "웨이브에 숨고르기라는 표현 없애 주고 특징 있는 문구로 대체 — 쉽다고 느낄 듯"): 물량이 적은 웨이브(3·4·6)에 붙던 '숨 고르기'를 그 웨이브에 일어나는 일의 이름으로. 602번에서 3웨이브 물량을 줄이면서 화살 세례·우두머리가 나오는 3웨이브까지 '숨 고르기'가 됐었다 */
  var WAVE_NAME = { 3: '빗발치는 화살', 4: '조여드는 포위', 6: '폭풍 전야' };
  P._paceName = function () { var v = this._pace('rate'); return this._rage() ? '' : WAVE_NAME[this._shown()] || (v >= 1.1 ? '적의 맹공' : ''); };
  P._foeLv = function () { return 1 + (this.lv - 1) * this.scaleK; };   // 적 레벨 (레벨 스케일링)
  P._hpK = function (w) { var S = CFG.SCALE, W = CFG.WAVE.list[w == null ? this.wave : w]; return (this._rage() ? CFG.RAGE.hpS[this._rageSt()] : 1) * (this.scaleK > 0 ? (1 + S.hp * (this._foeLv() - 1)) * Math.pow(W.hp, S.wave) : W.hp); };   // 적 체력 배수
  P._atkK = function () { var S = CFG.SCALE; return this.scaleK > 0 ? 1 + S.atk * (this._foeLv() - 1) : 1; };   // 적 피해 배수
  P._spawn = function (bossId, bossHp, pos, plain) {   // pos = 나타날 자리(없으면 화면 둘레), plain = 유닛을 지정하되 우두머리는 아님(포위·치유형·소환형·불러낸 적)
    var D = this.D, W = CFG.WAVE.list[this.wave], id = bossId;
    if (id == null) { var pool = this._pool(), tw = 0, i; if (!pool.length) return null; for (i = 0; i < pool.length; i++) tw += pool[i][1]; var r = D.rng.next() * tw; for (i = 0; i < pool.length - 1 && r >= pool[i][1]; i++) r -= pool[i][1]; id = pool[i][0]; }
    var AH = CFG.AHEAD, ahK = !pos && this.lastV && this.crowd > AH.lo && this.D.time - (this.movT || -9) < AH.moving ? AH.p * Math.min(1, (this.crowd - AH.lo) / (AH.hi - AH.lo)) : 0;   /* 686번: 적이 많이 겹치면 새 적을 걷는 방향 앞에서 */
    var p = pos || (ahK > 0 && this.D.rng.next() < ahK ? this._aheadPoint() : this._edgePoint()), u = this._unit(id, 1, p[0], p[1]), t = u.t;
    u.life = Math.round(u.maxHp * CFG.FOE.hp * this._hpK() * (bossHp || 1) * (bossId != null && !plain && this.scaleK > 0 ? W.hp / Math.pow(W.hp, CFG.SCALE.wave) : 1)); u.life0 = u.life;   /* 우두머리의 체력 배수는 웨이브 배수와 곱해 맞춰 둔 값이라 웨이브 몫은 그대로 둔다 */   // 적의 체력은 life 로 센다 — u.hp 는 가득 둔다(_drawUnit 이 닳은 유닛마다 체력 바를 그려 수백 기면 화면을 덮는다). 우두머리만 체력 바를 보인다
    if (bossId != null && !plain) { u.boss = true; u.born = this.D.time; u.maxHp = u.life; u.hp = u.life; u.spd0 = u.speedPx * CFG.BOSS.speed; u.speedPx = Math.max(u.spd0, this.speed * CFG.BOSS.chase); }
    u.boom = t.acts.filter(function (a) { return a && a.suicide && a.dmg; })[0] || null;   // 자폭 유닛(좀비)
    if (!u.act && !u.boom) u.act = t.acts.filter(function (a) { return a && a.dmg; })[0] || null;
    var rp = u.act ? u.act.range * CFG.FOE.rs : 0; u.ranged = rp > 80; u.reach = u.ranged ? (this.wave >= CFG.FOE.from3 ? CFG.FOE.range3 : Math.min(CFG.FOE.rangeMax, rp)) : CFG.FOE.reach;
    if (u.boss) u.boom = null;
    u.state = 'move'; u.cd = 0; this.foes.push(u); return u;
  };
  P._elite = function () {   /* 684번: 최후의 3분의 중간 우두머리급 — 지금 웨이브까지의 중간 우두머리 가운데 그림이 있는 것 하나 */
    var WL = CFG.WAVE.list, ms = [], i; for (i = 0; i <= this.wave && i < WL.length; i++) if (WL[i].mini && this._has(WL[i].mini[0])) ms.push(WL[i].mini);
    if (!ms.length) return this._spawn(); var M = ms[Math.floor(this.D.rng.next() * ms.length)], mu = this._spawn(M[0], M[1] * CFG.MINI.hpk * CFG.RAGE.elite.hp);
    if (mu) { mu.mini = true; mu.elite = true; mu.speedPx = Math.max(mu.spd0, this.speed * CFG.BOSS.miniChase); } return mu;
  };
  P._fx = function (x, y, arm) { var d = this.D.data.fx.arms[arm], f = d && (d.hit.length ? d.hit : d.fly.length ? d.fly : d.seq); if (f && f.length) this.effects.push({ x: x, y: y, f: f, t0: this.D.time, add: !d.dir }); };
  P._hitFoe = function (u, dmg, arm, big, cb, el) {   /* el = 이 피해 중 원소(전격 등) 몫의 비율 0~1 — 숫자를 물리·원소 둘로 나눠 띄운다 (615번) */   // cb = 이 한 방에만 더하는 치명타 확률 (크레이지 샷 — 상한 ULT.venom.critCap)
    if (u.state === 'dead' || u.rush) return;   /* 돌진 떼는 맞지 않는다 (407번) */ var D = this.D; if (u.bf) { dmg = this._bossDmgIn(u, dmg); if (!(dmg > 0)) return; } u.hitT = D.time; if (u.lmN && !this.dotHit && u.lmUntil > D.time) u.lmUntil = D.time + SK.lmark.keep;   /* 451번(사용자 "마커가 붙은 유닛에 공격을 가하면 갱신" · "직접 맞힌 공격으로만 4초"): 출혈·독 구름 같은 지속 피해(dotHit)는 갱신하지 않는다 */
    if (u.vulnUntil > D.time) dmg *= 1 + (u.vuln || 0);      // 독 단도·유독가스: 받는 피해 증가
    if (u.meltUntil > D.time) dmg *= 1 + ULT.shadow.melt.v;   // 천지파열무에 맞은 적: 방어 약화 (432번)
    if (u.leechUntil > D.time && dmg < 1e5) { var lh = this.hero, lm = SK.zrun.mark; if (lh.hp > 0 && lh.state !== 'dead') this._heal(Math.min(dmg * lm.rate, lh.maxHp * lm.cap)); }   // 환영검에 꿰뚫린 적: 때리면 체력을 빨아들인다 (433번 — 한 방에 최대 체력의 cap 까지)
    var lsl = this._lvOf('lastst'), lsh = this.hero; if (lsl && dmg < 1e5) dmg *= 1 + SK.lastst.v(lsl) * Math.floor(Math.max(0, 1 - lsh.hp / lsh.maxHp) * 10);   /* 배수진 (753번) */
    if (dmg < 1e5 && this.buff && D.time < this.buff.war) dmg *= CFG.SHRINE.kinds.war.dmg;   /* 전투의 성소 */ if (dmg < 1e5 && this.buff && D.time < this.buff.mweapon) dmg *= CFG.SHRINE.kinds.mweapon.dmg;   /* 매직 웨폰의 성소 */
    if (this.cls === 'shadow') { var lr = u.life / (u.maxHp * CFG.FOE.hp); if (lr <= 0.2) dmg *= 1.6; else if (lr <= 0.5) dmg *= 1.3; }   // 섀도우 인필트레이터: 마무리 일격
    var kind = 'n', cp = cb >= 9 ? 1 /* 508번: 더블 샷 각성 = 반드시 치명타 */ : cb ? Math.min(ULT.venom.critCap, this.crit + cb) : this.crit; if (dmg < 1e5 && D.rng.next() < cp) { var ck = this.critK || 1;   /* 516번: cb 99 이상 = 반드시 더블 크리티컬(스나이프), critK = 그 한 방의 치명타 배수 보정(빅 스패로우 각성) */ if (cb >= 99 || D.rng.next() < (this.crit2 || CFG.CRIT.p2)) { kind = 'd'; dmg *= CFG.CRIT.mul2 * ck; } else { kind = 'c'; dmg *= CFG.CRIT.mul * ck; } }
    if (dmg < 1e5) { if (this.nums.length > 90) this.nums.shift(); for (var qi = 0; qi < this.nums.length; qi++) if (this.nums[qi].u === u) { this.nums[qi].lift += 12; this.nums[qi].old = true; }   // 새 숫자가 뜨면 그 적의 앞선 숫자는 위로 밀려 올라가며 작아진다 (붉은보석처럼 쌓인다)
      var nx = u.x + (D.rng.next() - 0.5) * 8, ny = u.y - u.headY - 2, nAll = Math.max(1, Math.round(dmg)), nEl = el > 0 ? Math.round(nAll * el) : 0;
      if (nEl >= 1 && nAll - nEl >= 1) { this.nums.push({ u: u, x: nx, y: ny - NUM.e.size - (NUM[kind].label ? 10 : 0) - 2, lift: 0, v: nAll - nEl, k: kind, t0: D.time }); this.nums.push({ u: u, x: nx, y: ny, lift: 0, v: nEl, k: 'e', t0: D.time }); }   /* 615번: 위 = 물리(치명타 색 그대로), 바로 아래 = 원소(파랑) */
      else this.nums.push({ u: u, x: nx, y: ny, lift: 0, v: nAll, k: kind, t0: D.time }); }
    if (arm === this.hero.act.arm) this.bursts.push({ x: u.x, y: u.y - u.headY * 0.5, t0: D.time, a: D.rng.next() * 6.28, k: kind, life: (kind === 'n' ? 0.16 : 0.26) * (big ? 1.25 : 1), sc: big || 0 }); else if (arm >= 0) this._fx(u.x, u.y - u.headY * 0.5, arm);   // 단검이 맞으면 흰 별 모양 섬광
    var dd = Math.max(1, Math.round(dmg)), ST = this.stat; if (dd < 1e5) { ST.dealt += Math.min(dd, u.life); if (dd > ST.maxHit) ST.maxHit = dd; if (kind === 'c') ST.crit++; else if (kind === 'd') ST.dbl++; }
    u.life -= dd; if (u.boss) u.hp = Math.max(0, u.life); if (u.life > 0) return;
    if (u.boss) { if (u.mini) ST.mini = (ST.mini || 0) + 1; else ST.boss++; this._heal(u.mini ? CFG.MINI.heal : CFG.BOSS.heal); if (!u.elite) this.banner = { s: u.t.name + ' 처치!', t0: D.time, col: '#ffd36e' }; }
    u.state = 'dead'; u.deadT = 0; u.fade = 0; this.kills++; this._drop(u);
    if (u.toxUntil > D.time && this.sk.toxdag) { var TX = SK.toxdag, tl = u.toxLv || 1, RC2 = 1 + this._pv('reach'); if (this.zones.length < 14) this.zones.push({ x: u.x, y: u.y, r: TX.r(tl) * RC2, until: D.time + TX.csec * (1 + this._pv('last')), next: D.time, mul: TX.cloud(tl), v: 0, t0: D.time }); this.puffs.push({ x: u.x, y: u.y, r: TX.r(tl) * RC2, t0: D.time }); }   // 독 묻힌 단도: 중독된 채 쓰러지면 독 구름
    if (u.darkUntil > D.time && this.sk.darkdag) { var DK = SK.darkdag, dl = u.darkLv || 1, selfD = this, bx = u.x, by = u.y; this.queue.push({ at: D.time + 0.08, fn: function () { var rr = DK.r(dl) * (1 + selfD._pv('reach')); selfD._blast(bx, by, DK.r(dl), DK.boom(dl), null); selfD.bursts.push({ x: bx, y: by - 8, t0: selfD.D.time, a: 0, k: 'k', life: 0.38, r: rr }); selfD.D._play(5064, 0.35); } }); }   // 암흑 단도: 감염된 채 쓰러지면 폭발 (조금 늦게 — 연쇄가 한 프레임에 몰리지 않게)
    this.bursts.push({ x: u.x, y: u.y - 6, t0: D.time, a: D.rng.next() * 6.28, k: 'g', life: 0.45 });   // 쓰러진 자리의 노란 반짝임
    if (D.time - this.dieSndT > 0.12) { this.dieSndT = D.time; D._play(u.t.snd && u.t.snd.die, 0.35); }   // 수십 기가 한꺼번에 쓰러져도 소리는 띄엄띄엄
  };
  P._fireball = function (c, n) {   // 포격의 탄: 술사 c 가 도둑 쪽으로 n 발(여러 발이면 부채꼴) — 느리고 또렷해 피할 수 있다. fb = 'fire' 화염구 · 'wind' 장풍
    if (shockOK(c, this.D.time, this.D.rng)) { this._afx(c.x, c.y - c.headY * 0.6, AFX.bolt, 0.45, 0.7); return; }   /* 623번: 감전된 술사는 포격 불발 */
    var D = this.D, T = D.time, h = this.hero, B = this.barr ? this.barr.c : CFG.BARRAGE, sy = c.y - c.headY * 0.6, a0 = Math.atan2(h.y - h.headY * 0.5 - sy, h.x - c.x), dmg = this._foeDmg(c) * B.dmg, i, fsrc = this._srcU(c, B.kind === 'arrow' ? '화살 세례' : B.kind === 'wind' ? '장풍' : '화염구', B.kind === 'arrow' ? 'shot' : 'magic');
    for (i = 0; i < n; i++) { var a = a0 + (i - (n - 1) / 2) * B.spread; if (B.kind === 'arrow') this.shots.push({ src: fsrc, x: c.x, y: sy, vx: Math.cos(a) * B.speed, vy: Math.sin(a) * B.speed, dmg: dmg, arm: c.act.arm, def: D.data.fx.arms[c.act.arm], foe: true, t0: T, life: B.life });   /* 화살: 보통 적 투사체 그대로 */
      else this.shots.push({ src: fsrc, x: c.x, y: sy, vx: Math.cos(a) * B.speed, vy: Math.sin(a) * B.speed, dmg: dmg, arm: B.kind === 'wind' ? -1 : 62, foe: true, t0: T, life: B.life, mg: 'fan', fb: B.kind || 'fire' }); }
    c.castUntil = T + 0.45; c.at = 0; if (T - (this.fbSndT || -9) > 0.25) { this.fbSndT = T; D._play(c.act && c.act.snd, 0.25); }
  };
  var SHB = Object.keys(CFG.SHRINE.kinds).filter(function (k) { return k !== 'life'; });   /* 지속 효과가 있는 성소 (생명은 즉시 회복) */
  P._shrine = function (T) {   /* 성소 (CFG.SHRINE) */
    var S = CFG.SHRINE, D = this.D, h = this.hero, rng = D.rng, sh = this.shrine, self = this;
    if (!sh) { if (this.t < this.shrineNext || this.t > CFG.TIME - 8) return; var ks = Object.keys(S.kinds).filter(function (k) { return k !== self.shrineLast; }), k = ks[Math.floor(rng.next() * ks.length)], a = rng.next() * 6.2832, d = S.dist[0] + rng.next() * (S.dist[1] - S.dist[0]);
      this.shrine = { k: k, x: h.x + Math.cos(a) * d, y: h.y + Math.sin(a) * d * 0.8, t0: T }; this.shrineLast = k; this.banner = { s: S.kinds[k].name + ' — ' + S.kinds[k].note, t0: T, col: S.kinds[k].col }; D._play(5064, 0.3); return; }
    var K = S.kinds[sh.k], done = false;
    if (Math.hypot(h.x - sh.x, (h.y - sh.y) / 0.62) <= S.touch && h.state !== 'dead') { done = true;
      if (sh.k === 'life') this._heal(Math.round(h.maxHp * S.heal)); else this.buff[sh.k] = T + S.sec; if (sh.k === 'barrier') this.shSh = h.maxHp * K.shield;
      this._text(h.x, h.y - h.headY - 22, K.name, K.col); this.banner = { s: (sh.k === 'life' ? '' : S.sec + '초 동안 ') + K.note, t0: T, col: K.col, life: 4.5 };   /* 622번(사용자 "성소 먹으면 설명이 너무 빨리 사라짐"): 2.2 → 4.5초 */   /* 577번: 먹으면 효과 설명을 위쪽 알림 줄에 */ this.shrineFx = { x: sh.x, y: sh.y, t0: T, rgb: K.rgb }; D._play(5064, 0.5); }
    else if (T - sh.t0 > S.life) done = true; else if (!sh.warned && T - sh.t0 > S.life - S.warn) { sh.warned = 1; D._play(5064, 0.3); this.banner = { s: K.name + ' — 곧 사라집니다', t0: T, col: K.col }; }   /* 578번: 사라지기 warn 초 전에 한 번 알림 */
    if (done) { this.shrine = null; this.shrineNext = this.t + (this._rage() ? S.everyRage : S.every); }
  };
  P._rescue = function (T, v) {   /* 구급 물약 (CFG.RESCUE) */
    var R = CFG.RESCUE, h = this.hero, vl = Math.hypot(v[0], v[1]); if (this._rage() || this._shown() >= 7) R = Object.assign({}, R, R.late); if (vl) this.lastV = [v[0] / vl, v[1] / vl];
    if (R.cd <= 0 || h.state === 'dead' || h.hp <= 0 || h.hp > h.maxHp * R.hp || T < (this.rescueT || 0) || this.items.some(function (it) { return it.rescue; })) return;
    var d = this.lastV || [0, 1]; this.rescueT = T + R.cd; if (R.p != null && this.D.rng.next() >= R.p) return;   /* 어쩌다 한 번만 */ this.items.push({ k: 'meat', x: h.x + d[0] * R.ahead, y: h.y + d[1] * R.ahead * 0.8, t0: T, rescue: 1 });
  };
  P._storm = function (T, v) {   /* 마법 포격 (CFG.STORM) */
    var S = CFG.STORM, D = this.D, h = this.hero, rng = D.rng, q0 = this.t - CFG.RAGE.at, st = this.storm || (this.storm = { i: 0, left: 0, next: 0, dropAt: 0 }), i;
    if (!st.left && q0 >= S.first + st.i * S.every && this.t < CFG.TIME - 4) { st.i++; st.left = S.vol; st.next = T + 1.3; this.banner = { s: '마법 포격 — 붉은 원을 피하십시오', t0: T, col: '#ff6a5a' }; D._play(5064, 0.6); }
    if (st.dropAt && T >= st.dropAt) { st.dropAt = 0; for (i = 0; i < S.potion; i++) { var pa = rng.next() * 6.2832, pr = S.potR[0] + rng.next() * (S.potR[1] - S.potR[0]); this.items.push({ k: 'meat', x: h.x + Math.cos(pa) * pr, y: h.y + Math.sin(pa) * pr * 0.62, t0: T }); } }
    if (!st.left || T < st.next) return;
    st.left--; st.next = T + S.gap; if (!st.left) st.dropAt = T + S.warn + 0.6;
    var vl = Math.hypot(v[0], v[1]), ux = vl ? v[0] / vl : 0, uy = vl ? v[1] / vl : 0, step = this.speed * S.warn, pts = [], m, a0 = rng.next() * 6.2832;
    (vl ? S.lead : [0]).forEach(function (k) { pts.push([h.x + ux * step * k, h.y + uy * step * k]); });
    m = Math.max(0, S.n + (st.i - 1) * S.nUp - pts.length); for (i = 0; i < m; i++) { var a = a0 + (i + (rng.next() - 0.5) * 0.5) * 6.2832 / m, rr = S.ring[0] + rng.next() * (S.ring[1] - S.ring[0]); pts.push([h.x + Math.cos(a) * rr, h.y + Math.sin(a) * rr * 0.62]); }
    for (i = 0; i < pts.length; i++) this.marks.push({ x: pts[i][0], y: pts[i][1], r: S.r, t0: T, at: T + S.warn + i * 0.03, dmg: S.dmg, storm: 1 });
  };
  P._fhell = function (T, v) {   /* 686번: 최후의 3분의 플레임 헬 (CFG.FHELL) */
    var S = CFG.FHELL, D = this.D, h = this.hero, rng = D.rng, i; if (this.t - CFG.RAGE.at < S.first || this.t >= CFG.TIME - 3) return;
    if (this.fhellAt == null) this.fhellAt = T; if (T < this.fhellAt) return; this.fhellAt = T + S.gap[0] + rng.next() * (S.gap[1] - S.gap[0]);
    if (this.storm && this.storm.left) return;   // 마법 포격 중에는 쉰다
    var vl = Math.hypot(v[0], v[1]), n = rng.next() < S.two ? 2 : 1;
    for (i = 0; i < n; i++) { var x, y; if (vl && rng.next() < S.aim) { var k = S.lead[0] + rng.next() * (S.lead[1] - S.lead[0]), st = this.speed * S.warn * k; x = h.x + v[0] / vl * st + (rng.next() - 0.5) * 30; y = h.y + v[1] / vl * st + (rng.next() - 0.5) * 20; }
      else { var a = rng.next() * 6.2832, rr = S.ring[0] + rng.next() * (S.ring[1] - S.ring[0]); x = h.x + Math.cos(a) * rr; y = h.y + Math.sin(a) * rr * 0.62; }
      this.marks.push({ x: x, y: y, r: S.r, t0: T, at: T + S.warn + i * 0.35, dmg: S.dmg, arm: S.arm, sc: S.sc, fhell: 1 }); }
  };
  P._crowdTick = function (T) {   /* 686번: 적 겹침 정도 — 칸(cell)에 셋 이상 몰린 적의 몫 */
    var A = CFG.AHEAD; if (this.crowdT != null && T < this.crowdT) return; this.crowdT = T + 0.5; var F = this.foes, g = {}, n = 0, over = 0, i;
    if (!A.on || F.length < A.minN) { this.crowd = 0; return; }
    for (i = 0; i < F.length; i++) { var u = F[i]; if (u.state === 'dead' || u.boss || u.rush) continue; n++; var key = Math.floor(u.x / A.cell) + ',' + Math.floor(u.y / A.cell); g[key] = (g[key] || 0) + 1; }
    for (var kk in g) if (g[kk] >= 3) over += g[kk]; this.crowd = n ? over / n : 0;
  };
  P._aheadPoint = function () {   /* 686번: 걷는 방향 앞의 화면 가장자리 (좌우로 흩어) */
    var D = this.D, Z = CFG.ZOOM, M = CFG.WAVE.margin, h = this.hero, u = this.lastV, l = D.W / 2 / Z + M, up = D.H * CFG.HERO_Y / Z + M + 40, dn = D.H * (1 - CFG.HERO_Y) / Z + M;
    var t = Math.min(u[0] > 0.01 ? l / u[0] : u[0] < -0.01 ? l / -u[0] : 1e9, u[1] > 0.01 ? dn / u[1] : u[1] < -0.01 ? up / -u[1] : 1e9), off = (D.rng.next() - 0.5) * 2 * l * CFG.AHEAD.spread;
    return [h.x + u[0] * t - u[1] * off, h.y + u[1] * t + u[0] * off];
  };
  P._foeCast = function (c, kind, k) {   // 적 마법 (CFG.MAGIC)
    var msrc = this._srcU(c, { fan: '마법탄', frost: '냉기탄', orb: '마법구', blast: '발밑 폭발', rain: '마법 비' }[kind] || '마법', kind === 'blast' || kind === 'rain' ? 'blast' : 'magic');   /* 729번: 받은 피해 출처 */
    if (shockOK(c, this.D.time, this.D.rng)) { this._afx(c.x, c.y - c.headY * 0.6, AFX.bolt, 0.45, 0.7); return; }   /* 623번: 감전된 술사는 마법 불발 */
    var D = this.D, T = D.time, h = this.hero, rng = D.rng, M = CFG.MAGIC, K = M[kind], base = this._foeDmg(c) * (CFG.SHOT.k[this.wave] || 1) * K.dmg, sy = c.y - c.headY * 0.6, dx = h.x - c.x, dy = h.y - h.headY * 0.5 - sy, d = Math.hypot(dx, dy) || 1, a0 = Math.atan2(dy, dx), arm = c.act ? c.act.arm : -1, v = CFG.FOE.shot * (CFG.SHOT.v[this.wave] || 1), i;
    this.bursts.push({ x: c.x, y: c.y - c.headY, t0: T, a: rng.next() * 6.28, k: 'g', life: 0.4 }); D._faceVec(c, dx, dy);
    if (kind === 'fan') { var n = Math.round(K.n[0] + (K.n[1] - K.n[0]) * k); for (i = 0; i < n; i++) { var a = a0 + (i - (n - 1) / 2) * K.spread; this.shots.push({ src: msrc, x: c.x, y: sy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, dmg: base, arm: arm, foe: true, t0: T, life: K.life, mg: 'fan' }); } }
    else if (kind === 'frost') this.shots.push({ src: msrc, x: c.x, y: sy, vx: dx / d * v * K.v, vy: dy / d * v * K.v, dmg: base, arm: arm, foe: true, t0: T, life: K.life, mg: 'frost' });
    else if (kind === 'orb') this.shots.push({ src: msrc, x: c.x, y: sy, vx: dx / d * K.speed, vy: dy / d * K.speed, dmg: base, arm: arm, foe: true, t0: T, life: K.life, mg: 'orb' });
    else if (kind === 'blast') this.marks.push({ src: msrc, x: h.x, y: h.y, r: K.r, t0: T, at: T + K.warn, dmg: base });
    else if (kind === 'rain') for (i = 0; i < K.n; i++) { var ra = rng.next() * 6.2832, rr = i ? 30 + rng.next() * K.spread : 0; this.marks.push({ src: msrc, x: h.x + Math.cos(ra) * rr, y: h.y + Math.sin(ra) * rr * 0.62, r: K.r, t0: T, at: T + K.warn + i * 0.12, dmg: base }); }
  };
  P._supAct = function (u) {   // 치유형: 둘레의 다친 적 회복 / 소환형: 옆에 적을 불러낸다
    var S = CFG.SUP[u.sup], D = this.D, F = this.foes, T = D.time, i; u.supT = S.tick;
    if (u.sup === 'heal') { var n = 0; F.forEach(function (o) { if (o === u || o.state === 'dead' || o.rush || o.life >= o.life0 || Math.hypot(o.x - u.x, o.y - u.y) > S.r) return; o.life = Math.min(o.life0, o.life + Math.round(o.life0 * S.pct * (o.boss ? 0.25 : 1))); if (o.boss) o.hp = o.life; o.healT = T; n++; }); if (n) u.castT = T; }
    else { if (F.length >= CFG.WAVE.list[this.wave].cap + 20) return; for (i = 0; i < S.n; i++) { var a = D.rng.next() * 6.2832, m = this._spawn(S.unit, null, [u.x + Math.cos(a) * 26, u.y + Math.sin(a) * 26], true); if (m) { m.noDrop = true; m.boom = null; } } u.castT = T; }
  };
  P._chest = function () {   // 우두머리 보물상자 (297번, 사용자 승인 순서 3): 가진 스킬 1~3개가 한 단계씩 오른다 (올릴 것이 없으면 체력 회복)
    var self = this, h = this.hero, rng = this.D.rng, C = GROW.chest, ks = Object.keys(this.sk).filter(function (k) { return SK[k] && self.sk[k] > 0 && self.sk[k] < 5; }), r = rng.next(), n = Math.min(ks.length, r < C.p[0] ? 1 : r < C.p[0] + C.p[1] ? 2 : 3), got = [];
    while (got.length < n) { var k = ks.splice(Math.floor(rng.next() * ks.length), 1)[0]; this.sk[k]++; got.push(SK[k].name + ' ' + this.sk[k]); }
    if (!got.length) { this._heal(Math.round(h.maxHp * C.heal)); got.push('체력 회복'); }
    this.banner = { s: '보물상자 — ' + got.join(' · '), t0: this.D.time, col: '#ffd36e' };
    Object.keys(SK).forEach(function (k2) { if (self._awk(k2) && !self.awkSeen[k2]) { self.awkSeen[k2] = 1; self.banner = { s: '각성 — ' + SK[k2].awk.name, t0: self.D.time, col: '#7fe0ff' }; } });
  };
  P._foeDmg = function (u) {   // 적 → 도둑 피해: 원작 공식 그대로, 다만 방어에 넣는 레벨만 줄이고(공격값은 도둑 레벨 그대로) 최소 피해 비율을 둔다
    var R = this.D.rules, h = this.hero, L = h.level; h.level = Math.floor(L * CFG.DEF.lvk); var d = R.damage(u, h, this.D.rng); h.level = L;
    return Math.max(d, R.attackValue(u) * CFG.DEF.min);
  };
  P._inPost = function () { var GP = this.A && this.A.post, h = this.hero, T = this.D.time; return !!GP && T >= GP.t0 && T < GP.until && Math.hypot(h.x - GP.x, (h.y - GP.y) / 0.62) <= ULT.lancer.r; };   /* 694번: 가디언 포스트 기둥 둘레 안 */
  P._hitHero = function (dmg, src) {
    if (this.devGod) return;   /* 620번: DEV 무적 */
    var D = this.D, h = this.hero, BF0 = this.bossF; if (BF0 && (this.over || D.time < this.invUntil || dmg <= 0)) { BF0.src = null; BF0.hitK = 0; }   /* 맞지 않고 끝나는 한 대: 보스전의 출처·배수(대브레스 2.5배)를 비운다 — 안 비우면 다음 한 대가 그 배수로 맞았다 (445번) */
    if (!this.over && dmg > 0 && this._inPost()) { if (BF0) { BF0.src = null; BF0.hitK = 0; } if (D.time - (this.czDodgeT || -9) > 0.35) { this.czDodgeT = D.time; this._text(h.x, h.y - h.headY - 8, '회피', '#9fe08a'); } return; }   /* 694번(사용자 "마법창병의 궁: 궁 안에 있는 동안 모든 공격 회피"): 597~598번의 피해 절반을 대신한다 — 기둥 둘레 안이면 모든 공격(보스 포함)을 회피 */
    if (!this.over && dmg > 0 && this.crazy && D.time < this.invUntil) { if (D.time - (this.czDodgeT || -9) > 0.35) { this.czDodgeT = D.time; this._text(h.x, h.y - h.headY - 8, '회피', '#9fe08a'); } return; }   /* 무차별 난사 중: 회피 100% (445번) — 글자는 0.35초에 한 번만 */
    if (this.over || D.time < this.invUntil || dmg <= 0) return;
    if (this.cls === 'lancer' && this._lanGuard()) return;   /* 마법창병: 막기·회피 (464번) */
    var pl = this.cls === 'shadow' ? this._lvOf('parry') : 0; if (pl && D.rng.next() < SK.parry.v(pl)) { var pk = this._awk('parry'); this._text(h.x, h.y - h.headY - 8, '막기', '#bfe0ff'); this.invUntil = D.time + (pk ? SK.parry.inv : CFG.HURT.inv); if (pk) { h.glowT0 = D.time; h.glowUntil = this.invUntil; } D._play(5012, 0.3); return; }   /* 무사: 검 막기 (567번) — 각성하면 막은 뒤 0.5초 무적 */
    var fol = this._lvOf('focus'); if (fol && D.rng.next() < SK.focus.ev(fol)) { this._text(h.x, h.y - h.headY - 8, '회피', '#9fe08a'); this.invUntil = D.time + CFG.HURT.inv; return; }   /* 619번: 집중의 회피 2~10% */
    var sl = this._lvOf('sense'); if (sl && D.rng.next() < SK.sense.v(sl)) { this._text(h.x, h.y - h.headY - 8, '회피', '#9fe08a'); this.invUntil = D.time + CFG.HURT.inv; return; }
    var bsl = this._lvOf('bstep'); if (bsl && D.rng.next() < SK.bstep.v(bsl)) { this._text(h.x, h.y - h.headY - 8, '회피', '#9fe08a'); this.invUntil = D.time + CFG.HURT.inv; this._backstep(); if (this._awk('bstep')) { this.fadeUntil = D.time + SK.bstep.fade; this.invUntil = Math.max(this.invUntil, this.fadeUntil); this._text(h.x, h.y - h.headY - 22, '은신', '#bfe0ff'); }   /* 523번(2026-12-03 사용자 "백스텝 각성: 일정 시간 투명해짐(모든 공격 회피)"): 백스텝이 터지면 fade 초 동안 투명 + 무적(invUntil) */ return; }
    /* 보스전 (592번, 2026-12-04 사용자 "아니다, 한 방당 15%로 그냥 정해줘"): 무엇에 맞든 최대 체력의 hit(15%) 고정 — 배수(대브레스 hitK)도 감소 효과도 안 든다. 591번(감소 적용 + 15% 상한)은 바로 되돌림. 맞은 뒤 inv 초 무적 */
    var BFh = this.bossF; if (BFh) { var bsrc = BFh.src || '?', bd = Math.max(1, Math.floor(h.maxHp * CFG.BOSSF.hit)); BFh.src = null; BFh.hitK = 0; BFh.hits[bsrc] = (BFh.hits[bsrc] || 0) + 1; this._hurtLog(this._srcBoss(bsrc), Math.min(bd, h.hp), h.hp, bd); this.stat.taken += Math.min(bd, h.hp); h.hp -= bd; h.hitT = D.time; this.hurtT = D.time; this.invUntil = Math.max(this.invUntil, D.time + CFG.BOSSF.inv);
      if (h.hp <= 0) { h.hp = 0; h.state = 'dead'; h.deadT = 0; h.fade = 0; this.stick = null; this.keys = {}; this.over = 'dead'; this.overT = 0; D._play(h.t.snd && h.t.snd.die, 0.8); } return; }
    dmg = Math.max(1, Math.round(dmg * CFG.FOE.dmg * this._atkK() * (CFG.WAVE.list[this.wave].dmg || 1) * (CFG.WAVE.shownDmg[this._shown()] || 1) /* 522번: 화면의 웨이브 3·4·5 에서 × 1.2 */ * this._pace('dmg') * (this.cls === 'shadow' ? CFG.BLADE.armor : this.cls && CLS[this.cls] && CLS[this.cls].armor ? CLS[this.cls].armor : 1) * (this.char === 'archer' ? AR.newDef : 1) * (1 + CFG.DEF.lateK * Math.max(0, this.lv - CFG.DEF.lateLv)))); if (this._rage()) dmg = Math.max(dmg, Math.ceil(h.maxHp * CFG.RAGE.minS[this._rageSt()])); if (D.time < this.buff.guard) dmg = Math.max(1, Math.ceil(dmg * CFG.SHRINE.kinds.guard.take));   /* 수호의 성소 */ if (D.time < this.buff.barrier && this.shSh > 0) { var mab = Math.min(this.shSh, dmg); this.shSh -= mab; dmg -= mab; if (mab >= 1) this._text(h.x, h.y - h.headY - 8, '실드 -' + Math.round(mab), '#9fd4ff'); if (!(this.shSh > 0)) this.buff.barrier = 0; }   /* 윈드 실드의 성소: 보호막이 먼저 깎인다 (580번) */ if (this.sk.spirit && h.hp >= h.maxHp * SK.spirit.from) dmg = Math.max(1, Math.ceil(dmg * (1 - SK.spirit.def(this.sk.spirit)))); if (this.gutsSv) dmg = Math.max(1, Math.ceil(dmg * (1 - SK.guts.up)));   /* 그레이트 거츠 (569번) */ if (D.time < (this.fbUntil || 0)) dmg = Math.max(1, Math.ceil(dmg * (1 - SK.fbarrier.v(this._lvOf('fbarrier') || 1))));   /* 파운틴 배리어 (530번) */ var sgl = this._lvOf('siege'); if (sgl) { var sgN = 0, sgM = this._awk('siege') ? SK.siege.awkN : SK.siege.n; for (var sgi = 0; sgi < this.foes.length && sgN < sgM; sgi++) { var sgu = this.foes[sgi]; if (sgu.state !== 'dead' && Math.hypot(sgu.x - h.x, sgu.y - h.y) <= SK.siege.r) sgN++; } if (sgN) dmg = Math.max(1, Math.ceil(dmg * (1 - SK.siege.v(sgl) * sgN))); }   /* 포위 돌파 (753번) */ if (this._awk('lastst') && h.hp < h.maxHp * SK.lastst.low) dmg = Math.max(1, Math.ceil(dmg * (1 - SK.lastst.def)));   /* 배수진 각성 (753번) */ this._hurtLog(src, Math.min(dmg, h.hp), h.hp, dmg); this.stat.taken += Math.min(dmg, h.hp); h.hp -= dmg; h.hitT = D.time; this.hurtT = D.time; this.invUntil = Math.max(this.invUntil, D.time + CFG.HURT.inv);   // 웨이브 dmg = 그 단계 적 피해 배수 (1·2단계만)
    if (h.hp <= 0) { h.hp = 0; h.state = 'dead'; h.deadT = 0; h.fade = 0; this.stick = null; this.keys = {}; this.over = 'dead'; this.overT = 0; D._play(h.t.snd && h.t.snd.die, 0.8); }
  };
  /* 맞았다는 느낌 (429번, 2026-11-27 사용자 "유저가 맞았을 때 맞았다는 느낌이 잘 안 남 — 몸이 붉은색으로 점멸해야 하나" → 권장안 넷 "ㄱ"): 체력이 줄어든 것을 여기서 한 곳에서 본다(어디서 맞았든 — 근접·탄·폭발·보스전·돌진 떼).
     ① 몸이 red 초 동안 붉게 물들고, 맞은 뒤의 무적이 남아 있는 동안(최대 blinkMax 초) blink 간격으로 붉게 깜빡인다 ② 화면이 shakeSec 초 살짝 흔들린다(피해가 클수록 세게, 더 센 흔들림이 돌고 있으면 건드리지 않는다) ③ 소리 ④ 머리 위에 붉은 '-숫자'.
     ②③ 은 gap 초에 한 번만 — 돌진 떼처럼 잘게 계속 닳는 피해에 매번 울리지 않게. 전부터 있던 것(화면 가장자리의 붉은 빛)은 그대로 */
  P._hurtWatch = function (T) {
    var h = this.hero, p = this.hpPrev, HU = CFG.HURT, D = this.D; this.hpPrev = h.hp; if (p == null || h.hp >= p - 0.5) return;
    var dmg = Math.round(p - Math.max(0, h.hp)); this.hurtFxT = T; this.hurtBlinkUntil = Math.max(T + HU.red, Math.min(this.invUntil, T + HU.blinkMax));
    this.texts.push({ x: h.x + (D.rng.next() - 0.5) * 12, y: h.y - h.headY - 2, s: '-' + dmg, t0: T, col: '#ff5040', life: HU.numLife });
    if (T - (this.hurtSndT || -9) >= HU.gap) { this.hurtSndT = T; D._play(HU.snd, HU.vol); if (!(T < (this.shakeUntil || 0))) { this.shakeUntil = T + HU.shakeSec; this.shakeLen = HU.shakeSec; this.shakeAmp = HU.shake[0] + (HU.shake[1] - HU.shake[0]) * Math.min(1, dmg / h.maxHp / 0.18); } }
  };
  P.update = function (dt) {
    var D = this.D, R = D.rules, rng = D.rng, h = this.hero, v = this._moveVec(), F = this.foes, T = D.time, self = this, i, j, u; this._hurtWatch(T);
    if (!this.bossPre && CFG.BOSSF.on && this.t >= CFG.RAGE.at) { this.bossPre = true; bossType(D, 0); bossType(D, 1); bossType(D, 2); this._need([92, 93, BOSS_ID]); if (!D.assets.img[BOSS_BG_KEY]) D.assets.load(BOSS_BG_KEY, BOSS_BG); }   /* 보스 그림은 최후의 3분에 미리 받는다 (10:00 의 선택 화면에 쓴다) */
    if (this.bossF) this.t = CFG.TIME; else { this.t += dt; if (this.t >= CFG.TIME) { this.t = CFG.TIME; if (BOSSQ) this._bossEnter(); else if (CFG.BOSSF.on) { this.bossAsk = { t: 0 }; this.stick = null; this.keys = {}; return; } else { this.over = 'win'; this.overT = 0; this.stick = null; return; } } }   /* 보스전(README 416): 10:00 에 승리 대신 보스전으로 — 지금은 ?boss=1·?bossf=1 일 때만 */
    if (this.char === 'archer' && !this.cls && h.t.id !== ARC0_ID && this._has(ARC0_ID)) this._arcSkin();   /* 궁수 그림을 늦게 받은 경우 */
    if (this.cls && !this.gutsSv /* 그레이트 거츠로 변신한 동안은 마법기사 모습 (569번) */ && h.t.id !== (CLS[this.cls].unit || GROW.clsUnit) && this._has(CLS[this.cls].unit || GROW.clsUnit)) this._promote(this.cls);   // 전직했는데 아직 그 모습(대도·마법전사) 그림을 못 받았던 경우 (시험용 ?cls= 로 시작할 때)
    // 도둑: 걷기
    if (this.zrun) { this._zStep(dt); v = [0, 0]; }   /* 처형으로 달리는 동안은 조작이 안 먹는다 */
    if (this.rift && T - this.rift.t0 > ULT.shadow.life) this.rift = null;
    if (this.rift) { v = [0, 0]; var RA = h.t.anim.atk; var rq = T - this.rift.t0, RU = ULT.shadow; D._faceVec(h, RU.face[0], RU.face[1], true); h.state = 'attack'; h.at = rq < 0.25 ? RU.pose[0] : rq < RU.charge + RU.plant * 0.5 ? RU.pose[1] : RU.pose[2]; this.aimUntil = T + 0.2; this.stick = null; }   /* 329번(사용자 "칼 꽂는 게 캐릭터의 모션 자체가 바뀌어서 꽂아야지 갑자기 없던 칼이 등장하면 안 되지"): 따로 그린 칼은 없앴다 — 마법전사의 공격 동작을 아래 방향으로: 기를 모으는 동안 칼을 치켜들고(pose[1]), 꽂는 순간 내려찍은 자세(pose[2])로 끝까지 */   /* 천지파열무: 스킬이 끝날 때까지(균열이 사라질 때까지) 칼을 꽂은 자세로 못 움직인다 (323번, 2026-11-20 사용자) — 그동안 무적 */
    if (this.dragCast) { v = [0, 0]; this.stick = null; }
    if (this.A && T < this.A.lock) { v = [0, 0]; this.stick = null; }   /* 궁수 계열의 궁극기를 쓰는 동안 제자리 (464번) */   /* 투룡: 기를 모으는 동안 제자리 */
    var moving = !!(v[0] || v[1]);
    var hs = this.speed * (1 + this._spirit() * SK.spirit.mv) * (T < this.hasteUntil ? 1 + this.hasteV : 1) * (T < this.buff.haste ? CFG.SHRINE.kinds.haste.v : 1) * (T < this.stealthUntil && this._evo('shadow') ? 1.24 : 1) * (T < this.chillUntil ? CFG.MAGIC.frost.slow : 1) * (T < this.rushSlowUntil ? CFG.RUSH.slow : 1);   // 냉기탄에 맞으면 잠깐 느려진다
    if (moving) { this.lastDir = v; h.x += v[0] * hs * dt; h.y += v[1] * hs * dt; if (h.state !== 'attack') h.state = 'move'; h.walkT += dt * Math.max(0.5, Math.hypot(v[0], v[1])) * CFG.SPEED; if (!(T < this.aimUntil)) D._faceVec(h, v[0], v[1]); }   // 단검을 던진 직후에는 던진 쪽을 본 채로 걷는다 (aimUntil)
    else if (h.state !== 'attack') h.state = 'idle';
    if (h.state === 'attack') { h.at += dt * R.tps * CFG.ATK.anim; if (h.at >= h.t.anim.atk.n) h.state = moving ? 'move' : 'idle'; }   // 던지는 동작: 걷는 중에도 (2026-11-19 사용자 지적) — 그동안 발은 걷지 않고 미끄러진다
    if (this.crazy && T > this.crazy.until + 0.25) this.crazy = null;
    if (this.crazy && T < this.crazy.until) { var CZA = h.t.anim.atk, czn = CZA && CZA.n ? CZA.n : 6; if (T >= this.crazy.go) D._faceVec(h, Math.cos(this.crazy.a), Math.sin(this.crazy.a), true); h.state = 'attack'; h.at = T < this.crazy.go ? 0 : Math.floor((T - this.crazy.go) * 40) % czn; this.aimUntil = T + 0.1; }   /* 기 모으는 동안은 던지려는 첫 자세로 멈춰 있다 */   // 크레이지 샷: 던지는 동작을 아주 빠르게 되풀이하며 던지는 쪽을 본다 (걸을 수는 있다 — 발은 미끄러진다)
    if (T < this.feverUntil) { var fo = Math.floor((T - this.feverT0) / 0.045) % 8, FA = h.t.anim.atk; D._faceVec(h, Math.cos(fo * 0.7854), Math.sin(fo * 0.7854), true); h.state = 'attack'; h.at = FA && FA.hit != null ? FA.hit : 4; this.aimUntil = this.feverUntil; }   // 다팅 피버: 던지는 자세로 8방향을 빠르게 돈다 (걷는 중이면 돌면서 미끄러진다)
    // 스폰
    // 웨이브: 1분마다 다음 단계. 단계가 바뀌면 알림 한 줄 + 우두머리 + 다음 단계 유닛 그림을 미리 받는다
    var WL = CFG.WAVE.list, wv = Math.min(WL.length - 1, Math.floor(this.t / CFG.WAVE.sec)), RG = this._rage() ? CFG.RAGE.spdS[this._rageSt()] : 1;
    if (this.bossF) { RG = 1; this._bossStep(dt); } else {   /* 보스전에는 웨이브·포격·성소·돌진·포위가 모두 쉰다 */
    var rst = this._rageSt(); if (rst >= 0 && rst !== this.rageSt) { var RGC = CFG.RAGE, rk = RGC.hpS[rst] / (this.rageSt >= 0 ? RGC.hpS[this.rageSt] : 1), first = !this.rageOn; this.rageOn = true; this.rageSt = rst;   /* 단계가 바뀌는 순간: 살아 있는 적의 체력도 그 비율만큼 */
      F.forEach(function (x) { if (x.state === 'dead' || x.rush) return; x.life = Math.round(x.life * rk); x.life0 = Math.round(x.life0 * rk); if (x.boss) { x.maxHp = x.life0; x.hp = x.life; } }); this.flashT = T; D._play(5064, first ? 0.9 : 0.6); if (first) this.rageT = T; else this.banner = { s: RGC.names[rst], t0: T, col: '#ff6a5a' }; }
    this._rescue(T, v); this._shrine(T); if (this.rageOn) { this._storm(T, v); this._fhell(T, v); } if (v[0] || v[1]) this.movT = T; this._crowdTick(T);   /* 686번 */
    if (!this.rageOn && !this.rageSoon && this.t >= CFG.RAGE.at - 10) { this.rageSoon = true; this.banner = { s: '경고 — 10초 뒤 최후의 3분', t0: T, col: '#ff6a5a' }; this._need(CFG.WAVE.list.filter(function (w) { return w.mini; }).map(function (w) { return w.mini[0]; })); }   /* 684번: 중간 우두머리급 그림을 미리 받는다 */
    var sh = this._shown(); if (sh !== this.shownWave && !this._rage()) { this.shownWave = sh; var pv = this._pace('rate'), wk = pv >= 1.1 ? 'hot' : pv <= 0.8 && !WAVE_NAME[sh] ? 'cool' : 'plain';   /* 608번: 이름을 붙인 웨이브(3·4·6)는 쉬어 가는 연출(푸른 빛·힐링 소리)도 쓰지 않는다 */ this.waveFx = { t0: T, n: sh, name: this._paceName(), tip: WAVEFX.tips[sh - 1] || '', k: wk }; D._play(WAVEFX[wk].snd, WAVEFX[wk].vol); }   /* 412번: 보이는 웨이브가 바뀌는 그 순간에 알린다 — 전에는 안쪽 난이도 칸(42초)이 바뀔 때만 살펴 최대 36초 늦었다. 414번: 작은 알림 줄 대신 큰 글자 + 가장자리 빛 + 소리(_drawWaveFx) */
    if (wv !== this.wave || !this.waveOn) { this.wave = wv; this.waveOn = true; var WV = WL[wv]; if (WL[wv + 1]) { this._need(WL[wv + 1].add); if (WL[wv + 1].boss) this._need([WL[wv + 1].boss[0]]); }
      if (WV.boss) this.banner = { s: D.types[WV.boss[0]].name + ' 등장', t0: T, col: '#ff8a7a' };   /* 알림은 보이는 웨이브가 바뀔 때와 우두머리가 나올 때만 (안쪽 난이도 칸은 10개) */
      if (WV.boss) { this._need([WV.boss[0]]); this.bossWait = WV.boss; } if (WV.mini) this._need([WV.mini[0]]); }
    if (this.bossWait && this._has(this.bossWait[0])) { this._spawn(this.bossWait[0], this.bossWait[1]); this.bossWait = null; }
    var MW = WL[wv].mini, mn = this.miniWave === wv ? this.miniN : 0; if (MW && mn < CFG.MINI.ats.length && this.t - wv * CFG.WAVE.sec >= CFG.MINI.ats[mn] && this._has(MW[0])) { this.miniWave = wv; this.miniN = mn + 1; var mu = this._spawn(MW[0], MW[1] * CFG.MINI.hpk); if (mu) { mu.mini = true; mu.speedPx = Math.max(mu.spd0, this.speed * CFG.BOSS.miniChase); this.banner = { s: '중간 우두머리 — ' + mu.t.name, t0: T, col: '#ffb27a' }; } }   // 중간 우두머리: 단계마다 at 초에 하나
    var BG = CFG.BARRAGE, BA = this.barr, BN = BG.list[this.barrNext];   // 포격: 예고 → 술사 부대 등장 → sec 초 포격 (차례대로 — CFG.BARRAGE.list)
    if (BN && this.t >= BN.at - 20) this._need(BN.ids);
    if (BN && this.t >= BN.at && !BA) { var bid = BN.ids.filter(function (id) { return self._has(id); }); if (bid.length) { this.barrNext++; var BC = Object.assign({}, BG, BN); BA = this.barr = { ph: 'warn', at: T + BC.warn, ids: bid, t0: T, c: BC }; this.banner = { s: '경고 — ' + D.types[bid[0]].name + ' 부대의 ' + BC.name, t0: T, col: BC.kind === 'wind' ? '#9fd8ff' : BC.kind === 'arrow' ? '#ffd9a0' : '#ff8a4a' }; D._play(5064, 0.5); } }
    if (BA && BA.ph === 'warn' && T >= BA.at) { BA.ph = 'fire'; BA.until = T + BA.c.sec; BA.fanAt = T + 1.6; var ba0 = rng.next() * 6.2832;
      for (i = 0; i < BA.c.n; i++) { var bga = ba0 + i / BA.c.n * 6.2832, bu3 = this._spawn(BA.ids[i % BA.ids.length], BA.c.hp, [h.x + Math.cos(bga) * BA.c.rx, h.y + Math.sin(bga) * BA.c.ry], true); if (bu3) { bu3.barr = true; bu3.barrA = bga; bu3.boom = null; bu3.shotT = 0.5 + (i * 0.37) % BA.c.aim; } } }
    if (BA && BA.ph === 'fire') { if (T >= BA.until) { F.forEach(function (x) { x.barr = false; }); this.barr = null; }
      else if (T >= BA.fanAt) { BA.fanAt = T + BA.c.fan; var cst = F.filter(function (x) { return x.barr && x.state !== 'dead'; }); for (i = 0; i < BA.c.fanFrom && cst.length; i++) { var cu = cst.splice(Math.floor(rng.next() * cst.length), 1)[0]; this._fireball(cu, BA.c.fanN); } } }
    this.spawnAcc += dt * WL[wv].rate * this._pace('rate') * (this.barr && this.barr.ph === 'fire' ? BG.spawnK : 1);
    while (this.spawnAcc >= 1) { this.spawnAcc -= 1; if (F.length < WL[wv].cap * CFG.WAVE.capK * this._pace('cap')) { if (this._rage() && D.rng.next() < CFG.RAGE.elite.p) this._elite(); else this._spawn(); } }
    // 돌진: 예고(길과 화살표) → warn 초 뒤 떼가 나타나 달려 지나간다
    var RU = CFG.RUSH; if (wv >= RU.from) { var rk = (wv - RU.from) / Math.max(1, WL.length - 1 - RU.from);
      if (this.rushIn == null) this.rushIn = RU.every[0] * 0.5; this.rushIn -= dt;
      if (this.rushIn <= 0 && !this.rushWarn) { this.rushIn = RU.every[0] + (RU.every[1] - RU.every[0]) * rk; var rid = 43; RU.unit.forEach(function (e) { if (wv >= e[0] && self._has(e[1])) rid = e[1]; });
        if (this._has(rid)) { this.rushWarn = { a: Math.floor(rng.next() * 8) * 0.7854 + (rng.next() - 0.5) * 0.3, x: h.x, y: h.y, t0: T, at: T + RU.warn, id: rid, n: Math.round(RU.n[0] + (RU.n[1] - RU.n[0]) * rk) }; this.banner = { s: '돌진 — ' + D.types[rid].name + ' 떼', t0: T, col: '#ff8a7a' }; } }
      var RW = this.rushWarn; if (RW && T >= RW.at) { this.rushWarn = null; var ca = Math.cos(RW.a), sa2 = Math.sin(RW.a), per = Math.max(4, Math.round(RU.band / 30));
        for (i = 0; i < RW.n; i++) { var col = i % per, row = Math.floor(i / per), off = (col - (per - 1) / 2) * (RU.band / per) + (row % 2 ? 9 : -9), back = RU.dist + row * 34 + rng.next() * 10;
          u = this._unit(RW.id, 1, RW.x - ca * back - sa2 * off, RW.y - sa2 * back + ca * off); u.life = Math.round(u.maxHp * CFG.FOE.hp * this._hpK(wv)); u.life0 = u.life; u.boom = null;
          u.rush = { vx: ca * RU.speed, vy: sa2 * RU.speed, until: T + (2 * RU.dist + 300 + row * 34) / RU.speed }; u.state = 'move'; u.cd = 0; D._faceVec(u, ca, sa2, true); F.push(u); } } }
    // 포위: 예고(도둑 둘레 붉은 고리) → warn 초 뒤 원으로 나타나 좁혀 온다
    var SG = CFG.SIEGE; if (wv >= SG.from) { var gk = (wv - SG.from) / Math.max(1, WL.length - 1 - SG.from);
      if (this.siegeIn == null) this.siegeIn = SG.first; this.siegeIn -= dt;
      if (this.siegeIn <= 0 && !this.siegeWarn && !this.rushWarn) { this.siegeIn = SG.every[0] + (SG.every[1] - SG.every[0]) * gk; var sid = 28; SG.unit.forEach(function (e) { if (wv >= e[0] && self._has(e[1])) sid = e[1]; });
        if (this._has(sid)) { this.siegeWarn = { t0: T, at: T + SG.warn, id: sid, n: Math.round((SG.n[0] + (SG.n[1] - SG.n[0]) * gk) * (this._rage() ? 0.56 : 1)) };   /* 683번: 최후의 3분의 포위 떼도 × 0.7 (보통 물량과 함께 지금의 70%) */ this.banner = { s: '포위 — ' + D.types[sid].name + ' 떼', t0: T, col: '#ff8a7a' }; } }
      var SW = this.siegeWarn; if (SW && T >= SW.at) { this.siegeWarn = null; var a0 = rng.next() * 6.2832;
        for (i = 0; i < SW.n; i++) { var ga = a0 + i / SW.n * 6.2832, gr = i % 2 ? 1.06 : 0.97; u = this._spawn(SW.id, null, [h.x + Math.cos(ga) * SG.rx * gr, h.y + Math.sin(ga) * SG.ry * gr], true); if (u) { u.siege = true; u.noDrop = true; u.boom = null; u.speedPx *= SG.speed; } } } }
    // 치유형·소환형 적: 단계가 되면 every 초마다 하나씩 (동시에 max 기까지)
    ['summon'].forEach(function (k) {   /* 727번(사용자 "성령사가 나와서 치료해 주던데 웨이브에서 빼 줘"): 치유형 지원 유닛(성령사·사제, CFG.SUP.heal) 은 더 나오지 않는다 — 소환형만 */ var S = CFG.SUP[k]; if (wv < S.from) return; if (self.supIn[k] == null) self.supIn[k] = S.every * 0.5; self.supIn[k] -= dt; if (self.supIn[k] > 0) return; self.supIn[k] = S.every;
      var sid2 = S.id; if (S.ids) S.ids.forEach(function (e) { if (wv >= e[0]) sid2 = e[1]; });
      if (!self._has(sid2) || (S.unit != null && !self._has(S.unit))) { self._need(S.unit != null ? [sid2, S.unit] : [sid2]); self.supIn[k] = 2; return; }   // 그림을 아직 못 받았으면 받고 2초 뒤 다시
      if (F.filter(function (x) { return x.sup === k && x.state !== 'dead'; }).length >= S.max) return;
      var su = self._spawn(sid2, S.hp, null, true); if (su) { su.sup = k; su.supT = S.tick; su.keep = S.keep; su.act = null; su.boom = null; } });
    // 적 마법: 화면 근처의 마법 유닛 하나가 주기마다 (숨어 있는 동안은 쓰지 않는다)
    var MG = CFG.MAGIC; if (wv >= MG.from) { if (this.magicIn == null) this.magicIn = 4; this.magicIn -= dt;
      if (this.magicIn <= 0) { var cs = T < this.stealthUntil ? [] : F.filter(function (x) { return x.state !== 'dead' && !x.rush && !x.sup && MG.ids.indexOf(x.t.id) >= 0 && !(x.stunUntil > T) && Math.hypot(x.x - h.x, x.y - h.y) <= MG.near; });
        if (cs.length) { var mk2 = (wv - MG.from) / Math.max(1, WL.length - 1 - MG.from), kd = MG.kinds.filter(function (e) { return wv >= e[0]; }); this.magicIn = MG.every[0] + (MG.every[1] - MG.every[0]) * mk2; this._foeCast(cs[Math.floor(rng.next() * cs.length)], kd[Math.floor(rng.next() * kd.length)][1], mk2); }
        else this.magicIn = 0.8; } }
    }
    for (i = this.marks.length - 1; i >= 0; i--) { var mq = this.marks[i]; if (T >= mq.at) { this.marks.splice(i, 1); this._fx(mq.x, mq.y - 8, mq.arm != null ? mq.arm : SK.explo.boom); if (this.bossF) this.bossF.src = mq.pat || 'mark'; if (mq.storm || mq.sc) { var se = this.effects[this.effects.length - 1]; if (se) { se.sc = mq.sc || 0.42; se.al = mq.sc ? 0.95 : 0.8; se.y = mq.y - 4; } } if (mq.fhell && T - (this.fhellSndT || -9) > 0.4) { this.fhellSndT = T; D._play(5012, 0.5); } if (mq.storm && T - (this.stormSndT || -9) > 0.5) { this.stormSndT = T; D._play(5012, 0.45); } if (Math.hypot(h.x - mq.x, (h.y - mq.y) / 0.62) <= mq.r) this._hitHero(mq.dmg, mq.src || this._srcMark(mq)); } }   // 예고가 끝난 자리: 폭발 (그 안에 있으면 맞는다)
    // 적: 도둑에게 다가가 친다. 격자(칸 32px)로 가까운 적끼리만 서로 밀어낸다
    var G = {}, CS = 32, SEP = CFG.FOE.sep, key, near = null, nd = CFG.ATK.range;
    for (i = 0; i < F.length; i++) { u = F[i]; if (u.state === 'dead') continue; key = Math.floor(u.x / CS) + ',' + Math.floor(u.y / CS); (G[key] || (G[key] = [])).push(u); }
    for (i = 0; i < F.length; i++) { u = F[i];
      if (u.state === 'dead') { u.deadT += dt; var dn = u.t.anim.die ? u.t.anim.die.n / R.tps : 0; if (u.deadT > dn) u.fade = Math.min(1, (u.deadT - dn) / 0.4); continue; }
      var dx = h.x - u.x, dy = h.y - u.y, d = Math.hypot(dx, dy) || 1;
      if (d > CFG.FOE.far && !u.rush && !u.bf) { var p = this._edgePoint(); u.x = p[0]; u.y = p[1]; continue; }   // 너무 멀리 떨어진 적은 화면 둘레로 다시 온다
      if (d < nd && !u.rush) { nd = d; near = u; }   /* 돌진 떼는 자동 공격이 겨누지 않는다 */
      if (u.bleedUntil > T) { u.dotT = (u.dotT || 0) + dt; if (u.dotT >= 0.5) { u.dotT = 0; this.dotHit = true; this._hitFoe(u, u.bleed * 0.5, -1); this.dotHit = false; if (u.state === 'dead') continue; } }   // 출혈 (베놈 쓰로워)
      if (u.bf) continue;   /* 보스전의 보스: 움직임·공격은 _bossStep 이 한다 (멈춤·묶임·궁극기의 정지도 안 걸린다) */
      if (T < this.freezeUntil) { if (u.state === 'move') u.state = 'idle'; continue; }
      if (u.barr && this.barr) { var BQ = this.barr.c, sxq = h.x + Math.cos(u.barrA) * BQ.rx, syq = h.y + Math.sin(u.barrA) * BQ.ry; if (Math.hypot(u.x - sxq, u.y - syq) > BQ.lag) { u.x = sxq; u.y = syq; u.shotT = Math.max(u.shotT, 0.35); }   /* 도둑이 걸어가 제 자리에서 벗어났다 — 지금 화면의 가장자리 제 자리에 다시 나타난다 */
        var bdx = h.x - u.x, bdy = h.y - u.y; D._faceVec(u, bdx, bdy); u.state = u.castUntil > T ? 'attack' : 'idle'; if (u.state === 'attack') u.at = Math.min((u.t.anim.atk ? u.t.anim.atk.n : 6) - 1, (u.at || 0) + dt * R.tps); u.shotT -= dt; if (u.shotT <= 0 && !(u.stunUntil > T)) { u.shotT = BQ.aim * (0.85 + rng.next() * 0.3); this._fireball(u, 1); } continue; }   /* 화염 포격의 술사: 제자리에서 쏜다 */   // 크레이지 샷: 기 모으기부터 피해가 들어갈 때까지 모든 적이 그 자리에 멈춘다 (우두머리·돌진 떼도)
      if (u.boss) { u.stunUntil = u.iceB > T ? u.iceB : 0; u.rootUntil = 0; u.slowUntil = 0; }   // 우두머리는 멈춤·묶임·감속이 안 걸린다
      if (u.stunUntil > T || u.rootUntil > T) { u.state = 'idle'; continue; }   // 멈춤(교란)·묶임(발목 함정)
      if (u.rush) { u.x += u.rush.vx * dt * slowK(u, T); u.y += u.rush.vy * dt * slowK(u, T); u.state = 'move'; u.walkT += dt * 1.6;   // 돌진하는 떼: 도둑을 쫓지 않고 곧게 지나간다 (숨어 있어도 지나가다 닿으면 맞는다)
        if (u.bug && u.bug.keep) { if (!u.bug.done && u.bug.r > 0 && !this.over && Math.hypot(dx, dy / 0.62) < u.bug.r) { u.bug.done = true; if (this.bossF) this.bossF.src = 'drake'; this._hitHero(1); } if (T > u.rush.until) { u.state = 'dead'; u.deadT = 9; u.fade = 1; } continue; }   /* 보스전의 드래곤: 무적 — 몸에 닿으면 한 번 맞는다 */
        if (u.bug) { if (d < u.bug.r && !this.over && !(u.bug.armAt > T)) { this._fx(u.x, u.y - 8, SK.explo.boom); D._play(5064, 0.3); this.bursts.push({ x: u.x, y: u.y - 6, t0: T, k: 'b', life: 0.35, r: u.bug.r + 14 }); if (this.bossF) this.bossF.src = 'bugs'; this._hitHero(1); u.state = 'dead'; u.deadT = 9; u.fade = 1; } else if (T > u.rush.until) { u.state = 'dead'; u.deadT = 9; u.fade = 1; } continue; }   /* 보스전의 곤충 (README 418): 닿으면 터진다 — 좀비처럼 */
        if (d < CFG.RUSH.touch && !this.over && !((this.crazy && T < this.invUntil) || this._inPost())) { var RH = CFG.RUSH;   /* 무차별 난사 중에는 돌진 떼의 감속·피해도 회피 (445번) */ if (!(T < this.rushSlowUntil)) this._text(h.x, h.y - h.headY - 30, '감속', '#ff9a8a'); this.rushSlowUntil = T + RH.slowSec;
          if (T >= (this.rushTick || 0) && !(this.invUntil - T > 0.3)) { this.rushTick = T + RH.tick; var rdm = Math.max(1, Math.round(h.maxHp * RH.dot * RH.tick)); this._hurtLog({ w: '돌진 떼', a: '닿기', ic: 'rush' }, Math.min(rdm, h.hp), h.hp, rdm); this.stat.taken += Math.min(rdm, h.hp); h.hp -= rdm; h.hitT = T; this.hurtT = T;
            if (h.hp <= 0) { h.hp = 0; h.state = 'dead'; h.deadT = 0; h.fade = 0; this.stick = null; this.keys = {}; this.over = 'dead'; this.overT = 0; D._play(h.t.snd && h.t.snd.die, 0.8); } } }
        if (T > u.rush.until) { u.state = 'dead'; u.deadT = 9; u.fade = 1; }   // 화면을 지나 멀리 가면 사라진다 (처치로 세지 않는다)
        continue; }
      if (T < this.stealthUntil) {   // 그림자 숨기: 도둑을 못 찾는다 — 숨은 자리 둘레로 몰려가 서성인다 (전에는 화면의 적이 전부 그 자리에 멈춰 서서 "적이 갑자기 다 멈추는 버그"로 보였다 — 2026-11-19 사용자 지적)
        if (u.hideK !== this.hideK) { u.hideK = this.hideK; var ha = rng.next() * 6.2832, hr = 20 + rng.next() * 50; u.hx = this.hideX + Math.cos(ha) * hr; u.hy = this.hideY + Math.sin(ha) * hr; }
        var wx = u.hx - u.x, wy = u.hy - u.y, wd = Math.hypot(wx, wy);
        if (wd > 6) { var ws = Math.min(wd, u.speedPx * 0.7 * dt * slowK(u, T)); u.x += wx / wd * ws; u.y += wy / wd * ws; u.state = 'move'; u.walkT += dt; D._faceVec(u, wx, wy); }
        else { var wa = rng.next() * 6.2832; u.hx = this.hideX + Math.cos(wa) * (20 + rng.next() * 50); u.hy = this.hideY + Math.sin(wa) * (20 + rng.next() * 50); u.state = 'idle'; }
        continue; }
      var DQ = null, onD = false; if (this.decoys.length && !u.bf) {   /* 507번(사용자 "분신이 우두머리에도 효과 있게"): 웨이브의 우두머리·중간 우두머리도 미끼에 끌린다(전에는 !u.boss). 보스전의 보스(bf)만 빼고. 폭발의 석화는 여전히 우두머리 제외 */ for (j = 0; j < this.decoys.length; j++) { var dq = this.decoys[j], dqd = Math.hypot(dq.x - u.x, (dq.y - u.y) / 0.62); if (dqd <= dq.lure && (!DQ || dqd < DQ.dd)) { DQ = dq; dq.dd = dqd; } } onD = !!DQ; } u.lureUntil = onD ? DQ.until : 0; if (onD) { dx = DQ.x - u.x; dy = DQ.y - u.y; d = Math.hypot(dx, dy) || 1; }   /* 디코이(486번): 미끼 둘레의 적은 미끼를 쫓고 미끼를 때린다 */
      if (u.boom) { if (d <= CFG.BOOM.touch) { this._fx(u.x, u.y - 10, u.boom.arm); D._play(u.boom.snd, 0.5); u.act = u.boom; if (d <= CFG.BOOM.radius) { if (onD) DQ.hp -= R.attackValue(u); else this._hitHero(R.attackValue(u), this._srcU(u, '자폭', 'blast')); } u.state = 'dead'; u.deadT = 9; u.fade = 1; this.kills++; this._drop(u); continue; } }
      if (u.state === 'attack') {
        var A = u.t.anim.atk, n = A ? A.n : 6, hitAt = A && A.hit != null ? A.hit : Math.floor(n * 0.6); var BK = u.mini ? CFG.BOSS.mini : CFG.BOSS; u.at += dt * R.tps * (u.boss ? BK.swing : 1) * RG;
        if (u.boss && BK.lunge && !u.ranged && !u.hitDone && d > 20) { var lg2 = Math.min(d - 18, u.speedPx * BK.lunge * dt); u.x += dx / d * lg2; u.y += dy / d * lg2; }   /* 우두머리는 휘두르며 파고든다 — 걸어서 벗어나기 어렵게 */
        if (!u.hitDone && u.at >= hitAt) { u.hitDone = true;
          if (u.ranged && shockOK(u, T, D.rng)) { if (!u.fizT || T - u.fizT > 0.6) { u.fizT = T; this._afx(u.x, u.y - u.headY * 0.6, AFX.bolt, 0.45, 0.7); } }   /* 623번: 감전된 원거리 적은 쏘지 못한다 — 손끝에서 불꽃만 튄다 */
          else if (u.ranged) { var def = D.data.fx.arms[u.act.arm]; var sv = CFG.FOE.shot * (CFG.SHOT.v[this.wave] || 1); this.shots.push({ src: this._srcU(u, '원거리', 'shot'), x: u.x, y: u.y - u.headY * 0.6, vx: dx / d * sv, vy: (dy + h.headY * 0.5 - u.headY * 0.6) / d * sv, dmg: this._foeDmg(u) * (CFG.SHOT.k[this.wave] || 1), arm: u.act.arm, def: def, foe: true, t0: T, life: (u.reach + 60) / sv }); }
          else if (d <= u.reach * (u.boss ? BK.hitReach : 1.5)) { if (onD) { DQ.hp -= this._foeDmg(u); DQ.hitT = T; } else this._hitHero(this._foeDmg(u) * (u.mini ? CFG.MINI.dmg : u.boss ? CFG.BOSS.dmg : 1), this._srcU(u, '근접', 'melee')); } }   // 휘두르는 사이에 벗어나면 빗나간다
        if (u.at >= n) { u.state = 'idle'; u.cd = R.cooldown(u, rng) * (u.boss ? BK.cdK : 1) / RG; }
        continue; }
      if (u.cd > 0) u.cd -= dt;
      var BP = CFG.BOSS.pace, resting = u.boss && BP.on && ((T - (u.born || 0)) % (BP.burst + BP.rest)) >= BP.burst;   /* 우두머리의 숨 고르기 */
      if (u.sup) { u.supT -= dt; if (u.supT <= 0) this._supAct(u); }
      if (u.sup && d <= u.keep) { D._faceVec(u, dx, dy); u.state = 'idle'; }   // 치유형·소환형: 단도 사거리 밖에 서 있는다
      else if (d <= u.reach * (u.boss && !u.ranged ? (u.mini ? CFG.BOSS.mini.reach : CFG.BOSS.reach) : 1) && u.act) { D._faceVec(u, dx, dy); if (u.cd <= 0 && !resting) { u.state = 'attack'; u.at = 0; u.hitDone = false; } else u.state = 'idle'; }
      else { var sp = u.speedPx * RG * dt * slowK(u, T) * (resting ? BP.restSpd : 1); u.x += dx / d * sp; u.y += dy / d * sp; u.state = 'move'; u.walkT += dt; D._faceVec(u, dx, dy); }
      if (d < CFG.FOE.body) { u.x = (onD ? DQ.x : h.x) - dx / d * CFG.FOE.body; u.y = (onD ? DQ.y : h.y) - dy / d * CFG.FOE.body; }   // 도둑 몸 위로 겹쳐 올라서지 않는다 (밀려 들어온 적은 둘레로)
      // 밀어내기: 둘레 9칸의 적과 SEP 보다 가까우면 반씩 벌린다
      var cx = Math.floor(u.x / CS), cy = Math.floor(u.y / CS), a, b;
      for (a = cx - 1; a <= cx + 1; a++) for (b = cy - 1; b <= cy + 1; b++) { var L = G[a + ',' + b]; if (!L) continue;
        for (j = 0; j < L.length; j++) { var o = L[j]; if (o === u || o.uid < u.uid) continue; var ex = o.x - u.x, ey = o.y - u.y, e = Math.hypot(ex, ey);
          if (e < SEP) { if (e < 0.01) { ex = 1; ey = 0; e = 1; } var push = (SEP - e) / 2 / e; u.x -= ex * push; u.y -= ey * push; o.x += ex * push; o.y += ey * push; } } }
    }
    if (F.length && F[0].fade >= 1 || F.length > 40) this.foes = F.filter(function (o) { return !(o.state === 'dead' && o.fade >= 1); });
    // 도둑: 단도 던지기 — 사거리 안에서 가장 가까운 적에게 저절로 (걸으면서도 던진다. 서 있으면 던지는 동작을 보인다)
    this.atkCd -= dt * (D.time < this.buff.haste ? CFG.SHRINE.kinds.haste.v : 1) * (1 + this._spirit());   /* 헤이스트의 성소: 기본 공격이 빨리 돌아온다 (모든 캐릭터) */
    if (this.char === 'archer') this._arcAtk(); else if (this.cls === 'shadow') this._bladeAtk(); else if (this.atkCd <= 0 && near && !this.hide) {   /* 숨은 동안은 자동으로 던지지 않는다 */ var dl = this.sk.dagger; this.atkCd = Math.max(CFG.ATK.min, CFG.ATK.sec - CFG.ATK.lv * (this.lv - 1)) * SK.dagger.sec(dl) * (1 - this._pv('haste')) / (D.time < this.hasteUntil ? 1 + this.hasteV : 1);   /* 헤이스트: 던지는 속도 + */   // 던지는 간격: 처음엔 느리고(0.8초) 도둑 레벨이 오를수록 빨라진다(레벨마다 −0.016초, 0.4초까지 = 레벨 26) — 2026-11-19 사용자 요청
      var tx = near.x - h.x, ty = near.y - h.y, td = Math.hypot(tx, ty) || 1;
      D._faceVec(h, tx, ty, true); this.aimUntil = T + h.t.anim.atk.n / (R.tps * CFG.ATK.anim) + 0.05;   // 걷는 중에도 던지는 쪽으로 몸을 돌린다 (2026-11-19 사용자 지적: 등에서 단검이 나가는 것처럼 보였다)
      h.state = 'attack'; h.at = 0;
      var ms = this._dagger(near, SK.dagger.dmg(dl)), xl = this._lvOf('double'); this.glintT = T; this.glintA = Math.atan2(ty, tx);
      if (this.cls === 'trapper') { var BM = GROW.bomb; ms.dmg *= BM.mul; ms.arm = -2; ms.bomb = BM.r + BM.rLv * dl; ms.bv = CFG.ATK.shot * BM.speed; ms.life = CFG.ATK.life / BM.speed; this.atkCd *= BM.sec; }   // 트래퍼: 단검 대신 폭탄
      ms.main = true; if (xl) ms.extra = { n: (this._evo('double') ? SK.double.evo.n(xl) : SK.double.n(xl)) + (this._awk('double') ? 1 : 0), mul: SK.double.dmg(xl), bounce: this._evo('double') ? SK.double.evo.bounce : 0 }; if (this.clones && this.clones.length && this.cls === 'venom') this._cloneDo(function (c) { var cu = this._nearest(1, CFG.ATK.range, null)[0]; if (!cu) return; var cs = this._dagger(cu, SK.dagger.dmg(dl)); cs.cl = true; if (ms.extra) cs.extra = { n: ms.extra.n, mul: ms.extra.mul * c.k, bounce: ms.extra.bounce }; });   /* 분신도 제 둘레의 가장 가까운 적에게 */   // 더블 드로잉: 단검(동작)은 하나, 맞으면 피해가 여러 번 겹쳐 뜬다 (2026-11-19 사용자 요청 — 붉은보석의 타격 수)
      D._play(h.act.snd, 0.3); }
    this._growStep(dt, G, near);
    // 발사체: 도둑의 단도는 겨눈 적을 따라가고(적이 쓰러지면 곧게), 적의 것은 곧게 날아와 피할 수 있다
    for (i = 0; i < this.shots.length; i++) { var s = this.shots[i];
      if (s.tgt && s.tgt.state !== 'dead') { var qx = s.tgt.x - s.x, qy = s.tgt.y - s.tgt.headY * 0.5 - s.y, qd = Math.hypot(qx, qy) || 1; var sv2 = s.bv || CFG.ATK.shot; s.vx = qx / qd * sv2; s.vy = qy / qd * sv2;
        if (qd <= sv2 * dt + 8) { if (s.slw && !s.tgt.boss) s.tgt.slowUntil = this.D.time + s.slw; if (s.lm) this._lmStick(s.tgt); if (s.bomb) this._bombHit(s, s.tgt); if (s.spl) this._dagMark(s.tgt, s.spl); this._hitFoe(s.tgt, s.dmg * (s.dg ? this._onDagger(s.tgt) : 1), s.arm, 0, s.cb); if (s.harp) this._harpPierce(s, s.tgt); if ((s.main || s.cl) && !s.bomb) this._dagPierce(s, s.tgt); this._extra(s, s.tgt); if (s.spl) this._dagMark(s.tgt, s.spl);
          if (s.main) this._pickDrop(s.tgt.x, s.tgt.y);
          if (s.main && this._awk('dagger')) { var pt = s.tgt, po = null, pd = 70; for (j = 0; j < F.length; j++) { var pf = F[j]; if (pf === pt || pf.state === 'dead') continue; var pq = Math.hypot(pf.x - pt.x, pf.y - pt.y); if (pq < pd) { pd = pq; po = pf; } } if (po) this._hitFoe(po, s.dmg * 0.6 * this._onDagger(po), s.arm); }   // 관통 단검(각성)
          s.dead = true; continue; } }
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (!s.foe && !(s.tgt && s.tgt.state !== 'dead')) { var gx = Math.floor(s.x / CS), gy = Math.floor((s.y + 16) / CS), ga, gb, gj, got = null;   // 겨눈 적이 없는 단검(다팅 피버·적이 먼저 쓰러진 단검): 처음 닿는 적을 맞힌다
        for (ga = gx - 1; ga <= gx + 1 && !got; ga++) for (gb = gy - 1; gb <= gy + 1 && !got; gb++) { var GL = G[ga + ',' + gb]; if (GL) for (gj = 0; gj < GL.length; gj++) if (GL[gj].state !== 'dead' && !(s.vol && (s.vol.hit[GL[gj].uid] || Math.hypot(GL[gj].x - s.x0, GL[gj].y - s.y0) > CFG.ATK.range + 12)) && Math.hypot(GL[gj].x - s.x, GL[gj].y - GL[gj].headY * 0.5 - s.y) < (s.vol ? Math.max(15, Math.hypot(s.x - s.x0, s.y - s.y0) * s.wk) : 15)) { got = GL[gj]; break; } }   // 흩뿌리기 단검(vol): 이미 맞은 적은 건너뛰고, 멀어질수록 단검 사이가 벌어지는 만큼 폭을 넓혀 부채꼴 안을 빈틈없이
        if (got && s.vol) { if (s.vol.left > 0) { s.vol.left--; s.vol.hit[got.uid] = 1; this._hitFoe(got, s.dmg * (1 - (1 - s.far) * Math.min(1, Math.hypot(got.x - s.x0, got.y - s.y0) / CFG.ATK.range)) * this._onDagger(got), s.arm); this.bursts.push({ x: got.x, y: got.y - got.headY * 0.5, t0: T, a: Math.atan2(s.vy, s.vx), k: 'p', life: 0.2 }); if (s.spl) this._dagMark(got, s.spl); } else { s.dead = true; continue; } }   // 꿰뚫고 계속 난다 — 먼 적일수록 약하게(far), 한 번에 n명까지
        else if (got) { if (s.slw && !got.boss) got.slowUntil = this.D.time + s.slw; if (s.lm) this._lmStick(got); if (s.bomb) this._bombHit(s, got); if (s.spl) this._dagMark(got, s.spl); this._hitFoe(got, s.dmg * (s.dg ? this._onDagger(got) : 1), s.arm, 0, s.cb); if (s.harp) this._harpPierce(s, got); if ((s.main || s.cl) && !s.bomb) this._dagPierce(s, got); this._extra(s, got); if (s.spl) this._dagMark(got, s.spl); s.dead = true; continue; } }
      if (s.mg === 'orb') { var oa = Math.atan2(s.vy, s.vx), ta = Math.atan2(h.y - h.headY * 0.5 - s.y, h.x - s.x), od = Math.atan2(Math.sin(ta - oa), Math.cos(ta - oa)), ot = CFG.MAGIC.orb.turn * dt; oa += Math.max(-ot, Math.min(ot, od)); s.vx = Math.cos(oa) * CFG.MAGIC.orb.speed; s.vy = Math.sin(oa) * CFG.MAGIC.orb.speed; }   // 따라오는 구체: 천천히 방향을 튼다 (끝까지 따라오지는 못한다)
      if (s.foe && !(s.armAt > T) && !((s.bk || s.bfx) && this._bossShelter()) && !(T < this.stealthUntil && this._evo('shadow')) /* 437번(2026-11-27 사용자 "그림자 동화 지속시간에 투사체도 회피되게"): 무사의 그림자 동화로 숨어 있는 동안 적의 탄(화살·마법탄·보스 탄)은 몸을 지나간다. 탄 아닌 것(근접·폭발·보스의 낙뢰·지진·곤충 등)은 그대로 */ && Math.hypot(h.x - s.x, h.y - h.headY * 0.5 - s.y) < (s.mg === 'orb' ? 17 : 13)) { if (this.bossF) this.bossF.src = s.pat || 'shot'; if (s.arm >= 0) this._fx(s.x, s.y, s.arm); var hp0 = h.hp; this._hitHero(s.dmg, s.src); if (s.mg === 'frost' && h.hp < hp0) { this.chillUntil = T + CFG.MAGIC.frost.sec; this._text(h.x, h.y - h.headY - 30, '감속', '#9fd8ff'); } s.dead = true; }
      else if (T - s.t0 > s.life) s.dead = true; }
    this.shots = this.shots.filter(function (s) { return !s.dead; });
    this.effects = this.effects.filter(function (e) { return (T - e.t0) * 15 < e.f.length; });
    this._healShow(); this.texts = this.texts.filter(function (e) { return T - e.t0 < (e.life || 0.7); });
    this.nums = this.nums.filter(function (e) { return T - e.t0 < NUM[e.k].life; });
    this.slashes = this.slashes.filter(function (e) { return T - e.t0 < 0.3; }); this.arcs = this.arcs.filter(function (e) { return T - e.t0 < CFG.BLADE.arcLife; }); this.ghosts = this.ghosts.filter(function (e) { return T < e.until; }); this.puffs = this.puffs.filter(function (e) { return T - e.t0 < 0.45; }); if (this.puffs.length > 40) this.puffs.splice(0, this.puffs.length - 40);
    this.bursts = this.bursts.filter(function (e) { return T - e.t0 < e.life; }); if (this.bursts.length > 120) this.bursts.splice(0, this.bursts.length - 120);
    // 카메라: 도둑을 부드럽게 따라간다 (끊기지 않을 만큼만 — 늦으면 멀미가 난다)
    if (this.bossF && !this.zrun) this._bossClamp(); var k = Math.min(1, dt * 12), ct = this.bossF ? this.bossF.c : h; if (!this.zrun) { this.cam.x += (ct.x - this.cam.x) * k; this.cam.y += (ct.y - this.cam.y) * k; }   /* 보스전: 화면이 멈추고 주인공은 그 안에 갇힌다 */   /* 처형으로 화면을 가로지르는 동안은 화면을 세워 둔다 (제자리로 돌아온다) */
  };

  /* ───────── 그리기 ───────── */
  P.draw = function () {
    var D = this.D, ctx = D.ctx, W = D.W, H = D.H, Z = CFG.ZOOM, i;
    ctx.setTransform(D.rs, 0, 0, D.rs, 0, 0); ctx.imageSmoothingEnabled = !!D.look || Z !== 1; if (ctx.imageSmoothingEnabled) ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#0b0d12'; ctx.fillRect(0, 0, W, H);
    if (!this.ready()) { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 15px MWFont,sans-serif'; ctx.fillStyle = '#ffe9b0'; ctx.fillText('서바이벌 준비 중…', W / 2, H / 2); ctx.textAlign = 'left'; return; }
    var hx = W / 2, hy = Math.round(H * CFG.HERO_Y), vw = W / Z, vh = H / Z;          // 화면에서 도둑이 서는 자리, 전장 좌표로 본 화면 크기
    var ox = Math.round(this.cam.x - hx / Z), oy = Math.round(this.cam.y - hy / Z);   // 화면 왼쪽 위 = 전장의 어디
    if (D.time < (this.shakeUntil || 0)) { var shk = (this.shakeUntil - D.time) / this.shakeLen * this.shakeAmp; ox += Math.round(Math.sin(D.time * 95) * shk); oy += Math.round(Math.cos(D.time * 81) * shk); }   /* 화면 흔들림 (천지파열무의 마지막 폭발) */
    ctx.save(); ctx.scale(Z, Z); ctx.translate(-ox, -oy);
    var gx0 = Math.floor(ox / GW) * GW, gy0 = Math.floor(oy / GH) * GH, gx, gy;
    for (gx = gx0; gx < ox + vw; gx += GW) for (gy = gy0; gy < oy + vh; gy += GH) ctx.drawImage(D.ground, gx, gy);
    var BG = this.bossF && D.assets.img[BOSS_BG_KEY]; if (BG && BG.complete && BG.naturalWidth) { var bga = Math.min(1, (D.time - this.bossF.warn0) / 1.4); ctx.globalAlpha = bga; for (gx = gx0; gx < ox + vw; gx += GW) for (gy = gy0; gy < oy + vh; gy += GH) ctx.drawImage(BG, gx, gy); ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(8,4,10,' + (0.2 * bga).toFixed(3) + ')'; ctx.fillRect(ox, oy, vw + 2, vh + 2); }   /* 보스전의 바닥 (README 423, 2026-11-27 사용자 "보스전 맵의 맵 바닥을 더 칙칙한 맵으로"): 디펜스 '매우 어려움' 테마의 검붉은 황무지 조각(원작 지도에서 떠 온 것)으로 — WARNING 동안 서서히 바뀌고, 그 위를 조금 더 어둡게 */
    var L = this.foes.filter(function (u) { return u.x > ox - 80 && u.x < ox + vw + 80 && u.y > oy - 40 && u.y < oy + vh + 120; }).sort(function (a, b) { return a.y - b.y; });
    this._drawGround(); if (this.bossF) this._bossGround(); if (this.char === 'archer') this._arcDrawGround();
    var h = this.hero, hd = false;
    /* 600번: 적의 그림자를 한 경로에 모아 한 번에 칠한다(마리마다 채우기 한 번 → 전부 한 번). 우두머리(확대)·쓰러지는 중·반투명은 제 차례에 따로 */
    if (!D.look) { ctx.fillStyle = 'rgba(0,0,0,.32)'; ctx.beginPath(); for (i = 0; i < L.length; i++) { var su = L[i]; if (su.boss || su.state === 'dead' || su.ghostA != null) { su._shB = 0; continue; } su._shB = 1; var ssw = D._shadowW(su), sx0 = Math.round(su.x), sy0 = Math.round(su.y) + 2; ctx.moveTo(sx0 + ssw, sy0); ctx.ellipse(sx0, sy0, ssw, ssw * 0.4, 0, 0, 6.3); } ctx.fill(); } else for (i = 0; i < L.length; i++) L[i]._shB = 0;
    for (i = 0; i < L.length; i++) { if (!hd && L[i].y > h.y) { hd = true; this._drawHero(); } if (L[i].boss) { var bu = L[i], bs = bu.bf ? 1 : bu.mini ? CFG.MINI.scale : CFG.BOSS.scale; bu.dscale = bs; ctx.save(); ctx.translate(bu.x, bu.y); ctx.scale(bs, bs); ctx.translate(-bu.x, -bu.y); D._drawUnit(bu); this._bossStar(bu, bs); ctx.restore(); this._meltMark(bu); } else { D._drawUnit(L[i]); this._meltMark(L[i]); } }
    if (!hd) this._drawHero(); if (this.bossF) this._bossOver();
    if (this.lbombs.length) { var lmd = D.data.fx.arms[SK.lmark.arm], lmf = lmd && (lmd.fly.length ? lmd.fly : lmd.hit);   // 랜드 마커: 적 몸에 붙은 폭탄 (원작 폭발 함정 그림을 작게) — 터지기 0.5초 전부터 빠르게 깜빡
      for (i = 0; i < this.lbombs.length; i++) { var lbb = this.lbombs[i], lbu = lbb.u, lbl = lbb.at - D.time, bx = lbu.x + ((i * 7) % 11 - 5), by = lbu.y - (lbu.headY || 40) * (lbu.bf ? 0.45 : 0.5) + ((i * 5) % 9 - 4); if (lbl < 0.5 && Math.floor(D.time * 14) % 2) continue;
        if (lmf && lmf.length) { ctx.save(); ctx.translate(bx, by); var lsz = lbu.bf ? 1.1 : 0.7; ctx.scale(lsz, lsz); ctx.translate(-bx, -by); D._fxFrame(lmf[0], bx, by, false); ctx.restore(); } } }
    for (i = 0; i < this.ants.length; i++) { var an2 = this.ants[i], au2 = an2.u, sc2 = ULT.trapper.scale, left2 = an2.at - D.time, bl = left2 < 0.8 ? Math.floor(D.time * 16) % 2 : 0;   // 폭탄 개미: 작게(적 개미와 구별 — 발밑 노란 고리), 터지기 0.8초 전부터 붉게 깜빡인다
      ctx.strokeStyle = bl ? 'rgba(255,90,50,.95)' : 'rgba(255,214,110,.85)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(au2.x, au2.y, 9, 4.5, 0, 0, 6.2832); ctx.stroke();
      ctx.save(); ctx.translate(au2.x, au2.y); ctx.scale(sc2, sc2); ctx.translate(-au2.x, -au2.y); D._drawUnit(au2); ctx.restore();
      if (bl) { ctx.fillStyle = 'rgba(255,80,40,.55)'; ctx.beginPath(); ctx.arc(au2.x, au2.y - 7, 6, 0, 6.2832); ctx.fill(); } }
    for (i = 0; i < this.lobs.length; i++) { var lb = this.lobs[i], lk = (D.time - lb.t0) / lb.dur; if (lk < 0) continue; lk = Math.min(1, lk); var lx = lb.x0 + (lb.x1 - lb.x0) * lk, ly = lb.y0 + (lb.y1 - lb.y0) * lk, lh = lb.flat ? 0 : Math.sin(lk * 3.1416) * 46;   // 폭탄 다발: 포물선으로 나는 검은 공 + 떨어질 자리의 옅은 주황 점
      ctx.fillStyle = 'rgba(255,150,60,' + (0.18 + 0.25 * lk).toFixed(2) + ')'; ctx.beginPath(); ctx.ellipse(lb.x1, lb.y1, 7, 3.5, 0, 0, 6.2832); ctx.fill();
      if (lb.ball) { ctx.fillStyle = 'rgba(0,0,0,' + (0.18 + 0.2 * (1 - lh / 46)).toFixed(3) + ')'; ctx.beginPath(); ctx.ellipse(lx, ly + (lb.flat ? 12 : 0), 4 + 2 * (1 - lh / 46), 2 + (1 - lh / 46), 0, 0, 6.2832); ctx.fill();   /* 대포 (함정 포탑): 쇠공 — 땅 그림자는 떨어질수록 짙고 커진다, 공은 왼쪽 위에서 빛을 받는 명암 */
        var bgr = ctx.createRadialGradient(lx - 1.8, ly - lh - 1.8, 0.4, lx, ly - lh, 5.2); bgr.addColorStop(0, '#c9ccd4'); bgr.addColorStop(0.3, '#5c606b'); bgr.addColorStop(0.75, '#25272e'); bgr.addColorStop(1, '#0d0e12'); ctx.fillStyle = bgr; ctx.beginPath(); ctx.arc(lx, ly - lh, 5.2, 0, 6.2832); ctx.fill(); continue; }
      ctx.fillStyle = '#1b1d26'; ctx.strokeStyle = '#8a8f9f'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(lx, ly - lh, 4.5, 0, 6.2832); ctx.fill(); ctx.stroke(); ctx.fillStyle = Math.floor(D.time * 20) % 2 ? '#fff3a0' : '#ff9a3a'; ctx.fillRect(lx + 2, ly - lh - 7, 2.5, 2.5); }
    for (i = 0; i < this.shots.length; i++) { var s = this.shots[i], fl = s.def && !s.def.dir && s.def.fly; if (s.bk) { this._bossShot(s); continue; }
      if (s.harp) { var hd2 = D.data.fx.arms[s.arm], ha = Math.atan2(s.vx, -s.vy) * 57.2958; if (ha < 0) ha += 360; var heast = ha < 180, htt = heast ? ha : 360 - ha;   // 작살 (함정 포탑): 원작 창 던지기의 방향별 그림 — 서쪽을 보는 그림이라 동쪽이면 뒤집는다 (render/worldview.js 와 같은 셈)
        if (hd2 && hd2.fly.length) { ctx.save(); if (heast) { ctx.translate(s.x, 0); ctx.scale(-1, 1); ctx.translate(-s.x, 0); } D._fxFrame(hd2.fly[Math.min(hd2.fly.length - 1, Math.round(htt / 180 * (hd2.fly.length - 1)))], s.x, s.y, true); ctx.restore(); } continue; }   /* 검은 바탕의 빛줄기 그림이라 더해서 그린다 */
      if (s.fb === 'wind') { var wa3 = Math.atan2(s.vy, s.vx), wq3, wt3 = D.time * 9 + s.t0 * 5;   // 장풍: 날아가는 쪽으로 볼록한 흰 바람결 셋 + 가운데 옅은 빛 — 화염구와 색·모양으로 구별
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(wa3); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        var wg3 = ctx.createRadialGradient(0, 0, 0, 0, 0, 15); wg3.addColorStop(0, 'rgba(225,245,255,.85)'); wg3.addColorStop(0.45, 'rgba(130,200,255,.4)'); wg3.addColorStop(1, 'rgba(90,160,255,0)'); ctx.fillStyle = wg3; ctx.beginPath(); ctx.arc(0, 0, 15, 0, 6.2832); ctx.fill();
        for (wq3 = 0; wq3 < 3; wq3++) { var wo3 = -wq3 * 7 + Math.sin(wt3 + wq3 * 2) * 1.5, wr4 = 11 - wq3 * 2.4; ctx.strokeStyle = 'rgba(' + (wq3 ? '150,210,255,' : '240,250,255,') + (0.95 - wq3 * 0.28).toFixed(2) + ')'; ctx.lineWidth = 3 - wq3 * 0.7; ctx.beginPath(); ctx.arc(wo3 - wr4 * 0.55, 0, wr4, -1.05, 1.05); ctx.stroke(); }
        ctx.restore(); continue; }
      if (s.fb) { var fa = Math.atan2(s.vy, s.vx), fux = Math.cos(fa), fuy = Math.sin(fa), fpu = 0.85 + 0.15 * Math.sin(D.time * 30 + s.t0 * 7), fq;   // 화염 포격의 화염구: 맞는 크기(13)만 한 불덩이 — 뒤로 흔들리는 불꼬리, 주황 빛무리, 노란 핵 (플레임 윈드 그림은 판정보다 훨씬 커서 틈이 안 보였다)
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (fq = 4; fq >= 1; fq--) { var fw2 = Math.sin(D.time * 22 + fq * 1.7 + s.t0 * 5) * 2.2, fr3 = 7.5 - fq * 1.3; ctx.fillStyle = 'rgba(255,' + (150 - fq * 22) + ',30,' + (0.5 - fq * 0.09).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(s.x - fux * fq * 6 - fuy * fw2, s.y - fuy * fq * 6 + fux * fw2, fr3, 0, 6.2832); ctx.fill(); }
        var fg2 = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, 15); fg2.addColorStop(0, 'rgba(255,230,150,' + (0.95 * fpu).toFixed(2) + ')'); fg2.addColorStop(0.4, 'rgba(255,130,30,.6)'); fg2.addColorStop(1, 'rgba(255,60,10,0)'); ctx.fillStyle = fg2; ctx.beginPath(); ctx.arc(s.x, s.y, 15, 0, 6.2832); ctx.fill(); ctx.restore();
        ctx.fillStyle = '#fff6d0'; ctx.beginPath(); ctx.arc(s.x + fux * 1.5, s.y + fuy * 1.5, 3.6, 0, 6.2832); ctx.fill(); continue; }
      if (s.spl) { var sg = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, 9), sc = s.spl === 'toxdag' ? '90,230,70' : '150,70,255'; sg.addColorStop(0, 'rgba(' + sc + ',.95)'); sg.addColorStop(1, 'rgba(' + sc + ',0)'); ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(s.x, s.y, 9, 0, 6.2832); ctx.fill(); }   // 트래퍼의 독·폭발 단검
      if (s.foe) { var gR = s.mg === 'orb' ? 18 : s.mg ? 13 : 11, gC = s.mg === 'frost' ? ['150,220,255', '90,170,255', '60,120,255'] : s.mg === 'orb' ? ['230,150,255', '170,70,255', '110,30,220'] : s.mg === 'fan' ? ['255,200,90', '255,130,40', '255,80,20'] : ['255,90,60', '255,60,40', '255,40,30'], gl = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, gR); gl.addColorStop(0, 'rgba(' + gC[0] + ',.9)'); gl.addColorStop(0.45, 'rgba(' + gC[1] + ',.4)'); gl.addColorStop(1, 'rgba(' + gC[2] + ',0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(s.x, s.y, gR, 0, 6.2832); ctx.fill(); if (s.mg === 'orb') { ctx.fillStyle = '#f4dcff'; ctx.beginPath(); ctx.arc(s.x, s.y, 4, 0, 6.2832); ctx.fill(); } }   // 적 투사체: 붉은 빛무리 (원본 이펙트가 작아 눈에 안 띄었다)
      if (s.bomb || s.spl) { var bh = Math.sin(Math.min(1, (D.time - s.t0) / 0.3) * 3.1416) * 10; ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(s.x, s.y + 12, 4, 2, 0, 0, 6.2832); ctx.fill(); ctx.fillStyle = s.spl === 'toxdag' ? '#1f5a1a' : s.spl ? '#2a1050' : '#1b1d26'; ctx.strokeStyle = s.spl === 'toxdag' ? '#8be07a' : s.spl ? '#b98aff' : '#8a8f9f'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(s.x, s.y - bh, 4.5, 0, 6.2832); ctx.fill(); ctx.stroke(); ctx.fillStyle = Math.floor(D.time * 20) % 2 ? '#fff3a0' : '#ff9a3a'; ctx.fillRect(s.x + 2, s.y - bh - 7, 2.5, 2.5); }   // 트래퍼의 폭탄: 검은 공 + 깜빡이는 심지 (살짝 떠서 난다)
      else if (fl && fl.length) D._fxFrame(fl[Math.floor((D.time - s.t0) * 15) % fl.length], s.x, s.y, true);
      else { var sa = Math.atan2(s.vy, s.vx), ux = Math.cos(sa), uy = Math.sin(sa); ctx.lineCap = 'round';
        if (s.foe) { ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(s.x - ux * 7, s.y - uy * 7); ctx.lineTo(s.x + ux * 7, s.y + uy * 7); ctx.stroke(); ctx.strokeStyle = '#ff9a8a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(s.x - ux * 7, s.y - uy * 7); ctx.lineTo(s.x + ux * 7, s.y + uy * 7); ctx.stroke(); }
        else {   // 도둑의 단검 (붉은보석 영상처럼): 거의 안 보일 만큼 가늘고 빠르다 — 뒤로 끊어진 옅은 자국, 앞에 짧고 밝은 날
          ctx.strokeStyle = 'rgba(40,30,20,.45)'; ctx.lineWidth = 1; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(s.x - ux * 46, s.y - uy * 46); ctx.lineTo(s.x - ux * 6, s.y - uy * 6); ctx.stroke(); ctx.setLineDash([]);
          ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(s.x - ux * 6, s.y - uy * 6); ctx.lineTo(s.x + ux * 6, s.y + uy * 6); ctx.stroke();
          if (s.cz) { ctx.strokeStyle = 'rgba(140,220,255,.55)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(s.x - ux * 16, s.y - uy * 16); ctx.lineTo(s.x + ux * 6, s.y + uy * 6); ctx.stroke(); }   // 크레이지 샷의 단검: 옅은 푸른 꼬리 (환영이 던진 것)
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(s.x - ux * 6, s.y - uy * 6); ctx.lineTo(s.x + ux * 6, s.y + uy * 6); ctx.stroke(); } } }
    this._drawArcs(); if (this.char === 'archer') this._arcDraw();
    for (i = 0; i < this.puffs.length; i++) { var pf = this.puffs[i], pk = (D.time - pf.t0) / 0.45; ctx.save(); ctx.translate(pf.x, pf.y - 6); ctx.scale(1, 0.6); var pg = ctx.createRadialGradient(0, 0, 0, 0, 0, pf.r * (0.6 + 0.4 * pk)); pg.addColorStop(0, 'rgba(90,220,70,' + (0.5 * (1 - pk)).toFixed(3) + ')'); pg.addColorStop(1, 'rgba(60,180,40,0)'); ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(0, 0, pf.r * (0.6 + 0.4 * pk), 0, 6.2832); ctx.fill(); ctx.restore(); }   // 독 묻힌 단도의 독 튐
    for (i = 0; i < this.slashes.length; i++) { var sl2 = this.slashes[i], sk2 = 1 - (D.time - sl2.t0) / 0.3; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';   // 처형의 칼자국
      ctx.strokeStyle = 'rgba(150,90,255,' + (0.8 * sk2).toFixed(3) + ')'; ctx.lineWidth = 7 * sk2 + 1; ctx.beginPath(); ctx.moveTo(sl2.x0, sl2.y0); ctx.lineTo(sl2.x1, sl2.y1); ctx.stroke(); ctx.strokeStyle = 'rgba(240,230,255,' + sk2.toFixed(3) + ')'; ctx.lineWidth = 2 * sk2 + 0.5; ctx.beginPath(); ctx.moveTo(sl2.x0, sl2.y0); ctx.lineTo(sl2.x1, sl2.y1); ctx.stroke(); ctx.restore(); }
    // 단검이 맞은 자리의 섬광 (붉은보석 도둑 영상을 보고 — 이 게임에서 그린 것): 보통 = 흰 별 모양 빛살, 치명타·더블 = 검보라 가시 덩어리 + 흰 속, 쓰러진 자리 = 노란 반짝임
    var spikes = function (b, k, n, r0, r1, wid) { ctx.beginPath(); for (var j = 0; j < n; j++) { var a = b.a + j * 6.283 / n + (j % 2) * 0.25, l = (r0 + r1 * k) * (j % 2 ? 0.62 : 1), w = wid * (1 - k) + 0.6; ctx.moveTo(b.x + Math.cos(a) * l, b.y + Math.sin(a) * l); ctx.lineTo(b.x + Math.cos(a + 1.57) * w, b.y + Math.sin(a + 1.57) * w); ctx.lineTo(b.x - Math.cos(a + 1.57) * w, b.y - Math.sin(a + 1.57) * w); ctx.closePath(); } ctx.fill(); };   /* 600번: 가시마다 채우던 것을 한 경로에 모아 한 번에 (모양은 같다 — 가운데 겹친 곳만 덧칠이 안 된다) */
    for (i = 0; i < this.bursts.length; i++) { var bu2 = this.bursts[i], bk = Math.max(0, Math.min(1, (D.time - bu2.t0) / bu2.life)); ctx.save(); if (bu2.sc) { ctx.translate(bu2.x, bu2.y); ctx.scale(bu2.sc, bu2.sc); ctx.translate(-bu2.x, -bu2.y); }
      if (bu2.k === 'w') { var wr = bu2.r * (0.45 + 0.75 * bk), wj; ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.translate(bu2.x, bu2.y); ctx.rotate(bu2.a); ctx.globalAlpha = 1 - bk * bk;   /* 눈꽃 섬광: 여섯 갈래 흰·푸른 결정 + 흩날리는 알갱이 (설화난영참) */
        for (wj = 0; wj < 6; wj++) { ctx.rotate(1.0472); ctx.strokeStyle = 'rgba(160,215,255,.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(wr, 0); ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(wr, 0); ctx.moveTo(wr * 0.55, 0); ctx.lineTo(wr * 0.78, wr * 0.2); ctx.moveTo(wr * 0.55, 0); ctx.lineTo(wr * 0.78, -wr * 0.2); ctx.stroke(); ctx.fillStyle = '#eaf6ff'; ctx.fillRect(wr * (1.05 + 0.5 * bk) - 1, (wj % 2 ? 5 : -5) - 1, 2, 2); } }
      else if (bu2.k === 'e') { var ec = bu2.c || '255,190,90', ej; ctx.fillStyle = 'rgba(40,36,34,' + (0.35 * (1 - bk)).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(bu2.x, bu2.y - 10 * bk, 6 + 9 * bk, 0, 6.2832); ctx.fill();   /* 연기 한 덩이가 떠오르고 */
        ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(' + ec + ',' + (1 - bk).toFixed(3) + ')'; for (ej = 0; ej < 9; ej++) { var ea = bu2.a + ej * 0.698, ed = bu2.r * (0.25 + 0.85 * bk) * (0.7 + (ej % 3) * 0.2); ctx.fillRect(bu2.x + Math.cos(ea) * ed - 1, bu2.y + Math.sin(ea) * ed * 0.62 - 14 * Math.sin(bk * 3.1416) - 1, 2.5, 2.5); } }   /* 불티 아홉 개가 포물선으로 튄다 */
      else if (bu2.k === 'h') { var hq = 1 - bk, hr = bu2.r * (0.35 + 0.65 * Math.sqrt(bk)), hy = bu2.y - 14, hj, hw = bu2.r * 0.5 * hq + 3, hh = bu2.r * 3; ctx.globalCompositeOperation = 'lighter';   /* 성스러운 빛의 터짐(디코이, 489번): 위로 솟는 빛기둥 + 짧은 빛살 + 흰 핵 — 몸 크기 안에서 터진다 */
        var hg = ctx.createLinearGradient(0, hy - hh, 0, hy + 14); hg.addColorStop(0, 'rgba(255,240,170,0)'); hg.addColorStop(1, 'rgba(255,250,220,' + (0.85 * hq).toFixed(3) + ')'); ctx.fillStyle = hg; ctx.fillRect(bu2.x - hw / 2, hy - hh, hw, hh + 14);
        ctx.strokeStyle = 'rgba(255,245,200,' + (0.9 * hq).toFixed(3) + ')'; ctx.lineWidth = 2; ctx.beginPath(); for (hj = 0; hj < 10; hj++) { var ha = bu2.a + hj * 0.6283, h0 = hr * 0.5, h1 = hr * (1 + 0.5 * bk); ctx.moveTo(bu2.x + Math.cos(ha) * h0, hy + Math.sin(ha) * h0 * 0.8); ctx.lineTo(bu2.x + Math.cos(ha) * h1, hy + Math.sin(ha) * h1 * 0.8); } ctx.stroke();
        var hc = ctx.createRadialGradient(bu2.x, hy, 0, bu2.x, hy, hr); hc.addColorStop(0, 'rgba(255,255,255,' + hq.toFixed(3) + ')'); hc.addColorStop(0.45, 'rgba(255,240,170,' + (0.7 * hq).toFixed(3) + ')'); hc.addColorStop(1, 'rgba(255,215,90,0)'); ctx.fillStyle = hc; ctx.beginPath(); ctx.arc(bu2.x, hy, hr, 0, 6.2832); ctx.fill(); }
      else if (bu2.k === 'b') { var br = bu2.r * (0.4 + 0.6 * Math.sqrt(bk)); ctx.globalCompositeOperation = 'lighter'; ctx.translate(bu2.x, bu2.y); ctx.scale(1, 0.62); var bg = ctx.createRadialGradient(0, 0, 0, 0, 0, br); var bc = bu2.c || ['255,240,180', '255,150,50', '255,80,20']; bg.addColorStop(0, 'rgba(' + bc[0] + ',' + (0.9 * (1 - bk)).toFixed(3) + ')'); bg.addColorStop(0.5, 'rgba(' + bc[1] + ',' + (0.6 * (1 - bk)).toFixed(3) + ')'); bg.addColorStop(1, 'rgba(' + bc[2] + ',0)'); ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(0, 0, br, 0, 6.2832); ctx.fill(); if (!bu2.nr) { ctx.strokeStyle = 'rgba(255,200,120,' + (0.7 * (1 - bk)).toFixed(3) + ')'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, br, 0, 6.2832); ctx.stroke(); } }   /* nr = 테두리 선 없이 불빛만 (천지파열무의 충격파) */   // 폭탄의 터짐: 범위만큼 퍼지는 주황 불빛
      else if (bu2.k === 'k') { var kr = bu2.r * (0.35 + 0.65 * Math.sqrt(bk)); ctx.translate(bu2.x, bu2.y); ctx.scale(1, 0.62); var kg = ctx.createRadialGradient(0, 0, kr * 0.15, 0, 0, kr); kg.addColorStop(0, 'rgba(20,0,40,' + (0.85 * (1 - bk)).toFixed(3) + ')'); kg.addColorStop(0.7, 'rgba(90,30,170,' + (0.55 * (1 - bk)).toFixed(3) + ')'); kg.addColorStop(1, 'rgba(170,90,255,0)'); ctx.fillStyle = kg; ctx.beginPath(); ctx.arc(0, 0, kr, 0, 6.2832); ctx.fill(); ctx.strokeStyle = 'rgba(200,140,255,' + (0.9 * (1 - bk)).toFixed(3) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, kr, 0, 6.2832); ctx.stroke(); }   // 암흑 단도의 폭발: 검보라 원이 퍼진다
      else if (bu2.k === 'p') { ctx.globalCompositeOperation = 'lighter'; ctx.translate(bu2.x, bu2.y); ctx.rotate(bu2.a); var pl = 10 + 26 * bk; ctx.globalAlpha = 1 - bk; ctx.strokeStyle = '#bfe4ff'; ctx.lineWidth = 3 * (1 - bk) + 0.5; ctx.beginPath(); ctx.moveTo(-pl * 0.35, 0); ctx.lineTo(pl, 0); ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-pl * 0.35, 0); ctx.lineTo(pl, 0); ctx.moveTo(0, -5 * (1 - bk)); ctx.lineTo(0, 5 * (1 - bk)); ctx.stroke(); }   // 단도 흩뿌리기: 꿰뚫고 지나간 방향의 푸른 흰 빛줄기 (다팅 피버의 둥근 큰 별과 구별)
      else if (bu2.k === 'g') { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = '#ffe24a'; for (var gj = 0; gj < 7; gj++) { var ga2 = bu2.a + gj * 0.9, gr = 4 + 16 * bk * (0.6 + (gj % 3) * 0.25); ctx.globalAlpha = (1 - bk) * (0.6 + 0.4 * Math.sin(D.time * 40 + gj)); ctx.fillRect(bu2.x + Math.cos(ga2) * gr - 1, bu2.y + Math.sin(ga2) * gr * 0.6 - 10 * bk - 1, 2, 2); } }
      else if (bu2.k === 'n') { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 1 - bk * bk; spikes(bu2, bk, 8, 8, 20, 2.6); ctx.beginPath(); ctx.arc(bu2.x, bu2.y, 5 * (1 - bk) + 1, 0, 6.3); ctx.fill(); }
      else { var red = bu2.k === 'r', big = bu2.k === 'd' ? 1.35 : red ? 1.3 : 1; ctx.globalAlpha = 1 - bk * bk * bk; ctx.fillStyle = red ? '#3a0806' : '#1a0a3a'; spikes(bu2, bk, 14, 10 * big, 16 * big, 3.4);   /* 'r' = 붉은 가시 폭발 (천지파열무의 마지막 피해 — 치명타의 검보라 폭발과 같은 모양, 붉게) */ ctx.beginPath(); ctx.arc(bu2.x, bu2.y, (9 + 5 * bk) * big, 0, 6.3); ctx.fill();
        ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = red ? 'rgba(255,70,25,.95)' : 'rgba(120,90,255,.9)'; ctx.globalAlpha = (1 - bk) * 0.9; spikes(bu2, bk, 7, 6 * big, 22 * big, 1.6); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(bu2.x, bu2.y, 4 * (1 - bk) * big + 0.5, 0, 6.3); ctx.fill(); }
      ctx.restore(); }
    ctx.globalAlpha = 1;
    for (i = 0; i < this.effects.length; i++) { var e = this.effects[i]; if (e.sc) { ctx.save(); ctx.translate(e.x, e.y); ctx.scale(e.sc, e.sc); ctx.globalAlpha = e.al || 1; D._fxFrame(e.f[Math.floor((D.time - e.t0) * 15)], 0, 0, e.add); ctx.restore(); } else D._fxFrame(e.f[Math.floor((D.time - e.t0) * 15)], e.x, e.y, e.add); }   /* sc·al = 작게·옅게 (마법 포격의 폭발 — 여럿이 겹쳐도 전장을 덮지 않게) */
    this._drawNums();
    ctx.font = 'bold 14px MWFont,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (i = 0; i < this.texts.length; i++) { var tx = this.texts[i], tk = (D.time - tx.t0) / (tx.life || 0.7); ctx.globalAlpha = 1 - tk * tk; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(tx.s, tx.x, tx.y - tk * 20); ctx.fillStyle = tx.col || '#ffd23e'; ctx.fillText(tx.s, tx.x, tx.y - tk * 20); }
    ctx.textAlign = 'left'; ctx.globalAlpha = 1;
    if (h.state !== 'dead') D._drawHpBar(h, Math.round(h.x), Math.round(h.y));   /* 492번(사용자 "투사체들이 많으면 내 체력이 안 보임 — 체력이 제일 우선으로 보이게"): 주인공 체력 줄을 탄·이펙트·숫자를 다 그린 뒤 맨 위에 한 번 더 */
    ctx.restore(); ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = !!D.look;
    // 맞으면 화면 가장자리가 붉어진다. 체력 30% 이하면 옅게 남는다
    var ht = 1 - (D.time - this.hurtT) / CFG.HURT.flash, low = h.hp > 0 && h.hp <= h.maxHp * 0.3 ? 0.35 + 0.15 * Math.sin(D.time * 6) : 0, va = Math.max(ht > 0 ? ht * 0.75 : 0, low);
    if (va > 0) { var vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.72); vg.addColorStop(0, 'rgba(200,20,10,0)'); vg.addColorStop(1, 'rgba(200,20,10,' + va.toFixed(3) + ')'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H); }
    var bf = 1 - (D.time - this.flashT) / 0.3; if (bf > 0) { ctx.fillStyle = 'rgba(255,245,220,' + (0.55 * bf).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }   // 폭탄: 화면이 번쩍
    if (this.aim2 && !this.over && !this.cards) { var AD = this.D, ac = AD.ctx; ac.fillStyle = 'rgba(4,6,12,.5)'; ac.fillRect(0, 0, AD.W, AD.H); ac.font = 'bold 12px MWFont,sans-serif'; ac.textAlign = 'center'; ac.textBaseline = 'middle'; ac.lineWidth = 3; ac.strokeStyle = 'rgba(0,0,0,.8)'; ac.strokeText('투룡 — 방향을 누르고, 떼면 발사', AD.W / 2, AD.H * 0.2); ac.fillStyle = '#ffb27a'; ac.fillText('투룡 — 방향을 누르고, 떼면 발사', AD.W / 2, AD.H * 0.2); this._drawAim(); ac.textAlign = 'left'; }   /* 투룡 조준 중: 전장을 어둡게 (371번, 사용자 "첫 번째 클릭 시 딤드 처리되고 적들과 투사체 멈춤. 방향을 찍어야 다시 풀림") */
    this._drawStick(); this._drawHud();
    if (this.hide && !this.over) this._drawHide();
    if (this.over) { this._drawOver(); if (this.hurtOpen && this.overT >= 0.6) this._drawHurt(); }
    this._drawWaveFx(); if (this.bossF && !this.over) this._bossWarn();
    if (this.cards) this._drawCards();
    if (this.info) this._drawInfo();
    if (D.time - this.rageT < CFG.RAGE.show) this._drawRage();
    if (this.charPick) this._drawChars(); else if (this.invite) this._drawInvite(); else if (this.guide) this._drawGuide();
    if (this.padH > 0 && !this.over) this._drawPad();
    if (this.bossAsk && !this.over) this._drawBossAsk();
    if (this.menu) { if (this.dex) this._drawDex(); else this._drawMenu(); }
  };
  /* 천지파열무의 '칼을 꽂은 자세' (331번, 2026-11-20 사용자가 시안 A·B·C 중 "원래 C 안으로"): 마법전사의 앞쪽 대각선 방향 공격 프레임 1(칼을 정면에 곧게 든 자세)에서
     든 칼날과 코등이를 지우고, 손 아래에 코등이 → 뒤집은 칼날(발밑 아래는 잘라 땅에 박힌 것처럼)을 붙이고, 손 위로 자루를 올린다. 원작 시트의 픽셀을 옮긴 것이라 색·질감이 그대로다.
     시안은 Pillow 로 만들었고(analysis/ref/art/plant_mock.png) 같은 손질을 여기서 캔버스로 한 번 해 둔다 — 그림 파일을 따로 싣지 않는다. 둘째 팔을 그려 넣은 C2 는 품질이 안 나와 쓰지 않는다 */
  P._plantSprite = function () {
    if (this._plant !== undefined) return this._plant;
    var D = this.D, t = D.types[15], img = D.assets.get('u15'); if (!t || !img || !img.complete || !img.naturalWidth) return null;
    var FR = t.frames || t.fr, AF = t.anim && t.anim.atk && t.anim.atk.f, r = FR && AF ? FR[AF[3 * 7 + 1]] : null; if (!r || r[2] !== 35 || r[3] !== 66) return (this._plant = null);   // 프레임이 예상한 그 그림이 아니면 쓰지 않는다
    var W = r[2], H = r[3], mk = function (w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; var g = c.getContext('2d'); g.imageSmoothingEnabled = false; return [c, g]; };
    var C = mk(W, H), g = C[1], B = mk(7, 33), G = mk(11, 2), y, x;
    g.drawImage(img, r[0], r[1], W, H, 0, 0, W, H); B[1].drawImage(img, r[0] + 24, r[1], 7, 33, 0, 0, 7, 33); G[1].drawImage(img, r[0] + 24, r[1] + 35, 11, 2, 0, 0, 11, 2);
    for (y = 0; y < 33; y++) g.clearRect(y <= 16 ? 24 : 25, y, W, 1);                 // 든 칼날
    g.clearRect(24, 33, W, 3); g.clearRect(26, 36, W, 1); g.clearRect(27, 37, W, 1);   // 코등이·칼밑 (손 y 39~42 는 남긴다)
    g.fillStyle = 'rgb(122,58,26)'; g.fillRect(28, 34, 1, 5); g.fillRect(28, 32, 1, 1); g.fillStyle = 'rgb(70,30,14)'; g.fillRect(29, 34, 1, 5); g.fillRect(27, 33, 4, 1); g.fillRect(29, 32, 1, 1);   // 손 위로 올라온 자루
    var gy = 43, vh = Math.max(1, r[5] + 1 - (gy + 2)); g.drawImage(G[0], 24, gy);
    var V = mk(7, vh); V[1].translate(0, vh); V[1].scale(1, -1); V[1].drawImage(B[0], 0, 33 - vh, 7, vh, 0, 0, 7, vh);   // 뒤집은 칼날의 땅 위로 보이는 만큼
    var d = V[1].getImageData(0, 0, 7, vh).data; g.fillStyle = 'rgb(34,36,44)';
    for (y = 0; y < vh; y++) { var x0 = -1, x1 = -1; for (x = 0; x < 7; x++) if (d[(y * 7 + x) * 4 + 3] > 40) { if (x0 < 0) x0 = x; x1 = x; } if (x0 >= 0) { g.fillRect(24 + x0, gy + 2 + y, 1, 1); g.fillRect(26 + x1, gy + 2 + y, 1, 1); } }   // 흰 바지 위에서 묻히지 않게 양옆 어두운 테두리
    g.drawImage(V[0], 25, gy + 2);
    return (this._plant = { c: C[0], ox: r[4], oy: r[5], w: W, h: H });
  };
  P._swordSprite = function () {   // 환영검의 검: 마법전사 공격 프레임(_plantSprite 와 같은 프레임)의 칼날 + 코등이 — 칼끝이 위를 본다
    if (this._sword !== undefined) return this._sword;
    var D = this.D, t = D.types[15], img = D.assets.get('u15'); if (!t || !img || !img.complete || !img.naturalWidth) return null;
    var FR = t.frames || t.fr, AF = t.anim && t.anim.atk && t.anim.atk.f, r = FR && AF ? FR[AF[3 * 7 + 1]] : null; if (!r || r[2] !== 35 || r[3] !== 66) return (this._sword = null);
    var c = document.createElement('canvas'); c.width = 11; c.height = 37; var g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(img, r[0] + 24, r[1], 7, 33, 2, 0, 7, 33); g.drawImage(img, r[0] + 24, r[1] + 35, 11, 2, 0, 33, 11, 2); g.fillStyle = 'rgb(122,58,26)'; g.fillRect(5, 35, 1, 2); g.fillStyle = 'rgb(70,30,14)'; g.fillRect(6, 35, 1, 2);
    return (this._sword = c);
  };
  P._drawHero = function () { var D = this.D, ctx = D.ctx, h = this.hero, T = D.time;
    if (h.state !== 'dead') {   // 발밑의 노란 고리: 옅은 타원 + 도는 밝은 호 + 따라오는 점들 (붉은보석 도둑 영상의 발밑 고리 느낌 — 이 게임에서 그린 것)
      ctx.save(); ctx.translate(h.x, h.y + 2); ctx.scale(1, 0.45); ctx.globalCompositeOperation = 'lighter';
      var rg = ctx.createRadialGradient(0, 0, 6, 0, 0, 26); rg.addColorStop(0, 'rgba(255,220,60,.28)'); rg.addColorStop(1, 'rgba(255,200,40,0)'); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, 26, 0, 6.3); ctx.fill();
      ctx.strokeStyle = 'rgba(255,225,90,.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 21, 0, 6.3); ctx.stroke();
      var ra = T * 3.2; ctx.strokeStyle = 'rgba(255,250,200,.95)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, 0, 23, ra, ra + 1.5); ctx.stroke();
      ctx.fillStyle = 'rgba(255,250,210,.9)'; for (var ri = 1; ri <= 5; ri++) { ctx.globalAlpha = 1 - ri * 0.17; ctx.beginPath(); ctx.arc(Math.cos(ra - ri * 0.2) * 23, Math.sin(ra - ri * 0.2) * 23, 1.6, 0, 6.3); ctx.fill(); }
      ctx.restore(); ctx.globalAlpha = 1; }
    var PS = this.rift && T - this.rift.t0 >= ULT.shadow.charge + ULT.shadow.plant * 0.5 && h.state !== 'dead' ? this._plantSprite() : null;
    if (PS) ctx.drawImage(PS.c, 0, 0, PS.w, PS.h, Math.round(h.x) - PS.ox, Math.round(h.y) - PS.oy, PS.w, PS.h); else { var HT = D.time, hred = this.hurtFxT != null && (HT - this.hurtFxT < CFG.HURT.red || (HT < this.hurtBlinkUntil && Math.floor((HT - this.hurtFxT) / CFG.HURT.blink) % 2 === 0)), htn = h.tint; if (hred) h.tint = 'rgba(255,40,30,.62)'; var hfd = HT < (this.fadeUntil || 0); if (hfd) h.ghostA = 0.32 * Math.min(1, (this.fadeUntil - HT) / 0.25) + 0.68 * Math.max(0, 1 - (this.fadeUntil - HT) / 0.25);   /* 523번 백스텝 각성: 투명한 동안 몸이 비쳐 보이고, 끝나기 0.25초 전부터 돌아온다 */ D._drawUnit(h); if (hfd) h.ghostA = null; if (hred) h.tint = htn; }   /* 맞으면 몸이 붉게 깜빡인다 (429번) */   /* 천지파열무: 꽂은 뒤로는 전용 자세 그림 */
    ctx.globalAlpha = 1;
    if (T < this.buff.mweapon && h.state !== 'dead') { var smd = D.data.fx.arms[CFG.SHRINE.kinds.mweapon.fx], smf = smd && (smd.fly.length ? smd.fly : smd.hit); if (smf && smf.length) D._fxFrame(smf[Math.floor(T * 15) % smf.length], h.x, h.y, !smd.dir); }   /* 매직 웨폰의 성소: 발아래 원작 이펙트 (마법궁수의 매직 웨폰과 같은 그림) */
    if (T < this.buff.barrier && h.state !== 'dead') { var sbd = D.data.fx.arms[CFG.SHRINE.kinds.barrier.fx]; if (!this.shBar || this.shBar.until !== this.buff.barrier) this.shBar = { arm: 7, until: this.buff.barrier }; var sbi = sbd && root.MWE ? root.MWE.shieldFrame(sbd, this.shBar, h.t, T) : -1; if (sbi >= 0) { var sbk = Math.max(1, h.headY / 50); ctx.save(); ctx.translate(h.x, h.y - h.headY / 2); ctx.scale(sbk, sbk); D._fxFrame(sbi, 0, -24, !sbd.dir); ctx.restore(); } }   /* 막의 가운데 = 몸 가운데, 키 큰 주인공(궁수 계열·마법기사)은 그만큼 키운다 */   /* 582번(사용자 "윈드 실드 안에 유닛이 들어가 있어야 하는데 뚫고 나온다"): 원작처럼 유닛 키만큼 올려 그린다(분석 8-32) — 절반만 올리면 막이 발밑에 깔린다 */   /* 윈드 실드의 성소: 원작 윈드 실드 이펙트 */
    if ((T < this.hasteUntil || T < this.buff.haste) && h.state !== 'dead') { var hsd = D.data.fx.arms[SK.hasten.fx], hsf = hsd && (hsd.fly.length ? hsd.fly : hsd.hit); if (hsf && hsf.length) D._fxFrame(hsf[Math.floor(T * 15) % hsf.length], h.x, h.y - h.headY, !hsd.dir); }   /* 헤이스트: 머리 위에 원작 이펙트 (render/worldview.js 와 같은 자리·같은 빠르기) */
    if (T < this.stealthUntil && h.state !== 'dead') { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';   // 그림자 숨기: 몸을 감싸고 위로 흐르는 보라색 빛줄기
      for (var si = 0; si < 9; si++) { var sx = h.x - 14 + si * 3.5 + Math.sin(T * 3 + si) * 1.5, ph = (T * 1.6 + si * 0.37) % 1, sy0 = h.y - 2 - ph * (h.headY + 6); ctx.strokeStyle = 'rgba(150,90,255,' + (0.55 * (1 - ph)).toFixed(3) + ')'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(sx, sy0); ctx.lineTo(sx, sy0 - 12); ctx.stroke(); }
      ctx.restore(); }
    var rt = T - this.ringT; if (rt >= 0 && rt < 0.28 && h.state !== 'dead') { var rk = rt / 0.28;   // 다팅 피버의 한 파: 몸 둘레로 푸른 빛줄기가 사방으로 번쩍인다 (가운데서 퍼지던 고리는 뺐다 — 2026-11-19 사용자 요청)
      if (rt < 0.14) { var qk = 1 - rt / 0.14, cy0 = h.y - h.headY * 0.55; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        for (var qi = 0; qi < this.ringN; qi++) { var qa = this.ringA + qi / this.ringN * 6.2832, q0 = 10 + 14 * (1 - qk), q1 = q0 + 22; ctx.strokeStyle = 'rgba(90,150,255,' + (0.85 * qk).toFixed(3) + ')'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(h.x + Math.cos(qa) * q0, cy0 + Math.sin(qa) * q0 * 0.7); ctx.lineTo(h.x + Math.cos(qa) * q1, cy0 + Math.sin(qa) * q1 * 0.7); ctx.stroke();
          ctx.strokeStyle = 'rgba(235,245,255,' + qk.toFixed(3) + ')'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(h.x + Math.cos(qa) * q0, cy0 + Math.sin(qa) * q0 * 0.7); ctx.lineTo(h.x + Math.cos(qa) * q1, cy0 + Math.sin(qa) * q1 * 0.7); ctx.stroke(); }
        ctx.restore(); } }
    var gt = T - (this.glintT || -9); if (gt >= 0 && gt < 0.12 && h.state !== 'dead') { var ga = this.glintA, gk = 1 - gt / 0.12, gx = h.x + Math.cos(ga) * 9, gy = h.y - h.headY * 0.62 + Math.sin(ga) * 6;   // 던지는 순간 손에서 번쩍이는 푸른 빛줄기
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(90,150,255,' + (0.9 * gk).toFixed(3) + ')'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + Math.cos(ga) * 20, gy + Math.sin(ga) * 20); ctx.stroke();
      ctx.strokeStyle = 'rgba(235,245,255,' + gk.toFixed(3) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + Math.cos(ga) * 22, gy + Math.sin(ga) * 22); ctx.stroke(); ctx.restore(); }
    if (h.state !== 'dead' && h.hp >= h.maxHp) D._drawHpBar(h, Math.round(h.x), Math.round(h.y)); };   // 체력 바는 늘 보인다 (닳으면 _drawUnit 이 그린다)
  /* 명예의 전당 (README 350, 2026-11-23 사용자 "디펜스 모드의 명예의 전당에 올리기처럼 최후의 3분에 죽어도 올릴 수 있게"): 최후의 3분까지 갔거나 10분을 버틴 판만 올린다.
     순위 = 버틴 시간(긴 순), 같으면 처치. 판은 갈래마다 (0 대도의 길 · 1 무사의 길). 시험용 주소 값(?sk= ?edmg= …)으로 시작한 판은 올리지 않는다 (?cls= 로 갈래를 골라 시작한 판은 올린다). 755번부터 막는 목록 방식 — 모르는 값이 붙어도 올린다 */
  /* 가진 스킬을 보여 주는 차례 (400번, 2026-11-26 사용자 "쓰러짐·클리어 카드에 액티브 스킬 먼저 나오고 패시브 스킬이 이어서"): 스킬 칸의 차례(order) → 축지법 같은 그 밖의 액티브 → 패시브. 결과 화면과 명예의 전당에 올리는 목록이 같이 쓴다 */
  P._skList = function () {
    var self = this, own = Object.keys(this.sk).filter(function (k) { return SK[k] && self.sk[k]; }), act = this.order.filter(function (k) { return own.indexOf(k) >= 0; });
    own.forEach(function (k) { if (act.indexOf(k) < 0 && SK[k].tree !== 'pas') act.push(k); });
    return act.concat(own.filter(function (k) { return SK[k].tree === 'pas'; }));
  };
  /* 판 기록 (760번, 2026-12-08 사용자 "7단계 이후부터 클리어나 쓰러진 캐릭터들의 정보를 로깅 — 명예의 전당 올림 여부 상관없이"): 화면 웨이브 7(6:00) 이상 버틴 판이 끝나면 한 번 서버 /run 으로.
     부활한 뒤 다시 끝나면 그 끝도 한 번 더(rev 1). 시험 주소의 판은 보내지 않는다(_rankRes 의 test 에서 먼저 돌아감). 실패해도 조용히 넘어간다. 보기: node tools/surv-runs.js */
  P._runLog = function (stage, win) {
    var AU = root.MWE && root.MWE.SurvAuth; if (!AU || !AU.req || this.t < CFG.WAVE.list.length * CFG.WAVE.sec * 6 / CFG.SHOWN) return;
    var self = this, h = this.hero, BR = this.bossF, by = this.stat && this.stat.by || {}, kl = this._hurtKill();
    var hurt = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.d - a.d; }).slice(0, 8).map(function (e) { return [String(e.w).slice(0, 20), String(e.a || '').slice(0, 16), Math.round(e.d), e.c]; });
    var body = { did: AU.did(), nick: (AU.isAcct() ? AU.nick() : AU.nickFor()) || '', ver: String(D_VER()), stage: stage, cls: this.cls || this.char || '', res: this.bossKill ? 'kill' : win ? (BR ? 'boss' : 'win') : 'dead', time: Math.floor(this.t), lv: this.lv, kills: this.kills || 0, rev: this.revived ? 1 : 0,
      d: { hp: h ? Math.round(h.maxHp) : 0, bdmg: BR && BR.u ? Math.round(Math.max(0, BR.u.life0 - Math.max(0, BR.u.life))) : 0, bsec: BR && BR.sec || 0, sk: this._skList().map(function (k) { return [String(SK[k].name).slice(0, 16), self.sk[k]]; }).slice(0, 40), hurt: hurt, last: kl && !win ? [String(kl.w).slice(0, 20), String(kl.a || '').slice(0, 16)] : null } };
    try { AU.req('POST', '/run', body).catch(function () {}); } catch (e) {}
  };
  function D_VER() { var DG = root.MWE && root.MWE.DefenseGame; return (DG && DG.GAME_VER) || ''; }
  P._rankRes = function () {
    var self = this, stage = this.char === 'archer' ? (this.cls === 'lancer' ? 4 : 3) : this.cls === 'shadow' ? 1 : 0   /* 478번: 순위 칸 3 = 마법궁수 · 4 = 마법창병 */, win = this.over === 'win' || this.cleared   /* 보스전에서 쓰러져도 10분 완주는 완주다 (README 416) */, test = Object.keys(TESTQ).length > 0 || /[?&](sk|nosk|hero|auto|dev|chars|ts|demo|chatapi)=/.test(root.location.search || '');   /* README 755(사용자 "막는 목록 방식으로"): 판을 바꾸는 시험 값만 막는다 — 숫자 값은 q() 가 읽은 것(TESTQ), 그 밖은 여기 목록. cls·inv·by·mode 등과 모르는 값(fbclid·utm_)은 올릴 수 있다 */
    if (!this.over) return null; if (test) return { stage: stage, res: null, msg: '시험용 주소로 시작한 판은 기록을 올릴 수 없습니다' };
    if (!this._playSent) { this._playSent = true; var AU = root.MWE && root.MWE.SurvAuth;   /* 전적 (README 736): 판이 끝나면 한 번 알린다 — 기록 순위와 별개, 실패해도 조용히 넘어간다. 부활한 판은 처음 쓰러졌을 때까지만 센다 */
      if (AU && AU.req) { try { AU.req('POST', '/play', { did: AU.did(), time: Math.max(0, Math.min(3600, Math.floor(this.t))), kills: this.kills || 0, full: win ? 1 : 0, boss: this.bossKill ? 1 : 0 }).catch(function () {}); } catch (e) {} } }
    if (!this._runSent) { this._runSent = true; this._runLog(stage, win); }   /* 760번: 웨이브 7 이후 판 기록 — 명예의 전당과 상관없이 */
    if (!win && !this._rage()) return { stage: stage, res: null, msg: '최후의 3분(' + mmss(CFG.RAGE.at) + ')까지 버티면 기록을 올릴 수 있습니다' };
    var units = this._skList().map(function (k) { return [String(SK[k].name).slice(0, 16), self.sk[k]]; }).slice(0, 40);
    var BR = this.bossF, bdmg = BR && BR.u ? Math.round(Math.max(0, Math.min(1e6, BR.u.life0 - Math.max(0, BR.u.life)))) : 0;   /* 보스전 순위 (README 417, 2026-11-27 사용자 "준 피해량으로 가자"): 서버는 time 큰 순 → base 큰 순으로 줄을 세운다. 10분 전 사망 = 버틴 초(1~599) · 보스전 없이 완주 = 600 · 보스전에서 쓰러짐 = 601 + base 에 보스에게 준 피해 · 보스 처치 = 3000 − 걸린 초(빨리 잡을수록 크다) */
    return { stage: stage, res: { fac: 'surv', stage: stage, time: this.bossKill ? 3000 - Math.max(1, Math.min(999, BR.sec || 999)) : this.cleared && BR ? 601 : win ? CFG.TIME : Math.max(1, Math.min(CFG.TIME, Math.floor(this.t))), base: this.cleared && BR && !this.bossKill ? bdmg : this.kills || 0, lost: this.lv, kills: this.kills || 0, units: units, cards: (win ? (this.bossKill ? ['완주', '보스전 클리어'] : ['완주']) : []).concat(this.revived ? ['부활'] : []) } };
  };
  /* 친구 초대 · 공유 (379번, 2026-11-26 사용자 "쓰러지거나 클리어 시 나오는 카드 화면에 공유하기 — 카카오톡에 보낼 수 있게(썸네일도), 그 링크를 타고 들어오면 서바이벌이 시작되고 시작 전에 '이름없는 대도(또는 무사)가 당신을 초대했습니다' 토스트. 명예의 전당에 입력한 이름이 '이름없는'을 대체"):
     보내는 주소 = 초대 페이지 defense/i/<갈래>.html?by=<이름> (갈래 t 대도 · m 무사 · d 전직 전 도둑). 그 페이지는 카카오톡 미리보기용 제목·그림(og)만 갖고 바로 게임(?mode=survival&inv=&by=)으로 넘긴다 — tools/dist.js 가 만든다.
     이름 = 명예의 전당에 기록을 올릴 때 넣은 닉네임(localStorage mwdef.nick), 없으면 '이름없는'. itch 판은 iframe 안이라 주소가 itch 것이므로 정적 사이트 주소로 보낸다.
     휴대폰은 공유 시트(navigator.share — 카카오톡을 고른다), 안 되면 링크를 복사하고 알린다 */
  var SURV_ONLY = !!root.MW_SURV_ONLY;   /* 675번: 서바이벌 전용판(survival/index.html) — 나가기는 캐릭터 고르기로, 초대 주소는 survival/i/ */
  var INVITE = { sec: 3.2, inn: 0.35, out: 0.4, base: 'https://owalsen.github.io/static/mirror-war/' + (SURV_ONLY ? 'survival' : 'defense') + '/i/', who: { t: '대도', m: '무사', d: '도둑', a: '궁수', r: '마법궁수', l: '마법창병' }, josa: { t: '가', m: '가', d: '이', a: '가', r: '가', l: '이' } };   /* 485번: 궁수 계열 a·r·l — 캐릭터마다 초대 그림이 다르다 */
  /* 패시브의 그림은 초록 (382번, 사용자 "패시브는 스킬 색깔을 노란색이 아닌 초록색 느낌으로"): 원작 아이콘 시트(노란 그림)를 통째로 초록으로 물들인 사본을 한 번 만들어 두고 패시브·숙련 카드는 거기서 그린다 */
  /* 초록으로 그리는 스킬 = 패시브(tree 'pas' — 윗줄의 작은 칸). 아랫줄 스킬 칸의 것은 전부 액티브라 노란 그림 그대로다. (386번에서 더블 드로잉·독 단도·암살·연속 베기·잔상을 '성격이 패시브'라며 초록으로 했다가 387번에서 되돌렸다 — 사용자 "아랫칸은 액티브 스킬인데 연속 베기는 액티브인데 왜 초록색으로 했어". pasv 는 이제 아무 스킬에도 없다) */
  /* 그려진 그림을 흰색으로: 그림이 있는 자리에만(source-atop) 흰색을 PAS_W 만큼 섞는다 — 다 덮으면(0.86) 안쪽의 어두운 선이 사라져 덩어리로 보였다. 0.66 이면 노란 면은 거의 흰색, 어두운 선은 회색으로 남는다 */
  var PAS_W = q('pasw', 0.92);
  function whiten(x, w, h) {   /* 396번(2026-11-26 사용자 "패시브가 색깔은 좋은데 스킬 선이 더 두꺼워진 것 같은데"): 흰색을 통째로 섞으면 그림 둘레의 어두운 테두리·그림자까지 밝아져 선이 부풀어 보였다 → 점마다 **밝은 곳만** 희게(밝기 = 가장 센 색, 그 밝기만큼만 흰색 쪽으로) — 어두운 테두리는 어두운 채로 남는다 */
    try { var im = x.getImageData(0, 0, w, h), d = im.data, i, v, k; for (i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; v = Math.max(d[i], d[i + 1], d[i + 2]); k = PAS_W * Math.min(1, v / 200); d[i] += (v - d[i]) * k + (255 - v) * k * 0.5; d[i + 1] += (v - d[i + 1]) * k + (255 - v) * k * 0.5; d[i + 2] += (v - d[i + 2]) * k + (255 - v) * k * 0.5; } x.putImageData(im, 0, 0); }
    catch (e) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(255,255,255,' + PAS_W * 0.7 + ')'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-over'; } }
  function isPas(s) { return !!(s && (s.tree === 'pas' || s.pasv)); }
  function pasN(sk) { return Object.keys(sk || {}).filter(function (k) { return SK[k] && (SK[k].tree === 'pas' || SK[k].trait); }).length; }   /* 676번(2026-12-05 사용자 "패시브 스킬은 4개까지만인데 무사가 5개네"): 패시브 칸 수 = 패시브 + 전직 특성(무사의 그림자 동화). 587번에서 특성은 4칸 밖이었다 — 이제 4칸 안이라 무사는 카드 패시브를 3개까지 */
  function artOf(s, ev) { return s ? ((ev && s.evo && s.evo.art) || s.art || null) : null; }   /* ev = 전직해 이름이 바뀐 스킬(evo) — 그림도 따로 둘 수 있다 (검기 확장) */
  /* 552번(546번 점검 — 직접 그린 아이콘이 매끈한 선·빛 번짐·반투명이라 원작 아이콘과 따로 논다): 그림을 원작 아이콘 크기(40×40)로 한 번 그려
     ① 반투명을 없애고 ② 밝기에 따라 원작 아이콘의 노랑 네 단계로 굳히고 ③ 둘레에 검은 테 한 점 — 그 뒤 점이 보이게 키워 그린다. 패시브는 여기에 whiten. 그림 함수마다 한 번만 만든다 */
  var PIX = [[255, 250, 65], [238, 218, 0], [172, 161, 0], [72, 64, 0]], pixMap = typeof Map === 'function' ? new Map() : null;
  function pixArt(AF, pas, own, cut) {   /* own = 그림 함수의 주인(this — 투룡 그림이 this._D 를 본다), cut = 어두운 바탕을 걷어 낸다(궁극기 그림은 네모 바탕을 깔고 그려서 그대로 굳히면 노란 네모가 된다) */
    var hit = pixMap && pixMap.get(AF); if (hit) return pas ? hit.p : hit.n;
    var N = 40, mk = function () { var c = document.createElement('canvas'); c.width = c.height = N; return c; }, c = mk(), g = c.getContext('2d'), im, d, o, i, x, y, v, a, q;
    AF.call(own, g, 0, 0, N, N); g.setTransform(1, 0, 0, 1, 0, 0); im = g.getImageData(0, 0, N, N); d = im.data; o = new Uint8Array(N * N);
    for (i = 0; i < N * N; i++) { a = d[i * 4 + 3]; if (a < 96 || (cut && Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) < 96)) { d[i * 4 + 3] = 0; continue; } o[i] = 1; v = own && own.unit ? Math.min(255, (0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) * 1.9) /* 560번: 원작 유닛 그림(붉은 용)은 가장 센 색으로 재면 전부 밝아 한 덩어리 — 밝기로 재서 명암을 살린다 */ : Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) * (0.55 + 0.45 * a / 255); q = PIX[v > 200 ? 0 : v > 140 ? 1 : v > 80 ? 2 : 3]; d[i * 4] = q[0]; d[i * 4 + 1] = q[1]; d[i * 4 + 2] = q[2]; d[i * 4 + 3] = 255; }
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) { i = y * N + x; if (o[i]) continue; if ((x && o[i - 1]) || (x < N - 1 && o[i + 1]) || (y && o[i - N]) || (y < N - 1 && o[i + N])) { d[i * 4] = 8; d[i * 4 + 1] = 8; d[i * 4 + 2] = 0; d[i * 4 + 3] = 255; } }
    g.putImageData(im, 0, 0); var c2 = mk(), g2 = c2.getContext('2d'); g2.drawImage(c, 0, 0); whiten(g2, N, N); hit = { n: c, p: c2 }; var any = 0; for (i = 0; i < N * N; i++) any += o[i]; if (pixMap && any) pixMap.set(AF, hit);   /* 빈 그림은 기억하지 않는다 — 유닛 그림을 물들여 쓰는 아이콘(디코이·백스텝)은 그 그림이 오기 전에는 빈 칸이라, 기억해 두면 끝까지 빈 칸이 된다 */ return pas ? hit.p : hit.n;
  }
  function skArt(s, ctx, x, y, w, h, ev, cut) {
    var AF = artOf(s, ev), sm = ctx.imageSmoothingEnabled;
    var ui = s.unit && s._D && s._D.assets.img['u' + s.unit];
    try { if (s.unit && !(ui && ui.complete && ui.naturalWidth)) throw 0;   /* 유닛 그림을 쓰는 아이콘(투룡)은 그 그림이 온 뒤에 굳힌다 — 그 전에는 원래대로 */ s._pix = 1;   /* 560번(2026-12-04 사용자 "투룡만 색칠하지 말고 통일성 있게"): 굳힐 때는 불빛 바탕 없이 용만 그리게 한다 — 바탕째 굳히면 노란 덩어리가 됐다(554번) */
      var pc = pixArt(AF, isPas(s), s, cut); s._pix = 0; ctx.imageSmoothingEnabled = false; ctx.drawImage(pc, x, y, w, h); } catch (e) { s._pix = 0; try { AF.call(s, ctx, x, y, w, h); } catch (e2) {} }
    ctx.imageSmoothingEnabled = sm;
  }
  var MENU_T = null; function menuTex(D) {   /* 원작 HUD(hud0.png)의 금빛 MENU 글자만 오려 낸 그림 (552번) */
    if (MENU_T) return MENU_T; var A = D.assets, im = A.img.hud0; if (!im) { A.load('hud0', 'hud0.png'); return null; } if (!im.complete || !im.naturalWidth) return null;
    try { var c = document.createElement('canvas'), g, id, d, i; c.width = 38; c.height = 15; g = c.getContext('2d'); g.drawImage(im, 357, 18, 38, 15, 0, 0, 38, 15); id = g.getImageData(0, 0, 38, 15); d = id.data;
      for (i = 0; i < d.length; i += 4) { if (d[i] > 170 && d[i + 1] > 90 && d[i + 2] < 90) continue; if (d[i] < 70 && d[i + 1] < 60 && d[i + 2] < 50) { d[i + 3] = 200; continue; } d[i + 3] = 0; }   /* 금빛 글자와 그 검은 그림자만 남긴다 */
      g.putImageData(id, 0, 0); return (MENU_T = c); } catch (e) { return null; } }
  function greenSheet(img) {
    if (!img || !img.width) return img; if (img._mwGreen) return img._mwGreen;   /* (393번부터 흰색 사본) */
    try { var c = document.createElement('canvas'); c.width = img.width; c.height = img.height; var x = c.getContext('2d'); x.drawImage(img, 0, 0); whiten(x, c.width, c.height); img._mwGreen = c; return c; }   /* 393번(2026-11-26 사용자 "패시브를 초록색으로 하니까 더 눈에 띄는 것 같아서 흰색으로"): 초록 → 흰색(원래 그림의 명암이 살짝 비친다). 이름(greenSheet·_mwGreen)은 그대로 둔다 */ catch (e) { return img; }
  }
  /* 개발 모드 (389번, 2026-11-26 사용자 "dev 모드를 쿼리파라미터로 활성화시켜서 전체 빠르기 조절 가능한 인터페이스"): 주소에 ?dev=1 — 화면 왼쪽 위에 빠르기 버튼(멈춤·0.25~8배). 게임 전체(적·스킬·시간)가 그 빠르기로 돈다.
     시험용 주소라 이 판의 기록은 명예의 전당에 올릴 수 없다(_rankRes). 버튼은 DOM — 캔버스 입력과 섞이지 않는다 */
  function devPanel(game) {
    if (!/[?&]dev=1(&|$)/.test(root.location.search || '') || !root.document) return;
    var doc = root.document, old = doc.getElementById('mw-dev'); if (old && old.parentNode) old.parentNode.removeChild(old);
    var box = doc.createElement('div'); box.id = 'mw-dev'; box.style.cssText = 'position:fixed;left:6px;top:6px;z-index:40;display:flex;flex-wrap:wrap;gap:3px;align-items:center;max-width:230px;padding:5px 6px;border-radius:7px;background:rgba(10,14,22,.82);border:1px solid #3a4152;font:11px MWFont,sans-serif;color:#9aa3b8;-webkit-user-select:none;user-select:none;touch-action:manipulation;';
    var lab = doc.createElement('span'); lab.style.cssText = 'width:100%;color:#ffd36e;font-weight:bold;'; box.appendChild(lab);
    var cur = game.devSpeed != null ? game.devSpeed : CFG.TS, btns = [], say = function () { lab.textContent = 'DEV · 빠르기 ' + (cur === 0 ? '멈춤' : cur + '×'); btns.forEach(function (b) { var on = b._v === 0 ? cur === 0 : b._v === 'play' ? cur > 0 : b._v === (cur > 0 ? cur : last); b.style.background = on ? '#3a2f17' : '#181c26'; b.style.color = on ? '#ffe9b0' : '#9aa3b8'; b.style.borderColor = on ? '#c9a44a' : '#3a4152'; }); };
    /* 652번(사용자 "일시정지와 재생 버튼을 각각 따로 만들고 한 줄에, 줄을 바꿔 배속 버튼들"): [❚❚ 일시정지][▶ 재생] / 0.25×~8× — 배속을 누르면 그 빠르기로 재생, 멈춘 동안에도 고른 배속은 금색으로 남는다 */
    [0, 'play', 0.25, 0.5, 1, 2, 4, 8].forEach(function (v) { var b = doc.createElement('button'); b._v = v; b.textContent = v === 0 ? '❚❚ 일시정지' : v === 'play' ? '▶ 재생' : v + '×'; b.style.cssText = 'font:11px MWFont,sans-serif;padding:4px 6px;border-radius:5px;border:1px solid #3a4152;background:#181c26;color:#9aa3b8;cursor:pointer;';
      b.onclick = function () { var w = v === 'play' ? (last || 1) : v; if (w === 0 && cur > 0) last = cur; if (w > 0) last = w; cur = w; game.devSpeed = w; game.devHold = 0; say(); }; btns.push(b); box.appendChild(b);
      if (v === 'play') { var br = doc.createElement('span'); br.style.cssText = 'width:100%;height:0;'; box.appendChild(br); } });   /* 644번: 멈춤(❚❚)을 한 번 더 누르면 멈추기 전 빠르기로 */
    var last = cur > 0 ? cur : 1;
    ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'keydown', 'keyup'].forEach(function (t) { box.addEventListener(t, function (e) { e.stopPropagation(); }); });
    /* 404·621·634번의 [액티브 전부 5단계]·[패시브 전부 5단계] 는 636번의 스킬 판(아래)으로 바뀌었다 */
    /* 620번(2026-12-04 사용자 "dev 모드에 무적도 넣어줘"): 누를 때마다 켜고 끈다 — 켜면 _hitHero 가 아무 피해도 안 주고, 매 프레임 체력을 가득 채운다 */
    var gd = doc.createElement('button'), gsay = function () { gd.textContent = game.devGod ? '무적 켬 ✓' : '무적 끔'; gd.style.background = game.devGod ? '#173a22' : '#181c26'; gd.style.color = game.devGod ? '#9fe08a' : '#9aa3b8'; gd.style.borderColor = game.devGod ? '#4fa860' : '#3a4152'; };
    gd.style.cssText = 'font:11px MWFont,sans-serif;padding:4px 6px;border-radius:5px;border:1px solid #3a4152;background:#181c26;color:#9aa3b8;cursor:pointer;width:100%;'; gd.onclick = function () { game.devGod = !game.devGod; gsay(); }; gsay(); box.appendChild(gd);
    var cdB = doc.createElement('button'), csay = function () { cdB.textContent = game.devNoCd ? '쿨타임 끔 ✓ (0.25초)' : '쿨타임 켬'; cdB.style.background = game.devNoCd ? '#173a22' : '#181c26'; cdB.style.color = game.devNoCd ? '#9fe08a' : '#9aa3b8'; cdB.style.borderColor = game.devNoCd ? '#4fa860' : '#3a4152'; };   /* 637번 */
    cdB.style.cssText = gd.style.cssText; cdB.onclick = function () { game.devNoCd = !game.devNoCd; csay(); }; csay(); box.appendChild(cdB);
    var auB = doc.createElement('button'), asay = function () { auB.textContent = game.autoOn ? '자동 사냥(AI) 켬 ✓' : '자동 사냥(AI) 끔'; auB.style.background = game.autoOn ? '#3a2f17' : '#181c26'; auB.style.color = game.autoOn ? '#ffd36e' : '#9aa3b8'; auB.style.borderColor = game.autoOn ? '#c9a44a' : '#3a4152'; };   /* 640번 */
    auB.style.cssText = gd.style.cssText; auB.onclick = function () { game.autoOn = !game.autoOn; game.autoV = null; game.auto = null; game.keys = {}; game.stick = null; asay(); }; asay(); box.appendChild(auB);
    /* 631번(2026-12-04 사용자 "dev 모드에 전직과 레벨 조정도 만들어 줘. 레벨 조정되면 현재 레벨보다 크면 큰 만큼 카드 더 주고, 작으면 카드 처음부터 리셋해서 다 줘"):
       전직 = 이 캐릭터의 갈래 버튼(전직 레벨 전이어도 바로). 레벨 = 숫자 넣고 [레벨 적용] — 올리면 _gain 그대로(오른 레벨만큼 체력·카드), 내리면 _devLevel 이 스킬·숙련을 처음으로 되돌리고 그 레벨까지의 카드를 한꺼번에 준다 */
    var dbtn = function (txt, fn, w) { var b2 = doc.createElement('button'); b2.textContent = txt; b2.style.cssText = 'font:11px MWFont,sans-serif;padding:4px 6px;border-radius:5px;border:1px solid #3a4152;background:#181c26;color:#cfd6e6;cursor:pointer;' + (w ? 'width:' + w + ';' : ''); b2.onclick = fn; box.appendChild(b2); return b2; };
    var clsLab = doc.createElement('span'); clsLab.style.cssText = 'width:100%;color:#9aa3b8;margin-top:2px;'; clsLab.textContent = '전직'; box.appendChild(clsLab);
    /* 패널은 캐릭터를 고르기 전에 만들어진다 — 전직 버튼 줄은 캐릭터가 정해지거나 바뀔 때마다 다시 채운다 */
    var clsRow = doc.createElement('span'); clsRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:3px;width:100%;'; box.appendChild(clsRow); var clsFor = null;
    /* 653번(사용자 "처음 캐릭터 선택 화면과 콘솔 동기화해서 캐릭터 선택으로 맞춰 줘 — 지금은 기본 도둑으로 되어 있음"): 게임이 캐릭터 고르는 화면이면 이 줄도 '캐릭터 선택' [도둑][궁수] — 누르면 게임 화면에서 고른 것과 같다. 고른 뒤에는 그 캐릭터의 전직 버튼으로. 스킬 판은 고르기 전엔 숨긴다 */
    var fillCls = function () { var ch = game.charPick ? 'pick' : game.char === 'archer' ? 'archer' : 'thief'; if (clsFor === ch) return; clsFor = ch; clsRow.innerHTML = '';
      if (ch === 'pick') { clsLab.textContent = '캐릭터 선택'; CHARS.list.forEach(function (c) { clsRow.appendChild(dbtn(c.name, function () { if (game.charPick) game._pickChar(c.k); fillCls(); })); }); return; } if (/^캐릭터/.test(clsLab.textContent)) clsLab.textContent = '전직'; Object.keys(CLS).filter(function (k) { return !CLS[k].char && (CLS[k].of || 'thief') === ch; }).forEach(function (k) { var b3 = dbtn(CLS[k].name, function () { if (game.cls) { if (game.cls === k) { clsLab.textContent = '전직 — 이미 ' + CLS[k].name; return; } game.reset(); game._promote(k); game.cards = null; game.devSkEd = false; game.devUsed = 0; game.devOver = 0; game.devN = 0; clsLab.textContent = '전직 — ' + CLS[k].name + ' ✓ (1부터)'; return; }   /* 662번(사용자 "DEV 에서 전직을 다른 걸 누르면 다른 전직 1에서 시작될 수 있게"): 이미 전직했으면 처음으로 돌리고(리셋) 고른 직업으로 레벨 1부터 */ game.cards = null; game._pick({ cls: k }); clsLab.textContent = '전직 — ' + CLS[k].name + ' ✓'; }); clsRow.appendChild(b3); }); };
    fillCls(); var clsTick = setInterval(function () { if (!box.parentNode) { clearInterval(clsTick); return; } fillCls(); }, 500);
    var lvIn = doc.createElement('input'); lvIn.type = 'number'; lvIn.min = 1; lvIn.max = 99; lvIn.step = 1; lvIn.inputMode = 'numeric'; lvIn.value = game.lv || 1; lvIn.style.cssText = 'width:64px;margin:3px 6px 0 0;padding:3px 6px;background:#0f1218;color:#ffe9b0;border:1px solid #5a4a2a;border-radius:4px;font:inherit;'; box.appendChild(lvIn);   /* 685번(2026-12-05 사용자 "DEV 모드 레벨 UI 입력 칸으로 바꿔 줘, blur 나 엔터 치면 적용"): 슬라이더 → 숫자 칸(1~99). 칸을 벗어나거나 엔터를 치면 그 레벨로. 칸 안의 키는 게임으로 넘기지 않는다(WASD 로 움직이지 않게) */   /* 645번(사용자 "레벨을 슬라이드 UI 로"): 숫자 칸 → 슬라이더(1~99) + 옆에 고른 값 */
    var lvVal = doc.createElement('span'); lvVal.style.cssText = 'min-width:44px;color:#ffe9b0;margin:3px 4px 0 0;'; var lvSeen = game.lv || 1, lvSay = function () { lvVal.textContent = 'Lv ' + lvIn.value + (+lvIn.value !== (game.lv || 1) ? ' (지금 ' + (game.lv || 1) + ')' : ''); }; lvIn.oninput = lvSay;
    /* 632번(2026-12-04 사용자 "웨이브도 조정할 수 있게 UI 만들어 줘"): 화면 웨이브 1~7(1분씩) + 최후의 3분 세 단계(R1~R3) — 누르면 그 웨이브 첫머리로 시간을 옮긴다(_devWave) */
    var wvLab = doc.createElement('span'); wvLab.style.cssText = 'width:100%;color:#9aa3b8;margin-top:2px;'; wvLab.textContent = '웨이브'; box.appendChild(wvLab);
    var wvAt = []; for (var wi = 0; wi < CFG.SHOWN; wi++) wvAt.push(['' + (wi + 1), wi * CFG.RAGE.at / CFG.SHOWN]); for (wi = 0; wi < 3; wi++) wvAt.push(['R' + (wi + 1), CFG.RAGE.at + wi * CFG.RAGE.stageSec]);
    var wvBtns = {}; wvAt.forEach(function (w) { wvBtns[w[0]] = dbtn(w[0], function () { game._devWave(w[1]); if (cur > 0) last = cur; cur = 0; game.devSpeed = 1; game.devHold = 3; say();   /* 642번(사용자 "웨이브 클릭하면 일시정지되게 — 바로 시작하기 전 세팅할 준비도 해야 해"): 옮긴 뒤 멈춤 — 빠르기 버튼(1× 등)을 누르면 시작 */ wvSay(); }); });
    /* 651번(사용자 "보스방 웨이브 진입점도 만들어 줘"): [보스] — 어떤 화면이든 걷고(647번) 10:00 으로 옮겨 바로 보스전에 들어간다. WARNING 이 막 뜬 장면에서 멈춤(644번처럼) */
    wvBtns['보스'] = dbtn('보스', function () { game._devWave(CFG.TIME); game._bossEnter(); if (cur > 0) last = cur; cur = 0; game.devSpeed = 1; game.devHold = 3; say(); wvSay(); });
    /* 648번(사용자 "웨이브(표시)도 인게임과 콘솔 동기화되어야 함"): 지금 게임의 웨이브를 글과 버튼 강조로 — 0.3초마다 */
    var wvSay = function () { var k = '', txt; if (game.bossF) { k = '보스'; txt = '보스전'; } else if (game.over) txt = game.over === 'win' ? '끝(승리)' : '끝(패배)'; else if (game.bossAsk) txt = '보스전 물음'; else if (game.t >= CFG.RAGE.at) { var rs = Math.max(0, Math.min(2, Math.floor((game.t - CFG.RAGE.at) / CFG.RAGE.stageSec))); k = 'R' + (rs + 1); txt = '최후의 3분 ' + (rs + 1) + '단계'; } else { k = '' + Math.max(1, Math.min(CFG.SHOWN, game._shown ? game._shown() : 1)); txt = k; }
      wvLab.textContent = '웨이브 — ' + txt; for (var wk in wvBtns) { var on = wk === k, b3 = wvBtns[wk]; b3.style.background = on ? '#3a2f17' : '#181c26'; b3.style.color = on ? '#ffe9b0' : '#cfd6e6'; b3.style.borderColor = on ? '#c9a44a' : '#3a4152'; } };
    var lvLab = doc.createElement('span'); lvLab.style.cssText = 'width:100%;color:#9aa3b8;margin-top:2px;'; lvLab.textContent = '레벨'; box.appendChild(lvLab); box.appendChild(lvIn); box.appendChild(lvVal); lvSay();   /* 줄 순서: 전직 → 웨이브 → 레벨(칸 + 버튼) */
    /* 656번(사용자 "레벨 확정 버튼을 없애고 그냥 레벨 슬라이드를 놓으면 해당 레벨로 — 복잡한 과정 없이"): [레벨 적용]을 빼고 슬라이더를 놓는 순간(change) 그 레벨로 */
    var lvSet = function () { var n = Math.max(1, Math.min(99, Math.round(+lvIn.value) || 1)); if (n !== (game.lv || 1)) game._devLevel(n); lvIn.value = game.lv || 1; lvSeen = game.lv || 1; lvSay(); };   /* 685번 */
    lvIn.onblur = lvSet; lvIn.onkeydown = function (e) { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); lvIn.blur(); } else if (e.key === 'Escape') { lvIn.value = game.lv || 1; lvIn.blur(); } }; lvIn.onkeyup = lvIn.onkeypress = function (e) { e.stopPropagation(); };
    /* 633번(사용자 "리셋 버튼도 만들어 줘 — 레벨 조정 옆에"): 같은 캐릭터로 판을 처음부터(reset) — 빠르기·무적은 그대로 둔다 */
    /* 654번(사용자 "리셋 누를 시 해당 직업은 활성화되어야 함"): 전직해 있었으면 처음으로 돌린 뒤 같은 직업으로 다시 전직(스킬·레벨은 처음, 직업 그림·능력치·전직 스킬은 그대로) */
    dbtn('리셋', function () { var c0 = game.cls; game.reset(); if (c0 && CLS[c0]) { game._promote(c0); game.cards = null; } game.devSkEd = false; game.devUsed = 0; game.devOver = 0; clsLab.textContent = c0 && CLS[c0] ? '전직 — ' + CLS[c0].name + ' ✓' : '전직'; auDist.textContent = '스킬 자동 분배'; game.devN = 0; lvIn.value = 1; lvSay(); });
    /* 636번(2026-12-04 사용자 "차라리 모든 스킬을 dev 창에 스킬 도감처럼 배치하고, 누를 때마다 화면에 추가 또는 제거하면서 스킬 레벨도 업다운 가능하도록"):
       레벨 줄 아래에 지금 캐릭터·갈래의 스킬(도감과 같은 목록 dexList — 액티브·패시브)을 아이콘 격자로. 아이콘을 누르면 배움(1단계)/버림, 아래 ▲▼ 로 1~5단계(1에서 ▼ = 버림). 배운 스킬은 밝게 + 단계 숫자.
       액티브 칸(CFG.SLOTS)·패시브 칸(궁수 계열 AR.pas · 도둑 GROW.pasMax)이 차면 더 안 들어간다(판 화면이 그 칸 수로 그려짐). 판의 카드로 배운 것도 0.5초마다 다시 읽어 맞춘다 */
    var skLab = doc.createElement('span'); skLab.style.cssText = 'width:100%;color:#9aa3b8;margin-top:3px;'; skLab.textContent = '스킬 — 아이콘: 배우기/버리기 · ▲▼: 단계'; box.appendChild(skLab);
    var skBox = doc.createElement('div'); skBox.style.cssText = 'display:flex;flex-wrap:wrap;gap:3px;width:100%;max-height:46vh;overflow-y:auto;'; box.appendChild(skBox);
    /* 669번(사용자 "DEV 에서 스킬 꾹 누르면 스킬 설명 나와야 함"): 스킬 판 아이콘을 0.45초 누르고 있으면 판 바로 아래에 이름·단계·설명(지금 단계, 안 배웠으면 1단계)·각성을 띄운다 — 손을 떼고 4초 뒤, 또는 다른 아이콘을 꾹 누르면 바뀐다. 꾹 누른 뒤의 손 뗌은 배우기/버리기로 치지 않는다 */
    var skTip = doc.createElement('div'); skTip.style.cssText = 'display:none;width:100%;box-sizing:border-box;margin-top:3px;padding:5px 6px;border-radius:5px;border:1px solid #c9a44a;background:#141820;color:#e6e9f0;font:11px/15px MWFont,sans-serif;white-space:normal;'; box.appendChild(skTip); var skTipT = 0;
    var skTipShow = function (k) { var S0 = SK[k], lv = Math.max(1, game.sk && game.sk[k] || 1), d0 = ''; try { d0 = S0.desc ? S0.desc(lv) : ''; } catch (e) { d0 = ''; } skTip.innerHTML = ''; var hd = doc.createElement('div'); hd.style.cssText = 'color:#ffe9b0;font-weight:bold;'; hd.textContent = S0.name + ' — ' + (game.sk && game.sk[k] ? lv + '단계' : '안 배움 (1단계 기준)'); skTip.appendChild(hd); var bd = doc.createElement('div'); bd.textContent = d0; skTip.appendChild(bd); if (S0.awk) { var aw = doc.createElement('div'); aw.style.cssText = 'color:#7fe0ff;margin-top:2px;'; aw.textContent = '각성 — ' + S0.awk.name + ': ' + S0.awk.text; skTip.appendChild(aw); } skTip.style.display = 'block'; clearTimeout(skTipT); };
    var skFor = null, skTiles = [], skMsg = function (m) { skLab.textContent = m; skLab.style.color = '#ffb38a'; setTimeout(function () { skLab.textContent = '스킬 — 아이콘: 배우기/버리기 · ▲▼: 단계'; skLab.style.color = '#9aa3b8'; }, 1400); };
    var skFull = function (k) { var S0 = SK[k]; if (isPas(S0)) { var np = Object.keys(game.sk).filter(function (q2) { return SK[q2] && isPas(SK[q2]); }).length; return np >= (game.char === 'archer' ? AR.pas : GROW.pasMax) ? '패시브 칸이 가득' : ''; } return S0.slot && game.order.length >= CFG.SLOTS ? '스킬 칸이 가득' : ''; };
    /* 643번(사용자 "스킬을 조정해도 남은 카드에서 제거되어야 해. 거기서 0 이 되면 인게임 스킬 모달창 안 나오게. 억지로 한 개 더 스킬 늘리면 사용 카드 얼마, 초과된 카드 얼마 이런 식으로"): 스킬 판에서 단계를 하나 올릴 때마다 남은 카드(pend) −1 — 0 이면 초과(devOver) +1. 내리면(버리면 그 단계 전부) 초과부터 되돌리고 남으면 남은 카드로 */
    var skCost = function (d) { var i2; if (d > 0) for (i2 = 0; i2 < d; i2++) { game.devUsed = (game.devUsed || 0) + 1; if (game.pend > 0) game.pend--; else game.devOver = (game.devOver || 0) + 1; } else for (i2 = 0; i2 < -d; i2++) { game.devUsed = Math.max(0, (game.devUsed || 0) - 1); if (game.devOver > 0) game.devOver--; else game.pend = (game.pend || 0) + 1; } };
    var skSet = function (k, l) { var S0 = SK[k], l0 = game.sk[k] || 0; game.devSkEd = true;   /* 639번: 스킬 판을 한 번이라도 만졌으면 레벨 조정이 카드를 주지 않는다 */ if (l <= 0) { delete game.sk[k]; delete game.tm[k]; game.order = game.order.filter(function (o) { return o !== k; }); skCost(-l0); return; } if (!game.sk[k]) { var f = skFull(k); if (f) { skMsg(f); return; } if (S0.slot) game.order.push(k); if (game.tm[k] == null) game.tm[k] = 0.6; } game.sk[k] = Math.min(5, l); skCost(game.sk[k] - l0); };
    var skIcon = function (k, cv) { var g = cv.getContext('2d'), D0 = game.D, IC = D0.data && D0.data.fx && D0.data.fx.icon, icons = D0.assets.get('acticons'), S0 = SK[k], ev = !!(S0.evo && game.cls === S0.evo.cls); g.clearRect(0, 0, cv.width, cv.height); try { if (artOf(S0, ev)) { skArt(S0, g, 0, 0, cv.width, cv.height, ev, false); return true; } if (!icons || !icons.width || !IC) return false; var fi = S0.icon * 2; g.drawImage(isPas(S0) ? greenSheet(icons) : icons, (fi % IC.cols) * IC.w, Math.floor(fi / IC.cols) * IC.h, IC.w, IC.h, 0, 0, cv.width, cv.height); return true; } catch (e) { return false; } };
    var skFill = function () { skBox.style.display = game.charPick ? 'none' : 'flex'; if (!game.sk || !game.order) return;   /* 패널은 판(reset)보다 먼저 만들어진다 — sk 가 생긴 뒤부터 */ var T0 = { ch: game.char === 'archer' ? 'archer' : 'thief', cls: game.cls || null }, key = T0.ch + '/' + T0.cls; if (skFor !== key) { skFor = key; skBox.innerHTML = ''; skTiles = [];
        dexList(T0).forEach(function (grp) { if (grp[0] === '궁극기') return; var gl = doc.createElement('span'); gl.style.cssText = 'width:100%;color:#7b8397;font-size:10px;'; gl.textContent = grp[0]; skBox.appendChild(gl);
          grp[1].forEach(function (k) { var tl = doc.createElement('div'); tl.style.cssText = 'display:flex;flex-direction:column;align-items:center;width:40px;'; var cv = doc.createElement('canvas'); cv.width = cv.height = 64; cv.style.cssText = 'width:34px;height:34px;border-radius:5px;border:1px solid #3a4152;cursor:pointer;background:#0e1118;'; cv.title = SK[k].name;
            var lb = doc.createElement('span'); lb.style.cssText = 'font-size:10px;line-height:12px;color:#ffe9b0;height:12px;'; var ud = doc.createElement('span'); ud.style.cssText = 'display:flex;gap:1px;';
            var mk = function (t2, d) { var b4 = doc.createElement('button'); b4.textContent = t2; b4.style.cssText = 'font:9px sans-serif;width:19px;height:16px;padding:0;border-radius:3px;border:1px solid #3a4152;background:#181c26;color:#cfd6e6;cursor:pointer;'; b4.onclick = function () { skSet(k, (game.sk[k] || 0) + d); skPaint(); }; ud.appendChild(b4); };
            mk('▼', -1); mk('▲', 1); cv.onclick = function () { if (cv._lp) { cv._lp = false; return; } skSet(k, game.sk[k] ? 0 : 1); skPaint(); };
             cv.style.webkitTouchCallout = 'none'; cv.style.userSelect = 'none'; cv.oncontextmenu = function (e) { e.preventDefault(); }; var lpT = 0; cv.onpointerdown = function () { cv._lp = false; clearTimeout(lpT); lpT = setTimeout(function () { cv._lp = true; skTipShow(k); }, 450); }; cv.onpointerup = cv.onpointerleave = cv.onpointercancel = function () { clearTimeout(lpT); if (cv._lp) { clearTimeout(skTipT); skTipT = setTimeout(function () { skTip.style.display = 'none'; }, 4000); } }; tl.appendChild(cv); tl.appendChild(lb); tl.appendChild(ud); skBox.appendChild(tl); skTiles.push({ k: k, cv: cv, lb: lb, drawn: false }); }); }); }
      skPaint(); };
    var skPaint = function () { skTiles.forEach(function (t3) { if (!t3.drawn) t3.drawn = skIcon(t3.k, t3.cv); var l = game.sk[t3.k] || 0; t3.cv.style.opacity = l ? '1' : '0.38'; t3.cv.style.borderColor = l ? (l >= 5 ? '#ffd36e' : '#8fe89a') : '#3a4152'; t3.lb.textContent = l ? 'Lv' + l : (SK[t3.k].name || '').slice(0, 4); t3.lb.style.color = l ? '#ffe9b0' : '#7b8397'; }); };
    /* 641번: 남은 카드 — 수 · [카드 받기](쌓인 카드를 차례로 띄움) · [−1] · [0](버림, 떠 있던 카드 화면도 닫힘) */
    var pdLab = doc.createElement('span'); pdLab.style.cssText = 'color:#ffe9b0;margin:3px 4px 0 0;'; box.appendChild(pdLab);
    /* 650번(사용자 "카드 받기·−1·0 은 필요 없는 영역인 듯 — 지워 줘"): 세 버튼을 뺐다 — 남은 카드는 [스킬 자동 분배]나 스킬 판으로 쓴다 */
    /* 649번(사용자 "스킬 자동 분배 버튼도"): 남은 카드를 한꺼번에 — 게임과 같은 카드 뽑기(_roll)에서 자동 사냥 AI 의 고르기(_autoCard)로 한 장씩. 전직 레벨인데 전직을 안 했으면 먼저 전직하라고 알린다 */
    /* 655번(사용자 "스킬 자동 분배를 누를수록 랜덤하게 자동 분배 계속 될 수 있도록"): 누를 때마다 스킬·숙련을 처음으로 돌리고 지금 레벨의 카드 전부를 새로 무작위 분배 — 누를 때마다 다른 조합 */
    var auDist = dbtn('스킬 자동 분배', function () { var n = 0, C, h0 = game.hero; if (!h0) return; if (game.lv >= GROW.classLv && !game.cls) { auDist.textContent = '스킬 자동 분배 — 먼저 전직'; return; }
      h0.maxHp = Math.max(1, h0.maxHp - (game.mast.hp || 0) * MAST.hp.v); h0.hp = Math.min(h0.hp, h0.maxHp); game._devSkStart(); game.devUsed = 0; game.devOver = 0; game.devN = (game.devN || 0) + 1;
      if (!(game.pend > 0)) { auDist.textContent = '스킬 자동 분배 — 카드 없음(레벨 ' + game.lv + ')'; return; }
      while (game.pend > 0 && n < 300) { C = game._roll(); if (!C || !C.length) break; if (C[0].cls) { auDist.textContent = '스킬 자동 분배 — 먼저 전직'; game.cards = null; return; } game._pick(game._autoCard(C)); n++; }
      game.cards = null; auDist.textContent = '스킬 자동 분배 ✓ ' + game.devN + '번째 (' + n + '장)'; });
    var pdSay = function () { pdLab.textContent = '남은 카드 ' + (game.pend || 0) + '장' + (game.devUsed ? ' · 사용 ' + game.devUsed : '') + (game.devOver ? ' · 초과 ' + game.devOver : ''); pdLab.style.color = game.devOver ? '#ff9a7a' : '#ffe9b0'; };
    skFill(); pdSay(); var skTick = setInterval(function () { if (!box.parentNode) { clearInterval(skTick); return; } skFill(); pdSay(); if (game.hero) wvSay(); if ((game.lv || 1) !== lvSeen && doc.activeElement !== lvIn) { lvSeen = game.lv || 1; lvIn.value = lvSeen; } lvSay(); }, 300);   /* 646번(사용자 "인게임 레벨과 콘솔 레벨 동기화 — 인게임에서 업하면 콘솔에도 반영"): 게임 레벨이 바뀌면 슬라이더도 따라간다(움직여 둔 값은 레벨이 바뀔 때까지 둔다) */
    /* 640번: 자동 사냥을 지켜볼 때 패널이 화면을 가린다 — 제목 줄을 누르면 접기/펴기(빠르기·무적·쿨타임·자동 사냥만 남김) */
    var keepN = 0, kids = box.children; for (var ki = 0; ki < kids.length; ki++) if (kids[ki] === auB) keepN = ki + 1; lab.style.cursor = 'pointer'; var folded = false;
    lab.onclick = function () { folded = !folded; for (var kj = keepN; kj < box.children.length; kj++) box.children[kj].style.display = folded ? 'none' : ''; say(); };
    var say0 = say; say = function () { say0(); lab.textContent += folded ? '  ▸ 펴기' : '  ▾ 접기'; };
    game.devSpeed = cur; say(); doc.body.appendChild(box);
  }
  function inviteFrom(search) {
    var q0 = {}; String(search || '').replace(/^\?/, '').split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) { try { q0[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' ')); } catch (e) {} } });
    if (!q0.inv || !INVITE.who[q0.inv]) return null;
    var nick = String(q0.by || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12);
    return { t: 0, k: q0.inv, who: (nick || '이름없는') + ' ' + INVITE.who[q0.inv] };
  }
  P._shareInfo = function () {
    var k = this.char === 'archer' ? (this.cls === 'lancer' ? 'l' : this.cls === 'marcher' ? 'r' : 'a') : this.cls === 'venom' ? 't' : this.cls === 'shadow' ? 'm' : 'd', nick = '', loc = root.location, base = INVITE.base;
    try { nick = (root.localStorage.getItem('mwdef.nick') || '').trim().slice(0, 12); } catch (e) {}
    if (/(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/.test(loc.hostname)) base = loc.origin + loc.pathname.replace(/[^\/]*$/, '') + 'i/';   /* 정적 사이트·로컬에서는 지금 주소 기준 */
    var who = (nick || '이름없는') + ' ' + INVITE.who[k];
    return { url: base + k + '.html' + (nick ? '?by=' + encodeURIComponent(nick) : ''), title: '거울전쟁 서바이벌', text: who + INVITE.josa[k] + ' 당신을 초대했습니다 — ' + (this.over === 'win' ? '10분 완주' : mmss(Math.floor(this.t)) + ' 생존') + ', 처치 ' + this.kills };
  };
  /* 공유하고 부활 (485번, 2026-12-03 사용자 "죽으면 1번만 더 부활 가능하게, 단 공유하고 부활하기로" · "죽었던 해당 단계의 첫 번째에서 부활"): 한 판에 한 번. (702번에서 바뀜 — 지금은 쓰러진 그 자리·그 시각 그대로 체력만 채우고 이어 간다.) 옛 방식: 쓰러진 웨이브의 처음으로 시계를 되돌리고 적을 지웠다.
     레벨·스킬·처치 수는 그대로, 체력 가득, 2초 무적. 실제로 보냈는지는 브라우저가 알려 주지 않는다 — 공유 시트를 끝까지 갔거나 링크가 복사되면 부활. 기록에는 '부활' 꼬리표(cards)가 붙는다 */
  P._canRevive = function () { return this.over === 'dead' && !this.revived; };
  P._revive = function () {
    if (!this._canRevive()) return; var D = this.D, T = D.time, h = this.hero;
    /* 702번(2026-12-07 사용자 "죽은 바로 그 상태와 흐름 그대로 부활하는 걸로 완화"): 시계를 되돌리거나 적을 지우지 않는다 — 쓰러진 자리에서 체력만 가득 채워 그대로 이어 간다. 바로 다시 맞지 않게 3초 무적 */
    this.revived = true; this._runSent = false; this.hurtL = []; this.hurtOpen = null;   /* 729번: 쓰러진 까닭은 쓰러진 판마다 따로 (판 전체 합계는 그대로) */ this.over = null; this.overT = 0; this.overBtns = null; h.hp = h.maxHp; h.state = 'idle'; h.at = 0; h.deadT = 0; h.fade = 0; this.invUntil = Math.max(this.invUntil, T + 3); this.atkCd = 0.4; this.stick = null; this.keys = {};
    this.tm.ult = 0; if (this.tm.ult2 > 0) this.tm.ult2 = 0;   /* 759번(2026-12-08 사용자 "부활했을 때 궁 쿨타임 리셋"): 궁극기를 바로 쓸 수 있게 */
    this._text(h.x, h.y - h.headY - 12, '부활!', '#9fe08a');
  };
  P._share = function (after) {   /* after = 공유가 끝난 뒤 할 일(부활, 485번) — 공유 시트를 취소하면 부르지 않는다 */
    var self = this, D = this.D, S = this._shareInfo(), say = function (s) { self.shareMsg = { s: s, t0: D.time }; }, nav = root.navigator || {};
    var copy = function () { var done = function () { say('초대 링크를 복사했습니다 — 카카오톡에 붙여 넣으세요'); if (after) after(); }, fail = function () { say(S.url); if (after) after(); };
      if (nav.clipboard && nav.clipboard.writeText) nav.clipboard.writeText(S.url).then(done, function () { legacy(); }); else legacy();
      function legacy() { try { var ta = document.createElement('textarea'); ta.value = S.url; ta.style.cssText = 'position:fixed;left:-999px;top:0;opacity:0'; document.body.appendChild(ta); ta.select(); var ok = document.execCommand('copy'); document.body.removeChild(ta); (ok ? done : fail)(); } catch (e) { fail(); } } };
    if (D._raceSnd) D._raceSnd('click');
    if (nav.share) { try { nav.share({ url: S.url })   /* 385번(2026-11-26 사용자 "카카오톡으로 초대할 때 메신저에 '이름없는 무사가 당신을…' 문구가 나오던데 안 나오게"): 제목·글을 함께 넘기면 메신저가 그 글을 메시지 본문으로 붙인다 — 주소만 넘겨 미리보기(제목·그림)만 보이게 */.then(function () { if (after) after(); }, function (e) { if (!e || e.name !== 'AbortError') copy(); }); } catch (e) { copy(); } } else copy();
  };
  /* 초대 토스트: 화면 위에서 내려왔다가 올라간다 — 그동안 게임은 멈춰 있고, 사라지면 시작(안내가 있으면 안내로) */
  P._drawInvite = function () {
    var D = this.D, ctx = D.ctx, W = D.W, H = D.H, I = this.invite, a = I.t, k = Math.min(1, a / INVITE.inn) * Math.min(1, Math.max(0, (INVITE.sec - a) / INVITE.out)), e = 1 - Math.pow(1 - k, 3), pw = Math.min(W - 28, 330), ph = 74, px = Math.round((W - pw) / 2), py = Math.round(-ph + (ph + Math.max(64, H * 0.16)) * e);
    ctx.fillStyle = 'rgba(4,6,10,' + (0.45 * k).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = Math.min(1, k * 1.5); D._plate(px, py, pw, ph, 8, true); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 17px MWFont,sans-serif'; ctx.fillStyle = '#ffd36e'; ctx.fillText(I.who + INVITE.josa[I.k], W / 2, py + 27, pw - 28);
    ctx.font = '13px MWFont,sans-serif'; ctx.fillStyle = '#e6ecf8'; ctx.fillText('당신을 초대했습니다', W / 2, py + 51);
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  };
  /* 끝난 화면 = 결과 리포트: 생존 시간·웨이브·처치·레벨·전직 / 준 피해·최고 한 방·치명타·받은 피해 / 가진 스킬 */
  P._drawShareMsg = function (y) { var D = this.D, ctx = D.ctx, W = D.W; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; var SM = this.shareMsg; if (SM && D.time - SM.t0 < 2.6) { var sk2 = Math.min(1, (D.time - SM.t0) / 0.15) * Math.min(1, (2.6 - (D.time - SM.t0)) / 0.4), sw2; ctx.font = 'bold 12px MWFont,sans-serif'; sw2 = ctx.measureText(SM.s).width + 28; ctx.globalAlpha = sk2; ctx.fillStyle = 'rgba(10,14,22,.92)'; ctx.fillRect(Math.round(W / 2 - sw2 / 2), y, sw2, 26); ctx.strokeStyle = '#a8823a'; ctx.lineWidth = 1; ctx.strokeRect(Math.round(W / 2 - sw2 / 2) + 0.5, y + 0.5, sw2 - 1, 25); ctx.fillStyle = '#ffe9b0'; ctx.fillText(SM.s, W / 2, y + 13); ctx.globalAlpha = 1; }   /* 공유 결과 알림(링크 복사됨 등) — 버튼 위에 잠깐 */ };
  /* 쓰러진 까닭 (729번, 2026-12-07 사용자 "죽기 직전에 어떻게 해서 데미지를 받았는지 항목(스킬이나 공격)별로, 쓰러짐 화면에서" + 참고 이미지 = 다른 게임의 죽음 요약 판, 계획 spec/DEATH-LOG-PLAN.md):
     _hitHero(dmg, src) 의 src = { w: 누가, a: 무엇으로, ic: 종류(melee·shot·magic·blast·event·rush·boss), face: 맞은 순간 그 적의 스프라이트 한 장 }.
     _hurtLog 가 감소를 다 거친 실제 피해를 센다 — 최근 것(hurtL: 10초, 적어도 열 대) + 판 전체(stat.by). 결과 카드의 '받은 피해 ▸' 줄을 누르면 _drawHurt */
  var HURT_IC = { melee: ['검', '#b4553c'], shot: ['탄', '#c8962e'], magic: ['마', '#4a78c8'], blast: ['폭', '#d0702a'], event: ['재', '#c85a2a'], rush: ['떼', '#7a808c'], boss: ['보', '#9a4ac0'], '?': ['?', '#555'] };
  var BOSS_PAT = { drake: '드래곤', bugs: '곤충 폭발', inferno: '대브레스', dash: '돌진', quake: '지진 고리', bolt: '낙뢰', spiral: '회오리 탄', wall: '불벽', orb: '마법구', tele: '순간이동 폭발', rage: '광폭 폭발', snipe: '저격', over: '탄막', turret: '포탑 탄', summon: '소환수', rain: '탄비', shot: '탄', mark: '장판' };
  P._srcU = function (u, a, ic) {
    var face = null; try { var fi = u.frameIndex(this.D.rules.tps), fr = fi >= 0 ? u.t.frames[fi] : null; if (fr) face = { img: this.D.assets.get(u.imgKey || fr[6] || ('u' + u.t.id)), f: fr }; } catch (e) { face = null; }
    return { w: (u.boss ? '우두머리 ' : u.mini ? '중간 우두머리 ' : '') + ((u.t && u.t.name) || '적'), a: a || '', ic: ic || '?', face: face };
  };
  P._srcMark = function (mq) { if (mq.bf) return null; return mq.fhell ? { w: '플레임 헬', a: '불길', ic: 'event' } : mq.storm ? { w: '마법 포격', a: '포격', ic: 'event' } : { w: '폭발', a: '장판', ic: 'blast' }; };
  P._srcBoss = function (k) { var u = this.bossF && this.bossF.u, f = u && u.t ? this._srcU(u).face : null; return { w: '보스', a: BOSS_PAT[k] || k || '공격', ic: 'boss', face: f }; };
  P._hurtLog = function (src, d, hp0, raw) {
    if (!(d > 0) || !this.hero) return; var T = this.D.time, L = this.hurtL || (this.hurtL = []), s = src || { w: '알 수 없음', a: '', ic: '?' }, last = L[L.length - 1];
    if (!src && !this._hurtWarn && /[?&]dev=1(&|$)/.test(root.location.search || '')) { this._hurtWarn = 1; try { console.warn('[729] 출처 없는 피해', d, new Error().stack); } catch (e) { /* 없음 */ } }
    if (last && s.ic === 'rush' && last.ic === 'rush' && T - last.t < 0.5) { last.d += d; last.raw += raw || d; last.t = T; }   // 돌진 떼 닳기는 틱이 촘촘해서 0.5초 안에 이어지면 한 대로
    else L.push({ t: T, w: s.w, a: s.a, ic: s.ic, face: s.face, d: d, raw: raw || d, hp0: hp0, mx: this.hero.maxHp });
    while (L.length > 10 && (T - L[0].t > 10 || L.length > 40)) L.shift();
    var A = this.stat.by || (this.stat.by = {}), key = s.w + '|' + s.a, e = A[key] || (A[key] = { w: s.w, a: s.a, ic: s.ic, face: s.face, d: 0, c: 0 }); e.d += d; e.c++; if (s.face) e.face = s.face;
  };
  P._hurtCan = function () { return this.over === 'dead' && !!(this.hurtL && this.hurtL.length); };
  P._hurtKill = function () { var L = this.hurtL, e = L && L[L.length - 1]; return e ? { w: e.w, a: e.a, ov: e.raw - e.hp0 } : null; };
  P._hurtFace = function (fc, ic, x, y, s) {   // 적 얼굴: 맞은 순간의 스프라이트에서 위쪽 정사각형을 잘라 — 서바이벌 전용판은 초상화 그림(portraits.png)을 받지 않는다
    var ctx = this.D.ctx, C = HURT_IC[ic] || HURT_IC['?'], im = fc && fc.img;
    ctx.fillStyle = '#140e09'; ctx.fillRect(x, y, s, s);
    if (im && (im.naturalWidth || im.width)) { var f = fc.f, sq = Math.min(f[2], f[3]); ctx.save(); ctx.beginPath(); ctx.rect(x, y, s, s); ctx.clip(); ctx.imageSmoothingEnabled = true; try { ctx.drawImage(im, f[0] + (f[2] - sq) / 2, f[1], sq, sq, x, y, s, s); } catch (e) { /* 그림 없음 */ } ctx.restore(); }
    else { ctx.fillStyle = C[1]; ctx.globalAlpha = 0.35; ctx.fillRect(x, y, s, s); ctx.globalAlpha = 1; ctx.fillStyle = '#ffe9c8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold ' + Math.round(s * 0.5) + 'px MWFont,sans-serif'; ctx.fillText(C[0], x + s / 2, y + s / 2 + 1); }
    ctx.strokeStyle = '#7a5a30'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
  };
  P._hurtChip = function (ic, x, y, s) { var ctx = this.D.ctx, C = HURT_IC[ic] || HURT_IC['?']; ctx.fillStyle = C[1]; ctx.fillRect(x, y, s, s); ctx.strokeStyle = '#1a120a'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1); ctx.fillStyle = '#fff4dc'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold ' + Math.round(s * 0.72) + 'px MWFont,sans-serif'; ctx.fillText(C[0], x + s / 2, y + s / 2 + 1); };
  P._drawHurt = function () {   /* 판 높이 400: 제목 · 위 두 칸(적마다 한 줄 칸에 얼굴·이름·비율·공격별 막대를 묶음) · 요약 · 막대 · 얼굴 · 고른 한 대 · 탭 — 글은 판 폭에 맞춰 자른다 */
    var D = this.D, ctx = D.ctx, W = D.W, H = D.H, HO = this.hurtOpen, self = this, whole = HO.tab === 1, L = (this.hurtL || []).slice(-10), i;
    var pw = Math.min(340, W - 16), ph = 400, px = Math.round((W - pw) / 2), py = Math.max(12, Math.round((H - ph) / 2)), fmt = function (v) { return Math.round(v).toLocaleString(); };
    var fit = function (t, w) { if (ctx.measureText(t).width <= w) return t; while (t.length > 1 && ctx.measureText(t + '…').width > w) t = t.slice(0, -1); return t + '…'; };
    HO.box = { x: px, y: py, w: pw, h: ph }; HO.bars = [];
    ctx.fillStyle = 'rgba(4,6,10,.62)'; ctx.fillRect(0, 0, W, H); D._plate(px, py, pw, ph, 8, false);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.font = 'bold 17px MWFont,sans-serif'; ctx.fillStyle = '#ffd36e'; ctx.fillText('받은 피해', W / 2, py + 24);
    HO.close = { x: px + pw - 60, y: py + 11, w: 48, h: 26 }; D._plate(HO.close.x, HO.close.y, HO.close.w, HO.close.h, 4, false); ctx.font = 'bold 12px MWFont,sans-serif'; ctx.fillStyle = '#ffd36e'; ctx.fillText('닫기', HO.close.x + 24, HO.close.y + 13);
    var src = whole ? Object.keys(this.stat.by || {}).map(function (k) { return self.stat.by[k]; }) : L, tot = 0, G = {}, gl;
    src.forEach(function (e) { tot += e.d; var g = G[e.w] || (G[e.w] = { w: e.w, d: 0, ic: e.ic, face: null, sub: {} }); g.d += e.d; if (e.face) g.face = e.face; g.sub[e.a] = (g.sub[e.a] || 0) + e.d; });
    gl = Object.keys(G).map(function (k) { return G[k]; }).sort(function (a, b) { return b.d - a.d; });
    // ① 가장 아팠던 둘 — 한 칸 = [얼굴] [이름 ……… 58%] / [공격별 막대 한 줄] (얼굴 둘레의 비율 원은 사용자 지시로 뺐다)
    var ix = px + 14, iw = pw - 28;
    gl.slice(0, 2).forEach(function (g, n) {
      var ry = py + 46 + n * 44, fs = 30, pct = tot ? g.d / tot : 0, fx = ix + 5, fy = ry + 5, tx = fx + fs + 10, tw = ix + iw - 8 - tx;
      ctx.fillStyle = 'rgba(20,13,8,.55)'; ctx.fillRect(ix, ry, iw, 40); ctx.strokeStyle = 'rgba(122,90,48,.6)'; ctx.lineWidth = 1; ctx.strokeRect(ix + 0.5, ry + 0.5, iw - 1, 39);
      self._hurtFace(g.face, g.ic, fx, fy, fs);
      ctx.font = 'bold 15px MWFont,sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = '#ffb4a8'; var pt = Math.round(pct * 100) + '%'; ctx.fillText(pt, tx + tw, ry + 12); var ptw = ctx.measureText(pt).width;
      ctx.font = 'bold 12px MWFont,sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffe9b0'; ctx.fillText(fit(g.w, tw - ptw - 8), tx, ry + 12);
      var subs = Object.keys(g.sub).map(function (a) { return [a, g.sub[a]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 3), sx = tx, sy = ry + 29, sw = tw;
      subs.forEach(function (sb) { var w = Math.max(18, Math.round(sw * (g.d ? sb[1] / g.d : 0))); ctx.fillStyle = 'rgba(200,110,60,.55)'; ctx.fillRect(sx, sy - 6, w - 2, 12); ctx.font = '10px MWFont,sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff1d6'; ctx.fillText(fit((sb[0] || '공격') + ' ' + fmt(sb[1]), w - 6), sx + 3, sy); sx += w; });
    });
    if (!gl.length) { ctx.textAlign = 'center'; ctx.font = '12px MWFont,sans-serif'; ctx.fillStyle = '#8f8670'; ctx.fillText('기록 없음', W / 2, py + 90); }
    // ② 가운데
    var cy = py + 148; ctx.textAlign = 'center'; ctx.font = 'bold 13px MWFont,sans-serif'; ctx.fillStyle = '#dfe6f5';
    if (whole) {
      ctx.fillText(fit('판 전체 — 받은 피해 ' + fmt(tot), pw - 24), W / 2, cy);
      var rowsW = Object.keys(this.stat.by || {}).map(function (k) { return self.stat.by[k]; }).sort(function (a, b) { return b.d - a.d; }), shown = rowsW.slice(0, 6), rest = rowsW.slice(6).reduce(function (a, e) { return a + e.d; }, 0);
      if (rest > 0) shown.push({ w: '그 밖', a: '', ic: '?', d: rest, c: 0 });
      shown.forEach(function (e, n) {
        var ry = cy + 24 + n * 26, bx = px + 46, bw = pw - 60, pct = tot ? e.d / tot : 0; self._hurtFace(e.face, e.ic, px + 18, ry - 11, 22);
        ctx.fillStyle = 'rgba(90,60,30,.5)'; ctx.fillRect(bx, ry - 10, bw, 20); ctx.fillStyle = 'rgba(192,57,43,.7)'; ctx.fillRect(bx, ry - 10, Math.max(2, bw * pct), 20);
        ctx.font = '11px MWFont,sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = '#fff1d6'; var rt = fmt(e.d) + ' ' + Math.round(pct * 100) + '%'; ctx.fillText(rt, bx + bw - 5, ry); var rtw = ctx.measureText(rt).width;
        ctx.textAlign = 'left'; ctx.fillText(fit(e.w + (e.a ? ' · ' + e.a : '') + (e.c ? ' ×' + e.c : ''), bw - rtw - 16), bx + 5, ry); });
    } else if (L.length) {
      var tEnd = L[L.length - 1].t, span = tEnd - L[0].t; ctx.fillText(fit(L.length + '대' + (span >= 0.05 ? ', ' + span.toFixed(1) + '초 동안' : '') + ' 피해 ' + fmt(tot), pw - 24), W / 2, cy);
      var gx = px + 30, gw = pw - 44, gy = cy + 16, gh = 96, n0 = L.length, slot = gw / 10, bw2 = Math.min(22, slot - 6), x0 = gx + (10 - n0) * slot / 2;
      ctx.fillStyle = 'rgba(10,7,4,.55)'; ctx.fillRect(gx, gy, gw, gh); ctx.strokeStyle = 'rgba(168,130,58,.35)'; ctx.lineWidth = 1; for (i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(gx, gy + Math.round(gh * i / 4) + 0.5); ctx.lineTo(gx + gw, gy + Math.round(gh * i / 4) + 0.5); ctx.stroke(); }
      ctx.save(); ctx.translate(px + 18, gy + gh / 2); ctx.rotate(-1.5708); ctx.textAlign = 'center'; ctx.font = '10px MWFont,sans-serif'; ctx.fillStyle = '#8f8670'; ctx.fillText('체력', 0, 0); ctx.restore();
      var fs2 = Math.min(26, Math.floor(slot) - 4);
      L.forEach(function (e, n) {
        var bx = Math.round(x0 + n * slot + (slot - bw2) / 2), top = Math.max(0, Math.min(1, e.hp0 / e.mx)), dm = Math.max(0, Math.min(top, e.d / e.mx)), yTop = gy + gh * (1 - top), yCut = gy + gh * (1 - top + dm), kill = n === n0 - 1, sel = HO.sel === n;
        ctx.fillStyle = '#2f7a3c'; ctx.fillRect(bx, yCut, bw2, gy + gh - yCut); ctx.fillStyle = '#b8322a'; ctx.fillRect(bx, yTop, bw2, Math.max(2, yCut - yTop)); ctx.fillStyle = '#ffffff'; ctx.fillRect(bx, Math.round(yCut), bw2, 1);
        if (kill || sel) { var yb = Math.min(yTop, gy + gh - 2); ctx.strokeStyle = sel ? '#ffffff' : '#ffd36e'; ctx.lineWidth = 1.5; ctx.strokeRect(bx - 1.5, yb - 1.5, bw2 + 3, gy + gh - yb + 3); }
        ctx.textAlign = 'center'; ctx.font = '9px MWFont,sans-serif'; ctx.fillStyle = kill ? '#ffd36e' : '#a8a08c'; ctx.fillText(kill ? '결정타' : (tEnd - e.t).toFixed(1) + 's', bx + bw2 / 2, gy + gh + 9);
        var fx = Math.round(bx + bw2 / 2 - fs2 / 2), fy = gy + gh + 18; self._hurtFace(e.face, e.ic, fx, fy, fs2); if (e.face) self._hurtChip(e.ic, fx + fs2 - 10, fy + fs2 - 9, 11);
        HO.bars.push({ x: x0 + n * slot, y: gy, w: slot, h: gh + 18 + fs2 + 4, n: n });
      });
      var se = HO.sel >= 0 ? L[HO.sel] : L[n0 - 1], dy2 = gy + gh + 18 + fs2 + 16; ctx.textAlign = 'center'; ctx.font = '12px MWFont,sans-serif'; ctx.fillStyle = HO.sel >= 0 ? '#ffffff' : '#ffd36e';
      ctx.fillText(fit((HO.sel >= 0 && HO.sel !== n0 - 1 ? (tEnd - se.t).toFixed(1) + '초 전 · ' : '결정타 · ') + se.w + ' ' + se.a + ' · ' + fmt(se.d) + (se.raw > se.hp0 ? ' (오버킬 ' + fmt(se.raw - se.hp0) + ')' : ''), pw - 28), W / 2, dy2);
      ctx.font = '10px MWFont,sans-serif'; ctx.fillStyle = '#7f7866'; ctx.fillText(fit('막대를 누르면 그 한 대 · 붉은 칸 = 피해', pw - 28), W / 2, dy2 + 17);
    }
    // 탭
    var tw2 = Math.min(120, Math.floor((pw - 40) / 2)), tx0 = Math.round(W / 2 - tw2 - 4); HO.tabs = [];
    ['마지막 열 대', '판 전체'].forEach(function (nm, n) { var b = { x: tx0 + n * (tw2 + 8), y: py + ph - 44, w: tw2, h: 30, n: n }; HO.tabs.push(b); D._plate(b.x, b.y, b.w, b.h, 4, HO.tab === n); ctx.textAlign = 'center'; ctx.font = 'bold 12px MWFont,sans-serif'; ctx.fillStyle = HO.tab === n ? '#ffd36e' : '#a08f6c'; ctx.fillText(nm, b.x + b.w / 2, b.y + 15); });
    ctx.textAlign = 'left';
  };
  P._hurtTap = function (x, y) {
    var HO = this.hurtOpen, i; if (!HO || !HO.box) return;
    if (inBox(HO.close, x, y) || !inBox(HO.box, x, y)) { this.hurtOpen = null; return; }
    for (i = 0; i < (HO.tabs || []).length; i++) if (inBox(HO.tabs[i], x, y)) { HO.tab = HO.tabs[i].n; HO.sel = -1; return; }
    for (i = 0; i < (HO.bars || []).length; i++) if (inBox(HO.bars[i], x, y)) { HO.sel = HO.sel === HO.bars[i].n ? -1 : HO.bars[i].n; return; }
  };
  P._drawOver = function () {
    var D = this.D, ctx = D.ctx, W = D.W, H = D.H, self = this, win = this.over === 'win', al = Math.min(1, this.overT / 0.6), ST = this.stat, pw = Math.min(330, W - 28), px = Math.round((W - pw) / 2), i;
    var all = this._skList(), per = Math.floor((pw - 28) / 40), srows = Math.ceil(all.length / per), ph = 280 + srows * 46 + 216 + (this._canRevive() ? 50 : 0), py = Math.max(24, Math.round((H - ph) / 2));
    ctx.fillStyle = 'rgba(4,6,10,' + (0.74 * al).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); if (this.overT < 0.6) { this.overBtns = null; return; }
    D._plate(px, py, pw, ph, 8, false); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 22px MWFont,sans-serif'; ctx.fillStyle = win ? '#ffd36e' : '#ffb4a8'; ctx.fillText(this.bossKill ? '보스전 클리어' : win ? '10분을 버텼습니다' : this.cleared ? '보스전에서 쓰러졌습니다' : '쓰러졌습니다', W / 2, py + 34);
    var BO = this.bossF, rows = [BO && BO.u ? (this.bossKill ? ['보스전 클리어', mmss(BO.sec || 0)] : ['보스전 피해', Math.round(BO.u.life0 - Math.max(0, BO.u.life)).toLocaleString() + '  (' + Math.round((1 - Math.max(0, BO.u.life) / BO.u.life0) * 100) + '%)']) : ['생존 시간', mmss(Math.floor(this.t))], ['웨이브', this._shown() + ' / ' + CFG.SHOWN],   /* 410번(2026-11-26 사용자 "쓰러졌습니다에서 웨이브 다음 '적 레벨 85%' 의미가 뭐야? 빼면 안 됨?"): 결과 카드에서 적 레벨 계수 표시를 뺐다 */ ['처치', this.kills + (ST.boss ? '  (우두머리 ' + ST.boss + ')' : '')], ['레벨', this.lv + (this.cls ? '  ·  ' + CLS[this.cls].name : '')],
      ['준 피해', Math.round(ST.dealt).toLocaleString()], ['최고 한 방', ST.maxHit.toLocaleString()], ['치명타 / 더블', ST.crit + ' / ' + ST.dbl], ['받은 피해', Math.round(ST.taken).toLocaleString() + (this._hurtCan() ? '  ▸' : '')]]; this.overHurt = null;
    ctx.font = '13px MWFont,sans-serif';
    for (i = 0; i < rows.length; i++) { var ry = py + 68 + i * 24; ctx.textAlign = 'left'; ctx.fillStyle = '#9aa3b8'; ctx.fillText(rows[i][0], px + 24, ry); ctx.textAlign = 'right'; ctx.fillStyle = i < 4 ? '#ffe9b0' : '#dfe6f5'; ctx.fillText(rows[i][1], px + pw - 24, ry);
      if (i === 3) { ctx.fillStyle = 'rgba(168,130,58,.5)'; ctx.fillRect(px + 20, ry + 12, pw - 40, 1); }
      if (rows[i][0] === '받은 피해' && this._hurtCan()) { this.overHurt = { x: px + 14, y: ry - 12, w: pw - 28, h: 24 }; ctx.fillStyle = 'rgba(255,180,168,.08)'; ctx.fillRect(px + 16, ry - 11, pw - 32, 22); } }
    var KB = this._hurtCan() ? this._hurtKill() : null; if (KB) { ctx.textAlign = 'center'; ctx.font = '11px MWFont,sans-serif'; ctx.fillStyle = '#d8a49a'; ctx.fillText('결정타 — ' + KB.w + ' ' + KB.a + (KB.ov > 0 ? '  (오버킬 ' + Math.round(KB.ov).toLocaleString() + ')' : ''), W / 2, py + 54); }   /* 729번 */
    var sy = py + 68 + rows.length * 24 + 10, IC = D.data.fx.icon, icons = D.assets.get('acticons');
    ctx.textAlign = 'left'; ctx.fillStyle = '#9aa3b8'; ctx.fillText('스킬', px + 24, sy); ctx.textAlign = 'right'; ctx.font = '11px MWFont,sans-serif'; ctx.fillStyle = '#6f7890'; ctx.fillText('길게 누르면 설명', px + pw - 24, sy); ctx.font = '13px MWFont,sans-serif'; this.overSk = [];   /* 380번: 스킬 그림을 길게 누르면 단계·설명(_drawInfo) */
    all.forEach(function (k, n) { var bx = px + 16 + (n % per) * 40, by = sy + 14 + Math.floor(n / per) * 46, fi = SK[k].icon * 2; self.overSk.push({ x: bx, y: by, w: 36, h: 40, key: k }); if (artOf(SK[k], self._evo(k))) skArt(SK[k], ctx, bx, by + 1, 34, 34, self._evo(k)); else if (icons && IC) ctx.drawImage(isPas(SK[k]) ? greenSheet(icons) : icons, (fi % IC.cols) * IC.w, Math.floor(fi / IC.cols) * IC.h, IC.w, IC.h, bx, by, 34, 37);
      ctx.font = 'bold 10px MWFont,sans-serif'; ctx.textAlign = 'right'; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(self.sk[k], bx + 34, by + 32); ctx.fillStyle = self._evo(k) ? '#ffd36e' : '#fff'; ctx.fillText(self.sk[k], bx + 34, by + 32); });
    var rk = D._rankShow && D.constructor.RANK && D.constructor.RANK.surv ? this._rankRes() : null, bts = (this._canRevive() ? [['revive', '공유하고 부활하기 (1회)']] : []).concat(rk ? [['rank', rk.res ? '기록 올리기 · 명예의 전당' : '명예의 전당 보기']] : []).concat([['share', '공유하기'], ['retry', '다시 하기'], ['exit', SURV_ONLY ? '캐릭터 선택으로' : '모드 선택으로']]), by0 = py + ph - 12 - bts.length * 50; this.overBtns = []; ctx.textAlign = 'center';
    for (i = 0; i < bts.length; i++) { var b = { x: px + 14, y: by0 + i * 50, w: pw - 28, h: 42, act: bts[i][0] }; this.overBtns.push(b); D._plate(b.x, b.y, b.w, b.h, 5, b.act === 'rank' && !!rk.res); ctx.font = 'bold 14px MWFont,sans-serif'; ctx.fillStyle = b.act === 'rank' && rk.res ? '#ffd36e' : b.act === 'share' ? '#ffe08a' : b.act === 'revive' ? '#9fe08a' : '#dfe6f5'; ctx.fillText(bts[i][1], b.x + b.w / 2, b.y + b.h / 2); }
    this._drawShareMsg(by0 - 34);
    /* 688번: 결과 판 오른쪽 위 대화 단추 + 이 판의 기록을 기기에 남긴다(대화방 말풍선 꼬리표의 '최고') — 시험용 주소의 판은 남기지 않는다 */
    var CC = chatC(); this.chatOverBtn = CC ? this._chatBtn(px + pw - 44, py + 9, 36, 28) : null;
    if (CC && !this._bestNoted) { this._bestNoted = true; var rr = this._rankRes(); if (rr && rr.res) CC.noteBest(rr.res.time); else if (rr && !/시험용/.test(rr.msg || '')) CC.noteBest(Math.floor(this.t)); }
    ctx.textAlign = 'left';
  };
  /* 피해 숫자 (2026-11-19 사용자 요청 — 붉은보석처럼 그림 숫자): 글꼴로 매번 쓰지 않고, 굵은 기울임 숫자 0~9 를 색별로 한 장(시트)에 구워 두고 그림으로 찍는다.
     보통 = 흰색 · 치명타 = 노랑 · 더블 크리티컬 = 붉은색. 뜨는 순간 크게 튀었다가 제 크기로 줄고, 위로 떠오르며 사라진다. 그림은 이 게임에서 그린 것(붉은보석의 그림이 아니다) */
  var NUM_SX = +(/[?&]numsx=([\d.]+)/.exec(root.location && root.location.search || '') || [])[1] || 0.84;   /* 데미지 숫자 가로 배율 (630번, 시험 ?numsx=) */
  P._numSheet = function (k) {
    var N = NUM[k]; if (N.cv) return N;
    var K = 3, fs = N.size * K, cv = document.createElement('canvas'), g = cv.getContext('2d'), font = 'italic bold ' + fs + 'px Arial, "Helvetica Neue", Helvetica, MWFont,sans-serif', i, SX = NUM_SX;   /* 630번(사용자 "데미지 숫자가 너무 굵어서 좀 더 얇고 좁게"): Arial Black 900 → Arial 굵게(700), 가로 SX 배로 눌러 좁게 */
    g.font = font; var cw = 0; for (i = 0; i < 10; i++) cw = Math.max(cw, g.measureText(String(i)).width); cw = Math.ceil(cw * SX + K * 4); var ch = Math.ceil(fs * 1.25);
    cv.width = cw * 10; cv.height = ch; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (i = 0; i < 10; i++) { var x = i * cw + cw / 2, y = ch / 2 + K, gr = g.createLinearGradient(0, ch * 0.18, 0, ch * 0.88); gr.addColorStop(0, N.top); gr.addColorStop(0.55, N.mid); gr.addColorStop(1, N.bot);
      g.save(); g.translate(x, 0); g.scale(SX, 1); g.translate(-x, 0);   /* 글자만 가로로 눌러 그린다 (칸 너비는 위에서 SX 만큼) */
      g.fillStyle = '#000'; g.fillText(String(i), x + K * 1.2, y + K * 1.4); g.lineWidth = K * 0.9; g.strokeStyle = '#000'; g.strokeText(String(i), x, y); g.fillStyle = gr; g.fillText(String(i), x, y);   // 오른쪽 아래 검은 그림자(한 겹) + 가는 테 — 630번: 그림자 두 겹 → 한 겹, 테 1.1 → 0.9
      g.beginPath(); g.rect(x - cw / SX / 2, 0, cw / SX, ch * 0.5); g.clip(); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillText(String(i), x, y); g.restore(); }   // 윗부분 광택
    N.cv = cv; N.cw = cw / K; N.ch = ch / K; N.K = K; return N;
  };
  P._drawNums = function () {
    var D = this.D, ctx = D.ctx, T = D.time, i, j;
    for (i = 0; i < this.nums.length; i++) { var n = this.nums[i], N = this._numSheet(n.k), t = T - n.t0, k = t / N.life, s = String(n.v);
      n.sc = n.sc == null ? 1 : n.sc + ((n.old ? 0.62 : 1) - n.sc) * 0.3; n.ly = n.ly == null ? 0 : n.ly + (n.lift - n.ly) * 0.35;   // 밀려 올라가며 작아지는 것은 부드럽게
      var pop = (t < 0.09 ? 1.9 - 10 * t : 1) * n.sc, adv = N.cw * 0.6 * pop, w = adv * (s.length - 1) + N.cw * pop;
      var y = n.y - n.ly - N.rise * k - N.ch * pop / 2, x = n.x - w / 2; ctx.globalAlpha = (k > 0.7 ? Math.max(0, (1 - k) / 0.3) : 1) * (n.old ? 0.85 : 1);
      for (j = 0; j < s.length; j++) { var dg = s.charCodeAt(j) - 48; ctx.drawImage(N.cv, dg * N.cw * N.K, 0, N.cw * N.K, N.ch * N.K, x + j * adv, y, N.cw * pop, N.ch * pop); }
      if (N.label) { var lp = n.old ? 0.8 : 1; ctx.font = 'italic 900 ' + Math.round((N.lsz || 9) * lp) + 'px "Arial Black", Impact, MWFont,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = N.lw || 2.5; ctx.strokeStyle = N.lstk || 'rgba(80,0,20,.9)'; ctx.strokeText(N.label, n.x, y + N.ch * pop + 4); ctx.fillStyle = N.lcol || '#ffd6e6'; ctx.fillText(N.label, n.x, y + N.ch * pop + 4); ctx.textAlign = 'left'; } }   // "Double Critical!!" 은 숫자 아래에 작게
    ctx.globalAlpha = 1;
  };
  P._drawStick = function () {
    var S = this.stick, ctx = this.D.ctx; if (!S) return;
    var dx = S.x - S.x0, dy = S.y - S.y0, m = Math.hypot(dx, dy), R = CFG.STICK.r, k = m > R ? R / m : 1;
    ctx.save(); ctx.globalAlpha = 0.28; ctx.fillStyle = '#0b0d12'; ctx.beginPath(); ctx.arc(S.x0, S.y0, R + 6, 0, 6.3); ctx.fill();
    ctx.globalAlpha = 0.5; ctx.strokeStyle = '#e6c476'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.globalAlpha = 0.6; ctx.fillStyle = '#e6c476'; ctx.beginPath(); ctx.arc(S.x0 + dx * k, S.y0 + dy * k, 16, 0, 6.3); ctx.fill(); ctx.restore();
  };
  /* HUD: 위 = 경험치 막대(폭 전체) + [남은 시간 · 처치 수 · 설정], 아래 = 가진 스킬 칸 6 + 축지법 칸. 가운데는 비운다 (전장을 가리지 않게) */
  P._layout = function () {
    var D = this.D, W = D.W, H = D.H - Math.round(this.padH || 0), S = CFG.SAFE, sw = 34, gap = 4, by = H - (this.padH ? 6 : S.bottom) - sw - 4, i;   /* 보스전의 방향키 판(padH)이 올라오면 스킬 줄·단추가 그만큼 위로 */
    this.xpBox = { x: 8, y: S.top, w: W - 16, h: 9 };   /* 590번(사용자 "경험치 바가 두껍지 않아도 됨. 얇게 한 뒤 그만큼 상단으로"): 13 → 9, 아랫줄(단추·글자)도 4 올림 */
    this.menuBtn = { x: W - 8 - 46, y: S.top + 15, w: 46, h: 25 }; this.sndBtn = { x: W - 8 - 46 - 4 - 25, y: S.top + 15, w: 25, h: 25 };   /* 556번: 소리 켬/끔 — 메뉴 단추 왼쪽의 작은 단추 */   /* 551번: 경험치 막대가 두꺼워져(13) 붙어 보여 6 내림 — 글자 줄(ty)도 같이 */
    this.slots = []; for (i = 0; i < CFG.SLOTS; i++) this.slots.push({ x: 8 + i * (sw + gap), y: by, w: sw, h: sw });
    this.blinkBtn = { x: W - 8 - 44, y: by - 10, w: 44, h: 44 };
    this.ultBtn = { x: W - 8 - 44 - 50, y: by - 10, w: 44, h: 44 }; this.ult2Btn = { x: W - 8 - 44 - 100, y: by - 10, w: 44, h: 44 };   /* 둘째 궁극기 칸 (그 왼쪽) */   // 궁극기 칸 (축지법 칸 왼쪽)
    this.hudBot = by - 36;   // 스킬 줄 + 그 위의 패시브 작은 칸                                   // 이 아래는 조작 영역이 아니다 (스킬 줄)
  };
  /* 경험치 줄의 채움 그림(551번, 사용자가 붉은보석 HUD 의 초록 줄을 보여 주며 "그림자나 질감 같은 느낌"): 위는 빛나고 아래는 그늘진 둥근 줄 + 세로로 고르지 않은 결. 한 번 만들어 이어 붙인다 */
  var XPT = null; function xpTex(h) { if (XPT && XPT.height === h) return XPT; var c = document.createElement('canvas'), g, gr, x, r = 7; c.width = 160; c.height = h; g = c.getContext('2d'); gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#2f6fd0'); gr.addColorStop(0.22, '#c9ecff'); gr.addColorStop(0.45, '#4f9cf0'); gr.addColorStop(0.75, '#1f4fa8'); gr.addColorStop(1, '#0b2358'); g.fillStyle = gr; g.fillRect(0, 0, 160, h);
    for (x = 0; x < 160; x++) { r = (r * 73 + 41) % 251; var a = (r / 251 - 0.5) * 0.34; g.fillStyle = a > 0 ? 'rgba(255,255,255,' + a.toFixed(3) + ')' : 'rgba(0,0,20,' + (-a).toFixed(3) + ')'; g.fillRect(x, 0, 1, h); }
    return (XPT = c); }
  var SPK = ['...#...', '..##.#.', '####..#', '####..#', '####..#', '..##.#.', '...#...'];   /* 556번: 소리 단추의 스피커 (7×7 점 그림) — 끄면 어둡게 + 빗금 */
  var SKULL = ['.#####.', '#######', '#.###.#', '#.###.#', '###.###', '.#####.', '.#.#.#.'];   /* HUD 처치 수 옆의 해골 (7×7 점 그림) */
  P._drawHud = function () {
    var D = this.D, ctx = D.ctx, W = D.W, X = (this._layout(), this.xpBox), i;
    var g = ctx.createLinearGradient(0, 0, 0, 62); g.addColorStop(0, 'rgba(5,6,10,.7)'); g.addColorStop(1, 'rgba(5,6,10,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, 62);
    // 경험치 막대 + 레벨
    /* 551번(사용자 "인게임 상단의 경험치 바도 게임스러운 아트로"): 원작 창의 청동 테(_plate) 안에 검은 홈 + 이어진 푸른 줄(토막 낸 것은 사용자가 "점선 느낌"이라 반려) — 전에는 얇은 금색 선 네모에 단색 파랑 */
    D._plate(X.x, X.y, X.w, X.h, 3, false); var xi = X.x + 3, yi = X.y + 3, wi = X.w - 6, hi = X.h - 6, xf = Math.round(wi * Math.min(1, this.exp / this.expNeed)), xg = ctx.createLinearGradient(0, yi, 0, yi + hi);
    xg.addColorStop(0, '#020305'); xg.addColorStop(1, '#141a26'); ctx.fillStyle = xg; ctx.fillRect(xi, yi, wi, hi);   /* 빈 홈: 위가 더 어둡다(안으로 파인 느낌) */
    if (xf > 0) { ctx.save(); ctx.beginPath(); ctx.rect(xi, yi, xf, hi); ctx.clip(); var xt = xpTex(hi); for (i = 0; i < xf; i += xt.width) ctx.drawImage(xt, xi + i, yi); ctx.restore();
      ctx.fillStyle = 'rgba(210,240,255,.9)'; ctx.fillRect(xi + xf - 1, yi, 1, hi); ctx.fillStyle = 'rgba(120,190,255,.35)'; ctx.fillRect(xi + xf - 3, yi, 2, hi); }   /* 찬 곳의 끝: 밝은 날 */
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(xi, yi, wi, 1);   /* 테가 드리우는 그림자 */
    ctx.textBaseline = 'middle'; ctx.font = 'bold 15px MWFont,sans-serif';
    var ty = X.y + 28, txt = function (s, x, al, col) { ctx.textAlign = al; ctx.fillStyle = '#000'; ctx.fillText(s, x + 1, ty + 1); ctx.fillStyle = col; ctx.fillText(s, x, ty); };
    txt(this.bossF ? mmss(Math.floor(D.time - this.bossF.in0)) : mmss(CFG.TIME - this.t), 10, 'left', '#ffe9b0'); var kx = Math.round(W / 2 - (ctx.measureText(this.kills).width - 13) / 2); ctx.fillStyle = '#000';   /* 552번: 해골+숫자 묶음을 가운데로 */ for (i = 0; i < 2; i++) { SKULL.forEach(function (r, y) { for (var x = 0; x < 7; x++) if (r.charAt(x) === '#') ctx.fillRect(kx - 13 + x * 1.5 + (1 - i), ty - 6 + y * 1.5 + (1 - i), 1.5, 1.5); }); ctx.fillStyle = '#dfe6f5'; } txt(this.kills, kx, 'left', '#dfe6f5');   /* 546번: '처치' 글자 대신 해골 그림 + 숫자 */
    var wn = this._shown(), wr = this.bossF || this._rage(); for (i = 0; i < CFG.SHOWN; i++) { var px = 70 + i * 9, on = wr || i < wn; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.moveTo(px, ty - 5); ctx.lineTo(px + 5, ty); ctx.lineTo(px, ty + 5); ctx.lineTo(px - 5, ty); ctx.closePath(); ctx.fill(); ctx.fillStyle = wr ? '#ff5a3a' : on ? '#e6c476' : '#4a3f2a'; ctx.beginPath(); ctx.moveTo(px, ty - 3.5); ctx.lineTo(px + 3.5, ty); ctx.lineTo(px, ty + 3.5); ctx.lineTo(px - 3.5, ty); ctx.closePath(); ctx.fill(); }   /* 546번: '웨이브 n/7'·'적 Lv' 글자 대신 마름모 일곱 — 지나온 만큼 금빛, 최후 3분·보스전은 전부 붉게. 적 레벨 숫자는 뺐다 */
    // 알림 한 줄 (웨이브·우두머리): 위쪽 띠 바로 아래에 작고 짧게
    var BN = this.banner, bt = BN ? D.time - BN.t0 : 9, bl = BN && BN.life || 2.2; if (BN && bt < bl) { ctx.globalAlpha = Math.min(1, bt / 0.2, (bl - bt) / 0.5);   /* 622번: 알림마다 life(초) — 없으면 2.2초 */ ctx.font = 'bold 14px MWFont,sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(BN.s, W / 2, X.y + 60); ctx.fillStyle = BN.col; ctx.fillText(BN.s, W / 2, X.y + 60); ctx.globalAlpha = 1; }
    // 화면 밖 우두머리: 가장자리에 붉은 화살표
    var Zm = CFG.ZOOM, hx0 = W / 2, hy0 = D.H * CFG.HERO_Y, F = this.foes;
    for (i = 0; i < F.length; i++) { var bo = F[i]; if (!bo.boss || bo.state === 'dead') continue; var sx = hx0 + (bo.x - this.cam.x) * Zm, sy = hy0 + (bo.y - this.cam.y) * Zm;
      if (sx > 16 && sx < W - 16 && sy > 70 && sy < this.hudBot - 10) continue; var ax = Math.max(18, Math.min(W - 18, sx)), ay = Math.max(74, Math.min(this.hudBot - 14, sy)), an = Math.atan2(sy - ay, sx - ax), pu = 0.6 + 0.4 * Math.sin(D.time * 7);
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(an); ctx.globalAlpha = pu; ctx.fillStyle = '#ff5a3a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -8); ctx.lineTo(-2, 0); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
    var SH3 = this.shrine; if (SH3) { var s3x = hx0 + (SH3.x - this.cam.x) * Zm, s3y = hy0 + (SH3.y - this.cam.y) * Zm; if (!(s3x > 16 && s3x < W - 16 && s3y > 70 && s3y < this.hudBot - 10)) { var a3x = Math.max(18, Math.min(W - 18, s3x)), a3y = Math.max(104 /* 위쪽 알림 글 아래 (578번) */, Math.min(this.hudBot - 14, s3y)), a3 = Math.atan2(s3y - a3y, s3x - a3x);   /* 화면 밖 성소: 가장자리에 종류 색 화살표 */
        var K4 = CFG.SHRINE.kinds[SH3.k], left3 = CFG.SHRINE.life - (D.time - SH3.t0), al3 = left3 < CFG.SHRINE.warn ? (Math.floor(D.time * 6) % 2 ? 1 : 0.35) : 0.8 + 0.2 * Math.sin(D.time * 5), i3x = a3x - Math.cos(a3) * 32, i3y = a3y - Math.sin(a3) * 32, IC4 = D.data.fx.icon, ic4 = D.assets.get('acticons'), f4 = K4.icon * 2;   /* 578번(2026-12-04 사용자 "성소의 위치를 알기 어려워서" → 1·3번): 화살표 두 배 + 그 안쪽에 성소 아이콘과 거리, 사라지기 warn 초 전부터 빠르게 깜빡임 */
        ctx.save(); ctx.globalAlpha = al3; ctx.translate(a3x, a3y); ctx.rotate(a3); ctx.scale(2, 2); ctx.fillStyle = K4.col; ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -8); ctx.lineTo(-2, 0); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
        ctx.save(); ctx.globalAlpha = al3; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.arc(i3x, i3y, 15, 0, 6.3); ctx.fill(); ctx.strokeStyle = K4.col; ctx.lineWidth = 1.5; ctx.stroke(); if (ic4 && IC4 && K4.icon != null) ctx.drawImage(ic4, (f4 % IC4.cols) * IC4.w, Math.floor(f4 / IC4.cols) * IC4.h, IC4.w, IC4.h, i3x - 11, i3y - 12, 22, 24);
        ctx.font = 'bold 9px MWFont,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 2; ctx.strokeStyle = '#000'; var d4 = Math.round(Math.hypot(SH3.x - this.hero.x, SH3.y - this.hero.y) / 10) + 'm'; ctx.strokeText(d4, i3x, i3y + 21); ctx.fillStyle = '#fff'; ctx.fillText(d4, i3x, i3y + 21); ctx.restore(); } }
    var BF3 = this.buff, b3 = SHB.filter(function (k) { return D.time < BF3[k]; }); for (i = 0; i < b3.length; i++) { var K3 = CFG.SHRINE.kinds[b3[i]], bx3 = 8, by3 = X.y + 70 + i * 11, r3 = Math.max(0, Math.min(1, (BF3[b3[i]] - D.time) / CFG.SHRINE.sec));   /* 성소 강화: 왼쪽 위에 이름과 남은 시간 줄 (작게) */
      ctx.globalAlpha = 0.9; ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(bx3, by3, 40, 4); ctx.fillStyle = K3.col; ctx.fillRect(bx3, by3, Math.round(40 * r3), 4); ctx.font = 'bold 9px MWFont,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineWidth = 2; ctx.strokeStyle = '#000'; ctx.strokeText((K3.tag || K3.name.slice(0, 2)), bx3 + 44, by3 + 2); ctx.fillText((K3.tag || K3.name.slice(0, 2)), bx3 + 44, by3 + 2); ctx.globalAlpha = 1; }
    var RW2 = this.rushWarn; if (RW2) { var ex = hx0 - Math.cos(RW2.a) * 900, ey = hy0 - Math.sin(RW2.a) * 900, qx = Math.max(22, Math.min(W - 22, ex)), qy = Math.max(78, Math.min(this.hudBot - 18, ey)), pq = 0.55 + 0.45 * Math.sin(D.time * 12);   // 돌진이 오는 쪽 가장자리: 붉은 겹화살표
      ctx.save(); ctx.translate(qx, qy); ctx.rotate(RW2.a); ctx.globalAlpha = pq; ctx.fillStyle = '#ff4a2a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; for (i = 0; i < 3; i++) { var cx3 = i * 11 - 6; ctx.beginPath(); ctx.moveTo(cx3 + 9, 0); ctx.lineTo(cx3 - 4, -10); ctx.lineTo(cx3, 0); ctx.lineTo(cx3 - 4, 10); ctx.closePath(); ctx.fill(); ctx.stroke(); } ctx.restore(); }
    ctx.textBaseline = 'middle'; ctx.font = 'bold 15px MWFont,sans-serif';
    txt('Lv ' + this.lv, this.sndBtn.x - 8, 'right', '#9cc0ff');
    var SB = this.sndBtn, son = D.soundOn; D._plate(SB.x, SB.y, SB.w, SB.h, 5, false); ctx.fillStyle = son ? '#eeda00' : '#6a5c30'; SPK.forEach(function (r, y) { for (var x = 0; x < 7; x++) if (r.charAt(x) === '#' && (son || x < 4)) ctx.fillRect(SB.x + 6 + x * 2, SB.y + 6 + y * 2, 2, 2); }); if (!son) { ctx.fillStyle = '#d0503c'; for (i = 0; i < 4; i++) { ctx.fillRect(SB.x + 13 + i * 2, SB.y + 9 + i * 2, 2, 2); ctx.fillRect(SB.x + 19 - i * 2, SB.y + 9 + i * 2, 2, 2); } }   /* 556번(2026-12-04 사용자 "소리 켬/끔은 인게임에 작은 버튼으로 … 메뉴가 너무 많아짐"): 꺼지면 소리 물결 자리에 붉은 X */   /* 552번: 시간과 같은 15px */
    var M = this.menuBtn, mt = menuTex(D); D._plate(M.x, M.y, M.w, M.h, 5, false); if (mt) { var ms = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false; ctx.drawImage(mt, M.x + Math.round((M.w - mt.width) / 2), M.y + Math.round((M.h - mt.height) / 2)); ctx.imageSmoothingEnabled = ms; } else { ctx.fillStyle = '#e6c476'; for (i = 0; i < 3; i++) ctx.fillRect(M.x + 10, M.y + 7 + i * 5, M.w - 20, 2); }   /* 552번: 가로줄 셋(웹식) → 원작 HUD 의 MENU 글자. 그림이 오기 전에는 전 모양 */
    // 스킬 칸: 얻은 순서대로 (아이콘 + 레벨, 주기 스킬은 남은 대기만큼 어둡게 덮인다). 누르는 버튼이 아니라 지금 빌드의 표시
    var IC = D.data.fx.icon, icons = D.assets.get('acticons'), self = this, icon = function (ic, b, pad, pas) { var fi = ic * 2; if (icons && IC) ctx.drawImage(pas ? greenSheet(icons) : icons, (fi % IC.cols) * IC.w, Math.floor(fi / IC.cols) * IC.h, IC.w, IC.h, b.x + pad, b.y + pad, b.w - pad * 2, b.h - pad * 2); }, skIcon = function (k, b, pad) { if (artOf(SK[k], self._evo(k))) skArt(SK[k], ctx, b.x + pad, b.y + pad, b.w - pad * 2, b.h - pad * 2, self._evo(k)); else icon(SK[k].icon, b, pad, isPas(SK[k])); };   // 캔버스 그림(art)이 있는 스킬은 그것으로
    var cool = function (key, b) { var s = SK[key], l = self.sk[key], r = s.cd && self.tm[key] > 0 ? Math.min(1, self.tm[key] / (s.cd(l) * self._cdHS() * (self.ult === key ? GROW.ultCd : 1))) : 0; if (r > 0) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(b.x + 3, b.y + 3 + (b.h - 6) * (1 - r), b.w - 6, (b.h - 6) * r); } };
    this.hit = [];   // 누를 수 있는 칸들 [{x,y,w,h,key}] (꾹 누르면 설명, 수동 스킬은 짧게 누르면 발동)
    if (this.order.some(function (k) { return !SK[k] || !SK[k].slot; })) this.order = this.order.filter(function (k) { return SK[k] && SK[k].slot; });   /* 스킬 칸에는 칸을 차지하는 스킬만 (안전망) */
    for (i = 0; i < this.slots.length; i++) { var b = this.slots[i], key = this.order[i], isU = key && this.ult === key, ak = key && this._awk(key); ctx.globalAlpha = key ? (isU ? 0.6 : 1) : 0.6 /* 520번: 빈 칸 0.4 → 0.6 — 몇 칸 남았는지 보이게 */; D._plate(b.x, b.y, b.w, b.h, 4, false);
      if (key) { this.hit.push({ x: b.x, y: b.y, w: b.w, h: b.h, key: key }); skIcon(key, b, 4); if (!isU) cool(key, b);
        if (isU) { ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.moveTo(b.x + 8, b.y + 2); ctx.lineTo(b.x + 14, b.y + 8); ctx.lineTo(b.x + 8, b.y + 14); ctx.lineTo(b.x + 2, b.y + 8); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ffd36e'; ctx.beginPath(); ctx.moveTo(b.x + 8, b.y + 4); ctx.lineTo(b.x + 12, b.y + 8); ctx.lineTo(b.x + 8, b.y + 12); ctx.lineTo(b.x + 4, b.y + 8); ctx.closePath(); ctx.fill();   /* 552번: '궁' 글자 → 금빛 마름모 */ }
        if (ak) { ctx.strokeStyle = '#7fe0ff'; ctx.lineWidth = 1.5; ctx.strokeRect(b.x + 1.5, b.y + 1.5, b.w - 3, b.h - 3); }   // 각성한 스킬: 하늘색 테
        ctx.font = 'bold 10px MWFont,sans-serif'; ctx.textAlign = 'right'; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(this.sk[key], b.x + b.w - 3, b.y + b.h - 7); ctx.fillStyle = ak ? '#7fe0ff' : this._evo(key) ? '#ffd36e' : '#fff'; ctx.fillText(this.sk[key], b.x + b.w - 3, b.y + b.h - 7); } }
    var pas = Object.keys(this.sk).filter(function (k) { return SK[k].tree === 'pas' || SK[k].trait; }); ctx.globalAlpha = 1;   // 패시브: 스킬 줄 위에 작은 칸
    for (i = 0; i < pas.length; i++) { var pb = { x: 8 + i * 28, y: this.slots[0].y - 28, w: 24, h: 24, key: pas[i] }; this.hit.push(pb); D._plate(pb.x, pb.y, pb.w, pb.h, 3, false); skIcon(pas[i], pb, 3);
      ctx.font = 'bold 9px MWFont,sans-serif'; ctx.textAlign = 'right'; ctx.lineWidth = 2.5; ctx.strokeStyle = '#000'; ctx.strokeText(this.sk[pas[i]], pb.x + pb.w - 2, pb.y + pb.h - 5); ctx.fillStyle = '#fff'; ctx.fillText(this.sk[pas[i]], pb.x + pb.w - 2, pb.y + pb.h - 5); }
    var pfree = (this.char === 'archer' ? AR.pas : GROW.pasMax) - pas.length; ctx.globalAlpha = 0.5; for (i = 0; i < pfree; i++) D._plate(8 + (pas.length + i) * 28, this.slots[0].y - 28, 24, 24, 3, false); ctx.globalAlpha = 1;   /* 520번(2026-12-03 사용자 "스킬의 빈칸을 미리 만들어 줘 — 그냥 봐서는 스킬이 몇 개까지 등록될 수 있는지 모르겠음"): 패시브 줄도 남은 칸 수만큼 빈 칸을 미리 그린다(도둑 계열 4·궁수 계열 6, 갈래 특성 trait 은 칸을 안 먹는다) */
    this.hit.push({ x: this.blinkBtn.x, y: this.blinkBtn.y, w: this.blinkBtn.w, h: this.blinkBtn.h, key: 'blink' });
    // 궁극기 칸: 고급 스킬 하나를 올려 직접 쓴다 (설명 카드에서 올린다). 준비되면 금빛으로 맥박친다. 올릴 수 있는 스킬이 하나도 없으면 칸을 그리지 않는다
    var B = this.blinkBtn; ctx.globalAlpha = 1; D._plate(B.x, B.y, B.w, B.h, 6, !(this.tm.blink > 0)); icon(SK.blink.icon, B, 6); cool('blink', B);   // 축지법 칸
    var U = this.ultBtn, UD = this.cls && ULT[this.cls];   // 궁극기 칸: 전직한 뒤에만 보인다
    if (UD) { var urdy = !(this.tm.ult > 0), ucd = ULT.cd * this._cdHS(); ctx.globalAlpha = 1; D._plate(U.x, U.y, U.w, U.h, 6, urdy); this.hit.push({ x: U.x, y: U.y, w: U.w, h: U.h, key: 'ult' }); if (UD.art) skArt(UD, ctx, U.x + 5, U.y + 5, U.w - 10, U.h - 10, false, 1); else icon(UD.icon, U, 6);
      if (!urdy) { var ur = Math.min(1, this.tm.ult / ucd); ctx.fillStyle = 'rgba(0,0,0,.62)'; ctx.fillRect(U.x + 3, U.y + 3 + (U.h - 6) * (1 - ur), U.w - 6, (U.h - 6) * ur); ctx.font = 'bold 13px MWFont,sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(Math.ceil(this.tm.ult), U.x + U.w / 2, U.y + U.h / 2); ctx.fillStyle = '#fff'; ctx.fillText(Math.ceil(this.tm.ult), U.x + U.w / 2, U.y + U.h / 2); }
      else { ctx.strokeStyle = 'rgba(255,225,110,' + (0.55 + 0.45 * Math.sin(D.time * 9)).toFixed(3) + ')'; ctx.lineWidth = 2.5; ctx.strokeRect(U.x + 1, U.y + 1, U.w - 2, U.h - 2); } }
    var U2 = this.ult2Btn, UD2 = this.cls && ULT2[this.cls];   /* 둘째 궁극기 칸 (무사의 투룡) */
    if (UD2) { var u2rdy = !(this.tm.ult2 > 0), u2cd = UD2.cd * this._cdHS(); ctx.globalAlpha = 1; D._plate(U2.x, U2.y, U2.w, U2.h, 6, u2rdy); this.hit.push({ x: U2.x, y: U2.y, w: U2.w, h: U2.h, key: 'ult2' }); skArt(UD2, ctx, U2.x + 5, U2.y + 5, U2.w - 10, U2.h - 10, false, 1);
      if (!u2rdy) { var u2r = Math.min(1, this.tm.ult2 / u2cd); ctx.fillStyle = 'rgba(0,0,0,.62)'; ctx.fillRect(U2.x + 3, U2.y + 3 + (U2.h - 6) * (1 - u2r), U2.w - 6, (U2.h - 6) * u2r); ctx.font = 'bold 13px MWFont,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(Math.ceil(this.tm.ult2), U2.x + U2.w / 2, U2.y + U2.h / 2); ctx.fillStyle = '#fff'; ctx.fillText(Math.ceil(this.tm.ult2), U2.x + U2.w / 2, U2.y + U2.h / 2); }
      else { ctx.strokeStyle = this.aim2 ? '#fff2b0' : 'rgba(255,150,90,' + (0.55 + 0.45 * Math.sin(D.time * 9 + 1.5)).toFixed(3) + ')'; ctx.lineWidth = this.aim2 ? 4 : 2.5; ctx.strokeRect(U2.x + 1, U2.y + 1, U2.w - 2, U2.h - 2);
        if (this.aim2) { ctx.font = 'bold 10px MWFont,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText('조준', U2.x + U2.w / 2, U2.y - 8); ctx.fillStyle = '#fff2b0'; ctx.fillText('조준', U2.x + U2.w / 2, U2.y - 8); } } }
    ctx.globalAlpha = 1; ctx.textAlign = 'left'; if (this.bossF) this._bossHud();
  };
  /* 대화방 (688번, 2026-12-06 사용자 "제목없이 채팅창 대화로 주고받는 피드처럼"): 창은 surv-chat.js(MWE.SurvChat, 서바이벌 전용판에만 실린다). 여기는 여는 단추만 —
     캐릭터 고르기 화면 오른쪽 위 · 일시정지 메뉴 [대화방] · 결과 화면 판 오른쪽 위. 새 개발자 소식이 있으면 빨간 점, 업데이트 뒤 첫 캐릭터 고르기에서 소식 카드 한 번 */
  var authC = function () { var C = root.MWE && root.MWE.SurvAuth; return C && root.MWE.DefenseGame.RANK ? C : null; };   /* 코드 로그인·마이 메뉴 (surv-auth.js, README 731) */
  var chatC = function () { var C = root.MWE && root.MWE.SurvChat; return C && root.MWE.DefenseGame.RANK ? C : null; };
  P._chatOpen = function (focus, news) { var C = chatC(); if (!C) return; var AU = authC(); if (AU && AU.checkInbox) AU.checkInbox(this);   /* 쪽지도 확인 (README 746) */ this.stick = null; this.keys = {}; C.open(this.D, { tag: { c: this.charPick ? '' : (this.cls || this.char || ''), lv: this.charPick ? 0 : (this.lv || 0) }, focus: !!focus, news: !!news }); };
  P._chatBtn = function (x, y, w, h, label) {   /* 판 + 말풍선 그림(+ 글자) + 새 소식 빨간 점 */
    var D = this.D, ctx = D.ctx, C = chatC(), bx = Math.round(label ? x + 10 : x + (w - 18) / 2), by = Math.round(y + (h - 15) / 2), i;
    D._plate(x, y, w, h, 5, false); ctx.fillStyle = '#ffd36e'; ctx.fillRect(bx, by, 18, 11); ctx.beginPath(); ctx.moveTo(bx + 3, by + 10); ctx.lineTo(bx + 3, by + 15); ctx.lineTo(bx + 9, by + 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3a2a18'; for (i = 0; i < 3; i++) ctx.fillRect(bx + 4 + i * 4, by + 4, 2, 2);
    if (label) { ctx.font = 'bold 12px MWFont,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffe9b0'; ctx.fillText(label, bx + 24, y + h / 2 + 1); }
    if (C && C.isNew) { ctx.fillStyle = '#ff4a34'; ctx.beginPath(); ctx.arc(x + w - 4, y + 4, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#1a0000'; ctx.lineWidth = 1; ctx.stroke(); }
    ctx.textAlign = 'left'; return { x: x, y: y, w: w, h: h };
  };
  P._menuRows = function () { var D = this.D, rk = D._rankShow && D.constructor.RANK && D.constructor.RANK.surv; return [['resume', '계속하기']].concat(this.charPick ? [['sound', '소리: ' + (D.soundOn ? '켬' : '끔')]] /* 556번: 판 안에서는 HUD 의 작은 단추로 — 캐릭터를 고르는 화면에는 HUD 가 없어 여기 남긴다 */ : [['dex', '스킬 도감']]).concat(rk ? [['rank', '명예의 전당 보기']] : []).concat(authC() ? [['my', '마이 · ' + authC().chip()]] : []).concat(chatC() ? [['chat', '개발소식']] : []).concat(this.charPick ? [] : [['share', '공유하기']]).concat([['retry', '다시 하기'], ['exit', SURV_ONLY ? '캐릭터 선택으로' : '모드 선택으로']]); };   /* 485번(2026-12-03 사용자 "죽지 않아도 메인 메뉴에서 공유하기") — 캐릭터를 고르기 전에는 없다(보낼 캐릭터가 없음) */   // 명예의 전당 보기 (377번, 2026-11-26 사용자 "서바이벌 메뉴에 명예의 전당 보기 기능") — 보기만(기록 올리기는 결과 화면에서), 지금 갈래의 판이 먼저 열린다
  P._drawMenu = function () {
    var D = this.D, ctx = D.ctx, W = D.W, H = D.H, rows = this._menuRows(), pw = Math.min(250, W - 40), rh = 44, ph = 52 + rows.length * (rh + 8) + 6, px = Math.round((W - pw) / 2), py = Math.round(Math.max(60, (H - ph) / 2 - 40)), i;
    ctx.fillStyle = 'rgba(4,6,10,.72)'; ctx.fillRect(0, 0, W, H); D._plate(px, py, pw, ph, 8, false);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 16px MWFont,sans-serif'; ctx.fillStyle = '#ffe9b0'; ctx.fillText('일시정지', W / 2, py + 26);
    this.menuBox = { x: px, y: py, w: pw, h: ph }; this.menuRowBoxes = [];
    for (i = 0; i < rows.length; i++) { var b = { x: px + 14, y: py + 52 + i * (rh + 8), w: pw - 28, h: rh, act: rows[i][0] }; this.menuRowBoxes.push(b);
      D._plate(b.x, b.y, b.w, b.h, 5, false); ctx.font = 'bold 14px MWFont,sans-serif'; ctx.fillStyle = b.act === 'exit' || b.act === 'retry' ? '#ffb4a8' : b.act === 'rank' || b.act === 'chat' ? '#ffd36e' : b.act === 'share' ? '#ffe08a' : '#dfe6f5'; ctx.fillText(rows[i][1], b.x + b.w / 2, b.y + b.h / 2);
      if (b.act === 'chat' && chatC() && chatC().isNew) { ctx.fillStyle = '#ff4a34'; ctx.beginPath(); ctx.arc(b.x + b.w / 2 + ctx.measureText(rows[i][1]).width / 2 + 9, b.y + b.h / 2 - 6, 4, 0, Math.PI * 2); ctx.fill(); } }   /* 688번: 새 개발자 소식 빨간 점 */
    this._drawShareMsg(py + ph + 10); ctx.textAlign = 'left';
  };
  /* 스킬 도감 (553번, 2026-12-04 사용자 "스킬 도감 기능을 넣어서 아무 때나 스킬에 대한 설명과 레벨업당 수치 같은 걸 보게", "마름모 방식으로", "캐릭터 고르는 화면엔 없어도"):
     일시정지 메뉴 → 한 화면에 직업 탭 · 아이콘 격자(액티브/패시브/궁극기) · 아래 설명 판. 설명 판의 마름모 다섯 = 레벨 — 누르면 그 레벨의 설명, 앞 레벨과 달라진 숫자는 금빛.
     탭의 스킬 목록은 카드 뽑기(_roll)와 같은 조건(캐릭터·갈래 전용·drop·검술)으로 거른다 — 가진 스킬 수·칸 수 같은 판 상태 조건은 뺀다 */
  var DEX_TABS = [{ k: 'venom', ch: 'thief', cls: 'venom' }, { k: 'shadow', ch: 'thief', cls: 'shadow' }, { k: 'marcher', ch: 'archer', cls: 'marcher' }, { k: 'lancer', ch: 'archer', cls: 'lancer' }];   /* 681번(2026-12-05 사용자 "스킬 도감에 도둑과 궁수(전직 전 직업)는 빼 줘"): 전직 탭 넷만 — 전직 탭에도 공용 스킬이 다 들어 있다. 전직 전이면 내 캐릭터의 첫 전직 탭이 열리고, 가진 스킬 레벨은 그 캐릭터의 두 탭 모두에 보인다 */
  function dexList(T) {
    var act = [], pas = [], ult = [];
    Object.keys(SK).forEach(function (k) { var s = SK[k]; if (s.off || !s.desc) return;
      if (T.ch === 'archer' ? !(s.ch || k === 'blink' || k === 'regen') : s.ch) return; if (k === 'bow' && T.cls === 'lancer') return;
      if (s.only && T.cls !== s.only) return; if (k === 'fever' && T.cls && T.cls !== 'venom') return; if (T.cls && CLS[T.cls].drop && CLS[T.cls].drop.indexOf(k) >= 0) return;
      if (s.tree === 'blade' ? T.cls !== 'shadow' : (T.cls === 'shadow' && s.tree !== 'pas' && k !== 'blink' && k !== 'shadow')) return;
      (isPas(s) || s.trait ? pas : act).push(k); });
    if (T.cls && ULT[T.cls]) ult.push('ult'); if (T.cls && ULT2[T.cls]) ult.push('ult2');
    return [['액티브', act], ['패시브', pas], ['궁극기', ult]].filter(function (g) { return g[1].length; });
  }
  P._dexOpen = function () { var self = this, ti = -1, ch = self.char === 'archer' ? 'archer' : 'thief'; DEX_TABS.forEach(function (T, i) { if (T.ch === ch && (T.cls === self.cls || (!self.cls && ti < 0))) ti = i; }); if (ti < 0) ti = 0; arcType(this.D); this._need([ARC_ID, 16]);   /* 디코이·백스텝 아이콘은 마법궁수 그림을 쓴다 — 도둑 계열로 하는 판에서는 안 받아 둔 그림 */ this.dex = { tab: ti, key: null, lv: 1, t: 0 }; this._dexPick(dexList(DEX_TABS[ti])[0][1][0]); };
  P._dexMine = function () { var T = DEX_TABS[this.dex.tab]; return T.ch === (this.char === 'archer' ? 'archer' : 'thief') && (!this.cls || T.cls === this.cls); };   /* 지금 내 직업의 탭인가 — 가진 스킬·레벨 표시는 여기서만 */
  P._dexPick = function (k) { this.dex.key = k; this.dex.lv = (this._dexMine() && this.sk[k]) || 1; };
  P._dexTap = function (x, y) {
    var X = this.dex, B = X.boxes || [], i; if (X.t < 0.15) return;
    for (i = 0; i < B.length; i++) if (inBox(B[i], x, y)) { var b = B[i]; if (b.close) this.dex = null; else if (b.tab != null) { X.tab = b.tab; this._dexPick(dexList(DEX_TABS[b.tab])[0][1][0]); } else if (b.key) this._dexPick(b.key); else if (b.lv) X.lv = b.lv; return; }
    if (X.box && !inBox(X.box, x, y)) this.dex = null;
  };
  P._drawDex = function () {   /* 554번: 검토 뒤 손질 — 제목 가운데·묶음 이름 대신 금빛 줄·설명 판도 갈색 틀·판 높이는 그 탭에서 가장 긴 설명에 맞춤·고른 레벨은 큰 마름모 + 'Lv n'·왼쪽 줄 통일 */
    var D = this.D, ctx = D.ctx, W = D.W, H = D.H, X = this.dex, T = DEX_TABS[X.tab], G = dexList(T), mine = this._dexMine(), self = this, IC = D.data.fx.icon, icons = D.assets.get('acticons'), pw = Math.min(W - 12, 372), px = Math.round((W - pw) / 2), L = px + 14, cell = 40, gap = 6, per = Math.floor((pw - 28 + gap) / (cell + gap)), dw = pw - 28, i, y;
    X.t += 1 / 60; X.boxes = [];
    var defOf = function (k) { return k === 'ult' ? ULT[T.cls] : k === 'ult2' ? ULT2[T.cls] : SK[k]; }, evOf = function (k) { var e = SK[k] && SK[k].evo; return !!(e && T.cls === e.cls); }, awkOf = function (k) { var s0 = SK[k]; return s0 && s0.awk && !(s0.awk.not && s0.awk.not.indexOf(T.cls) >= 0) ? s0.awk : null; },
      sheet = function (ic, pas, bx, by, sz) { var fi = ic * 2; if (icons && IC) ctx.drawImage(pas ? greenSheet(icons) : icons, (fi % IC.cols) * IC.w, Math.floor(fi / IC.cols) * IC.h, IC.w, IC.h, bx, by, sz, sz); },
      drawIc = function (k, bx, by, sz) { var s0 = defOf(k), ev = evOf(k), u = k === 'ult' || k === 'ult2'; if (artOf(s0, ev)) skArt(s0, ctx, bx, by, sz, sz, ev, u); else sheet(s0.icon, !u && isPas(s0), bx, by, sz); };
    ctx.font = '12px MWFont,sans-serif';
    if (X.dhTab !== X.tab) { var mxl = 2; G.forEach(function (g) { g[1].forEach(function (k) { var s0 = defOf(k), A0 = awkOf(k), n = 0, lv; for (lv = 1; lv <= 5; lv++) n = Math.max(n, Math.min(4, D._wrap(String(s0.desc(lv, evOf(k))), dw - 24).length)); if (A0) n += Math.min(2, D._wrap('각성 「' + A0.name + '」 ' + A0.text, dw - 24).length); mxl = Math.max(mxl, n); }); }); X.dh = 66 + mxl * 17 + 14; X.dhTab = X.tab; }   /* 설명 판 높이: 이 탭에서 가장 긴 설명 — 스킬을 바꿔도 창이 출렁이지 않고 빈 자리도 적다 */
    var rowsN = G.reduce(function (a, g) { return a + Math.ceil(g[1].length / per); }, 0), gh = (G.length - 1) * 10 + rowsN * (cell + gap) - gap, dh = X.dh, ph = 44 + 34 + 10 + gh + 12 + dh + 14, py = Math.round(Math.max(8, (H - ph) / 2));
    ctx.fillStyle = 'rgba(4,6,10,.8)'; ctx.fillRect(0, 0, W, H); D._plate(px, py, pw, ph, 8, false); X.box = { x: px, y: py, w: pw, h: ph };
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.font = 'bold 16px MWFont,sans-serif'; ctx.fillStyle = '#ffe9b0'; ctx.fillText('스킬 도감', W / 2, py + 24);
    var cb = { x: px + pw - 14 - 48, y: py + 11, w: 48, h: 26, close: 1 }; X.boxes.push(cb); D._plate(cb.x, cb.y, cb.w, cb.h, 4, false); ctx.font = 'bold 12px MWFont,sans-serif'; ctx.fillStyle = '#ffd36e'; ctx.fillText('닫기', cb.x + cb.w / 2, cb.y + cb.h / 2);
    var tw = Math.floor((dw + 4) / DEX_TABS.length); y = py + 44;   /* 직업 탭: 이름 글자 — 그림으로 해 봤으나 단검·화살·창이 모두 비스듬한 한 줄이라 구분이 안 됐다 */
    for (i = 0; i < DEX_TABS.length; i++) { var Ti = DEX_TABS[i], tb = { x: L + i * tw, y: y, w: tw - 4, h: 32, tab: i }, on = i === X.tab; X.boxes.push(tb); ctx.globalAlpha = on ? 1 : 0.6; D._plate(tb.x, tb.y, tb.w, tb.h, 4, on); ctx.globalAlpha = 1; ctx.font = '11px MWFont,sans-serif'; ctx.fillStyle = on ? '#ffe9b0' : '#a08f6c'; ctx.fillText(Ti.name || CLS[Ti.cls].name, tb.x + tb.w / 2, tb.y + tb.h / 2); }
    y += 32 + 12;
    G.forEach(function (g, gi) { if (gi) { ctx.fillStyle = 'rgba(201,164,74,.45)'; ctx.fillRect(L, y - 8, dw, 1); }   /* 묶음(액티브·패시브·궁극기) 사이: 금빛 줄 */
      g[1].forEach(function (k, n) { var b = { x: L + (n % per) * (cell + gap), y: y + Math.floor(n / per) * (cell + gap), w: cell, h: cell, key: k }, own = 0 /* 558번(2026-12-04 사용자 "스킬 도감 궁수의 스킬 아이콘에 번호가 왜 붙어 있지?"): 내 직업 탭에서 가진 스킬의 레벨을 숫자로 붙였는데 뜻이 안 읽혔다 → 숫자를 뗌(고르면 내 레벨의 마름모가 먼저 켜지는 것은 그대로) */; X.boxes.push(b); D._plate(b.x, b.y, b.w, b.h, 4, k === X.key); drawIc(k, b.x + 4, b.y + 4, cell - 8);
        if (own) { ctx.font = 'bold 10px MWFont,sans-serif'; ctx.textAlign = 'right'; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(own, b.x + b.w - 3, b.y + b.h - 7); ctx.fillStyle = '#fff'; ctx.fillText(own, b.x + b.w - 3, b.y + b.h - 7); }
        if (k === X.key) { ctx.strokeStyle = '#ffd36e'; ctx.lineWidth = 1.5; ctx.strokeRect(b.x + 1.5, b.y + 1.5, b.w - 3, b.h - 3); } });
      y += Math.ceil(g[1].length / per) * (cell + gap) + 10; });
    /* 설명 판: 그림 · 이름 · 레벨 마름모(고른 레벨은 크게 + 'Lv n') · 그 레벨의 설명(앞 레벨과 달라진 숫자는 금빛) · 각성 */
    var k = X.key, s = defOf(k), isU = k === 'ult' || k === 'ult2', ev = evOf(k), l = isU ? 5 : X.lv, dx = L, dy = y - 4, tx = dx + 58, dia = function (mx, my, r, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(mx, my - r); ctx.lineTo(mx + r, my); ctx.lineTo(mx, my + r); ctx.lineTo(mx - r, my); ctx.closePath(); ctx.fill(); };
    D._plate(dx, dy, dw, dh, 5, false); drawIc(k, dx + 14, dy + 14, 36);
    ctx.textAlign = 'left'; ctx.font = 'bold 15px MWFont,sans-serif'; ctx.fillStyle = '#ffe9b0'; ctx.fillText(isU ? s.name : ev ? s.evo.name : s.name, tx, dy + 24); ctx.font = '11px MWFont,sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = isU ? '#ffb070' : isPas(s) ? '#cfd6e6' : '#eeda00'; ctx.fillText(isU ? '궁극기' : isPas(s) ? '패시브' : '액티브', dx + dw - 16, dy + 24); ctx.textAlign = 'left';   /* 559번(2026-12-04 사용자 "액티브/패시브/궁극기 표시도 설명에"): 설명 판 오른쪽 위에 갈래 — 색은 아이콘과 같게(액티브 노랑·패시브 흰빛·궁극기 주황) */
    if (!isU) { for (i = 1; i <= 5; i++) { var mx = tx + 8 + (i - 1) * 18, my = dy + 44, r = i === l ? 8 : 5; X.boxes.push({ x: mx - 9, y: my - 13, w: 18, h: 26, lv: i }); dia(mx, my, r + 2, '#000'); dia(mx, my, r, i === l ? '#fff2b0' : i < l ? '#e6c476' : '#4a3f2a'); }
      ctx.font = 'bold 12px MWFont,sans-serif'; ctx.fillStyle = '#ffd36e'; ctx.fillText('Lv ' + l, tx + 8 + 5 * 18, dy + 44); }
    else { ctx.font = '12px MWFont,sans-serif'; ctx.fillStyle = '#9cc0ff'; ctx.fillText('대기 ' + Math.round(s.cd || ULT.cd) + '초', tx, dy + 44); }
    ctx.font = '12px MWFont,sans-serif'; var NUM = /\d+(?:\.\d+)?/g, cur = String(s.desc(l, ev)), old = !isU && l > 1 ? (String(s.desc(l - 1, ev)).match(NUM) || []) : null, ni = 0, ly = dy + 72;
    D._wrap(cur, dw - 24).slice(0, 4).forEach(function (ln) { var lx = dx + 14, last = 0, m; NUM.lastIndex = 0;
      while ((m = NUM.exec(ln))) { var pre = ln.slice(last, m.index); ctx.fillStyle = '#dfe6f5'; ctx.fillText(pre, lx, ly); lx += ctx.measureText(pre).width; ctx.fillStyle = old && old[ni] !== m[0] ? '#ffd36e' : '#dfe6f5'; ctx.fillText(m[0], lx, ly); lx += ctx.measureText(m[0]).width; last = m.index + m[0].length; ni++; }
      ctx.fillStyle = '#dfe6f5'; ctx.fillText(ln.slice(last), lx, ly); ly += 17; });
    var A = !isU ? awkOf(k) : null; if (A) { ctx.fillStyle = l >= 5 ? '#7fe0ff' : '#8fa3b5'; D._wrap('각성 「' + A.name + '」 ' + A.text, dw - 24).slice(0, 2).forEach(function (ln) { ctx.fillText(ln, dx + 14, ly); ly += 17; }); }
    ctx.textAlign = 'left';
  };
  P._menuTap = function (x, y, pid) {
    if (this.menuT < 0.15) return;
    var B = this.menuRowBoxes || [], hit = null, i; for (i = 0; i < B.length; i++) if (inBox(B[i], x, y)) { hit = B[i].act; break; }
    if (!hit) { if (!inBox(this.menuBox, x, y)) this.menu = false; return; }
    if (hit === 'share') { this.sharePend = { id: pid, b: B[i] }; return; }   /* 손을 뗄 때 공유 시트를 연다(결과 화면과 같은 길) */
    if (hit === 'sound') { this.D.toggleSound(); return; }
    if (hit === 'my') { authC().openMy(this); return; }   /* 731번: 마이 메뉴 — 코드 로그인·닉네임 */
    if (hit === 'chat') { this._chatOpen(false, true); return; }   /* 688번: 대화방 — 메뉴는 열어 둔다(닫으면 일시정지 메뉴로) */
    if (hit === 'dex') { this._dexOpen(); return; }   /* 메뉴는 열어 둔다 — 도감을 닫으면 일시정지 메뉴로 돌아온다 */
    if (hit === 'rank') { this.D._rankShow(false, { stage: this.char === 'archer' ? (this.cls === 'lancer' ? 4 : 3) : this.cls === 'shadow' ? 1 : 0, res: null }); return; }   // 메뉴는 열어 둔다 — 순위 창을 닫으면 일시정지 메뉴로 돌아온다
    this.menu = false;
    if (hit === 'retry') this.reset(); else if (hit === 'exit') this.exit();
  };
  P.openMenu = function () { this.dex = null; this.menu = true; this.menuT = 0; this.stick = null; this.keys = {}; };

  /* 모드 선택으로 돌아간다: 캔버스와 입력을 디펜스에 돌려준다 */
  P.exit = function () {
    var D = this.D; this.done = true; this.stick = null; this.keys = {};
    sfxRemove(this);   /* 673번: 서바이벌 이펙트 묶음 그리기를 걷는다 (디펜스로 가면 디펜스가 제 시트를 받는다) */
    D.theme = this._theme; D.sub = null; D.modeOk = false; D.screen = 'title'; D.titleSeen = true;
    if (D._modeBgm) D._modeBgm();
  };

  /* ───────── 입력: 누른 곳이 조이스틱 중심. PC 는 WASD·화살표, Esc = 일시정지 ───────── */
  P._bind = function () {
    var self = this, D = this.D, cv = D.cv, on = function () { return D.sub === self && !self.done; };
    cv.addEventListener('pointerdown', function (e) { if (!on()) return; e.preventDefault(); var p = D._pos(e), x = p[0], y = p[1]; D.sfx.unlock(); D.bgm.resume();   /* 674번: 캐릭터 고르기·초대·안내 화면을 누를 때도 멈춘 배경음을 다시 튼다 (전에는 그 화면들이 먼저 return 해서 서바이벌에 들어갈 때 막힌 곡이 안 켜졌다) */
      if (self.charPick) { if (self.charPick.t > 0.3 && self.authPickBtn && inBox(self.authPickBtn, x, y)) { authC().openMy(self); return; }   /* 731번: 왼쪽 위 계정 칩 → 마이 */ if (self.charPick.t > 0.3 && inBox(self.chatPickBtn, x, y)) { self._chatOpen(false, true); return; }   /* 692번: 메인 메뉴 개발자 소식(소식 펼침 + 대화방) */ if (self.charPick.t > 0.3) (self.charBtns || []).forEach(function (b) { if (inBox(b, x, y)) self._pickChar(b.k); }); return; }   /* 캐릭터 고르기 (?chars=1) */
      if (self.invite) { if (self.invite.t > 0.4 && self.invite.t < INVITE.sec - INVITE.out) self.invite.t = INVITE.sec - INVITE.out; return; }   /* 초대 토스트: 누르면 바로 들어간다 */
      if (self.guide) { if (self.guideT > 0.4) { self.guide = false; if (D._raceSnd) D._raceSnd('click'); } return; }   // 시작 안내: 아무 데나 누르면 시작
      if (self.menu) { if (self.dex) self._dexTap(x, y); else self._menuTap(x, y, e.pointerId); return; }
      if (self.bossAsk) { self._bossAskTap(x, y); return; }
      if (self.cards) { self._cardTap(x, y); return; }
      if (self.info) { self._infoTap(x, y); return; }
      if (self.stBoxes && !self.over && !self.menu) { for (var sbi = 0; sbi < self.stBoxes.length; sbi++) if (inBox(self.stBoxes[sbi], x, y)) { self.info = { key: self.stBoxes[sbi].key }; self.infoT = 0; self.stick = null; self.keys = {}; return; } }   /* 보스 체력 줄 왼쪽의 상태 이상 아이콘: 누르면 설명 (432·433번) */
      if (self.over && self.hurtOpen) { self._hurtTap(x, y); return; }   /* 729번: 쓰러진 까닭 판 */
      if (self.over && self.overBtns && self.overHurt && inBox(self.overHurt, x, y)) { self.hurtOpen = { tab: 0, sel: -1 }; return; }
      if (self.over && self.overBtns && inBox(self.chatOverBtn, x, y)) { self._chatOpen(true); return; }   /* 688번: 결과 화면의 대화 단추 — 입력칸에 바로 커서, 이 판의 갈래·레벨이 꼬리표로 */
      if (self.over) { var osk = null; (self.overBtns ? self.overSk || [] : []).forEach(function (b) { if (inBox(b, x, y)) osk = b.key; }); if (osk) { self.press = { key: osk, t0: Date.now(), id: e.pointerId, over: true }; return; }   /* 결과 카드의 스킬 그림: 0.35초 넘게 누르고 있으면 설명 (frame) */
        (self.overBtns || []).forEach(function (b) { if (inBox(b, x, y)) { if (b.act === 'rank') D._rankShow(false, self._rankRes()); else if (b.act === 'share' || b.act === 'revive') self.sharePend = { id: e.pointerId, b: b }; else if (b.act === 'retry') self.reset(); else self.exit(); } }); return; }
      if (inBox(self.sndBtn, x, y)) { D.toggleSound(); return; }
      if (inBox(self.menuBtn, x, y)) { self.openMenu(); return; }
      if (self.aim2 && y < self.hudBot) { self.lastDown = null; self.aimPt = { id: e.pointerId }; self._aimSet(x, y); try { cv.setPointerCapture(e.pointerId); } catch (err) {} return; }   /* 402번(2026-11-26 사용자 "투룡 선택 후 지정 시에 숨기나 즉사가 발동되는 버그"): 투룡 조준 중의 누르기는 방향 지정일 뿐 — 숨어 있을 때 적을 누르면 아래의 '숨은 채 적 누르기 = 기습'이 먼저 걸려, 방향 대신 그 적에게 기습(순간 이동 + 일격)이 나가고 조준은 남아 있었다 */
      if (self.hide && self._hideTap(x, y)) return;   // 그림자 숨기: 적을 누르면 기습 (적이 아닌 곳은 평소처럼 조이스틱)
      var pk = self.over ? null : self._slotAt(x, y); if (pk) { self.press = { key: pk, t0: Date.now(), id: e.pointerId }; return; }   // 스킬 칸: 떼면 누르기(_slotTap), 0.35초 넘게 누르고 있으면 설명(frame)
      if (self.padH > 0 && self.bossF && y >= D.H - self.padH) { var FB = self.padFoldBtn; if (self.padFold) self._padFoldSet(false); else if (inBox(FB, x, y)) self._padFoldSet(true); else { self.padPt = { id: e.pointerId }; self._padSet(x, y); try { cv.setPointerCapture(e.pointerId); } catch (err2) {} } return; }   /* 보스전의 방향키 판: 접힌 띠를 누르면 펴지고, 접기 단추를 누르면 접힌다. 전장을 눌러 끄는 기존 조작도 그대로 된다 (425번) */
      if (y >= self.hudBot) return;                          // 스킬 줄
      if (self.aim2) { self.lastDown = null; self.aimPt = { id: e.pointerId }; self._aimSet(x, y); try { cv.setPointerCapture(e.pointerId); } catch (err) {} return; }   /* 투룡 조준 중: 누른 쪽으로 바로 시전 — 조이스틱·축지법은 시작하지 않는다 (367번, 사용자 "방향만 정하면 돼서 클릭한 방향으로 이동하지 않고 바로 스킬을 날린다") */
      var now = Date.now(), LD = self.lastDown; self.lastDown = { t: now, x: x, y: y };
      if (LD && now - LD.t < 300 && Math.hypot(x - LD.x, y - LD.y) < 44) { self.lastDown = null; self._blink(x - D.W / 2, y - D.H * CFG.HERO_Y); return; }   // 두 번 누르기 = 그쪽으로 축지법
      self.stick = { id: e.pointerId, x0: x, y0: y, x: x, y: y }; try { cv.setPointerCapture(e.pointerId); } catch (err) {} });
    cv.addEventListener('pointermove', function (e) { if (on() && self.aimPt && self.aimPt.id === e.pointerId) { var ap = D._pos(e); self._aimSet(ap[0], ap[1]); return; }   /* 투룡 조준: 누른 채 움직이면 고른 방향이 바뀐다 */ if (on() && self.padPt && self.padPt.id === e.pointerId) { var pp = D._pos(e); self._padSet(pp[0], pp[1]); return; } var S = self.stick; if (!on() || !S || S.id !== e.pointerId) return; var p = D._pos(e); S.x = p[0]; S.y = p[1];
      var dx = S.x - S.x0, dy = S.y - S.y0, m = Math.hypot(dx, dy), R = CFG.STICK.r * 1.6; if (m > R) { S.x0 = S.x - dx / m * R; S.y0 = S.y - dy / m * R; } });   // 멀리 끌면 중심이 따라온다 (방향을 바꾸려고 손가락을 한참 되돌리지 않게)
    var end = function (e) { var AP = self.aimPt; if (AP && AP.id === e.pointerId) { self.aimPt = null; if (e.type === 'pointerup' && on() && self.aim2 && self.aimDir >= 0) { var aa = self.aimDir * 0.785398; self.aim2 = 0; self._ult2Fire(Math.cos(aa) * 10, Math.sin(aa) * 10); } self.aimDir = -1; return; }   /* 투룡 조준: 손을 떼면 고른 방향으로 나간다 (가운데에서 떼면 그대로 조준 상태) */
      if (self.padPt && self.padPt.id === e.pointerId) { self.padPt = null; self.padV = null; self.padI = -1; } var S = self.stick; if (S && S.id === e.pointerId) self.stick = null;
      var SP = self.sharePend; if (SP && SP.id === e.pointerId) { self.sharePend = null; if (e.type === 'pointerup' && on() && (self.over || self.menu)) { var sp = D._pos(e); if (inBox(SP.b, sp[0], sp[1])) self._share(SP.b.act === 'revive' ? function () { self._revive(); } : null); } }
      var PR = self.press; if (PR && PR.id === e.pointerId) { self.press = null; if (e.type === 'pointerup' && on() && !self.cards && !self.menu && !self.over) self._slotTap(PR.key); } };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    root.addEventListener('keydown', function (e) { if (!on()) return;
      if (e.key === 'Escape') { if (self.dex) self.dex = null; else if (self.menu) self.menu = false; else self.openMenu(); return; }
      if (e.code === 'KeyM' && !e.repeat) { D.sfx.unlock(); D.toggleSound(); return; }
      if (e.code === 'Space' && !e.repeat) { e.preventDefault(); self._blink(0, 0); return; }
      if (e.code === 'KeyE' && !e.repeat) { self._slotTap('ult'); return; } if (e.code === 'KeyR' && !e.repeat) { self._slotTap('ult2'); return; }
      if (self.cards && /^Digit[1-3]$/.test(e.code)) { var ci = +e.code.charAt(5) - 1; if (self.cards[ci] && self.cardT >= 0.4) self._pick(self.cards[ci]); return; }
      if (/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code)) { e.preventDefault(); if (!self.menu) self.keys[e.code] = true; } });
    root.addEventListener('keyup', function (e) { delete self.keys[e.code]; });
    root.addEventListener('blur', function () { self.keys = {}; self.stick = null; });
  };

  /* ───────── 3단계: 성장 — 경험치·레벨업 카드·스킬·전직 ─────────
     스킬의 동작은 「붉은보석」 도둑(공식 가이드의 스킬 표 C061)에서, 그림·소리·아이콘은 거울전쟁 것(icon = 원작 행동 아이콘 번호, 이펙트 = 원작 이펙트 칸).
     수치는 표의 배열(레벨 1~5). 피해 배수의 1 = 도둑의 기본 공격값(원본 공식 × CFG.ATK.dmg). 스킬을 더하거나 고치려면 이 표만 손보면 된다.
     tree: throw 투척 · trap 함정 · shadow 암살 · pas 패시브. slot = HUD 스킬 칸(6칸)을 차지한다. evo = 전직(cls)하면 바뀌는 이름 */
  var L5 = function (a) { return function (l) { return a[Math.max(1, Math.min(5, l)) - 1]; }; };
  var pc = function (v) { return Math.round(v * 100) + '%'; };
  /* 캔버스 스킬 그림(art)의 공용 조각: artBg = 어두운 청록 바탕(save·clip 까지 — 그린 쪽에서 restore), artDag = 단검 한 자루((px, py) = 코등이, ang = 칼끝 방향, L = 길이 기준, s = 그림 크기, dark = 뒤쪽 단검) */
  var artBg = function (ctx, x, y, w, h) { var s = Math.min(w, h), cx = x + w / 2, cy = y + h / 2; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); };   /* 375번(2026-11-23 사용자 "일반 액티브 스킬의 스킬 이미지 색깔이 노란색 베이스로 맞춰져 있는데 아닌 것들 기존 느낌처럼"): 청록 바탕·은빛 단검 → 바탕 없이(칸의 나무 바탕이 비친다) 원작 아이콘과 같은 노란색 */
  var artBgTeal = function (ctx, x, y, w, h) { var s = Math.min(w, h), cx = x + w / 2, cy = y + h / 2; ctx.save(); ctx.fillStyle = '#0b1416'; ctx.fillRect(x, y, w, h); var bg = ctx.createRadialGradient(cx, cy, 1, cx, cy, s * 0.7); bg.addColorStop(0, 'rgba(70,170,180,.45)'); bg.addColorStop(1, 'rgba(10,30,35,0)'); ctx.fillStyle = bg; ctx.fillRect(x, y, w, h); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); };   /* 청록 바탕 — 궁극기(무차별 난사) 그림만 쓴다 */
  var artDag = function (ctx, px, py, ang, L, s, dark) {
    ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
    var bl = ctx.createLinearGradient(0, -L * 0.07, 0, L * 0.07); bl.addColorStop(0, dark ? '#c9a812' : '#fff27a'); bl.addColorStop(0.5, dark ? '#d8b81a' : '#ffe92e'); bl.addColorStop(0.55, dark ? '#8a7208' : '#d8b400'); bl.addColorStop(1, dark ? '#6e5a04' : '#b89600');
    ctx.fillStyle = bl; ctx.strokeStyle = '#2e2400'; ctx.lineWidth = Math.max(1, s * 0.03); ctx.beginPath(); ctx.moveTo(0, -L * 0.065); ctx.lineTo(L * 0.42, -L * 0.05); ctx.lineTo(L * 0.6, 0); ctx.lineTo(L * 0.42, L * 0.05); ctx.lineTo(0, L * 0.065); ctx.closePath(); ctx.fill(); ctx.stroke();   // 날
    ctx.fillStyle = dark ? '#a88c08' : '#ffe21e'; ctx.fillRect(-L * 0.035, -L * 0.13, L * 0.07, L * 0.26); ctx.strokeRect(-L * 0.035, -L * 0.13, L * 0.07, L * 0.26);   // 코등이
    ctx.fillStyle = dark ? '#8a7208' : '#d8b400'; ctx.fillRect(-L * 0.26, -L * 0.035, L * 0.225, L * 0.07); ctx.strokeRect(-L * 0.26, -L * 0.035, L * 0.225, L * 0.07);   // 손잡이
    ctx.fillStyle = dark ? '#a88c08' : '#ffe21e'; ctx.beginPath(); ctx.arc(-L * 0.29, 0, L * 0.05, 0, 6.2832); ctx.fill(); ctx.stroke(); ctx.restore(); };
  var SK = {
    dagger: { awk: { pas: 'power', name: '튕기는 단검', text: '맞은 적 옆의 적 하나에게도 피해 60%' }, name: '단도 던지기', tree: 'throw', icon: 63, slot: 1, evo: { cls: 'trapper', name: '폭탄 던지기' }, dmg: L5([1, 1.2, 1.4, 1.65, 1.9]), sec: L5([1, 0.9, 0.8, 0.7, 0.6]) /* 713번: 간격 감소 폭 확대(5레벨 0.72 → 0.6) */, pierce: L5([1, 2, 2, 3, 4]), pierceK: q('pierce', 0.8), pierceLen: 120, pierceW: 16,
      desc: function (l, ev) { return ev ? '가장 가까운 적에게 폭탄을 던집니다. 맞은 자리 반경 ' + (GROW.bomb.r + GROW.bomb.rLv * l) + ' 안의 적 모두에게 피해 ' + pc(this.dmg(l) * GROW.bomb.mul) + ', 던지는 간격 ' + pc(this.sec(l) * GROW.bomb.sec) : '가장 가까운 적에게 단검을 던집니다 — 뒤의 적 ' + this.pierce(l) + '명까지 꿰뚫습니다(' + pc(this.pierceK) + '). 피해 ' + pc(this.dmg(l)) + ', 던지는 간격 ' + pc(this.sec(l)); } },
    double: { awk: { pas: 'haste', name: '연속 드로잉', text: '한 번 더 타격합니다' }, name: '더블 드로잉', tree: 'throw', icon: 5, slot: 1,
      /* 359번(2026-11-23 사용자 "대도의 더블 쓰로잉의 네이밍을 더블 드로잉으로, 레벨업 될수록 한 번에 던지는 갯수가 2배수로 증가, 크리티컬·더블 크리티컬 확률이 비약적으로 상승 — 몬스터가 쌓이는 걸 방지. 주변의 적에게도 튕겨 가까운 적에게도 데미지 100%"):
         대도의 길이면 — 더 치는 횟수 n = 2·4·6·8·10, 치명타 확률 + crit, 더블 크리티컬 확률 + crit2 (모든 공격에), 더 칠 때마다 맞은 적 둘레 bounce 안의 다른 적 하나에게도 같은 피해(가까운 순으로 돌아가며) */
      evo: { cls: 'venom', name: '더블 드로잉', n: L5([1, 2, 3, 4, 5]) /* 761번(2026-12-09 사용자 "더블 드로잉의 능력치나 개수를 조정해서 현재의 60%로"): 2·4·6·8·10 → 1·2·3·4·5 — 레벨 50 우두머리 상대 초당 피해 7838 → 측정값은 README 761 */, crit: L5([0.06, 0.12, 0.18, 0.24, 0.3]), crit2: L5([0.05, 0.1, 0.15, 0.2, 0.25]), bounce: 84 },
      art: function (ctx, x, y, w, h) {   /* 버튼 그림: 비스듬히 겹친 단검 두 자루 (2026-11-20 사용자 "스킬그림은 단도를 겹친 그림처럼" + 붉은보석 더블 드로잉 아이콘 화면 — 구도만 참고, 캔버스로 이 게임에서 그린 것) */
        var s = Math.min(w, h), cx = x + w / 2, cy = y + h / 2, L = s * 0.98, sh = L * 0.1 * Math.SQRT1_2; artBg(ctx, x, y, w, h);
        artDag(ctx, cx + s * 0.13 - sh, cy - s * 0.01 - sh, 0.785, L, s, true); artDag(ctx, cx - s * 0.1 - sh, cy + s * 0.02 - sh, 0.785, L, s, false);   // 뒤쪽(어둡게) → 앞쪽, 칼끝이 오른쪽 아래
        ctx.restore(); },
      n: L5([1, 1, 2, 2, 3]), dmg: L5([0.6, 0.75, 0.75, 0.9, 0.9]),
      desc: function (l, ev) { return ev ? '단검 하나가 ' + this.evo.n(l) + '번 더 타격하고, 그때마다 가까운 적에게도 튕깁니다 (각 피해 ' + pc(this.dmg(l)) + '). 치명타 +' + pc(this.evo.crit(l)) + ' · 더블 크리티컬 +' + pc(this.evo.crit2(l)) : '단검 하나가 ' + this.n(l) + '번 더 타격합니다 (각 피해 ' + pc(this.dmg(l)) + ')'; } },
    scatter: { awk: { pas: 'reach', name: '독 안개', text: '흩뿌린 자리에 독 구름 — 3초 동안 초당 피해 60%, 받는 피해 +10%' }, fog: { r: 50, dur: q('fogdur', 3), dmg: q('fogdmg', 0.6), v: 0.1 },   /* 457번(2026-12-01 사용자 "단도 흩뿌리기 각성하면 유독가스 효과 나게"): 부채꼴의 가장 가까운 적 자리에 독 구름 하나(새로 흩뿌리면 옛 구름은 사라진다). 유독가스 스킬 자체는 여전히 대도에게서 빠진다 */ name: '단도 흩뿌리기', tree: 'throw', icon: 4, slot: 1, evo: { cls: 'venom', name: '단도 흩뿌리기' },   /* 전직해도 이름 그대로 (2026-11-20 사용자 — 전에는 '단도 총공격') */
      art: function (ctx, x, y, w, h) {   /* 버튼 그림: 손잡이가 아래 한 점에 모이고 칼끝이 위로 부채꼴로 퍼진 단검 다섯 (2026-11-20 사용자 "단도가 부채꼴 모양의 그림으로") */
        var s = Math.min(w, h), cx = x + w / 2, py = y + h * 0.86, L = s * 0.76, A = [-0.62, 0.62, -0.31, 0.31, 0]; artBg(ctx, x, y, w, h);
        A.forEach(function (d) { var a = -1.5708 + d; artDag(ctx, cx + Math.cos(a) * L * 0.3, py + Math.sin(a) * L * 0.3, a, L, s, Math.abs(d) > 0.5); });   // 바깥쪽(어둡게) → 가운데
        ctx.restore(); },
      cd: L5([2.4, 2.4, 2.2, 2.2, 2]), n: L5([10, 11, 12, 13, 14]), m: L5([4, 5, 6, 7, 8]), evoAng: 1.4, ang: L5([50, 65, 80, 95, 110]), far: L5([0.4, 0.55, 0.7, 0.85, 1]), dmg: L5([0.7, 0.8, 0.9, 1, 1.1]),   // 300번(2026-11-20 사용자): 가까운 n명 → 가장 가까운 적 쪽 부채꼴(각도 ang°, 사거리 안)로 단검 m개가 고르게 퍼져 곧게 날아가며 적을 꿰뚫는다(한 번에 n명까지, 같은 적은 한 번). 다팅 피버(단검 없이 제자리에서 돌며 둘레를 즉시 타격)와 연출이 겹치지 않게 — 사용자. far = 사거리 끝에서의 피해 비율(가까울수록 온전히, 5단계는 거리와 무관). 쓰로워 진화 = 각도 ×1.4·단검 +2·대상 +4 (한쪽 방향만)
      desc: function (l, ev) { return '가장 가까운 적 쪽 부채꼴(' + Math.round(this.ang(l) * (ev ? this.evoAng : 1)) + '°)로 단검 ' + (this.m(l) + (ev ? 2 : 0)) + '개를 흩뿌려 꿰뚫습니다 — 한 번에 ' + (this.n(l) + (ev ? 4 : 0)) + '명까지 (피해 ' + pc(this.dmg(l)) + (this.far(l) < 1 ? ', 먼 적은 ' + pc(this.dmg(l) * this.far(l)) + '까지 약해짐' : ', 거리와 무관') + ')'; } },
    fever: { awk: { pas: 'reach', name: '다팅 스톰', text: '대상 +4명, 닿는 거리 1.3배' }, man: 1, name: '다팅 피버', tree: 'throw', icon: 54, slot: 1, evo: { cls: 'venom', name: '다팅 피버' }, cd: L5([7, 6.5, 6, 5.5, 5]), n: L5([12, 13, 14, 15, 16]), w: L5([1, 1, 2, 2, 3]), dmg: L5([0.8, 0.9, 1, 1.1, 1.2]),
      desc: function (l, ev) { return '둘레의 적 ' + this.n(l) + '명을 단검으로 순식간에 ' + (this.w(l) + (ev ? 1 : 0)) + '번 칩니다 (피해 ' + pc(this.dmg(l) * (ev ? 1.3 : 1)) + ')'; } },
    poison: { name: '독 단도', tree: 'throw', icon: 79, slot: 1, v: L5([0.15, 0.25, 0.35, 0.45, 0.6]), dur: 4,
      desc: function (l) { return '단검에 맞은 적은 4초 동안 받는 피해 +' + pc(this.v(l)); } },
    mouse: { awk: { pas: 'reach', name: '강철 덫', text: '밟은 적을 1.5초 묶습니다' }   /* 453번: '덫을 14개까지'는 뺐다 — 쥐덫은 늘 10개까지 */, name: '쥐덫 설치', tree: 'trap', icon: 62, slot: 1, arm: 63, boom: 62, cd: L5([3, 2.6, 2.3, 2, 1.7]), dmg: L5([1.2, 1.5, 1.8, 2.2, 2.6]), slow: 0.7, slowSec: 3, max: 10,
      desc: function (l) { return this.cd(l) + '초마다 발밑에 쥐덫을 놓습니다. 밟은 적에게 피해 ' + pc(this.dmg(l)) + ', 3초 감속'; } },
    booby: { off: true,   /* 448번(2026-12-01 사용자 "대도의 함정(발목 함정)을 하나 없애고 다른 스킬"): 카드에 안 나온다 — 정의는 남긴다(옛 기록 카드). 자리는 랜드 마커 */ name: '발목 함정 설치', tree: 'trap', icon: 77, slot: 1, arm: 46, boom: 62, evo: { cls: 'trapper', name: '절단 함정' }, cd: L5([6, 5.5, 5, 4.5, 4]), root: L5([2, 2.5, 3, 3.5, 4]), dmg: L5([0.6, 0.7, 0.8, 0.9, 1]), max: 6,
      desc: function (l, ev) { return this.cd(l) + '초마다 발목 함정을 놓습니다. 밟은 적' + (ev ? '과 둘레의 적 모두' : '') + '를 ' + this.root(l) + '초 묶고 피해 ' + pc(this.dmg(l) * (ev ? 2 : 1)); } },
    explo: { awk: { pas: 'reach', name: '대폭발', text: '폭발 범위 1.5배' }, name: '폭발 함정 설치', tree: 'trap', icon: 64, slot: 1, arm: 64, boom: 64, evo: { cls: 'trapper', name: '연폭 함정' }, cd: L5([7, 6.5, 6, 5.5, 5]), dmg: L5([3, 4, 5, 6.5, 8]), r: 60, max: 5,   /* 453번(사용자 "쥐덫 10개 폭발함정 5개"): 6 → 5 */
      desc: function (l, ev) { return this.cd(l) + '초마다 폭발 함정을 놓습니다. 밟으면 둘레의 적 모두에게 피해 ' + pc(this.dmg(l)) + (ev ? ' — 3번 연달아 폭발' : ''); } },
    lmark: { awk: { pas: 'reach', name: '리와인딩 마커', text: '폭발 뒤에도 살아 있으면 마커 하나가 다시 붙습니다' }, name: '랜드 마커', tree: 'throw', icon: 13, slot: 1,   /* 448번(2026-12-01 사용자 "랜드마커 좋은데" · "3개로 줄이면"): 붉은보석 마법궁수의 랜드 마커 — 폭탄 단검이 적에 붙어 fuse 초 뒤 터지고, 한 적에 big 개가 붙으면 대폭발. 보스 → 우두머리 → 체력 많은 적 순으로 노린다(함정이 보스에게 닿지 않던 것의 대안) */
      cd: L5([q('lmcd', 7), 6.5, 6, 5.5, 5]),   /* 451번(사용자 "마커의 쿨타임은 좀 더 늘려주고"): 6~4초 → 7~5초 */ n: L5([1, 1, 1, 2, 2]), dmg: L5([q('lmdmg', 1.2), 1.5, 1.8, 2.2, 2.6]), hit: 0.5, r: 40, fuse: 1.5, keep: q('lmkeep', 4),   /* 8 → 4초, 대신 그 적을 직접 때리면 다시 센다 */ big: q('lmbig', 3), bigK: q('lmbigk', 6),   /* bigK 3 → 6: 없앤 작은 폭발 셋(×1씩)의 몫을 대폭발에 */ bigR: 70, range: 210, boom: 62, bigBoom: 64, arm: 64,
      desc: function (l) { return this.cd(l) + '초마다 마커 단검 ' + this.n(l) + '자루를 가장 튼튼한 적에게 던집니다. 마커 ' + this.big + '개가 붙으면 폭발 (피해 ' + pc(this.dmg(l) * this.bigK) + '), ' + this.keep + '초 안 때리면 사라짐'; } },
    simul: { off: true,   /* 448번(사용자): 일제 폭발도 뺐다 — 보스전에서 깔린 덫이 보스 둘레에 없어 쓸모가 없었다 */ man: 1, name: '일제 폭발', tree: 'trap', icon: 39, slot: 1, boom: 20, need: 'trap', cd: L5([12, 11, 10, 9, 8]), dmg: L5([2, 2.6, 3.2, 4, 5]), r: 48,
      desc: function (l) { return this.cd(l) + '초마다 깔아 둔 덫을 모두 터뜨립니다. 덫마다 둘레에 피해 ' + pc(this.dmg(l)); } },
    gas: { awk: { pas: 'reach', name: '역병 지대', text: '독 구름이 도둑을 따라다닙니다' }, man: 1, name: '유독가스', tree: 'trap', icon: 92, slot: 1, arm: 79, evo: { cls: 'trapper', name: '유독가스' }, cd: L5([9, 8.5, 8, 7.5, 7]), dmg: L5([0.8, 1, 1.2, 1.5, 1.8]), r: 50, dur: 4, v: 0.1,
      desc: function (l, ev) { return this.cd(l) + '초마다 독 구름을 던집니다. ' + (ev ? 6 : 4) + '초 동안 안의 적에게 초당 피해 ' + pc(this.dmg(l)) + ', 받는 피해 +' + (ev ? '16%' : '10%') + (ev ? ' (범위 1.5배)' : ''); } },
    blink: { name: '축지법', tree: 'shadow', icon: 12, cd: L5([6, 5.5, 5, 4.5, 4]), dist: L5([110, 125, 140, 155, 170]),   /* 355번에서 110·140·170·205·240 으로 늘렸다가 360번(2026-11-23 사용자 "축지법 사거리 원래대로")에 되돌림 */
      desc: function (l) { return '화면을 두 번 누르면 그쪽으로 ' + this.dist(l) + '만큼 순간 이동합니다 (대기 ' + this.cd(l) + '초, 잠깐 무적)'; } },
    /* 그림자 분신 (481번, 2026-12-03 사용자 "분신을 만들어서 일정 시간 동안 스킬을 따라 쓰게" · "분신은 따라다니게"): 대도 전용. cd 초마다 dur 초 동안 분신이 곁을 따라다니며 던지기 스킬(기본 단검·더블 드로잉·단도 흩뿌리기·다팅 피버·랜드 마커)을 같은 박자로 따라 쓴다 — 피해 × k. 함정·헤이스트·축지법·궁극기는 따라 하지 않고, 적은 분신을 노리지 않는다. 각성 = 분신 둘 */
    mimic: { awk: { name: '쌍둥이 그림자', text: '분신이 둘이 됩니다' }, only: 'venom', name: '그림자 분신', tree: 'throw', icon: 15, slot: 1, cd: L5([14, 13, 12, 11, 10]), dur: L5([4, 4.5, 5, 5.5, 6]), k: L5([0.5, 0.55, 0.6, 0.65, 0.7]),
      desc: function (l) { return this.cd(l) + '초마다 ' + this.dur(l) + '초 동안 분신이 따라다니며 단검 스킬을 따라 씁니다 (피해 ' + pc(this.k(l)) + ')'; } },
    hasten: { awk: { pas: 'haste', name: '질풍', text: '헤이스트 중에는 다른 스킬의 대기 시간도 25% 빨리 줄어듭니다' }, only: 'venom', man: 1, name: '헤이스트', tree: 'throw', icon: 72, slot: 1, fx: 44, snd: 5073,   /* 452번(2026-12-01 사용자 "기습 스킬을 없애고, 헤이스트를 대신 넣자. 효과는 이동속도와 공격속도를 더 빠르게" · "대도 머리 위에 헤이스트 연출 — 거울전쟁 기본 아트" · "대도만"): 원작 마녀의 헤이스트(이펙트 44·소리 5073)를 머리 위에. v = 이동 속도·단검 던지는 속도 + */
      cd: L5([q('hstcd', 14), 13, 12, 11, 10]), dur: L5([4, 4.5, 5, 5.5, 6]), v: L5([q('hstv', 0.15), 0.2, 0.25, 0.3, 0.35]), awkCd: 1.25,
      desc: function (l) { return this.cd(l) + '초마다 ' + this.dur(l) + '초 동안 몸이 빨라집니다 — 이동 속도와 단검 던지는 속도 +' + pc(this.v(l)); } },
    surprise: { off: true,   /* 452번(사용자): 기습은 카드에 안 나온다 — 자리는 헤이스트. 정의는 옛 기록 카드용 */ awk: { pas: 'power', name: '연쇄 기습', text: '가장 튼튼한 적 셋을 한꺼번에' }, man: 1, name: '기습', tree: 'shadow', icon: 85, slot: 1, fx: 74, evo: { cls: 'shadow', name: '교란' }, cd: L5([7, 6.5, 6, 5.5, 5]), dmg: L5([5, 6.5, 8, 10, 12]), range: 230,
      desc: function (l, ev) { return this.cd(l) + '초마다 가장 튼튼한 적을 급습해 피해 ' + pc(this.dmg(l)) + (ev ? ', 둘레의 적을 2초 멈춥니다' : ''); } },
    shadow: { awk: { pas: 'regen', name: '그림자 치유', text: '기습할 때 체력 20% 회복' }, only: 'shadow', trait: 1, pasv: 1,   /* 587번(2026-12-04 사용자 "그림자 동화를 패시브로 하는 건 어때, 효과는 그대로" → A안): 스킬 칸도 패시브 4칸도 차지하지 않는 전직 특성(패시브 줄의 작은 칸). 궁극기 칸에 올리기(man)도 뺌. 387번의 반대 */   /* 387번(2026-11-26 사용자 "그림자 동화도 액티브인데 왜 패시브 칸임"): 패시브 줄의 작은 칸(trait) → 스킬 칸. 무사의 액티브는 일곱(수직·연속·회오리·진공참·잔상·환영검·그림자 숨기)이고 칸은 여섯 */ name: '그림자 숨기', tree: 'shadow', icon: 11, evo: { cls: 'shadow', name: '그림자 동화' }, cd: L5([16, 15, 14, 13, 12]), dur: L5([2, 2.25, 2.5, 2.75, 3]),   /* 405번(2026-11-26 사용자 "숨은 뒤 적을 누르지 않으면 2~3초 만에 풀리게"): 숨어 있는 최대 시간 6~8초 → 2~3초. 가만히 있는 사람이 매번 끝까지 숨어 판의 40~50% 를 안전하게 보냈다(404번의 측정) */ crit: L5([0.2, 0.275, 0.35, 0.425, 0.5]), amb: L5([4, 5, 6, 7.5, 9]),
      desc: function (l) { return this.cd(l) + '초마다 숨습니다(최대 ' + this.dur(l) + '초) — 적이 도둑을 놓칩니다. 적을 누르면 그 옆으로 가서 기습합니다 (피해 ' + pc(this.amb(l)) + ', 반드시 치명타)'; } },   /* 2026-11-19 사용자: "모든 적이 멈추는 게 아닌, 어그로만 끌리지 않은 상태에서(게임 진행) 내가 타겟한 적을 공격" */   /* 2026-11-19 사용자 "그림자 숨기 하고 난 후 자동 공격 말고 적을 찍어야 풀리면서 게임 진행되도록" — 전에는 몇 초 숨었다 저절로 풀렸다 */
    assassin: { name: '암살', tree: 'shadow', icon: 41, slot: 1, evo: { cls: 'shadow', name: '암살' }, p: L5([0.03, 0.05, 0.07, 0.09, 0.12]),
      desc: function (l, ev) { return '단검에 맞은 적이 ' + pc(this.p(l) * (ev ? 1.5 : 1)) + ' 확률로 즉사합니다 (우두머리는 5배 피해)'; } },
    /* 그림자 검술 (tree: blade) — 섀도우 인필트레이터로 전직하면 칼 스킬이 전부 이것으로 바뀐다(_toBlade: 단계는 이어받는다). 전직 전에는 카드에 안 나온다 */
    /* Z 가르기 (317번 — 316번에서 궁극기로 만들었던 것을 사용자가 "궁극기가 아닌 일반 스킬로"): 어쌔신이 검을 들고 화면을 Z 자로 가로지르며 지나는 길(폭 w) 위의 적만 한 번씩 벤다. 달리는 동안 무적·조작 불가, 화면은 세워 둔다. 그림자 돌진(가까운 무리 쪽으로 한 줄 150~220)과 달리 화면 전체를 훑는다 */
    /* 환영검 (338번, 2026-11-20 사용자: "설화난영참을 제거하고 — 투검: 360도 방향으로 검들이 쪼개져 나와서 각각의 적을 Z 자로 꿰뚫음. 횟수는 처음엔 각 검당 3번, 업하면서 증가. 처음 쪼개진 검의 개수는 4개, 이것도 점점 증가" + "검 조각들은 한 번 뚫고 지나서 다음번 뚫을 때까지 살짝 딜레이. 모양은 길이는 같되 폭은 작은 검 모양. 스킬 이름: 환영검"):
       무사의 몸에서 검 n 자루가 360° 로 고르게 갈라져 나와(out), 저마다 가까운 적을 꿰뚫고 지나간 뒤(over 만큼 더 나아감) 잠깐 멈춰 방향을 틀고(wait) 다음 적을 꿰뚫는다 — 검마다 hits 번. 곧은 선이 꺾이며 이어져 Z 자가 된다.
       아직 안 찌른 적을 먼저 고르고, 없으면 방금 찌른 적이 아닌 적, 그것도 없으면 같은 적을 다시. 검 그림 = 마법전사 스프라이트의 칼날을 길이는 그대로·폭은 slim 배로 좁힌 것. 무사는 그대로 움직인다 (코드 키는 zrun 그대로) */
    zrun: { name: '환영검', tree: 'blade', icon: 41, slot: 1, flash: 1.7, leech: q('zleech', 0.03) /* 575번(2026-12-04 사용자 "꿰뚫을 때를 3%로 하면 어떨까" → "3%로 해보자"): 0.6% → 3% */, mark: { dur: q('zmarkdur', 3), bossDur: q('zmarkboss', 6), rate: q('zmark', 0.02), cap: 0.03 },   /* 433번: 흡혈 표식 — 아래 _stList 주석 */   /* 398번(2026-11-26 사용자 "환영검에 피흡을 넣어 줘, 약소하게만"): 검이 꿰뚫을 때마다 준 피해의 0.6% 만큼 체력 회복 — 레벨 40 무사(공격 63)의 5단계 한 번(10자루 × 7번 × 140%)에 37쯤(최대 체력 495 의 7%), 1단계 한 번(4 × 3 × 90%)에 4쯤 */
      art: function (ctx, x, y, w, h) {   /* 버튼 그림: 가운데에서 사방으로 뻗어 나가는 가는 칼날 여덟 (2026-11-23 사용자 "여러 칼날이 사방으로 나가는 모양") — 대각선 넷은 조금 짧고 흐리게 */
        var s = Math.min(w, h), cx = x + w / 2, cy = y + h / 2, i; artBg(ctx, x, y, w, h);
        var gl = ctx.createRadialGradient(cx, cy, 0, cx, cy, s * 0.2); gl.addColorStop(0, 'rgba(255,250,190,.95)'); gl.addColorStop(1, 'rgba(255,220,40,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(cx, cy, s * 0.2, 0, 6.2832); ctx.fill();
        for (i = 0; i < 8; i++) { var dg = i % 2, r0 = s * 0.15, r1 = s * (dg ? 0.4 : 0.49), bw = s * (dg ? 0.045 : 0.06); ctx.save(); ctx.translate(cx, cy); ctx.rotate(i * 0.7854 - 1.5708); ctx.globalAlpha = dg ? 0.8 : 1;
          ctx.beginPath(); ctx.moveTo(r0, -bw); ctx.lineTo(r1 - bw * 2.2, -bw); ctx.lineTo(r1, 0); ctx.lineTo(r1 - bw * 2.2, bw); ctx.lineTo(r0, bw); ctx.closePath(); ctx.fillStyle = '#ffe92e'; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = '#2e2400'; ctx.stroke();
          ctx.fillStyle = '#c9a400'; ctx.fillRect(r0, 0, r1 - r0 - bw * 2.2, bw);   /* 날의 한쪽 면은 어둡게 */
          ctx.fillStyle = '#fff6a0'; ctx.fillRect(r0 - s * 0.03, -bw * 2, s * 0.03, bw * 4); ctx.restore(); }   /* 밝은 코등이 */
        ctx.restore(); }, cd: L5([12, 11.5, 11, 10.5, 10]), n: L5([4, 5, 6, 8, 10]), hits: L5([3, 4, 5, 6, 7]), dmg: L5([0.9, 1, 1.1, 1.25, 1.4]), stop: 0.12 /* 584번(사용자 1번 "멈칫 늘리기"): 0.06 → 0.12초 */, acc0: 0.35, accMax: 2.6, accT: 0.14, push: 5,   /* 354번(2026-11-23 사용자 "스킬 오를수록 갯수 증가와 데미지 증가, 찌르는 횟수 증가" · "찌를 때 임팩트 좀 더 있게"): 검 수는 4·5단계에서 7·8 → 8·10 (찌르는 횟수·피해는 전부터 단계마다 올랐다). 찌르는 순간 — 검이 stop 초 동안 적에게 박혀 멈추고, 적이 push 만큼 밀리고, 꿰뚫는 빛줄기와 큰 섬광 */ spdK: q('zspd', 1.3), stabK: q('zstab', 3.4), out: 46, over: 22, wait: q('zwait', 0.16), seek: 440, slim: 0.55, life: 14,   /* 340번(사용자 "지금보다 좀 더 빠르게 찌르고, 찌른 뒤에 딜레이를 지금 속도로, 그리고 무조건 근접해 있는 적부터 찌르지 말고 맵의 모든 영역에 랜덤하게 퍼지도록"): 적에게 날아가 꿰뚫는 동안은 걸음 × stabK, 꿰뚫은 뒤 더 나아가는 것과 갈라져 나오는 것은 전처럼 × spdK + 멈춤 wait. 대상 = 무사에게서 seek 안(화면 전체)의 적 가운데 **무작위** — 다른 검이 겨눈 적·이미 찌른 적·방금 찌른 적은 뒤로 미룬다 */   /* 339번(사용자 "검 궤적을 보여 줄 필요는 없고, 쪼개진 검들의 이동이 너무 빨라서 플레이어가 걷는 속도보다 약간 더 빠르게만, 그리고 다른 스킬 시전 시에는 나오면 안 됨"): 검의 속도 = 무사 걸음 × spdK(전에는 초당 820), 지나온 선은 그리지 않는다, 천지파열무·회오리 베기·진공참을 쓰는 중이거나 숨어 있을 때는 발동을 미룬다. life = 검이 남아 있는 최대 시간 */
      desc: function (l) { return this.cd(l) + '초마다 검 ' + this.n(l) + '자루가 적을 ' + this.hits(l) + '번씩 꿰뚫습니다 (피해 ' + pc(this.dmg(l)) + '). 꿰뚫린 적은 ' + this.mark.dur + '초(우두머리 ' + this.mark.bossDur + '초) 동안 때리면 준 피해의 ' + (this.mark.rate * 100) + '% 회복'; } },   /* 454번(사용자 "스킬 설명이 길어서 삐져나오는"): 카드는 세 줄까지 — 줄였다 */
    slash: { awk: { pas: 'power', name: '수평 베기', text: '앞쪽 반원(180°)의 적 모두를 가로로 벱니다' },   /* 392번(2026-11-26 사용자 "초승달 베기 말고 수평 베기로 이름 바꾸고, 원 형태로 베지 말고 180도만큼만 베는 모션과 효과로"): 각성하면 둘레 전체(원)를 베던 것 → 베는 쪽 앞 반원만. 칼자국도 반원이 한쪽 끝에서 반대쪽 끝으로 휘둘러진다 */ name: '수직 베기', tree: 'blade', icon: 0, slot: 1, dmg: L5([1, 1.2, 1.4, 1.65, 1.9]) /* 711번: 단도 던지기·화살 쏘기·창 찌르기와 같은 기본 공격 비율(2레벨 115% → 120%) */, r: L5([76, 76, 76, 76, 76]), sec: L5([1, 0.92, 0.84, 0.77, 0.7]), crit: L5([0, 0.04, 0.08, 0.12, 0.16]),   /* 316번(2026-11-20 사용자 "기본 스킬을 수평 베기로 하고 올릴수록 빠르기·데미지·크리티컬 확률"): 그림자 베기(단계마다 반경이 커짐 — 회오리 베기와 겹쳤다) → 반경은 그대로 두고 간격·피해·치명타 확률(어쌔신의 모든 타격에 더해진다) */
      desc: function (l) { return '가장 가까운 적 하나를 위에서 아래로 내려 벱니다 — 피해 ' + pc(this.dmg(l)) + ', 베는 간격 ' + pc(this.sec(l)); } },   /* 679번: 치명타 확률은 검의 숙련으로 옮겼다 */
    /* 388번(2026-11-26 사용자 "연속 베기는 왜 쿨타임이 없지" → "쿨타임 스킬로 — 잔상도"): 둘 다 기본 베기에 붙어 늘 나가던 것(벨 때마다 n번 더 / 벤 자리에서 한 번 더)을 **대기마다 따로 발동하는 스킬**로.
       연속 베기 = cd 초마다 가까운 적 t 명을 순식간에 n 번씩 벤다(한 번에 피해 dmg, 0.07초 간격 — 그동안 칼을 휘두르는 자세). 닿는 거리 = 근접 × 1.5.
       잔상 = cd 초마다 지금 선 자리에 분신을 남긴다 — 분신은 dur 초 동안 gap 초마다 제 둘레(근접 거리)의 가장 가까운 적을 벤다(피해 p). 무사는 계속 움직일 수 있다 */
    combo: { name: '연속 베기', tree: 'blade', icon: 10, slot: 1, cd: L5([5, 4.6, 4.2, 3.8, 3.4]), t: L5([1, 1, 2, 2, 3]), n: L5([3, 4, 4, 5, 6]), dmg: L5([1.32, 1.38, 1.5, 1.56, 1.68]) /* 762번(2026-12-09 사용자 "한 번 피해를 1.1에서 시작해"): 0.6·0.65·0.75·0.8·0.9 → 1.1~1.4. 763번(사용자 "해골기사 우두머리 셋을 25초에" → C안): ×1.2 */,
      desc: function (l) { return this.cd(l) + '초마다 가까운 적 ' + this.t(l) + '명을 순식간에 ' + this.n(l) + '번씩 벱니다 (한 번에 피해 ' + pc(this.dmg(l)) + ')'; } },
    whirl: { awk: { name: '칼날 장막', text: '도는 동안 모든 공격을 피합니다' },   /* 568번(2026-12-04 사용자 "회오리 베기의 각성과 검기 확장이 겹치네" · "생존기 쪽으로 간다면?" → 1번): 범위 1.5배(폭풍 칼날) → 도는 동안 무적 */ name: '회오리 베기', tree: 'blade', icon: 59, slot: 1, cd: L5([7, 6.5, 6, 5.5, 5]), w: L5([2, 2, 3, 3, 4]), r: 105, dmg: L5([1.08, 1.2, 1.32, 1.5, 1.68]) /* 763번(2026-12-09 사용자 C안): 0.9·1·1.1·1.25·1.4 ×1.2 */,
      desc: function (l) { return this.cd(l) + '초마다 제자리에서 돌며 둘레(반경 ' + this.r + ')의 적을 ' + this.w(l) + '번 벱니다 (피해 ' + pc(this.dmg(l)) + ')'; } },
    /* 진공참 (333번 — 이름은 사용자가 정함: "진공참으로 바꾸자 이름". 2026-11-20 사용자: "적진으로 순간이동해서 공격하는 암살 기능 없애고 검기를 뿌리는 스킬로 — 적진 한가운데로 들어가면 의도치 않게 죽을 수도"): 그림자 돌진(적이 가장 많은 쪽으로 몸이 뛰어듦)을 대체. 무사는 제자리에서 휘두르고, 초승달 모양 검기가 적이 가장 많은 쪽으로 날아가(dist) 길(폭 w) 위의 적을 모두 벤다. 코드 키는 dash 그대로 */
    dash: { awk: { pas: 'haste', name: '쌍진공참',   /* 391번: 각성 조건이던 전문가의 기술(last)을 383번에서 없애 얻을 길이 사라졌다 — 진공참은 검의 숙련(haste), 쥐덫·유독가스는 함정 개조(reach)로 */ text: '곧이어 진공참을 한 번 더 날립니다' }, name: '진공참', tree: 'blade', icon: 96, slot: 1, cd: L5([9, 8.5, 8, 7.5, 7]), dist: L5([220, 240, 260, 280, 300]), dmg: L5([1.6, 2, 2.4, 2.9, 3.4]), w: 40, speed: 640,
      desc: function (l) { return this.cd(l) + '초마다 적이 가장 많은 쪽으로 검기를 날려 ' + this.dist(l) + ' 거리까지 길 위의 적 모두에게 피해 ' + pc(this.dmg(l)) + ' (제자리에서 씁니다)'; } },
    guts: { awk: { name: '거대 검기', text: '소닉 블레이드가 1.5배 크고 넓어지며 60 더 멀리 나갑니다' } /* 672번(사용자 "소닉 블레이드가 기본적으로 적을 통과하도록"): 관통이 기본이 되어 각성 '검기 관통' → '거대 검기'(크기·폭 ×awkK, 사거리 +awkR) */, awkK: 1.5, awkR: 60, only: 'shadow', name: '그레이트 거츠', tree: 'blade', icon: 54, slot: 1, form: 16 /* 변신할 유닛 — unit 이라고 쓰면 아이콘이 유닛 그림 경로(skArt)로 간다 */, cd: L5([27, 26, 25, 24, 23]) /* 572번(사용자 "대기시간도 조금 줄여줘"): 30~26 → 27~23초 */, dur: L5([9, 10, 11, 12, 13]) /* 571번(사용자 "지속시간도 3초씩 늘려"): 6~10 → 9~13초 */, dmg: L5([1, 1.1, 1.2, 1.35, 1.5]), up: 0.4, w: 28, sc: 0.8, fast: 0.5,   /* 570번(2026-12-04 사용자 "소닉 블레이드 검기를 좀 더 크게 해주고 공격속도를 현재의 두 배로"): 검기 크기 0.5 → 0.8·폭 18 → 28, 변신 중 기본 공격 간격 × 0.5 */   /* 569번(2026-12-04 사용자 "신규 스킬 그레이트 거츠: 무사가 마법기사로 변신해서 일정 시간 동안 기본 공격이 소닉 블레이드(원거리 공격: 원작에 있음)로 변하고 모든 공격력과 방어력이 40% 증가" · 아이콘은 시안 "왼쪽" · "스킬 칸 액티브, 2번 제안대로(변신 중에도 다른 검술은 나간다)"): 적이 사거리 안에 있으면 저절로 켜진다. dur 초 동안 원작 마법기사(유닛 16) 모습, 기본 공격 = 검기 한 줄(진공참의 검기를 작게), _base × (1 + up), 받는 피해 × (1 − up) */
      art: function (ctx, x, y, w, h) {   /* 원작 마법기사의 서 있는 그림을 노란빛으로 (디코이 아이콘과 같은 방식 — 사람을 캔버스로 그리지 않는다). 그림이 아직 안 왔으면 빈 칸 */
        var D0 = root.__defense, t = D0 && D0.types[16], im = D0 && D0.assets.img.u16, f = t && t.frames[t.anim.idle[3]]; artBg(ctx, x, y, w, h);
        if (f && im && im.complete && im.naturalWidth) { var c = SK.guts._cv; if (!c) { c = SK.guts._cv = document.createElement('canvas'); c.width = f[2]; c.height = f[3]; var cx = c.getContext('2d'); cx.drawImage(im, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]); var id = cx.getImageData(0, 0, f[2], f[3]), d = id.data, P = [[255, 250, 65], [238, 218, 0], [172, 161, 0], [72, 64, 0]], q, lm, pc2; for (q = 0; q < d.length; q += 4) { lm = (0.3 * d[q] + 0.59 * d[q + 1] + 0.11 * d[q + 2]) * 1.6; pc2 = P[lm > 190 ? 0 : lm > 130 ? 1 : lm > 70 ? 2 : 3]; d[q] = pc2[0]; d[q + 1] = pc2[1]; d[q + 2] = pc2[2]; } cx.putImageData(id, 0, 0); }   /* 밝기로 원작 아이콘의 노란 네 색에 — 물들이기만 하면 어두운 갑옷이 바탕에 묻힌다 */
          var k = Math.min((w - 4) / f[2], (h - 2) / f[3]); ctx.drawImage(c, x + (w - f[2] * k) / 2, y + (h - f[3] * k) / 2, f[2] * k, f[3] * k); }
        ctx.restore(); },
      desc: function (l) { return this.cd(l) + '초마다 ' + this.dur(l) + '초 동안 마법기사로 변신합니다. 기본 공격이 적을 뚫고 멀리 나가는 소닉 블레이드(피해 ' + pc(this.dmg(l)) + ')가 되고 모든 피해 +' + pc(this.up) + ', 받는 피해 −' + pc(this.up); } },
    after: { name: '잔상', tree: 'blade', icon: 15, slot: 1, cd: L5([8, 7.5, 7, 6.5, 6]), dur: L5([2, 2.4, 2.8, 3.2, 3.6]), gap: 0.6, p: L5([0.6, 0.7, 0.8, 0.9, 1]),
      desc: function (l) { return this.cd(l) + '초마다 선 자리에 분신을 남깁니다 — 분신은 ' + this.dur(l) + '초 동안 ' + this.gap + '초마다 둘레의 가장 가까운 적을 벱니다 (피해 ' + pc(this.p(l)) + ')'; } },
    blood: { awk: { pas: 'regen', name: '흡혈 검', text: '처치 회복 2.5배, 회복 한도가 초당 최대 체력의 4%' }, cap: L5([0.012, 0.016, 0.02, 0.025, 0.03]), awkCap: 0.04,   /* 574번(2026-12-04 사용자 "피의 칼날을 좀 상향" → 1번): 처치 회복의 초당 한도(최대 체력 비율)가 1.2% 고정이라 회복량을 올려도 못 넘었다 → 단계별 1.2~3%, 각성 4%. 해독이 무사에서 빠진(573번) 자리 */ name: '피의 칼날', tree: 'pas', only: 'shadow', icon: 88,   /* 566번: 비켜 피하기와 둘 중 하나만(382번) → 둘 다 배울 수 있다 */   /* 382번(사용자 "피의 칼날은 패시브야" · "피의 칼날과 비켜 피하기는 둘 중에 하나만 배울 수 있게"): 스킬 칸을 차지하지 않는 패시브로, not = 이것을 배웠으면 카드에 안 나온다 */ bleed: L5([0.15, 0.2, 0.25, 0.3, 0.4]), heal: L5([0.4, 0.6, 0.8, 1, 1.2]),   /* 574번: 0.15~0.45 → 0.4~1.2 — 재 보니 한도(초당 1.2%)에 닿는 것은 각성한 채 한꺼번에 여럿을 벨 때뿐이고 평소에는 처치당 회복량이 너무 작아 한도만 올려서는 달라지지 않았다 */   /* 381번(사용자 "비켜 피하기와 피흡도 조금씩 너프"): 처치 회복 0.2~0.6 → 0.15~0.45 (−25%) */ kill: L5([0.02, 0.03, 0.04, 0.05, 0.07]),
      desc: function (l) { return '벤 적이 3초 동안 피를 흘립니다(초당 ' + pc(this.bleed(l)) + '). 쓰러뜨릴 때마다 체력 +' + this.heal(l) + '(초당 최대 체력의 ' + +((l >= 5 ? this.awkCap : this.cap(l)) * 100).toFixed(1) /* 5단계는 각성 한도 */ + '%까지), ' + pc(this.kill(l)) + ' 확률로 즉사(우두머리 제외)'; } },
    /* 트래퍼 전용 주력 (2026-11-19 사용자 "주력 스킬을 독 묻힌 단도, 폭발 단도 — 적이 맞았을 때 그 자리에서 스플래시"): 전직하면 둘 다 1단계로 생기고 카드로 올린다.
       스킬 칸을 차지하지 않는다(trait — 패시브 줄에 작은 칸). 단검이 맞은 자리에서 터진다(같은 적에게는 0.15초에 한 번 — 더블 드로잉의 추가 타격마다 터지지 않게) */
    /* 트래퍼 주력 둘 (303번, 2026-11-20 사용자 컨셉): 독 묻힌 단도 = 한 적만 세게 치고 중독 — 중독된 채 쓰러지면 그 자리에 독 구름(둘레에 큰 피해).
       암흑 단도(폭발 단도를 대체) = 맞은 적이 sec 초 동안 암흑 물질에 감염 — 그동안 쓰러지면 폭발해 둘레에 피해, sec 초가 지나면 풀린다. 전에는 둘 다 "맞은 자리에서 바로 터지는 범위 피해"라 폭발 함정·유독가스와 겹쳤다 */
    /* 폭탄 다발 투척 (311번, 2026-11-20 사용자 — 붉은보석 공주의 「병 다발 투척」에서 동작만): 트래퍼 전용. 사거리(range) 안에서 적이 가장 뭉친 곳으로 폭탄 n 개를 포물선으로 던진다.
       폭탄은 그 둘레(spread)에 흩어져 떨어져 각각 반경 r 로 터진다(피해 dmg). 따라가지 않는다 — 던진 자리에 떨어진다. 폭탄 던지기(한 발·맞은 자리)·폭발 함정(깔아 두고 기다림)과 달리 "멀리 있는 무리를 한 번에" */
    bunch: { only: 'trapper', name: '폭탄 다발 투척', tree: 'trap', icon: 64, slot: 1, cd: L5([6.5, 6, 5.5, 5, 4.5]), n: L5([3, 4, 5, 6, 7]), dmg: L5([0.7, 0.8, 0.9, 1, 1.15]), r: L5([32, 34, 36, 38, 42]), spread: 52, range: 210, fly: 0.45,
      desc: function (l) { return this.cd(l) + '초마다 적이 가장 뭉친 곳으로 폭탄 ' + this.n(l) + '개를 던집니다. 흩어져 떨어져 각각 반경 ' + this.r(l) + ' 안의 적에게 피해 ' + pc(this.dmg(l)); } },
    toxdag: { only: 'trapper', trait: 1, name: '독 폭탄', tree: 'trap', icon: 106, cd: L5([4, 3.6, 3.2, 2.8, 2.4]), n: L5([1, 1, 2, 2, 3]), dmg: L5([1.2, 1.5, 1.8, 2.1, 2.5]), dot: L5([0.4, 0.5, 0.6, 0.75, 0.9]), sec: 4, r: L5([50, 55, 60, 65, 72]), cloud: L5([1, 1.25, 1.5, 1.75, 2.1]), csec: 3,
      desc: function (l) { return this.cd(l) + '초마다 독 폭탄 ' + this.n(l) + '개를 던집니다 (피해 ' + pc(this.dmg(l)) + ', ' + this.sec + '초 동안 초당 ' + pc(this.dot(l)) + '). 중독된 적이 쓰러지면 독 구름 — ' + this.csec + '초 동안 초당 ' + pc(this.cloud(l)); } },
    darkdag: { only: 'trapper', trait: 1, name: '암흑 폭탄', tree: 'trap', icon: 103, cd: L5([5, 4.5, 4, 3.5, 3]), n: L5([1, 1, 2, 2, 3]), dmg: L5([0.5, 0.6, 0.7, 0.8, 0.9]), sec: 3, r: L5([60, 66, 72, 80, 90]), boom: L5([1.6, 2, 2.5, 3, 3.6]),
      desc: function (l) { return this.cd(l) + '초마다 암흑 폭탄 ' + this.n(l) + '개를 던집니다 (피해 ' + pc(this.dmg(l)) + '). 맞은 적이 ' + this.sec + '초 안에 쓰러지면 폭발 — 반경 ' + this.r(l) + ', 피해 ' + pc(this.boom(l)); } },   /* 485번(사용자 "카드에서 설명이 뚫고 나가면 간략히"): 네 줄을 꽉 채우던 설명 넷을 세 줄로 */
    sense: { name: '육감', tree: 'pas', icon: 9, v: L5([0.06, 0.12, 0.18, 0.24, 0.3]), desc: function (l) { return '적의 공격을 ' + pc(this.v(l)) + ' 확률로 피합니다'; } },
    pick: { awk: { pas: 'pick', name: '훔치기', text: '기본 공격이 3% 확률로 회복 물약을 떨어뜨립니다' }, steal: q('pickpot', 0.03),   /* 460번(2026-12-01 사용자 "소매치기를 각성하면 평타의 일정확률(10%)로 포션이 나오게"): 기본 공격(단검 던지기·수직 베기·후려치기) 한 번마다 steal 확률 — 맞은 적 자리에 회복 물약(바닥 아이템 max 까지) */ name: '소매치기', tree: 'pas', icon: 53, v: L5([1.25, 1.5, 1.75, 2, 2.3]), xp: L5([0.03, 0.06, 0.09, 0.12, 0.15]),   /* 사용자 "경험치 보너스를 좀 낮춰 줘": +5~25% → +3~15% */ desc: function (l) { return '경험치·아이템을 줍는 범위 ' + pc(this.v(l)) + ', 얻는 경험치 +' + pc(this.xp(l)); } },   /* 397번(2026-11-26 사용자 "소매치기 스킬은 어때?" → 약하다는 평가와 안 → "1, 2번도 넣어 줘"): 보석 끄는 범위만 → ① 얻는 경험치 +xp ② 필드 아이템(회복·자석·폭탄·상자)을 줍는 범위도 같은 배수 */
    /* 패시브 5종 추가 (2026-11-19, 뱀서류 분석 글의 "패시브 조건부 진화"): 이름은 붉은보석 도둑의 보조 스킬에서, 효과는 이 게임에 맞게 다시 풀었다 */
    power: { name: '비열한 전략', tree: 'pas', icon: 85, v: L5([0.08, 0.16, 0.24, 0.32, 0.4]), desc: function (l) { return '모든 피해 +' + pc(this.v(l)); } },
    haste: { name: '전문 도구', tree: 'pas', icon: 73, evo: { cls: 'shadow', name: '검의 숙련', crit: L5([0.04, 0.08, 0.12, 0.16, 0.2]), dmg: L5([0.08, 0.16, 0.24, 0.32, 0.4]),   /* 562번: 무사의 검의 숙련 = 베는 간격·스킬 대기 − (전과 같음) + 모든 피해 + (뺀 비열한 전략과 같은 수치, _base). 그림은 수직 베기의 검(아이콘 0) — 패시브라 흰빛으로 굳는다 */
        art: function (ctx, x, y, w, h) { var D0 = root.__defense, IC = D0 && D0.data.fx.icon, im = D0 && D0.assets.get('acticons'); if (!IC || !im) return; ctx.drawImage(im, 0, 0, IC.w, IC.h, x, y, w, h); } },
      v: L5([0.06, 0.12, 0.18, 0.24, 0.3]), desc: function (l, ev) { return ev ? '검을 다루는 솜씨가 늡니다. 베는 간격과 모든 스킬의 대기 −' + pc(this.v(l)) + ', 치명타 확률 +' + pc(this.evo.crit(l)) : '던지는 간격과 모든 스킬의 대기 −' + pc(this.v(l)); } },   /* 383번(2026-11-26 사용자): 무사에게는 이름·설명이 '검의 숙련 — 베는 간격'으로 보인다. 효과는 같다(기본 베기 간격·스킬 대기·궁극기 대기) */
    reach: { awk: { not: ['shadow'], name: '함정 포탑', text: '깔린 함정이 모두 적을 쏩니다 — 쥐덫은 작살 8발, 폭발 함정은 대포 5발' },   /* 448번(2026-12-01 사용자 "설치한 함정에 자동 사격 기능 … 각성시키면 그렇게 변이되게" · 작살은 쥐덫(원작 작살 함정 그림)에): 보스가 보이면 보스를 먼저. 작살 = 엔젤 나이트의 창 던지기(80), 대포 = 좀비의 핸드 밤(62) */
      tur: { n: q('turn', 0),   /* 453번(2026-12-01 사용자 "함정 중 쏘는 갯수를 제한하지 말고 함정의 최대 갯수를 제한하자"): 0 = 깔린 함정이 모두 쏜다(전에는 가까운 셋) */ range: q('turr', 180), harp: { sec: q('harpsec', 2), dmg: q('harpdmg', 0.6), slow: 1, arm: 80, spd: 560, ammo: q('harpammo', 8) }, can: { sec: q('cansec', 3.5), dmg: q('candmg', 1.2), r: 40, spd: 420, ammo: q('canammo', 5) } },   /* ammo = 그 함정이 쏘는 탄 수 — 다 쏘면 함정이 작게 터지며 사라진다 (사용자 "탄수 제한으로"). 대포알은 원작 핸드 밤이 어색해(사용자) 캔버스 쇠공 */
      name: '함정 개조', tree: 'pas', icon: 57, evo: { cls: 'shadow', name: '검기 숙련', cd: L5([0.03, 0.06, 0.09, 0.12, 0.15]),   /* 687번(2026-12-05 사용자 "검기 확장 개편: 검기 숙련으로 하고 기존 효과에 쿨감까지 넣어 줘"): 이름 검기 확장 → 검기 숙련, 범위 + 그대로에 모든 스킬·궁극기 대기 −3~15% (기본 공격 간격은 그대로 — 그건 검의 숙련 몫) */
      art: function (ctx, x, y, w, h) {   /* 검기 확장의 그림 (386번, 2026-11-26 사용자 "검기 확장의 스킬 아이콘으로 적절하게 다시 디자인 — 검기가 원으로 뻗는 느낌도 괜찮"): 가운데 세운 검에서 검기가 두 겹의 끊어진 원으로 퍼져 나간다. 원작 아이콘처럼 노란 그림(패시브라 화면에는 초록으로 물든다 — skArt) */
        var s = Math.min(w, h), cx = x + w / 2, cy = y + h / 2, i, pass = [['#2a1c02', 1], ['#ffe23a', 0]];
        ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        pass.forEach(function (p) { var o = p[1] ? s * 0.035 : 0; ctx.strokeStyle = p[0]; ctx.fillStyle = p[0];
          for (i = 0; i < 4; i++) { var a = i * 1.5708 + 0.7854; ctx.lineWidth = s * 0.075 + o * 2; ctx.beginPath(); ctx.arc(cx, cy, s * 0.29, a - 0.56, a + 0.56); ctx.stroke(); }   // 안쪽 고리: 굵은 호 넷
          for (i = 0; i < 4; i++) { var a2 = i * 1.5708; ctx.lineWidth = s * 0.045 + o * 2; ctx.beginPath(); ctx.arc(cx, cy, s * 0.43, a2 - 0.4, a2 + 0.4); ctx.stroke(); }   // 바깥 고리: 가는 호 넷 (엇갈리게)
          ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.24 - o); ctx.lineTo(cx + s * 0.05 + o, cy - s * 0.15); ctx.lineTo(cx + s * 0.05 + o, cy + s * 0.07); ctx.lineTo(cx - s * 0.05 - o, cy + s * 0.07); ctx.lineTo(cx - s * 0.05 - o, cy - s * 0.15); ctx.closePath(); ctx.fill();   // 칼날
          ctx.fillRect(cx - s * 0.12 - o, cy + s * 0.07 - o, s * 0.24 + o * 2, s * 0.05 + o * 2); ctx.fillRect(cx - s * 0.03 - o, cy + s * 0.12, s * 0.06 + o * 2, s * 0.1 + o); });   // 코등이·자루
        ctx.restore(); } }, v: L5([0.1, 0.2, 0.3, 0.4, 0.5]), desc: function (l, ev) { return ev ? '회오리 베기·진공참이 닿는 범위 +' + pc(this.v(l)) + ', 모든 스킬의 대기 −' + pc(this.evo.cd(l))   /* 386번(사용자 "검기 확장의 스킬 설명에 설화난영참 설명 지워"): 설화난영참은 338번에서 환영검으로 바뀌어 없는 스킬 — 실제로 범위가 늘어나는 것은 회오리 베기의 반경과 진공참의 거리 */ : '폭발·독 구름·덫이 닿는 범위 +' + pc(this.v(l)); } },   /* 무사의 길에서는 이름·설명이 검술용으로 바뀐다 (332번, 2026-11-20 사용자 "무사는 함정 관련 스킬이 아예 없어야 함") — 효과는 같은 범위 배수 */
    last: { off: true,   /* 383번(2026-11-26 사용자 "전문가의 기술 스킬(패시브)은 없애줘"): 카드에 나오지 않는다 — 정의는 남겨 둔다(옛 기록 카드의 그림·설명, _pv('last') 는 0) */ name: '전문가의 기술', tree: 'pas', icon: 71, evo: { cls: 'shadow', name: '전문가의 기술' }, v: L5([0.15, 0.3, 0.45, 0.6, 0.75]), desc: function (l, ev) { return (ev ? '그림자 숨기의 지속 시간 +' : '감속·묶기·독·숨기의 지속 시간 +') + pc(this.v(l)); } },   /* 무사에게는 함정·독 이야기를 빼고 보인다 */
    /* 비켜 피하기 (347번, 2026-11-23 사용자 "후반에 무사가 너무 어려운데 붉은보석 스킬 중에 회피나 무적기 또는 버티기류 아이디어" → 후보 중 "비켜 피하기로 가자" — 무도가의 「비켜 피하기」: 맞으면 재빠르게 옆으로 돌며 후속 공격을 피하고 잠시 무적): 무사 전용 패시브.
       맞은 뒤의 무적 시간이 0.25초 → v 초로 늘어난다(무리에 둘러싸여 연달아 맞는 것을 끊는다). 맞는 순간 옆으로 비켜서는 잔상이 잠깐 보인다 */
    parry: { only: 'shadow', awk: { name: '받아넘기기', text: '막기에 성공하면 0.5초 동안 다음 공격도 피합니다' }, inv: 0.5, name: '검 막기', tree: 'pas', icon: 1, v: L5([0.08, 0.13, 0.19, 0.24, 0.3]),   /* 567번(2026-12-04 사용자 "그 스킬은 빼고 막기를 패시브로 넣어주고 막기를 강화하면 0.5초 정도 비켜 피하기 효과" · "막은 걸 성공했을 때 주는 거야" · "8~30%로"): 비켜 피하기(맞은 뒤 무적 0.36~0.81초)를 대신한다 */ desc: function (l) { return pc(this.v(l)) + ' 확률로 공격을 검으로 막습니다'; } },
    spirit: { only: 'shadow', name: '투지', tree: 'pas', icon: 6, v: L5([0.2, 0.3, 0.4, 0.5, 0.6]), mv: 0.5, from: 0.7, full: 0.2, def: L5([0.04, 0.06, 0.08, 0.1, 0.12]),   /* 589번(사용자 "체력이 다는 일이 거의 없어서 70%로, 70% 이상이면 방어력 상승, 너무 크게는 아님"): from 0.5 → 0.7, 그 이상이면 받는 피해 −def */   /* 588번(2026-12-04 사용자 "투지 개편: 체력이 낮을수록 공격속도와 이동속도가 증가"): 피해 + 는 없애고 기본 공격 속도 +v, 이동 속도는 그 절반(mv) */   /* 573번(2026-12-04 사용자 "해독 스킬을 무사에서 제거하고 다른 특색 있는 걸" → 1번 투지): 체력이 from(50%) 아래로 내려갈수록 모든 피해 +, full(20%) 에서 최대 v. 아이콘은 원작 주먹(6) */ desc: function (l) { return '체력이 ' + pc(this.from) + ' 이상이면 받는 피해 −' + pc(this.def(l)) + '. 낮아질수록 빨라져 ' + pc(this.full) + '에서 공격 속도 +' + pc(this.v(l)) + ', 이동 속도 +' + pc(this.v(l) * this.mv); } },
    regen: { name: '해독', tree: 'pas', icon: 2, v: L5([q('regenv', 0.004), 0.006, 0.008, 0.01, 0.012]), desc: function (l) { return '1초마다 최대 체력의 ' + (this.v(l) * 100).toFixed(1) + '%를 회복합니다'; } }
  };
  /* 각성: 스킬 5단계 + 짝이 되는 패시브(단계 무관)를 갖추면 그 스킬에 효과가 하나 더 붙는다 (SK[k].awk = { pas, name, text }). 전직의 상위 스킬(evo)과는 따로 겹친다 */
  /* 마법궁수 (README 462, 2026-12-02 사용자 "이름을 마법궁수로, 고를 수 있는 특수 url, 기본 스킬만으로 진행"): Meshy 로 만든 모델을 sprite-tools/meshy_bake.py 로 구운 sim/u/98.png (걷기 8·서 있기·공격 7(놓는 순간 = 4번째)·쓰러짐 10).
     시험용 — 능력치·기본 공격의 틀은 도둑(55) 그대로, 스킬은 기본 공격(활 쏘기 = 단도 던지기의 값)과 축지법뿐이고 레벨업 카드·전직이 나오지 않는다(noCards). ?chars=1 의 고르는 화면에 나오고 ?hero=archer 면 바로 시작 */
  var ARC = {"fr":[[0,0,39,59,20,59],[40,0,42,59,20,59],[83,0,41,59,17,60],[125,0,40,59,16,60],[166,0,40,60,16,60],[207,0,39,61,19,60],[247,0,40,59,21,60],[288,0,40,60,20,60],[329,0,34,63,21,63],[364,0,35,62,19,62],[400,0,33,61,16,64],[434,0,33,62,16,65],[468,0,37,63,20,65],[0,64,29,63,15,64],[30,64,29,63,16,64],[60,64,32,63,19,64],[93,64,38,64,29,62],[132,64,31,63,21,63],[164,64,28,64,18,65],[193,64,32,65,21,65],[226,64,40,64,28,64],[267,64,32,65,21,64],[300,64,28,65,18,64],[329,64,29,64,20,63],[359,64,45,64,25,58],[405,64,38,65,19,59],[444,64,39,63,20,59],[0,130,38,66,20,59],[39,130,40,67,22,58],[80,130,37,67,20,59],[118,130,37,65,18,59],[156,130,39,63,20,59],[196,130,39,64,19,51],[236,130,43,62,23,51],[280,130,42,60,25,52],[323,130,40,60,24,51],[364,130,40,63,24,51],[405,130,39,63,20,52],[445,130,39,61,19,53],[0,198,40,62,20,52],[41,198,40,59,21,59],[82,198,32,59,16,60],[115,198,29,66,17,62],[145,198,32,67,15,60],[178,198,40,60,19,54],[219,198,39,77,18,77],[259,198,32,77,11,77],[292,198,32,76,11,76],[325,198,32,77,12,77],[358,198,36,70,16,70],[395,198,36,64,16,64],[432,198,32,63,11,63],[465,198,25,81,14,78],[0,280,22,82,13,79],[23,280,25,81,14,78],[49,280,26,81,16,78],[76,280,31,74,21,71],[108,280,27,69,17,66],[136,280,25,69,13,66],[162,280,38,76,30,71],[201,280,40,78,28,73],[242,280,40,76,28,71],[283,280,41,75,30,70],[325,280,41,69,30,64],[367,280,37,67,25,62],[405,280,38,68,21,63],[444,280,49,63,35,59],[0,363,50,66,35,62],[51,363,49,64,35,60],[101,363,49,63,34,59],[151,363,46,59,31,55],[198,363,39,58,25,54],[238,363,40,59,25,55],[279,363,39,61,21,50],[319,363,31,64,21,53],[351,363,32,62,21,51],[384,363,32,62,20,51],[417,363,36,61,20,50],[454,363,36,61,20,50],[0,430,32,61,21,50],[33,430,36,66,15,57],[70,430,35,67,14,58],[106,430,50,58,19,52],[157,430,47,58,14,55],[205,430,47,62,12,61],[253,430,47,66,11,65],[301,430,47,63,12,60],[349,430,55,51,13,43],[405,430,62,43,13,36],[0,498,60,48,16,43]],"anim":{"walk":{"n":8,"f":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39]},"idle":[40,41,42,43,44],"atk":{"n":7,"hit":3,"f":[45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79]},"die":{"n":10,"f":[80,81,82,83,84,85,86,87,88,89]}}}, ARC_ID = 98;
  var arcType = function (D) { if (D.types[ARC_ID]) return D.types[ARC_ID]; var B = D.types[55], T = Object.create(Object.getPrototypeOf(B)); Object.keys(B).forEach(function (k) { T[k] = B[k]; }); T.id = ARC_ID; T.name = '마법궁수'; T.img = 'u/' + ARC_ID + '.png'; T.frames = ARC.fr; T.fr = ARC.fr; T.anim = ARC.anim; T.img2 = 'u/' + ARC_ID + 'x2.png'; T.fr2 = ARC2.map(function (f) { return f.concat('u' + ARC_ID + 'x2'); }); D.types[ARC_ID] = T; return T; };
  /* 463번: 마법궁수의 2배 그림(u/98x2.png, 같은 굽기를 칸 280 으로 줄인 것 — 프레임 순서는 ARC 와 같다). 캔버스가 2배 이상으로 그려질 때(D.rs > 1) D._drawUnit 이 이 표로 절반 크기에 그린다 */
  var ARC2 = [[0,0,81,122,42,118],[82,0,87,122,41,119],[170,0,86,121,36,120],[257,0,81,122,32,120],[339,0,82,122,33,119],[422,0,81,122,40,119],[504,0,81,120,42,119],[586,0,80,122,40,120],[667,0,71,127,43,125],[739,0,71,127,39,125],[811,0,66,123,32,128],[878,0,67,125,33,130],[946,0,75,127,41,129],[0,128,60,129,30,128],[61,128,59,128,32,127],[121,128,65,126,38,126],[187,128,80,131,59,125],[268,128,63,129,42,126],[332,128,55,130,36,129],[388,128,65,131,42,129],[454,128,79,130,55,128],[534,128,64,130,42,127],[599,128,56,131,36,127],[656,128,59,130,40,126],[716,128,92,129,51,115],[809,128,78,130,39,117],[888,128,78,127,40,118],[0,260,78,132,41,118],[79,260,81,134,45,116],[161,260,77,134,41,117],[239,260,74,130,36,117],[314,260,78,127,39,117],[393,260,81,127,39,101],[475,260,86,126,45,102],[562,260,85,121,50,103],[648,260,81,121,49,102],[730,260,81,127,48,101],[812,260,80,128,41,104],[893,260,81,123,39,105],[0,395,81,125,40,104],[82,395,81,121,43,119],[164,395,65,119,32,119],[230,395,59,133,34,124],[290,395,65,134,31,119],[356,395,81,122,38,108],[438,395,79,154,37,153],[518,395,65,155,22,153],[584,395,64,154,21,152],[649,395,64,156,24,154],[714,395,74,142,33,140],[789,395,74,130,33,128],[864,395,64,128,22,126],[929,395,51,162,28,155],[0,558,46,164,26,157],[47,558,51,163,28,155],[99,558,53,163,33,155],[153,558,63,149,43,141],[217,558,56,139,35,131],[274,558,51,140,27,132],[326,558,78,152,61,141],[405,558,81,156,57,145],[487,558,81,154,57,142],[569,558,84,151,61,140],[654,558,84,140,61,128],[739,558,74,135,50,123],[814,558,76,137,42,125],[891,558,100,127,71,118],[0,723,101,132,70,123],[102,723,99,130,70,120],[202,723,99,128,68,118],[302,723,93,118,62,108],[396,723,81,117,50,107],[478,723,81,119,50,109],[560,723,79,123,41,99],[640,723,65,129,43,105],[706,723,64,126,43,102],[771,723,64,126,40,102],[836,723,73,124,40,100],[910,723,74,123,41,99],[0,856,63,122,41,98],[64,856,72,133,30,114],[137,856,72,134,28,115],[210,856,101,118,38,104],[312,856,96,117,29,109],[409,856,95,125,24,122],[505,856,95,133,23,130],[601,856,96,128,25,119],[698,856,113,102,27,85],[812,856,125,85,26,70],[0,991,120,98,32,86]];
  /* 궁수 계열 (README 464): 궁수 = 97(마법궁수와 같은 모델·동작, 머리만 검게 — sprite-tools/meshy_bake.py --hair dark), 마법창병 = 96(같은 모델에서 활·화살통을 떼고 긴 창, 찌르기·돌리기는 Mixamo 동작 리타겟). x2 = 2배 그림 */
  var ARC0_ID = 97, LAN_ID = 96, ARC0 = {"fr":[[0,0,39,59,20,59],[40,0,42,59,20,59],[83,0,41,59,17,60],[125,0,40,59,16,60],[166,0,40,60,16,60],[207,0,39,61,19,60],[247,0,40,59,21,60],[288,0,40,60,20,60],[329,0,34,63,21,63],[364,0,35,62,19,62],[400,0,33,61,16,64],[434,0,33,62,16,65],[468,0,37,63,20,65],[0,64,29,63,15,64],[30,64,29,63,16,64],[60,64,32,63,19,64],[93,64,38,64,29,62],[132,64,31,63,21,63],[164,64,28,64,18,65],[193,64,32,65,21,65],[226,64,40,64,28,64],[267,64,32,65,21,64],[300,64,28,65,18,64],[329,64,29,64,20,63],[359,64,45,64,25,58],[405,64,38,65,19,59],[444,64,39,63,20,59],[0,130,38,66,20,59],[39,130,40,67,22,58],[80,130,37,67,20,59],[118,130,37,65,18,59],[156,130,39,63,20,59],[196,130,39,64,19,51],[236,130,43,62,23,51],[280,130,42,60,25,52],[323,130,40,60,24,51],[364,130,40,63,24,51],[405,130,39,63,20,52],[445,130,39,61,19,53],[0,198,40,62,20,52],[41,198,40,59,21,59],[82,198,32,59,16,60],[115,198,29,66,17,62],[145,198,32,67,15,60],[178,198,40,60,19,54],[219,198,39,77,18,77],[259,198,32,77,11,77],[292,198,32,76,11,76],[325,198,32,77,12,77],[358,198,36,70,16,70],[395,198,36,64,16,64],[432,198,32,63,11,63],[465,198,25,81,14,78],[0,280,22,82,13,79],[23,280,25,81,14,78],[49,280,26,81,16,78],[76,280,31,74,21,71],[108,280,27,69,17,66],[136,280,25,69,13,66],[162,280,38,76,30,71],[201,280,40,78,28,73],[242,280,40,76,28,71],[283,280,41,75,30,70],[325,280,41,69,30,64],[367,280,37,67,25,62],[405,280,38,68,21,63],[444,280,49,63,35,59],[0,363,50,66,35,62],[51,363,49,64,35,60],[101,363,49,63,34,59],[151,363,46,59,31,55],[198,363,39,58,25,54],[238,363,40,59,25,55],[279,363,39,61,21,50],[319,363,31,64,21,53],[351,363,32,62,21,51],[384,363,32,62,20,51],[417,363,36,61,20,50],[454,363,36,61,20,50],[0,430,32,61,21,50],[33,430,39,59,24,59],[73,430,40,61,25,60],[114,430,39,66,26,58],[154,430,40,63,27,56],[195,430,40,58,27,53],[236,430,40,54,27,52],[277,430,39,40,27,39],[317,430,45,47,28,29],[363,430,59,50,36,26],[423,430,57,43,34,28]],"anim":{"walk":{"n":8,"f":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39]},"idle":[40,41,42,43,44],"atk":{"n":7,"hit":3,"f":[45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79]},"die":{"n":10,"f":[80,81,82,83,84,85,86,87,88,89]}}}, ARC02 = [[0,0,81,122,42,118],[82,0,87,122,41,119],[170,0,86,121,36,120],[257,0,81,122,32,120],[339,0,82,122,33,119],[422,0,81,122,40,119],[504,0,81,120,42,119],[586,0,80,122,40,120],[667,0,71,127,43,125],[739,0,71,127,39,125],[811,0,66,123,32,128],[878,0,67,125,33,130],[946,0,75,127,41,129],[0,128,60,129,30,128],[61,128,59,128,32,127],[121,128,65,126,38,126],[187,128,80,131,59,125],[268,128,63,129,42,126],[332,128,55,130,36,129],[388,128,65,131,42,129],[454,128,79,130,55,128],[534,128,64,130,42,127],[599,128,56,131,36,127],[656,128,59,130,40,126],[716,128,92,129,51,115],[809,128,78,130,39,117],[888,128,78,127,40,118],[0,260,78,132,41,118],[79,260,81,134,45,116],[161,260,77,134,41,117],[239,260,74,130,36,117],[314,260,78,127,39,117],[393,260,81,127,39,101],[475,260,86,126,45,102],[562,260,85,121,50,103],[648,260,81,121,49,102],[730,260,81,127,48,101],[812,260,80,128,41,104],[893,260,81,123,39,105],[0,395,81,125,40,104],[82,395,81,121,43,119],[164,395,65,119,32,119],[230,395,59,133,34,124],[290,395,65,134,31,119],[356,395,81,122,38,108],[438,395,79,154,37,153],[518,395,65,155,22,153],[584,395,64,154,21,152],[649,395,64,156,24,154],[714,395,74,142,33,140],[789,395,74,130,33,128],[864,395,64,128,22,126],[929,395,51,162,28,155],[0,558,46,164,26,157],[47,558,51,163,28,155],[99,558,53,163,33,155],[153,558,63,149,43,141],[217,558,56,139,35,131],[274,558,51,140,27,132],[326,558,78,152,61,141],[405,558,81,156,57,145],[487,558,81,154,57,142],[569,558,84,151,61,140],[654,558,84,140,61,128],[739,558,74,135,50,123],[814,558,76,137,42,125],[891,558,100,127,71,118],[0,723,101,132,70,123],[102,723,99,130,70,120],[202,723,99,128,68,118],[302,723,93,118,62,108],[396,723,81,117,50,107],[478,723,81,119,50,109],[560,723,79,123,41,99],[640,723,65,129,43,105],[706,723,64,126,43,102],[771,723,64,126,40,102],[836,723,73,124,40,100],[910,723,74,123,41,99],[0,856,63,122,41,98],[64,856,81,121,50,118],[146,856,81,122,50,118],[228,856,80,131,53,114],[309,856,80,129,54,111],[390,856,80,117,54,105],[471,856,80,111,55,104],[552,856,80,82,55,79],[633,856,90,94,56,58],[724,856,119,100,73,51],[844,856,114,87,68,55]];
  var LAN = {"fr":[[0,0,39,73,20,73],[40,0,39,78,17,78],[80,0,39,82,15,83],[120,0,40,87,16,88],[161,0,40,91,16,91],[202,0,39,92,19,91],[242,0,40,86,21,87],[283,0,40,82,20,82],[324,0,44,74,31,74],[369,0,44,79,28,79],[414,0,40,81,23,84],[455,0,34,83,17,86],[490,0,38,84,21,86],[529,0,37,84,23,85],[567,0,31,85,18,86],[599,0,40,80,27,81],[640,0,44,80,34,78],[685,0,38,81,28,81],[724,0,29,82,21,83],[754,0,29,82,21,82],[784,0,37,78,28,78],[822,0,32,78,23,77],[855,0,28,81,20,80],[884,0,33,82,25,81],[918,0,40,88,25,81],[959,0,33,89,19,82],[0,93,32,86,20,81],[33,93,31,84,20,77],[65,93,34,79,22,70],[100,93,34,76,20,68],[135,93,33,81,18,75],[169,93,35,87,20,80],[205,93,39,96,19,83],[245,93,40,93,23,82],[286,93,40,87,25,79],[327,93,40,83,24,74],[368,93,40,81,24,69],[409,93,39,79,20,68],[449,93,39,80,19,72],[489,93,40,90,20,80],[530,93,40,87,21,87],[571,93,40,89,24,90],[612,93,29,93,17,89],[642,93,33,90,16,83],[676,93,40,82,19,76],[717,93,37,68,17,69],[755,93,49,67,27,67],[805,93,59,78,35,77],[865,93,40,91,18,89],[906,93,40,88,19,87],[947,93,39,90,19,87],[0,190,55,79,32,76],[56,190,50,76,31,74],[107,190,77,59,61,57],[185,190,80,58,64,55],[266,190,90,59,73,55],[357,190,92,74,75,70],[450,190,91,72,74,68],[542,190,88,74,72,70],[631,190,91,62,76,56],[723,190,84,62,69,57],[808,190,92,56,74,53],[901,190,90,55,69,51],[0,270,92,57,73,53],[93,270,108,53,98,49],[202,270,110,54,98,50],[313,270,109,52,98,49],[423,270,96,57,81,52],[520,270,93,59,73,54],[614,270,66,55,45,48],[681,270,66,56,36,47],[748,270,66,54,32,48],[815,270,78,56,64,47],[894,270,81,58,66,47],[0,330,83,56,68,47],[84,330,65,62,38,50],[150,330,65,57,34,51],[216,330,37,63,20,48],[254,330,49,63,22,50],[304,330,60,66,24,56],[365,330,40,70,22,48],[406,330,40,71,21,47],[447,330,40,71,21,47],[488,330,55,65,23,50],[544,330,50,65,19,55],[595,330,39,95,24,95],[635,330,40,95,25,94],[676,330,54,61,40,53],[731,330,55,59,39,52],[787,330,42,57,29,52],[830,330,40,54,27,52],[871,330,39,69,27,54],[911,330,48,92,31,31],[0,426,86,48,57,26],[87,426,82,39,53,28],[170,426,37,78,15,78],[208,426,50,121,27,120],[259,426,110,56,24,58],[370,426,68,54,47,57],[439,426,36,119,13,121],[476,426,77,110,58,108],[554,426,108,63,24,61],[663,426,100,62,27,59],[764,426,81,62,63,65],[846,426,57,118,44,116],[904,426,80,84,30,83],[0,548,47,59,32,57],[48,548,70,107,54,107],[119,548,94,78,82,75],[214,548,71,60,18,58],[286,548,38,70,20,65],[325,548,113,53,94,51],[439,548,96,88,84,86],[536,548,41,95,29,90],[578,548,89,63,34,58],[668,548,85,80,66,79],[754,548,74,56,58,53],[829,548,43,64,24,63],[873,548,74,59,56,55],[0,656,93,54,72,43],[94,656,93,55,74,50],[188,656,86,79,74,70],[275,656,97,71,26,63],[373,656,52,69,39,62],[426,656,40,59,20,49],[467,656,88,53,66,46],[556,656,114,49,91,44],[671,656,36,70,22,41],[708,656,50,58,23,46],[759,656,108,63,85,49],[868,656,69,97,21,90],[938,656,38,75,25,64],[0,754,76,60,19,46],[77,754,108,51,83,39],[186,754,101,56,74,38]],"anim":{"walk":{"n":8,"f":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39]},"idle":[40,41,42,43,44],"atk":{"n":8,"hit":3,"f":[45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84]},"die":{"n":10,"f":[85,86,87,88,89,90,91,92,93,94]},"more":{"돌리기":{"n":8,"f":[95,96,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120,121,122,123,124,125,126,127,128,129,130,131,132,133,134],"hit":3}}}}, LAN2 = [[0,0,81,151,42,147],[82,0,81,160,35,157],[164,0,81,170,31,169],[246,0,81,181,32,179],[328,0,82,185,33,182],[411,0,81,188,40,185],[493,0,81,181,42,180],[575,0,80,167,40,165],[656,0,91,151,63,149],[748,0,89,160,57,158],[838,0,80,164,46,169],[919,0,67,169,33,174],[987,0,78,170,44,172],[1066,0,78,174,48,173],[1145,0,64,174,37,173],[1210,0,81,164,54,164],[1292,0,88,162,67,156],[1381,0,78,166,57,163],[1460,0,62,167,43,166],[1523,0,60,165,42,163],[1584,0,73,158,55,156],[1658,0,66,156,47,153],[1725,0,59,165,41,161],[1785,0,70,167,51,163],[1856,0,82,181,51,164],[1939,0,66,181,39,166],[0,189,63,176,40,164],[64,189,64,168,41,154],[129,189,69,160,45,142],[199,189,69,156,41,139],[269,189,66,164,36,151],[336,189,69,179,39,162],[406,189,81,195,39,169],[488,189,80,191,45,167],[569,189,82,181,50,163],[652,189,81,171,49,152],[734,189,81,165,48,139],[816,189,80,162,41,138],[897,189,81,168,39,150],[979,189,81,184,40,163],[1061,189,81,178,43,176],[1143,189,81,183,48,183],[1225,189,59,189,34,180],[1285,189,67,183,33,168],[1353,189,81,169,38,155],[1435,189,78,137,36,138],[1514,189,101,136,55,135],[1616,189,122,156,73,153],[1739,189,82,182,37,177],[1822,189,81,181,38,175],[1904,189,81,182,39,174],[0,385,112,157,66,151],[113,385,102,154,63,148],[216,385,156,118,124,113],[373,385,168,116,132,109],[542,385,184,120,148,110],[727,385,187,149,153,139],[915,385,187,146,152,137],[1103,385,178,148,145,139],[1282,385,185,124,153,111],[1468,385,172,126,140,114],[1641,385,187,113,151,105],[1829,385,187,110,144,101],[0,543,186,114,148,105],[187,543,220,106,200,97],[408,543,225,106,201,98],[634,543,222,106,200,98],[857,543,195,115,164,104],[1053,543,188,118,148,107],[1242,543,134,111,92,95],[1377,543,133,112,73,92],[1511,543,134,109,65,95],[1646,543,159,113,131,93],[1806,543,164,116,133,93],[0,662,170,113,139,93],[171,662,133,126,79,99],[305,662,134,113,70,100],[440,662,77,127,41,95],[518,662,99,128,44,100],[618,662,121,133,49,112],[740,662,82,141,45,95],[823,662,81,144,43,94],[905,662,82,144,42,93],[988,662,111,131,45,98],[1100,662,102,131,38,110],[1203,662,81,196,50,193],[1285,662,81,195,50,191],[1367,662,109,123,81,106],[1477,662,114,122,81,104],[1592,662,86,116,60,104],[1679,662,80,111,55,104],[1760,662,80,141,55,108],[1841,662,96,186,62,62],[0,859,175,98,115,51],[176,859,167,79,107,55],[344,859,74,158,30,156],[419,859,102,246,55,242],[522,859,221,115,47,116],[744,859,139,109,96,114],[884,859,77,241,29,244],[962,859,156,224,118,216],[1119,859,220,126,50,121],[1340,859,204,125,55,118],[1545,859,165,124,127,129],[1711,859,113,240,88,232],[1825,859,163,168,61,165],[0,1106,94,118,65,113],[95,1106,141,215,109,214],[237,1106,193,159,167,151],[431,1106,148,123,38,117],[580,1106,76,142,40,131],[657,1106,235,105,194,100],[893,1106,194,178,169,172],[1088,1106,84,192,59,180],[1173,1106,180,126,69,115],[1354,1106,173,162,135,158],[1528,1106,151,112,118,105],[1680,1106,88,130,47,126],[1769,1106,151,119,113,110],[0,1322,189,110,146,86],[190,1322,194,112,153,100],[385,1322,174,157,148,138],[560,1322,196,145,52,126],[757,1322,107,141,81,125],[865,1322,81,118,40,97],[947,1322,177,106,132,91],[1125,1322,231,99,184,87],[1357,1322,74,142,44,81],[1432,1322,101,117,46,92],[1534,1322,223,128,176,98],[1758,1322,139,194,43,179],[1898,1322,80,152,50,128],[0,1517,155,122,38,92],[156,1517,219,103,169,78],[376,1517,206,113,151,75]];
  var mkType = function (D, id, name, J, F2) { if (D.types[id]) return D.types[id]; var B = D.types[55], T = Object.create(Object.getPrototypeOf(B)); Object.keys(B).forEach(function (k) { T[k] = B[k]; }); T.id = id; T.name = name; T.img = 'u/' + id + '.png'; T.frames = J.fr; T.fr = J.fr; T.anim = { walk: J.anim.walk, idle: J.anim.idle, atk: J.anim.atk, die: J.anim.die }; T.img2 = 'u/' + id + 'x2.png'; T.fr2 = F2.map(function (f) { return f.concat('u' + id + 'x2'); }); D.types[id] = T; return T; };
  var arc0Type = function (D) { return mkType(D, ARC0_ID, '궁수', ARC0, ARC02); };
  var lanType = function (D) { var T = mkType(D, LAN_ID, '마법창병', LAN, LAN2); if (!T.thrustA) { var m = LAN.anim.more['돌리기']; T.thrustA = T.anim.atk; T.spinA = { n: m.n, hit: m.hit != null ? m.hit : 3, f: m.f }; } return T; };   /* 공격 동작 둘: 찌르기(thrustA) · 돌리기(spinA) — 쓸 때마다 anim.atk 를 갈아 끼운다 (_lanPose) */
  var CHARS = { on: !/[?&]chars=0/.test(root.location.search),   /* 478번(2026-12-03 사용자 "캐릭터 선택 창까지 정식으로 배포하자"): 고르는 화면이 늘 뜬다(?chars=0 이면 예전처럼 바로 도둑) */ hero: (/[?&]hero=([a-z]+)/.exec(root.location.search) || [])[1] || null,
    list: [{ k: 'thief', name: '도둑', unit: 55, col: '#9cc0ff', h: 75 /* 고르는 화면의 키: 기본 88 에서 궁수 머리 하나(약 13)만큼 작게 — 같은 키면 도둑이 비대해 보인다(사용자, 549번) */, lines: ['단검을 던지는 날랜 도둑', '대도·무사로 전직'] }, { k: 'archer', name: '궁수', unit: ARC0_ID, col: '#ff9db0', lines: ['활을 쏘는 궁수', '마법궁수·마법창병으로 전직'] }] };
  var CLS = {
    /* lines = 전직 카드의 설명 — 짧고 쉬운 말로 세 줄(무엇을 하는 갈래인지 · 특징 · 궁극기). 2026-11-20 사용자 "사람이 읽기 쉬운 형태로 길지 않게". 자세한 수치는 스킬 칸을 꾹 눌러 본다 */
    venom: { name: '대도', icon: 61, hp: 20, hpLv: 5, armor: 1.12,   /* 365번(2026-11-23 사용자 "대도의 생명력과 방어력을 무사보다 약하게"): 전직 때 체력 +50 → +hp, 레벨마다 체력 +6 → +hpLv, 받는 피해 × armor (무사는 +50 · +6 · ×0.92) */ drop: ['poison', 'gas'],   // 쓰로워는 물리 공격만 — 독 단도·유독가스를 못 쓴다 (2026-11-20 사용자 "쓰로워의 독 단도 제거, 물리 공격만으로 승부"). 출혈은 물리라 그대로
   // 이름 (2026-11-19 사용자): 베놈 쓰로워 → 쓰로워 · 사일런트 트래퍼 → 트래퍼 · 섀도우 인필트레이터 → 어쌔신
 col: '#ffcf7a', lines: ['단검을 가장 많이, 가장 넓게 던집니다', '적은 피를 흘리고 다팅 피버 강화', '궁극기 「무차별 난사」: 화면 전체에 단검'] },
    /* 전직은 두 갈래로 확정 (319번, 2026-11-20 사용자: "전직을 두 갈래로 확정. 네이밍은 대도의 길, 무사의 길. 기존의 함정 전문가 전직은 없애자"). 트래퍼의 정의는 CLS_OFF 로 옮겨 두었다 — 폭탄 던지기·독 폭탄·암흑 폭탄·폭탄 다발·폭탄 개미 코드는 남아 있지만 고를 수 없다 */
    shadow: { name: '무사', icon: 80, col: '#c9a8ff', unit: 15, drop: ['pick', 'power', 'sense', 'regen', 'scatter', 'fever'],   /* 585번(2026-12-04 사용자 "회오리 베기를 전직하자마자 주던데 취소해줘"): 단도 흩뿌리기·다팅 피버가 전직 때 회오리 베기로 바뀌던 것을 없앰 — 그 단계만큼 카드로 돌려받는다 */   /* 566번(2026-12-04 사용자 "육감을 뺐으면 좋겠고 비켜 피하기와 피의 칼날 둘 다 배워도 될 것 같은데"): 무사는 육감도 없다 — 회피는 비켜 피하기가 맡는다 */   /* 562번(2026-12-04 사용자 "무사에서 비열한 전략 제거. 검의 숙련을 검 모양 아이콘으로 수정하고 베는 간격 + 데미지 상승으로 재설계해서 교체"): 비열한 전략의 피해 +8~40% 는 검의 숙련(haste.evo.dmg)으로 옮겼다 */   /* 561번(2026-12-04 사용자 "무사는 소매치기 스킬을 없애 줘"): 전직하면 사라지고 그 단계만큼 카드로, 카드·도감에도 안 나온다 */ hp: q('bhp', 70), hpLv: q('bhplv', 8), lines: ['마법전사가 되어 칼로 가까이서 벱니다', '그림자에 숨었다가 적을 눌러 기습합니다', '궁극기 「천지파열무」: 대지를 가릅니다', '한 명씩 베는 길 — 대도보다 어렵습니다'] }
  };
  var CLS_OFF = {
    trapper: { name: '트래퍼', icon: 64, unit: 59, stat: 56,   /* 모습 = 확장판 환술사(59) 그대로 (2026-11-20 사용자 "이제부터 트래퍼의 아트는 확장판의 환술사의 아트를 그대로"). 능력치·단도 던지기는 대도(stat 56) 것 — 그림만 바뀐다. 전에는 대도 그림의 보라색만 녹색으로 돌렸다 */ drop: ['fever', 'scatter', 'double', 'surprise', 'assassin'],   /* 단도 흩뿌리기·더블 드로잉도 못 쓴다 (2026-11-20 사용자 "트래퍼는 단도 흩뿌리기 스킬 없어야 함" · "더블 드로잉도 없어야 해") */ col: '#7fe36a', lines: ['단검 대신 폭탄 — 한 발은 약하지만 둘레까지 터집니다', '독 폭탄·암흑 폭탄과 더 많은 함정(+3개씩)', '궁극기: 폭탄 개미 떼가 화면 곳곳으로 달려가 터집니다'] }
  };
  /* 궁극기 (2026-11-19 사용자 안: "각 전직마다 대표되는 궁극기를 하나씩"): 전직하면 궁극기 칸(축지법 칸 왼쪽)에 그 전직의 궁극기가 들어온다. 직접 누르는 스킬은 축지법과 이것 둘뿐 — 나머지는 전부 자동.
     이름은 붉은보석 도둑의 전직별 상위 스킬에서. 대기 ULT.cd 초(전문 도구 패시브가 줄인다), 준비되면 칸이 금빛으로 맥박친다 */
  var ULT = { cd: q('ultcd', 30),
    venom: { name: '무차별 난사',   /* 343번(사용자): 크레이지 샷 → 무차별 난사. 코드 안의 이름(crazy·cz)과 주석의 '크레이지 샷'은 같은 스킬 */ icon: 54, sec: q('czsec', 3.5), secLv: 0.35, secMax: 5.6, gap: 0.07, per: q('czper', 2), mul: q('czmul', 1.04),   /* 363번(2026-11-23 사용자 "대도 무차별 난사는 현재보다 1.5배 더 강하게 만들어 주고 이동기를 되살려 줘"): 한 자루 피해 69% → 104%, 쓰는 동안 다시 움직일 수 있다(345번의 이동 금지를 풂) */   /* 345번(2026-11-23 사용자 "시전 중에 움직일 수 없게, 대신 데미지를 15% 상향, 궁극기 타임이 길어서 지금의 70% 로"): 시간 5(+0.5/10레벨, 최대 8) → 3.5(+0.35, 최대 5.6), 던지는 간격 0.1 → 0.07(시간이 줄어도 던지는 횟수는 그대로), 한 자루 피해 60% → 69%. 쓰는 동안 조작이 안 먹는다 */ crit: q('czcrit', 0.35), critCap: 0.9, leech: { per: q('czleech', 0.003), cap: q('czleechcap', 0.25) }, near: 560, charge: q('czcharge', 0.7), tail: 0.15, big: q('czbig', 2.4), spark: 1.7,   /* big = 끝에 들어가는 타격의 섬광 크기(다팅 피버 1.7 — 사용자 "타격 이펙트가 더 크게, 궁극기니까"), spark = 난사 중 맞는 자리의 섬광 */ blur: q('czblur', 12), ghost: 0.16, ghostA: q('czalpha', 0.3),   /* 잔상의 진하기 — 0.5 는 "너무 불투명"(사용자) */ speed: 900, life: 1.2,   /* 343번(사용자 "잔영이 캐릭과 너무 멀리 있다 — 던지는 모션이 너무 빨라서 잔영이 생기는 느낌, 적이 없어도 그 기간 동안 계속 난사"): 둘레의 환영 여섯(반지름 64) → 도둑 자신이 던지는 동작을 초당 40 프레임으로 되풀이, 던질 때마다 몸 옆 blur 안에 잔상(ghost 초). 적이 없으면 아무 쪽으로 던진다 */
      /* 342번(2026-11-20 사용자 "크레이지샷: 현재 화면 모든 적 대상으로 단도를 난사한다. 타격 순서는 랜덤하게, 연출은 환영이 보여서 각 방향으로 던지기. 최초는 5초. 위력은 크리티컬 확률 증가로" → 설계안대로): 다팅 퓨리(302번, 한 줄 단검 폭풍)를 대체.
         sec 초(도둑 레벨 10마다 +secLv, 최대 secMax) 동안 gap 마다 per 자루(초당 20). 화면(near) 안의 적을 섞은 목록에서 차례로 꺼내 던지고, 다 꺼내면 다시 섞는다(우두머리는 두 번 넣는다). 한 자루 피해 mul, 이 단검만 치명타 확률 +crit(상한 critCap — 평소 상한 GROW.critMax 를 넘는다).
         도둑 둘레 ring 에 환영 n 개(60°마다) — 대상 쪽에 가장 가까운 환영이 그쪽을 보고 던진다. 단검은 speed 로 날아가 닿을 때 맞는다. 도둑은 자유롭게 움직이고 자동 공격도 계속된다 */
      art: function (ctx, x, y, w, h) {   /* 버튼 그림: 터지는 타격 섬광 셋 — 가시 돋친 빛무리 안의 흰 별 (343번, 사용자가 보인 참고 그림 "이것처럼, 색은 기존 스킬색과 비슷한 톤으로" — 구도만 참고, 바탕은 단검 그림들과 같은 청록, 캔버스로 이 게임에서 그린 것. 그 전의 조준선 그림은 뺐다) */
        var s = Math.min(w, h); artBgTeal(ctx, x, y, w, h);
        var star = function (px, py, r, n, rot, inner, col) { ctx.fillStyle = col; ctx.beginPath(); for (var i = 0; i < n * 2; i++) { var a = rot + i * 3.1416 / n, rr = i % 2 ? r * inner : r * (i % 4 ? 1 : 0.8); ctx[i ? 'lineTo' : 'moveTo'](px + Math.cos(a) * rr, py + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); };
        [[0.56, 0.34, 0.3, 0.2], [0.27, 0.7, 0.22, 0.9], [0.74, 0.72, 0.24, 0.5]].forEach(function (b) { var px = x + w * b[0], py = y + h * b[1], r = s * b[2];
          var g = ctx.createRadialGradient(px, py, 0, px, py, r * 1.5); g.addColorStop(0, 'rgba(120,230,240,.75)'); g.addColorStop(1, 'rgba(40,150,170,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, r * 1.5, 0, 6.2832); ctx.fill();
          star(px, py, r * 1.25, 9, b[3], 0.62, 'rgba(63,166,173,.9)'); star(px, py, r * 0.95, 7, b[3] + 0.4, 0.5, '#8fe6ee'); star(px, py, r * 0.72, 5, b[3] + 0.9, 0.42, '#ffffff'); });
        ctx.restore(); },
      secOf: function (lv) { return Math.min(this.secMax, this.sec + this.secLv * Math.floor((lv || 1) / 10)); },
      desc: function () { return '잔상이 남을 만큼 빠르게 ' + this.sec + '초 동안(레벨 10마다 +' + this.secLv + '초, 최대 ' + this.secMax + '초) 화면의 모든 적에게 무작위 순서로 단검을 난사합니다 — 그동안 적은 그대로 움직이지만 도둑은 모든 공격을 회피하고, 피해는 끝난 뒤 한꺼번에. 초당 ' + Math.round(this.per / this.gap) + '자루, 한 자루 피해 ' + Math.round(this.mul * 100) + '%, 치명타 확률 +' + Math.round(this.crit * 100) + '%. 맞은 적은 피를 흘립니다. 끝나면 맞힌 단검 한 자루마다 최대 체력의 ' + (this.leech.per * 100).toFixed(1) + '%를 회복합니다(최대 ' + Math.round(this.leech.cap * 100) + '%).'; } },
    trapper: { name: '폭탄 개미', icon: 64, unit: 68, n: q('antn', 16), scale: 0.6, speed: 190, near: 460, fuse: 2.3, gap: 0.07, r: 86, mul: q('antmul', 2.8), stun: 1.1,   /* 314번(2026-11-20 사용자 "흑마술파의 개미를 크기를 줄여서 내보내는 쪽으로, 궁극기로, 여러 마리 내보내서 거의 맵 전체에 타격"): 독무(큰 독 구름 + 폭발 함정 여섯)를 대체.
         작은 개미 n 마리가 도둑 둘레에서 나와 화면의 적들에게 흩어져 달려가(서로 가장 멀리 떨어진 적들을 고른다 — 화면 전체에 퍼지게) 붙어 다니다가 fuse 초 뒤 차례로(gap) 터진다. 반경 r, 피해 mul, 맞은 적은 stun 초 굳는다(우두머리 제외). 적은 개미를 공격하지 않는다 */
      desc: function () { return '작은 폭탄 개미 ' + this.n + '마리가 화면의 적들에게 흩어져 달려가 ' + this.fuse + '초 뒤 터집니다 (반경 ' + this.r + ', 피해 ' + Math.round(this.mul * 100) + '%, ' + this.stun + '초 굳음).'; } },
    shadow: { name: '천지파열무', icon: 41,
      art: function (ctx, x, y, w, h) {   /* 버튼 그림: X 자로 불을 뿜는 균열 (322번, 사용자 "천지파열무 스킬 버튼 아트를 X 자로 불 뿜는 그림으로") — 아이콘 시트에 없어 캔버스로 */
        var cx = x + w / 2, cy = y + h / 2, rx = w * 0.42, ry = h * 0.42, i, P2 = [[-1, -1], [1, 1], [1, -1], [-1, 1]], pass = [['rgba(255,60,10,.35)', w * 0.34], ['#ff5a14', w * 0.17], ['#ffb23c', w * 0.10], ['#1a0603', w * 0.045]];
        ctx.save(); ctx.fillStyle = '#16090a'; ctx.fillRect(x, y, w, h); var bgd = ctx.createRadialGradient(cx, cy, 1, cx, cy, w * 0.7); bgd.addColorStop(0, 'rgba(255,120,30,.55)'); bgd.addColorStop(1, 'rgba(60,10,5,0)'); ctx.fillStyle = bgd; ctx.fillRect(x, y, w, h);
        ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        pass.forEach(function (ps) { ctx.strokeStyle = ps[0]; ctx.lineWidth = ps[1]; for (i = 0; i < 4; i += 2) { var a = P2[i], b = P2[i + 1]; ctx.beginPath(); ctx.moveTo(cx + a[0] * rx, cy + a[1] * ry); ctx.lineTo(cx + a[0] * rx * 0.45 + b[1] * w * 0.05, cy + a[1] * ry * 0.5); ctx.lineTo(cx - a[1] * w * 0.03, cy); ctx.lineTo(cx + b[0] * rx * 0.5 - a[1] * w * 0.05, cy + b[1] * ry * 0.45); ctx.lineTo(cx + b[0] * rx, cy + b[1] * ry); ctx.stroke(); } });
        P2.forEach(function (c, n) { for (i = 0; i < 3; i++) { var k = 0.35 + i * 0.3, fx = cx + c[0] * rx * k, fy = cy + c[1] * ry * k, fh = h * (0.16 + 0.05 * ((n + i) % 2)); ctx.fillStyle = i % 2 ? '#ffd24a' : '#ff8a1e'; ctx.beginPath(); ctx.moveTo(fx - w * 0.06, fy); ctx.lineTo(fx + c[0] * w * 0.02, fy - fh); ctx.lineTo(fx + w * 0.06, fy); ctx.closePath(); ctx.fill(); } });
        var cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 0.2); cg.addColorStop(0, 'rgba(255,250,220,.95)'); cg.addColorStop(1, 'rgba(255,180,60,0)'); ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx, cy, w * 0.2, 0, 6.2832); ctx.fill(); ctx.restore(); }, mul: q('pamul', 3.2), floorUnit: 54, floor: q('pafloor', 0.8),   /* 362번(2026-11-23 사용자 "무사 궁극기가 갈수록 약해지는 듯" → "흑기사 체력 대비 항상 80%로"): 피해 = 공격력 × mul 과 '지금 시점 흑기사(floorUnit) 체력 × floor' 중 큰 쪽. 적 체력은 레벨·웨이브·최후의 3분에 따라 불어나는데 궁극기는 강화 수단이 없어 6웨이브 20% → 최후의 3분 10% 로 떨어졌었다 */ near: 560, burn: 0.25, melt: { v: q('meltv', 0.4), dur: q('meltdur', 12) }, fxMax: 36, face: [-1, 1], pose: [0, 1, 1], charge: 0.9, plant: 0.25, grow: 0.7, hold: 0.15, stage: 0.42, bands: [170, 340], tail: 0.05, out: 0.85, life: 4.15,   /* tail: 셋째 폭발이 끝나자마자 피해 (사용자 "1차 폭 → 2차 폭 → 3차 폭 끝나자마자 데미지") */   /* 326번(2026-11-20 사용자 — 창세기전3 영상을 보고): 기 모으기(charge, 보랏빛 기운이 연기처럼 몸으로 모인다) → 칼 꽂기(plant, 흰 섬광·고리·금빛 빛기둥) → 갈라짐(grow + hold) → **터짐 3단계**(stage 초씩, 가까운 곳 bands[0] 안 → 가운데 → 먼 곳) → tail 초 뒤 **모든 적이 한꺼번에 피해** → out 초 동안 사그라짐. life 는 이 합. 끝날 때까지 칼을 꽂은 자세·무적 */ /* plant = 칼을 바닥에 꽂는 시간 — 그 뒤에 땅이 갈라진다 (사용자 "칼을 바닥에 꽂으면 땅이 갈라지고 불꽃이 튀어나오는 느낌") */   /* 317번(2026-11-20 사용자: "진짜 궁극기는 '천지파열무' — 모티브는 창세기전3 의 살라딘·데미안이 쓰는 기술, 전체 맵 대상, 이펙트 최대한 비슷하게" + 참고 화면): 검으로 땅을 내리치면 발밑에서 사방(네 귀퉁이 + 좌우)으로 **용암 빛 균열**이 화면 끝까지 갈라져 나가고, 화면의 모든 적 발밑에서 불기둥이 솟는다.
         화면(near) 안의 적 모두에게 피해 mul, 3초 동안 불탐(초당 burn). 그림은 전부 캔버스로 그린다(균열 = 들쭉날쭉한 꺾은선 + 가지, 주황 빛무리·붉은 속·검은 틈, 가장자리 불꽃) — 원작 그림은 쓰지 않는다 */
      desc: function () { return '검으로 땅을 내리쳐 사방으로 대지를 가릅니다 — 화면의 모든 적을 덮치고, 적은 3초 동안 불탑니다. 끝날 때까지 움직일 수 없고, 그동안 무적입니다.'; } } };
  /* 숙련 카드 (343번, 2026-11-20 사용자 "레벨 40후반에 이제 스킬업할게 없어서 체력회복만 계속 나오네 — 다른 패시브 스킬이나 스킬 업 조정"): 뽑을 스킬이 3장보다 적어지면 이 카드들이 채운다. 고를 때마다 한 칸 쌓이고(max 까지), 효과 = 쌓인 수 × v.
     dmg = 모든 피해(비열한 전략과 더한다) · spd = 던지는 간격·스킬 대기(전문 도구와 더한다) · crit = 치명타 확률(상한 GROW.critMax 그대로) · hp = 최대 체력(고를 때 그만큼 회복). 넷 다 차면 다시 응급처치만 */
  var MAST = { dmg: { name: '숙련 — 급소 공략', icon: 85, v: 0.05, max: 10, desc: function (n) { return '모든 피해 +' + pc(this.v) + ' (지금 +' + pc(n * this.v) + ')'; } },
    spd: { name: '숙련 — 손놀림', icon: 73, v: 0.025, max: 8, desc: function (n) { return '던지는 간격과 모든 스킬의 대기 −' + (this.v * 100).toFixed(1) + '% (지금 −' + (n * this.v * 100).toFixed(1) + '%)'; } },
    crit: { name: '숙련 — 날카로운 눈', icon: 63, v: 0.02, max: 10, desc: function (n) { return '치명타 확률 +' + pc(this.v) + ' (지금 +' + pc(n * this.v) + ', 최대 ' + pc(GROW.critMax) + '까지)'; } },
    hp: { name: '숙련 — 강인함', icon: 2, v: 25, max: 10, desc: function (n) { return '최대 체력 +' + this.v + ', 그만큼 회복 (지금 +' + n * this.v + ')'; } } };
  /* 둘째 궁극기 칸 (README 366, 2026-11-23 사용자 "무사 궁극기 투룡 생성. 공격 방향으로 큰 빨간 용 머리가 나가면서 일직선상의 대지 전부에 폭발 + 화염 피해" → 칸을 하나 더, 쿨타임은 따로. "피해 범위는 가로 크기 화면 기준 1/3 이상은 때려야"):
     투룡 = 가까운 적 쪽(없으면 걷던 쪽)으로 붉은 용(거울전쟁의 드래곤 그림, scale 배)이 speed 로 range 만큼 날아간다. 지나간 길(폭 = half × 2 = 150, 화면 가로 390 의 38%)의 적에게 피해 = 공격력 × mul(400%) + 불탐(초당 burn, 3초).
     용이 지나간 자리는 step 마다 폭 가득 폭발하고 fireSec 초 동안 불길이 남아, 그 위의 적이 fireTick 마다 공격력 × fireMul 을 받는다. 쓰는 순간 0.6초 무적, 움직임은 막지 않는다 */
  var ULT2 = { shadow: { name: '투룡', icon: 41, unit: 47, cd: q('dragoncd', 36), charge: q('dragoncharge', 0.8), slash: 0.22, pose: [1, 3],   /* 사용자 "무사의 모션은 가로베기 모션. 처음엔 느리게 기를 모은 후 칼을 슬래시하면 용이 나간다": charge 초 동안 칼을 치켜든 자세(pose[0])로 붉은 기운을 모으고(제자리·무적), 가로로 베는 순간(pose[1] 부터, 붉은 칼자국 slash 초) 용이 나간다 */ speed: q('dragonspd', 250),   /* 400 → 250 (369번, 사용자 "너무 빨라서 안 보임"). 같은 때 용 머리만 캔버스로 그려 봤으나 "너무 조악해" — 370번에 원작 드래곤 그림으로 되돌리고 속도만 남겼다 */ range: 640, half: q('dragonhalf', 75), mul: q('dragonmul', 4), floorUnit: 54, floor: q('dragonfloor', 0),   /* 사용자 "데미지는 공격력의 400% 정도" — 흑기사 체력 바닥값은 쓰지 않는다 (0) */ burn: q('dragonburn', 0.533), burnPct: q('dragonpct', 0.05),   /* 434번(2026-11-27 사용자 "투룡의 화염 데미지를 최대 체력의 5% 정도 달게 해 주고 상태이상 화상을 입혀 줘"): 타는 3초 동안의 합계가 적어도 그 적 최대 체력의 burnPct (공격력 기준 burn 과 견주어 큰 쪽). 보스는 전체 체력(세 형태 합) 기준 */   /* 401번(2026-11-26 사용자 "투룡의 불타는 데미지가 약해서 투룡 데미지의 불타는 동안 40%까지로"): 맞은 적이 3초 동안 타며 받는 합계 = 투룡 피해(mul 400%)의 40% = 공격력의 160%. 불탐은 0.5초마다 burn × 0.5 를 여섯 번 → 합계 = burn × 3 이므로 burn = 4 × 0.4 ÷ 3. 전에는 0.1(합계 30% = 투룡 피해의 7.5%). 바닥에 남는 불길(fireMul)은 그대로 */ fireSec: 2.6, fireTick: 0.4, fireMul: 0.1,   /* 불길·불탐은 약하게 — 처음 0.5·0.3 은 합치면 공격력의 1200% 가 됐다 (사용자 "데미지는 공격력의 400% 정도") */ step: 34, scale: 1.5, seek: 420,
    art: function (ctx, x, y, w, h) {   /* 버튼 그림 (367번, 사용자가 준 붉은 용 아이콘의 구도대로): 거울전쟁 드래곤의 옆모습(서 있기 3번째 방향)에서 머리·날개 쪽을 잘라 불빛 바탕 위에 — 그림을 아직 못 받았으면 불길만 */
      var cx = x + w / 2, cy = y + h / 2, D0 = this._D, t = D0 && D0.types[this.unit], im = D0 && D0.assets.img['u' + this.unit], f = t && t.frames[t.anim.idle[2]];
      ctx.save(); if (!this._pix) { ctx.fillStyle = '#1a0606'; ctx.fillRect(x, y, w, h); } var bg = ctx.createRadialGradient(cx + w * 0.1, cy + h * 0.15, 1, cx, cy, w * 0.8); bg.addColorStop(0, 'rgba(255,150,40,.75)'); bg.addColorStop(0.5, 'rgba(200,40,15,.5)'); bg.addColorStop(1, 'rgba(40,6,4,0)'); ctx.fillStyle = bg; if (!this._pix) ctx.fillRect(x, y, w, h); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
      if (f && im && im.complete && im.naturalWidth) { var sw = 118, sy0 = 44, k = w / sw * 1.08; ctx.imageSmoothingEnabled = true; ctx.drawImage(im, f[0], f[1] + sy0, sw, sw, x - w * 0.04, y - h * 0.04, sw * k, sw * k); if (!this._pix) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.3; ctx.drawImage(im, f[0], f[1] + sy0, sw, sw, x - w * 0.04, y - h * 0.04, sw * k, sw * k); } }
      else { ctx.strokeStyle = '#ff6a1c'; ctx.lineWidth = w * 0.2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x + w * 0.2, y + h * 0.8); ctx.lineTo(x + w * 0.8, y + h * 0.2); ctx.stroke(); }
      ctx.restore(); },
    desc: function () { return '겨눈 쪽으로 붉은 용이 날아가며 지나는 길을 넓게 터뜨리고 불태웁니다. 불길은 잠시 남아 그 위의 적을 태웁니다.'; } } };
  var NOSK = ((/[?&]nosk=([a-z,]+)/.exec(root.location.search) || [])[1] || '').split(',');
  var GROW = { chest: { p: [0.5, 0.35], heal: 0.3 }, pasMax: 4, actW: q('actw', 1.5), actLv: 20,   /* 751번(2026-12-08 사용자 "모든 캐릭터 공통, 초반에 액티브가 패시브보다 좀 더 자주" → "20, 1.5"): 레벨 actLv 까지 액티브(패시브가 아닌 스킬) 카드 무게 × actW */ cardLv: q('cardlv', 2), clsFull: true, lvHeal: q('lvheal', 0.3),   /* 758번(2026-12-08 사용자 "최대 hp의 30% 채우자"): 0.1 → 0.3 */   /* 405번(사용자 "레벨업 회복 10%로"): 0.5 → 0.3(403번) → 0.1 */   /* 403번(2026-11-26 사용자 "렙업해서 회복하는 양을 30%로"): 0.5 → 0.3 */ ultPow: 1.5, ultCd: 0.75, item: { meat: q('meat', 0.032), magnet: 0.012, bomb: 0.008, pick: 44, max: 12, life: 45,   /* 327번: 아이템이 떨어지자마자 저절로 먹어지던 버그를 고친 뒤 — 이제 직접 주워야 하므로 나오는 확률을 1.6배쯤, 줍는 거리 26 → 44 */ heal: 0.3, bombR: 150 /* 721번(사용자 "필드 폭탄 터지는 범위가 너무 넓어 캐릭터 주변으로"): 330 → 150 */, bombMul: 10 }, classLv: q('classlv', 8),   /* 470번(2026-12-03 사용자 "전직을 8레벨 때 하는 것으로 바꾸자. 모든 클래스 적용"): 10 → 8 */ clsUnit: 56, clsHp: 50, pickup: 64, gemSpeed: 330, hpLv: 6, heal: 30, trapR: 16, trapRx: 1.7, trapPlus: 3, bomb: { mul: q('bombmul', 0.6), r: 32, rLv: 3, speed: 0.5, sec: 1.1 },   /* 트래퍼의 기본 공격 = 폭탄 던지기 (309번, 2026-11-20 사용자 "기본 단도 공격보단 약하게, 대신 소범위 공격"): 단도 피해 × mul 을 맞은 자리 반경 r + rLv × 단계 안의 적 모두에게. 날아가는 속도 × speed(보이게), 던지는 간격 × sec */ critMax: 0.6, late: { mid: q('xpmid', 1.3), k: q('xplate', 1.55) },   /* 757번(2026-12-08 사용자 "6~7단계 이후부터 주는 경험치 확실히 많이 — 지금은 보스까지 가도 60 중반, 70 초중반이 되게"): 적이 떨어뜨리는 경험치 × mid(화면 웨이브 6 = 5:00~6:00), × k(웨이브 7 · 최후의 3분 · 보스전). 레벨 65 까지 누적 4,980 · 73 까지 약 6,830 — 5:00 에 레벨 35~45 라고 보면 그 뒤 경험치가 1.47~1.6 배여야 해서 고른 첫 값(측정 전) */ xpk: q('xpk', 0.33),   /* 0.6 × 0.7 — 한 판이 7분이 되어 같은 굴곡에서 같은 레벨이 나오게 */ need: function (lv) { return Math.max(2, Math.round((3 + lv * 2 + lv * lv * 0.12) * this.xpk)); }   /* 다음 레벨까지: 뒤로 갈수록 가파르게 (2026-11-19 사용자 요청 "레벨 올리기 조금 더 어렵게"). xpk = 곡선 배수 — 285번 공격력 너프(×0.47) 뒤 "경험치 곡선 완화"로 0.5 (레벨 10 에 18, 20 에 46, 30 에 86) */ };
  SurvivalGame.greenSheet = greenSheet; SurvivalGame.isPas = isPas; SurvivalGame.skArt = skArt; SurvivalGame.artOf = artOf; SurvivalGame.SK = SK; SurvivalGame.MAST = MAST; SurvivalGame.CHARS = CHARS; SurvivalGame.CLS = CLS; SurvivalGame.GROW = GROW; SurvivalGame.ULT = ULT;

  P._pickChar = function (k) { this.char = k; this._charChosen = true; this.reset(); };
  P._growReset = function () {
    var self = this, D = this.D;
    this.lv = 1; this.exp = 0; this.expNeed = GROW.need(1); this.pend = 0; this.cards = null; this.cardT = 0; this.cls = null;
    this.sk = { dagger: 1, blink: 1 }; this.mast = {}; this.order = ['dagger']; this.tm = {}; this.traps = []; this.zones = []; this.gems = []; this.queue = [];
    this.stealthUntil = 0; this.hasteUntil = 0; this.hasteV = 0; this.hide = null; this.hideT = 0; this.lastDir = [1, 0]; this.lastDown = null; this.fire = {}; this.press = null; this.info = null; this.infoT = 0; this.guide = !D._svGuideSeen && !/[?&](tut=0|ts=)/.test(root.location.search); this.guideT = 0; D._svGuideSeen = true;   // 시작 안내: 들어와서 처음 한 번 (다시 하기에는 안 뜬다, 봇·시험 주소는 건너뜀)
    this.char = this.char || (CHARS.hero === 'archer' ? 'archer' : 'thief'); this.noCards = false; this.charPick = CHARS.on && !CHARS.hero && !this._charChosen ? { t: 0 } : null; this.regenAcc = 0; this._bestNoted = false; this.chatOverBtn = null;
    this.ult = null;   // (281번의 "고급 스킬을 궁극기 칸에 올리기"는 뺐다 — 궁극기는 전직이 준다. this.ult 는 늘 null)
    this.items = []; this.fans = []; this.lobs = []; this.lbombs = []; this.clones = []; this.cloneK = 0; this.decoys = []; this.ants = []; this.petals = []; this.waves = []; this.blades = []; this.stabs = []; this.dragon = null; this.dragLine = null; this.dragCast = null; this.dragSlash = null; this.aim2 = 0; this.fires = []; ULT2.shadow._D = this.D; this.zrun = null; this.A = null; this.rift = null; this.crazy = null; this.freezeUntil = 0; this.flashT = -9; this.awkSeen = {}; this.slashes = []; this.arcs = []; this.ghosts = []; this.puffs = []; this.bladeOn = false;
    Object.keys(SK).forEach(function (k) { var s = SK[k]; [s.arm, s.boom, s.fx].forEach(function (a) { var d = a != null && D.data.fx.arms[a]; (d && d.sheets || []).forEach(function (n) { D._loadFxSheet(n); }); }); });
    [3, 38, 80, 62].forEach(function (a) { var d = D.data.fx.arms[a]; (d && d.sheets || []).forEach(function (n) { D._loadFxSheet(n); }); });
    var pre = /[?&]sk=([a-z,]+)/.exec(root.location.search); if (pre) pre[1].split(',').forEach(function (k) { if (SK[k]) { if (!self.sk[k] && SK[k].slot) self.order.push(k); self.sk[k] = q('sklv', 3); } });   // ?sk=fever,explo&sklv=5 : 시험용
    var pc0 = /[?&]cls=([a-z]+)/.exec(root.location.search); if (pc0 && CLS[pc0[1]] && !CLS[pc0[1]].of) { if (this._has(CLS[pc0[1]].unit || GROW.clsUnit)) this._promote(pc0[1]); else { this.cls = pc0[1]; if (this.cls === 'shadow') { this._toBlade(); } } }
    if (this.char !== 'archer' && this.D.rsMin) { this.D.rsMin = 0; this.D._resize(); }   /* 463번: 마법궁수가 아니면 캔버스 크기를 되돌린다 */
    if (this.char === 'archer') this._arcStart();   /* 마법궁수로 시작 (462번) */
  };
  /* 전직: 갈래를 정하고 도둑 → 대도로 모습이 바뀐다 (2026-11-19 사용자 요청). 공격력·방어력·걷는 속도·기본 공격(단도 던지기)은 원작 대도의 것, 최대 체력은 GROW.clsHp 만큼만 더한다(원작 차이 +130 을 다 주면 너무 단단하다) */
  P._promote = function (cls) {
    var D = this.D, h = this.hero, T2 = D.types[CLS[cls].unit || GROW.clsUnit]; this.cls = cls; if (CLS[cls].drop) { var selfP = this, back = 0; CLS[cls].drop.forEach(function (k) { if (!selfP.sk[k]) return; back += selfP.sk[k]; delete selfP.sk[k]; selfP.order = selfP.order.filter(function (o) { return o !== k; }); }); if (back) { this.pend += back; this._text(h.x, h.y - h.headY - 40, '안 쓰는 스킬 → 카드 +' + back, '#9cc0ff'); } if (cls === 'venom') this.zones = []; }   // CLS[].drop = 그 갈래가 못 쓰는 스킬 — 전직하면 사라지고 그 단계만큼 카드로 돌려받는다, 카드에도 안 나온다. 트래퍼: 다팅 피버·암살 스킬(기습·암살) 대신 함정을 3개씩 더 둔다 (2026-11-20 사용자 "트래퍼에게 암살 스킬 빼 줘, 대신 기본 함정이 3개씩 추가")   // 2026-11-19 사용자 "전직 후에 다팅 피버는 제거" (어쌔신은 검술로 바뀐다)
    if (CLS[cls].of === 'archer') this._arcPromoted(cls);
    if (cls === 'shadow') { this._toBlade(); if (!this.sk.shadow) { this.sk.shadow = 1; this.tm.shadow = 5; }   /* 382번: 비켜 피하기를 전직 때 그냥 주던 것(2026-11-23)을 뺐다 — 피의 칼날과 둘 중 하나를 카드로 고르게 됐으므로(그냥 주면 피의 칼날이 영영 안 나온다) */ }   // 그림자 숨기는 어쌔신만 — 전직하면 생긴다 (2026-11-20 사용자)
    if (cls === 'trapper') { if (!this.sk.toxdag) this.sk.toxdag = 1; if (!this.sk.darkdag) this.sk.darkdag = 1; } if (!T2 || h.t === T2) return;
    if (this.tm.ult == null) this.tm.ult = 4;
    var sp0 = this.speed, mh = h.maxHp + (CLS[cls].hp != null ? CLS[cls].hp : GROW.clsHp), hp = h.hp + (CLS[cls].hp != null ? CLS[cls].hp : GROW.clsHp); var BT = CLS[cls].stat != null ? D.types[CLS[cls].stat] : null, bact, batk, bsp; if (BT) { h.setType(BT); D._applyType(h); bact = h.act; batk = h.t.atk; bsp = h.speedPx; }   // stat: 능력치·기본 공격은 이 유닛 것, 그림·동작만 unit 것
    h.setType(T2); D._applyType(h); if (BT) { h.act = Object.assign({}, bact); h.atkOv = batk; h.speedPx = bsp; h.imgKey = null; } h.maxHp = mh; h.hp = GROW.clsFull ? mh : Math.min(mh, hp);   /* 390번(2026-11-26 사용자 "전직하면 체력은 100%로 채워 줘") */ this.speed = h.speedPx * CFG.SPEED;
    // (트래퍼의 녹색 대도 그림 `recolor` 는 쓰지 않는다 — 환술사 그림을 그대로 쓴다)
    if (cls === 'shadow') { this.speed = Math.max(this.speed, sp0); h.act = Object.assign({}, h.act, { k1: 8, arm: -5 }); }   // 마법전사: 걸음은 느리므로 전직 전 속도를 지키고, 공격값의 레벨 계수(원작 16)는 다른 갈래와 같은 8 로(아니면 후반에 두 배로 세진다). arm −5 = 베기 타격 표시용 (−1 은 폭발·출혈과 겹친다)
    this._fx(h.x, h.y - 8, 3); this.ringT = D.time; this.ringN = 12; this.ringA = 0;
    this.tm.ult = 4; this.banner = { s: '궁극기 「' + ULT[cls].name + '」 — 오른쪽 아래 칸', t0: D.time + 0.8, col: CLS[cls].col };
  };
  P._lvOf = function (k) { return this.sk[k] || 0; };
  P._evo = function (k) { var e = SK[k].evo; return !!(e && this.cls === e.cls); };
  P._name = function (k) { return this._evo(k) ? SK[k].evo.name : SK[k].name; };
  P._cdHS = function () { return Math.max(0.3, 1 - this._pv('haste') - (this.cls === 'shadow' && this.sk.reach ? SK.reach.evo.cd(this.sk.reach) : 0)); };   /* 687번: 스킬·궁극기 대기 배수 (기본 공격 간격에는 쓰지 않는다) */
  P._pv = function (k) { var l = this.sk[k]; return (l ? SK[k].v(l) : 0) + (k === 'haste' ? this._mv('spd') : 0); };   // 패시브 값 (없으면 0) — 전문 도구에는 숙련 '손놀림'이 더해진다
  P._mv = function (k) { return ((this.mast && this.mast[k]) || 0) * MAST[k].v; };   // 숙련 카드 값 (쌓인 수 × v)
  P._awk = function (k) { var a = SK[k].awk; return !!(a && this.sk[k] >= 5 && !(a.not && a.not.indexOf(this.cls) >= 0)); };   /* awk.not = 그 갈래에는 각성이 없다 (448번 함정 포탑 — 무사의 검기 확장에는 없음) */   /* 404번(2026-11-26 사용자 "스킬 각성의 필요조건이 왜 필요한 패시브가 있는 조건이지? 그런 조건 없애 줘"): 5단계 + 짝 패시브 → **5단계면 각성**. awk.pas 는 이제 쓰지 않는다(정의에는 남아 있다) */
  P._base = function () { return this.D.rules.attackValue(this.hero) * (1 + this._pv('power') + this._pv('bmast') + (this.cls === 'marcher' && this.sk.heye ? SK.heye.dmg(this.sk.heye) : 0) + this._mv('dmg')) * (this.cls === 'shadow' ? CFG.BLADE.atk : 1)   /* 677번(2026-12-05 사용자 "무사의 검의 숙련 성능 너프해 — 데미지 상승 능력 폐기"): 검의 숙련의 모든 피해 +8~40%(562번) 를 뺐다. 베는 간격·스킬 대기 감소만 남는다 */ * (this.gutsSv ? 1 + SK.guts.up : 1); };
  /* 투지: 체력이 낮을수록 0 → v (공격 속도 증가분) */
  P._spirit = function () { var l = this.sk.spirit; return l ? SK.spirit.v(l) * Math.max(0, Math.min(1, (SK.spirit.from - this.hero.hp / this.hero.maxHp) / (SK.spirit.from - SK.spirit.full))) : 0; };
  P._text = function (x, y, s, col) { this.texts.push({ x: x, y: y, s: s, t0: this.D.time, col: col }); };
  /* 체력 회복 (446번, 2026-12-01 사용자 "체력 회복(먹거나, 피흡) 시 체력 회복했다는 연출(+숫자)"): 모든 회복이 여기를 지난다. 실제로 오른 양만 세고, 숫자는 모아 두었다가 0.45초에 한 번 '+N'(연두) — 흡혈처럼 때릴 때마다 조금씩 오르는 것이 화면을 덮지 않게. quiet = 숫자를 띄우지 않는다(해독처럼 늘 조금씩 오르는 것) */
  P._heal = function (v, quiet) { var h = this.hero; if (!(v > 0) || this.over || h.state === 'dead' || h.hp <= 0) return 0; var g = Math.min(v, h.maxHp - h.hp); if (g <= 0) return 0; h.hp += g; if (!quiet) this.healAcc = (this.healAcc || 0) + g; return g; };
  P._healShow = function () { var T = this.D.time, h = this.hero; if (!(this.healAcc >= 1) || T - (this.healT || -9) < 0.45) return; this.healT = T; var n = Math.round(this.healAcc); this.healAcc = 0; this.texts.push({ x: h.x + 14, y: h.y - h.headY - 24, s: '+' + n, t0: T, col: '#8ff07a', life: 0.9 }); };
  /* 경험치 */
  P._pickDrop = function (x, y) { var IT = GROW.item; if (!this._awk('pick') || this.over || this.D.rng.next() >= SK.pick.steal || this.items.length >= IT.max) return; this.items.push({ k: 'meat', x: x + (this.D.rng.next() - 0.5) * 16, y: y + (this.D.rng.next() - 0.5) * 10, t0: this.D.time }); this._text(x, y - 30, '훔치기', '#9fe08a'); };
  P._loot = function (u) { var IT = GROW.item, r = this.D.rng.next(), k = u.boss && !u.mini ? 'meat' : r < IT.meat ? 'meat' : r < IT.meat + IT.magnet ? 'magnet' : r < IT.meat + IT.magnet + IT.bomb ? 'bomb' : null; if (!k || (this.items.length >= IT.max && !(u.boss && !u.mini))) return; this.items.push({ k: k, x: u.x + 14, y: u.y, t0: this.D.time }); if (u.boss && !u.mini) this.items.push({ k: 'chest', x: u.x - 14, y: u.y, t0: this.D.time }); };   // 큰 우두머리: 회복 아이템 + 보물상자
  P._drop = function (u) { if (u.rush || u.noDrop) return;   // 돌진하는 떼는 경험치·아이템을 주지 않는다 (줄지어 와서 범위 스킬에 쓸리면 경험치 덩어리가 됐다 — README 282)
    if (this.cls === 'marcher' && this.sk.heye && this.D.rng.next() < SK.heye.pot(this.sk.heye) && this.items.length < GROW.item.max) { this.items.push({ k: 'meat', x: u.x + (this.D.rng.next() - 0.5) * 16, y: u.y + (this.D.rng.next() - 0.5) * 10, t0: this.D.time }); this._text(u.x, u.y - 30, '물약', '#9fe08a'); }
    this._loot(u); if (this.gems.length > 400) this.gems.shift(); var sw = this._shown(), xm = sw >= 7 ? GROW.late.k : sw >= 6 ? GROW.late.mid : 1;   /* README 757: 웨이브 6(5:00)부터 경험치 더 */ this.gems.push({ x: u.x, y: u.y, v: (u.boss ? (u.mini ? CFG.MINI.gem : CFG.BOSS.gem) : Math.max(1, Math.round(u.t.hp / 60))) * xm }); };
  P._gain = function (v) {
    var pkl = this._lvOf('pick'); this.exp += v * (pkl ? 1 + SK.pick.xp(pkl) : 1);   /* 소매치기: 얻는 경험치 + */
    var gh = this.hero, gR = this.D.rules, gdef = function () { var L = gh.level, v = 0; try { gh.level = Math.floor(L * CFG.DEF.lvk); v = gR.defenseValue(gh); } catch (e) {} gh.level = L; return v; }, ga0 = gR.attackValue(gh), gd0 = gdef(), gm0 = gh.maxHp, gl0 = this.lv;
    while (this.exp >= this.expNeed) { this.exp -= this.expNeed; this.lv++; this.expNeed = GROW.need(this.lv); if (this.lv % GROW.cardLv === 0 && !this.noCards) this.pend++;   /* 382번(2026-11-26 사용자 "스킬 레벨업을 레벨 2당 1업으로"): 카드는 cardLv 레벨마다 한 장(짝수 레벨). 체력은 레벨마다 그대로 오른다 */ var h = this.hero, hl = this.cls && CLS[this.cls] && CLS[this.cls].hpLv ? CLS[this.cls].hpLv : GROW.hpLv; h.level = this.lv; h.maxHp += hl; h.hp = Math.min(h.maxHp, h.hp + hl + Math.round(h.maxHp * GROW.lvHeal)); }   /* 390번(사용자 "렙업하면 체력 50% 채워 줘"): 레벨이 오를 때마다 최대 체력의 lvHeal 만큼 회복 */
    if (this.lv > gl0) {   /* 레벨이 오를 때마다 오른 능력치를 보여 준다 (382번, 사용자 "레벨업당 스탯이 오르게 하고 렙업 때 스탯이 올랐다는 표시 — 스탯은 모든 렙업마다"): 체력·공격·방어는 원래 레벨마다 오른다(카드만 두 레벨에 한 장) — 주인공 머리 위에 1.6초, 카드가 뜨는 레벨에는 카드 제목 아래에도 */
      var gn = function (v) { return Math.round(v * 10) / 10; }, gp = ['체력 +' + (gh.maxHp - gm0), '회복 ' + Math.round(GROW.lvHeal * 100) + '%'], ga = gn(gR.attackValue(gh) - ga0), gd = gn(gdef() - gd0); if (ga > 0) gp.push('공격 +' + ga); if (gd > 0) gp.push('방어 +' + gd);
      this.lvGain = { lv: this.lv, s: gp.join('  ·  ') }; this.texts.push({ x: gh.x, y: gh.y - gh.headY - 38, s: 'Lv ' + this.lv /* 548번: 오른 능력치는 카드 화면 제목 아래에 나온다 — 여기 붙이면 새 글꼴 폭으로는 화면 밖으로 잘린다 */, t0: this.D.time, col: '#8fe89a', life: 1.6 }); }
  };
  /* 레벨업 카드 3장 (전직 레벨이면 전직 3갈래) */
  P._roll = function () {
    var self = this, rng = this.D.rng, out = [], pool = [], used = this.order.length, npas = pasN(this.sk), hasTrap = ['mouse', 'booby', 'explo'].some(function (k) { return self.sk[k]; });
    if (this.lv >= GROW.classLv && !this.cls) return Object.keys(CLS).filter(function (k) { return !CLS[k].char && (CLS[k].of || 'thief') === (self.char === 'archer' ? 'archer' : 'thief'); }).map(function (k) { return { cls: k }; });
    Object.keys(SK).forEach(function (k) { var s = SK[k], l = self._lvOf(k); if (l >= 5 || s.off) return;
      if (self.char === 'archer' ? !(s.ch || k === 'blink' || k === 'regen') : s.ch) return;   /* 궁수 계열은 제 스킬과 축지법·공용 패시브 둘만(육감은 493번에서 백스텝으로 바꿈), 다른 캐릭터에게는 궁수 스킬이 안 나온다 (464번) */
      if (k === 'bow' && self.cls === 'lancer') return;   /* 538번(2026-12-03 사용자 "마법창병에 왜 화살 쏘기 스킬이 들어가 있어?"): 전직 때 화살 쏘기를 창 찌르기로 바꾸지만(_arcPromoted) 카드에서는 안 막아 다시 뜨고 골라졌다 */
      if (s.only && self.cls !== s.only) return; if (k === 'fever' && self.cls && self.cls !== 'venom') return; if (self.cls && CLS[self.cls].drop && CLS[self.cls].drop.indexOf(k) >= 0) return;   // 갈래가 못 쓰는 스킬 (CLS[].drop)   // 다팅 피버는 전직 전에만   // 갈래 전용 (트래퍼의 독 묻힌 단도·폭발 단도)
      if (s.tree === 'blade' ? self.cls !== 'shadow' : (self.cls === 'shadow' && s.tree !== 'pas' && k !== 'blink' && k !== 'shadow')) return;   // 그림자 검술은 섀도우만, 섀도우는 칼 스킬이 검술뿐
      if (!l && s.slot && used >= CFG.SLOTS) return; if (!l && s.need === 'trap' && !hasTrap) return; if (!l && s.tree === 'pas' && npas >= (self.char === 'archer' ? AR.pas : GROW.pasMax)) return; if (!l && NOSK.indexOf(k) >= 0) return;   /* ?nosk=mimic,… : 그 스킬을 카드에서 뺀다 (봇 전후 비교용) */ if (!l && s.not && self.sk[s.not]) return;   /* 둘 중 하나만 (피의 칼날 ↔ 비켜 피하기) */
      var clsTree = self.cls === 'venom' ? 'throw' : self.cls === 'trapper' ? 'trap' : self.cls === 'shadow' ? 'blade' : self.cls === 'marcher' ? 'marc' : self.cls === 'lancer' ? 'lance' : null;
      pool.push({ k: k, w: (s.tree === clsTree && self.char !== 'archer' ? 2 : 1) * (l ? 1.3 : 1) * (s.tree !== 'pas' && self.lv <= GROW.actLv ? GROW.actW : 1) }); });   /* 524번: 궁수 계열은 갈래 스킬 2배를 뺐다 — 전직하면 마법궁수 스킬 여섯이 2배씩이라 스프레드 애로우(활 갈래, 1배)가 카드에 거의 안 떴다 */
    if (pool.length < 3) Object.keys(MAST).forEach(function (k) { if ((self.mast[k] || 0) < MAST[k].max) pool.push({ m: k, w: 1 }); });   // 스킬이 거의 다 찼으면 숙련 카드(되풀이해 쌓는 능력치)로 채운다 (343번)
    /* 525번(2026-12-03 사용자 "보장 카드 다 해제. 안 고른 항목도 나중에 계속 나올 수 있도록"): 492·498·500번(전직 전 머신 애로우 보장)과 505·506번(마법궁수 매직 웨폰·인터벌 슈터 보장)을 뺐다 — 석 장 모두 같은 뽑기에서 나오고, 안 고른 스킬은 다음 뽑기에 그대로 남는다 */
    while (out.length < 3 && pool.length) { var tw = pool.reduce(function (a, b) { return a + b.w; }, 0), r = rng.next() * tw, i = 0; while (i < pool.length - 1 && r >= pool[i].w) { r -= pool[i].w; i++; } out.push(pool[i].m ? { m: pool[i].m } : { k: pool[i].k }); pool.splice(i, 1); }
    if (!out.length) out.push({ heal: 1 });
    return out;
  };
  /* 631번: DEV 레벨 조정 — 올리면 그만큼 경험치를 넣어 _gain 으로(레벨마다 체력·짝수 레벨 카드), 내리면 처음 스킬로 되돌리고 n 레벨까지의 카드(cardLv 마다 한 장)를 한꺼번에. 전직은 그대로 둔다 */
  /* 632번: DEV 웨이브 옮기기 — 판 시간을 t 로. 지금 화면의 적·적 탄·경고를 치우고(우두머리 대기도), 웨이브 알림이 다시 뜨게 한다. 앞으로 돌아가면 최후의 3분 상태도 푼다 */
  /* 640번(2026-12-04 사용자 "자동 사냥 모드(AI) on/off 를 만들어 줘 — 직접 플레이하는 듯한 걸 관찰하려고. 그때는 카드도 알아서 찍어. AI 를 사람이 직접 플레이하는 듯한 움직임으로 최대한"):
     켜는 곳 = DEV 패널 [자동 사냥] 또는 주소 ?auto=1. 사람 손처럼 보이게:
     ① 반응 = 0.12~0.2초마다 한 번 판단(사람의 반응 시간), 방향은 바로 꺾지 않고 부드럽게 돌린다(조이스틱을 미는 손). 가던 쪽을 조금 더 좋아한다(지그재그 금지) ② 판단 = 24방향 × 두 거리(0.3·0.6초 앞)에 점수:
        적과 가까울수록 위험(우두머리 3배, 돌진 떼 2배), 날아오는 적 탄의 0.5초 뒤 자리, 터지기 직전의 장판(예고 원) — 크게 피함 / 보석·아이템(체력 낮으면 고기, 상자)·성소 — 끌림. 체력이 낮을수록 위험을 더 무겁게
        원거리(궁수·마법궁수·대도)는 가장 가까운 적과 140~200 거리를 지키며 빙빙(카이팅), 근접(무사·마법창병)은 체력이 넉넉하면 무리 가장자리(60)로 파고든다
     ③ 축지법 = 둘러싸였거나(가까운 적 6+) 체력 35% 아래에서 가장 빈 쪽으로 / 궁극기 = 둘레 적 12+ 또는 우두머리 가까이(사람처럼 0.3~0.7초 늦게) / 그림자 숨기 기습 = 0.3~0.8초 뒤 가장 가까운 적
     ④ 카드 = 0.6~1.4초 망설인 뒤: 전직은 무작위, 스킬은 가진 스킬 올리기 > 새 액티브(칸이 남으면) > 새 패시브 > 숙련·회복 — 각성(5단계)이 가까운 것을 더. 조금은 무작위(사람도 매번 같게 안 고른다) */
  P._autoTick = function (T) {
    var A = this.auto || (this.auto = { next: 0, dir: [0, 0], want: [0, 0], cardAt: 0, ultAt: 0, hideAt: 0 }), h = this.hero, rng = Math.random, self = this, i, j;
    if (!h || this.over || this.charPick || this.menu || this.dex || this.bossAsk) { this.autoV = null; return; }
    if (this.info) this.info = null;
    if (this.cards && this.cards.length) { this.autoV = null; if (!A.cardAt) A.cardAt = T + 0.6 + rng() * 0.8; if (T < A.cardAt) return; A.cardAt = 0; this.cardT = 9; this._pick(this._autoCard(this.cards)); return; }
    if (this.hide) { if (!A.hideAt) A.hideAt = T + 0.3 + rng() * 0.5; if (T >= A.hideAt) { A.hideAt = 0; var nb = this._nearest(1, 420, null)[0]; if (nb) this._ambush(nb); } return; }
    if (T >= A.next) { A.next = T + 0.12 + rng() * 0.08; A.want = this._autoDir(A.dir); }
    var tw = A.want, k = 0.22; A.dir = [A.dir[0] + (tw[0] - A.dir[0]) * k, A.dir[1] + (tw[1] - A.dir[1]) * k]; var m = Math.hypot(A.dir[0], A.dir[1]); this.autoV = m > 0.15 ? [A.dir[0] / Math.max(1, m), A.dir[1] / Math.max(1, m)] : [0, 0];
    var near = 0, F = this.foes, boss = null; for (i = 0; i < F.length; i++) { var u = F[i]; if (u.state === 'dead') continue; var d = Math.hypot(u.x - h.x, (u.y - h.y) / 0.8); if (d < 150) near++; if (u.boss && d < 260) boss = u; }
    if (this.sk.blink && !(this.tm.blink > 0) && (near >= 6 || (h.hp < h.maxHp * 0.35 && near >= 2)) && m > 0.3) this._blink(A.dir[0] / m, A.dir[1] / m);
    if (this.cls && !(this.tm.ult > 0) && (near >= 12 || boss || this.bossF)) { if (!A.ultAt) A.ultAt = T + 0.3 + rng() * 0.4; if (T >= A.ultAt) { A.ultAt = 0; this._ultFire(); } } else A.ultAt = 0;
  };
  P._autoDir = function (cur) {
    var h = this.hero, T = this.D.time, F = this.foes, sp = this.speed || 120, hpR = h.hp / h.maxHp, cls = this.cls, melee = cls === 'shadow' || cls === 'lancer', ranged = !melee, best = null, bs = -1e9, a, i, N = 24;
    var fear = 1 + (1 - hpR) * 2.5, dive = melee && hpR > 0.5, keep = ranged ? 170 : 60, nearest = 1e9, nx = 0, ny = 0;
    for (i = 0; i < F.length; i++) { var u0 = F[i]; if (u0.state === 'dead') continue; var d0 = Math.hypot(u0.x - h.x, u0.y - h.y); if (d0 < nearest) { nearest = d0; nx = u0.x; ny = u0.y; } }
    for (a = -1; a < N; a++) { var ang = a * 6.2832 / N, dx = a < 0 ? 0 : Math.cos(ang), dy = a < 0 ? 0 : Math.sin(ang), sc = 0, st;
      for (st = 0; st < 2; st++) { var tt = st ? 0.6 : 0.3, px = h.x + dx * sp * tt, py = h.y + dy * sp * tt * 0.85, w = st ? 0.6 : 1;
        for (i = 0; i < F.length; i++) { var u = F[i]; if (u.state === 'dead') continue; var d = Math.hypot(u.x - px, (u.y - py) / 0.8), R = u.boss ? 120 : 95; if (d < R) sc -= (R - d) * (R - d) / R * (u.boss ? 3 : u.rush ? 2 : 1) * fear * w * (dive && !u.boss && !u.rush ? 0.35 : 1); }
        for (i = 0; i < this.shots.length; i++) { var s0 = this.shots[i]; if (!s0.foe) continue; var sx = s0.x + s0.vx * tt, sy = s0.y + s0.vy * tt, sd = Math.hypot(sx - px, sy - (py - h.headY * 0.5)); if (sd < 34) sc -= (34 - sd) * 9 * w; }
        for (i = 0; i < this.marks.length; i++) { var mk = this.marks[i], left = mk.at - T; if (left < -0.1 || left > 1.3) continue; var md = Math.hypot(mk.x - px, (mk.y - py) / 0.62); if (md < mk.r + 14) sc -= (mk.r + 14 - md) * 14 * w; }
        if (nearest < 1e9) { var nd = Math.hypot(nx - px, ny - py); sc -= Math.abs(nd - keep) * (ranged ? 0.55 : dive ? 0.9 : 0.25) * w; }
        for (i = 0; i < this.gems.length; i++) { var g = this.gems[i], gd = Math.hypot(g.x - px, g.y - py); if (gd < 150) sc += (150 - gd) * 0.18 * Math.min(4, g.v) * w * (hpR > 0.3 ? 1 : 0.3); }
        for (i = 0; i < this.items.length; i++) { var it = this.items[i], idd = Math.hypot(it.x - px, it.y - py), iw = it.k === 'chest' ? 4 : it.k === 'meat' ? (hpR < 0.6 ? 6 : 0.4) : 2; if (idd < 300) sc += (300 - idd) * iw * 0.35 * w; }
        if (this.shrine && hpR > 0.35) { var shd = Math.hypot(this.shrine.x - px, this.shrine.y - py); if (shd < 420) sc += (420 - shd) * 0.9 * w; } }
      if (a >= 0 && cur && (cur[0] || cur[1])) sc += (dx * cur[0] + dy * cur[1]) * 25;   /* 가던 쪽을 조금 더 — 사람은 지그재그로 안 걷는다 */
      if (a < 0) sc -= 30;   /* 가만히 서 있기는 웬만하면 안 한다 */
      sc += (Math.random() - 0.5) * 18;   /* 손의 흔들림 */
      if (sc > bs) { bs = sc; best = [dx, dy]; } }
    return best || [0, 0];
  };
  P._autoCard = function (C) {
    var self = this, best = C[0], bs = -1e9, nAct = this.order.length, npas = pasN(this.sk);
    if (C[0].cls) return C[Math.floor(Math.random() * C.length)];
    C.forEach(function (c) { var sc = Math.random() * 1.2, l, S0;
      if (c.k) { S0 = SK[c.k]; l = self._lvOf(c.k); if (l) sc += 3 + l * 0.4 + (S0.awk && l === 4 ? 1.5 : 0); else if (S0.slot) sc += nAct < CFG.SLOTS ? 2.6 - nAct * 0.3 : -5; else sc += 1.9 - npas * 0.25; }   /* 액티브가 늘수록 패시브도 고른다 — 첫 시험에서 33레벨까지 패시브를 하나도 안 골랐다 */
      else if (c.heal) sc += self.hero.hp < self.hero.maxHp * 0.5 ? 3 : 0.2; else if (c.m) sc += 0.8;
      if (sc > bs) { bs = sc; best = c; } });
    return best;
  };
  P._devWave = function (t) {
    var T = this.D.time, h = this.hero; this.t = t; this.foes = [];   /* 647번(사용자 "보스전 클리어 모달에서 웨이브 다시 누르면 거기로 넘어가야 하는데 막힘 — 어떤 화면이든 무시하고 해당 웨이브로"): 끝 화면·보스전·보스전 물음·스킬 카드·설명·메뉴·안내를 모두 걷고, 죽었으면 살려서 옮긴다 */
    this._playSent = false; this._runSent = false; this.over = null; this.overT = 0; this.overBtns = null; this.bossF = null; this.bossAsk = null; this.bossPre = false; this.padH = 0; this.padV = null; this.padPt = null; this.padI = -1; this.cleared = false; this.bossKill = false;
    if (this.cards && !(this.cards[0] && this.cards[0].cls)) this.cards = null; this.info = null; this.press = null; this.menu = false; this.guide = false; this.invite = null; this.dex = null; this.stick = null; this.keys = {};
    if (h) { if (h.state === 'dead' || h.hp <= 0) { h.hp = h.maxHp; h.state = 'idle'; h.at = 0; h.deadT = 0; h.fade = 0; this.invUntil = T + 2; } }
    this.shots = this.shots.filter(function (x) { return !x.foe; }); this.marks = []; this.rushWarn = null; this.siegeWarn = null; this.bossWait = null; this.barr = null;
    this.waveOn = false; this.shownWave = 0; this.spawnAcc = 0; this.barrNext = Math.max(this.barrNext || 0, 0);
    if (t < CFG.RAGE.at) { this.rageOn = false; this.rageSoon = t >= CFG.RAGE.at - 10; this.rageSt = -1; this.storm = null; } else { this.rageSoon = true; }
    if (this.shrineNext > t + CFG.SHRINE.every) this.shrineNext = t + 20; this.banner = { s: 'DEV — ' + Math.floor(t / 60) + '분 ' + ('0' + Math.floor(t % 60)).slice(-2) + '초로', t0: T, col: '#ffd36e' };
  };
  P._devLevel = function (n) {
    var h = this.hero, i; if (!h || n === this.lv) return;
    /* 639번(사용자 "레벨 조정했을 때 스킬 조정도 했으면 레벨업 스킬 카드 안 보이고 그냥 게임 진행되게"): 스킬 판을 만진 뒤(devSkEd)면 올릴 때 쌓인 카드를 버리고, 내릴 때 스킬을 되돌리지 않는다 — 레벨·체력만. 전직 카드(전직 레벨에 아직 전직 안 했을 때)는 그대로 뜬다 */
    if (n > this.lv) { var need = this.expNeed - this.exp, p0 = this.pend; for (i = this.lv + 1; i < n; i++) need += GROW.need(i); this.exp += need; this._gain(0); if (this.devSkEd) { this.pend = p0; this.cards = null; } return; }
    var hl = this.cls && CLS[this.cls] && CLS[this.cls].hpLv ? CLS[this.cls].hpLv : GROW.hpLv; h.maxHp = Math.max(1, h.maxHp - (this.lv - n) * hl - (this.mast.hp || 0) * MAST.hp.v); h.hp = Math.min(h.hp, h.maxHp);
    if (this.devSkEd) { h.maxHp = Math.max(1, h.maxHp + (this.mast.hp || 0) * MAST.hp.v); h.hp = Math.min(h.hp, h.maxHp); this.lv = n; h.level = n; this.exp = 0; this.expNeed = GROW.need(n); this.cards = null; return; }   /* 639번: 스킬·숙련은 그대로 (위에서 뺀 숙련 체력은 되돌림) */
    this.lv = n; h.level = n; this.exp = 0; this.expNeed = GROW.need(n); this._devSkStart();
  };
  /* 스킬을 처음(캐릭터·직업의 시작 스킬)으로 돌리고 지금 레벨만큼 카드를 다시 준다 — 레벨 내리기(631번)와 스킬 자동 분배(655번)가 같이 쓴다. 숙련 체력은 호출하는 쪽에서 뺀다 */
  P._devSkStart = function () {
    this.mast = {}; this.tm = {}; this.awkSeen = {}; this.cards = null;
    if (this.char === 'archer') { this.sk = { bow: 1, blink: 1 }; this.order = ['bow']; if (this.A) this.A.promoted = null; if (this.cls) this._arcPromoted(this.cls); }
    else { this.sk = { dagger: 1, blink: 1 }; this.order = ['dagger']; if (this.cls === 'shadow') { this._toBlade(); this.sk.shadow = 1; } }
    this.tm.ult = this.cls ? 4 : null; if (this.tm.ult == null) delete this.tm.ult;
    this.pend = this.noCards ? 0 : Math.floor(this.lv / GROW.cardLv);
  };
  P._pick = function (c) {
    var h = this.hero, self2 = this;
    if (c.cls) { this._promote(c.cls); this._text(h.x, h.y - h.headY - 22, CLS[c.cls].name, CLS[c.cls].col); }
    else if (c.heal) this._heal(GROW.heal);
    else if (c.m) { this.mast[c.m] = (this.mast[c.m] || 0) + 1; if (c.m === 'hp') { h.maxHp += MAST.hp.v; h.hp = Math.min(h.maxHp, h.hp + MAST.hp.v); } }
    else { if (!this.sk[c.k] && SK[c.k].slot) this.order.push(c.k); this.sk[c.k] = this._lvOf(c.k) + 1; if (this.tm[c.k] == null) this.tm[c.k] = 0.6; }
    Object.keys(SK).forEach(function (k) { if (self2._awk(k) && !self2.awkSeen[k]) { self2.awkSeen[k] = 1; self2.banner = { s: '각성 — ' + SK[k].awk.name, t0: self2.D.time, col: '#7fe0ff' }; } });
    if (this.D._raceSnd) this.D._raceSnd('click');
    if (!c.cls) this.pend = Math.max(0, this.pend - 1);
    this.cards = null; this.stick = null; this.keys = {};
  };
  P._drawCards = function () {
    var D = this.D, ctx = D.ctx, W = D.W, H = D.H, C = this.cards, self = this, cls = !!C[0].cls, al = Math.min(1, this.cardT / 0.25), cw = Math.min(W - 32, 340), ch = cls ? q('clsch', 128) /* 548번: 전직 설명이 서너 줄로 줄어 150 → 128 (아래 빈 자리) */ : q('cardch', 118), gap = 12,   /* 455번(2026-12-01 사용자 "전직설명도 삐져나오던데 차라리 스킬칸과 전직설명칸을 조금씩 더 늘려줘"): 122·100 → 150·118 — 스킬 설명 네 줄, 전직 설명은 폭에 맞춰 접어 여섯 줄까지 */ x = Math.round((W - cw) / 2), tot = C.length * ch + (C.length - 1) * gap, y0 = Math.round((H - tot) / 2) + 14, IC = D.data.fx.icon, icons = D.assets.get('acticons');
    ctx.fillStyle = 'rgba(4,6,10,' + (0.72 * al).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = al; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 20px MWFont,sans-serif'; ctx.fillStyle = cls ? '#ffd36e' : '#9cc0ff'; ctx.fillText(cls ? '전직' : '레벨 ' + this.lv, W / 2, y0 - 30); if (this.lvGain && this.lvGain.lv === this.lv) { ctx.font = 'bold 12px MWFont,sans-serif'; ctx.fillStyle = '#8fe89a'; ctx.fillText(D._fit(this.lvGain.s.replace(/ {2}·  /g, ' '), W - 16), W / 2, y0 - 9); }   /* 이번 레벨에 오른 능력치 */
    C.forEach(function (c, i) { var b = c.box = { x: x, y: y0 + i * (ch + gap), w: cw, h: ch }, s = c.k && SK[c.k], l = c.k ? self._lvOf(c.k) : 0, ev = c.k && self._evo(c.k);
      D._plate(b.x, b.y, b.w, b.h, 7, false);
      var M = c.m && MAST[c.m], mn = M ? self.mast[c.m] || 0 : 0, ic = c.cls ? CLS[c.cls].icon : c.heal ? 2 : M ? M.icon : s.icon, fi = ic * 2; if (c.cls && CLS[c.cls].art) skArt(CLS[c.cls], ctx, b.x + 16, b.y + 20, 40, 40, false, 1);   /* 전직 카드도 직접 그린 그림(art)이 있으면 그것으로 (536번) */ else if (c.k && !c.cls && !c.heal && artOf(s, ev)) skArt(s, ctx, b.x + 16, b.y + 20, 40, 40, ev); else if (icons && IC) ctx.drawImage(M || (c.k && s && isPas(s)) ? greenSheet(icons) : icons, (fi % IC.cols) * IC.w, Math.floor(fi / IC.cols) * IC.h, IC.w, IC.h, b.x + 16, b.y + 18, 40, 44);
      ctx.textAlign = 'left'; ctx.font = 'bold 16px MWFont,sans-serif'; ctx.fillStyle = c.cls ? CLS[c.cls].col : '#ffe9b0'; ctx.fillText(c.cls ? CLS[c.cls].name : c.heal ? '응급처치' : M ? M.name : self._name(c.k), b.x + 68, b.y + 24);
      if (M) { ctx.font = 'bold 11px MWFont,sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = '#ffd36e'; ctx.fillText(mn + ' → ' + (mn + 1) + ' / ' + M.max, b.x + b.w - 16, b.y + 24); }   // 숙련: 쌓인 수
      ctx.font = 'bold 11px MWFont,sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = l ? '#9cc0ff' : '#9fe08a'; if (c.k) ctx.fillText(l ? 'Lv ' + l + ' → ' + (l + 1) : '새 스킬', b.x + b.w - 16, b.y + 24);
      if (c.k) { var wk = null; Object.keys(SK).forEach(function (q2) { var a2 = SK[q2].awk; if (!a2 || (a2.not && a2.not.indexOf(self.cls) >= 0) || self._awk(q2)) return; if (q2 === c.k && l === 4) wk = a2.name; });   // 이 카드를 고르면 각성이 완성된다
        if (wk) { var wks = '각성 「' + wk + '」', wkw, wtx, wlv; ctx.font = 'bold 16px MWFont,sans-serif'; wtx = b.x + 68 + ctx.measureText(self._name(c.k)).width + 7; ctx.font = 'bold 11px MWFont,sans-serif'; wlv = b.x + b.w - 16 - ctx.measureText('Lv ' + l + ' → ' + (l + 1)).width - 6; wkw = ctx.measureText(wks).width + 10; if (wtx + wkw > wlv) { wks = '각성'; wkw = ctx.measureText(wks).width + 10; }   /* 458번(사용자 "각성 라벨을 스킬 제목의 바로 우측에 — 현재는 애매하게 걸쳐 있어서"): 카드 위 가장자리의 꼬리표 → 제목 바로 오른쪽. 자리가 모자라면 이름을 빼고 '각성' 만 */
          ctx.fillStyle = 'rgba(8,20,30,.95)'; ctx.fillRect(wtx, b.y + 15, wkw, 17); ctx.strokeStyle = '#7fe0ff'; ctx.lineWidth = 1; ctx.strokeRect(wtx + 0.5, b.y + 15.5, wkw - 1, 16); ctx.fillStyle = '#7fe0ff'; ctx.textAlign = 'left'; ctx.fillText(wks, wtx + 5, b.y + 24); } }   /* 391번: 각성 표시를 카드 위 가장자리의 꼬리표로 — 전에는 설명 첫 줄 자리(y+40)에 써서 설명이 긴 카드에서 글자가 겹쳤다 */
      ctx.textAlign = 'left'; ctx.font = '12px MWFont,sans-serif'; ctx.fillStyle = '#c9d1e3';
      var lines = c.cls ? [].concat.apply([], CLS[c.cls].lines.map(function (ln) { return D._wrap(ln, b.w - 84); })) : D._wrap(c.heal ? '체력을 ' + GROW.heal + ' 회복합니다' : M ? M.desc(mn) : s.desc(l + 1, ev), b.w - 84);
      var mx = c.cls ? 6 : 4; if (lines.length > mx) lines[mx - 1] += ' …';   /* 그래도 넘치면(글꼴이 넓은 기기) 끝에 줄임표 */ lines.slice(0, mx).forEach(function (ln, n) { ctx.fillText(ln, b.x + 68, b.y + 48 + n * 17, b.w - 80); }); });
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  };
  /* 시작 안내 (2026-11-20 사용자: "서바이벌 모드 시작 시 게임 안내(소개, 전직 레벨, 10분 버티기) 추가"): 게임을 멈춘 채 한 장, 아무 데나 누르면 시작 */
  /* '최후의 3분' 경고 (사용자: "최후의 3분이라는 타이틀로 강력하게 경고하는 문구도"): 시작되는 순간 화면 가운데에 크게 3.4초 — 붉은 띠 + 큰 제목 + 무엇이 달라지는지 두 줄. 그 뒤로는 화면 위 웨이브 자리에 '최후의 3분'만 남는다 */
  P._drawRage = function () {
    var D = this.D, ctx = D.ctx, W = D.W, H = D.H, a = D.time - this.rageT, R = CFG.RAGE, k = Math.min(1, a / 0.25) * Math.min(1, (R.show - a) / 0.5), cy = Math.round(H * 0.3), sc = 1 + 0.5 * Math.max(0, 1 - a / 0.3), sh = a < 0.6 ? Math.sin(a * 60) * 3 * (1 - a / 0.6) : 0;
    ctx.save(); ctx.globalAlpha = Math.max(0, k);
    var vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75); vg.addColorStop(0, 'rgba(160,0,0,0)'); vg.addColorStop(1, 'rgba(190,10,0,' + (0.45 + 0.15 * Math.sin(a * 9)).toFixed(3) + ')'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    var bg = ctx.createLinearGradient(0, cy - 62, 0, cy + 62); bg.addColorStop(0, 'rgba(60,0,0,0)'); bg.addColorStop(0.5, 'rgba(40,0,0,.82)'); bg.addColorStop(1, 'rgba(60,0,0,0)'); ctx.fillStyle = bg; ctx.fillRect(0, cy - 62, W, 124);
    ctx.fillStyle = 'rgba(255,70,50,.9)'; ctx.fillRect(0, cy - 44, W, 2); ctx.fillRect(0, cy + 42, W, 2);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.translate(W / 2 + sh, cy - 12); ctx.scale(sc, sc);
    ctx.font = 'bold 12px MWFont,sans-serif'; ctx.fillStyle = '#ffb0a0'; ctx.fillText('— 경 고 —', 0, -24);
    ctx.font = '900 34px MWFont,sans-serif'; ctx.lineWidth = 6; ctx.strokeStyle = '#1a0000'; ctx.strokeText('최후의 3분', 0, 4); ctx.fillStyle = '#ff4a34'; ctx.fillText('최후의 3분', 0, 4); ctx.fillStyle = 'rgba(255,220,200,.9)'; ctx.fillText('최후의 3분', 0, 3);
    ctx.fillStyle = '#ff4a34'; ctx.globalCompositeOperation = 'source-atop'; ctx.globalCompositeOperation = 'source-over';
    ctx.font = 'bold 12px MWFont,sans-serif'; ctx.fillStyle = '#ffe2d8'; ctx.fillText('적이 광폭해졌다 — 1분마다 더 강해진다', 0, 34);   // "한 대만 맞아도 체력의 20% 가 사라진다" 줄은 뺐다 (343번, 사용자 — 규칙 자체는 그대로)
    ctx.restore(); ctx.textAlign = 'left';
  };
  P._drawChars = function () {   /* 캐릭터 고르는 화면 (주소에 ?chars=1 이 있을 때만) — 칸마다 서 있는 모습·이름·한두 줄 */
    var D = this.D, ctx = D.ctx, W = D.W, H = D.H, L = CHARS.list, bw = Math.min(160, Math.floor((W - 40) / L.length)), bh = 230, x0 = Math.round((W - bw * L.length - 12 * (L.length - 1)) / 2), y0 = Math.round(H * 0.3), i;
    if (authC() && !this._authAsked) { this._authAsked = true; authC().gate(this); }   /* 731번: 처음이면 로그인·게스트 판 */
    arc0Type(D); this._need([ARC0_ID]); ctx.fillStyle = 'rgba(4,6,10,.8)'; ctx.fillRect(0, 0, W, H); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 20px MWFont,sans-serif'; ctx.fillStyle = '#ffe9b0'; ctx.fillText('캐릭터 선택', W / 2, y0 - 34);
    this.charBtns = [];
    for (i = 0; i < L.length; i++) { var c = L[i], bx = x0 + i * (bw + 12), t = D.types[c.unit], im = D.assets.img['u' + c.unit], f = t && t.frames[t.anim.idle[3]]; this.charBtns.push({ x: bx, y: y0, w: bw, h: bh, k: c.k }); D._plate(bx, y0, bw, bh, 7, false);
      if (f && im && im.complete && im.naturalWidth) { var sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false; if (!c.bb) { var tc = document.createElement('canvas'), tg, td, tx, ty2, x1 = f[2], x2 = -1, y1 = f[3], y2 = -1; tc.width = f[2]; tc.height = f[3]; tg = tc.getContext('2d'); tg.drawImage(im, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]); td = tg.getImageData(0, 0, f[2], f[3]).data; for (ty2 = 0; ty2 < f[3]; ty2++) for (tx = 0; tx < f[2]; tx++) if (td[(ty2 * f[2] + tx) * 4 + 3] > 40) { if (tx < x1) x1 = tx; if (tx > x2) x2 = tx; if (ty2 < y1) y1 = ty2; if (ty2 > y2) y2 = ty2; } c.bb = x2 < 0 ? [0, 0, f[2], f[3]] : [x1, y1, x2 - x1 + 1, y2 - y1 + 1]; }   /* 549번(사용자 "캐릭터 고르기에서 키와 비율을 맞춰줘"): 그림의 실제 몸(투명 아닌 곳)을 재서 모든 캐릭터를 같은 키(88px)·같은 발 높이·가운데로 — 전에는 원본 크기 × 1.5 라 궁수가 도둑보다 훨씬 컸다 */ var ck = (c.h || 88) / c.bb[3]; ctx.save(); ctx.translate(bx + bw / 2, y0 + 118); ctx.scale(ck, ck); ctx.drawImage(im, f[0] + c.bb[0], f[1] + c.bb[1], c.bb[2], c.bb[3], -c.bb[2] / 2, -c.bb[3], c.bb[2], c.bb[3]); ctx.restore(); ctx.imageSmoothingEnabled = sm; }
      ctx.font = 'bold 16px MWFont,sans-serif'; ctx.fillStyle = c.col; ctx.fillText(c.name, bx + bw / 2, y0 + 138); ctx.font = '11px MWFont,sans-serif'; ctx.fillStyle = '#c9cfdd'; var ly = y0 + 160; c.lines.forEach(function (ln) { D._wrap(ln, bw - 16).forEach(function (w2) { ctx.fillText(w2, bx + bw / 2, ly); ly += 15; }); }); }
    ctx.textAlign = 'left';
    /* 688번: 대화방 단추(오른쪽 위) — 처음 그릴 때 최신 개발자 소식을 받아 빨간 점을 정하고, 업데이트 뒤 처음이면 소식 카드를 한 번 띄운다 */
    var CC = chatC(), AC = authC(); this.chatPickBtn = CC ? this._chatBtn(W - 14 - 140, 14, 140, 32, '개발소식') : null;
    if (AC) { var cl = AC.chip(), cw = Math.max(80, Math.min(150, ctx.measureText(cl).width + 28)); this.authPickBtn = { x: 14, y: 14, w: cw, h: 32 }; D._plate(14, 14, cw, 32, 5, false); ctx.font = 'bold 12px MWFont,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = AC.isAcct() ? '#8fe89a' : '#ffe9b0'; ctx.fillText(cl, 14 + cw / 2, 14 + 17); } else this.authPickBtn = null;   /* 731번: 계정 칩(닉네임 ✓ 또는 게스트) */
    if (CC && !this._chatPeek) { var self = this; this._chatPeek = true; CC.peek().then(function () { if (self.charPick && !self.done && !self.menu) CC.card(D, { tag: { c: '', lv: 0 } }); }); }
  };
  P._drawGuide = function () {
    var D = this.D, ctx = D.ctx, W = D.W, H = D.H, pw = Math.min(W - 28, 330), px = Math.round((W - pw) / 2), mins = Math.round(CFG.TIME / 60), rmin = Math.round(CFG.RAGE.at / 60), k = Math.min(1, this.guideT / 0.25),
      L = [['목표', mins + '분 버티면 보스전'], ['조작', '끌어서 이동, 공격은 자동'], ['성장', '경험치 → 스킬 카드'], ['전직', (this.char === 'archer' ? '마법궁수·마법창병' : '대도·무사')], ['버튼', '오른쪽 아래 — 축지법·궁극기']]   /* 552번: 문장 → 한 줄씩(546번 방침). rmin(최후 3분 안내)은 뺐다 */, rows = [], i;
    ctx.font = '13px MWFont,sans-serif'; L.forEach(function (e) { D._wrap(e[1], pw - 86).forEach(function (ln, n) { rows.push([n ? '' : e[0], ln]); }); });
    var ph = 74 + rows.length * 21 + 40, py = Math.round((H - ph) / 2);
    ctx.globalAlpha = k; ctx.fillStyle = 'rgba(4,6,10,.62)'; ctx.fillRect(0, 0, W, H); D._plate(px, py, pw, ph, 7, false);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.font = 'bold 20px MWFont,sans-serif'; ctx.fillStyle = '#ffe9b0'; ctx.fillText('서바이벌', W / 2, py + 30);
    ctx.font = '12px MWFont,sans-serif'; ctx.fillStyle = '#9cc0ff'; ctx.fillText('영웅 한 명으로 살아남기', W / 2, py + 52);   /* 503번(사용자 "도둑 한 명으로 살아남기를 범용으로 바꾸든가 없애든가"): 캐릭터가 여럿이라 '도둑' → '영웅' */
    ctx.textAlign = 'left'; for (i = 0; i < rows.length; i++) { var ry = py + 82 + i * 21; if (rows[i][0]) { ctx.font = 'bold 12px MWFont,sans-serif'; ctx.fillStyle = '#ffcf7a'; ctx.fillText(rows[i][0], px + 22, ry); } ctx.font = '13px MWFont,sans-serif'; ctx.fillStyle = '#dfe5f2'; ctx.fillText(rows[i][1], px + 64, ry); }
    ctx.textAlign = 'center'; ctx.font = 'bold 13px MWFont,sans-serif'; ctx.fillStyle = 'rgba(255,233,176,' + (0.55 + 0.45 * Math.sin(this.guideT * 4)).toFixed(2) + ')'; ctx.fillText('화면을 누르면 시작', W / 2, py + ph - 22);
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  };
  /* 스킬 설명 카드 (칸을 꾹 누르면): 이름·단계·지금 효과·다음 단계. 각성 조건. 고급 스킬(SK.man)은 [궁극기 칸에 올리기] — 올리면 자동으로 안 나가고 궁극기 칸을 눌러 쓴다(위력 ×1.5·대기 −25%) */
  P._drawInfo = function () {
    if (STATE[this.info.key]) { this._drawStInfo(this.info.key); return; }
    var D = this.D, ctx = D.ctx, W = D.W, H = D.H, k = this.info.key, isU = k === 'ult' || k === 'ult2', s = k === 'ult2' ? ULT2[this.cls] : isU ? ULT[this.cls] : SK[k], l = isU ? 5 : (this.sk[k] || 1), A = s.awk && !(s.awk.not && s.awk.not.indexOf(this.cls) >= 0) ? s.awk : null, akl = A ? (ctx.font = '12px MWFont,sans-serif' /* 513번: 줄 나눔을 그릴 글꼴로 잰다 — 전에는 앞서 쓰던 글꼴(HUD 의 작은 굵은 글씨 등)로 재서 각성 줄이 판 밖으로 나갈 수 있었다 */, D._wrap('각성 「' + A.name + '」 — ' + A.text + '  (5단계에서 각성)', Math.min(W - 24, 350) - 36)) : [], ev = !isU && this._evo(k), IC = D.data.fx.icon, icons = D.assets.get('acticons'), pw = Math.min(W - 24, 350), px = Math.round((W - pw) / 2), y;
    ctx.fillStyle = 'rgba(4,6,10,.6)'; ctx.fillRect(0, 0, W, H); ctx.font = '12px MWFont,sans-serif';
    var cur = D._wrap(s.desc(l, ev), pw - 36), nxt = l < 5 ? D._wrap(s.desc(l + 1, ev), pw - 36) : [], ph = 70 + cur.length * 17 + (nxt.length ? 26 + nxt.length * 17 : 0) + (akl.length ? 10 + akl.length * 17 : 0) + 30, py = Math.round(this.slots[0].y - 44 - ph);
    D._plate(px, py, pw, ph, 7, false); var fi = s.icon * 2; if (artOf(s, ev)) skArt(s, ctx, px + 16, py + 14, 38, 38, ev, isU); else if (icons && IC) ctx.drawImage(isPas(s) ? greenSheet(icons) : icons, (fi % IC.cols) * IC.w, Math.floor(fi / IC.cols) * IC.h, IC.w, IC.h, px + 16, py + 14, 36, 40);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = 'bold 17px MWFont,sans-serif'; ctx.fillStyle = '#ffe9b0'; ctx.fillText(isU ? s.name : this._name(k), px + 62, py + 26);
    var TREE = { 'throw': '투척', trap: '함정', shadow: '암살', blade: '검술', pas: '패시브', bow: '활', marc: '마법궁수', lance: '창술' };   /* 496번: 궁수 계열 갈래 이름이 없어 스킬 정보 창에 'undefined · Lv n' 으로 나왔다 */ ctx.font = 'bold 11px MWFont,sans-serif'; ctx.fillStyle = '#9cc0ff'; ctx.fillText(isU ? '궁극기  ·  대기 ' + Math.round((s.cd || ULT.cd) * this._cdHS()) + '초  ·  ' + CLS[this.cls].name : TREE[s.tree] + '  ·  Lv ' + l + (l >= 5 ? ' (최대)' : ''), px + 62, py + 46);
    ctx.font = '12px MWFont,sans-serif'; ctx.fillStyle = '#dfe6f5'; y = py + 74; cur.forEach(function (ln) { ctx.fillText(ln, px + 18, y); y += 17; });
    if (nxt.length) { y += 8; ctx.font = 'bold 11px MWFont,sans-serif'; ctx.fillStyle = '#9fe08a'; ctx.fillText('다음 단계', px + 18, y); y += 18; ctx.font = '12px MWFont,sans-serif'; ctx.fillStyle = '#aab3c7'; nxt.forEach(function (ln) { ctx.fillText(ln, px + 18, y); y += 17; }); }
    if (akl.length) { y += 8; ctx.font = '12px MWFont,sans-serif'; ctx.fillStyle = this._awk(k) ? '#7fe0ff' : '#7b93a8'; akl.forEach(function (ln) { ctx.fillText(ln, px + 18, y); y += 17; }); }
    this.infoBtns = null;
    ctx.textAlign = 'center'; ctx.font = '11px MWFont,sans-serif'; ctx.fillStyle = '#7b8397'; ctx.fillText('아무 곳이나 누르면 닫힙니다', W / 2, py + ph - 16); ctx.textAlign = 'left';
  };
  P._infoTap = function (x, y) {
    if (this.infoT < 0.2) return; var k = this.info.key, B = this.infoBtns || [], i;
    this.info = null;
  };
  P._slotAt = function (x, y) { var L = this.hit || [], i; for (i = 0; i < L.length; i++) if (x >= L[i].x - 2 && x <= L[i].x + L[i].w + 2 && y >= L[i].y - 2 && y <= L[i].y + L[i].h + 2) return L[i].key; return null; };
  /* 칸을 짧게 눌렀다: 축지법은 걷던 쪽으로, 수동 스킬은 준비됐으면 발동 */
  P._slotTap = function (k) { if (this.aim2 && k !== 'ult2') return;   /* 조준 중에는 다른 칸이 눌리지 않는다 */ if (k === 'blink') this._blink(0, 0); else if (k === 'ult') this._ultFire(); else if (k === 'ult2') this._ult2Aim(); };
  P._cardTap = function (x, y) { if (this.cardT < 0.4) return; for (var i = 0; i < this.cards.length; i++) if (inBox(this.cards[i].box, x, y)) { this._pick(this.cards[i]); return; } };

  /* 피해: 둘레 폭발 · 단검 한 발 */
  P._blast = function (x, y, r, mul, arm) { var F = this.foes, b = this._base() * mul, i; r *= 1 + this._pv('reach'); if (arm != null) this._fx(x, y, arm); for (i = 0; i < F.length; i++) { var u = F[i]; if (u.state !== 'dead' && Math.hypot(u.x - x, u.y - y) <= r) this._hitFoe(u, b, -1); } };
  P._cloneDo = function (fn) {   /* 분신마다: 도둑의 자리를 잠깐 분신 자리로 바꿔 놓고 fn(c) — 그동안 _dagger·_nearest 가 분신 기준으로 돈다. cloneK = 그동안 만든 단검의 피해 배수 */
    var C = this.clones, h = this.hero, T = this.D.time, i; if (!C || !C.length || this.cloneK) return; var hx = h.x, hy = h.y;
    for (i = 0; i < C.length; i++) { var c = C[i]; if (T >= c.until || T < c.t0 + 0.15) continue; h.x = c.x; h.y = c.y; this.cloneK = c.k; try { fn.call(this, c); } finally { h.x = hx; h.y = hy; this.cloneK = 0; } } };
  P._dagger = function (tgt, mul, ox, oy, vx, vy) { var h = this.hero, s = { x: h.x + (ox || 0), y: h.y - h.headY * 0.6 + (oy || 0), vx: vx || 0, vy: vy || 0, tgt: tgt || null, dmg: this._base() * mul * (this.cloneK || 1), arm: h.act.arm, t0: this.D.time, life: CFG.ATK.life, dg: true };
    if (tgt) { var dx = tgt.x - s.x, dy = tgt.y - s.y, d = Math.hypot(dx, dy) || 1; s.vx = dx / d * CFG.ATK.shot; s.vy = dy / d * CFG.ATK.shot; } this.shots.push(s); return s; };
  /* 여러 번 타격 (더블 드로잉): 맞은 뒤 0.07초 간격으로 같은 적에게 n번 더 */
  P._extra = function (s, u) { if (!s.extra) return; var self = this, T = this.D.time, b = this._base() * s.extra.mul; var gap = s.extra.n > 4 ? 0.05 : 0.07, ux = u.x, uy = u.y;
    for (var k = 0; k < s.extra.n; k++) (function (k) { self.queue.push({ at: T + gap * (k + 1), fn: function () { if (u.state !== 'dead') { ux = u.x; uy = u.y; self._hitFoe(u, b * self._onDagger(u), s.arm); }
      if (!s.extra.bounce) return; var F = self.foes, near = []; for (var i = 0; i < F.length; i++) { var f = F[i]; if (f === u || f.state === 'dead') continue; var d = Math.hypot(f.x - ux, (f.y - uy) / 0.62); if (d <= s.extra.bounce) near.push([d, f]); }   /* 튕김: 맞은 적 둘레의 다른 적 하나에게도 같은 피해 */
      if (!near.length) return; near.sort(function (a, c) { return a[0] - c[0]; }); var t2 = near[k % near.length][1], bl = Math.hypot(t2.x - ux, t2.y - uy) || 1;
      self._hitFoe(t2, b * self._onDagger(t2), s.arm); self.stabs.push({ x: t2.x, y: t2.y - 14, vx: (t2.x - ux) / bl, vy: (t2.y - uy) / bl, t0: self.D.time, rgb: '255,225,150', len: Math.min(bl, 40) }); } }); })(k); };
  /* 단검에 맞았을 때 붙는 효과: 독 단도 · 출혈(베놈 쓰로워) · 암살 */
  P._onDagger = function (u) {
    var T = this.D.time, l;
    if ((l = this._lvOf('poison'))) { u.vulnUntil = T + SK.poison.dur * (1 + this._pv('last')); u.vuln = Math.max(u.vuln || 0, SK.poison.v(l)); }
    if (this.cls === 'venom') { u.bleedUntil = T + 3; u.bleed = this._base() * 0.25; }
    if ((l = this._lvOf('assassin')) && this.D.rng.next() < SK.assassin.p(l) * (this._evo('assassin') ? 1.5 : 1)) { if (u.boss) return 5; this._text(u.x, u.y - u.headY - 4, '암살', '#c9a8ff'); return 1e6; }
    return 1;
  };
  /* 랜드 마커 (448번): 꽂힌 적에 폭탄(fuse 초 뒤 폭발)과 마커 하나. 마커는 마지막으로 붙은 뒤 keep 초 동안 남고, big 개째에 대폭발 — 그 적에 붙어 있던 폭탄은 대폭발에 합쳐진다. 각성(리와인딩 마커): 대폭발 뒤 살아 있으면 마커 하나가 다시 붙는다 */
  /* 기본 단검의 관통 (480번, 2026-12-03 사용자 "대도가 무사만큼 적들을 못 잡아서 적들이 쌓임 — 스킬 개편" → 1안): 맞은 적 뒤로 날아가던 쪽 len 안, 폭 w 안의 적을 가까운 순으로 pierce(단계) 명까지 꿰뚫는다(피해 × pierceK). 단검 그림은 하나 — 꿰뚫린 적마다 푸른 자국 */
  P._dagPierce = function (s, u) {
    var G = SK.dagger, n = G.pierce(this.sk.dagger || 1), F = this.foes, d = Math.hypot(s.vx, s.vy) || 1, vx = s.vx / d, vy = s.vy / d, L = [], i; if (!(n > 0)) return;
    for (i = 0; i < F.length; i++) { var f = F[i]; if (f === u || f.state === 'dead') continue; var dx = f.x - u.x, dy = f.y - u.y, al = dx * vx + dy * vy; if (al <= 0 || al > G.pierceLen || Math.abs(dx * vy - dy * vx) > G.pierceW) continue; L.push([al, f]); }
    L.sort(function (a, b) { return a[0] - b[0]; }); for (i = 0; i < L.length && i < n; i++) { var pf = L[i][1]; this._hitFoe(pf, s.dmg * G.pierceK * this._onDagger(pf), s.arm); this.bursts.push({ x: pf.x, y: pf.y - pf.headY * 0.5, t0: this.D.time, a: Math.atan2(vy, vx), k: 'p', life: 0.2 }); } };
  P._harpPierce = function (s, u) {   /* 작살 (함정 포탑): 꿰뚫고 날아가던 쪽 뒤의 가장 가까운 적 하나도 같은 피해 */
    var F = this.foes, best = null, bd = 60, a = Math.atan2(s.vy, s.vx), j; for (j = 0; j < F.length; j++) { var o = F[j]; if (o === u || o.state === 'dead' || o.rush) continue; var dx = o.x - u.x, dy = o.y - u.y, d = Math.hypot(dx, dy); if (d < bd && Math.cos(Math.atan2(dy, dx) - a) > 0.3) { bd = d; best = o; } }
    if (best) { this._hitFoe(best, s.dmg, s.arm); if (!best.boss) best.slowUntil = this.D.time + (s.slw || 0); }
  };
  P._lmStick = function (u) {
    if (!u || u.state === 'dead' || u.rush) return; var D = this.D, T = D.time, S = SK.lmark, l = this.sk.lmark || 1, up = this.ult === 'lmark' ? GROW.ultPow : 1;
    if (!(u.lmUntil > T)) u.lmN = 0; u.lmN = (u.lmN || 0) + 1; u.lmUntil = T + S.keep;
    if (u.lmN < S.big) return;   /* 사용자 "한 대 맞으면 꽉 찬 원 1개 빈 원 2개 … 3개 다 차면 폭발": 한 개씩 따로 터지던 작은 폭발은 없앴다 */
    u.lmN = 0; u.lmUntil = 0; this.lbombs = this.lbombs.filter(function (b) { return b.u !== u; });
    this._blast(u.x, u.y, S.bigR, S.dmg(l) * S.bigK * up, S.bigBoom); D._play(5064, 0.7); this._text(u.x, u.y - (u.headY || 40) - 14, '폭발!', '#ffb347');
    if (this._awk('lmark') && u.state !== 'dead' && u.life > 0) { u.lmN = 1; u.lmUntil = T + S.keep; }
  };
  P._bombHit = function (s, main) {   // 트래퍼의 폭탄: 맞은 적(main — 부른 쪽이 따로 친다) 둘레의 적도 같은 피해
    var F = this.foes, T = this.D.time, r = s.bomb * (1 + this._pv('reach')), i, u;
    for (i = 0; i < F.length; i++) { u = F[i]; if (u !== main && u.state !== 'dead' && Math.hypot(u.x - main.x, u.y - main.y) <= r) this._hitFoe(u, s.dmg * this._onDagger(u), -1); }
    this._fx(main.x, main.y - 10, 62);   /* 터지는 불꽃(쥐덫의 작은 터짐) + 범위만큼 퍼지는 불빛 + 튀는 불티 + 연기 — 단검의 흰 별과 다르게 (2026-11-20 사용자 "폭탄 맞는 느낌이 들어야") */
    this.bursts.push({ x: main.x, y: main.y - 6, t0: T, a: 0, k: 'b', life: 0.32, r: r }); this.bursts.push({ x: main.x, y: main.y - 8, t0: T, a: this.D.rng.next() * 6.28, k: 'e', life: 0.42, r: r }); if (T - (this.bombSndT || -9) > 0.18) { this.bombSndT = T; this.D._play(5064, 0.16); }
  };
  P._dagMark = function (u, kind) {   // 트래퍼 단검이 맞은 적에게 표시를 남긴다 (그 적이 쓰러질 때 _hitFoe 가 본다)
    var T = this.D.time, l, LS = 1 + this._pv('last');
    if (kind === 'toxdag' && (l = this.sk.toxdag)) { u.toxUntil = T + SK.toxdag.sec * LS; u.toxLv = l; u.bleedUntil = Math.max(u.bleedUntil || 0, u.toxUntil); u.bleed = Math.max(u.bleed || 0, this._base() * SK.toxdag.dot(l)); }
    if (kind === 'darkdag' && (l = this.sk.darkdag)) { u.darkUntil = T + SK.darkdag.sec * LS; u.darkLv = l; }
    if (u.mkT !== T && u.state !== 'dead') { u.mkT = T; this.bursts.push({ x: u.x, y: u.y - u.headY * 0.5, t0: T, a: this.D.rng.next() * 6.28, k: 'b', life: 0.3, r: 26, c: kind === 'toxdag' ? ['210,255,170', '90,220,70', '40,150,30'] : ['230,190,255', '150,70,255', '80,20,180'] }); this.bursts.push({ x: u.x, y: u.y - u.headY * 0.5, t0: T, a: this.D.rng.next() * 6.28, k: 'e', life: 0.4, r: 24, c: kind === 'toxdag' ? '120,230,90' : '180,110,255' }); }   /* 독 폭탄·암흑 폭탄이 터지는 자리: 녹색·보라 불빛과 튀는 방울 */
  };
  /* 그림자 숨기 중 누르기: 누른 자리에서 가장 가까운 적(화면 거리 48 안)을 기습 */
  P._hideTap = function (x, y) {
    var D = this.D, h = this.hero, Z = CFG.ZOOM, wx = h.x + (x - D.W / 2) / Z, wy = h.y + (y - D.H * CFG.HERO_Y) / Z, F = this.foes, best = null, bd = 48 / Z, i;
    for (i = 0; i < F.length; i++) { var u = F[i]; if (u.state === 'dead') continue; var d = Math.hypot(u.x - wx, u.y - u.headY * 0.5 - wy); if (d < bd) { bd = d; best = u; } }
    if (best) this._ambush(best); return !!best;
  };
  P._ambush = function (u) {
    var D = this.D, h = this.hero, T = D.time, l = this.sk.shadow || 1, dx = h.x - u.x, dy = h.y - u.y, d = Math.hypot(dx, dy) || 1;
    this._fx(h.x, h.y - 8, 3); h.x = u.x + dx / d * 20; h.y = u.y + dy / d * 20; D._faceVec(h, -dx, -dy, true); h.state = 'attack'; h.at = 0;
    var c0 = this.crit; this.crit = 1; this._hitFoe(u, this._base() * SK.shadow.amb(l), h.act.arm, 1.6); this.crit = c0;
    this._fx(u.x, u.y - u.headY * 0.5, SK.surprise.fx); this._text(u.x, u.y - u.headY - 10, '기습!', '#c9a8ff'); D._play(5011, 0.5);
    if (this._awk('shadow')) this._heal(h.maxHp * 0.2);
    this.invUntil = Math.max(this.invUntil, T + 0.6); this.stealthUntil = 0; this.hide = null;
  };
  P._drawHide = function () {
    var D = this.D, ctx = D.ctx, W = D.W, T = D.time, mk = this.hideMiss && T - this.hideMiss < 0.6;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 13px MWFont,sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = '#000';
    var tx = '숨는 중 — 적을 눌러 기습  ' + Math.max(0, Math.ceil(this.stealthUntil - T)) + '초'; ctx.globalAlpha = 0.75 + 0.25 * Math.sin(T * 5); ctx.strokeText(tx, W / 2, 96); ctx.fillStyle = mk ? '#ff9a8a' : '#d9c4ff'; ctx.fillText(tx, W / 2, 96); ctx.globalAlpha = 1; ctx.textAlign = 'left';
  };
  P._nearest = function (n, range, skip) { var h = this.hero, L = [], F = this.foes, i; for (i = 0; i < F.length; i++) { var u = F[i]; if (u.state === 'dead' || u === skip || u.rush) continue; var d = Math.hypot(u.x - h.x, u.y - h.y) - (u.bf ? CFG.BOSSF.bodyR : 0); if (d <= range) L.push([d, u]); } L.sort(function (a, b) { return a[0] - b[0]; }); return L.slice(0, n).map(function (e) { return e[1]; }); };
  P._blink = function (dx, dy) {
    var D = this.D, h = this.hero, l = this._lvOf('blink'); if (!l || this.tm.blink > 0 || this.over || this.cards || this._casting()) return;   /* 궁극기 시전 중(이동 불가)에는 축지법도 안 된다 (378번) */
    var d = Math.hypot(dx, dy); if (d < 0.01) { dx = this.lastDir[0]; dy = this.lastDir[1]; d = 1; }
    this._fx(h.x, h.y - 8, 3); h.x += dx / d * SK.blink.dist(l); h.y += dy / d * SK.blink.dist(l); this._fx(h.x, h.y - 8, 3);
    this.invUntil = Math.max(this.invUntil, D.time + 0.4); this.tm.blink = SK.blink.cd(l); D._faceVec(h, dx, dy, true); D._play(5012, 0.5);
    if (this.cls === 'shadow') this._slash(h.x, h.y, 0, true, SK.slash.dmg(this.sk.slash || 1), false, true);   // 섀도우: 도착한 자리에서 둘레 베기 (원거리 적에게 파고드는 길)
  };
  /* ───────── 그림자 검술 (섀도우 인필트레이터) ───────── */
  /* 기본 공격: 베기가 닿는 거리 안에 적이 있으면 그쪽 반원을 벤다 (간격은 단도 던지기와 같은 식) */
  P._bladeAtk = function () {
    var D = this.D, h = this.hero, T = D.time, l = this.sk.slash || 1; if (this.atkCd > 0 || this._casting()) return;   /* 궁극기 시전 중에는 베지 않는다 (378번) */
    var gu = this.gutsSv, near = this._nearest(1, gu ? CFG.ATK.range : CFG.BLADE.melee, null)[0]; if (!near) return;
    this.atkCd = Math.max(CFG.ATK.min, CFG.ATK.sec - CFG.ATK.lv * (this.lv - 1)) * SK.slash.sec(l) * (1 - this._pv('haste')) * CFG.BLADE.spd * (gu ? SK.guts.fast : 1);
    var tx = near.x - h.x, ty = near.y - h.y; D._faceVec(h, tx, ty, true); this.aimUntil = T + h.t.anim.atk.n / (D.rules.tps * CFG.ATK.anim) + 0.05; h.state = 'attack'; h.at = 0;
    if (gu) { var gd = Math.hypot(tx, ty) || 1, gA = this._awk('guts'); this.waves.push({ x: h.x, y: h.y, vx: tx / gd, vy: ty / gd, go: 0, max: CFG.ATK.range + 30 + (gA ? SK.guts.awkR : 0), hit: {}, mul: SK.guts.dmg(this.sk.guts || 1), t0: T, w: SK.guts.w * (gA ? SK.guts.awkK : 1), sc: SK.guts.sc * (gA ? SK.guts.awkK : 1) }); D._play(h.act.snd, 0.3); return; }   /* 672번: 각성 없이도 적을 뚫고 지나간다(one 없앰) */   /* 그레이트 거츠: 베는 대신 소닉 블레이드 — 작은 검기 한 줄, 각성 전에는 처음 맞은 적에서 멈춘다 (569번) */
    this._slash(h.x, h.y, Math.atan2(ty, tx), false, SK.slash.dmg(l)); D._play(h.act.snd, 0.3); this._pickDrop(h.x + tx * 0.8, h.y + ty * 0.8);
  };
  /* 베기 한 번: (x, y) 에서 ang 쪽 반원(full 이면 원). 연속 베기는 맞은 적마다 더 치고, 잔상은 그 자리에서 after 초 뒤 한 번 더 (ghost = 잔상이 벤 것) */
  P._slash = function (x, y, ang, full, mul, ghost, noAfter) {
    var self = this, T = this.D.time, F = this.foes, l = this.sk.slash || 1, r = SK.slash.r(l), wide = !!full, half = !full && this._awk('slash'), b = this._base() * mul, xl = 0   /* 연속 베기는 이제 따로 발동한다 (388번) */, hitL = [], one = null, i;
    for (i = 0; i < F.length; i++) { var u = F[i]; if (u.state === 'dead') continue; var dx = u.x - x, dy = u.y - y, d = Math.hypot(dx, dy) - (u.bf ? CFG.BOSSF.bodyR : 0); if (d > (wide || half ? r : CFG.BLADE.melee) + 8) continue;
      if (half) { if (d > 14) { var hda = Math.abs(Math.atan2(dy, dx) - ang); if (hda > Math.PI) hda = 2 * Math.PI - hda; if (hda > 1.5708) continue; } this._bladeHit(u, b); continue; }   /* 수평 베기(각성): 앞쪽 반원 안의 적 모두 */
      if (!wide && d > 14) { var da = Math.abs(Math.atan2(dy, dx) - ang); if (da > Math.PI) da = 2 * Math.PI - da; if (da > CFG.BLADE.arc) continue; }
      if (!wide) { if (!one || d < one[0]) one = [d, u]; continue; }   /* 수직 베기: 가장 가까운 한 명만 (321번) */
      this._bladeHit(u, b); if (xl) hitL.push([d, u]); }
    if (one) { this._bladeHit(one[1], b); if (xl) hitL.push(one); }
    if (xl) { hitL.sort(function (p, q) { return p[0] - q[0]; }); hitL.slice(0, CFG.BLADE.comboMax).forEach(function (e) { var fu = e[1]; var cb = self._base() * SK.combo.dmg(xl); for (var k = 0; k < SK.combo.n(xl); k++) self.queue.push({ at: T + 0.06 * (k + 1), fn: function () { self._bladeHit(fu, cb); } }); }); }
    this.arcs.push({ x: x, y: y, a: ang, r: r, full: wide, half: half, t0: T, ghost: !!ghost, tx: one ? one[1].x : null, ty: one ? one[1].y - one[1].headY * 0.5 : null });
    /* 잔상은 이제 따로 발동한다 (388번 — _growStep) */
  };
  P._ring = function (x, y, r, mul) { var F = this.foes, b = this._base() * mul, i; for (i = 0; i < F.length; i++) { var u = F[i]; if (u.state !== 'dead' && Math.hypot(u.x - x, u.y - y) <= r) this._bladeHit(u, b); } this.arcs.push({ x: x, y: y, a: 0, r: r, full: true, t0: this.D.time, ring: true }); };
  /* 베기 한 대: 피의 칼날(출혈·즉사) · 쓰러뜨리면 체력 회복 */
  P._bladeHit = function (u, dmg, big) {   /* big = 맞은 자리 섬광 크기 배수 (환영검 — 583번) */
    if (u.state === 'dead') return; var T = this.D.time, l = this.sk.blood, mul = 1;
    if (l) { u.bleedUntil = T + 3; u.bleed = this._base() * SK.blood.bleed(l); if (!u.boss && this.D.rng.next() < SK.blood.kill(l)) { this._text(u.x, u.y - u.headY - 4, '즉사', '#ff7a9a');   /* 401번(사용자): '절명' → '즉사' */ mul = 1e6; } }
    this._hitFoe(u, dmg * mul, this.hero.act.arm, big);
    if (u.state === 'dead' && !u.healed) { u.healed = 1; var h = this.hero, sec = Math.floor(T); if (this.healSec !== sec) { this.healSec = sec; this.healGot = 0; }   // 처치 회복은 초당 최대 체력의 healCap 까지
      var hv = Math.min(CFG.BLADE.killHeal + (l ? SK.blood.heal(l) * (this._awk('blood') ? 2.5 : 1) : 0), h.maxHp * (l ? (this._awk('blood') ? SK.blood.awkCap : SK.blood.cap(l)) : CFG.BLADE.healCap) - this.healGot); if (hv > 0) { this.healGot += hv; this._heal(hv); } }
  };
  /* 섀도우로 전직: 칼 스킬(투척·함정·암살)을 그림자 검술로 바꾼다 — 짝이 정해진 것은 그 짝으로, 나머지는 아직 없는 검술 스킬로. 단계는 이어받는다(같은 짝으로 둘이 모이면 높은 쪽) */
  var BLADE_MAP = { dagger: 'slash', 'double': 'combo', surprise: 'dash', shadow: 'after', assassin: 'blood', poison: 'blood' }, BLADE_LIST = ['slash', 'combo', 'dash', 'after', 'blood'];   /* 585번: 회오리 베기는 전직 때 저절로 생기지 않는다(짝 없는 스킬이 가는 자리에서도 뺌) — 카드로만 */
  /* 그레이트 거츠 (569번): 모습만 원작 마법기사(유닛 16)로 — 능력치·기본 공격 정의·체력은 무사 것 그대로. on = false 면 되돌린다 */
  P._guts = function (on) {
    var D = this.D, h = this.hero, sv = on ? { t: h.t, act: h.act, atkOv: h.atkOv, speedPx: h.speedPx } : this.gutsSv, mh = h.maxHp, hp = h.hp; if (!sv) return;
    h.setType(on ? D.types[SK.guts.form] : sv.t); D._applyType(h); h.act = sv.act; h.speedPx = sv.speedPx; h.maxHp = mh; h.hp = hp; h.imgKey = null;
    if (on) h.atkOv = sv.atkOv != null ? sv.atkOv : sv.t.atk; else if (sv.atkOv != null) h.atkOv = sv.atkOv; else delete h.atkOv;
    this.gutsSv = on ? sv : null; this._fx(h.x, h.y - 8, 3); if (on) { this._text(h.x, h.y - h.headY - 22, SK.guts.name, '#ffd36e'); D._play(5021, 0.4); }
  };
  P._toBlade = function () {
    if (this.bladeOn) return; this.bladeOn = true;   // 한 번만 (모습이 늦게 바뀌어 _promote 가 다시 불려도)
    var self = this, nsk = {}, nord = [];
    this.order.forEach(function (k) { var t = SK[k].tree === 'blade' ? k /* 시험용 ?cls=shadow&sk=guts 처럼 이미 검술인 것은 그대로 (570번) */ : BLADE_MAP[k];
      if (!t || nsk[t]) t = BLADE_LIST.filter(function (b) { return !nsk[b] && !self.order.some(function (o) { return o !== k && BLADE_MAP[o] === b && !nsk[b]; }); })[0] || t;   // 짝이 없거나 이미 찼으면 아직 아무도 안 가는 검술 스킬로, 그것도 없으면 짝에 합친다(높은 단계)
      if (t) { nsk[t] = Math.max(nsk[t] || 0, self.sk[k]); if (nord.indexOf(t) < 0 && SK[t].slot) nord.push(t);   /* 395번(2026-11-26 사용자 "피의 칼날 패시브인데 왜 액티브 칸에 동시에 들어가 있지"): 스킬 칸 목록에는 칸을 차지하는 것만 — 피의 칼날은 382번에서 패시브가 됐는데 전직 때(암살·독 단도 → 피의 칼날) 여전히 스킬 칸에도 넣고 있었다 */ } delete self.sk[k]; });
    if (!nsk.slash) { nsk.slash = 1; nord.unshift('slash'); }
    Object.keys(nsk).forEach(function (k) { self.sk[k] = Math.min(5, nsk[k]); self.tm[k] = 0.6; }); this.order = nord; this.stealthUntil = 0; this.hide = null; this.traps = []; this.zones = [];
  };
  /* 칼자국(반원·원) · 잔상(옅은 분신) */
  P._drawArcs = function () {
    var D = this.D, ctx = D.ctx, T = D.time, h = this.hero, i;
    if (this.rift && T - this.rift.t0 >= ULT.shadow.charge + ULT.shadow.plant * 0.5) { var UZ = ULT.shadow, zi = T - this.rift.t0 - UZ.charge - UZ.plant * 0.5, zf = T - this.rift.t0 > UZ.life - UZ.out ? Math.max(0, (UZ.life - (T - this.rift.t0)) / UZ.out) : 1, zx = this.rift.x + 9, zg = this.rift.y + 1;   // 천지파열무: 무사가 내려찍은 칼끝 자리 — 꽂히는 순간의 빛살과 틈 (칼은 캐릭터의 동작이 보여 준다, 329번)
      ctx.save(); ctx.globalAlpha = zf; ctx.lineCap = 'round';
      if (zi < 0.3) { var zs = 1 - zi / 0.3; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(255,240,200,' + zs.toFixed(2) + ')'; ctx.lineWidth = 3; for (var zj = 0; zj < 8; zj++) { ctx.beginPath(); ctx.moveTo(zx, zg); ctx.lineTo(zx + Math.cos(zj * 0.785) * (18 + 50 * (1 - zs)), zg + Math.sin(zj * 0.785) * (9 + 25 * (1 - zs))); ctx.stroke(); } ctx.globalCompositeOperation = 'source-over'; }
      ctx.fillStyle = 'rgba(10,3,2,.8)'; ctx.beginPath(); ctx.ellipse(zx, zg, 7, 3, 0, 0, 6.2832); ctx.fill(); ctx.strokeStyle = 'rgba(255,140,40,' + (0.5 + 0.3 * Math.sin(T * 10)).toFixed(2) + ')'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(zx, zg, 7, 3, 0, 0, 6.2832); ctx.stroke(); ctx.restore(); }
    if (this.rift && T - this.rift.t0 < ULT.shadow.charge + 0.15) { var cq = (T - this.rift.t0) / ULT.shadow.charge, cc = Math.min(1, cq), cxh = h.x, cyh = h.y - h.headY * 0.5, wi2;   // 천지파열무의 기 모으기: 보랏빛 기운이 연기처럼 휘돌며 몸으로 모여든다 (갑자기 쓰지 않게 — 사용자)
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (wi2 = 0; wi2 < 18; wi2++) { var wa = wi2 * 0.349 + T * (2.2 + (wi2 % 3) * 0.7) * (wi2 % 2 ? 1 : -1), wr2 = (150 - 20 * (wi2 % 4)) * Math.pow(1 - cc, 0.8) + 10, wx = cxh + Math.cos(wa) * wr2, wy = cyh + Math.sin(wa) * wr2 * 0.6 - 10 * cc, ws = 16 + 14 * (1 - cc) + (wi2 % 3) * 4, wg = ctx.createRadialGradient(wx, wy, 0, wx, wy, ws);
        wg.addColorStop(0, 'rgba(' + (wi2 % 2 ? '170,120,255' : '110,160,255') + ',' + (0.30 * Math.min(1, cq * 3) * (cq > 1 ? Math.max(0, 1 - (cq - 1) * 6) : 1)).toFixed(3) + ')'); wg.addColorStop(1, 'rgba(90,60,200,0)'); ctx.fillStyle = wg; ctx.beginPath(); ctx.arc(wx, wy, ws, 0, 6.2832); ctx.fill(); }
      var cg2 = ctx.createRadialGradient(cxh, cyh, 2, cxh, cyh, 20 + 36 * cc); cg2.addColorStop(0, 'rgba(235,225,255,' + (0.75 * cc * cc * (cq > 1 ? Math.max(0, 1 - (cq - 1) * 6) : 1)).toFixed(3) + ')'); cg2.addColorStop(1, 'rgba(140,90,255,0)'); ctx.fillStyle = cg2; ctx.beginPath(); ctx.arc(cxh, cyh, 20 + 36 * cc, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(200,170,255,' + (0.55 * cc).toFixed(3) + ')'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(h.x, h.y, 60 * (1 - cc) + 14, (60 * (1 - cc) + 14) * 0.5, 0, 0, 6.2832); ctx.stroke(); ctx.restore(); }
    if (this.clones && this.clones.length && h.state !== 'dead') { var cx0 = h.x, cy0 = h.y, chp = h.hp, ctn = h.tint, cht = h.hitT; h.hp = h.maxHp; h.hitT = null; h.tint = 'rgba(70,130,255,.5)';   /* 그림자 분신: 도둑 그림을 푸른 반투명으로 (같은 동작) */
      for (i = 0; i < this.clones.length; i++) { var cl = this.clones[i]; h.ghostA = 0.62 * Math.min(1, (T - cl.t0) / 0.2, (cl.until - T) / 0.4); h.x = cl.x; h.y = cl.y; D._drawUnit(h); } h.ghostA = null; h.x = cx0; h.y = cy0; h.hp = chp; h.tint = ctn; h.hitT = cht; ctx.globalAlpha = 1; }
    if (this.ghosts.length && h.state !== 'dead') { var hx = h.x, hy = h.y, hp = h.hp, hd = h.dir; h.hp = h.maxHp;
      for (i = 0; i < this.ghosts.length; i++) { var g = this.ghosts[i]; h.ghostA = g.stay ? 0.5 * Math.min(1, (T - g.t0) / 0.15, (g.until - T) / 0.3) : 0.42 * Math.max(0, (g.until - T) / (g.until - g.t0)); h.x = g.x; h.y = g.y; h.dir = g.dir; D._drawUnit(h); }   /* stay = 잔상 스킬의 분신(388번): 끝날 때만 사라진다. ghostA 로 실제 반투명(전에는 _drawUnit 이 투명도를 되돌려 불투명했다) */ h.ghostA = null;
      h.x = hx; h.y = hy; h.hp = hp; h.dir = hd; ctx.globalAlpha = 1; }
    var CZ = this.crazy; if (CZ && T < CZ.go + 0.15 && h.state !== 'dead') { var kq = (T - CZ.t0) / (CZ.go - CZ.t0), kc = Math.min(1, kq), kf = kq > 1 ? Math.max(0, 1 - (kq - 1) * 5) : 1, kx = h.x, ky = h.y - h.headY * 0.5, ki;   // 크레이지 샷의 기 모으기: 푸른 빛줄기들이 사방에서 몸으로 빨려 들고 발밑 고리가 좁혀 든다 (그동안 적은 멈춰 있다)
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      for (ki = 0; ki < 14; ki++) { var ka = ki * 0.449 + (ki % 2 ? 0.2 : 0), kr1 = (130 - (ki % 4) * 18) * (1 - kc) + 16, kr0 = kr1 + 26 + (ki % 3) * 10; ctx.strokeStyle = 'rgba(150,215,255,' + (0.55 * Math.min(1, kq * 4) * kf).toFixed(3) + ')'; ctx.lineWidth = 1.5 + (ki % 2); ctx.beginPath(); ctx.moveTo(kx + Math.cos(ka) * kr0, ky + Math.sin(ka) * kr0 * 0.7); ctx.lineTo(kx + Math.cos(ka) * kr1, ky + Math.sin(ka) * kr1 * 0.7); ctx.stroke(); }
      var kg = ctx.createRadialGradient(kx, ky, 2, kx, ky, 16 + 26 * kc); kg.addColorStop(0, 'rgba(225,245,255,' + (0.7 * kc * kc * kf).toFixed(3) + ')'); kg.addColorStop(1, 'rgba(90,160,255,0)'); ctx.fillStyle = kg; ctx.beginPath(); ctx.arc(kx, ky, 16 + 26 * kc, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(170,220,255,' + (0.6 * kc * kf).toFixed(3) + ')'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(h.x, h.y, 64 * (1 - kc) + 14, (64 * (1 - kc) + 14) * 0.5, 0, 0, 6.2832); ctx.stroke(); ctx.restore(); }
    if (CZ && CZ.imgs.length && h.state !== 'dead') { var UV = ULT.venom, zx0 = h.x, zy0 = h.y, zhp = h.hp, zd = h.dir, zs = h.state, za = h.at, ztn = h.tint, zht = h.hitT, ZA = h.t.anim.atk; h.hp = h.maxHp;   // 크레이지 샷의 잔상: 던질 때마다 몸 바로 옆에 그쪽을 보고 던지는 자세가 남아 금방 사라진다 (너무 빨라 몸이 여럿으로 보이게 — 사용자)
      CZ.imgs.forEach(function (g) { var ag = (T - g.t0) / UV.ghost; if (ag < 0 || ag >= 1) return;
        h.ghostA = UV.ghostA * (1 - ag); h.tint = null; h.hitT = null; h.x = zx0 + g.ox; h.y = zy0 + g.oy; D._faceVec(h, Math.cos(g.a), Math.sin(g.a), true); h.state = 'attack'; h.at = ZA && ZA.hit != null ? ZA.hit : 4; D._drawUnit(h); });
      h.x = zx0; h.y = zy0; h.hp = zhp; h.dir = zd; h.state = zs; h.at = za; h.ghostA = null; h.tint = ztn; h.hitT = zht; ctx.globalAlpha = 1; }
    if (this.petals.length && h.state !== 'dead') { var qx = h.x, qy = h.y, qhp = h.hp, qd = h.dir, qs = h.state, qa = h.at, QA = h.t.anim.atk; h.hp = h.maxHp; h.state = 'attack'; h.at = QA && QA.hit != null ? QA.hit : 4;   // 설화난영참: 검을 뻗은 자세의 잔상 넷
      for (i = 0; i < this.petals.length; i++) { var pe = this.petals[i];
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(150,210,255,.45)'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(pe.x - pe.vx * 46, pe.y - 14 - pe.vy * 46); ctx.lineTo(pe.x, pe.y - 14); ctx.stroke(); ctx.strokeStyle = 'rgba(240,250,255,.85)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(pe.x - pe.vx * 40, pe.y - 14 - pe.vy * 40); ctx.lineTo(pe.x + pe.vx * 14, pe.y - 14 + pe.vy * 14); ctx.stroke();
        var hg = ctx.createRadialGradient(pe.x, pe.y - 14, 2, pe.x, pe.y - 14, 26); hg.addColorStop(0, 'rgba(170,220,255,.5)'); hg.addColorStop(1, 'rgba(120,180,255,0)'); ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(pe.x, pe.y - 14, 26, 0, 6.2832); ctx.fill(); ctx.restore();
        ctx.globalAlpha = 0.6; h.x = pe.x; h.y = pe.y; if (!pe.back) h.dir = pe.dir; else D._faceVec(h, pe.vx, pe.vy, true); D._drawUnit(h); }
      h.x = qx; h.y = qy; h.hp = qhp; h.dir = qd; h.state = qs; h.at = qa; ctx.globalAlpha = 1; }
    if (this.fires.length) { var fa2 = D.data.fx.arms[26], ff2 = fa2 && (fa2.hit.length ? fa2.hit : fa2.fly.length ? fa2.fly : fa2.seq);   /* 투룡이 지나간 자리의 불길 (원작 불꽃 이펙트를 작게) */
      for (i = 0; i < this.fires.length; i++) { var fr2 = this.fires[i], fk2 = Math.min(1, (T - fr2.t0) / 0.15, (fr2.until - T) / 0.5); ctx.save(); ctx.translate(fr2.x, fr2.y); ctx.scale(0.5, 0.5); ctx.globalAlpha = 0.72 * Math.max(0, fk2);
        if (ff2 && ff2.length) D._fxFrame(ff2[Math.floor((T + fr2.ph) * 14) % ff2.length], 0, 0, true); ctx.restore(); } }
    if (this.aim2) { var ah = this.hero; ctx.strokeStyle = 'rgba(255,170,90,' + (0.5 + 0.3 * Math.sin(T * 9)).toFixed(3) + ')'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.ellipse(ah.x, ah.y + 2, 30, 13, 0, 0, 6.3); ctx.stroke(); ctx.setLineDash([]); }   /* 투룡 조준 중: 발밑에 점선 고리 */
    var DCd = this.dragCast; if (DCd) { var ck = Math.max(0, Math.min(1, (T - DCd.t0) / ULT2.shadow.charge)), chh = this.hero, cr = 58 - 34 * ck; ctx.save(); ctx.globalCompositeOperation = 'lighter';   /* 투룡의 기 모으기: 붉은 기운이 몸으로 좁혀 들며 짙어진다 */
      var cg2 = ctx.createRadialGradient(chh.x, chh.y - 16, cr * 0.25, chh.x, chh.y - 16, cr); cg2.addColorStop(0, 'rgba(255,150,60,' + (0.15 + 0.5 * ck).toFixed(3) + ')'); cg2.addColorStop(0.7, 'rgba(255,60,20,' + (0.12 + 0.3 * ck).toFixed(3) + ')'); cg2.addColorStop(1, 'rgba(200,20,10,0)'); ctx.fillStyle = cg2; ctx.beginPath(); ctx.arc(chh.x, chh.y - 16, cr, 0, 6.3); ctx.fill();
      for (i = 0; i < 6; i++) { var ca = i * 1.047 + T * 2.2, cd2 = (1 - ((ck * 1.6 + i * 0.17) % 1)) * 60 + 8, cgx = chh.x + Math.cos(ca) * cd2, cgy = chh.y - 16 + Math.sin(ca) * cd2 * 0.7, cg3 = ctx.createRadialGradient(cgx, cgy, 0, cgx, cgy, 9); cg3.addColorStop(0, 'rgba(255,190,90,' + (0.55 * ck + 0.2).toFixed(3) + ')'); cg3.addColorStop(1, 'rgba(255,80,20,0)'); ctx.fillStyle = cg3; ctx.beginPath(); ctx.arc(cgx, cgy, 9, 0, 6.3); ctx.fill(); }   /* 빨려 드는 불씨 */
      ctx.restore(); }
    var DSd = this.dragSlash; if (DSd) { var sk3 = 1 - (T - DSd.t0) / ULT2.shadow.slash; if (sk3 <= 0) this.dragSlash = null; else { ctx.save(); ctx.translate(DSd.x, DSd.y - 14); ctx.rotate(DSd.a); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';   /* 가로 베기의 붉은 칼자국: 베는 쪽으로 볼록한 초승달이 앞으로 밀려 나간다 */
        var so = (1 - sk3) * 22; ctx.strokeStyle = 'rgba(255,80,30,' + (0.6 * sk3).toFixed(3) + ')'; ctx.lineWidth = 13; ctx.beginPath(); ctx.arc(so - 22, 0, 48, -1.15, 1.15); ctx.stroke(); ctx.strokeStyle = 'rgba(255,235,190,' + (0.95 * sk3).toFixed(3) + ')'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(so - 22, 0, 49, -1.05, 1.05); ctx.stroke(); ctx.restore(); } }
    var DGd = this.dragon; if (DGd) { var du2 = DGd.u, df2 = du2.t.frames[du2.frameIndex(D.rules.tps)], dim = D.assets.get('u' + du2.t.id), dk2 = Math.min(1, DGd.go / 60, (ULT2.shadow.range - DGd.go) / 90 + 0.1), dsc = ULT2.shadow.scale;   /* 붉은 용 (거울전쟁 드래곤 그림) + 뒤따르는 불빛 */
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; var dgl = ctx.createRadialGradient(DGd.x, DGd.y - 40, 6, DGd.x, DGd.y - 40, 100); dgl.addColorStop(0, 'rgba(255,120,40,' + (0.45 * dk2).toFixed(3) + ')'); dgl.addColorStop(1, 'rgba(255,60,10,0)'); ctx.fillStyle = dgl; ctx.beginPath(); ctx.arc(DGd.x, DGd.y - 40, 100, 0, 6.3); ctx.fill(); ctx.restore();
      if (df2 && dim && dim.naturalWidth) { ctx.save(); ctx.translate(DGd.x, DGd.y + 30); ctx.scale(du2.mir ? -dsc : dsc, dsc); ctx.globalAlpha = Math.max(0, dk2); ctx.drawImage(dim, df2[0], df2[1], df2[2], df2[3], -df2[4], -df2[5], df2[2], df2[3]); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35 * Math.max(0, dk2); ctx.drawImage(dim, df2[0], df2[1], df2[2], df2[3], -df2[4], -df2[5], df2[2], df2[3]); ctx.restore(); } }
    for (i = this.stabs.length - 1; i >= 0; i--) { var sb = this.stabs[i], sq = 1 - (D.time - sb.t0) / 0.18; if (sq <= 0) { this.stabs.splice(i, 1); continue; }   /* 환영검이 꿰뚫는 순간: 적을 지나 뒤로 길게 빠지는 빛줄기 (푸른 빛 + 흰 속) */
      var sx0 = sb.x - sb.vx * (sb.len || 22), sy0 = sb.y - sb.vy * (sb.len || 22), sfw = sb.rgb ? 6 : 30 + 26 * (1 - sq), sx1 = sb.x + sb.vx * sfw, sy1 = sb.y + sb.vy * sfw; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      var sgd = ctx.createLinearGradient(sx0, sy0, sx1, sy1); var srg = sb.rgb || '150,205,255'; sgd.addColorStop(0, 'rgba(' + srg + ',0)'); sgd.addColorStop(sb.rgb ? 0.7 : 0.45, 'rgba(' + srg + ',' + ((sb.rgb ? 0.6 : 0.85) * sq).toFixed(3) + ')'); sgd.addColorStop(1, 'rgba(' + srg + ',0)'); ctx.strokeStyle = sgd; ctx.lineWidth = (sb.rgb ? 4 : 8) * sq + 1; ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.lineTo(sx1, sy1); ctx.stroke();
      var sgw = ctx.createLinearGradient(sx0, sy0, sx1, sy1); sgw.addColorStop(0, 'rgba(255,255,255,0)'); sgw.addColorStop(0.45, 'rgba(255,255,255,' + sq.toFixed(3) + ')'); sgw.addColorStop(1, 'rgba(255,255,255,0)'); ctx.strokeStyle = sgw; ctx.lineWidth = 2.5 * sq + 0.5; ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.lineTo(sx1, sy1); ctx.stroke(); ctx.restore(); }
    if (this.blades.length) { var SW = this._swordSprite(), ZD = SK.zrun;   // 환영검: 날아가는 쪽을 보는 가는 검 (지나온 선은 그리지 않는다)
      for (i = 0; i < this.blades.length; i++) { var bd = this.blades[i], ba = bd.ph === 'fade' ? Math.max(0, bd.w / 0.18) : 1, bj;
        ctx.save(); ctx.translate(bd.x, bd.y - 14); ctx.rotate(Math.atan2(bd.vy, bd.vx) + 1.5708); ctx.globalAlpha = 0.9 * ba;
        if (SW) { var simg = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false; ctx.drawImage(SW, 0, 0, 11, 37, -5.5 * ZD.slim, -22, 11 * ZD.slim, 37); ctx.imageSmoothingEnabled = simg; }
        else { ctx.strokeStyle = '#eef2fa'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(0, 12); ctx.stroke(); }
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35 * ba; ctx.fillStyle = 'rgba(150,205,255,1)'; ctx.fillRect(-3, -24, 6, 30); ctx.restore(); } }
    for (i = 0; i < this.waves.length; i++) { var wv = this.waves[i], wk2 = Math.min(1, wv.go / 40) * Math.min(1, (wv.max - wv.go) / 50 + 0.15), wa2 = Math.atan2(wv.vy, wv.vx), wj2;   // 검기: 날아가는 쪽으로 볼록한 초승달 — 푸른 빛무리 + 흰 날, 뒤로 옅은 잔상 둘
      ctx.save(); ctx.translate(wv.x, wv.y - 14); ctx.rotate(wa2); if (wv.sc) ctx.scale(wv.sc, wv.sc); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      for (wj2 = 2; wj2 >= 0; wj2--) { var wo = -wj2 * 14, wal = wk2 * (wj2 ? 0.28 / wj2 : 1); ctx.strokeStyle = 'rgba(110,170,255,' + (0.55 * wal).toFixed(3) + ')'; ctx.lineWidth = 11; ctx.beginPath(); ctx.arc(wo - 26, 0, 44, -0.95, 0.95); ctx.stroke(); ctx.strokeStyle = 'rgba(240,248,255,' + (0.95 * wal).toFixed(3) + ')'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(wo - 26, 0, 45, -0.85, 0.85); ctx.stroke(); }
      ctx.restore(); }
    for (i = 0; i < this.arcs.length; i++) { var a = this.arcs[i], k = 1 - (T - a.t0) / CFG.BLADE.arcLife, rr = a.r * (0.82 + 0.18 * (1 - k)), al = a.ghost ? 0.55 : 1;
      if (!a.full && !a.half) { var vx = a.tx != null ? a.tx : a.x + Math.cos(a.a) * 30, vy = a.ty != null ? a.ty : a.y - 14 + Math.sin(a.a) * 18, vk = 1 - k, top = vy - 34, cut = top + 62 * Math.min(1, vk * 2.2);   /* 수직 베기: 겨눈 적 위에서 아래로 내려 긋는 칼자국 (범위 호가 아니다) */
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(150,90,255,' + (0.75 * k * al).toFixed(3) + ')'; ctx.lineWidth = 9 * k + 2; ctx.beginPath(); ctx.moveTo(vx - 5, top); ctx.lineTo(vx + 4, cut); ctx.stroke();
        ctx.strokeStyle = 'rgba(245,235,255,' + (0.95 * k * al).toFixed(3) + ')'; ctx.lineWidth = 2.5 * k + 0.5; ctx.beginPath(); ctx.moveTo(vx - 5, top); ctx.lineTo(vx + 4, cut); ctx.stroke(); ctx.restore(); continue; }
      ctx.save(); ctx.translate(a.x, a.y - 12); ctx.scale(1, 0.62); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      var a0 = a.full ? 0 : a.half ? a.a - 1.5708 : a.a - CFG.BLADE.arc, a1 = a.full ? 6.2832 : a.half ? a0 + 3.1416 * Math.min(1, (1 - k) * 2.6 + 0.12) : a.a + CFG.BLADE.arc;   /* 수평 베기: 반원이 한쪽 끝에서 반대쪽 끝으로 휘둘러진다 */
      ctx.strokeStyle = 'rgba(150,90,255,' + (0.7 * k * al).toFixed(3) + ')'; ctx.lineWidth = 14 * k + 2; ctx.beginPath(); ctx.arc(0, 0, rr, a0, a1); ctx.stroke();
      ctx.strokeStyle = 'rgba(245,235,255,' + (0.95 * k * al).toFixed(3) + ')'; ctx.lineWidth = 3 * k + 0.5; ctx.beginPath(); ctx.arc(0, 0, rr + 3, a0 + (a.full ? 0 : 0.25), a1 - (a.full ? 0 : 0.25)); ctx.stroke();
      ctx.restore(); }
  };
  /* 매 프레임: 스킬 타이머 · 덫 · 독 구름 · 경험치 (update 가 부른다. G = 적 격자, near = 사거리 안 가장 가까운 적) */
  /* 궁극기 시전 중 (378번, 2026-11-26 사용자 "무사의 궁극기 시전 시 타 스킬(기습)이 발동되던데 막아주고 이런 류 버그 있으면 찾아봐줘"): 제자리에 묶여 자세를 잡는 궁극기 — 천지파열무(rift, 끝날 때까지)·투룡의 기 모으기(dragCast).
     그동안 자동 스킬(due)·그림자 숨기·기본 베기·축지법·다른 궁극기를 막는다. 대도의 무차별 난사는 묶이지 않는 궁극기라 넣지 않았다 */
  P._casting = function () { return !!(this.rift || this.dragCast || (this.A && this.D.time < this.A.lock)); };
  P._growStep = function (dt, G, near) {
    var self = this, D = this.D, T = D.time, h = this.hero, F = this.foes, tm = this.tm, l, k, i, ev;
    var due = function (key) { if (!self.sk[key]) return false; tm[key] = (tm[key] == null ? 0.6 : tm[key]) - dt * (self.D.time < self.buff.magic ? CFG.SHRINE.kinds.magic.cd : 1) * (key !== 'hasten' && self.D.time < self.hasteUntil && self._awk('hasten') ? SK.hasten.awkCd : 1); if (tm[key] > 0) return false;   /* 마력의 성소: 쿨타임이 빨리 돈다 */
      if (self._casting()) { tm[key] = 0; return false; }   // 궁극기 시전 중에는 다른 스킬이 나가지 않는다 — 준비된 채로 기다렸다가 끝나면 나간다 (378번)
      if (self.ult === key) { if (!self.fire[key]) { tm[key] = 0; return false; } self.fire[key] = false; }   // 궁극기 칸에 올린 스킬: 준비된 채로 누르기를 기다린다
      return true; };
    if (tm.blink > 0) tm.blink -= dt; if (tm.ult > 0) tm.ult -= dt; if (tm.ult2 > 0) tm.ult2 -= dt; this._dragonStep(dt);
    if (T < this.buff.regen && h.hp > 0 && h.hp < h.maxHp) this._heal(h.maxHp * CFG.SHRINE.kinds.regen.heal / CFG.SHRINE.sec * dt, true);   /* 회복의 성소 (579번) */
    var rgv0 = this._pv('regen'); if (rgv0 && h.hp > 0 && h.hp < h.maxHp) this._heal(h.maxHp * rgv0 * dt, true);   /* 해독: 초당 최대 체력의 v — 446번(사용자 "대도의 유지력", 안 B): 해독은 초당 0.5~2.5 고정이라 후반(체력 400대)에는 초당 0.6% 쯤으로 거의 의미가 없었다 → 성전사의 리제네레이션과 같은 0.4~1.2%. 숫자는 띄우지 않는다(늘 조금씩 오른다) */
    
    var HS = this._cdHS(), RC = 1 + this._pv('reach'), LS = 1 + this._pv('last');   // 패시브: 대기 배수 · 범위 배수 · 지속 배수
    var CD = function (key, lv) { return SK[key].cd(lv) * HS * (self.ult === key ? GROW.ultCd : 1); }, UP = function (key) { return self.ult === key ? GROW.ultPow : 1; };   // 궁극기 칸: 대기 −25%, 위력 ×1.5
    if (this.char === 'archer') this._arcStep(dt, due, HS);   /* 궁수 계열의 스킬 (464번) */
    if (this.hide && T >= this.stealthUntil) this.hide = null;   // 최대 시간이 지나면 저절로 풀린다 (계속 숨어서 버티지 못하게)
    // 시차를 두고 나가는 것들 (다팅 피버의 둘째·셋째 파, 연폭 함정)
    var Q0 = this.queue, keep = []; this.queue = []; Q0.forEach(function (qu) { if (T < qu.at) keep.push(qu); else qu.fn(); }); this.queue = keep.concat(this.queue);   // 실행 중에 새로 넣은 것(다팅 피버의 타격들)을 잃지 않게 — 전에는 filter 가 돌려준 새 배열로 덮어써서 사라졌다
    if (due('scatter')) { l = this.sk.scatter; ev = this._evo('scatter'); var SC = SK.scatter, sn = this._nearest(1, CFG.ATK.range, null)[0];   // 단도 흩뿌리기: 가장 가까운 적 쪽 부채꼴 안의 적에게 (먼 적일수록 약하게 — 단계가 오르면 같아진다)
      if (sn) { tm.scatter = CD('scatter', l); if (this._awk('scatter')) { var FG = SC.fog; this.zones = this.zones.filter(function (z) { return !z.fog; }); this.zones.push({ x: sn.x, y: sn.y, r: FG.r * RC, until: T + FG.dur, next: T, mul: FG.dmg * UP('scatter'), v: FG.v, t0: T, fog: true }); } var scat = function (sn) { var sa = Math.atan2(sn.y - h.y, sn.x - h.x), half = SC.ang(l) * 0.008727 * (ev ? SC.evoAng : 1), fr = SC.far(l), sd = SC.dmg(l), sides = [sa];   // 쓰로워 진화: 각도 × evoAng, 단검 +2 (처음엔 앞뒤 두 방향이었는데 사용자 "양쪽으로 쏴서 어색함, 한쪽 방향으로만" — 2026-11-20)
        sides.forEach(function (a0) { var m = SC.m(l) + (ev ? 2 : 0), vol = { hit: {}, left: SC.n(l) + (ev ? 4 : 0) }, fi;
          for (fi = 0; fi < m; fi++) { var ra = a0 - half + (fi + 0.5) * (2 * half / m), sh = self._dagger(null, sd, 0, 0, Math.cos(ra) * CFG.ATK.shot, Math.sin(ra) * CFG.ATK.shot); sh.vol = vol; sh.far = fr; sh.x0 = h.x; sh.y0 = h.y; sh.wk = Math.tan(half / m); sh.life = CFG.ATK.range / CFG.ATK.shot; }
          }); }; scat(sn); this._cloneDo(function () { var cn = this._nearest(1, CFG.ATK.range, null)[0]; if (cn) scat(cn); }); } else tm.scatter = 0.3; }   /* 부채꼴 모양(fans)은 그리지 않는다 — 날아가는 단검만 보인다 (2026-11-20 사용자 "부채꼴이 너무 드러나서 투사체만 보이게". 301번에서 넣은 펼쳐지는 부채꼴을 뺌) */
    if (due('fever')) { l = this.sk.fever; ev = this._evo('fever'); if (near || this._nearest(1, CFG.ATK.range * 1.3, null).length) { tm.fever = CD('fever', l);
        var cnt = SK.fever.n(l), frange = CFG.ATK.range * 1.4 * RC * (this._awk('fever') ? 1.3 : 1), waves = SK.fever.w(l) + (ev ? 1 : 0), mul = SK.fever.dmg(l) * (ev ? 1.3 : 1) * UP('fever'), fa = this._awk('fever'); if (fa) cnt += 4; this.feverT0 = T; this.feverUntil = T + (waves - 1) * 0.22 + 0.2;   // 그동안 도둑이 제자리에서 돌며 던진다 (update)
        for (k = 0; k < waves; k++) (function (wi) { self.queue.push({ at: T + wi * 0.22, fn: function () {   // 날아가는 단검은 보이지 않는다 (2026-11-19 사용자 요청 — 붉은보석처럼): 둘레의 적들이 거의 동시에 맞고, 맞는 자리의 섬광을 크게
              var tg = self._nearest(cnt, frange, null), hits = Math.min(cnt, tg.length * 2), a;   // 적이 단검 수보다 적으면 한 적에게 두 발까지
              for (a = 0; a < hits; a++) (function (u, k) { self.queue.push({ at: self.D.time + k * 0.014, fn: function () { if (u.state !== 'dead') self._hitFoe(u, self._base() * mul * self._onDagger(u), self.hero.act.arm, 1.7); } }); })(tg[a % tg.length], a);
              self.ringT = self.D.time; self.ringN = cnt; self.ringA = wi * 0.5 / cnt * 6.2832; D._play(self.hero.act.snd, 0.4);
              self._cloneDo(function (c) { var tg2 = self._nearest(cnt, frange, null), a2, ck = c.k; for (a2 = 0; a2 < Math.min(cnt, tg2.length * 2); a2++) (function (u, k2) { self.queue.push({ at: self.D.time + k2 * 0.014, fn: function () { if (u.state !== 'dead') self._hitFoe(u, self._base() * mul * ck * self._onDagger(u), self.hero.act.arm, 1.7); } }); })(tg2[a2 % tg2.length], a2); }); } }); })(k); } else tm.fever = 0.3; }
    // 트래퍼 주력: 독 묻힌 단도 · 폭발 단도 — 대기마다 가까운 적에게 그 단검을 던진다 (2026-11-19 사용자 "패시브가 아닌 쿨타임 존재" — 전에는 모든 단검이 맞을 때마다 터졌다)
    if (due('zrun')) { l = this.sk.zrun; var ZS = SK.zrun; if (!this.hide && !this.rift && !(T < this.feverUntil) && !this.waves.length && this._nearest(1, ZS.seek, null).length) { tm.zrun = CD('zrun', l); var zn = ZS.n(l), za0 = D.rng.next() * 6.2832; for (k = 0; k < zn; k++) { var zang = za0 + k / zn * 6.2832; this.blades.push({ x: h.x, y: h.y, vx: Math.cos(zang), vy: Math.sin(zang), ph: 'out', go: 0, left: ZS.hits(l), hit: {}, last: null, tgt: null, mul: ZS.dmg(l) * UP('zrun'), tr: [[h.x, h.y]], w: 0, t0: T }); } D._play(h.act.snd, 0.6); } else tm.zrun = 0.4; }
    for (k = this.blades.length - 1; k >= 0; k--) { var bl = this.blades[k], ZB = SK.zrun, bst = this.speed * (bl.ph === 'seek' ? ZB.stabK : ZB.spdK) * dt; if (T - bl.t0 > ZB.life && bl.ph !== 'fade') { bl.ph = 'fade'; bl.w = 0.18; } var pick = function (b) { var best = null, bs = 1e9; for (var q4 = 0; q4 < F.length; q4++) { var u4 = F[q4]; if (u4.state === 'dead' || u4.rush) continue; if (Math.hypot(u4.x - h.x, u4.y - h.y) > ZB.seek) continue; var taken = 0; for (var q5 = 0; q5 < self.blades.length; q5++) if (self.blades[q5] !== b && self.blades[q5].tgt === u4) taken = 1; var sc4 = D.rng.next() + taken * 2 + (b.hit[u4.uid] ? 4 : 0) + (u4 === b.last ? 8 : 0); if (sc4 < bs) { bs = sc4; best = u4; } } return best; };   // 환영검: 갈라져 나옴 → 꿰뚫음 → 더 나아감 → 잠깐 멈춤 → 다음 적
      if (bl.ph === 'out') { bl.x += bl.vx * bst; bl.y += bl.vy * bst; bl.go += bst; if (bl.go >= ZB.out) { bl.ph = 'wait'; bl.w = ZB.wait * 0.6; bl.tr.push([bl.x, bl.y]); } }
      else if (bl.ph === 'wait') { bl.w -= dt; if (!bl.tgt || bl.tgt.state === 'dead') bl.tgt = pick(bl); if (bl.tgt) { var tx4 = bl.tgt.x - bl.x, ty4 = bl.tgt.y - bl.y, tl4 = Math.hypot(tx4, ty4) || 1, kk = Math.min(1, dt * 14); bl.vx += (tx4 / tl4 - bl.vx) * kk; bl.vy += (ty4 / tl4 - bl.vy) * kk; var vl4 = Math.hypot(bl.vx, bl.vy) || 1; bl.vx /= vl4; bl.vy /= vl4; }   // 멈춘 동안 다음 적 쪽으로 날을 돌린다
        if (bl.w <= 0) { if (bl.left <= 0 || !bl.tgt) { bl.ph = 'fade'; bl.w = 0.18; } else { bl.ph = 'seek'; } } }
      else if (bl.ph === 'seek') { if (!bl.tgt || bl.tgt.state === 'dead') { bl.tgt = pick(bl); if (!bl.tgt) { bl.ph = 'fade'; bl.w = 0.18; continue; } }
        var sx4 = bl.tgt.x - bl.x, sy4 = bl.tgt.y - bl.y, sl4 = Math.hypot(sx4, sy4) || 1; bl.vx = sx4 / sl4; bl.vy = sy4 / sl4; bl.acc = (bl.acc || 0) + dt; bst *= Math.min(ZB.accMax, ZB.acc0 + Math.pow(bl.acc / ZB.accT, 2) * (ZB.accMax - ZB.acc0));   /* 584번(2026-12-04 사용자 "검의 가속을 좀 더 강하게"): 찌르러 갈 때 느리게 출발해(acc0 배) accT 초 만에 accMax 배까지 급가속 — 전에는 내내 같은 빠르기 */
        if (sl4 <= bst + 10) { bl.acc = 0; bl.x = bl.tgt.x; bl.y = bl.tgt.y; var zdm = this._base() * bl.mul; this._bladeHit(bl.tgt, zdm, ZB.flash);   /* 583번(2026-12-04 사용자 "환영검에 적이 찔릴 때 극적인 연출 — 마법궁수의 빅 스패로우 맞으면 나오는 그런 효과"): 빅 스패로우와 같은 큰 섬광(1.7배·조금 더 오래) */ if (ZB.leech && h.hp > 0) this._heal(zdm * ZB.leech); if (ZB.mark.dur > 0 && bl.tgt.state !== 'dead') bl.tgt.leechUntil = this.D.time + (bl.tgt.boss ? ZB.mark.bossDur : ZB.mark.dur);   /* 447번(2026-12-01 사용자 "몹에게는 3초, 보스는 그렇게 유지"): 일반 적 6 → 3초, 우두머리·중간 우두머리·보스전 보스는 6초 */   /* 흡혈 표식 (433번) */   /* 환영검의 피흡 */ bl.hit[bl.tgt.uid] = 1; if (!bl.tgt.boss && bl.tgt.state !== 'dead') { bl.tgt.x += bl.vx * ZB.push; bl.tgt.y += bl.vy * ZB.push; } bl.last = bl.tgt; bl.left--; bl.tgt = null; bl.ph = 'over'; bl.go = 0; bl.stop = ZB.stop;
          this.stabs.push({ x: bl.x, y: bl.y - 14, vx: bl.vx, vy: bl.vy, t0: T }); if (T - (this.snowT || -9) > 0.02) { this.snowT = T; this.bursts.push({ x: bl.x, y: bl.y - 14, t0: T, a: Math.atan2(bl.vy, bl.vx), k: 'p', life: 0.26, sc: 1.5 }); } }
        else { bl.x += bl.vx * bst; bl.y += bl.vy * bst; } }
      else if (bl.ph === 'over' && bl.stop > 0) { bl.stop -= dt; }   /* 박힌 채 잠깐 멈춤 */
      else if (bl.ph === 'over') { bl.x += bl.vx * bst; bl.y += bl.vy * bst; bl.go += bst; if (bl.go >= ZB.over) { bl.ph = 'wait'; bl.w = ZB.wait; bl.tr.push([bl.x, bl.y]); if (bl.tr.length > 4) bl.tr.shift(); } }
      else { bl.w -= dt; if (bl.w <= 0) this.blades.splice(k, 1); } }
    for (k = this.petals.length - 1; k >= 0; k--) { var pt2 = this.petals[k], ZK = SK.zrun, stp2 = ZK.speed * dt, px0 = pt2.x, py0 = pt2.y, pb = this._base() * pt2.mul * (pt2.back ? ZK.back : 1), tdx, tdy, td2;   // 설화난영참의 잔상: 뻗어 나갔다가(끝에서 눈꽃 섬광) 무사에게 돌아와 합쳐진다
      if (!pt2.back) { pt2.x += pt2.vx * stp2; pt2.y += pt2.vy * stp2; pt2.go += stp2; if (pt2.go >= pt2.max) { pt2.back = true; pt2.hit = {}; this.bursts.push({ x: pt2.x, y: pt2.y - 14, t0: T, a: D.rng.next() * 1.05, k: 'w', life: 0.4, r: 26 }); } }
      else { tdx = h.x - pt2.x; tdy = h.y - pt2.y; td2 = Math.hypot(tdx, tdy); if (td2 <= stp2 + 6) { this.petals.splice(k, 1); continue; } pt2.x += tdx / td2 * stp2; pt2.y += tdy / td2 * stp2; pt2.vx = tdx / td2; pt2.vy = tdy / td2; }
      var sx2 = pt2.x - px0, sy2 = pt2.y - py0, sl3 = sx2 * sx2 + sy2 * sy2 || 1;
      for (var fi2 = 0; fi2 < F.length; fi2++) { var fu2 = F[fi2]; if (fu2.state === 'dead' || pt2.hit[fu2.uid]) continue; var tt = Math.max(0, Math.min(1, ((fu2.x - px0) * sx2 + (fu2.y - py0) * sy2) / sl3)); if (Math.hypot(fu2.x - (px0 + sx2 * tt), fu2.y - (py0 + sy2 * tt)) > ZK.w) continue;
        pt2.hit[fu2.uid] = 1; this._bladeHit(fu2, pb); if (T - (this.snowT || -9) > 0.05) { this.snowT = T; this.bursts.push({ x: fu2.x, y: fu2.y - fu2.headY * 0.5, t0: T, a: D.rng.next() * 1.05, k: 'w', life: 0.3, r: 15 }); } } }
    if (due('bunch')) { l = this.sk.bunch; var BN = SK.bunch, cand = this._nearest(40, BN.range, null), bt = null, bc = -1;   // 폭탄 다발: 가까운 40기 중 둘레 60 안에 적이 가장 많은 놈을 겨눈다
      cand.forEach(function (u) { var c = 0; for (var ci = 0; ci < cand.length; ci++) if (Math.hypot(cand[ci].x - u.x, cand[ci].y - u.y) <= 60) c++; if (c > bc) { bc = c; bt = u; } });
      if (bt) { tm.bunch = CD('bunch', l); var bn = BN.n(l); for (k = 0; k < bn; k++) { var ba2 = k / bn * 6.2832 + D.rng.next() * 0.8, bd2 = k ? BN.spread * (0.45 + 0.55 * D.rng.next()) * RC : 0; this.lobs.push({ x0: h.x, y0: h.y - h.headY * 0.6, x1: bt.x + Math.cos(ba2) * bd2, y1: bt.y + Math.sin(ba2) * bd2 * 0.7, t0: T + k * 0.05, dur: BN.fly, r: BN.r(l), mul: BN.dmg(l) * UP('bunch') }); }
        D._faceVec(h, bt.x - h.x, bt.y - h.y, true); this.aimUntil = T + 0.3; D._play(h.act.snd, 0.4); } else tm.bunch = 0.4; }
    for (k = this.lobs.length - 1; k >= 0; k--) { var lb = this.lobs[k]; if (T >= lb.t0 + lb.dur) { this.lobs.splice(k, 1); this._blast(lb.x1, lb.y1, lb.r, lb.mul, 62); this.bursts.push({ x: lb.x1, y: lb.y1 - 6, t0: T, a: 0, k: 'b', life: 0.32, r: lb.r * RC }); this.bursts.push({ x: lb.x1, y: lb.y1 - 8, t0: T, a: D.rng.next() * 6.28, k: 'e', life: 0.42, r: lb.r * RC }); if (T - (this.bombSndT || -9) > 0.12) { this.bombSndT = T; D._play(5064, 0.22); } } }   // 떨어진 자리에서 터진다
    for (k = this.ants.length - 1; k >= 0; k--) { var an = this.ants[k], AU = ULT.trapper, av = an.u, gx2, gy2;   // 폭탄 개미: 겨눈 적(쓰러졌으면 가장 가까운 적, 없으면 나온 방향으로 곧게)에게 달려가 붙어 다니다 터진다
      if (an.tgt && an.tgt.state === 'dead') { an.tgt = null; var nb = 1e9; F.forEach(function (u) { if (u.state === 'dead' || u.rush) return; var d2 = Math.hypot(u.x - av.x, u.y - av.y); if (d2 < nb && d2 < 200) { nb = d2; an.tgt = u; } }); }
      if (an.tgt) { gx2 = an.tgt.x - av.x; gy2 = an.tgt.y - av.y; } else { gx2 = Math.cos(an.a) * 99; gy2 = Math.sin(an.a) * 99; }
      var gd2 = Math.hypot(gx2, gy2) || 1; if (gd2 > 12) { var st2 = Math.min(gd2 - 10, AU.speed * dt); av.x += gx2 / gd2 * st2; av.y += gy2 / gd2 * st2; av.state = 'move'; av.walkT += dt * 2; D._faceVec(av, gx2, gy2); } else av.state = 'idle';
      if (T >= an.at) { this.ants.splice(k, 1); var ar = AU.r * RC; this._blast(av.x, av.y, AU.r, AU.mul, SK.explo.boom); F.forEach(function (u) { if (u.state !== 'dead' && !u.boss && Math.hypot(u.x - av.x, u.y - av.y) <= ar) u.stunUntil = Math.max(u.stunUntil || 0, T + AU.stun); });
        this.bursts.push({ x: av.x, y: av.y - 6, t0: T, a: 0, k: 'b', life: 0.36, r: ar }); this.bursts.push({ x: av.x, y: av.y - 8, t0: T, a: D.rng.next() * 6.28, k: 'e', life: 0.45, r: ar }); if (T - (this.bombSndT || -9) > 0.1) { this.bombSndT = T; D._play(5064, 0.3); } } }
    ['toxdag', 'darkdag'].forEach(function (key) { if (!due(key)) return; var lv = self.sk[key], tg = self._nearest(SK[key].n(lv) + 4, CFG.ATK.range, null).filter(function (u) { return !((key === 'toxdag' ? u.toxUntil : u.darkUntil) > T); }).slice(0, SK[key].n(lv));   // 이미 표시가 붙은 적은 건너뛴다
      if (!tg.length) { tm[key] = 0.3; return; } tm[key] = CD(key, lv); tg.forEach(function (u) { var bs = self._dagger(u, SK[key].dmg(lv)); bs.spl = key; bs.arm = -2; bs.bv = CFG.ATK.shot * GROW.bomb.speed; bs.life = CFG.ATK.life / GROW.bomb.speed; });   /* 독 폭탄·암흑 폭탄: 폭탄처럼 느리게 날아간다 (이름·모양만 폭탄 — 한 적만 맞히는 것은 그대로. 2026-11-20 사용자 "독과 암흑을 독 폭탄, 암흑 폭탄으로") */ D._play(self.hero.act.snd, 0.35); });
    // 그림자 검술: 회오리 베기 · 그림자 돌진
    if (due('whirl')) { l = this.sk.whirl; var wr = SK.whirl.r * RC, wm = SK.whirl.dmg(l), wn = SK.whirl.w(l);
      if (this._nearest(1, wr, null).length) { tm.whirl = CD('whirl', l); this.feverT0 = T; this.feverUntil = T + wn * 0.13 + 0.05; if (this._awk('whirl')) { this.invUntil = Math.max(this.invUntil, this.feverUntil); h.glowT0 = T; h.glowUntil = this.feverUntil; }   /* 각성 칼날 장막 (568번) */   // 도는 자세는 다팅 피버의 것을 빌린다
        for (k = 0; k < wn; k++) this.queue.push({ at: T + k * 0.13, fn: function () { var hh = self.hero; self._ring(hh.x, hh.y, wr, wm); D._play(hh.act.snd, 0.35); } }); } else tm.whirl = 0.3; }
    if (this.gutsSv && (T >= this.gutsUntil || h.state === 'dead')) this._guts(false);
    if (due('guts')) { l = this.sk.guts; if (!this._has(SK.guts.form)) { this._need([SK.guts.form]); tm.guts = 0.3; } else if (!this.gutsSv && this._nearest(1, CFG.ATK.range, null).length) { tm.guts = CD('guts', l); this.gutsUntil = T + SK.guts.dur(l); this._guts(true); } else tm.guts = 0.3; }
    if (due('dash')) { l = this.sk.dash; var dd = SK.dash.dist(l), dm = SK.dash.dmg(l), dw = SK.dash.w, best = null, bc = 0, di, dc;
      for (di = 0; di < 16; di++) { var ca = Math.cos(di * 0.3927), sa = Math.sin(di * 0.3927); dc = 0; for (i = 0; i < F.length; i++) { var fu = F[i]; if (fu.state === 'dead') continue; var px = fu.x - h.x, py = fu.y - h.y, pt = px * ca + py * sa; if (pt >= 0 && pt <= dd && Math.abs(px * sa - py * ca) <= dw) dc++; } if (dc > bc) { bc = dc; best = [ca, sa]; } }
      if (best && bc >= 2) { tm.dash = CD('dash', l); var wv2 = function () { var hh = self.hero; self.waves.push({ x: hh.x, y: hh.y, vx: best[0], vy: best[1], go: 0, max: dd * RC, hit: {}, mul: dm * UP('dash'), t0: self.D.time }); D._faceVec(hh, best[0], best[1], true); hh.state = 'attack'; hh.at = 0; self.aimUntil = self.D.time + 0.3; D._play(hh.act.snd, 0.5); }; wv2(); if (this._awk('dash')) this.queue.push({ at: T + 0.28, fn: wv2 }); } else tm.dash = 0.4; }
    for (k = this.waves.length - 1; k >= 0; k--) { var wv3 = this.waves[k], WK = SK.dash, ws2 = WK.speed * dt, wx0 = wv3.x, wy0 = wv3.y, wb = this._base() * wv3.mul;   // 검기: 곧게 날아가며 길 위의 적을 한 번씩 벤다
      wv3.x += wv3.vx * ws2; wv3.y += wv3.vy * ws2; wv3.go += ws2;
      for (var wf = 0; wf < F.length; wf++) { var wu = F[wf]; if (wu.state === 'dead' || wv3.hit[wu.uid]) continue; var wt = Math.max(0, Math.min(1, ((wu.x - wx0) * wv3.vx + (wu.y - wy0) * wv3.vy) / ws2)); if (Math.hypot(wu.x - (wx0 + wv3.vx * ws2 * wt), wu.y - (wy0 + wv3.vy * ws2 * wt)) > (wv3.w || WK.w)) continue; wv3.hit[wu.uid] = 1; this._bladeHit(wu, wb); if (wv3.one) { wv3.go = wv3.max; break; } }
      if (wv3.go >= wv3.max) this.waves.splice(k, 1); }
    if (due('combo')) { l = this.sk.combo; var CB = SK.combo, ctg = this._nearest(CB.t(l), CFG.BLADE.melee * 1.5, null);   // 연속 베기 (388번): 가까운 적 t 명을 n 번씩
      if (ctg.length) { tm.combo = CD('combo', l); var cmul = CB.dmg(l) * UP('combo'), cn = CB.n(l); D._faceVec(h, ctg[0].x - h.x, ctg[0].y - h.y, true); h.state = 'attack'; h.at = 0; this.aimUntil = T + cn * 0.07 + 0.15;
        for (k = 0; k < cn; k++) (function (ki) { self.queue.push({ at: T + ki * 0.07, fn: function () { var hh = self.hero, TT = self.D.time, any = false;
          ctg.forEach(function (u, ui) { if (u.state === 'dead') return; any = true; self._bladeHit(u, self._base() * cmul); if (ui < 2) self.arcs.push({ x: hh.x, y: hh.y, a: Math.atan2(u.y - hh.y, u.x - hh.x), r: SK.slash.r(self.sk.slash || 1), full: false, t0: TT, ghost: ki % 2 === 1, tx: u.x + (ki % 2 ? 5 : -5), ty: u.y - u.headY * (0.35 + 0.1 * (ki % 3)) }); });
          if (any && ki % 2 === 0) D._play(hh.act.snd, 0.3); } }); })(k); }
      else tm.combo = 0.3; }
    if (due('after')) { l = this.sk.after; var AF = SK.after;   // 잔상 (388번): 선 자리에 분신 — dur 초 동안 gap 마다 둘레의 가장 가까운 적을 벤다
      if (this._nearest(1, 110, null).length) { tm.after = CD('after', l); var agx = h.x, agy = h.y, adur = AF.dur(l), amul = AF.p(l) * UP('after'), an = Math.max(1, Math.floor(adur / AF.gap));
        this.ghosts.push({ x: agx, y: agy, dir: h.dir, t0: T, until: T + adur + 0.15, stay: true });
        for (k = 0; k < an; k++) this.queue.push({ at: T + 0.25 + k * AF.gap, fn: function () { var best = null, bd = CFG.BLADE.melee + 8; self.foes.forEach(function (u) { if (u.state === 'dead') return; var d = Math.hypot(u.x - agx, u.y - agy); if (d < bd) { bd = d; best = u; } }); if (best) self._slash(agx, agy, Math.atan2(best.y - agy, best.x - agx), false, amul, true, true); } }); }
      else tm.after = 0.4; }
    if (due('lmark')) { l = this.sk.lmark; var LM = SK.lmark, lmt = null, lmb = -1;   // 랜드 마커 (448번): 보스 → 우두머리 → 체력 많은 적. 몇 자루든 한 적에게 던져 마커를 쌓는다
      for (k = 0; k < F.length; k++) { var lu = F[k]; if (lu.state === 'dead' || lu.rush || lu.x < -9000 || Math.hypot(lu.x - h.x, lu.y - h.y) > LM.range) continue; var lsc = (lu.bf ? 2e12 : lu.boss ? 1e12 : 0) + lu.life; if (lsc > lmb) { lmb = lsc; lmt = lu; } }
      if (lmt) { tm.lmark = CD('lmark', l); for (k = 0; k < LM.n(l); k++) (function (kk, tg) { self.queue.push({ at: T + kk * 0.14, fn: function () { if (tg.state === 'dead') return; var ls = self._dagger(tg, LM.hit * UP('lmark'), (kk % 2 ? 6 : -6), 0); ls.lm = true; ls.life = 1; D._play(self.hero.act.snd, 0.35); self._cloneDo(function () { var l2 = self._dagger(tg, LM.hit * UP('lmark'), 0, 0); l2.lm = true; l2.life = 1; }); } }); })(k, lmt); }
      else tm.lmark = 0.4; }
    if (this.lbombs.length) { var LMs = SK.lmark, lml = this.sk.lmark || 1; this.lbombs = this.lbombs.filter(function (b) { if (T < b.at) return true; var bu = b.u; self._blast(bu.x, bu.y, LMs.r, LMs.dmg(lml) * UP('lmark'), LMs.boom); D._play(5064, 0.35); return false; }); }
    // 덫 놓기
    ['mouse', 'booby', 'explo'].forEach(function (key) { if (!due(key)) return; var s = SK[key], lv = self.sk[key]; tm[key] = s.cd(lv) * HS;
      var mine = self.traps.filter(function (t) { return t.k === key; }); if (mine.length >= s.max + (self.cls === 'trapper' ? GROW.trapPlus : 0)) self.traps.splice(self.traps.indexOf(mine[0]), 1);
      self.traps.push({ k: key, x: h.x, y: h.y, t0: T }); });
    // 덫 밟기
    var TR = GROW.trapR * (this.cls === 'trapper' ? GROW.trapRx : 1) * RC;
    this.traps = this.traps.filter(function (t) { if (T - t.t0 < 0.5) return true;
      var cx = Math.floor(t.x / 32), cy = Math.floor(t.y / 32), a, b, j, hit = null;
      for (a = cx - 1; a <= cx + 1 && !hit; a++) for (b = cy - 1; b <= cy + 1 && !hit; b++) { var Lc = G[a + ',' + b]; if (Lc) for (j = 0; j < Lc.length; j++) if (Lc[j].state !== 'dead' && !Lc[j].rush && Math.hypot(Lc[j].x - t.x, Lc[j].y - t.y) <= TR) { hit = Lc[j]; break; } }
      if (!hit) return true; self._spring(t, hit); return false; });
    if (this.traps.length && this._awk('reach')) { var TU = SK.reach.tur, tl = this.traps.filter(function (t) { return (t.k === 'mouse' || t.k === 'explo') && T - t.t0 > 0.5; });   // 함정 포탑 (448번, 함정 개조 각성)
      tl.sort(function (a, b) { return Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y); });
      (TU.n > 0 ? tl.slice(0, TU.n) : tl).forEach(function (t) { if (T < (t.fireAt || 0)) return; var C = t.k === 'mouse' ? TU.harp : TU.can, tg = null, td = TU.range, j;
        for (j = 0; j < F.length; j++) { var fu = F[j]; if (fu.state === 'dead' || fu.rush || fu.x < -9000) continue; var fd = Math.hypot(fu.x - t.x, fu.y - t.y); if (fd > TU.range) continue; if (fu.bf) { tg = fu; break; } if (fd < td) { td = fd; tg = fu; } }
        if (!tg) { t.fireAt = T + 0.3; return; } t.fireAt = T + C.sec; t.shot = (t.shot || 0) + 1; if (t.shot >= C.ammo) t.spent = T + 0.35;
        if (t.k === 'mouse') { var hs = self._dagger(tg, C.dmg, 0, 0); hs.x = t.x; hs.y = t.y - 10; hs.arm = C.arm; hs.harp = true; hs.dg = false; hs.bv = C.spd; hs.life = 1.2; hs.slw = C.slow; }
        else self.lobs.push({ x0: t.x, y0: t.y - 10, x1: tg.x, y1: tg.y - (tg.headY || 40) * 0.4, t0: T, dur: Math.max(0.12, Math.hypot(tg.x - t.x, tg.y - t.y) / C.spd), r: C.r, mul: C.dmg, ball: true, flat: true }); }); }   /* 대포알은 곧게 날아간다 (사용자 "포물선으로 날아가지 말고 직선으로") */
    if (this.traps.length) this.traps = this.traps.filter(function (t) { if (!t.spent || T < t.spent) return true; self._fx(t.x, t.y - 4, SK.mouse.boom); return false; });   // 탄을 다 쏜 함정: 마지막 탄이 떠난 뒤 작게 터지며 사라진다
    if (due('simul')) { l = this.sk.simul; if (this.traps.length) { tm.simul = CD('simul', l); var reps = this.cls === 'trapper' ? 2 : 1, sup = UP('simul'); this.traps.forEach(function (t, j) { for (k = 0; k < reps; k++) (function (kk) { self.queue.push({ at: T + j * 0.05 + kk * 0.3, fn: function () { self._blast(t.x, t.y, SK.simul.r, SK.simul.dmg(l) * sup, SK.simul.boom); } }); })(k); }); this.traps = []; D._play(5064, 0.6); } else tm.simul = 0.5; }
    if (due('gas')) { l = this.sk.gas; ev = this._evo('gas'); var gt = this._nearest(1, CFG.ATK.range * 1.2, null)[0]; if (gt) { tm.gas = CD('gas', l); this.zones.push({ x: gt.x, y: gt.y, r: SK.gas.r * (ev ? 1.5 : 1) * RC, until: T + (ev ? 6 : SK.gas.dur) * LS, next: T, mul: SK.gas.dmg(l) * UP('gas'), v: ev ? 0.16 : SK.gas.v, t0: T, follow: this._awk('gas') }); D._play(5092, 0.5); } else tm.gas = 0.4; }
    this.zones = this.zones.filter(function (z) { if (T >= z.until) return false; if (z.follow) { z.x += (h.x - z.x) * Math.min(1, dt * 4); z.y += (h.y - z.y) * Math.min(1, dt * 4); }   // 역병 지대(각성): 도둑을 따라온다
      if (T >= z.next) { z.next = T + 0.5; var b = self._base() * z.mul * 0.5; for (var j = 0; j < F.length; j++) { var u = F[j]; if (u.state !== 'dead' && Math.hypot(u.x - z.x, u.y - z.y) <= z.r) { u.vulnUntil = T + 1; u.vuln = Math.max(u.vuln || 0, z.v); if (z.slow) u.slowUntil = T + 1; self.dotHit = true; self._hitFoe(u, b, -1); self.dotHit = false; } } } return true; });
    if (due('mimic')) { l = this.sk.mimic; if (near || this._nearest(1, CFG.ATK.range * 1.5, null).length) { tm.mimic = CD('mimic', l); var MM = SK.mimic, mn = this._awk('mimic') ? 2 : 1; this.clones = []; for (k = 0; k < mn; k++) this.clones.push({ x: h.x, y: h.y, side: mn === 1 ? -1 : k ? 1 : -1, t0: T, until: T + MM.dur(l) * (1 + this._pv('last')), k: MM.k(l) * UP('mimic') }); this.bursts.push({ x: h.x, y: h.y - h.headY * 0.5, t0: T, a: 0, k: 'e', life: 0.4, r: 30, c: '120,170,255' }); D._play(5073, 0.35); } else tm.mimic = 0.4; }
    if (this.clones && this.clones.length) { this.clones = this.clones.filter(function (c) { return T < c.until; }); for (k = 0; k < this.clones.length; k++) { var cc = this.clones[k], cgx = h.x + cc.side * 44, cgy = h.y + 14, cq = Math.min(1, dt * 5); cc.x += (cgx - cc.x) * cq; cc.y += (cgy - cc.y) * cq; } }   /* 분신은 도둑의 옆·조금 뒤를 따라온다 */
    if (due('hasten')) { l = this.sk.hasten; tm.hasten = CD('hasten', l); this.hasteUntil = T + SK.hasten.dur(l); this.hasteV = SK.hasten.v(l) * UP('hasten'); this._text(h.x, h.y - h.headY - 22, '헤이스트', '#9fe0ff'); D._play(SK.hasten.snd, 0.5); }
    if (due('surprise')) { l = this.sk.surprise; ev = this._evo('surprise'); var sr = SK.surprise.range * (ev ? 1.4 : 1), cand = F.filter(function (u) { return u.state !== 'dead' && Math.hypot(u.x - h.x, u.y - h.y) <= sr; }).sort(function (a, b) { return b.life - a.life; }).slice(0, this._awk('surprise') ? 3 : 1);
      if (cand.length) { tm.surprise = CD('surprise', l); D._play(h.act.snd, 0.6); var sdm = this._base() * SK.surprise.dmg(l) * UP('surprise');
        cand.forEach(function (best, bi) { self._fx(best.x, best.y - best.headY * 0.5, SK.surprise.fx); if (!bi) self._text(best.x, best.y - best.headY - 16, self._name('surprise'), '#c9a8ff');
          if (ev) for (var si = 0; si < F.length; si++) if (F[si].state !== 'dead' && Math.hypot(F[si].x - best.x, F[si].y - best.y) <= 55 * RC) F[si].stunUntil = T + 2;
          self._hitFoe(best, sdm, -1); }); } else tm.surprise = 0.4; }
    if (due('shadow') && !this._nearest(1, 260, null).length) tm.shadow = 0.5;   // 둘레에 누를 적이 없으면 미룬다 (숨으면 적을 눌러야 풀린다)
    else if (tm.shadow <= 0 && this.sk.shadow && !this._casting()) { l = this.sk.shadow; tm.shadow = CD('shadow', l); this.hideK = (this.hideK || 0) + 1; this.hideX = h.x; this.hideY = h.y; this.stealthUntil = T + SK.shadow.dur(l) * LS; this.hide = { t0: T }; this._text(h.x, h.y - h.headY - 22, this._name('shadow'), '#c9a8ff'); D._play(5011, 0.5); }
    // 치명타 확률: 기본 + 그림자 숨기(숨은 동안) + 더블 드로잉(대도의 길)
    this.crit = Math.min(GROW.critMax, CFG.CRIT.p + (this.char === 'archer' ? AR.crit : 0) + this._mv('crit') + (this.cls === 'marcher' && this.sk.heye ? SK.heye.crit(this.sk.heye) : 0) + (this.sk.bmast && this.cls !== 'lancer' ? SK.bmast.crit(this.sk.bmast) : 0) +(T < this.stealthUntil ? SK.shadow.crit(this.sk.shadow || 1) : 0) + (this.sk.double && this._evo('double') ? SK.double.evo.crit(this.sk.double) : 0) + (this.cls === 'shadow' && this.sk.haste ? SK.haste.evo.crit(this.sk.haste) : 0)); /* 679번(2026-12-05 사용자 "무사 스킬 검의 숙련에 치명타 확률을 붙이고 기본 수직 베기에서는 빼 줘"): 수직 베기의 치명타 +0~16%(316번) → 검의 숙련 +4~20% */ this.crit2 = CFG.CRIT.p2 + (this.char === 'archer' ? AR.crit2 : 0) + (this.sk.bmast && this.cls !== 'lancer' ? SK.bmast.crit2(this.sk.bmast) : 0) + (this.sk.double && this._evo('double') ? SK.double.evo.crit2(this.sk.double) : 0);
    // 경험치 보석: 범위 안이면 끌려온다
    var pr = GROW.pickup * ((l = this._lvOf('pick')) ? SK.pick.v(l) : 1);
    this.gems = this.gems.filter(function (g) { var dx = h.x - g.x, dy = h.y - 12 - g.y, d = Math.hypot(dx, dy) || 1; if (g.pull || d <= pr) { g.pull = true; var st = GROW.gemSpeed * dt; if (d <= st + 8) { self._gain(g.v); return false; } g.x += dx / d * st; g.y += dy / d * st; } return true; });
    // 필드 아이템: 닿으면 바로 쓴다 — 고기(체력 30%) · 자석(화면의 경험치 전부) · 폭탄(둘레의 적 모두에게 큰 피해)
    var IT = GROW.item, I0 = this.items; this.items = []; I0 = I0.filter(function (it) {   /* 줍는 동안 생긴 아이템(폭탄에 쓰러진 적의 드롭 — 우두머리 상자 포함)은 새 배열에 쌓였다가 아래에서 합친다. 전에는 걸러 낸 배열로 덮어써 사라졌다 */ if (T - it.t0 > IT.life && it.k !== 'chest') return false; if (Math.hypot(h.x - it.x, h.y - 10 - it.y) > IT.pick * ((self._lvOf('pick') ? SK.pick.v(self._lvOf('pick')) : 1))) return true;   /* 소매치기: 아이템 줍는 범위도 */
      if (it.k === 'meat') { self._heal(Math.round(h.maxHp * IT.heal)); self.healT = -9; }   /* 446번: 숫자는 _heal 이 띄운다 (먹자마자 보이게 기다림 없이) */
      else if (it.k === 'chest') self._chest();
      else if (it.k === 'magnet') { self.gems.forEach(function (g) { g.pull = true; }); self._text(h.x, h.y - h.headY - 16, '경험치 흡수', '#7fe0ff'); }
      else { var bb = self._base() * IT.bombMul; F.forEach(function (u) { if (u.state !== 'dead' && Math.hypot(u.x - h.x, u.y - h.y) <= IT.bombR) self._hitFoe(u, bb, -1); }); self.flashT = T; self._fx(h.x, h.y - 10, SK.explo.boom); D._play(5064, 0.8); self._text(h.x, h.y - h.headY - 16, '폭탄!', '#ffb86a'); }
      if (D._raceSnd) D._raceSnd('click'); return false; }); this.items = I0.concat(this.items);
    if (this.devCardGo && !(this.pend > 0)) this.devCardGo = false;
    if (!this.noCards && ((this.pend > 0 && !(this.devSkEd && !this.autoOn && !this.devCardGo)) || (this.lv >= GROW.classLv && !this.cls)) && !this.cards) {   /* 641번(사용자 "게임하면서 평소처럼 레벨이 오를 때의 카드도 그대로 뜨는 건 의도한 게 아냐 — 남은 카드 수를 콘솔에서 보여 주고, 0 이 되면 카드 모달도 사라지게"): DEV 스킬 판을 만진 뒤에는 스킬 카드가 저절로 안 뜨고 쌓이기만 — 패널의 [카드 받기]로 연다. 자동 사냥 중에는 평소처럼 */   /* 전직 카드는 전직 레벨(456번: 7 → 10, 470번: 8)에 나온다 — 고르고 나면 스킬 카드는 다음 짝수 레벨에 */ this.cards = this._roll(); this.cardT = 0; this.stick = null; this.keys = {}; }
  };
  /* 궁극기 발동 (궁극기 칸을 누르거나 E 키) */
  P._zStep = function (dt) {   // Z 가르기(어쌔신 검술): Z 자 길을 따라 달리며 길 위의 적을 한 번씩 벤다
    var D = this.D, T = D.time, h = this.hero, F = this.foes, U = SK.zrun, Z = this.zrun, left = U.speed * dt, base = this._base() * Z.mul, i, dx = 1, dy = 0;
    while (left > 0 && Z.i < Z.pts.length) { var p = Z.pts[Z.i]; dx = p[0] - h.x; dy = p[1] - h.y; var d = Math.hypot(dx, dy); if (d < 0.5) { Z.i++; this.slashes.push({ x0: Z.sx, y0: Z.sy - h.headY * 0.5, x1: h.x, y1: h.y - h.headY * 0.5, t0: T }); Z.sx = h.x; Z.sy = h.y; continue; }
      var st = Math.min(d, left, 18); h.x += dx / d * st; h.y += dy / d * st; left -= st; Z.acc += st; if (Z.acc >= 70) { Z.acc = 0; this.slashes.push({ x0: Z.sx, y0: Z.sy - h.headY * 0.5, x1: h.x, y1: h.y - h.headY * 0.5, t0: T }); Z.sx = h.x; Z.sy = h.y; }
      for (i = 0; i < F.length; i++) { var u = F[i]; if (u.state === 'dead' || Z.hit[u.uid] || Math.hypot(u.x - h.x, u.y - h.y) > U.w) continue; Z.hit[u.uid] = 1;
        this._hitFoe(u, base, h.act.arm, 1.5); if (T - (this.zSndT || -9) > 0.07) { this.zSndT = T; D._play(h.act.snd, 0.45); } } }
    D._faceVec(h, dx, dy, true); var ZA = h.t.anim.atk; h.state = 'attack'; h.at = ZA && ZA.hit != null ? ZA.hit : 4; this.aimUntil = T + 0.1;
    if (Z.i >= Z.pts.length) { this.zrun = null; this.invUntil = T + 0.5; h.state = 'idle'; }
  };
  /* 회복 물약의 그림 (443번, 2026-11-27 사용자 "회복 물약을 좀 더 입체감 있게 표현 — 붉은 유리 구슬 물약 참고"): 납작한 원판 + 십자 → 떠 있는 붉은 유리 구슬.
     바닥의 붉은 빛(구슬이 땅을 물들인다) · 그림자 · 구슬(왼쪽 위에서 빛을 받는 붉은 액체, 가장자리는 어둡게) · 유리 테두리 · 왼쪽 위의 흰 반사광 · 오른쪽 아래의 얇은 반사 띠 · 숨 쉬듯 커졌다 줄어드는 빛무리 */
  P._drawOrb = function (x, gy, y, T) {
    var ctx = this.D.ctx, r = 9, pu = 0.5 + 0.5 * Math.sin(T * 4 + x), g; var OS = 0.75; ctx.save(); ctx.translate(x, gy); ctx.scale(OS, OS); ctx.translate(-x, -gy);   /* 크기: 사용자 "크기를 좀 더 줄여 줘" — 통째로 0.75 배 (구슬 지름 18 → 13.5) */
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.save(); ctx.translate(x, gy + 2); ctx.scale(1, 0.45); g = ctx.createRadialGradient(0, 0, 2, 0, 0, 26); g.addColorStop(0, 'rgba(60,255,90,' + (0.4 + 0.15 * pu).toFixed(3) + ')'); g.addColorStop(1, 'rgba(0,255,60,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 26, 0, 6.2832); ctx.fill(); ctx.restore();   /* 바닥에 번진 붉은 빛 */
    g = ctx.createRadialGradient(x, y, r * 0.6, x, y, r + 9 + 2 * pu); g.addColorStop(0, 'rgba(70,255,100,.45)'); g.addColorStop(1, 'rgba(0,255,60,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r + 11, 0, 6.2832); ctx.fill(); ctx.restore();   /* 빛무리 */
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.ellipse(x, gy + 2, 7, 2.6, 0, 0, 6.2832); ctx.fill();
    g = ctx.createRadialGradient(x - 3, y - 3.5, 0.5, x, y, r); g.addColorStop(0, '#c8ffb0'); g.addColorStop(0.3, '#4fd84a'); g.addColorStop(0.72, '#168a26'); g.addColorStop(1, '#04300e'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();   /* 구슬 */
    ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(225,255,220,.8)'; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.stroke();   /* 유리 테두리 */
    ctx.strokeStyle = 'rgba(180,255,170,.55)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(x, y, r - 2.4, 0.35, 1.35); ctx.stroke();   /* 오른쪽 아래 반사 띠 */
    ctx.fillStyle = 'rgba(4,40,10,.55)'; ctx.fillRect(x - 2.2, y - 5.2, 4.4, 11.4); ctx.fillRect(x - 5.7, y - 1.7, 11.4, 4.4); ctx.fillStyle = 'rgba(240,255,235,.95)'; ctx.fillRect(x - 1.3, y - 4.5, 2.6, 10); ctx.fillRect(x - 5, y - 0.8, 10, 2.6);   /* 회복의 십자 (사용자 "십자가 표시도 그냥 해 줘") — 구슬 안에 흰 십자, 어두운 테 */
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.save(); ctx.translate(x - 3.4, y - 3.8); ctx.rotate(-0.7); ctx.beginPath(); ctx.ellipse(0, 0, 2.6, 1.4, 0, 0, 6.2832); ctx.fill(); ctx.restore(); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(x - 0.6, y - 6, 0.9, 0, 6.2832); ctx.fill();   /* 흰 반사광 */ ctx.restore();
  };
  P._ult2Aim = function () {   /* 둘째 궁극기 칸을 눌렀다: 조준 상태로 (한 번 더 누르면 가장 가까운 적 쪽으로 바로 — 키보드용) */
    var U = this.cls && ULT2[this.cls]; if (!U || this.tm.ult2 > 0 || this.over || this.cards || this.info || this.rift || this.dragCast) return;
    if (this.aim2) { this.aim2 = 0; this._ult2Fire(); return; } this.aim2 = 1; this.aimDir = -1; this.aimPt = null; this.stick = null; this.keys = {};   /* 방향을 찍을 때까지 멈춘다 — 시간 제한 없음 (알림은 어두워진 화면 위에 계속 떠 있다) */
  };
  /* 투룡 조준 (431번, 2026-11-27 사용자 "투룡 스킬이 터치가 불분명해서 — 투룡 클릭 시 뻗어 나갈 수 있는 방향을 가이드 방향으로 주고, 그 방향을 터치하면 하이라이트 되고, 뗐을 시 스킬이 나가도록. 지금은 터치 한 번에 나가서 이상한 방향으로 자꾸 감"):
     조준에 들어가면 주인공 둘레에 여덟 방향 화살표. 화면을 누르면 주인공에서 손가락 쪽에 가장 가까운 화살표가 밝아지고(누른 채 움직이면 따라 바뀐다) 그 방향으로 용이 갈 길이 띠로 보인다. **손을 떼면** 그 방향으로 나간다. 주인공 가까이(dead 안)에서 떼면 아무 일도 없다(계속 조준).
     전에는 누르는 순간 '화면 한가운데 → 누른 곳' 방향으로 나갔다 — 주인공이 화면 가운데에 있지 않은 보스전(카메라가 멈춰 있다)에서는 엉뚱한 방향이 됐다. 이제 주인공의 실제 화면 자리에서 잰다(_heroScr) */
  var AIM = { ring: 58, dead: 30, n: 8 };
  P._heroScr = function () { var D = this.D, Z = CFG.ZOOM, h = this.hero; return [D.W / 2 + (h.x - this.cam.x) * Z, D.H * CFG.HERO_Y + (h.y - this.cam.y) * Z]; };
  P._aimSet = function (x, y) { var c = this._heroScr(), dx = x - c[0], dy = y - c[1]; this.aimDir = Math.hypot(dx, dy) < AIM.dead ? -1 : ((Math.round(Math.atan2(dy, dx) / (6.2832 / AIM.n)) % AIM.n) + AIM.n) % AIM.n; };
  /* 그림은 가늘게 (사용자 "화살표나 이런 UI 가 너무 투박해서 분위기를 해침"): 굵은 화살표 대신 주인공 둘레의 가는 고리에 불씨 여덟 점. 고른 쪽은 불씨가 밝아지고 그 방향으로 끝이 흐려지는 빛줄기 한 가닥(더하기 합성 — 땅 그림을 덮지 않는다) */
  P._drawAim = function () {
    var D = this.D, ctx = D.ctx, c = this._heroScr(), T = D.time, U = ULT2[this.cls], sel = this.aimDir, i, k, pu = 0.5 + 0.5 * Math.sin(T * 5), R = AIM.ring, st = 6.2832 / AIM.n;
    ctx.save(); ctx.translate(c[0], c[1]); ctx.scale(1, 0.62); ctx.translate(-c[0], -c[1]);   /* 땅에 누운 고리: 세로로 눌러 그린다 (방향 판정은 화면 그대로) */
    ctx.strokeStyle = 'rgba(255,170,100,.28)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(c[0], c[1], R, 0, 6.2832); ctx.stroke(); ctx.restore();
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    if (sel >= 0 && U) { var sa = sel * st, len = U.range * CFG.ZOOM, hw = U.half * CFG.ZOOM, ws = [1, 0.55, 0.22, 0.05], as = [0.1, 0.12, 0.18, 0.7];
      ctx.save(); ctx.translate(c[0], c[1]); ctx.rotate(sa);
      for (k = 0; k < ws.length; k++) { var g = ctx.createLinearGradient(20, 0, len, 0); g.addColorStop(0, 'rgba(255,140,60,0)'); g.addColorStop(0.12, 'rgba(255,' + (140 + k * 30) + ',' + (60 + k * 40) + ',' + as[k] + ')'); g.addColorStop(1, 'rgba(255,120,50,0)'); ctx.fillStyle = g; var w0 = hw * ws[k]; ctx.beginPath(); ctx.moveTo(20, 0); ctx.quadraticCurveTo(len * 0.2, -w0, len * 0.5, -w0); ctx.lineTo(len, -w0 * 0.6); ctx.lineTo(len, w0 * 0.6); ctx.lineTo(len * 0.5, w0); ctx.quadraticCurveTo(len * 0.2, w0, 20, 0); ctx.fill(); }
      ctx.restore(); }
    for (i = 0; i < AIM.n; i++) { var an = i * st, on = i === sel, px = c[0] + Math.cos(an) * R, py = c[1] + Math.sin(an) * R * 0.62, r = on ? 9 : 4.5, rg = ctx.createRadialGradient(px, py, 0, px, py, r);
      rg.addColorStop(0, on ? 'rgba(255,245,200,1)' : 'rgba(255,190,120,' + (0.55 + 0.25 * pu).toFixed(3) + ')'); rg.addColorStop(0.4, on ? 'rgba(255,170,70,.7)' : 'rgba(255,130,60,.3)'); rg.addColorStop(1, 'rgba(255,100,40,0)'); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(px, py, r, 0, 6.2832); ctx.fill(); }
    ctx.restore();
  };
  P._ult2Fire = function (ax, ay) {   /* 둘째 궁극기 (ULT2) — 투룡: 기 모으기부터. ax·ay = 쏠 방향(없으면 가장 가까운 적 쪽) */
    var D = this.D, T = D.time, h = this.hero, U = this.cls && ULT2[this.cls]; if (!U || this.tm.ult2 > 0 || this.over || this.cards || this.info || this.rift || this.dragCast) return;
    var al = Math.hypot(ax || 0, ay || 0), a = al > 4 ? [ax / al, ay / al] : this._dragonAim(); this.tm.ult2 = U.cd * this._cdHS(); this._text(h.x, h.y - h.headY - 24, U.name, '#ff9a6a'); D._play(5092, 0.5);
    this.dragCast = { t0: T, at: T + U.charge, dx: a[0], dy: a[1] }; D._faceVec(h, a[0], a[1], true); h.state = 'attack'; h.at = U.pose[0]; this.aimUntil = T + U.charge + 0.5; this.invUntil = Math.max(this.invUntil, T + U.charge + 0.6); this.stick = null;
  };
  P._dragonAim = function () { var h = this.hero, U = ULT2.shadow, nr = this._nearest(1, U.seek, null)[0], dx, dy; if (nr) { dx = nr.x - h.x; dy = nr.y - h.y; } else if (this.lastV) { dx = this.lastV[0]; dy = this.lastV[1]; } else { dx = 0; dy = 1; } var dl = Math.hypot(dx, dy) || 1; return [dx / dl, dy / dl]; };
  P._dragonLaunch = function (dx, dy) {   /* 베는 순간: 용이 나간다 (방향은 조준한 그대로) */
    var D = this.D, T = D.time, h = this.hero, U = ULT2.shadow;
    var du = new MWE.Unit(D.types[U.unit], D.types[U.unit].fac, h.x, h.y); du.state = 'move'; du.walkT = 0; D._faceVec(du, dx, dy, true);
    this.dragon = { u: du, x0: h.x, y0: h.y, x: h.x, y: h.y, dx: dx, dy: dy, go: 0, step: 0, hit: {}, t0: T }; this.dragLine = { x0: h.x, y0: h.y, dx: dx, dy: dy, len: 0, until: T + U.range / U.speed + U.fireSec, next: T + U.fireTick };
    D._faceVec(h, dx, dy, true); h.state = 'attack'; h.at = U.pose[1]; this.aimUntil = T + 0.5; this.dragSlash = { t0: T, a: Math.atan2(dy, dx), x: h.x, y: h.y }; this.flashT = T - 0.18; D._play(5064, 0.7);
  };
  P._dragonStep = function (dt) {
    var U = ULT2.shadow, D = this.D, T = D.time, F = this.foes, DC = this.dragCast, i, f, rx, ry, al, pp, w;
    if (DC) { var hh = this.hero; if (hh.state === 'dead' || this.over) this.dragCast = null; else if (T >= DC.at) { this.dragCast = null; this._dragonLaunch(DC.dx, DC.dy); } else { hh.state = 'attack'; hh.at = U.pose[0]; } }   /* 기 모으는 동안: 칼을 치켜든 자세로 멈춰 있다 */
    var DG = this.dragon, DL = this.dragLine;
    if (DG) { var st = U.speed * dt; DG.go += st; DG.x += DG.dx * st; DG.y += DG.dy * st; DG.u.x = DG.x; DG.u.y = DG.y; DG.u.walkT += dt; if (DL) DL.len = DG.go;
      var kf = D.types[U.floorUnit], dmg = Math.max(this._base() * U.mul, kf ? kf.hp * CFG.FOE.hp * this._hpK() * U.floor : 0);
      for (i = 0; i < F.length; i++) { f = F[i]; if (f.state === 'dead' || DG.hit[f.uid]) continue; rx = f.x - DG.x0; ry = f.y - DG.y0; al = rx * DG.dx + ry * DG.dy; pp = Math.abs(rx * DG.dy - ry * DG.dx); if (al < -16 || al > DG.go + 20 || pp > U.half) continue;
        DG.hit[f.uid] = 1; f.bleedUntil = Math.max(f.bleedUntil || 0, T + 3); f.bleed = Math.max(f.bleed || 0, this._base() * U.burn, (f.life0 || 0) * U.burnPct / 3); f.burnUntil = T + 3; this._hitFoe(f, dmg, -1); }
      while (DG.step <= DG.go) { for (w = -1; w <= 1; w++) { var off = w * U.half * 0.62 + (D.rng.next() - 0.5) * 20, px = DG.x0 + DG.dx * DG.step - DG.dy * off + (D.rng.next() - 0.5) * 14, py = DG.y0 + DG.dy * DG.step + DG.dx * off + (D.rng.next() - 0.5) * 10;   /* 폭 가득: 가운데와 양옆 */
          var sn = Math.round(DG.step / U.step); if (w === 0 ? sn % 2 === 0 : sn % 4 === (w > 0 ? 1 : 3)) { this._fx(px, py - 6, SK.explo.boom); var se = this.effects[this.effects.length - 1]; if (se) { se.sc = w ? 0.36 : 0.46; se.al = 0.7; } }   /* 폭발은 띄엄띄엄 — 다 터뜨리면 화면이 하얗게 덮인다 */
          this.fires.push({ x: px, y: py, t0: T, until: T + U.fireSec * (0.8 + 0.4 * D.rng.next()), ph: D.rng.next() * 9 }); }
        DG.step += U.step; if (T - (this.dragSndT || -9) > 0.22) { this.dragSndT = T; D._play(5012, 0.4); } }
      if (DG.go >= U.range) this.dragon = null; }
    if (DL) { if (T >= DL.until) this.dragLine = null; else if (T >= DL.next) { DL.next = T + U.fireTick; var fd = this._base() * U.fireMul;   /* 남은 불길: 그 위의 적이 탄다 */
        for (i = 0; i < F.length; i++) { f = F[i]; if (f.state === 'dead') continue; rx = f.x - DL.x0; ry = f.y - DL.y0; al = rx * DL.dx + ry * DL.dy; pp = Math.abs(rx * DL.dy - ry * DL.dx); if (al >= -10 && al <= DL.len + 10 && pp <= U.half) this._hitFoe(f, fd, -1); } } }
    if (this.fires.length) this.fires = this.fires.filter(function (q5) { return T < q5.until; });
  };
  P._ultFire = function () {
    var self = this, D = this.D, T = D.time, h = this.hero, F = this.foes, U = ULT[this.cls], k; if (!U || this.tm.ult > 0 || this.over || this.cards || this.info || this._casting()) return;   /* 투룡의 기를 모으는 중에 첫째 궁극기를 겹쳐 쓰지 못한다 (378번) */
    this.tm.ult = ULT.cd * this._cdHS(); if (this.bossF) this._bossClear();   /* 보스전: 궁극기는 화면의 탄을 지운다 */ this._text(h.x, h.y - h.headY - 24, U.name, CLS[this.cls].col); this.flashT = T - 0.18; D._play(5064, 0.7);
    if (CLS[this.cls].of === 'archer') { this._arcUlt(); return; }   /* 화염 폭우 · 가디언 포스트 (464번) */
    if (this.cls === 'venom') {   // 크레이지 샷: 도둑이 몸이 흐려질 만큼 빠르게 던진다 — 화면의 적을 섞은 차례대로, 적이 없으면 아무 쪽으로나 (끝날 때까지 쉬지 않는다)
      var sec = U.secOf(this.lv), G0 = T + U.charge, CZ = this.crazy = { t0: T, go: G0, until: G0 + sec, bag: [], imgs: [], a: 0, hits: [] }; this.invUntil = Math.max(this.invUntil, G0 + sec + U.tail + 0.3);   // 쓰는 동안 무적 (343번, 사용자 "궁극기 쓸 때는 무적" — 천지파열무와 같은 방식)
      /* 445번(2026-12-01 사용자 "대도의 궁극기: 적들이 멈추는데 멈추지 말고 그대로 진행, 대신 회피율 100%"): 343번의 '모든 적 정지'(freezeUntil)를 뺐다 — 적은 그대로 움직이고, 도둑은 쓰는 동안(invUntil) 모든 공격을 회피한다(_hitHero 가 '회피'를 띄운다). 피해는 여전히 끝난 뒤 한꺼번에 */
      this.queue.push({ at: G0 + sec + U.tail, fn: function () { if (self.over) return; var TT = self.D.time, hh = self.hero; self.flashT = TT; D._play(5064, 0.7);   // 끝: 그동안 맞은 만큼이 한꺼번에 — 적마다 맞은 횟수대로 숫자가 빠르게 쌓인다
        var czN = 0; CZ.hits.forEach(function (e) { czN += e.n; }); var czHeal = Math.min(U.leech.cap, czN * U.leech.per) * hh.maxHp; if (czHeal > 0) self.queue.push({ at: TT + 0.5, fn: function () { if (!self.over) { self._heal(czHeal); self.healT = -9; } } });   /* 난사 흡혈 (446번, 사용자 "대도의 유지력", 안 A): 맞힌 단검 한 자루마다 최대 체력의 per, 합쳐 cap 까지 — 몰아친 피해가 다 들어간 뒤 한 번에. 피해량이 아니라 자루 수로 세는 것은 레벨에 따라 피해가 수십 배로 커져도 회복은 같은 크기로 두려고 */
        CZ.hits.forEach(function (e) { var st = Math.min(0.04, 0.45 / e.n); for (var hi = 0; hi < e.n; hi++) (function (u, hi) { self.queue.push({ at: TT + hi * st, fn: function () { if (u.state !== 'dead') self._hitFoe(u, self._base() * U.mul * self._onDagger(u), hh.act.arm, U.big, U.crit); } }); })(e.u, hi); }); CZ.hits = []; } });
      var refill = function () { var hh = self.hero, L = []; self.foes.forEach(function (u) { if (u.state !== 'dead' && Math.hypot(u.x - hh.x, u.y - hh.y) <= U.near) { L.push(u); if (u.boss) L.push(u); } }); for (var qi = L.length - 1; qi > 0; qi--) { var qj = Math.floor(D.rng.next() * (qi + 1)), qt = L[qi]; L[qi] = L[qj]; L[qj] = qt; } CZ.bag = L; };
      var pick = function () { var hh = self.hero; for (var tries = 0; tries < 2; tries++) { while (CZ.bag.length) { var u = CZ.bag.pop(); if (u.state !== 'dead' && Math.hypot(u.x - hh.x, u.y - hh.y) <= U.near + 60) return u; } refill(); } return null; };
      for (k = 0; k < Math.round(sec / U.gap); k++) (function (wi) { self.queue.push({ at: G0 + wi * U.gap, fn: function () { if (self.crazy !== CZ || self.over) return; var hh = self.hero, TT = self.D.time, thrown = 0;
        for (var pj = 0; pj < U.per; pj++) { var u = pick(), sy0 = hh.y - hh.headY * 0.6, ua, sdx, sdy, sdd;
          if (u) { sdx = u.x - hh.x; sdy = u.y - u.headY * 0.5 - sy0; ua = Math.atan2(sdy, sdx); } else { ua = D.rng.next() * 6.2832; sdx = Math.cos(ua); sdy = Math.sin(ua); }   // 적이 없으면 아무 쪽으로 — 날아가다 처음 닿는 적을 맞힌다
          sdd = Math.hypot(sdx, sdy) || 1; CZ.a = ua;
          var po = U.blur * (0.4 + D.rng.next() * 0.6), pa = ua + (D.rng.next() < 0.5 ? 1.5708 : -1.5708);   // 잔상: 던지는 쪽과 직각으로 몸 옆에 살짝 비켜서
          if (pj === 0) { CZ.imgs.push({ a: ua, t0: TT, ox: Math.cos(pa) * po + Math.cos(ua) * 3, oy: (Math.sin(pa) * po + Math.sin(ua) * 3) * 0.7 }); if (CZ.imgs.length > 4) CZ.imgs.shift(); }   // 잔상은 틱마다 하나 — 여러 장이 겹치면 불투명해 보인다 (사용자 "너무 불투명, 무사처럼": 무사의 잔상은 한 번에 한 장)
          if (u) { if (!u.czE || u.czE.cz !== CZ) { u.czE = { u: u, n: 0, cz: CZ }; CZ.hits.push(u.czE); } u.czE.n++; u.hitT = TT; self.bursts.push({ x: u.x + (D.rng.next() - 0.5) * 10, y: u.y - u.headY * (0.3 + D.rng.next() * 0.4), t0: TT, a: D.rng.next() * 6.28, k: 'n', life: 0.2, sc: U.spark }); } thrown++; }   // 날아가는 단검은 보이지 않는다(사용자 "다팅 피버처럼") — 맞은 자리의 섬광만 튀고, 피해는 끝난 뒤 한꺼번에. 적이 없으면 던지는 동작·잔상만
        if (thrown && wi % 2 === 0) D._play(hh.act.snd, 0.28); } }); })(k); }
    else if (this.cls === 'trapper') {   // 폭탄 개미: 서로 가장 멀리 떨어진 적들을 차례로 골라(처음은 가장 가까운 적) 한 마리씩 보낸다 — 적이 모자라면 남은 개미는 사방으로
      var cand2 = F.filter(function (u) { return u.state !== 'dead' && !u.rush && Math.hypot(u.x - h.x, u.y - h.y) <= U.near; }), picks = [], md = cand2.map(function (u) { return Math.hypot(u.x - h.x, u.y - h.y); }), ci, bi;
      for (k = 0; k < U.n && cand2.length; k++) { bi = 0; for (ci = 1; ci < cand2.length; ci++) if (k ? md[ci] > md[bi] : md[ci] < md[bi]) bi = ci; if (k && md[bi] < 30) break; var pk = cand2[bi]; picks.push(pk); for (ci = 0; ci < cand2.length; ci++) md[ci] = k ? Math.min(md[ci], Math.hypot(cand2[ci].x - pk.x, cand2[ci].y - pk.y)) : Math.hypot(cand2[ci].x - pk.x, cand2[ci].y - pk.y); }
      for (k = 0; k < U.n; k++) { var aa = k / U.n * 6.2832, au = this._unit(U.unit, 0, h.x + Math.cos(aa) * 14, h.y + Math.sin(aa) * 10); au.state = 'move'; D._faceVec(au, Math.cos(aa), Math.sin(aa), true);
        this.ants.push({ u: au, tgt: picks[k] || null, a: aa, t0: T, at: T + U.fuse + k * U.gap }); }
      D._play(5092, 0.5); }
    else {   // 천지파열무: 균열을 만들고(그리기용), 화면의 모든 적을 균열이 닿는 차례로 친다
      var lines = [], mk = function (x, y, a, len, depth) { var pts = [[x, y]], d = 0, ca, br = [], a0 = a;   /* 들쭉날쭉하되 큰 방향(a0)은 지킨다 */ while (d < len) { var stp = 16 + D.rng.next() * 16; a += (D.rng.next() - 0.5) * 0.95; a += (a0 - a) * 0.35; d += stp; x += Math.cos(a) * stp; y += Math.sin(a) * stp * 0.8; pts.push([x, y]); if (depth < 1 && d > 60 && D.rng.next() < 0.1) br.push([x, y, a + (D.rng.next() < 0.5 ? 1 : -1) * (0.5 + D.rng.next() * 0.5), len * (0.18 + D.rng.next() * 0.2), d / len]); }
          var dense = [pts[0]]; for (var dq = 1; dq < pts.length; dq++) { var pa0 = pts[dq - 1], pb0 = pts[dq], ddx0 = pb0[0] - pa0[0], ddy0 = pb0[1] - pa0[1], ddl0 = Math.hypot(ddx0, ddy0) || 1; for (var dm = 1; dm <= 2; dm++) { var jt = (D.rng.next() - 0.5) * 7; dense.push([pa0[0] + ddx0 * dm / 3 - ddy0 / ddl0 * jt, pa0[1] + ddy0 * dm / 3 + ddx0 / ddl0 * jt * 0.8]); } dense.push(pb0); } pts = dense;
          var hw = pts.map(function (q3, qi) { return (1.2 + D.rng.next() * D.rng.next() * 9) * (depth ? 0.6 : 1) * (1 - 0.6 * qi / pts.length) + (qi % 3 === 0 ? 2 : 0); }), sp = []; for (var si3 = 1; si3 < pts.length; si3++) { var nsp = D.rng.next() < 0.75 ? 1 : 0; for (var sj3 = 0; sj3 < nsp; sj3++) sp.push([si3, D.rng.next(), (D.rng.next() - 0.5) * 1.5, 1 + D.rng.next() * 2.4, D.rng.next() < 0.45 ? 0 : 1, D.rng.next() * 6.28]); }   /* hw = 꼭짓점마다 다른 틈의 반폭(끝으로 갈수록 가늘게), sp = 틈 안의 덩어리 [구간, 구간 안 위치, 좌우 치우침, 크기, 0 식은 암석·1 달아오른 곳, 맥박 위상] */
          lines.push({ p: pts, w: depth ? 0.6 : 1, at: 0, depth: depth, hw: hw, sp: sp }); br.forEach(function (b) { var n0 = lines.length; mk(b[0], b[1], b[2], b[3], depth + 1); for (var q2 = n0; q2 < lines.length; q2++) lines[q2].at = Math.max(lines[q2].at, b[4]); }); };
      [-1.08, 1.08, 3.1416 - 1.08, 3.1416 + 1.08].forEach(function (a) { mk(h.x, h.y, a + (D.rng.next() - 0.5) * 0.16, 640, 0); }); [0, 3.1416].forEach(function (a) { mk(h.x, h.y, a + (D.rng.next() - 0.5) * 0.3, 300, 0); });
      var pil = []; for (k = 0; k < 16; k++) pil.push([(D.rng.next() - 0.5) * 300, (D.rng.next() - 0.5) * 150, 0.5 + D.rng.next() * 0.5]); this.rift = { x: h.x, y: h.y, t0: T, lines: lines, pil: pil }; this.invUntil = Math.max(this.invUntil, T + U.life + 0.2); var HA = h.t.anim.atk; this.aimUntil = T + 0.5; D._play(5092, 0.5);
      var TE = U.charge + U.plant + U.grow + U.hold, TD = TE + U.stage * 3 + U.tail, nfx = 0; this.freezeUntil = Math.max(this.freezeUntil || 0, T + TD + 0.05);   /* 344번(사용자 "천지파열무 시전 시 모든 적들이 멈춰야 하는데 현재는 계속 움직이고 있음"): 기 모으기부터 피해가 들어갈 때까지 모든 적 정지 (343번에는 무차별 난사도 같은 freezeUntil 을 썼다 — 445번에 난사는 뺐다) */
      var band = function (d) { return d < U.bands[0] ? 0 : d < U.bands[1] ? 1 : 2; };
      this.queue.push({ at: T + U.charge, fn: function () { self.flashT = self.D.time - 0.1; D._play(5064, 0.5); } });   // 칼이 꽂히는 순간
      [0, 1, 2].forEach(function (k) { self.queue.push({ at: T + TE + k * U.stage, fn: function () { D._play(5064, 0.6 + 0.15 * k); if (k === 2) self.flashT = self.D.time; } }); });
      /* 터질 때 균열을 따라 원작 불꽃(플레임 윈드 26 의 불꽃 송이, 가끔 불구름 64)이 솟는다 — 가까운 띠부터 먼 띠까지 세 번에 나눠 */
      var fxn = 0; lines.forEach(function (ln, li) { for (var vi = 6 + (li % 3) * 3; vi < ln.p.length; vi += 15) { if (fxn >= U.fxMax) return; var vp = ln.p[vi], vd = Math.hypot(vp[0] - h.x, vp[1] - h.y); fxn++;
        (function (x, y, arm, at) { self.queue.push({ at: at, fn: function () { self._fx(x, y - 6, arm); } }); })(vp[0], vp[1], (vi + li) % 4 ? 26 : 64, T + TE + band(vd) * U.stage + D.rng.next() * 0.16); } });
      lines.forEach(function (ln, li) { for (var vi = 3 + (li % 2) * 3; vi < ln.p.length; vi += 9) { var vp = ln.p[vi], vd = Math.hypot(vp[0] - h.x, vp[1] - h.y); if (fxn++ >= U.fxMax * 2.2) return; (function (x, y, at) { self.queue.push({ at: at, fn: function () { self._fx(x, y - 4, 26); } }); })(vp[0] + (D.rng.next() - 0.5) * 14, vp[1], T + TE + band(vd) * U.stage + 0.12 + D.rng.next() * 0.3); } });   /* 불꽃 송이(26)를 균열 따라 한 겹 더 — 작아서 화면을 덮지 않는다 */
      F.forEach(function (u) { if (u.state === 'dead') return; var d = Math.hypot(u.x - h.x, u.y - h.y); if (d > U.near) return; var showFx = nfx++ < 46;
        if (showFx) self.queue.push({ at: T + TE + band(d) * U.stage + 0.08, fn: function () { if (u.state === 'dead') return; self._fx(u.x, u.y - 10, 62); self.bursts.push({ x: u.x, y: u.y - 8, t0: self.D.time, a: self.D.rng.next() * 6.28, k: 'e', life: 0.5, r: 34 }); } });   // 불기둥은 띠 차례로 (보이기만)
        self.queue.push({ at: T + TD, fn: function () { if (u.state === 'dead') return; u.bleedUntil = Math.max(u.bleedUntil || 0, self.D.time + 3); u.bleed = Math.max(u.bleed || 0, self._base() * U.burn); var kf = self.D.types[U.floorUnit]; self._hitFoe(u, Math.max(self._base() * U.mul, kf ? kf.hp * CFG.FOE.hp * self._hpK() * U.floor : 0), -1); if (u.state !== 'dead' && U.melt.v > 0) u.meltUntil = self.D.time + U.melt.dur;   /* 방어 약화: 이 한 방 뒤부터 (궁극기 자신의 피해는 안 늘고, 뒤따르는 불탐·스킬·평타가 늘어난다) */
          var bn = self.riftBoomN = (self.D.time - (self.riftBoomT || -9) > 0.3 ? 0 : self.riftBoomN || 0) + 1; if (bn <= 40) { self._fx(u.x, u.y - 12, SK.explo.boom); var be = self.effects[self.effects.length - 1]; if (be) { be.sc = bn <= 14 ? 1 : 0.65; be.al = 0.95; } self.bursts.push({ x: u.x, y: u.y - 8, t0: self.D.time, a: self.D.rng.next() * 6.28, k: 'e', life: 0.6, r: 46, c: '255,120,50' }); }   /* 374번: 적마다 실제 폭발 그림(가까이 열둘은 크게) + 튀는 불티 */
          if (u.state !== 'dead' && !u.boss) { var kx = u.x - h.x, ky = u.y - h.y, kl = Math.hypot(kx, ky) || 1; u.x += kx / kl * 18; u.y += ky / kl * 18; }   /* 살아남은 적은 뒤로 밀려난다 */   /* 373번(2026-11-23 사용자 "마지막 적들에게 데미지 들어갈 때 임팩트가 좀 더 있게 — 대도는 보라색으로 터지던데 빨강으로"): 적마다 붉은 가시 폭발 + 화면 번쩍 + 소리 한 번 */
          if (self.D.time - (self.riftBoomT || -9) > 0.3) { self.riftBoomT = self.D.time; self.flashT = self.D.time; self.D._play(5064, 0.8); } } }); });
      this.queue.push({ at: T + TD - 0.02, fn: function () { var T3 = self.D.time, hh2 = self.hero;   /* 374번(2026-11-23 사용자 "마지막이 터지는 느낌이 안 나"): 마지막 순간 = 한 번의 큰 폭발 — 주인공에서 화면 끝까지 퍼지는 화염 충격파 세 겹 + 화면 흔들림 + 번쩍 + 소리 */
        self.bursts.push({ x: hh2.x, y: hh2.y, t0: T3, k: 'b', nr: 1, life: 0.5, r: 230, c: ['255,250,225', '255,170,60', '255,70,20'] }); self.bursts.push({ x: hh2.x, y: hh2.y, t0: T3 + 0.06, k: 'b', nr: 1, life: 0.6, r: 400, c: ['255,220,160', '255,110,35', '230,40,15'] }); self.bursts.push({ x: hh2.x, y: hh2.y, t0: T3 + 0.12, k: 'b', nr: 1, life: 0.7, r: 600, c: ['255,190,120', '255,80,25', '200,30,10'] });
        self.shakeUntil = T3 + 0.5; self.shakeLen = 0.5; self.shakeAmp = 9; self.flashT = T3; self.D._play(5092, 0.9); self.D._play(5012, 0.7); } }); }   // 피해는 연출이 다 끝난 뒤 한꺼번에
  };
  /* 덫이 터진다 */
  P._spring = function (t, u) {
    var self = this, D = this.D, T = D.time, s = SK[t.k], l = Math.max(t.lv || 0, this.sk[t.k] || 1), ev = this._evo(t.k), F = this.foes, i;
    var RC = 1 + this._pv('reach'), LS = 1 + this._pv('last');
    if (t.k === 'mouse') { this._fx(t.x, t.y - 6, s.boom); u.slowUntil = T + s.slowSec * LS; if (this._awk('mouse')) u.rootUntil = T + 1.5 * LS; this._hitFoe(u, this._base() * s.dmg(l), -1); }
    else if (t.k === 'booby') { var L = ev ? F.filter(function (o) { return o.state !== 'dead' && Math.hypot(o.x - t.x, o.y - t.y) <= 55 * RC; }) : [u]; this._fx(t.x, t.y - 6, s.boom);
      L.forEach(function (o) { o.rootUntil = T + s.root(l) * LS; self._hitFoe(o, self._base() * s.dmg(l) * (ev ? 2 : 1), -1); }); }
    else if (t.k === 'explo') { var n = ev ? 3 : 1; for (i = 0; i < n; i++) (function (k) { self.queue.push({ at: T + k * 0.28, fn: function () { self._blast(t.x, t.y, s.r * (self._awk('explo') ? 1.5 : 1), s.dmg(l), s.boom); D._play(5064, 0.5); } }); })(i); }
  };
  /* 전장 층(유닛 아래): 독 구름 · 덫 · 경험치 보석 */
  P._drawGround = function () {
    var D = this.D, ctx = D.ctx, T = D.time, i;
    var RF = this.rift; if (RF) { var UR = ULT.shadow, raAll = T - RF.t0, ra = raAll - UR.charge; if (raAll > UR.life) this.rift = null; else { var gk2 = Math.max(0, Math.min(1, (ra - UR.plant) / UR.grow)), fade = raAll > UR.life - UR.out ? Math.max(0, (UR.life - raAll) / UR.out) : 1, fl = 0.8 + 0.2 * Math.sin(T * 34), li, pi2;   // 천지파열무: 바닥이 어두워지고 용암 빛 균열이 안쪽에서 바깥으로 갈라져 나간다
        ctx.fillStyle = 'rgba(6,4,10,' + (0.42 * fade * Math.min(1, raAll / 0.5)).toFixed(3) + ')'; ctx.fillRect(RF.x - 700, RF.y - 800, 1400, 1700); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        var er = ra - UR.plant - UR.grow - UR.hold, pre = Math.max(0, Math.min(1, (ra - UR.plant) / (UR.grow + UR.hold))), hot = er >= 0 ? Math.min(1, 0.55 + 0.45 * er / (UR.stage * 2)) : 0.12 + 0.5 * pre * pre * (0.75 + 0.25 * Math.sin(T * 26));   /* hot: 터지기 전에는 틈 사이로 붉은빛이 차오르기만 한다 */
        /* 균열 = 틈 아래로 보이는 뜨거운 암석 (334번, 2026-11-20 사용자: "불꽃이 너무 도형 모양의 삼각형이어서 — 갈라진 틈 밑에 보이는 뜨거운 암석 형태로" + 참고 화면): 폭이 들쭉날쭉한 띠(그을린 가장자리 → 달아오른 암석 → 더 밝은 속) 안에 식은 암석 조각(어두운 덩어리)과 달아오른 점(노랗게 맥박치는 곳)이 섞여 있다. 삼각형 불꽃은 없앴다. 터지는 띠는 잠깐 하얗게 달아오르고 작은 불티가 떠오른다 */
        var bandOf = function (px3, py3) { var fd = Math.hypot(px3 - RF.x, py3 - RF.y); return fd < UR.bands[0] ? 0 : fd < UR.bands[1] ? 1 : 2; }, ribbon = function (ln, np, k, grow) { var L = [], R = [], q; for (q = 0; q < np; q++) { var a = ln.p[Math.max(0, q - 1)], b = ln.p[Math.min(ln.p.length - 1, q + 1)], dx = b[0] - a[0], dy = b[1] - a[1], dl = Math.hypot(dx, dy) || 1, nx = -dy / dl, ny = dx / dl, w = (ln.hw[q] * k + grow) * (q === np - 1 ? 0.25 : 1); L.push([ln.p[q][0] + nx * w, ln.p[q][1] + ny * w * 0.8]); R.push([ln.p[q][0] - nx * w, ln.p[q][1] - ny * w * 0.8]); }
            ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]); for (q = 1; q < np; q++) ctx.lineTo(L[q][0], L[q][1]); for (q = np - 1; q >= 0; q--) ctx.lineTo(R[q][0], R[q][1]); ctx.closePath(); ctx.fill(); };
        for (li = 0; li < RF.lines.length; li++) { var ln = RF.lines[li], lk2 = (gk2 - ln.at) / Math.max(0.05, 1 - ln.at); if (lk2 <= 0) continue; var np = Math.max(2, Math.ceil(ln.p.length * Math.min(1, lk2)));
          ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(255,70,10,' + (0.16 * fade * fl * hot).toFixed(3) + ')'; ctx.lineWidth = 22 * ln.w; ctx.beginPath(); ctx.moveTo(ln.p[0][0], ln.p[0][1]); for (pi2 = 1; pi2 < np; pi2++) ctx.lineTo(ln.p[pi2][0], ln.p[pi2][1]); ctx.stroke();   // 틈 둘레의 붉은 기운
          ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = 'rgba(8,3,2,' + (0.97 * fade).toFixed(3) + ')'; ribbon(ln, np, 1.15, 3);                                    // 그을린 가장자리
          ctx.fillStyle = 'rgba(' + Math.round(80 + 175 * hot) + ',' + Math.round(16 + 84 * hot) + ',' + Math.round(6 + 14 * hot) + ',' + fade.toFixed(3) + ')'; ribbon(ln, np, 0.9, 0);    // 달아오른 암석
          ctx.fillStyle = 'rgba(255,' + Math.round(150 + 80 * hot) + ',' + Math.round(40 + 70 * hot) + ',' + (0.9 * hot * fade).toFixed(3) + ')'; ribbon(ln, np, 0.42, 0);                // 더 밝은 속
          for (var sq = 0; sq < ln.sp.length; sq++) { var sp3 = ln.sp[sq]; if (sp3[0] >= np) break; var pa = ln.p[sp3[0] - 1], pb = ln.p[sp3[0]], sx3 = pa[0] + (pb[0] - pa[0]) * sp3[1], sy3 = pa[1] + (pb[1] - pa[1]) * sp3[1], shw = ln.hw[sp3[0]] * 0.55, ddx = pb[0] - pa[0], ddy = pb[1] - pa[1], ddl = Math.hypot(ddx, ddy) || 1; sx3 += -ddy / ddl * sp3[2] * shw; sy3 += ddx / ddl * sp3[2] * shw * 0.8;
            if (sp3[4] === 0) { ctx.fillStyle = 'rgba(38,14,8,' + (0.9 * fade).toFixed(3) + ')'; ctx.beginPath(); ctx.ellipse(sx3, sy3, sp3[3] * 1.3, sp3[3] * 0.8, sp3[5], 0, 6.2832); ctx.fill(); }                                   // 식은 암석 조각
            else { var pu = 0.55 + 0.45 * Math.sin(T * 5 + sp3[5]); ctx.fillStyle = 'rgba(255,' + Math.round(200 + 40 * pu) + ',' + Math.round(110 + 80 * pu) + ',' + (hot * fade * (0.5 + 0.5 * pu)).toFixed(3) + ')'; ctx.beginPath(); ctx.ellipse(sx3, sy3, sp3[3] * 0.9, sp3[3] * 0.6, sp3[5], 0, 6.2832); ctx.fill(); } }   // 달아오른 점 (맥박)
          for (pi2 = 1; pi2 < np; pi2++) { var vp3 = ln.p[pi2], since = er - bandOf(vp3[0], vp3[1]) * UR.stage; if (since < 0 || since > 1.1) continue; var bo = 1 - since / 1.1;   // 터지는 띠: 그 구간이 하얗게 달아올랐다 식고, 불티가 떠오른다
            ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(255,235,170,' + (0.8 * bo * bo * fade).toFixed(3) + ')'; ctx.lineWidth = (ln.hw[pi2] * 1.6 + 2) * (0.6 + 0.4 * bo); ctx.beginPath(); ctx.moveTo(ln.p[pi2 - 1][0], ln.p[pi2 - 1][1]); ctx.lineTo(vp3[0], vp3[1]); ctx.stroke();
            ctx.fillStyle = 'rgba(255,' + (150 + (pi2 * 53 % 90)) + ',50,' + (0.9 * bo * fade).toFixed(3) + ')'; for (var eb = 0; eb < 2; eb++) { var ep3 = ((since * 1.3 + eb * 0.5 + pi2 * 0.37) % 1); ctx.fillRect(vp3[0] + Math.sin(pi2 * 7.3 + eb * 2.1 + since * 4) * 9 - 1, vp3[1] - ep3 * 34 - 2, 2, 2); } ctx.globalCompositeOperation = 'source-over'; } }
        ctx.globalCompositeOperation = 'source-over';
        if (ra >= UR.plant && ra - UR.plant < 1.1) { var gp = (ra - UR.plant) / 1.1, gi; ctx.globalCompositeOperation = 'lighter';   /* 꽂는 순간 솟는 금빛 빛기둥 (영상의 세로 빛줄기) — 금방 사그라진다 */
          for (gi = 0; gi < RF.pil.length; gi++) { var pl2 = RF.pil[gi], gx3 = RF.x + pl2[0], gy3 = RF.y + pl2[1], gh3 = 260 * pl2[2], gw3 = 5 + 6 * pl2[2], gg = ctx.createLinearGradient(0, gy3 - gh3, 0, gy3); gg.addColorStop(0, 'rgba(255,200,60,0)'); gg.addColorStop(0.6, 'rgba(255,190,50,' + (0.55 * (1 - gp)).toFixed(3) + ')'); gg.addColorStop(1, 'rgba(255,240,170,' + (0.8 * (1 - gp)).toFixed(3) + ')'); ctx.fillStyle = gg; ctx.fillRect(gx3 - gw3 / 2, gy3 - gh3, gw3, gh3); }
          ctx.globalCompositeOperation = 'source-over'; }
        if (ra < 0) { ctx.globalAlpha = 1; } else {
        var pk = Math.min(1, ra / UR.plant), sy0 = RF.y + 7, tip = sy0, top = sy0 - 34 - (1 - pk) * 46;   // 바닥에 꽂힌 칼: 위에서 내리꽂혀 균열이 사라질 때까지 서 있다 (도둑 발 앞)
        if (pk >= 1 && ra - UR.plant < 0.35) { var rk2 = (ra - UR.plant) / 0.35; ctx.strokeStyle = 'rgba(255,230,170,' + (0.9 * (1 - rk2)).toFixed(3) + ')'; ctx.lineWidth = 3 * (1 - rk2) + 1; ctx.beginPath(); ctx.ellipse(RF.x, sy0, 12 + 80 * rk2, (12 + 80 * rk2) * 0.5, 0, 0, 6.2832); ctx.stroke(); }
        } } }
    for (i = 0; i < this.marks.length; i++) { var mq = this.marks[i], qk = Math.max(0, Math.min(1, (T - mq.t0) / (mq.at - mq.t0)));   // 적 마법 예고: 붉은 원이 안에서부터 차오른다 — 다 차면 폭발
      ctx.save(); ctx.translate(mq.x, mq.y); ctx.scale(1, 0.62); ctx.fillStyle = 'rgba(255,60,40,' + (0.10 + 0.14 * qk).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(0, 0, mq.r * qk, 0, 6.2832); ctx.fill(); ctx.strokeStyle = 'rgba(255,90,60,' + (0.55 + 0.4 * qk).toFixed(3) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, mq.r, 0, 6.2832); ctx.stroke(); ctx.restore(); }
    this.fans = this.fans.filter(function (f) { return T - f.t0 < 0.34; }); for (i = 0; i < this.fans.length; i++) { var fn = this.fans[i], ft = T - fn.t0, fR = CFG.ATK.range, fr2 = Math.min(fR, 14 + ft * CFG.ATK.shot), fk = 1 - ft / 0.34, hx2 = this.hero.x, hy2 = this.hero.y;   // 단도 흩뿌리기의 부채꼴: 단검과 함께 바깥으로 펼쳐졌다가 사라진다 (안쪽은 옅게, 앞 가장자리 호와 양옆 선은 또렷하게)
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; var fg = ctx.createRadialGradient(hx2, hy2, 0, hx2, hy2, fr2); fg.addColorStop(0, 'rgba(190,225,255,0)'); fg.addColorStop(0.55, 'rgba(190,225,255,' + (0.10 * fk).toFixed(3) + ')'); fg.addColorStop(1, 'rgba(210,235,255,' + (0.30 * fk).toFixed(3) + ')');
      ctx.fillStyle = fg; ctx.beginPath(); ctx.moveTo(hx2, hy2); ctx.arc(hx2, hy2, fr2, fn.a - fn.half, fn.a + fn.half); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(235,245,255,' + (0.75 * fk).toFixed(3) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hx2, hy2, fr2, fn.a - fn.half, fn.a + fn.half); ctx.stroke();
      ctx.strokeStyle = 'rgba(210,235,255,' + (0.35 * fk).toFixed(3) + ')'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(hx2 + Math.cos(fn.a - fn.half) * fr2, hy2 + Math.sin(fn.a - fn.half) * fr2); ctx.lineTo(hx2, hy2); ctx.lineTo(hx2 + Math.cos(fn.a + fn.half) * fr2, hy2 + Math.sin(fn.a + fn.half) * fr2); ctx.stroke(); ctx.restore(); }
    var SW = this.siegeWarn; if (SW) { var gk = (T - SW.t0) / CFG.SIEGE.warn;   // 포위 예고: 적이 나타날 자리(도둑 둘레)에 붉은 점선 고리 — 가늘게, 전장을 덮지 않는다
      ctx.strokeStyle = 'rgba(255,80,50,' + (0.5 + 0.4 * gk).toFixed(3) + ')'; ctx.lineWidth = 2.5; ctx.setLineDash([12, 9]); ctx.lineDashOffset = -T * 50; ctx.beginPath(); ctx.ellipse(this.hero.x, this.hero.y, CFG.SIEGE.rx, CFG.SIEGE.ry, 0, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]); }
    for (i = 0; i < this.foes.length; i++) { var fu = this.foes[i]; if (fu.state === 'dead') continue;
      if (fu.sup) { var FS = CFG.SUP[fu.sup], ck = fu.castT != null ? Math.max(0, 1 - (T - fu.castT) / 0.6) : 0;   // 치유형(녹색)·소환형(보라): 발밑 고리, 시전할 때 잠깐 퍼진다
        ctx.strokeStyle = 'rgba(' + FS.col + ',' + (0.55 + 0.35 * ck).toFixed(2) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(fu.x, fu.y, 15, 7, 0, 0, 6.2832); ctx.stroke();
        if (ck > 0 && fu.sup === 'heal') { ctx.strokeStyle = 'rgba(' + FS.col + ',' + (0.4 * ck).toFixed(2) + ')'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(fu.x, fu.y, FS.r * (1 - ck * 0.6), FS.r * 0.5 * (1 - ck * 0.6), 0, 0, 6.2832); ctx.stroke(); } }
      if (fu.darkUntil > T) { var dq = 0.6 + 0.4 * Math.sin(T * 14 + fu.x); ctx.fillStyle = 'rgba(30,0,60,' + (0.55 * dq).toFixed(2) + ')'; ctx.strokeStyle = 'rgba(180,110,255,' + (0.9 * dq).toFixed(2) + ')'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(fu.x, fu.y, 13, 6, 0, 0, 6.2832); ctx.fill(); ctx.stroke(); }   // 암흑 물질 감염: 발밑 검보라 원 (3초)
      if (fu.toxUntil > T) { ctx.strokeStyle = 'rgba(110,230,80,.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(fu.x, fu.y, 10, 4.5, 0, 0, 6.2832); ctx.stroke(); }   // 중독: 발밑 녹색 고리
      if (!fu.sup && fu.healT != null && T - fu.healT < 0.5) { var hk = (T - fu.healT) / 0.5; ctx.fillStyle = 'rgba(127,227,106,' + (1 - hk).toFixed(2) + ')'; ctx.fillRect(fu.x - 1, fu.y - fu.headY - 9 - hk * 8, 2, 7); ctx.fillRect(fu.x - 3.5, fu.y - fu.headY - 6.5 - hk * 8, 7, 2); } }   // 회복받은 적 머리 위 작은 녹색 십자
    var RW = this.rushWarn; if (RW) { var wk = (T - RW.t0) / CFG.RUSH.warn, B = CFG.RUSH.band;   // 돌진 예고: 떼가 지나갈 길을 붉게 (예고가 끝날수록 짙어진다)
      ctx.save(); ctx.translate(RW.x, RW.y); ctx.rotate(RW.a); ctx.fillStyle = 'rgba(255,60,40,' + (0.07 + 0.11 * wk + 0.04 * Math.sin(T * 14)).toFixed(3) + ')'; ctx.fillRect(-900, -B / 2, 1800, B);
      ctx.strokeStyle = 'rgba(255,90,60,' + (0.35 + 0.3 * wk).toFixed(3) + ')'; ctx.lineWidth = 1.5; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -T * 60; ctx.beginPath(); ctx.moveTo(-900, -B / 2); ctx.lineTo(900, -B / 2); ctx.moveTo(-900, B / 2); ctx.lineTo(900, B / 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,110,80,' + (0.3 + 0.3 * wk).toFixed(3) + ')'; for (i = -5; i <= 5; i++) { var ax = i * 70 + ((T * 90) % 70); ctx.beginPath(); ctx.moveTo(ax + 12, 0); ctx.lineTo(ax - 8, -12); ctx.lineTo(ax - 2, 0); ctx.lineTo(ax - 8, 12); ctx.closePath(); ctx.fill(); }   // 달려갈 방향의 화살표
      ctx.restore(); }
    for (i = 0; i < this.zones.length; i++) { var z = this.zones[i], k = Math.min(1, (T - z.t0) / 0.3, (z.until - T) / 0.5), g = ctx.createRadialGradient(z.x, z.y, z.r * 0.2, z.x, z.y, z.r);
      g.addColorStop(0, 'rgba(120,200,70,' + (0.42 * k).toFixed(3) + ')'); g.addColorStop(0.7, 'rgba(90,170,60,' + (0.3 * k).toFixed(3) + ')'); g.addColorStop(1, 'rgba(70,140,50,0)');
      ctx.save(); ctx.translate(z.x, z.y); ctx.scale(1, 0.62); ctx.translate(-z.x, -z.y); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(z.x, z.y, z.r * (1 + 0.04 * Math.sin(T * 5)), 0, 6.3); ctx.fill(); ctx.restore();
      var gd = D.data.fx.arms[SK.gas.arm], gf = gd && (gd.hit.length ? gd.hit : gd.fly); if (gf && gf.length) { ctx.globalAlpha = 0.55 * k; D._fxFrame(gf[Math.floor(T * 10) % gf.length], z.x, z.y, true); ctx.globalAlpha = 1; } }
    for (i = 0; i < this.traps.length; i++) { var t = this.traps[i], d = D.data.fx.arms[SK[t.k].arm], f = d && (d.fly.length ? d.fly : d.hit); ctx.globalAlpha = Math.min(0.9, (T - t.t0) / 0.3);
      if (f && f.length) D._fxFrame(f[0], t.x, t.y, false); else { ctx.fillStyle = '#c9a15a'; ctx.fillRect(t.x - 5, t.y - 3, 10, 6); } }
    ctx.globalAlpha = 1;
    for (i = 0; i < this.gems.length; i++) { var gm = this.gems[i], sz = gm.v >= 3 ? 5 : 3.5, by = gm.y - 4 + Math.sin(T * 4 + gm.x) * 1.5;
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(gm.x, gm.y + 1, sz, sz * 0.4, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = gm.v >= 3 ? '#7fe0ff' : '#5fb0ff'; ctx.beginPath(); ctx.moveTo(gm.x, by - sz - 1); ctx.lineTo(gm.x + sz, by); ctx.lineTo(gm.x, by + sz + 1); ctx.lineTo(gm.x - sz, by); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillRect(gm.x - 1, by - sz + 1, 1.5, 2); }
    for (i = 0; i < this.items.length; i++) { var it = this.items[i], iy = it.y - 9 + Math.sin(T * 3 + it.x) * 2, left = GROW.item.life - (T - it.t0), col = it.k === 'meat' ? '#8fe07a' : it.k === 'magnet' ? '#6fd0ff' : it.k === 'chest' ? '#ffd36e' : '#ff9a4a';   // 필드 아이템: 빛나는 원판 + 기호 (끝나기 5초 전부터 깜빡인다)
      if (left < 5 && it.k !== 'chest' && Math.floor(T * 6) % 2) continue;
      if (it.k === 'meat') { this._drawOrb(it.x, it.y, iy - 1, T); continue; }   /* 회복 물약: 초록 유리 구슬 (443번 — 처음엔 붉게 했다가 사용자 "초록색이 나은 것 같아") */
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(it.x, it.y + 2, 9, 3.5, 0, 0, 6.3); ctx.fill();
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; var ig = ctx.createRadialGradient(it.x, iy, 2, it.x, iy, 16); ig.addColorStop(0, col); ig.addColorStop(1, 'rgba(0,0,0,0)'); ctx.globalAlpha = 0.55 + 0.25 * Math.sin(T * 5); ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(it.x, iy, 16, 0, 6.3); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#10131c'; ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(it.x, iy, 9, 0, 6.3); ctx.fill(); ctx.stroke(); ctx.fillStyle = col; ctx.strokeStyle = col;
      if (it.k === 'meat') { ctx.fillRect(it.x - 1.5, iy - 5, 3, 10); ctx.fillRect(it.x - 5, iy - 1.5, 10, 3); }                       // 회복: 십자
      else if (it.k === 'chest') { ctx.fillRect(it.x - 5.5, iy - 1, 11, 5.5); ctx.fillRect(it.x - 5.5, iy - 5, 11, 3); ctx.fillStyle = '#10131c'; ctx.fillRect(it.x - 1, iy - 2.5, 2, 3.5); }   // 보물상자: 뚜껑 + 몸통 + 자물쇠
      else if (it.k === 'magnet') { ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(it.x, iy - 0.5, 4, Math.PI, 0); ctx.moveTo(it.x - 4, iy - 0.5); ctx.lineTo(it.x - 4, iy + 4.5); ctx.moveTo(it.x + 4, iy - 0.5); ctx.lineTo(it.x + 4, iy + 4.5); ctx.stroke(); }   // 자석: U
      else { ctx.beginPath(); ctx.arc(it.x - 0.5, iy + 1, 4.2, 0, 6.3); ctx.fill(); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(it.x + 2, iy - 2.5); ctx.lineTo(it.x + 4.5, iy - 5.5); ctx.stroke(); ctx.fillStyle = '#fff3a0'; ctx.fillRect(it.x + 4, iy - 7, 2, 2); } }   // 폭탄: 공 + 심지
    var SH = this.shrine, SC = CFG.SHRINE; if (SH) { var SK2 = SC.kinds[SH.k], sl = SC.life - (T - SH.t0), sa = Math.min(1, (T - SH.t0) / 0.5) * (sl < 5 ? 0.55 + 0.45 * Math.sin(T * 10) : 1), sp = D.bld && D.bld.pics[SC.pic], simg2 = D._bldSheet && D._bldSheet();
      var sg = ctx.createRadialGradient(SH.x, SH.y, 4, SH.x, SH.y, 62); sg.addColorStop(0, 'rgba(' + SK2.rgb + ',' + (0.5 * sa).toFixed(3) + ')'); sg.addColorStop(1, 'rgba(' + SK2.rgb + ',0)'); ctx.save(); ctx.translate(SH.x, SH.y); ctx.scale(1, 0.5); ctx.translate(-SH.x, -SH.y); ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(SH.x, SH.y, 62 * (1 + 0.05 * Math.sin(T * 4)), 0, 6.3); ctx.fill(); ctx.restore();
      ctx.save(); ctx.globalAlpha = sa; ctx.translate(SH.x, SH.y); ctx.scale(SC.scale, SC.scale); if (sp && simg2 && simg2.naturalWidth) ctx.drawImage(simg2, sp[0], sp[1], sp[2], sp[3], -sp[2] / 2, -sp[3] * 0.74, sp[2], sp[3]); else { ctx.fillStyle = SK2.col; ctx.fillRect(-30, -120, 60, 120); } ctx.restore();
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; var sb2 = ctx.createLinearGradient(0, SH.y - 96, 0, SH.y - 30); sb2.addColorStop(0, 'rgba(' + SK2.rgb + ',0)'); sb2.addColorStop(1, 'rgba(' + SK2.rgb + ',' + (0.32 * sa * (0.8 + 0.2 * Math.sin(T * 5))).toFixed(3) + ')'); ctx.fillStyle = sb2; ctx.fillRect(SH.x - 7, SH.y - 96, 14, 66); ctx.restore();
      var sIC = D.data.fx.icon, sic = D.assets.get('acticons'), sfi = SK2.icon * 2; if (sic && sIC && SK2.icon != null) { var sby = SH.y - 118 + Math.sin(T * 2.6) * 4; ctx.save(); ctx.globalAlpha = sa; ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.arc(SH.x, sby + 15, 17, 0, 6.3); ctx.fill(); ctx.strokeStyle = SK2.col; ctx.lineWidth = 1.5; ctx.stroke(); ctx.drawImage(sic, (sfi % sIC.cols) * sIC.w, Math.floor(sfi / sIC.cols) * sIC.h, sIC.w, sIC.h, SH.x - 13, sby + 1, 26, 29); ctx.restore(); } }   /* 577번: 성소 위에 그 효과의 원작 아이콘이 둥둥 */
    var SF = this.shrineFx; if (SF) { var fq = (T - SF.t0) / 0.6; if (fq >= 1) this.shrineFx = null; else { ctx.save(); ctx.globalCompositeOperation = 'lighter'; var hh = this.hero, fg = ctx.createRadialGradient(hh.x, hh.y - 14, 2, hh.x, hh.y - 14, 20 + 46 * fq); fg.addColorStop(0, 'rgba(' + SF.rgb + ',' + (0.75 * (1 - fq)).toFixed(3) + ')'); fg.addColorStop(1, 'rgba(' + SF.rgb + ',0)'); ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(hh.x, hh.y - 14, 20 + 46 * fq, 0, 6.3); ctx.fill(); ctx.restore(); } }
    var BF = this.buff, bks = SHB.filter(function (k) { return T < BF[k]; }); for (i = 0; i < bks.length; i++) { var bh = this.hero, brem = BF[bks[i]] - T, bal = (brem < 3 ? 0.35 + 0.3 * Math.sin(T * 12) : 0.5) ; ctx.strokeStyle = 'rgba(' + SC.kinds[bks[i]].rgb + ',' + bal.toFixed(3) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(bh.x, bh.y + 2, 17 + i * 4, 7 + i * 1.6, 0, 0, 6.3); ctx.stroke(); }   /* 성소 강화 중: 발밑에 종류 색 고리 (끝나기 3초 전부터 깜빡임) */
    if (T < this.stealthUntil) { var h = this.hero; ctx.fillStyle = 'rgba(120,80,200,' + (0.35 + 0.15 * Math.sin(T * 8)).toFixed(3) + ')'; ctx.beginPath(); ctx.ellipse(h.x, h.y + 2, 22, 9, 0, 0, 6.3); ctx.fill(); }
  };

  /* ───────── 보스전 (README 416, 2026-11-27 사용자 "최후의 3분 이후 보스전" → "보스는 대마술사. 체력 게이지가 엄청 길다 — 메탈슬러그나 1945 의 보스처럼. 고유 패턴: 초반부 고정 투사체 발사 → 후반부 움직임 타격. 다양한 투사체와 맵을 거의 가득 채워서 유저를 어렵게") ─────────
     흐름: 10:00 → 남은 적이 쓰러지고 화면 한 장짜리 고정 전장(카메라 멈춤, 가장자리 밖으로 못 나감) → 대마술사 등장 → 1부(위쪽에 떠서 탄막) → 체력 절반에서 전환 → 2부(직접 움직이며 덮침) → 쓰러지면 승리.
     보스 = this.foes 안의 유닛 하나(u.bf) — 자동 공격·스킬·피해 숫자는 여느 적과 같은 길로 들어간다. 움직임과 공격만 여기서 따로 한다(update 의 적 루프는 u.bf 를 건너뛴다).
     그림: 원작 대마술사(51)의 146프레임을 옷 색만 진홍으로 바꾸고 2배로 키운 시트 sim-assets/u/91.png (tools/boss_sheet.py 51 2 crimson — 사용자 "크기를 크게 스케일링해서 깨지지 않을 정도만" "보스답게 리터칭"). 이펙트·소리는 대마술사의 원작 스킬 것.
     피해 규칙: 보스전에서는 무엇에 맞든 최대 체력의 hit 만큼, 맞은 뒤 inv 초 무적(겹친 탄에 한 번에 죽지 않게). 탄 판정은 그림보다 작다(13).
     거리 장치(사용자 "근접이 힘드니까 원거리에서 공격하면 더 어렵게 하는 패턴"): 태풍의 눈(갓 생긴 탄은 eye 만큼 날아간 뒤에야 판정이 생긴다 — 붙어 있으면 지나쳐 나간다) · 분열탄(멀리 갈수록 빽빽) · 저격 낙뢰(far 밖에 farSec 초 머물면) · 토네이도 실드(켜진 동안 near 밖에서 준 피해 × shield.k).
     들어가는 길: 지금은 ?boss=1 로만(레벨 bosslv·카드 무작위로 채운 채 바로 보스전). 10:00 에 저절로 이어지게 하려면 ?bossf=1 — 수치가 잡히면 기본값을 1 로 */
  var BOSS_ID = 91, BOSSQ = q('boss', 0), BOSS_BG = 'theme/vhard-ground.png', BOSS_BG_KEY = 'th:' + BOSS_BG;
  var BOSSFR = [[0,0,150,120,70,120],[151,0,138,126,64,128],[290,0,102,138,56,140],[393,0,98,142,58,142],[492,0,102,148,54,138],[595,0,142,142,76,126],[738,0,152,136,82,120],[0,149,134,134,72,120],[135,149,102,126,44,120],[238,149,104,118,46,120],[343,149,116,120,54,120],[460,149,150,120,70,120],[611,149,120,140,58,134],[732,149,124,146,70,142],[857,149,122,146,70,142],[0,296,116,148,66,134],[117,296,128,138,80,120],[246,296,126,138,80,120],[373,296,120,132,60,120],[494,296,108,124,38,120],[603,296,108,124,40,120],[712,296,114,124,40,120],[827,296,116,126,36,120],[0,445,118,132,42,126],[119,445,116,148,58,142],[236,445,108,150,56,140],[345,445,122,144,76,128],[468,445,122,138,80,122],[591,445,116,140,74,124],[708,445,104,132,46,124],[813,445,78,128,20,124],[892,445,82,126,22,122],[0,596,102,126,22,122],[103,596,104,128,24,122],[208,596,112,140,46,134],[321,596,116,148,58,142],[438,596,120,148,62,134],[559,596,132,138,80,122],[692,596,130,138,80,122],[823,596,116,134,64,122],[0,745,128,126,70,124],[129,745,126,122,68,124],[256,745,122,122,50,124],[379,745,120,122,38,124],[500,745,116,124,38,124],[617,745,116,138,54,138],[734,745,128,144,58,142],[863,745,126,148,58,140],[0,894,150,136,80,120],[151,894,142,138,76,122],[294,894,104,130,48,122],[399,894,96,118,38,122],[496,894,106,114,50,122],[603,894,146,114,68,122],[750,894,152,114,70,122],[0,1033,128,124,60,132],[129,1033,104,134,58,142],[234,1033,106,144,60,142],[341,1033,112,148,60,136],[454,1033,148,140,80,122],[603,1033,114,116,60,120],[718,1033,98,128,52,126],[817,1033,90,136,64,130],[908,1033,104,134,54,126],[0,1182,114,126,54,122],[115,1182,104,122,64,126],[220,1182,118,124,84,128],[339,1182,90,134,56,120],[430,1182,94,148,50,132],[525,1182,118,130,34,132],[644,1182,104,128,36,132],[749,1182,110,126,34,136],[860,1182,108,118,42,134],[0,1331,102,126,50,142],[103,1331,110,126,70,132],[214,1331,120,110,80,114],[335,1331,96,106,46,116],[432,1331,106,106,50,118],[539,1331,114,116,58,120],[654,1331,112,130,76,128],[767,1331,94,132,58,122],[862,1331,90,136,48,120],[0,1468,122,138,36,136],[123,1468,122,140,42,138],[246,1468,120,140,52,138],[367,1468,126,138,60,140],[494,1468,104,132,66,142],[599,1468,100,128,68,134],[700,1468,116,110,82,114],[817,1468,110,106,62,114],[0,1609,112,106,60,116],[113,1609,124,114,60,118],[238,1609,110,124,58,122],[349,1609,96,130,58,124],[446,1609,106,138,48,124],[553,1609,128,130,44,124],[682,1609,116,136,30,130],[799,1609,98,144,36,138],[898,1609,110,146,50,140],[0,1756,88,144,62,140],[89,1756,96,136,68,136],[186,1756,110,116,82,120],[297,1756,114,112,70,120],[412,1756,114,112,64,120],[527,1756,130,118,60,120],[658,1756,112,126,48,122],[771,1756,94,136,64,130],[866,1756,114,132,50,122],[0,1901,112,132,36,124],[113,1901,134,132,46,124],[248,1901,88,132,38,124],[337,1901,98,140,44,132],[436,1901,106,146,72,138],[543,1901,88,144,56,136],[632,1901,112,130,82,124],[745,1901,114,126,70,124],[860,1901,118,122,68,124],[0,2048,134,126,62,124],[135,2048,128,128,56,122],[264,2048,98,142,56,134],[363,2048,102,138,62,130],[466,2048,106,126,40,122],[573,2048,118,126,34,122],[692,2048,86,126,34,122],[779,2048,90,126,40,122],[870,2048,116,134,82,130],[0,2191,104,138,68,134],[105,2191,110,132,76,124],[216,2191,114,134,70,124],[331,2191,102,132,52,124],[434,2191,112,132,40,124],[547,2191,118,132,40,124],[666,2191,94,146,50,136],[761,2191,108,142,56,134],[870,2191,114,126,54,122],[0,2338,108,130,62,120],[109,2338,106,136,58,122],[216,2338,104,146,56,126],[321,2338,106,154,56,128],[428,2338,102,162,52,132],[531,2338,108,130,54,92],[640,2338,110,122,54,84],[751,2338,110,112,54,74],[862,2338,112,100,54,62],[0,2501,110,86,54,48],[111,2501,108,72,54,34]];
  var BOSSFR1 = [[0,0,82,102,27,107],[83,0,80,101,26,107],[164,0,80,102,26,109],[245,0,80,102,26,109],[326,0,78,102,26,110],[405,0,78,102,26,110],[484,0,78,102,26,110],[563,0,78,102,26,110],[642,0,78,102,26,110],[721,0,80,102,26,109],[802,0,80,102,26,109],[883,0,80,101,26,107],[0,103,80,98,43,99],[81,103,78,98,43,99],[160,103,77,98,43,99],[238,103,75,96,43,99],[314,103,75,96,43,99],[390,103,74,96,43,99],[465,103,75,94,43,99],[541,103,77,96,43,99],[619,103,77,96,43,99],[697,103,77,96,43,99],[775,103,75,98,43,99],[851,103,78,98,43,99],[930,103,82,93,35,98],[0,202,77,93,35,98],[78,202,74,93,35,98],[153,202,72,91,37,98],[226,202,70,91,35,98],[297,202,70,90,37,98],[368,202,72,90,37,98],[441,202,74,90,37,98],[516,202,74,91,35,98],[591,202,75,91,37,98],[667,202,72,93,35,98],[740,202,77,93,35,98],[818,202,91,83,54,96],[910,202,90,83,54,96],[0,296,88,82,54,96],[89,296,85,82,53,96],[175,296,85,80,53,96],[261,296,85,78,53,96],[347,296,85,78,53,96],[433,296,86,78,53,96],[520,296,88,80,53,96],[609,296,86,82,53,96],[696,296,88,82,54,96],[785,296,90,83,54,96],[876,296,85,74,54,94],[0,380,83,72,53,94],[84,380,83,72,53,94],[168,380,83,70,53,94],[252,380,82,69,51,94],[335,380,80,69,51,94],[416,380,80,69,51,94],[497,380,80,69,51,94],[578,380,82,69,51,94],[661,380,83,70,53,94],[745,380,83,72,53,94],[829,380,83,72,53,94],[913,380,67,86,27,102],[0,467,56,96,34,104],[57,467,42,96,26,98],[100,467,58,94,37,96],[159,467,67,94,37,96],[227,467,62,102,22,101],[290,467,59,107,22,101],[350,467,59,104,22,99],[410,467,75,93,26,101],[486,467,61,107,29,117],[548,467,66,101,32,110],[615,467,80,96,34,99],[696,467,90,96,29,99],[787,467,93,93,27,98],[881,467,77,93,27,102],[0,575,70,94,42,109],[71,575,58,98,29,106],[130,575,59,96,30,98],[190,575,88,96,34,98],[279,575,104,101,30,102],[384,575,62,94,38,98],[447,575,82,90,56,96],[530,575,70,93,46,96],[601,575,59,91,34,96],[661,575,54,93,29,99],[716,575,67,94,26,99],[784,575,67,90,45,94],[852,575,70,86,43,91],[923,575,69,90,43,93],[0,677,61,82,35,93],[62,677,59,83,34,96],[122,677,58,85,32,98],[181,677,74,83,45,94],[256,677,62,91,30,94],[319,677,67,91,32,91],[387,677,61,93,22,101],[449,677,61,88,16,96],[511,677,59,86,13,94],[571,677,80,88,-8,117],[652,677,69,80,-16,86],[722,677,85,62,0,59],[808,677,88,62,3,10],[897,677,91,62,8,10],[0,771,96,62,8,10],[97,771,102,62,8,10],[200,771,109,62,8,10]];
  var BOSSFR2 = [[0,0,94,126,47,135],[95,0,94,124,47,133],[190,0,94,122,47,131],[285,0,94,122,47,131],[380,0,94,119,47,130],[475,0,94,119,47,130],[570,0,94,119,45,130],[665,0,95,122,47,131],[761,0,95,122,47,131],[857,0,94,124,47,133],[0,127,94,124,47,133],[95,127,86,128,50,133],[182,127,90,126,52,131],[273,127,92,126,52,131],[366,127,90,124,52,130],[457,127,90,122,52,130],[548,127,88,122,52,130],[637,127,90,122,52,130],[728,127,90,124,52,130],[819,127,94,126,52,131],[914,127,95,126,52,131],[0,256,90,126,52,131],[91,256,92,115,49,121],[184,256,94,115,49,121],[279,256,94,113,49,121],[374,256,94,113,49,121],[469,256,92,112,49,121],[562,256,92,112,49,121],[655,256,92,113,49,122],[748,256,94,117,49,124],[843,256,99,115,49,122],[0,383,99,115,49,122],[100,383,92,115,49,121],[193,383,86,101,49,112],[280,383,88,101,49,112],[369,383,88,99,49,112],[458,383,88,99,49,112],[547,383,86,97,49,112],[634,383,86,95,49,110],[721,383,86,97,49,112],[808,383,88,99,49,113],[897,383,92,101,49,113],[0,499,94,103,49,113],[95,499,88,101,49,112],[184,499,95,88,45,104],[280,499,95,88,45,104],[376,499,95,86,45,104],[472,499,95,85,45,104],[568,499,95,85,45,104],[664,499,95,85,45,104],[760,499,94,85,45,104],[855,499,94,85,45,104],[0,603,94,86,45,104],[95,603,97,86,47,104],[193,603,95,88,45,104],[289,603,95,97,47,115],[385,603,72,106,36,117],[458,603,45,117,27,122],[504,603,74,110,36,113],[579,603,94,103,45,110],[674,603,94,104,47,117],[769,603,94,108,47,119],[864,603,94,110,47,119],[0,721,90,110,45,119],[91,721,94,135,47,142],[186,721,94,135,47,142],[281,721,94,137,47,144],[376,721,94,135,47,142],[471,721,97,133,49,140],[569,721,95,119,47,130],[665,721,74,110,38,117],[740,721,74,112,38,119],[815,721,76,115,40,121],[892,721,76,113,40,119],[0,859,81,135,49,140],[82,859,88,137,50,142],[171,859,97,139,52,144],[269,859,101,137,49,142],[371,859,97,130,47,135],[469,859,77,113,43,121],[547,859,45,117,23,122],[593,859,47,113,25,121],[641,859,50,113,25,121],[692,859,52,113,25,121],[745,859,85,117,52,126],[831,859,92,117,52,128],[924,859,99,117,50,130],[0,999,110,113,54,126],[111,999,103,113,50,122],[215,999,77,117,43,122],[293,999,72,106,36,113],[366,999,74,97,40,112],[441,999,70,97,40,112],[512,999,70,97,40,112],[583,999,92,95,58,112],[676,999,99,94,59,113],[776,999,108,94,59,113],[885,999,113,94,59,113],[0,1117,108,95,56,112],[109,1117,79,101,45,110],[189,1117,94,95,45,108],[284,1117,95,85,47,104],[380,1117,94,85,45,104],[475,1117,92,83,45,104],[568,1117,95,77,47,101],[664,1117,97,76,47,101],[762,1117,97,79,47,101],[860,1117,95,77,47,99],[0,1219,94,83,45,103],[95,1219,95,92,47,106],[191,1219,79,95,41,83],[271,1219,81,92,41,61],[353,1219,79,92,41,59],[433,1219,76,90,43,58],[510,1219,83,88,52,58],[594,1219,86,88,54,58],[681,1219,88,86,56,58],[770,1219,85,94,52,61],[856,1219,94,95,61,63]];
  /* 진화 (README 420, 2026-11-27 사용자 "단계별로 마술사의 진화는 어때 — 흑마술사 → 요마술사 → 대마술사" → "진행"): 보스는 세 형태. 체력이 forms 의 비율로 내려가면 다음 형태로 바뀐다 — 같은 유닛이 모습(유형)만 갈아입는다, 체력 줄은 하나로 이어진다.
     형태 1 흑마술사(푸른빛, 1.6배, u/92.png) · 2 요마술사(보라, 1.8배, u/93.png) · 3 대마술사(진홍, 2배, u/91.png). 1·2 는 위쪽에 떠서 탄막(seqF), 3 은 움직이며 덮친다(seq2). 화면에 이름은 '보스' 로만 나온다 */
  var BFORM = [{ id: 92, src: 49, k: 1.6, fr: BOSSFR1 }, { id: 93, src: 50, k: 1.8, fr: BOSSFR2 }, { id: BOSS_ID, src: 51, k: 2, fr: BOSSFR }];
  var bossType = function (D, fi) { var F = BFORM[fi == null ? 2 : fi]; if (D.types[F.id]) return D.types[F.id]; var B = D.types[F.src], T = Object.create(Object.getPrototypeOf(B)); Object.keys(B).forEach(function (k) { T[k] = B[k]; }); T.id = F.id; T.name = '보스'; T.img = 'u/' + F.id + '.png'; T.frames = F.fr; T.fr = F.fr; if (T.h) T.h = Math.round(T.h * F.k); if (T.alt) T.alt = Math.round(T.alt * F.k); D.types[F.id] = T; return T; };
  CFG.BOSSF = { on: q('bossf', 1), lv: q('bosslv', 55), hp: q('bosshp', 0), hpK: q('bosshpk', 2600), hpMin: 60000,   /* on: 421번부터 기본으로 켬 — 10:00 에 보스전으로 이어진다(?bossf=0 이면 예전처럼 10:00 승리). 체력 = 주인공의 기본 공격값(_base) × hpK (레벨 55 대도 ≈ 100 → 26만 — 봇이 3~4분에 잡던 값), ?bosshp= 를 주면 그 값 */ bars: 12, hit: q('bosshit', 0.15), inv: q('bossinv', 0.8), cap: q('bosscap', 320), maxHit: 0.03,
    aid: { hp: q('bossaidhp', 0.3), cd: q('bossaidcd', 10), dist: 62, forms: 2 },   /* 428번(2026-11-27 사용자 "요마술사 단계까지는 체력 간당간당할 때 포션을 던져 줘"): 형태 1·2(흑마술사·요마술사 — forms 개)에서 주인공의 체력이 최대의 hp 이하이고 바닥에 이 물약이 없고 앞의 것을 준 지 cd 초가 지났으면 주인공 곁 dist 에 회복 아이템 하나(보스 반대쪽, 전장 안). 대마술사 형태에서는 안 준다 */
    eye: q('bosseye', 78), block: q('bossblock', 82), bodyR: q('bossbody', 30),   /* 427번(2026-11-27 사용자 "보스와 겹쳐서 있으면 한 대도 안 맞는 것 고치기 — 안 맞는 영역으로 못 들어오게"): 갓 생긴 탄은 eye 만큼 날아간 뒤에야 판정이 생기므로(태풍의 눈) 보스 몸에 겹쳐 서면 탄이 전부 그냥 지나갔다 → 탄이 나오는 자리(가슴)에서 block(= eye + 4) 안으로는 주인공이 **못 들어간다**(밀려난다 — _bossClamp). 그만큼 무사의 칼이 안 닿게 되므로 근접 거리 계산에서 보스의 몸 반지름 bodyR 을 빼 준다(_nearest·_slash) */ near: q('bossnear', 150), far: q('bossfar', 300), farSec: 3, ring: q('bossring', 0), nearCd: q('bossnearcd', 1.5), shield: { first: 12, on: 10, off: 15, k: q('bossshk', 1), hp: q('bossshhp', 0.02), arm: q('bossshfx', 43), arm3: 35, dy3: -40, sc: q('bossshsc', 2), dy: q('bossshdy', -84), al: 0.8 }, shelter: q('bossshelter', 0),   /* 440번: 실드 중 보스 곁에서 탄에 안 맞던 것(430번)을 껐다 — 사용자 "그 설정 빼 줘" */
    warn: 2.8, dpad: { on: q('pad', 1), h: q('padh', 118), r: q('padr', 48), x: 20, fold: 22 },   /* 방향키 판 (README 424·425): on = 1 보스전이면 늘(기본) · -1 터치 기기에서만 · 0 끔, h = 판 높이, r = 방향키 반지름, x = 왼쪽 여백, fold = 접었을 때 남는 띠 높이 */ intro: 2.6, shift: 2.6, forms: [0.7, 0.4], start: q('bossform', 1), rage: 0.2, tiers: [0.85, 0.55],   /* forms = 이 비율에서 다음 형태로 · start = 시험용: 그 형태(1~3)부터 · tiers = 형태 1·2 안에서 단계가 오르는 체력 */ rest: [1.5, 1.4, 1.2, 1.0], rest2: [2.3, 1.4],
    pad: { l: 10, r: 10, top: 112, bot: 6 }, home: 104, chest: 52, only: q('bosspat', 0),   /* only = 그 번호의 패턴만 되풀이 (1부 1~7, 2부 11~14) */
    seqF: [['fan', 'ring', 'bugs', 'bolt'], ['spiral', 'wall', 'bugs', 'quake', 'orb']], seq2: ['tele', 'dash', 'drake', 'bugs', 'turret', 'summon'], only1: ['fan', 'ring', 'bolt', 'spiral', 'wall', 'quake', 'orb', 'bugs'], only2: ['tele', 'dash', 'turret', 'summon', 'bugs', 'drake', 'inferno'],
    /* 드래곤 (README 426, 2026-11-27 사용자 "대마술사는 드래곤을 소환시켜서 변칙을" → "권장안대로 진행, 드래곤은 무적으로, 헷갈리지 않게 흑마술파 드래곤으로"): 흑마술파 드래곤(67, 검은 몸·보라 날개 — 무사의 투룡·5웨이브 우두머리의 붉은 드래곤과 구별). 맞지도 겨눠지지도 않는다.
       drake = 횡단 브레스: 예고선(warn) → 드래곤이 전장을 가로지르며(speed) 불길 띠를 남긴다(fire 초) — 전장이 둘로 갈린다. n 번(광폭이면 +1), 둘째부터는 앞의 길과 엇갈리게.
       inferno = 대브레스(광폭에 들어갈 때 한 번): 드래곤이 내려앉아 charge 초 숨을 모은 뒤 전장 전체를 태운다 — 보스 곁(near 안)만 안전, 밖에 있으면 한 대의 hitK 배 */
    drake: { id: 67, warn: 1, speed: 430, fire: 3.4, n: 2, body: 34, rest: 0.9, gap: q('drakegap', 120) },   /* 670번(사용자 "보스전에서 날아오는 용의 줄이 1줄인데 3줄로 해서 더 어렵게"): 한 번에 나란한 세 줄(가운데 = 주인공을 지나는 길, 양옆 gap 만큼) */ inferno: { land: 0.9, charge: 4.5, hitK: 2.5, out: 0.9 },
    /* 곤충 사출 (README 418, 2026-11-27 사용자 "거울전쟁의 곤충류(개미 등)를 패턴으로 — 닿으면 폭발(좀비)" · "걔네들은 무적이어서 투사체와 같은 취급" · "탄막과 안 겹치도록, 난이도는 너무 어렵지 않게" · "사출되면 주인공을 따라가진 않고 퇴장"): 보스가 곤충을 부채꼴로 내보낸다 — 곧게 기어가 전장 밖으로 나가고, 맞지도 겨눠지지도 않는다. 이 패턴 동안에는 탄이 없다. kinds = [유닛, 걸음, 터지는 거리], every·n = 단계(1부 0~3 / 2부는 광폭이면 3, 아니면 1)별 값 */
    bugs: { kinds: [[68, 120, 20], [69, 150, 18], [70, 88, 26]], every: [1.5, 1.35, 1.2, 1.1], n: [4, 5, 5, 6], spread: 0.36, arm: 56 },
    dur: { fan: 7, ring: 8, bolt: 8, spiral: 9, wall: 9, quake: 7, orb: 7, turret: 7.5, summon: 5.5, bugs: 6.5 },
    cols: ['#ff5a48', '#ff9a3a', '#ffd23e', '#9fe08a', '#5fd0c0', '#5fb0ff', '#9c8cff', '#d07cff'], fcols: ['#e0503e', '#b26cff', '#ffc23e'] };   /* fcols = 형태별 체력 줄 색 (435번) */

  /* 시험 진입 (?boss=1): 갈래를 정하고(없으면 대도) 레벨을 올려 카드를 무작위로 채운다 — 봇·손 시험이 10분을 기다리지 않게 */
  P._bossPrep = function () {
    var D = this.D, C = CFG.BOSSF, rng = D.rng, g = 0;
    if (!this.cls) { var k = 'venom', un = CLS[k].unit || GROW.clsUnit; if (this._has(un)) this._promote(k); else this.cls = k; }
    while (this.lv < C.lv && g++ < 400) { this.exp = this.expNeed; this._gain(0); }
    g = 0; while (this.pend > 0 && g++ < 400) { var c = this._roll(), wantCls = this.cls, pk = c[0].cls ? (c.filter(function (x) { return x.cls === wantCls; })[0] || c[0]) : c[Math.floor(rng.next() * c.length)]; this._pick(pk); }
    this.hero.hp = this.hero.maxHp; this.texts = []; this.banner = null; this.cards = null; this.lvGain = null; this.guide = false; this.t = CFG.TIME - 0.01;
  };
  /* 10분을 버틴 뒤의 선택 (README 421, 2026-11-27 사용자 "10분을 클리어하면 보스전 할지 말지 선택 UI — 그만하기 누르면 클리어 카드, 보스전 진입 하면 보스전으로"): 게임이 멈추고 두 단추. 그만하기 = 예전의 10분 완주 그대로 */
  P._drawBossAsk = function () {
    var D = this.D, ctx = D.ctx, W = D.W, H = D.H, A = this.bossAsk, k = Math.min(1, A.t / 0.3), pw = Math.min(W - 20, 344), ph = 372, px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2) - 10 + Math.round((1 - k) * 14), cx = W / 2, i, self = this;
    ctx.globalAlpha = k; ctx.fillStyle = 'rgba(4,6,10,.7)'; ctx.fillRect(0, 0, W, H); D._plate(px, py, pw, ph, 8, false);
    /* 축하: 금빛 제목 + 반짝이는 빛 알갱이 (422번, 2026-11-27 사용자 "10분 클리어 시 축하 메시지창과 함께 보스전 여부 — 지금은 너무 UI 가 단촐해" + 참고 화면: 리본 제목·정보 칸·보스 그림 칸·아래 두 단추) */
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (i = 0; i < 14; i++) { var ga = i * 2.4 + 0.7, gx = cx + Math.cos(ga) * (pw * 0.2 + (i * 37) % (pw * 0.26)), gy = py + 34 + Math.sin(ga * 1.7) * 22, gt = (A.t * 1.3 + i * 0.37) % 1, gs = Math.sin(gt * 3.1416) * (2.5 + (i % 3)); ctx.fillStyle = 'rgba(255,225,130,' + (0.8 * Math.sin(gt * 3.1416)).toFixed(3) + ')'; ctx.fillRect(gx - gs, gy - 0.5, gs * 2, 1); ctx.fillRect(gx - 0.5, gy - gs, 1, gs * 2); } ctx.restore();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.font = 'bold 25px MWFont,sans-serif'; ctx.strokeText('축하합니다!', cx, py + 32); ctx.fillStyle = '#ffd36e'; ctx.fillText('축하합니다!', cx, py + 32);
    ctx.font = 'bold 15px MWFont,sans-serif'; ctx.fillStyle = '#ffe9b0'; ctx.fillText('10분 생존 완주', cx, py + 60);
    ctx.font = '12px MWFont,sans-serif'; ctx.fillStyle = '#c9cfdd'; ctx.fillText('처치 ' + this.kills + '   ·   레벨 ' + this.lv + (this.cls ? '   ·   ' + CLS[this.cls].name : ''), cx, py + 82);
    /* 보스전 안내 칸 */
    var ix = px + 14, iy = py + 112, iw = pw - 28, ih = 176; ctx.fillStyle = 'rgba(0,0,0,.42)'; ctx.fillRect(ix, iy, iw, ih); ctx.strokeStyle = '#a8823a'; ctx.lineWidth = 1; ctx.strokeRect(ix + 0.5, iy + 0.5, iw - 1, ih - 1);
    var rw = 132, rh = 26, rx = Math.round(cx - rw / 2), ry = iy - 13, rg = ctx.createLinearGradient(0, ry, 0, ry + rh); rg.addColorStop(0, '#c8301e'); rg.addColorStop(1, '#7c1408'); ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(rx - 10, ry); ctx.lineTo(rx + rw + 10, ry); ctx.lineTo(rx + rw + 2, ry + rh / 2); ctx.lineTo(rx + rw + 10, ry + rh); ctx.lineTo(rx - 10, ry + rh); ctx.lineTo(rx - 2, ry + rh / 2); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#e6b25a'; ctx.lineWidth = 1.5; ctx.stroke();   /* 리본 제목 */
    ctx.font = 'bold 15px MWFont,sans-serif'; ctx.fillStyle = '#fff2c8'; ctx.fillText('보 스 전', cx, ry + rh / 2 + 1);
    ctx.font = '12px MWFont,sans-serif'; ctx.fillStyle = '#dfe5f2'; ctx.fillText('세 형태로 변하는 보스가 기다립니다', cx, iy + 30);
    var tw = Math.floor((iw - 20 - 2 * 16) / 3), th = 92, ty = iy + 46, ref = BFORM[2].fr[D.types[51].anim.idle[4]], sc = 70 / ref[3];
    for (i = 0; i < 3; i++) { var tx = ix + 10 + i * (tw + 16), F = BFORM[i], T = bossType(D, i), im = D.assets.img['u' + F.id], f = T.frames[T.anim.idle[4]], last = i === 2; ctx.fillStyle = 'rgba(20,10,8,.85)'; ctx.fillRect(tx, ty, tw, th); ctx.strokeStyle = last ? '#ff6a4a' : '#8a6a2e'; ctx.lineWidth = last ? 2 : 1; ctx.strokeRect(tx + 0.5, ty + 0.5, tw - 1, th - 1);
      var tg = ctx.createRadialGradient(tx + tw / 2, ty + th - 14, 2, tx + tw / 2, ty + th - 14, tw * 0.6); tg.addColorStop(0, ['rgba(60,150,255,.35)', 'rgba(170,80,255,.35)', 'rgba(255,60,40,.4)'][i]); tg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = tg; ctx.fillRect(tx + 1, ty + 1, tw - 2, th - 2);
      if (im && im.complete && im.naturalWidth && f) { var dw = f[2] * sc, dh = f[3] * sc, bob = Math.sin(A.t * 2 + i) * 2; ctx.drawImage(im, f[0], f[1], f[2], f[3], Math.round(tx + tw / 2 - dw / 2), Math.round(ty + th - 8 - dh + bob), Math.round(dw), Math.round(dh)); }
      ctx.font = 'bold 10px MWFont,sans-serif'; ctx.fillStyle = '#c9b48a'; ctx.textAlign = 'left'; ctx.fillText((i + 1) + '단계', tx + 5, ty + 10); ctx.textAlign = 'center';
      if (last) { ctx.fillStyle = '#d8281a'; ctx.fillRect(tx + tw - 36, ty + 3, 33, 14); ctx.font = 'bold 10px MWFont,sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('BOSS', tx + tw - 19.5, ty + 10.5); }
      if (i < 2) { ctx.font = 'bold 14px MWFont,sans-serif'; ctx.fillStyle = '#e6b25a'; ctx.fillText('▶', tx + tw + 8, ty + th / 2); } }
    ctx.font = '11px MWFont,sans-serif'; ctx.fillStyle = '#9aa3b8'; ctx.fillText('쓰러져도 10분 완주는 기록됩니다', cx, iy + ih - 16);
    /* 단추: 왼쪽 그만하기 · 오른쪽 보스전 진입 */
    var by = py + ph - 68, b2 = A.stop = { x: px + 14, y: by, w: Math.round((pw - 38) * 0.42), h: 50 }, b1 = A.go = { x: b2.x + b2.w + 10, y: by, w: pw - 28 - b2.w - 10, h: 50 };
    D._plate(b2.x, b2.y, b2.w, b2.h, 6, false); ctx.font = 'bold 15px MWFont,sans-serif'; ctx.fillStyle = '#ffe9b0'; ctx.fillText('그만하기', b2.x + b2.w / 2, b2.y + b2.h / 2);
    D._plate(b1.x, b1.y, b1.w, b1.h, 6, true); ctx.strokeStyle = 'rgba(255,90,60,' + (0.55 + 0.45 * Math.sin(A.t * 6)).toFixed(3) + ')'; ctx.lineWidth = 2.5; ctx.strokeRect(b1.x + 1, b1.y + 1, b1.w - 2, b1.h - 2);
    ctx.font = 'bold 17px MWFont,sans-serif'; ctx.fillStyle = '#ff8a7a'; ctx.fillText('보스전 진입', b1.x + b1.w / 2, b1.y + b1.h / 2);
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  };
  P._bossAskTap = function (x, y) {
    var A = this.bossAsk, D = this.D; if (!A || A.t < 0.5) return;   /* 뜨자마자 눌리지 않게 (조작하던 손가락) */
    if (inBox(A.go, x, y)) { this.bossAsk = null; if (D._raceSnd) D._raceSnd('click'); this._bossEnter(); }
    else if (inBox(A.stop, x, y)) { this.bossAsk = null; if (D._raceSnd) D._raceSnd('click'); this.over = 'win'; this.overT = 0; this.stick = null; }
  };
  P._bossEnter = function () {
    this.hero.hp = this.hero.maxHp;   /* 703번(2026-12-07 사용자 "최후의 3분 → 보스방으로 넘어갈 때 체력을 full 로") */
    var D = this.D, T = D.time, h = this.hero, Z = CFG.ZOOM, C = CFG.BOSSF, hy = D.H * CFG.HERO_Y, padOn = C.dpad.on === 1 || (C.dpad.on < 0 && (('ontouchstart' in root) || (root.navigator && root.navigator.maxTouchPoints > 0))); try { this.padFold = root.localStorage.getItem('mwPadFold') === '1'; } catch (eF) { this.padFold = false; } this.padH = padOn ? (this.padFold ? C.dpad.fold : C.dpad.h) : 0; this._layout(); this.padH = 0; if (!D.assets.img[BOSS_BG_KEY]) D.assets.load(BOSS_BG_KEY, BOSS_BG); bossType(D, 0); bossType(D, 1); bossType(D, 2); this._need([92, 93, BOSS_ID, 49, 50, 68, 69, 70, 67]);
    [5, 26, 27, 32, 33, 35, 84].forEach(function (a) { var d = D.data.fx.arms[a]; (d && d.sheets || []).forEach(function (n) { D._loadFxSheet(n); }); });
    var B = this.bossF = { st: 'intro', t0: T, in0: T, c: { x: h.x, y: h.y }, l: h.x + (C.pad.l - D.W / 2) / Z, r: h.x + (D.W / 2 - C.pad.r) / Z, top: h.y + (C.pad.top - hy) / Z, bot: h.y + (this.hudBot - C.pad.bot - hy) / Z,
      u: null, seq: 0, pat: null, next: 0, rings: [], line: null, hits: {}, n: 0, farT: 0, sh: { on: false, at: 0 }, log: [], logT: 0, cast: 0, near: 0, far: 0, pad: padOn, form: Math.max(0, Math.min(2, Math.round(C.start) - 1)) };
    B.hx = h.x; B.hy = B.top + C.home;
    this.foes.forEach(function (u) { if (u.state !== 'dead') { u.state = 'dead'; u.deadT = 0; u.fade = 0; } }); this.shots = this.shots.filter(function (s) { return !s.foe; });
    this.marks = []; this.barr = null; this.shrine = null; this.rushWarn = null; this.siegeWarn = null; this.storm = null; this.cleared = true; this.wave = CFG.WAVE.list.length - 1; this.waveOn = true;
    B.warn0 = T; B.t0 = T + C.warn; this.banner = null; D._play(5064, 0.9);   /* WARNING 연출이 끝난 뒤에 보스가 나타난다 */
  };
  P._bossClear = function () { var B = this.bossF; if (!B) return; this.shots = this.shots.filter(function (s) { return !s.foe; }); this.marks = []; B.rings = []; B.n = 0; var self = this; this.foes.forEach(function (x) { if (x.bug && x.state !== 'dead') { self._fx(x.x, x.y - 8, 3); x.state = 'dead'; x.deadT = 9; x.fade = 1; } }); };   /* 화면의 탄을 지운다 — 전환·궁극기(슈팅게임의 폭탄) */
  P._bShot = function (x, y, a, v, bk, o) {
    var B = this.bossF, T = this.D.time; if (B.n >= CFG.BOSSF.cap) return null; B.n++;
    var s = { x: x, y: y, x0: x, y0: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, dmg: 1, arm: -1, foe: true, t0: T, life: 30, bk: bk, pat: B.pat ? B.pat.k : 'x', armAt: T + CFG.BOSSF.eye / Math.max(40, v) }, k;
    if (o) for (k in o) s[k] = o[k]; this.shots.push(s); return s;
  };
  /* 붙어 있으면 보스가 덜 자주 쏜다 (442번, 2026-11-27 사용자 "보스에 가까이 붙으면 투사체를 쓰는 간격을 좀 더 길게 해서 근접이 어렵지 않게"):
     패턴 안에서 무언가를 내보내는 간격(_bEvery — 탄·낙뢰 표시·곤충·충격파 모두)에 거리 배수를 곱한다. near(150, 세로로 눌린 타원) 안 = nearCd 배, near × 1.5 밖 = 1 배, 그 사이는 고르게 이어진다. 패턴의 길이·패턴 사이 쉬는 시간은 그대로라 붙어 있으면 한 패턴에서 나오는 양이 줄어든다 */
  P._bNearK = function () { var B = this.bossF, C = CFG.BOSSF, u = B && B.u, h = this.hero; if (!u || !(C.nearCd > 1) || u.x < -9000) return 1; var d = Math.hypot(h.x - u.x, (h.y - u.y) / 0.62), q = Math.max(0, Math.min(1, (d - C.near) / (C.near * 0.5))); return C.nearCd + (1 - C.nearCd) * q; };
  P._bEvery = function (p, key, sec, dt) { var n = 0, nk = this._bNearK(); if (this.bossF && this.bossF.u && this.bossF.u.shockUntil > this.D.time) dt *= 1 - SK.lench.bossK;   /* 628번: 감전된 최종 보스는 패턴의 탄·장판이 절반 빠르기로 나온다 */ p.tm[key] = (p.tm[key] == null ? 0 : p.tm[key]) - dt; while (p.tm[key] <= 0 && n < 8) { p.tm[key] += sec * nk; n++; } return n; };
  P._bMark = function (x, y, r, warn, arm, pat) { var T = this.D.time; this.marks.push({ x: x, y: y, r: r, t0: T, at: T + warn, dmg: 1, arm: arm, pat: pat, bf: 1 }); };
  P._bCast = function (sec, snd) { var B = this.bossF, T = this.D.time; B.cast0 = T; B.cast = T + (sec || 0.6); if (snd) this.D._play(snd, 0.5); };
  /* 보스가 받는 피해 (_hitFoe 가 부른다): 등장·전환·쓰러지는 동안은 0, 한 방의 상한, 토네이도 실드 */
  /* 토네이도 실드가 켜진 동안 보스 곁(near 안)에 붙어 있으면 보스의 **탄**에 맞지 않는다 (430번, 2026-11-27 사용자 "토네이도 쉴드에 붙었을 때 데미지 입는 기능은 빼 줘, 무사가 불리함"): 실드는 '멀리서는 피해 절반'이라 붙으라는 장치인데, 427번 뒤로는 붙어 선 자리가 탄에 판정이 막 생기는 자리라 피할 틈 없이 맞았다. 낙뢰·불기둥 벽·충격파·돌진·곤충·드래곤 같은 탄 아닌 것은 그대로 맞는다 */
  P._bossShelter = function () { var B = this.bossF, C = CFG.BOSSF, h = this.hero, u = B && B.u; return !!(u && B.sh.on && C.shelter && u.state !== 'dead' && u.x > -9000 && Math.hypot(h.x - u.x, (h.y - u.y) / 0.62) <= C.near); };
  /* 방어 약화 (432번, 2026-11-27 사용자 "무사 패널티를 완화하기 위한 작업: 천지파열무를 맞으면 한동안 상태이상 방어력 깎임(멜팅 아머 효과)을 부여해 주고 그걸 맞은 보스나 유닛에도 표시"):
     천지파열무의 마지막 피해를 맞고 살아남은 적은 ULT.shadow.melt.dur 초 동안 받는 피해 +melt.v (독의 '받는 피해 증가'와 따로 곱해진다). 표시: 머리 위에 금 간 방패(주황), 끝나기 1.5초 전부터 깜빡. 보스는 체력 줄 아래 글자에도 남은 초 */
  /* 상태 이상 둘 — 그림은 원작 상태 아이콘(unitState.spr → hpbar 시트), 디펜스와 같은 그림 (사용자 "멜팅 아머 아트를 그대로 차용"):
     melt  = 13 깨진 갑옷. 천지파열무에 맞음 → 받는 피해 +v (432번)
     leech = 14 붉은 심장. 환영검에 꿰뚫림 → mark.dur 초 동안 이 적을 때리면(무엇으로든) 준 피해의 mark.rate 만큼 체력 회복, 한 방에 최대 체력의 mark.cap 까지
             (433번, 2026-11-27 사용자 "환영검을 맞으면 한동안 피흡을 할 수 있게 상태이상을 걸어 줘") */
  var STATE = {
    melt: { ic: 13, name: '방어 약화', until: 'meltUntil', text: function () { var M = ULT.shadow.melt; return '천지파열무에 맞아 갑옷이 녹았습니다. 받는 피해가 ' + Math.round(M.v * 100) + '% 늘어납니다. (지속 ' + M.dur + '초 — 다시 맞으면 처음부터)'; } },
    burn: { ic: 4, name: '화상', until: 'burnUntil', text: function () { var U2 = ULT2.shadow; return '투룡의 불길에 타고 있습니다. 3초 동안 최대 체력의 ' + Math.round(U2.burnPct * 100) + '% 를 잃습니다 (공격력 기준 피해가 더 크면 그쪽).'; } },   /* 4 = 불길에 휩싸인 사람 */
    lmark: { ic: 0, red: true, name: '랜드 마커', until: 'lmUntil', text: function (u) { var S = SK.lmark; return '랜드 마커가 ' + ((u && u.lmN) || 0) + '개 붙어 있습니다(아이콘 수). ' + S.big + '개가 되면 폭발합니다 (' + S.keep + '초 동안 이 적을 때리지 않으면 사라집니다).'; } },   /* 0 = 초록 과녁. 머리 위(보스는 체력 줄 왼쪽)에 아이콘 하나 — 보스 체력 줄에는 남은 초 대신 붙은 개수 n/3 (2026-12-01 사용자 "원 3개로 하지 말고 기존 상태 이상처럼 HP 바를 가리지 않고 아이콘 1개로, 보스도 hp 바로") */
    lure: { ic: 2, red: 2, name: '도발', until: 'lureUntil', text: function () { return '미끼에 홀려 미끼를 공격합니다.'; } },   /* 489번(2026-12-03 사용자 "디코이의 범위 표시를 없애고 근처 몬스터에게 상태 이상 아이콘을 — 약간 열받는 느낌으로, 열이 피어오르는 느낌"): 2 = 피어오르는 기운(원작은 초록) → 붉게 물들임(red: 2 = 색만 바꾸고 둥글게 자르지 않는다) */
    shock: { ic: 'shock', name: '감전', until: 'shockUntil', text: function () { return '라이트닝 인챈트의 번개에 감전되었습니다. 화살·탄·마법·포격을 쓰지 못하고 걸음이 ' + Math.round((1 - SK.lench.shockSlow) * 100) + '% 느려집니다. 우두머리는 효과 절반(탄·마법이 절반만 나오고 25% 느려짐). (지속 ' + SK.lench.shockSec + '초 — 다시 걸리면 처음부터)'; } },   /* 623번: 원작 상태 아이콘 15개에 번개가 없어 새로 그린 아이콘(ICON_DRAW.shock) */
    expose: { ic: 13, red: 2, name: '약점 노출', until: 'exposeUntil', text: function () { var S = SK.stinger; return '래피드 스팅거에 찔려 약점이 드러났습니다. 받는 피해가 ' + Math.round(S.vuln * 100) + '% 늘어납니다. (지속 ' + S.vulnT + '초)'; } },   /* 754번(2026-12-08 사용자 "약점 노출에도 상태 아이콘"): 방어 약화(13 깨진 갑옷)와 같은 받는 피해 증가라 같은 그림을 붉게 물들임(red: 2). 대도의 독 단도도 같은 vuln 을 쓰므로 표시는 따로 exposeUntil */
    leech: { ic: 14, name: '흡혈 표식', until: 'leechUntil', text: function () { var M = SK.zrun.mark; return '환영검에 꿰뚫렸습니다. 이 적을 때리면 준 피해의 ' + (M.rate * 100) + '% 만큼 체력을 회복합니다 (한 방에 최대 체력의 ' + Math.round(M.cap * 100) + '% 까지). (지속 ' + M.dur + '초, 우두머리는 ' + M.bossDur + '초 — 다시 꿰뚫으면 처음부터)'; } } };
  P._stList = function (u) { var T = this.D.time, L = [], k; for (k in STATE) { var left = u[STATE[k].until] - T; if (left > 0) L.push({ k: k, ic: STATE[k].ic, left: left }); } return L; };
  P._meltMark = function (u) {   /* 적 머리 위 (보스는 체력 줄 왼쪽에 따로). 끝나기 1.5초 전부터 깜빡 */
    if (u.state === 'dead' || u.bf || !(u.meltUntil || u.leechUntil || u.burnUntil || u.lmUntil || u.lureUntil || u.shockUntil || u.exposeUntil)) return; var D = this.D, T = D.time, bl = Math.floor(T * 8) % 2, L = []; this._stList(u).forEach(function (s) { if (s.left < 1.5 && bl && s.k !== 'lure') return;   /* 도발은 깜빡이지 않는다(미끼가 3~5초뿐) */ for (var n = s.k === 'lmark' ? Math.max(1, u.lmN || 1) : 1; n > 0; n--) L.push(s); });   /* 459번(2026-12-01 사용자 "여러 대 맞을수록 단순히 옆에 아이콘을 나열"): 랜드 마커는 붙은 개수만큼 */
    if (!L.length) return;   /* 458번(2026-12-01 사용자 "상태이상이 hp바와 간섭 — hp바 맨 우측에" · "무사가 건 상태이상도 같은 위치에, 아이콘도 더 작게 전부 통일"): 머리 위 가운데(18px) → 체력 줄 오른쪽 끝, 레벨 숫자 뒤에 작게(ST_SZ) 나란히 */
    var HB = root.MW && root.MW.hpbar, hb = HB && (HB.units[u.t.id] || HB.units[0]), bw = hb ? hb[1] : 27, bs = u.boss ? (u.mini ? CFG.MINI.scale : CFG.BOSS.scale) : 1, sx = u.x + ((bw >> 1) + 4 + String(u.level || 1).length * 5 + 2) * bs, sy = u.y - ((u.headY || 40) + 5) * bs - ST_SZ / 2, self = this; if (!u.boss) { sx = u.x - (L.length * (ST_SZ + 1) - 1) / 2; sy = u.y - (u.headY || 40) - 3 - ST_SZ; }   /* 체력 줄이 없는 보통 적은 머리 바로 위 가운데에 작게 */
    L.forEach(function (st, i) { self._stIcon(st.ic, Math.round(sx + i * (ST_SZ + 1)), Math.round(sy), ST_SZ, STATE[st.k].red); });
  };
  var ST_SZ = q('stsz', 11), ST_RED = {};   /* 상태 아이콘 크기(적 머리·보스 체력 줄 모두 같게) · 붉게 물들인 아이콘(랜드 마커 — 초록 과녁의 빨강·초록을 바꾼다) */
  /* 623번 감전 아이콘 → 624번(사용자 "감전 아이콘이 너무 깔끔해, 뭉개 주고 차라리 심장박동의 오실로스코프 같은 느낌의 파란 선으로"): 원작 상태 아이콘처럼 15×15 로 그리고(가장자리가 번진다) 크게 쓸 때도 픽셀째 키운다 — 짙은 남색 둥근 바탕에 어두운 테, 가운데를 가로지르는 파란 심전도 선(평평 → 위아래로 튀는 뾰족 → 평평)과 푸른 번짐 */
  var ICON_DRAW = { shock: function (g, Z) { var k = Z / 15; g.scale(k, k); var bg = g.createRadialGradient(7.5, 7, 0, 7.5, 7.5, 7.5); bg.addColorStop(0, '#1a2e64'); bg.addColorStop(1, '#050a1c'); g.fillStyle = bg; g.beginPath(); g.arc(7.5, 7.5, 7, 0, 6.2832); g.fill(); g.lineWidth = 1; g.strokeStyle = '#2a4474'; g.stroke();
      var P0 = [[1.2, 8.2], [3, 8.2], [3.9, 7], [4.8, 8.2], [5.8, 8.2], [6.9, 3.2], [8.4, 12.2], [9.6, 8.2], [11, 8.2], [12, 6.9], [13, 8.2], [13.8, 8.2]], j;   /* 두 번 뛰는 심전도: 작은 혹 → 크게 위·아래 → 작은 혹 */
      var line = function (w, col) { g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = w; g.strokeStyle = col; g.beginPath(); for (j = 0; j < P0.length; j++) g[j ? 'lineTo' : 'moveTo'](P0[j][0], P0[j][1]); g.stroke(); };
      line(2.6, 'rgba(50,120,255,.4)'); line(1.3, '#3d9bff'); line(0.55, '#e4f4ff'); } }, ICON_CV = {};
  function slowK(u, T) { return Math.min(u.slowUntil > T ? SK.mouse.slow : 1, u.shockUntil > T ? (u.boss ? 1 - (1 - SK.lench.shockSlow) * SK.lench.bossK : SK.lench.shockSlow) : 1); }   /* 628번: 우두머리는 감속도 절반(50% → 25%) */
  function shockOK(u, T, rng) { return u.shockUntil > T && (!u.boss || rng.next() < SK.lench.bossK); }   /* 감전으로 이번 탄·마법이 불발하나 — 우두머리는 절반만 (628번) */   /* 적 걸음 배율: 덫(쥐덫)의 감속 · 감전(627번) 중 더 느린 쪽 */
  P._stIcon = function (ic, x, y, sz, red) { if (typeof ic === 'string') { var cvI = ICON_CV[ic]; if (!cvI) { try { cvI = root.document.createElement('canvas'); cvI.width = cvI.height = 30; ICON_DRAW[ic](cvI.getContext('2d'), 30);   /* 30×30 로 그려 픽셀째 키운다 — 15 에서는 심전도가 + 자로 뭉개졌다 */ } catch (e) { cvI = 1; } ICON_CV[ic] = cvI; } if (cvI !== 1) { var cI = this.D.ctx, smI = cI.imageSmoothingEnabled; cI.imageSmoothingEnabled = false; cI.drawImage(cvI, x, y, sz, sz); cI.imageSmoothingEnabled = smI; } return; }
    var HB = root.MW && root.MW.hpbar, im = this.D.assets.get('hpbar'), f = HB && HB.states && HB.states[ic]; if (!f || !im) return; var c = this.D.ctx, sm = c.imageSmoothingEnabled, src = im, fx = f[0], fy = f[1], rw = 0;
    if (red) { if (!ST_RED[ic]) { var noCut = red === 2; try { var cv = root.document.createElement('canvas'); cv.width = f[2]; cv.height = f[3]; var cc = cv.getContext('2d'); cc.drawImage(im, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]); var id = cc.getImageData(0, 0, f[2], f[3]), d = id.data, i; for (i = 0; i < d.length; i += 4) { var r0 = d[i], px = (i / 4) % f[2], py = Math.floor(i / 4 / f[2]); d[i] = d[i + 1]; d[i + 1] = r0; if (!noCut && Math.hypot(px - 7, py - 7) > 7.6) d[i + 3] = 0; }   /* 459번(사용자 "손잡이 같이 달린 모양 말고 동그란 원 모양만"): 과녁(가운데 7,7 · 반지름 7.5) 밖의 손잡이를 지운다 */ cc.putImageData(id, 0, 0); ST_RED[ic] = cv; } catch (e) { ST_RED[ic] = 1; } } if (ST_RED[ic] !== 1) { src = ST_RED[ic]; fx = 0; fy = 0; rw = red === 2 ? 0 : 15; } }   /* 원만 남긴 그림은 15×15 를 꽉 채워 그린다 */
    c.imageSmoothingEnabled = false; c.drawImage(src, fx, fy, rw || f[2], rw || f[3], x, y, sz, sz); c.imageSmoothingEnabled = sm; };
  /* 상태 이상 설명 판 (스킬 칸을 꾹 눌렀을 때의 판과 같은 모양·자리): 보스 체력 줄 왼쪽의 아이콘을 누르면 뜬다. 떠 있는 동안 게임은 멈춘다 */
  P._drawStInfo = function (k) {
    var D = this.D, ctx = D.ctx, W = D.W, H = D.H, ST = STATE[k], B = this.bossF, u = B && B.u, left = u ? Math.max(0, Math.ceil(u[ST.until] - D.time)) : 0, pw = Math.min(W - 24, 350), px = Math.round((W - pw) / 2);
    ctx.fillStyle = 'rgba(4,6,10,.6)'; ctx.fillRect(0, 0, W, H); ctx.font = '12px MWFont,sans-serif';
    var cur = D._wrap(ST.text(u), pw - 36), ph = 70 + cur.length * 17 + 30, py = Math.round(this.slots[0].y - 44 - ph), y;
    D._plate(px, py, pw, ph, 7, false); this._stIcon(ST.ic, px + 16, py + 15, 36);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = 'bold 17px MWFont,sans-serif'; ctx.fillStyle = '#ffe9b0'; ctx.fillText(ST.name, px + 62, py + 26);
    ctx.font = 'bold 11px MWFont,sans-serif'; ctx.fillStyle = '#ff9a6a'; ctx.fillText('상태 이상  ·  남은 시간 ' + left + '초', px + 62, py + 46);
    ctx.font = '12px MWFont,sans-serif'; ctx.fillStyle = '#dfe6f5'; y = py + 74; cur.forEach(function (ln) { ctx.fillText(ln, px + 18, y); y += 17; });
    ctx.textAlign = 'center'; ctx.font = '11px MWFont,sans-serif'; ctx.fillStyle = '#7b8397'; ctx.fillText('아무 곳이나 누르면 닫힙니다', W / 2, py + ph - 16); ctx.textAlign = 'left';
  };
  P._bossDmgIn = function (u, dmg) {
    var B = this.bossF, C = CFG.BOSSF, h = this.hero; if (!B || B.st === 'intro' || B.st === 'shift' || B.st === 'dead') return 0;
    var d = Math.hypot(h.x - u.x, (h.y - u.y) / 0.62), near = d <= C.near; dmg = Math.min(dmg, u.life0 * C.maxHit);
    if (B.sh.on && C.shield.hp > 0) { B.sh.hp -= dmg; u.hitT = this.D.time; if (this.D.time - (B.shTx || -9) > 0.25) { B.shTx = this.D.time; this._text(u.x + (this.D.rng.next() - 0.5) * 30, u.y - u.headY - 6, String(Math.round(dmg)), '#9fd8ff'); }   /* 막이 받은 피해는 푸른 숫자로 (0.25초에 하나) */
      if (B.sh.hp <= 0) { B.sh.on = false; B.sh.at = this.D.time + C.shield.off; this.D._play(5064, 0.5); this.bursts.push({ x: u.x, y: u.y - 40, t0: this.D.time, a: 0, k: 'e', life: 0.5, r: 70, c: '170,220,255' }); } return 0; }
    if (B.sh.on && !near && C.shield.k < 1) { dmg *= C.shield.k; if (this.D.time - (B.shTx || -9) > 1.2) { B.shTx = this.D.time; this._text(u.x, u.y - u.headY - 6, '실드 — 멀리서는 절반', '#9fd8ff'); } }
    if (near) B.near += dmg; else B.far += dmg; return dmg;
  };
  P._bossBugs = function (p, dt, k) {
    var B = this.bossF, G = CFG.BOSSF.bugs, D = this.D, T = D.time, h = this.hero, u = B.u, n = this._bEvery(p, 'a', G.every[k], dt), i;
    while (n-- > 0) { var kd = G.kinds[(p.w = (p.w || 0) + 1) % G.kinds.length], cnt = G.n[k] - (kd[0] === 70 ? 1 : 0), a0 = Math.atan2(h.y - u.y, h.x - u.x) + (D.rng.next() - 0.5) * 0.2; if (!this._has(kd[0])) continue; this._bCast(0.45, 5018);
      for (i = 0; i < cnt; i++) { var a = a0 + (i - (cnt - 1) / 2) * G.spread, ca = Math.cos(a), sa = Math.sin(a), b = this._unit(kd[0], 1, u.x + ca * 18, u.y + sa * 12); b.life = b.life0 = 1; b.boom = null; b.act = null; b.noDrop = true; b.rush = { vx: ca * kd[1], vy: sa * kd[1], until: T + 12 }; b.bug = { r: kd[2], armAt: T + G.arm / kd[1] }; b.state = 'move'; b.cd = 0; D._faceVec(b, ca, sa, true); this.foes.push(b); } }
  };
  P._bossDragon = function (x, y, vx, vy, until, r) { var D = this.D, G = CFG.BOSSF.drake, u = this._unit(G.id, 1, x, y); u.life = u.life0 = 1; u.boom = null; u.act = null; u.noDrop = true; u.rush = { vx: vx, vy: vy, until: until }; u.bug = { keep: true, r: r, armAt: 0 }; u.state = 'move'; u.cd = 0; D._faceVec(u, vx || 0, vy || 1, true); this.foes.push(u); return u; };
  P._bossDrake = function (p, t, dt, e) {
    var B = this.bossF, C = CFG.BOSSF, G = C.drake, I = C.inferno, D = this.D, T = D.time, rng = D.rng, h = this.hero, u = B.u, i;
    if (p.k === 'drake') {
      if (!this._has(G.id)) { p.done = true; return; }
      if (!p.ph) { p.ph = 'aim'; p.i = 0; p.at = 0; this._bCast(0.8, 5018); }
      if (p.ph === 'aim') { if (!p.at) { var a = p.i === 0 ? (rng.next() < 0.5 ? 0 : 3.1416) + (rng.next() - 0.5) * 0.5 : p.a + 1.5708 + (rng.next() - 0.5) * 0.5, ca = Math.cos(a), sa = Math.sin(a), L = 520, mx = Math.max(B.l + 40, Math.min(B.r - 40, h.x)), my = Math.max(B.top + 60, Math.min(B.bot - 30, h.y)); p.a = a;   /* 주인공이 서 있는 곳을 지나는 길 — 첫 번은 가로에 가깝게, 다음은 그 길과 엇갈리게 */
          p.x0 = mx - ca * L; p.y0 = my - sa * L; p.x1 = mx + ca * L; p.y1 = my + sa * L; p.at = T + G.warn * (e ? 0.8 : 1); var dnx = -sa, dny = ca; p.offs = [0, -G.gap, G.gap]; B.line = { x0: p.x0, y0: p.y0, x1: p.x1, y1: p.y1, t0: T, at: p.at, more: [G.gap, -G.gap].map(function (o) { return { x0: p.x0 + dnx * o, y0: p.y0 + dny * o, x1: p.x1 + dnx * o, y1: p.y1 + dny * o, t0: T, at: p.at }; }) }; }
        if (T >= p.at) { p.ph = 'go'; B.line = null; var ca2 = Math.cos(p.a), sa2 = Math.sin(p.a), self3 = this; p.drs = (p.offs || [0]).map(function (o) { var x3 = p.x0 - sa2 * o, y3 = p.y0 + ca2 * o; return { dr: self3._bossDragon(x3, y3, ca2 * G.speed, sa2 * G.speed, T + 1040 / G.speed, G.body), drop: 0, lx: x3, ly: y3 }; }); p.dr = p.drs[0].dr; D._play(5049, 0.6); } }
      else if (p.ph === 'go') { var alive = false; for (var di = 0; di < p.drs.length; di++) { var dq = p.drs[di], dr = dq.dr; if (!dr || dr.state === 'dead') continue; alive = true;   /* 670번: 세 마리 각각 불길을 남긴다 */
          dq.drop += Math.hypot(dr.x - dq.lx, dr.y - dq.ly); dq.lx = dr.x; dq.ly = dr.y; while (dq.drop >= 20) { dq.drop -= 20; if (dr.x > B.l && dr.x < B.r && dr.y > B.top && dr.y < B.bot) this._bShot(dr.x, dr.y - 4, 0, 0, 'flame', { life: G.fire, armAt: T + 0.25, pat: 'drake', big: 1.8 }); } } if (!alive) { p.ph = 'rest'; p.at = T + G.rest; } }
      else if (T >= p.at) { if (++p.i >= G.n + e) p.done = true; else { p.ph = 'aim'; p.at = 0; } }
      return; }
    /* 대브레스 */
    if (!p.ph) { p.ph = 'land'; if (u.x < -9000) { u.x = B.c.x; u.y = B.top + (B.bot - B.top) * 0.45; } u.ghostA = null; this._bossClear(); B.line = null; this.banner = { s: '대브레스 — 보스 곁으로!', t0: T, col: '#ff6a5a' }; D._play(5064, 0.9);
      if (this._has(G.id)) { p.dr = this._bossDragon(B.c.x, B.top + 6, 0, 0, T + I.land + I.charge + I.out + 0.5, 0); p.dr.ghostA = 0; } }
    if (p.dr) { p.dr.ghostA = t < I.land ? t / I.land : t > I.land + I.charge ? Math.max(0, 1 - (t - I.land - I.charge) / I.out) : 1; D._faceVec(p.dr, 0, 1, true); }
    p.k2 = Math.max(0, Math.min(1, (t - I.land) / I.charge));   /* 바닥이 달아오르는 정도 (_bossGround) */
    if (!p.fired && t >= I.land + I.charge) { p.fired = true; this.flashT = T; this.shakeUntil = T + 0.7; this.shakeLen = 0.7; this.shakeAmp = 7; D._play(5050, 0.9);
      for (i = 0; i < 9; i++) this._fx(B.l + 40 + (i % 3) * ((B.r - B.l - 80) / 2), B.top + 60 + Math.floor(i / 3) * ((B.bot - B.top - 90) / 2), 27);
      if (Math.hypot(h.x - u.x, (h.y - u.y) / 0.62) > C.near) { B.src = 'inferno'; B.hitK = I.hitK; this._hitHero(1); } }
    if (t >= I.land + I.charge + I.out) p.done = true;
  };
  /* 1부 패턴 — p = { k, t0, tm, … }, t = 패턴이 시작된 뒤 흐른 시간, k = 단계 0~3 (체력 85·70·60% 에서 오른다) */
  P._bossP1 = function (p, t, dt, k) {
    var B = this.bossF, C = CFG.BOSSF, D = this.D, rng = D.rng, h = this.hero, u = B.u, ox = u.x, oy = u.y - B.chest, aim = Math.atan2(h.y - h.headY * 0.5 - oy, h.x - ox), n, i, j, self = this;
    if (p.k === 'bugs') { this._bossBugs(p, dt, k); return; }   /* 곤충 사출: 탄 없이 (겹치는 고리탄도 쉰다) */
    if (p.k === 'fan') { n = this._bEvery(p, 'a', [0.6, 0.5, 0.45, 0.4][k], dt); while (n-- > 0) { var fn = [5, 7, 9, 9][k]; this._bCast(0.35, 5049); for (i = 0; i < fn; i++) this._bShot(ox, oy, aim + (i - (fn - 1) / 2) * 0.22, 135, 'fire'); }
      n = this._bEvery(p, 'b', [1.3, 1.1, 1, 0.9][k], dt); while (n-- > 0) for (i = 0; i < 12; i++) this._bShot(ox, oy, aim + 0.26 + i * 6.2832 / 12, 88, 'dark'); }   /* 조준 부채꼴 (파이어 볼) */
    else if (p.k === 'spiral') { if (p.a == null) { p.a = aim; p.dir = 1; } if (!p.flip && t > C.dur.spiral / 2) { p.flip = 1; p.dir = -1; } n = this._bEvery(p, 'a', 0.09, dt); var arms = [3, 4, 5, 6][k];   /* 회전 나선 (플레임 윈드) — 도중에 회전 방향이 바뀐다 */
      while (n-- > 0) { for (j = 0; j < arms; j++) this._bShot(ox, oy, p.a + j * 6.2832 / arms, 86, 'dark'); p.a += 0.19 * p.dir; } if (!(D.time < B.cast)) this._bCast(0.7); }
    else if (p.k === 'ring') { if (p.g == null) p.g = aim; n = this._bEvery(p, 'a', [1.3, 1.15, 1, 0.9][k], dt);   /* 전방위 고리탄 — 틈 하나, 겹마다 틈이 어긋난다. 1단계부터는 멀리 가서 둘로 갈라진다(분열탄) */
      while (n-- > 0) { var rn = [26, 30, 34, 38][k]; this._bCast(0.4, 5049); for (i = 0; i < rn; i++) { var ra = i * 6.2832 / rn + p.g; if (Math.abs(Math.atan2(Math.sin(ra - p.g), Math.cos(ra - p.g))) < 0.3) continue; this._bShot(ox, oy, ra, 82, 'ice', k >= 1 ? { split: { d: 210, n: 2, da: 0.13 } } : null); } p.g += 0.8 * (p.w = -(p.w || -1)); } }
    else if (p.k === 'bolt') { n = this._bEvery(p, 'a', [1.6, 1.4, 1.25, 1.1][k], dt);   /* 낙뢰 격자 (썬더 스톰): 화면의 칸 대부분에 예고 원 — 안전지대는 주인공 근처 어딘가, 매번 바뀐다 */
      while (n-- > 0) { var cw = 64, ch = 40, sx = Math.max(B.l + 50, Math.min(B.r - 50, h.x + (rng.next() - 0.5) * 220)), sy = Math.max(B.top + 40, Math.min(B.bot - 30, h.y + (rng.next() - 0.5) * 160)), pr = [0.6, 0.7, 0.78, 0.82][k], bx, by; this._bCast(0.5, 5105);
        for (bx = B.l + cw / 2; bx < B.r; bx += cw) for (by = B.top + ch / 2; by < B.bot; by += ch) { if (Math.hypot(bx - sx, (by - sy) / 0.62) < 78 || rng.next() > pr) continue; this._bMark(bx, by, 30, 0.95, 84, 'bolt'); } } }
    else if (p.k === 'wall') { if (p.gx == null) { p.gx = h.x; p.row = 0; } n = this._bEvery(p, 'a', 0.42, dt);   /* 불기둥 벽 (플레임 헬의 불길): 가로줄이 위에서 아래로 차례로 터지며 쓸고 내려온다 — 줄마다 한 군데 틈, 틈은 조금씩 옮겨 간다 */
      while (n-- > 0) { var wy = B.top + 26 + p.row * 44, gw = [74, 66, 60, 54][k], wx; if (wy > B.bot - 6) { p.row = 0; wy = B.top + 26; p.gx = Math.max(B.l + 50, Math.min(B.r - 50, h.x + (rng.next() - 0.5) * 120)); this._bCast(0.5, 5050); }
        for (wx = B.l + 14; wx < B.r; wx += 40) if (Math.abs(wx - p.gx) > gw / 2 + 12) this._bMark(wx, wy, 24, 0.85, 26, 'wall'); p.row++; p.gx = Math.max(B.l + 50, Math.min(B.r - 50, p.gx + (rng.next() - 0.5) * 68)); }
      n = this._bEvery(p, 'b', [1.1, 0.9, 0.8, 0.7][k], dt); while (n-- > 0) for (i = -1; i <= 1; i++) this._bShot(ox, oy, aim + i * 0.5, 100, 'fire'); }
    else if (p.k === 'quake') { n = this._bEvery(p, 'a', [1.6, 1.4, 1.2, 1][k], dt); while (n-- > 0) { var qg = rng.next() * 6.2832; this._bCast(0.6, 5057); this._fx(u.x, u.y - 6, 33); B.rings.push({ x: u.x, y: u.y, r: 24, v: 150, max: 560, g: [qg, qg + 3.1416], gw: 0.5 }); }   /* 충격파 고리 (어쓰 퀘이크): 퍼져 나가는 고리 — 틈 둘, 축지법으로 넘을 수도 있다 */
      n = this._bEvery(p, 'b', 0.8, dt); while (n-- > 0) for (i = -2; i <= 2; i++) this._bShot(ox, oy, aim + i * 0.3, 130, 'fire'); }
    else if (p.k === 'orb') { n = this._bEvery(p, 'a', 3, dt); while (n-- > 0) { this._bCast(0.5, 5049); for (i = 0; i < 2 + (k >= 2 ? 1 : 0); i++) { if (B.n >= C.cap) break; B.n++; var oa = aim + (i - 1) * 0.9; this.shots.push({ x: ox, y: oy, vx: Math.cos(oa) * CFG.MAGIC.orb.speed, vy: Math.sin(oa) * CFG.MAGIC.orb.speed, dmg: 1, arm: -1, foe: true, t0: D.time, life: 5.5, mg: 'orb', pat: 'orb', bfx: 1 }); } }   /* 느린 유도 구슬 + 냉기탄(맞으면 감속) */
      n = this._bEvery(p, 'c', 1.4, dt); while (n-- > 0) for (i = 0; i < 16; i++) this._bShot(ox, oy, i * 6.2832 / 16 + t * 0.7, 70, 'ice');
      n = this._bEvery(p, 'b', [0.45, 0.4, 0.35, 0.3][k], dt); while (n-- > 0) { if (B.n >= C.cap) break; B.n++; this.shots.push({ x: ox, y: oy, vx: Math.cos(aim) * 150, vy: Math.sin(aim) * 150, dmg: 1, arm: -1, foe: true, t0: D.time, life: 6, mg: 'frost', pat: 'orb', bfx: 1, armAt: D.time + C.eye / 150 }); } }
    if (k >= 1 && p.k !== 'ring' && p.k !== 'spiral') { n = this._bEvery(p, 'z', 2.2, dt); while (n-- > 0) for (i = 0; i < 18; i++) this._bShot(ox, oy, i * 6.2832 / 18 + t, 58, 'dark', { pat: 'over' }); }   /* 1단계부터: 느린 고리탄이 겹친다 */
  };
  /* 2부 패턴 — e = 광폭(체력 20% 이하)이면 1 */
  P._bossP2 = function (p, t, dt, e) {
    var B = this.bossF, C = CFG.BOSSF, D = this.D, T = D.time, rng = D.rng, h = this.hero, u = B.u, ox = u.x, oy = u.y - C.chest, aim = Math.atan2(h.y - h.headY * 0.5 - oy, h.x - ox), n, i, cl = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
    if (p.k === 'bugs') { this._bossBugs(p, dt, e ? 3 : 1); if (t >= C.dur.bugs) p.done = true; return; }   /* 곤충 사출: 이 동안에는 광폭의 낙뢰도 쉰다 */
    if (p.k === 'drake' || p.k === 'inferno') { this._bossDrake(p, t, dt, e); return; }   /* 드래곤: 탄·광폭의 낙뢰는 쉰다 */
    if (p.k === 'tele') {   /* 순간이동 강타 (텔레포테이션 + 어쓰 퀘이크): 사라짐 → 주인공 자리에 예고 원 → 나타나며 터지고 둘레로 탄 */
      if (!p.ph) { p.ph = 'out'; p.at = T + 0.35; p.i = 0; D._play(5018, 0.5); }
      if (p.ph === 'out') { u.ghostA = Math.max(0, (p.at - T) / 0.35); if (T >= p.at) { p.ph = 'wait'; p.x = cl(h.x, B.l + 30, B.r - 30); p.y = cl(h.y, B.top + 50, B.bot - 10); p.at = T + 0.85; this._bMark(p.x, p.y, 62, 0.85, 33, 'tele'); u.x = -9999; } }
      else if (p.ph === 'wait') { if (T >= p.at) { p.ph = 'rest'; p.at = T + 0.7; u.x = p.x; u.y = p.y; u.ghostA = null; this._bCast(0.5, 5057); var tn = e ? 24 : 18; for (i = 0; i < tn; i++) { this._bShot(u.x, u.y - C.chest, i * 6.2832 / tn, 120, 'fire', { armAt: T + 0.3 }); this._bShot(u.x, u.y - C.chest, (i + 0.5) * 6.2832 / tn, 70, 'dark', { armAt: T + 0.45 }); } } }
      else if (T >= p.at) { if (++p.i >= 4 + e) p.done = true; else { p.ph = 'out'; p.at = T + 0.35; D._play(5018, 0.4); } } }
    else if (p.k === 'dash') {   /* 관통 돌진: 예고선 → 화면을 가로지른다(닿으면 맞는다) → 지나간 자리에 불길이 남는다 */
      if (!p.ph) { p.ph = 'aim'; p.i = 0; p.at = 0; }
      if (p.ph === 'aim') { if (!p.at) { var dx = h.x - u.x, dy = h.y - u.y, dd = Math.hypot(dx, dy) || 1, ux = dx / dd, uy = dy / dd, len = 900; if (ux > 0.001) len = Math.min(len, (B.r - 24 - u.x) / ux); else if (ux < -0.001) len = Math.min(len, (B.l + 24 - u.x) / ux); if (uy > 0.001) len = Math.min(len, (B.bot - 8 - u.y) / uy); else if (uy < -0.001) len = Math.min(len, (B.top + 44 - u.y) / uy); len = Math.max(40, len);
          p.x0 = u.x; p.y0 = u.y; p.x1 = u.x + ux * len; p.y1 = u.y + uy * len; p.at = T + (e ? 0.6 : 0.75); B.line = { x0: p.x0, y0: p.y0, x1: p.x1, y1: p.y1, t0: T, at: p.at }; D._faceVec(u, dx, dy, true); }
        if (T >= p.at) { p.ph = 'go'; p.hit = false; p.drop = 0; B.line = null; D._play(5049, 0.5); } }
      else if (p.ph === 'go') { var gx = p.x1 - u.x, gy = p.y1 - u.y, gd = Math.hypot(gx, gy), st = 560 * dt; u.state = 'move'; u.walkT += dt * 2;
        if (gd <= st) { u.x = p.x1; u.y = p.y1; p.ph = 'rest'; p.at = T + 0.45; } else { u.x += gx / gd * st; u.y += gy / gd * st; p.drop += st; if (p.drop >= 22) { p.drop = 0; this._bShot(u.x, u.y - 6, 0, 0, 'flame', { life: 3.4, armAt: T + 0.3 }); } }
        if (!p.hit && Math.hypot(h.x - u.x, (h.y - u.y) / 0.62) < 36) { p.hit = true; B.src = 'dash'; this._hitHero(1); } }
      else if (T >= p.at) { if (++p.i >= 4 + e) p.done = true; else { p.ph = 'aim'; p.at = 0; } } }
    else if (p.k === 'turret') {   /* 움직이는 포대: 전장 둘레를 돌며 안쪽으로 쏜다 */
      if (p.wp == null) { p.pts = [[B.l + 46, B.top + 60], [B.r - 46, B.top + 60], [B.r - 46, B.bot - 30], [B.l + 46, B.bot - 30]]; var bi = 0, bd = 1e9; for (i = 0; i < 4; i++) { var pd = Math.hypot(p.pts[i][0] - u.x, p.pts[i][1] - u.y); if (pd < bd) { bd = pd; bi = i; } } p.wp = bi; }
      var tx = p.pts[p.wp][0] - u.x, ty = p.pts[p.wp][1] - u.y, td = Math.hypot(tx, ty), ts = (e ? 150 : 120) * dt; if (td <= ts) p.wp = (p.wp + 1) % 4; else { u.x += tx / td * ts; u.y += ty / td * ts; } u.state = 'move'; u.walkT += dt;
      n = this._bEvery(p, 'a', e ? 0.4 : 0.5, dt); while (n-- > 0) for (i = -1; i <= 1; i++) this._bShot(ox, oy, aim + i * 0.26, 140, 'fire');
      n = this._bEvery(p, 'b', 0.1, dt); while (n-- > 0) this._bShot(ox, oy, rng.next() * 6.2832, 80, 'dark');
      if (t >= C.dur.turret) p.done = true; }
    else if (p.k === 'summon') {   /* 포대 소환: 구석에 흑마술사·요마술사 — 보스는 그동안 고리탄 */
      if (!p.ph) { p.ph = 1; var alive = this.foes.filter(function (x) { return x.bfMin && x.state !== 'dead'; }).length, want = Math.min(4 - alive, 2 + e), cs = [[B.l + 30, B.top + 50], [B.r - 30, B.top + 50], [B.l + 30, B.bot - 20], [B.r - 30, B.bot - 20]], sid = this._has(50) && e ? 50 : 49; this._bCast(0.8, 5018);
        for (i = 0; i < want && this._has(sid); i++) { var su = this._spawn(sid, 0.3, cs[(i + Math.floor(rng.next() * 4)) % 4], true); if (su) { su.bfMin = true; su.noDrop = true; su.boom = null; this._fx(su.x, su.y - 8, 3); } } p.g = aim; }
      n = this._bEvery(p, 'a', e ? 1 : 1.2, dt); while (n-- > 0) { this._bCast(0.4, 5049); for (i = 0; i < 24; i++) { var sa = i * 6.2832 / 24 + p.g; if (Math.abs(Math.atan2(Math.sin(sa - p.g), Math.cos(sa - p.g))) < 0.34) continue; this._bShot(ox, oy, sa, 90, 'ice'); } p.g += 0.9; }
      if (t >= C.dur.summon) p.done = true; }
    if (e) { n = this._bEvery(p, 'z', 2.2, dt); while (n-- > 0) this._bMark(h.x, h.y, 38, 0.8, 84, 'rage'); }   /* 광폭: 주인공 자리에 낙뢰가 계속 떨어진다 */
  };
  P._bossStep = function (dt) {
    var B = this.bossF, C = CFG.BOSSF, D = this.D, T = D.time, R = D.rules, h = this.hero, u = B.u, i, s, self = this;
    if (B.pad) { var ptg = B.st === 'dead' ? 0 : this.padFold ? C.dpad.fold : C.dpad.h, pst = C.dpad.h / 0.35 * dt; this.padH = this.padH < ptg ? Math.min(ptg, this.padH + pst) : Math.max(ptg, this.padH - pst); if (this.padH < C.dpad.h - 1) { this.padV = null; this.padPt = null; this.padI = -1; }   /* 방향키 판: WARNING 동안 아래에서 밀려 올라오고, 접으면 얇은 띠만 남고, 보스가 쓰러지면 내려간다 */
      B.bot = B.c.y + (this.hudBot - C.pad.bot - D.H * CFG.HERO_Y) / CFG.ZOOM; }   /* 전장의 아래 끝은 지금의 스킬 줄 위까지 (판을 접으면 넓어진다) */
    var AD = C.aid; if (AD && B.form < AD.forms && u && u.state !== 'dead' && !this.over && h.hp > 0 && h.hp <= h.maxHp * AD.hp && T >= (B.aidT || 0) && !this.items.some(function (it) { return it.aid; })) {   /* 구급 물약 (형태 1·2 에서만) */
      var aa = Math.atan2(h.y - u.y, h.x - u.x) + (D.rng.next() - 0.5) * 2.1, ax = Math.max(B.l + 22, Math.min(B.r - 22, h.x + Math.cos(aa) * AD.dist)), ay = Math.max(B.top + 30, Math.min(B.bot - 16, h.y + Math.sin(aa) * AD.dist * 0.8));
      B.aidT = T + AD.cd; this.items.push({ k: 'meat', x: ax, y: ay, t0: T, aid: 1 }); this._text(ax, ay - 22, '회복 물약', '#9fe08a'); this._fx(ax, ay - 8, 3); }
    /* 탄: 전장 밖으로 나가면 사라진다 · 분열 · 개수 세기 */
    B.n = 0; var add = [];
    for (i = 0; i < this.shots.length; i++) { s = this.shots[i]; if (!s.foe || s.dead) continue; B.n++; if (!s.bk && !s.bfx) continue;
      if (s.x < B.l - 30 || s.x > B.r + 30 || s.y < B.top - 60 || s.y > B.bot + 40) { s.dead = true; continue; }
      if (s.split && Math.hypot(s.x - s.x0, s.y - s.y0) >= s.split.d) { var a0 = Math.atan2(s.vy, s.vx), sv = Math.hypot(s.vx, s.vy), j; s.dead = true; for (j = 0; j < s.split.n; j++) add.push([s.x, s.y, a0 + (j - (s.split.n - 1) / 2) * 2 * s.split.da, sv, s.bk, s.pat]); } }
    for (i = 0; i < add.length; i++) this._bShot(add[i][0], add[i][1], add[i][2], add[i][3], add[i][4], { pat: add[i][5], armAt: 0 });
    for (i = 0; i < this.foes.length; i++) { var bg = this.foes[i]; if (bg.bug && !bg.bug.keep && bg.state !== 'dead' && (bg.x < B.l - 30 || bg.x > B.r + 30 || bg.y < B.top - 50 || bg.y > B.bot + 40)) { bg.state = 'dead'; bg.deadT = 9; bg.fade = 1; } }   /* 곤충: 전장 밖으로 나가면 퇴장 */
    /* 충격파 고리 */
    for (i = B.rings.length - 1; i >= 0; i--) { var rg = B.rings[i]; rg.r += rg.v * dt; if (rg.r > rg.max) { B.rings.splice(i, 1); continue; }
      if (!rg.hit) { var rx = h.x - rg.x, ry = (h.y - rg.y) / 0.62, rr = Math.hypot(rx, ry), ra = Math.atan2(ry, rx), open = rg.g.some(function (g) { return Math.abs(Math.atan2(Math.sin(ra - g), Math.cos(ra - g))) < rg.gw; }); if (Math.abs(rr - rg.r) < 9 && !open) { rg.hit = true; B.src = 'quake'; this._hitHero(1); } } }
    if (T - B.logT >= 10 && u) { B.logT = T; B.log.push({ t: Math.round(T - B.in0), st: B.st, hp: Math.round(u.life / u.life0 * 1000) / 10, hero: Math.round(h.hp / h.maxHp * 100), shots: B.n, lv: this.lv }); }
    if (B.st === 'intro') {
      if (!u && T - B.t0 >= 0.9 && this._has(BFORM[B.form].id)) { u = B.u = this._unit(BFORM[B.form].id, 1, B.hx, B.hy); B.hp = C.hp > 0 ? C.hp : Math.max(C.hpMin, Math.round(C.hpK * this._base())); u.life0 = B.hp; u.life = Math.round(B.hp * (B.form ? C.forms[B.form - 1] : 1)); u.maxHp = B.hp; u.hp = B.hp; u.boss = true; u.bf = true; u.born = T; u.boom = null; u.act = null; u.ranged = false; u.reach = 0; u.cd = 0; u.state = 'idle'; D._faceVec(u, 0, 1, true); this.foes.push(u); this._fx(u.x, u.y - 30, 3); D._play(5018, 0.7); B.t0 = T - 0.9; }
      if (u) { u.ghostA = Math.min(1, (T - B.t0 - 0.9) / 0.8); if (T - B.t0 >= C.intro) { u.ghostA = null; B.st = B.form === 2 ? 'p2' : 'p1'; B.next = T + 0.5; B.in0 = T; B.sh.at = T + C.shield.first; } }
      if (u) u.hp = u.maxHp; return; }
    if (B.st === 'dead') { if (T - B.t0 >= 2.6 && !this.over) { this.over = 'win'; this.overT = 0; this.stick = null; this.bossKill = true; } return; }
    if (u.state === 'dead') { B.st = 'dead'; B.t0 = T; B.sec = Math.round(T - B.in0); this._bossClear(); this.foes.forEach(function (x) { if (x.bfMin && x.state !== 'dead') { x.state = 'dead'; x.deadT = 0; x.fade = 0; } }); this.flashT = T; D._play(5064, 0.9); this.shakeUntil = T + 0.8; this.shakeLen = 0.8; this.shakeAmp = 6; return; }
    var hpk = u.life / u.life0, dx = h.x - u.x, dy = h.y - u.y, d = Math.hypot(dx, (dy) / 0.62);
    u.hp = u.maxHp; if (u.x > -9000) D._faceVec(u, dx, dy);
    if (B.st === 'shift') { var sq = (T - B.t0) / C.shift, to = B.form + 1; u.state = 'idle';   /* 진화: 앞 절반에 옛 모습이 흐려지고 → 가운데에서 모습을 갈아입고 → 뒤 절반에 새 모습이 또렷해진다. 그동안 무적 */
      if (to === 2) { var sk = Math.min(1, sq / 0.6); u.x = B.sx + (B.c.x - B.sx) * sk; u.y = B.sy + (B.top + (B.bot - B.top) * 0.42 - B.sy) * sk; }   /* 마지막 형태는 전장 가운데로 내려온다 */
      if (!B.swap && sq >= 0.5 && this._has(BFORM[to].id)) { B.swap = true; u.setType(bossType(D, to)); D._applyType(u); u.maxHp = B.hp; u.hp = B.hp; u.act = null; u.boom = null; u.ranged = false; this._fx(u.x, u.y - 30, 3); this.flashT = T; D._play(5018, 0.7); }
      u.ghostA = B.swap ? Math.min(1, 0.15 + (sq - 0.5) * 2) : Math.max(0.15, 1 - sq * 2);
      if (sq >= 1 && B.swap) { u.ghostA = null; B.swap = false; B.form = to; B.st = to === 2 ? 'p2' : 'p1'; B.seq = 0; B.pat = null; B.next = T + 0.6; } return; }
    if (B.form < 2 && hpk <= C.forms[B.form]) { B.st = 'shift'; B.t0 = T; B.sx = u.x; B.sy = u.y; B.pat = null; B.line = null; B.swap = false; this._bossClear(); this.banner = { s: B.form === 1 ? '보스가 움직인다' : '보스가 변한다', t0: T, col: '#ff6a5a' }; D._play(5059, 0.8); this.items.push({ k: 'meat', x: B.c.x, y: B.bot - 60, t0: T }); return; }
    /* 토네이도 실드: 켜졌다 꺼졌다 */
    /* 실드 = 추가 체력 (440번, 2026-11-27 사용자 "그냥 실드는 추가 에너지일 뿐이야"): 켜지면 보스 전체 체력의 shield.hp 만큼의 막이 생기고, 준 피해는 막이 먼저 받는다(_bossDmgIn). 막이 다 닳으면 깨지고 shield.off 초 뒤에 다시 선다. 시간으로는 꺼지지 않는다. 거리·탄과는 아무 상관이 없다 */
    if (!B.sh.on && T >= B.sh.at) { B.sh.on = true; B.sh.max = B.sh.hp = Math.max(1, Math.round(u.life0 * C.shield.hp)); D._play(5059, 0.5); this._text(u.x, u.y - u.headY - 16, B.form >= 2 ? '토네이도 실드!' : '윈드 실드!', '#9fd8ff');   /* 441번(2026-11-27 사용자 "대마술사는 토네이도 실드를 쓰게 해 주고, 실드류를 시전할 때 시전 스킬 이름 외치고 사라지게"): 시전하는 순간 머리 위에 기술 이름이 떴다 사라진다. 흑마술사·요마술사 = 윈드 실드(구체), 대마술사 = 토네이도 실드(바람) */   /* 켜질 때 뜨던 글자 '토네이도 실드'는 뺐다 (사용자 "실드라는 문구도 빼 줘" — 구체 그림과 체력 줄의 막이 알려 준다) */ }
    /* 저격 낙뢰 (1부): 멀리 숨어 있으면 */
    if (B.st === 'p1' && !(B.pat && B.pat.k === 'bugs')) { if (d > C.far) { B.farT += dt; if (B.farT >= C.farSec) { B.farT = C.farSec - 1.5; this._bMark(h.x, h.y, 40, 0.7, 84, 'snipe'); } } else B.farT = Math.max(0, B.farT - dt); }
    /* 패턴 차례 */
    var p = B.pat, k = B.form === 0 ? (hpk > C.tiers[0] ? 0 : 1) : (hpk > C.tiers[1] ? 2 : 3), e = hpk <= C.rage ? 1 : 0, ch = 26 * BFORM[B.form].k; B.chest = ch;
    if (e && !B.raged) { B.raged = true; this.banner = { s: '보스 광폭', t0: T, col: '#ff4a3a' }; D._play(5064, 0.8); if (B.st === 'p2') { p = B.pat = { k: 'inferno', t0: T, tm: {} }; B.line = null; } }   /* 광폭에 들어가는 순간: 하던 패턴을 끊고 대브레스 */
    if (!p && T >= B.next) { var seq = B.st === 'p1' ? C.seqF[B.form] : C.seq2, on = C.only, key = on ? (on > 10 ? C.only2[(on - 11) % C.only2.length] : C.only1[(on - 1) % C.only1.length]) : seq[B.seq % seq.length]; if (on && (on > 10) !== (B.st === 'p2')) key = seq[B.seq % seq.length]; B.seq++; p = B.pat = { k: key, t0: T, tm: {} }; }
    if (p) { var pt = T - p.t0; if (B.st === 'p1') { this._bossP1(p, pt, dt, k); if (pt >= C.dur[p.k]) p.done = true; } else this._bossP2(p, pt, dt, e);
      if (p.done) { B.pat = null; B.line = null; u.ghostA = null; B.next = T + (B.st === 'p1' ? C.rest[k] : C.rest2[e]); } }
    if (B.st === 'p1') { u.x += (B.hx - u.x) * Math.min(1, dt * 3); u.y += (B.hy + Math.sin(T * 1.3) * 5 - u.y) * Math.min(1, dt * 3); }   /* 1부: 제자리에서 조금 떠다닌다 */
    if (u.x > -9000) { u.x = Math.max(B.l + 20, Math.min(B.r - 20, u.x)); u.y = Math.max(B.top + 40, Math.min(B.bot - 4, u.y)); }
    if (T < B.cast) { var AN = u.t.anim.atk, an = AN ? AN.n : 6; u.state = 'attack'; u.at = Math.min(an - 1, (T - B.cast0) * R.tps); } else if (!(p && (p.ph === 'go' || p.k === 'turret'))) u.state = 'idle';
  };
  P._bossClamp = function () { var B = this.bossF, C = CFG.BOSSF, h = this.hero, u = B.u, wall = function () { h.x = Math.max(B.l + 8, Math.min(B.r - 8, h.x)); h.y = Math.max(B.top + 8, Math.min(B.bot - 2, h.y)); }; wall();
    if (u && u.state !== 'dead' && u.x > -9000 && C.block > 0 && !this.over) {   /* 보스 몸 안(탄에 판정이 생기기 전의 구역)에는 못 선다: 탄이 나오는 자리 → 주인공의 맞는 자리 거리가 block 보다 가까우면 그 방향으로 밀어낸다. 벽에 막히면 벽을 따라 옆으로 */
      var ox = u.x, oy = u.y - C.chest, hc = h.headY * 0.5, dx = h.x - ox, dy = h.y - hc - oy, d = Math.hypot(dx, dy);
      if (d < C.block) { if (d < 0.5) { dx = 0; dy = 1; d = 1; } var x0 = h.x, y0 = h.y; h.x = ox + dx / d * C.block; h.y = oy + dy / d * C.block + hc; wall();
        var d2 = Math.hypot(h.x - ox, h.y - hc - oy); if (d2 < C.block - 0.5) { var sx = h.x >= ox ? 1 : -1, need = Math.sqrt(Math.max(0, C.block * C.block - (h.y - hc - oy) * (h.y - hc - oy))); h.x = ox + sx * need; wall(); if (Math.hypot(h.x - ox, h.y - hc - oy) < C.block - 0.5) { h.x = ox - sx * need; wall(); } }
        B.blockT = this.D.time; } } };
  /* 그리기: 바닥(전장 가장자리의 불길 · 근접 구역 고리 · 돌진 예고선 · 충격파 고리) */
  P._bossGround = function () {
    var B = this.bossF, C = CFG.BOSSF, D = this.D, ctx = D.ctx, T = D.time, u = B.u, i, fl = 0.75 + 0.25 * Math.sin(T * 9);
    ctx.save(); var edge = function (x0, y0, x1, y1, gx0, gy0, gx1, gy1) { var g = ctx.createLinearGradient(gx0, gy0, gx1, gy1); g.addColorStop(0, 'rgba(255,90,30,' + (0.5 * fl).toFixed(3) + ')'); g.addColorStop(0.35, 'rgba(180,30,10,.22)'); g.addColorStop(1, 'rgba(120,10,0,0)'); ctx.fillStyle = g; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); };
    edge(B.l - 20, B.top - 80, B.l + 26, B.bot + 60, B.l - 4, 0, B.l + 26, 0); edge(B.r - 26, B.top - 80, B.r + 20, B.bot + 60, B.r + 4, 0, B.r - 26, 0); edge(B.l - 20, B.bot - 20, B.r + 20, B.bot + 60, 0, B.bot + 8, 0, B.bot - 20); ctx.restore();
    /* 438번(2026-11-27 사용자 "제일 바깥에 있는 회색 점선은 뭐지? 방해되는데" → "완전히 없애고 절반 설정도 없애 줘"): 근접 구역 점선 고리를 그리지 않는다(ring 0). 실드의 '멀리서는 피해 절반'도 없앴다(shield.k 1) */
    if (C.ring && u && u.state !== 'dead' && u.x > -9000 && (B.st === 'p1' || B.st === 'p2')) { ctx.save(); ctx.translate(u.x, u.y); ctx.scale(1, 0.62); ctx.strokeStyle = 'rgba(160,210,255,' + (B.sh.on ? 0.5 : 0.2) + ')'; ctx.lineWidth = B.sh.on ? 2 : 1; ctx.setLineDash([6, 8]); ctx.beginPath(); ctx.arc(0, 0, C.near, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]); ctx.restore(); }   /* 근접 구역: 이 안에서 준 피해는 실드에 깎이지 않는다 */
    if (u && u.state !== 'dead' && B.blockT != null && T - B.blockT < 0.35) { var bk0 = 1 - (T - B.blockT) / 0.35; ctx.save(); ctx.strokeStyle = 'rgba(255,120,90,' + (0.5 * bk0).toFixed(3) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(u.x, u.y - C.chest + this.hero.headY * 0.5, C.block, 0, 6.2832); ctx.stroke(); ctx.restore(); }   /* 보스 몸에 막혀 밀려날 때: 막힌 둘레가 잠깐 붉게 */
    for (i = 0; i < this.foes.length; i++) { var bq = this.foes[i]; if (!bq.bug || bq.state === 'dead') continue; var ba = bq.bug.armAt > T; ctx.strokeStyle = ba ? 'rgba(255,214,110,.45)' : Math.floor(T * 10) % 2 ? 'rgba(255,90,50,.95)' : 'rgba(255,200,90,.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(bq.x, bq.y, bq.bug.r * 0.7, bq.bug.r * 0.35, 0, 0, 6.2832); ctx.stroke(); }   /* 곤충의 발밑 고리: 터지는 놈이라는 표시 (폭탄 개미와 같은 모양) — 아직 판정이 없으면 옅게 */
    var IP = B.pat && B.pat.k === 'inferno' ? B.pat : null; if (IP && u && !IP.fired) { var ik = IP.k2 || 0, pu = 0.5 + 0.5 * Math.sin(T * (6 + 10 * ik)); ctx.save(); ctx.beginPath(); ctx.rect(B.l - 20, B.top - 80, B.r - B.l + 40, B.bot - B.top + 140); ctx.ellipse(u.x, u.y, C.near, C.near * 0.62, 0, 0, 6.2832); ctx.fillStyle = 'rgba(255,50,15,' + (0.08 + 0.34 * ik + 0.06 * pu * ik).toFixed(3) + ')'; ctx.fill('evenodd');   /* 대브레스: 전장이 붉게 달아오른다 — 보스 곁의 고리 안만 빼고 */
      ctx.strokeStyle = 'rgba(150,235,255,' + (0.6 + 0.4 * pu).toFixed(3) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(u.x, u.y, C.near, C.near * 0.62, 0, 0, 6.2832); ctx.stroke(); ctx.strokeStyle = 'rgba(255,90,40,.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(u.x, u.y, C.near + (1 - ik) * 260, (C.near + (1 - ik) * 260) * 0.62, 0, 0, 6.2832); ctx.stroke(); ctx.restore(); }   /* 좁혀 오는 붉은 고리 = 남은 시간 */
    var LL = B.line ? [B.line].concat(B.line.more || []) : []; for (var lli = 0; lli < LL.length; lli++) { var L = LL[lli], lk = Math.max(0, Math.min(1, (T - L.t0) / (L.at - L.t0)));   /* 670번: 용 세 줄이면 경고선도 셋 */ ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,60,40,' + (0.14 + 0.2 * lk).toFixed(3) + ')'; ctx.lineWidth = 44; ctx.beginPath(); ctx.moveTo(L.x0, L.y0); ctx.lineTo(L.x1, L.y1); ctx.stroke(); ctx.strokeStyle = 'rgba(255,120,90,' + (0.5 + 0.4 * lk).toFixed(3) + ')'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -T * 60; ctx.beginPath(); ctx.moveTo(L.x0, L.y0); ctx.lineTo(L.x1, L.y1); ctx.stroke(); ctx.restore(); }
    for (i = 0; i < B.rings.length; i++) { var rg = B.rings[i], ra = Math.max(0, 1 - rg.r / rg.max), a0 = rg.g[0] + rg.gw, a1 = rg.g[1] - rg.gw, a2 = rg.g[1] + rg.gw, a3 = rg.g[0] + 6.2832 - rg.gw; ctx.save(); ctx.translate(rg.x, rg.y); ctx.scale(1, 0.62); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,140,50,' + (0.35 + 0.4 * ra).toFixed(3) + ')'; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(0, 0, rg.r, a0, a1); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, rg.r, a2, a3); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,240,200,' + (0.6 + 0.3 * ra).toFixed(3) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, rg.r, a0, a1); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, rg.r, a2, a3); ctx.stroke(); ctx.restore(); }
  };
  /* 보스 위에 겹쳐 그리는 것: 토네이도 실드의 바람 */
  P._bossOver = function () {
    var B = this.bossF, D = this.D, ctx = D.ctx, T = D.time, u = B.u; if (!u || !B.sh.on || u.state === 'dead' || u.x < -9000) return;
    var SA = CFG.BOSSF.shield, tor = B.form >= 2, d = D.data.fx.arms[tor ? SA.arm3 : SA.arm], f = d && (d.hit && d.hit.length ? d.hit : d.fly && d.fly.length ? d.fly : d.seq);   /* 윈드 실드(43)는 그림이 fly 칸에 있다 */ if (f && f.length) { ctx.save(); ctx.translate(u.x, u.y + (tor ? SA.dy3 : SA.dy)); ctx.scale(SA.sc, SA.sc); ctx.globalAlpha = SA.al;   /* 436번(2026-11-27 사용자 "토네이도 실드 말고 윈드 실드의 아트로 — 구체 모양이라 별다른 설명 없어도 보호막인 걸 알 수 있다"): 이펙트 35(토네이도 실드의 바람) → 43(윈드 실드의 구체). ?bossshfx=35 로 예전 그림 */ D._fxFrame(f[Math.floor(T * 15) % f.length], 0, 0, true); ctx.restore(); }
  };
  /* 탄 그림: 종류마다 한 번 그려 두고 찍는다 (탄이 수백 발이라 매번 빛무리를 새로 만들면 느리다). 꼬리는 왼쪽 — 날아가는 쪽으로 돌려 찍는다 */
  var BSPR = {}, bSprite = function (k) {
    if (BSPR[k]) return BSPR[k]; var c = document.createElement('canvas'), W = 56, H = 32; c.width = W; c.height = H; var x = c.getContext('2d'), cx = 38, cy = 16, i,
      col = k === 'ice' ? ['235,250,255', '120,200,255', '50,110,255'] : k === 'dark' ? ['255,225,255', '200,90,255', '110,30,220'] : ['255,245,200', '255,150,40', '255,60,10'];
    x.globalCompositeOperation = 'lighter';
    if (k === 'flame') { for (i = 0; i < 5; i++) { var fy = cy + 6 - i * 4, fr = 9 - i * 1.4, g0 = x.createRadialGradient(28 + (i % 2 ? 2 : -2), fy, 0, 28, fy, fr); g0.addColorStop(0, 'rgba(255,' + (230 - i * 30) + ',120,.8)'); g0.addColorStop(1, 'rgba(255,60,10,0)'); x.fillStyle = g0; x.beginPath(); x.arc(28, fy, fr, 0, 6.2832); x.fill(); } return (BSPR[k] = c); }
    for (i = 5; i >= 1; i--) { var tr = 7.5 - i * 1.1, tg = x.createRadialGradient(cx - i * 6, cy + (i % 2 ? 1.5 : -1.5), 0, cx - i * 6, cy, tr); tg.addColorStop(0, 'rgba(' + col[1] + ',' + (0.55 - i * 0.08).toFixed(2) + ')'); tg.addColorStop(1, 'rgba(' + col[2] + ',0)'); x.fillStyle = tg; x.beginPath(); x.arc(cx - i * 6, cy, tr, 0, 6.2832); x.fill(); }
    var g = x.createRadialGradient(cx, cy, 0, cx, cy, 14); g.addColorStop(0, 'rgba(' + col[0] + ',1)'); g.addColorStop(0.4, 'rgba(' + col[1] + ',.7)'); g.addColorStop(1, 'rgba(' + col[2] + ',0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, 14, 0, 6.2832); x.fill();
    x.globalCompositeOperation = 'source-over'; x.fillStyle = 'rgba(' + col[0] + ',1)'; x.beginPath(); x.arc(cx + 1, cy, 3.4, 0, 6.2832); x.fill(); return (BSPR[k] = c);
  };
  P._bossShot = function (s) {
    var D = this.D, ctx = D.ctx, T = D.time, c = bSprite(s.bk), armed = !(s.armAt > T);
    ctx.save(); ctx.translate(s.x, s.y); if (s.bk === 'flame') { ctx.globalAlpha = Math.min(1, (s.t0 + s.life - T) / 0.5) * (0.75 + 0.25 * Math.sin(T * 18 + s.x)); if (s.big) ctx.scale(s.big, s.big); ctx.drawImage(c, -28, -22); }   /* big = 드래곤이 남긴 불길: 크게 */
    else { ctx.rotate(Math.atan2(s.vy, s.vx)); ctx.globalAlpha = armed ? 1 : 0.4; ctx.drawImage(c, -38, -16); }   /* 아직 판정이 없는 탄(태풍의 눈)은 옅게 */
    ctx.restore();
  };
  /* 보스전의 방향키 판 (README 424, 2026-11-27 사용자 "손가락에 화면이 가려서 힘든데 차라리 8방향 소프트웨어 버튼을 — 바텀 영역에 고정으로" → "보스전에서만 바텀에서 슥 위로 밀려 올라와서, 방향키만 있고 나머지는 인게임 창에 그대로" → "조작부가 너무 크면 화면 작아지니깐 최소한으로"):
     화면 맨 아래의 얇은 판. 왼쪽에 8방향 키 — 판 어디를 눌러도 키 중심에서 손가락 쪽의 방향(45도 단위)으로 걷고, 누른 채 미끄러지면 방향이 바뀐다. 가운데(dead)는 멈춤. 스킬 줄·축지법·궁극기는 전장 창 아래 끝에 붙은 채 판만큼 올라간다 */
  P._padCenter = function () { var D = this.D, P2 = CFG.BOSSF.dpad; return [P2.x + P2.r, D.H - this.padH + P2.h / 2]; };
  P._padSet = function (x, y) { var c = this._padCenter(), dx = x - c[0], dy = y - c[1], m = Math.hypot(dx, dy); if (m < 11) { this.padV = [0, 0]; this.padI = -1; return; } var i = Math.round(Math.atan2(dy, dx) / 0.7854); this.padI = (i + 8) % 8; this.padV = [Math.cos(i * 0.7854), Math.sin(i * 0.7854)]; };
  P._padFoldSet = function (v) { this.padFold = !!v; this.padV = null; this.padPt = null; this.padI = -1; try { root.localStorage.setItem('mwPadFold', v ? '1' : '0'); } catch (e) {} if (this.D._raceSnd) this.D._raceSnd('click'); };   /* 접기·펴기 — 고른 것은 기기에 남는다 */
  P._drawPad = function () {
    var D = this.D, ctx = D.ctx, W = D.W, H = D.H, P2 = CFG.BOSSF.dpad, y0 = H - this.padH, c = this._padCenter(), R = P2.r, i;
    if (this.padFold) { var gf = ctx.createLinearGradient(0, y0, 0, H); gf.addColorStop(0, '#2a2018'); gf.addColorStop(1, '#15100c'); ctx.fillStyle = gf; ctx.fillRect(0, y0, W, this.padH + 2); ctx.fillStyle = '#a8823a'; ctx.fillRect(0, y0, W, 2); if (this.padH <= P2.fold + 1) { ctx.font = 'bold 11px MWFont,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#e6c476'; ctx.fillText('▲  방향키 펴기', W / 2, y0 + P2.fold / 2 + 1); ctx.textAlign = 'left'; } this.padFoldBtn = null; return; }   /* 접힌 띠: 누르면 펴진다 */
    var g = ctx.createLinearGradient(0, y0, 0, y0 + P2.h); g.addColorStop(0, '#2a2018'); g.addColorStop(1, '#15100c'); ctx.fillStyle = g; ctx.fillRect(0, y0, W, P2.h + 2); ctx.fillStyle = '#a8823a'; ctx.fillRect(0, y0, W, 2); ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(0, y0 + 2, W, 2);
    ctx.fillStyle = '#0e0b09'; ctx.beginPath(); ctx.arc(c[0], c[1], R + 4, 0, 6.2832); ctx.fill(); ctx.strokeStyle = '#a8823a'; ctx.lineWidth = 1.5; ctx.stroke();
    for (i = 0; i < 8; i++) { var a = i * 0.7854, on = this.padI === i; ctx.beginPath(); ctx.moveTo(c[0] + Math.cos(a - 0.36) * 18, c[1] + Math.sin(a - 0.36) * 18); ctx.arc(c[0], c[1], R, a - 0.36, a + 0.36); ctx.lineTo(c[0] + Math.cos(a + 0.36) * 18, c[1] + Math.sin(a + 0.36) * 18); ctx.closePath(); ctx.fillStyle = on ? '#c8462a' : '#3a2e24'; ctx.fill(); ctx.strokeStyle = on ? '#ffd9a0' : '#8a6a2e'; ctx.lineWidth = 1; ctx.stroke();
      var ax = c[0] + Math.cos(a) * R * 0.72, ay = c[1] + Math.sin(a) * R * 0.72, s2 = 6; ctx.fillStyle = on ? '#fff2c8' : '#e6c476'; ctx.beginPath(); ctx.moveTo(ax + Math.cos(a) * s2, ay + Math.sin(a) * s2); ctx.lineTo(ax + Math.cos(a + 2.5) * s2, ay + Math.sin(a + 2.5) * s2); ctx.lineTo(ax + Math.cos(a - 2.5) * s2, ay + Math.sin(a - 2.5) * s2); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = '#1a1410'; ctx.beginPath(); ctx.arc(c[0], c[1], 15, 0, 6.2832); ctx.fill(); ctx.strokeStyle = '#8a6a2e'; ctx.lineWidth = 1; ctx.stroke();
    ctx.font = '11px MWFont,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = 'rgba(201,180,138,.55)'; ctx.fillText('방향키 — 누르고 있는 쪽으로 이동', c[0] + R + 22, c[1] + 8);
    var fb = this.padFoldBtn = { x: W - 70, y: y0 + 8, w: 62, h: 24 }; D._plate(fb.x, fb.y, fb.w, fb.h, 4, false); ctx.font = 'bold 11px MWFont,sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#e6c476'; ctx.fillText('▼ 접기', fb.x + fb.w / 2, fb.y + fb.h / 2 + 1); ctx.textAlign = 'left';   /* 접기 단추 */
  };
  /* 보스전 직전의 경고 (README 419, 2026-11-27 사용자 "보스전 직전 'WARNING' 경고 연출 — 메가맨과 비슷하게" + 참고 화면 둘, "굳이 소리까진 안 해 줘도 됨"): 화면이 붉게 어두워지고 두 줄의 붉은 띠 사이에서 붉은 WARNING 이 깜빡인다. warn 초 뒤에 보스가 나타난다 */
  P._bossWarn = function () {
    var B = this.bossF, C = CFG.BOSSF, D = this.D, ctx = D.ctx, W = D.W, H = D.H, a = D.time - B.warn0; if (!(a >= 0 && a < C.warn)) return;
    var k = Math.min(1, a / 0.2) * Math.min(1, (C.warn - a) / 0.35), bl = Math.floor(a / 0.22) % 2 ? 0.45 : 1, cy = Math.round(H * 0.36), fs = Math.round(Math.min(64, W * 0.17)), bh = Math.round(fs * 0.62), sl = Math.min(1, a / 0.3);
    ctx.save(); ctx.globalAlpha = k; ctx.fillStyle = 'rgba(40,0,0,' + (0.38 + 0.12 * Math.sin(a * 14)).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, cy - bh - 8, W, bh * 2 + 16);
    ctx.fillStyle = '#e8140c'; ctx.fillRect(0, cy - bh - 8, W * sl, 5); ctx.fillRect(W * (1 - sl), cy + bh + 3, W * sl, 5);   /* 위아래 붉은 띠: 양쪽에서 그어진다 */
    ctx.globalAlpha = k * bl; ctx.font = '900 ' + fs + 'px "Arial Black", Impact, MWFont,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.transform(1, 0, -0.12, 1, 0, 0);
    var tx = W / 2 + cy * 0.12, tw = ctx.measureText('WARNING').width, sc = Math.min(1, W * 0.86 / tw); ctx.translate(tx, cy); ctx.scale(sc, 1.25); ctx.shadowColor = 'rgba(255,40,20,.8)'; ctx.shadowBlur = 14; ctx.fillStyle = '#e8140c'; ctx.fillText('WARNING', 0, 0); ctx.shadowBlur = 0;
    ctx.restore(); ctx.textAlign = 'left';
  };
  /* 긴 체력 줄: 여러 겹 — 한 줄이 다 닳으면 아래 색 줄이 드러난다 (메탈슬러그·1945 식). 위쪽 표시 아래, 전장 위 */
  /* 보스 체력 줄 (435번, 2026-11-27 사용자 "보스의 체력바를 ×11 로 표시하지 말고 실제 체력의 비율로" · "다른 마술사로 진화되면 진화된 체력바로 갈아입혀" · "체력바 아래의 보스 텍스트 제거 — 거기에 상태이상 있으면 계속 붙여 줘"):
     줄 하나 = 지금 형태의 체력(형태가 바뀌는 비율 forms 사이를 0~100% 로). 다음 형태가 되면 그 형태의 색(fcols)으로 가득 찬 줄이 새로 선다. 오른쪽 아래에 남은 %.
     줄 아래 왼쪽에는 걸려 있는 상태 이상(원작 아이콘 + 남은 초)을 나란히 — 누르면 설명 판. 실드가 켜져 있으면 그 뒤에 글자 */
  P._bossHud = function () {
    var B = this.bossF, C = CFG.BOSSF, D = this.D, ctx = D.ctx, W = D.W, u = B.u, X = this.xpBox; if (!u || B.st === 'intro' && u.ghostA != null && u.ghostA < 0.3) return;
    var SL = u.state !== 'dead' ? this._stList(u) : [], x = 10, y = X.y + 72, w = W - 20, hgt = 9, FM = C.forms, fm = Math.min(B.form || 0, FM.length), hi = fm ? FM[fm - 1] : 1, lo = fm < FM.length ? FM[fm] : 0;
    var fr = Math.max(0, Math.min(1, (Math.max(0, u.life) / u.life0 - lo) / (hi - lo))), col = C.fcols[fm] || C.fcols[0], ry = y + hgt + 12, sx = x, si;
    ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(x - 1, y - 1, w + 2, hgt + 2);
    ctx.fillStyle = col; ctx.fillRect(x, y, Math.round(w * fr), hgt); ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(x, y, Math.round(w * fr), 3);
    ctx.strokeStyle = '#a8823a'; ctx.lineWidth = 1; ctx.strokeRect(x - 0.5, y - 0.5, w + 1, hgt + 1);
    /* 실드 막 (439번, 2026-11-27 사용자 "쉴드 에너지바를 기존 에너지바 위에 덧입혀 줘 — 비닐이 덧입힌 느낌으로 한 꺼풀 덮여 있는 느낌"): 실드가 켜진 동안 체력 줄 위에 반투명한 푸른 막 한 겹. 길이 = 실드의 남은 체력(440번). 줄보다 위아래로 2 씩 넓고, 위쪽에 비스듬한 빛 줄무늬가 흐른다 */
    if (B.sh.on && u.state !== 'dead') { var sk = Math.max(0, Math.min(1, B.sh.hp / (B.sh.max || 1))), sw = Math.round((w + 4) * sk), fx0 = x - 2, fy0 = y - 3, fh = hgt + 6;
      if (sw > 2) { ctx.save(); ctx.beginPath(); ctx.rect(fx0, fy0, sw, fh); ctx.clip();
        var fg = ctx.createLinearGradient(0, fy0, 0, fy0 + fh); fg.addColorStop(0, 'rgba(225,245,255,.5)'); fg.addColorStop(0.35, 'rgba(150,210,255,.2)'); fg.addColorStop(0.7, 'rgba(120,190,255,.16)'); fg.addColorStop(1, 'rgba(190,230,255,.38)'); ctx.fillStyle = fg; ctx.fillRect(fx0, fy0, sw, fh);
        ctx.fillStyle = 'rgba(255,255,255,.2)'; for (var gi = -1; gi < 9; gi++) { var gx = fx0 + ((gi * 52 + D.time * 26) % (w + 60)) - 20; ctx.beginPath(); ctx.moveTo(gx, fy0 + fh); ctx.lineTo(gx + 9, fy0); ctx.lineTo(gx + 20, fy0); ctx.lineTo(gx + 11, fy0 + fh); ctx.closePath(); ctx.fill(); }   /* 비닐의 번들거림 */
        ctx.restore(); ctx.strokeStyle = 'rgba(210,240,255,.8)'; ctx.lineWidth = 1; ctx.strokeRect(fx0 + 0.5, fy0 + 0.5, sw - 1, fh - 1); } }
    ctx.textBaseline = 'middle'; ctx.strokeStyle = '#000'; this.stBoxes = [];
    for (si = 0; si < SL.length; si++) { var se = SL[si], lmn = se.k === 'lmark' ? Math.max(1, u.lmN || 1) : 0, sec = lmn ? '' : String(Math.ceil(se.left)); ctx.font = 'bold 10px MWFont,sans-serif'; var cw = lmn ? lmn * (ST_SZ + 1) + 5 : ST_SZ + 4 + ctx.measureText(sec).width + 6, sj; this.stBoxes.push({ x: sx - 2, y: y + hgt, w: cw, h: 26, key: se.k });   /* 459번: 랜드 마커는 남은 초·n/3 대신 붙은 개수만큼 아이콘을 나란히 */
      if (!(se.left < 1.5 && Math.floor(D.time * 8) % 2)) { if (lmn) { for (sj = 0; sj < lmn; sj++) this._stIcon(se.ic, sx + sj * (ST_SZ + 1), ry - Math.round(ST_SZ / 2), ST_SZ, true); } else { this._stIcon(se.ic, sx, ry - Math.round(ST_SZ / 2), ST_SZ, STATE[se.k].red); ctx.textAlign = 'left'; ctx.lineWidth = 2.5; ctx.strokeText(sec, sx + ST_SZ + 3, ry + 1); ctx.fillStyle = '#ffb27a'; ctx.fillText(sec, sx + ST_SZ + 3, ry + 1); } } sx += cw; }
    ctx.font = 'bold 11px MWFont,sans-serif'; ctx.lineWidth = 3;
    var pt = (fr > 0 ? Math.max(1, Math.ceil(fr * 100)) : 0) + '%'; ctx.textAlign = 'right'; ctx.strokeText(pt, x + w - 2, ry); ctx.fillStyle = B.raged ? '#ff6a5a' : col; ctx.fillText(pt, x + w - 2, ry); ctx.textAlign = 'left';
  };

  /* ───────── 궁수 계열 (README 464, 2026-12-03 사용자 "설계안대로 궁수의 스킬·전직과 전직의 스킬을 모두 구현 — 마법창병의 기본 공격은 둘이고 둘 다 켜져 있다: 찌르기(단일)와 휘두르기(범위)") ─────────
     설계 = analysis/spec/SURVIVAL-ARCHER.md. 궁수(97, 검은 머리) → 레벨 10 전직 → 마법궁수(98, 활) · 마법창병(96, 긴 창).
     도둑 쪽 코드와 섞이지 않게 따로 둔다: 스킬 정의는 SK 에 ch: 'archer' 로 더하고(카드·스킬 칸·설명은 도둑과 같은 틀), 탄·불바다·번개·연출은 this.A 가 따로 갖는다.
     걸리는 곳은 다섯: _growReset(_arcStart) · update 의 기본 공격(_arcAtk) · _growStep(_arcStep) · draw(_arcDrawGround · _arcDraw) · _ultFire(_arcUlt) · _hitHero(_lanGuard).
     이름과 동작만 붉은보석의 궁수·창병에서 빌렸다. 화살·불·얼음·번개는 전부 이 게임에서 캔버스로 그린 것(캐릭터 그림은 Meshy 모델을 구운 것). 수치는 봇으로 재기 전의 잠정값 */
  var AR = { range: q('arange', 230), mrange: q('amrange', 275), far: 140, shot: 760, thrustR: 105, sweepR: 90, lanAtk: q('lanatk', 1.15), pas: 4 /* 604번(2026-12-04 사용자 "패시브 스킬 슬롯이 지금 6개야, 4개여야 해"): 6 → 4 (도둑 계열과 같다) */, newAtk: q('arcatk', 1.6), marAtk: q('maratk', 1) /* 671번(사용자 "마법궁수가 너무 강해서 공격력 수치를 낮춰 줘, 도둑과 동일하게"): 마법궁수만 궁수의 공격 배수 1.6 → 1(도둑과 같다). 전직 전 궁수·마법창병은 그대로 */, newDef: q('arcdef', 0.55), mpierce: q('mpierce', 2), crit: q('arccrit', 0.08), crit2: q('arccrit2', 0.1) };   /* 492번(사용자 "크리티컬과 더블 크리티컬 확률도 다른 캐릭터들보다 높여 줘"): 궁수 계열 치명타 10 → 18%, 더블 크리티컬 15 → 25% (내가 고른 값) */   /* 479번: 1.15·0.87 → 1.6·0.55 (사용자 "신규 캐릭터니까 다른 캐릭터보다 쉬워야 함. 봇으로 측정도" — 봇 4판 평균이 무사 458초에 닿도록) */   /* 473번(2026-12-03 사용자 "밸런스는 타 캐릭터보다 공격·방어 계수를 조금 더 높여서 신규 캐릭터 버프를 제공하자(추후 조정)"): 궁수 계열(궁수·마법궁수·마법창병) 전부 — 주는 피해 × newAtk, 받는 피해 × newDef */
  /* 이펙트는 되도록 거울전쟁 원작 것을 쓴다 (2026-12-03 사용자 "투박하거나 어울리지 않으면 거울전쟁 에셋에서 한 번 더 찾아보고"): 화살 0(금빛)·36(붉은)·38(푸른) · 창 80(던지는 창, 맞은 그림 = 땅에 꽂힌 창) · 폭발 1 · 불기둥 6 · 불 고리 77 · 얼음 왕관 7 · 낙뢰 84·22 · 번개 문양 55 · 푸른 베기 74·81 · 땅 가시 83 · 육망성 50 */
  var AFX = { arrow: 0, red: 36, blue: 38, spear: 80, boom: 1, pillar: 6, fring: 77, ice: 12, fog: 37, flame: 26, bolt: 84, bolt2: 22, sigil: 55, cut: 74, swirl: 81, spike: 83, hex: 50, holy: 15 };   /* holy = 사제의 디스트로이 언홀리(15) — 디코이가 터질 때의 성스러운 빛 */
  /* 616번(2026-12-04 사용자 "런지 임팩트의 창 테두리가 너무 검은색으로 칠해져서 그냥 합성한 것 같아 — 검은색이 아닌 전격과 빛의 느낌, 디아2 아마존의 라이트닝 퓨리 같은" + 참고 그림: 하얗게 빛나는 머리와 꼬리, 맞은 자리에 푸른 전기): 모두 빛 더하기(lighter)로 — 검은 테두리가 생기지 않는다.
     ① 꼬리 = 뒤로 갈수록 옅어지는 푸른 빛(굵게) + 흰 심(가늘게) ② 창 = 원작 창(이펙트 80)을 가늘게 눌러 빛으로 얹음(어두운 테는 더하기에서 사라지고 강철의 밝은 결만 남는다) ③ 창끝 = 흰 섬광 + 네 갈래 빛살 ④ 창을 따라 흔들리는 잔 번개 둘. 맞은 자리 = 원작 번개(이펙트 84) — 탄 정의의 on */
  function lungeFx(ctx, D, sx, sy, s, T) {
    var vx = s.vx, vy = s.vy, nx = -vy, ny = vx, L = Math.min(170, s.go), tx = sx - vx * L, ty = sy - vy * L, g, i, j, a = Math.atan2(vy, vx);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    g = ctx.createLinearGradient(tx, ty, sx, sy); g.addColorStop(0, 'rgba(80,150,255,0)'); g.addColorStop(1, 'rgba(120,190,255,.55)'); ctx.strokeStyle = g; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(sx, sy); ctx.stroke();
    g = ctx.createLinearGradient(tx, ty, sx, sy); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(240,250,255,.95)'); ctx.strokeStyle = g; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(sx - vx * L * 0.7, sy - vy * L * 0.7); ctx.lineTo(sx, sy); ctx.stroke();
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(a); ctx.scale(1.2, 0.34); ctx.rotate(-a); drawDir(D, AFX.spear, 0, 0, vx, vy, true, 1.3); drawDir(D, AFX.spear, 0, 0, vx, vy, true, 1.3); ctx.restore();
    for (j = 0; j < 2; j++) { ctx.strokeStyle = j ? 'rgba(200,235,255,.8)' : 'rgba(140,200,255,.7)'; ctx.lineWidth = 1.1; ctx.beginPath(); var px = sx + vx * 6, py = sy + vy * 6; ctx.moveTo(px, py); for (i = 1; i <= 6; i++) { var d = i * 11, o = (Math.random() - 0.5) * 10; px = sx - vx * d + nx * o; py = sy - vy * d + ny * o; ctx.lineTo(px, py); } ctx.stroke(); }
    var hx = sx + vx * 14, hy = sy + vy * 14, r = 11 + Math.sin(T * 40) * 2; g = ctx.createRadialGradient(hx, hy, 0, hx, hy, r); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(190,225,255,.75)'); g.addColorStop(1, 'rgba(90,150,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(hx, hy, r, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = 'rgba(235,248,255,.85)'; ctx.lineWidth = 1; ctx.beginPath(); for (i = 0; i < 4; i++) { var b = a + i * 1.5708 + T * 6, l2 = i % 2 ? 8 : 15; ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(b) * l2, hy + Math.sin(b) * l2); } ctx.stroke();
    ctx.restore();
  }
  var drawDir = function (D, arm, x, y, vx, vy, add, sc) {   /* 방향별 그림이 있는 원작 탄(서쪽을 보는 그림 — 동쪽이면 뒤집는다. draw 의 작살과 같은 셈) */
    var d = D.data.fx.arms[arm]; if (!d || !d.fly.length) return; var ha = Math.atan2(vx, -vy) * 57.2958; if (ha < 0) ha += 360; var east = ha < 180, tt = east ? ha : 360 - ha, ctx = D.ctx;
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); if (east) ctx.scale(-1, 1); if (sc) ctx.scale(sc, sc); D._fxFrame(d.fly[Math.min(d.fly.length - 1, Math.round(tt / 180 * (d.fly.length - 1)))], 0, 0, add); ctx.restore(); };
  P._afx = function (x, y, arm, sc, al) { var n = this.effects.length; if (n > 110) return; this._fx(x, y, arm); if (this.effects.length > n) { var e = this.effects[n]; if (sc) e.sc = sc; if (al) e.al = al; } };   /* 원작 이펙트 한 번 (sc = 크기, al = 짙기) */
  var AS = function (k, o) { o.ch = 'archer'; SK[k] = o; };
  /* 궁수 (공통) */
  AS('bow', { name: '화살 쏘기', tree: 'bow', icon: 4, slot: 1, dmg: L5([1, 1.2, 1.4, 1.65, 1.9]), sec: L5([1, 0.9, 0.8, 0.7, 0.6]) /* 713번: 간격 감소 폭 확대(5레벨 0.72 → 0.6) */,   /* 682번(2026-12-05 사용자 "궁수의 기본 스킬 화살 쏘기 간격 다른 직업들처럼 쏘는 간격 동일하게 출발"): 491번의 15% 단축을 되돌려 단도 던지기·창 찌르기와 같은 1 → 0.72 */   /* 491번(2026-12-03 사용자 "기본 공격 공속을 더 빠르게"): 간격 15% 줄임(1~0.72 → 0.85~0.61) — 궁수·마법궁수 */
    desc: function (l) { return '가장 가까운 적에게 화살을 쏩니다. 피해 ' + pc(this.dmg(l)) + ', 쏘는 간격 ' + pc(this.sec(l)); } });
  AS('spread', { awk: { name: '관통 화살', text: '화살이 11발이 되고, 적 하나를 꿰뚫고 한 번 더 맞습니다' }, name: '스프레드 애로우', tree: 'bow', icon: 3, slot: 1,
    art: function (ctx, x, y, w, h) {   /* 518번(2026-12-03 사용자 "스프레드 애로우가 사실상 멀티플 애로우인데 스킬 아이콘이 잘 안 맞아 — 부채꼴로 퍼져 나가는 그림으로"): 화살 쏘기 아이콘(4번, 오른쪽 위를 보는 화살)의 꼬리를 칸 아래 가운데 한 점에 모으고 다섯 발을 부채꼴(±56°)로 돌려 그린다 — 단도 흩뿌리기 그림과 같은 구도 */
      var D0 = root.__defense, IC = D0 && D0.data.fx.icon, im = D0 && D0.assets.get('acticons'); if (!IC || !im) return; var fi = 4 * 2, sx = (fi % IC.cols) * IC.w, sy = Math.floor(fi / IC.cols) * IC.h, s = w * 0.8, A = [-0.8, 0.8, -0.4, 0.4, 0], i;   /* 558번(사용자 "스프레드 애로우 좌측이 잘리는 것 같아"): ±56°·0.92 는 바깥 두 발이 칸 밖으로 나가 잘렸다 → ±46°·0.8 */
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); for (i = 0; i < A.length; i++) { ctx.save(); ctx.translate(x + w / 2, y + h * 0.98); ctx.rotate(A[i] - 0.7854); ctx.globalAlpha *= A[i] ? 0.88 : 1; ctx.drawImage(im, sx, sy, IC.w, IC.h, -s * 0.2, -s * 0.82, s, s); ctx.restore(); } ctx.restore(); }, cd: L5([3.2, 3, 2.7, 2.5, 2.2]), n: L5([4, 6, 8, 9, 10]) /* 521번(2026-12-03 사용자 "3때 8발, 각성하면 11발이 되게"): 3·4·5·6·7 → 4·6·8·9·10, 각성 +1 = 11발 */, awkN: 1, dmg: L5([1, 1.06, 1.12, 1.18, 1.25]) /* 708번: 시작 0.8 → 1, 단계 간격 0.06 그대로 */,   /* 495번(사용자 "스프레드 애로우와 피어싱 애로우도 데미지 상향"): 0.6~0.8 → 0.8~1.05 */
    desc: function (l) { return '가까운 적 쪽으로 화살 ' + this.n(l) + '발을 부채꼴로 쏩니다. 한 발 피해 ' + pc(this.dmg(l)) + ', 대기 ' + this.cd(l) + '초'; } });
  AS('dshot', { off: 1 /* 515번(2026-12-03 사용자 "더블 슈팅을 잠시 가리자"): 카드에 안 나온다 — 코드는 그대로, off 를 지우면 돌아온다. 초반 보장 카드는 머신 애로우만 남는다 */, awk: { name: '필중', text: '두 화살이 반드시 치명타 또는 더블 크리티컬' }, name: '더블 샷', tree: 'bow', icon: 95, slot: 1, n: L5([2, 2, 2, 2, 2]) /* 508번(2026-12-03 사용자 "화살 갯수를 2개로 끝까지 제한하고 각성하면 둘 다 무조건 크리티컬 또는 더블 크리티컬"): 수량은 늘 2발, 단계는 추가 화살 피해만 올린다. 각성 = 두 발 모두 치명타 확정(cb 9 → _hitFoe), 더블 크리티컬은 평소 확률 */, dmg: L5([0.6, 0.7, 0.8, 0.9, 1]), gap: 10,   /* 500번(2026-12-03 사용자 "거대 화살을 없애고 더블 샷 — 원리는 도둑의 더블 드로잉과 유사하게. 주력 스킬로") → 501번(사용자 "동시에 두 개의 화살을 한곳에 날려 한 명 또는 여러 명을 맞추려는 의도"): 대기 시간 없는 스킬 — 기본 공격 때 화살 n발(2·2·3·3·4, 각성 +1 — 사용자 "업이 될수록 수량과 데미지 증가")을 나란히(간격 gap) 같은 곳으로 쏜다. 첫 발은 그대로, 나머지는 피해 × dmg. 앞 화살에 적이 쓰러지면 뒤 화살은 그대로 날아가 다른 적을 맞힌다 */
    art: function (ctx, x, y, w, h) {   /* 511번(2026-12-03 사용자 "더블 샷의 스킬 아이콘을 화살 쏘기 두 개를 겹쳐서 표현"): 화살 쏘기 아이콘(4번)을 비스듬히 두 장 — 뒤 화살은 왼쪽 위에 조금 흐리게, 앞 화살은 오른쪽 아래에 */
      var D0 = root.__defense, IC = D0 && D0.data.fx.icon, im = D0 && D0.assets.get('acticons'); if (!IC || !im) return; var fi = SK.bow.icon * 2, sx = (fi % IC.cols) * IC.w, sy = Math.floor(fi / IC.cols) * IC.h, s = 0.88 /* 512번(사용자 "화살끼리 간격이 너무 벌어짐"): 0.76 → 0.88 — 어긋남이 칸의 24% → 12% */, tw = w * s, th = h * s;
      ctx.save(); ctx.globalAlpha *= 0.7; ctx.drawImage(im, sx, sy, IC.w, IC.h, x, y, tw, th); ctx.restore(); ctx.drawImage(im, sx, sy, IC.w, IC.h, x + w - tw, y + h - th, tw, th); },   /* 아이콘 바탕이 투명해 화살만 두 개 겹쳐 보인다 */
    desc: function (l) { return '기본 공격 때 화살 ' + this.n(l) + '발을 같은 곳으로 함께 쏩니다. 둘째 화살의 피해는 첫 화살의 ' + pc(this.dmg(l)); } });   /* 513번(사용자 "더블 샷의 추가 화살 피해는 뭐야"): '추가 화살 피해' → 둘째 화살이 첫 화살(기본 공격) 피해의 몇 % 인지로 풀어 씀 */
  AS('machine', { awk: { name: '베라징 샷', text: '더 빠르게, 2발 더 쏩니다' }, name: '머신 애로우', tree: 'bow', icon: 5, slot: 1,
    art: function (ctx, x, y, w, h) {   /* 534번(2026-12-03 사용자가 붉은보석 머신 애로우 아이콘 그림을 보여 주며 "이거 참고해서 다시 만들어 줘, 색은 기존 스킬과 동일"): 오른쪽 아래로 내리꽂는 화살 셋(화살 쏘기 아이콘 4번을 돌린 것)과 뒤로 길게 끌리는 빠른 빛줄기 — 색은 원본 아이콘의 노랑 그대로 */
      var q = 0.7071, o = [-0.24, 0.23, 0], al = [-0.1, -0.02, 0.1], aa = [0.7, 0.85, 1], i, j, cx, cy, g, tx, ty; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.lineCap = 'round';
      for (i = 0; i < 3; i++) { cx = x + w / 2 + (o[i] + al[i]) * q * w; cy = y + h / 2 + (-o[i] + al[i]) * q * h;
        for (j = -1; j <= 1; j++) { tx = cx + j * 0.045 * w * q; ty = cy - j * 0.045 * h * q; g = ctx.createLinearGradient(tx - 0.12 * w, ty - 0.12 * h, tx - 0.62 * w, ty - 0.62 * h); g.addColorStop(0, 'rgba(250,240,80,' + (j ? 0.55 : 0.9) * aa[i] + ')'); g.addColorStop(1, 'rgba(250,240,80,0)'); ctx.strokeStyle = g; ctx.lineWidth = w * (j ? 0.022 : 0.05); ctx.beginPath(); ctx.moveTo(tx - 0.12 * w, ty - 0.12 * h); ctx.lineTo(tx - 0.62 * w, ty - 0.62 * h); ctx.stroke(); }
        icRot(ctx, 4, cx, cy, w * 0.74, 1.5708, aa[i]); }
      ctx.restore(); }, cd: L5([4.8, 4.5, 4.2, 3.8, 3.5]), n: L5([4, 5, 6, 7, 8]), dmg: L5([0.6, 0.66, 0.72, 0.78, 0.85]),   /* 495번(사용자 "머신 애로우와 일대다 데미지 상향"): 0.45~0.65 → 0.6~0.85 */
    desc: function (l) { return '한 적에게 화살 ' + this.n(l) + '발을 연달아 쏩니다. 한 발 피해 ' + pc(this.dmg(l)) + ', 대기 ' + this.cd(l) + '초'; } });
  AS('astorm', { off: 1,   /* 498번(사용자 "애로우 스톰을 잠시 보류(안 보이게)"): 카드에 안 나온다 — off 를 지우면 돌아온다 */ awk: { name: '화살 폭풍', text: '대상 +6명, 사거리 1.3배' }, name: '애로우 스톰', tree: 'bow', icon: 102, slot: 1, cd: L5([4.8, 4.5, 4.2, 3.8, 3.5]), n: L5([8, 10, 12, 14, 16]), w: L5([1, 1, 2, 2, 3]), dmg: L5([1.2, 1.3, 1.35, 1.45, 1.6]),   /* 495번: 피해 0.9~1.2 → 1.2~1.6 */ awkN: 6, awkR: 1.3,   /* 492번(2026-12-03 사용자 "초반에 여럿을 상대하기 힘들어서 시커 애로우를 없애고, 도적의 다팅 피버처럼 동시 타격하는 스킬" · "제자리에서 즉시 치는 연출" · "일반 궁수도 배울 수 있도록"): 날아가는 화살 없이 둘레의 가까운 적 n명이 한꺼번에 맞는다, w번 */
    desc: function (l) { return '둘레의 가까운 적 ' + this.n(l) + '명을 한꺼번에 쏩니다' + (this.w(l) > 1 ? ' (' + this.w(l) + '번)' : '') + '. 한 발 피해 ' + pc(this.dmg(l)) + ', 대기 ' + this.cd(l) + '초'; } });
  AS('bstep', { awk: { name: '은신', text: '백스텝이 발동하면 2초 동안 투명해져 모든 공격을 피합니다' }, fade: 2, name: '백스텝', tree: 'pas', icon: 19, v: L5([0.06, 0.12, 0.18, 0.24, 0.3]), step: 48,
    art: function (ctx, x, y, w, h) {   /* 494번(2026-12-03 사용자 "스킬 아이콘도 사람이 뒤로 물러나는 느낌으로"): 마법궁수의 걷는 그림(오른쪽 앞을 봄)을 노랗게 물들여 왼쪽에 두고, 물러나기 전 자리(오른쪽)에 옅은 잔상 둘 — 캔버스로 사람을 그리지 않는다 */
      var D0 = root.__defense, t = D0 && D0.types[ARC_ID], im = D0 && D0.assets.img['u' + ARC_ID], f = t && t.frames[t.anim.walk.f[3 * t.anim.walk.n + 2]]; artBg(ctx, x, y, w, h);
      if (f && im && im.complete && im.naturalWidth) { var c = SK.bstep._cv; if (!c) { c = SK.bstep._cv = document.createElement('canvas'); c.width = f[2]; c.height = f[3]; var cx = c.getContext('2d'); cx.drawImage(im, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]); cx.globalCompositeOperation = 'source-atop'; cx.fillStyle = 'rgba(255,200,70,.62)'; cx.fillRect(0, 0, f[2], f[3]); }
        var k = Math.min((w - 2) / (f[2] * 1.7), (h - 2) / f[3]), fw = f[2] * k, fh = f[3] * k, x0 = x + (w - fw * 1.7) / 2, y0 = y + (h - fh) / 2, gi; for (gi = 2; gi >= 0; gi--) { ctx.globalAlpha = gi ? 0.55 - gi * 0.2 : 1; ctx.drawImage(c, x0 + gi * fw * 0.35, y0, fw, fh); } ctx.globalAlpha = 1; }
      ctx.restore(); },
    desc: function (l) { return '적의 공격을 ' + pc(this.v(l)) + ' 확률로 피하고, 피하면 적 반대쪽으로 물러납니다'; } });   /* 493번(2026-12-03 사용자 "육감은 도둑과 겹치니 비슷한 느낌의 다른 스킬로" → 설계안 가): 확률은 육감과 같고, 피하면 가장 가까운 적 반대쪽으로 step 만큼(0.12초에 걸쳐) 물러난다. 궁수·마법궁수만 — 마법창병은 전직 때 사라진다(사이드 스텝이 있다) */
  /* 537번(2026-12-03 사용자 "궁수의 기존 비열한 전략의 이름과 스킬 아이콘을 보우 스트라이킹으로 전부 교체하고 활의 숙련도를 높인다는 설명도 덧붙여. 그리고 기존 보우 스트라이킹의 스킬은 명상으로 바꿔 주고 효과는 쿨감으로 동일하게"):
     궁수 계열에는 공용 패시브 비열한 전략(power) 대신 같은 수치의 보우 스트라이킹(bmast, 아이콘 73)이 나온다. 전의 보우 스트라이킹(bowstr, 기본 공격 간격 −)은 이름만 명상으로 — 효과·수치 그대로, 아이콘은 73 을 넘겨줬으므로 19번(기운을 두른 사람) */
  AS('bmast', { name: '보우 스트라이킹', tree: 'pas', icon: 73, art: function (ctx, x, y, w, h) {   /* 710번(사용자 "스킬그림을 활모양으로") · 712번(사용자 "시위가 조금 당겨진 느낌, 그림 중앙 정렬"): 원작 아이콘에 활이 없어 활·당긴 시위·화살을 직접 그린다(캐릭터가 아니라 물건). 가로 −0.38~+0.48 s 의 그림 전체를 칸 가운데에 */
      var s = Math.min(w, h), cx = x + w / 2 - 0.05 * s, cy = y + h / 2, R = 0.42 * s, ax = cx - 0.1 * s, tx = ax + R * Math.cos(1), ty = R * Math.sin(1), nx = cx - 0.38 * s, hx = cx + 0.48 * s, lw = Math.max(1.5, s * 0.09);
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      var bowP = function () { ctx.beginPath(); ctx.arc(ax, cy, R, -1, 1); }, strP = function () { ctx.beginPath(); ctx.moveTo(tx, cy - ty); ctx.lineTo(nx, cy); ctx.lineTo(tx, cy + ty); }, arrP = function () { ctx.beginPath(); ctx.moveTo(nx, cy); ctx.lineTo(hx - 0.07 * s, cy); };
      ctx.strokeStyle = '#2a1a05'; ctx.lineWidth = lw + 2.5; bowP(); ctx.stroke(); ctx.lineWidth = 3.2; strP(); ctx.stroke(); arrP(); ctx.stroke();
      ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = lw; bowP(); ctx.stroke(); ctx.strokeStyle = '#fff6d6'; ctx.lineWidth = 1; strP(); ctx.stroke(); ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 1.5; arrP(); ctx.stroke();
      ctx.fillStyle = '#dfe6ee'; ctx.strokeStyle = '#2a1a05'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(hx, cy); ctx.lineTo(hx - 0.14 * s, cy - 0.08 * s); ctx.lineTo(hx - 0.14 * s, cy + 0.08 * s); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore(); }, v: L5([0.08, 0.16, 0.24, 0.32, 0.4]), crit: L5([0.03, 0.06, 0.09, 0.12, 0.15]), crit2: L5([0.03, 0.06, 0.09, 0.12, 0.15]),   /* 709번(사용자 "보우스트라이킹 개편: 공격 간격 없애고 크리티컬/더블 확률과 데미지 상승"): 기본 공격 간격 감소(spd)를 뺌 → 치명타·더블 크리티컬 확률 + (피해 +v 는 그대로) */   /* 542번(2026-12-03 사용자 "보우 스트라이킹에 효과 더해서 쿨감까지 그냥 넣어"): 뺀 명상(541번)의 기본 공격 간격 감소를 같은 수치로 합침 — 활을 쏘는 동안만(마법창병은 피해만, 475번에서 활 패시브는 창에 안 붙이기로 했다) */
    desc: function (l) { return '활의 숙련도를 높여 모든 피해 +' + pc(this.v(l)) + ', 치명타 +' + pc(this.crit(l)) + ', 더블 크리티컬 +' + pc(this.crit2(l)); } });
  /* 543번(2026-12-03 사용자 "그리고 명상 스킬 제거해"): 명상(bowstr, 전의 보우 스트라이킹 — 기본 공격 간격 −6~30%)을 정의째 지웠다. 효과는 보우 스트라이킹(bmast.spd)에 합쳤다(542번). 옛 기록 카드는 이름으로 찾다가 없으면 글자만 그리므로(defense-rank.js) 문제없다 */
  AS('focus', { name: '집중', tree: 'pas', icon: 9, v: L5([0.05, 0.1, 0.15, 0.2, 0.25]), ev: L5([0.03, 0.06, 0.09, 0.12, 0.15]) /* 717번(사용자 "집중의 회피율을 지금보다 50% 더"): ×1.5(마스터 10% → 15%) */ /* 619번(사용자 "집중 스킬에 회피율도 넣게 하자, 마스터했을 때 10%") */, desc: function (l) { return '스킬 대기 시간 −' + pc(this.v(l)) + ', 회피 ' + pc(this.ev(l)); } });
  /* 495번(2026-12-03 사용자 "액티브 쿨타임을 더 짧게"): 궁수 계열 액티브(칸을 차지하는 스킬) 전부의 대기 시간 × 0.8 */
  /* 마법궁수 */
  AS('snipe', { awk: { name: '연속 저격', text: '맞은 적이 쓰러지면 바로 다시 쏩니다' }, only: 'marcher', name: '스나이프', tree: 'marc', icon: 13, slot: 1, cd: L5([4.8, 4.4, 4, 3.6, 3.2]), dmg: L5([4, 5, 6, 7, 8]), aim: 0.5,
    desc: function (l) { return '우두머리나 체력이 가장 많은 적 하나를 조준한 뒤 저격합니다. 반드시 더블 크리티컬. 피해 ' + pc(this.dmg(l)) + ', 대기 ' + this.cd(l) + '초'; } });
  AS('bsparrow', { awk: { name: '한계 돌파', text: '이 화살의 치명타 피해가 1.5배가 되고, 맞은 적을 밀어냅니다' }, only: 'marcher', name: '빅 스패로우', tree: 'marc', icon: 4, slot: 1, cd: L5([6, 5.6, 5.2, 4.8, 4.4]), dmg: L5([5, 6, 7, 8, 9]), step: L5([0.1, 0.12, 0.14, 0.16, 0.18]), cap: L5([0.6, 0.8, 1, 1.2, 1.5]), r: 34, range: 520, awkCrit: 1.5, push: 26, wind: 0,   /* 750번(2026-12-08 사용자 "멈췄다 쏘는 동작을 없애고 다른 스킬처럼 바로 쏘게"): 0.5 → 0 — 겨누기·조준선·모으는 소리 없이 곧바로 발사. */   /* 668번(사용자 "해당 스킬 선딜레이를 줘서 데미지가 큰 것을 암시해 줘"): 쏘기 전 wind 초 동안 제자리에서 겨눈다 — 겨눈 쪽으로 길어지는 조준선 + 활 앞에 모여드는 고리 + 모으는 소리, 그 뒤에 발사 */   /* 516번(2026-12-03 사용자 "빅 스패로우 — 적을 관통하는 거대한 화살, 한계 대미지 증가 — 를 설계해 봐. 처음부터 강력해야 함" → 설계안에 "진행"): 마법궁수 주력기, 전직하는 순간 1단계로 받는다(_arcPromoted). 적이 가장 많이 꿰이는 방향으로 큰 화살 한 발 — 끝까지 꿰뚫고 피해가 줄지 않는다. '한계 대미지 증가' = 한 명 꿰뚫을 때마다 뒤의 적이 받는 피해 + step (한도 cap). 각성 = 이 화살의 치명타 배수 × awkCrit(×2 → ×3, ×4 → ×6) + 우두머리가 아닌 적을 push 만큼 밀어냄. 수치는 내 제안 */
    art: function (ctx, x, y, w, h) {   /* 화살 쏘기 아이콘(4번)을 칸보다 크게(1.45배) 키워 칸 안으로 잘라 그린다 — 거대한 화살 */
      var D0 = root.__defense, IC = D0 && D0.data.fx.icon, im = D0 && D0.assets.get('acticons'); if (!IC || !im) return; var fi = 4 * 2, s = 1.45; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); var g = ctx.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, w * 0.6); g.addColorStop(0, 'rgba(255,210,90,.45)'); g.addColorStop(1, 'rgba(255,160,40,0)'); ctx.fillStyle = g; ctx.fillRect(x, y, w, h); ctx.drawImage(im, (fi % IC.cols) * IC.w, Math.floor(fi / IC.cols) * IC.h, IC.w, IC.h, x - w * (s - 1) / 2, y - h * (s - 1) / 2, w * s, h * s); ctx.restore(); },
    desc: function (l) { return '적이 많은 쪽으로 거대한 화살을 쏴 전부 꿰뚫습니다. 피해 ' + pc(this.dmg(l)) + ', 꿰뚫을 때마다 +' + pc(this.step(l)) + ' (최대 +' + pc(this.cap(l)) + '), 대기 ' + this.cd(l) + '초'; } });
  AS('glacial', { awk: { name: '서리 지대', text: '터진 자리에 서리 구름이 4초 머물며 범위 피해를 줍니다' }, only: 'marcher', name: '글레이셜 샤드', tree: 'marc', icon: 55, slot: 1, cd: L5([5.6, 5.3, 5, 4.6, 4.3]), dmg: L5([2, 2.3, 2.6, 2.9, 3.2]) /* 716번: ×2 (707번 시작 1 → 2) */ /* 707번: 시작 0.8 → 1(기본 공격 1레벨과 같은 출발선), 단계 간격 0.15 그대로 */, frz: L5([1, 1.1, 1.2, 1.35, 1.5]), cold: 1, coldSec: 4, coldR: 80, burstR: 48, burst: 0.6,   /* 471번(2026-12-03 사용자 "서리 지대 이펙트가 단촐해. 서리가 뭉게구름처럼, 지금보다 좀 더 크게 영역을. 굳이 관통 효과를 주지 않아도 됨"): 관통을 빼고 첫 적에게 맞아(또는 사거리 끝에서) 터진다 — 둘레 burstR 안의 적도 얼고 피해 × burst. 각성 = 터진 자리에 서리 구름 하나(둘레 40 → 80, 3 → 4초, 원작 멀티 슬로우 82 의 푸른 구름) */   /* 469번(2026-12-03 사용자 "느려지는 것 대신 빙결로. 각성하면 냉기가 일정 기간 지속적으로 머물러서 해당 지역에 범위 피해"): 감속 2.5초 → 빙결 frz 초(파랗게 굳음, 우두머리 제외). 각성 = 지나간 자리의 냉기(초당 cold, coldSec 초, 둘레 coldR) */
    desc: function (l) { return '고드름을 흩뿌리며 날아가 터지는 얼음 화살. 피해 ' + pc(this.dmg(l)) + '(고드름 40%), 맞은 적과 둘레의 적은 ' + this.frz(l) + '초 얼어붙습니다. 대기 ' + this.cd(l) + '초'; } });
  AS('glide', { awk: { name: '불길', text: '지나간 자리에 불길이 4초 남습니다' }, only: 'marcher', name: '글라이딩 파이어', tree: 'marc', icon: 8, slot: 1, cd: L5([6.4, 6, 5.6, 5.2, 4.8]), dmg: L5([2, 2.4, 2.8, 3.2, 3.6]), burn: L5([3.2, 3.7, 4.2, 4.7, 5.2]) /* 716번(사용자 "글라이딩 파이어/글레이셜 샤드 지금보다 2배 강하게"): 피해·화상 초당 ×2 */, burnSec: 5, patchSec: 4,   /* 498번(사용자 "화염 지속 시간 늘리고 초당 화염 데미지를 피어싱 애로우만큼"): 화상 초당 0.2~0.4 → 1.6~2.6(바꾸기 전 피어싱 애로우의 피해), 화상 3 → 5초, 각성 불길 2.5 → 4초 */
    desc: function (l) { return '터지면서 날아가는 불화살. 한 줄을 따라 폭발 피해 ' + pc(this.dmg(l)) + ', 맞은 적은 ' + this.burnSec + '초 동안 불탑니다(초당 ' + pc(this.burn(l)) + '). 대기 ' + this.cd(l) + '초'; } });
  /* 디코이 (486번, 2026-12-03 사용자 "마법궁수에 디코이 추가. 몬스터는 디코이부터 무조건 공격. 디코이는 없어지면서 폭발" · "일정 범위 내의 적이 디코이에게 영향을 받아야 함"):
     선 자리에 미끼를 세운다. 미끼 둘레 lure 안의 적(우두머리·보스·돌진 떼 제외)은 마법궁수 대신 미끼로 가서 미끼를 때린다. 미끼는 체력(내 최대 체력 × hp)이 다하거나 dur 초가 지나면 터진다(둘레 r, 피해 × dmg).
     새로 세우면 옛 미끼는 그 자리에서 터진다. 각성(사용자 "다로 — 지속시간과 체력을 최대치의 70%로 하고 두 개로") = 미끼 둘(양옆 ±twin), 각각 지속·체력 70%, 적은 가까운 쪽으로. 그림 = 마법궁수 그림을 푸른 반투명으로(캔버스로 그리지 않는다) */
  AS('decoy', { awk: { name: '쌍둥이 미끼', text: '미끼가 둘 섭니다 (각각 지속·체력 70%)' }, only: 'marcher', name: '디코이', tree: 'marc', icon: 15, slot: 1, cd: L5([12.8, 12, 11.2, 10.4, 9.6]), dur: L5([3, 3.5, 4, 4.5, 5]), hp: L5([0.6, 0.8, 1, 1.2, 1.5]), dmg: L5([2.5, 3, 3.5, 4, 4.5]), r: L5([70, 75, 80, 85, 90]), lure: L5([150, 160, 170, 180, 190]), stone: 1, stoneK: 2,   /* 726번(사용자 "터질 때 턴 언데드 효과, 범위의 적을 잠깐 굳게 — 지금 범위보다 넓게"): 굳히는 범위 = 피해 범위 r × stoneK (70~90 → 140~180) */   /* 489번(사용자 "폭발 시 적들을 돌처럼 굳게 하는 효과도 추가"): 폭발에 맞은 적은 stone 초 석화(우두머리 제외, 사용자 "잠깐 동안 굳게 — 1초") — 멈춘 적은 원작처럼 회색 돌로 그려진다 */ twin: 46, twinK: 0.7,
    art: function (ctx, x, y, w, h) {   /* 488번(2026-12-03 사용자 "디코이 스킬 그림을 사람 한 명이 서 있는 모양으로"): 마법궁수의 서 있는 그림(앞모습)을 다른 아이콘처럼 노란빛으로 물들여 — 캔버스로 사람을 그리지 않는다. 그림이 아직 안 왔으면 빈 칸 */
      var D0 = root.__defense, t = D0 && D0.types[ARC_ID], im = D0 && D0.assets.img['u' + ARC_ID], f = t && t.frames[t.anim.idle[4]]; artBg(ctx, x, y, w, h);
      if (f && im && im.complete && im.naturalWidth) { var c = SK.decoy._cv; if (!c) { c = SK.decoy._cv = document.createElement('canvas'); c.width = f[2]; c.height = f[3]; var cx = c.getContext('2d'); cx.drawImage(im, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]); cx.globalCompositeOperation = 'source-atop'; cx.fillStyle = 'rgba(255,200,70,.62)'; cx.fillRect(0, 0, f[2], f[3]); }
        var k = Math.min((w - 4) / f[2], (h - 2) / f[3]); ctx.drawImage(c, x + (w - f[2] * k) / 2, y + (h - f[3] * k) / 2, f[2] * k, f[3] * k); }
      ctx.restore(); },
    desc: function (l) { return this.cd(l) + '초마다 선 자리에 미끼를 세웁니다. 둘레 ' + this.lure(l) + ' 안의 적은 ' + this.dur(l) + '초 동안 미끼를 공격하고, 미끼는 사라질 때 폭발 (피해 ' + pc(this.dmg(l)) + ', 둘레 ' + Math.round(this.r(l) * this.stoneK) + ' 안 ' + this.stone + '초 석화)'; } });
  AS('sharvest', { awk: { name: '영혼 수확', text: '쓰러뜨리지 않아도 화살로 준 피해의 4%가 혼이 되어 날아옵니다 (1초에 최대 체력의 3%까지 — 처치 혼과 따로)' }, only: 'marcher', name: '소울 하베스트', tree: 'pas', icon: 88, v: L5([2, 2.75, 3.5, 4.25, 5]), cap: 0.04, steal: 0.04, awkCap: 0.03, soulGap: 0.2,   /* 659번(사용자 "소울 하베스트 개편해서 각성을 보호막 하지 말고, 쓰러뜨리지 않아도 데미지의 일정 비율로 혼이 날아오게"): 각성 '영혼의 보호막'(넘친 회복 → 보호막) → '영혼 수확' — 맞힌 피해의 steal 이 모였다가 soulGap 초마다 맞은 적에게서 혼으로 날아와 회복(1초에 최대 체력의 awkCap 까지, 처치 혼의 cap 과 따로 센다). 거리 조건 없음. 수치는 내가 고른 값(블러드 스피어 각성 5%·3% 와 비슷하게) */   /* 477번(2026-12-03 사용자가 세 안 가운데 2안 + 각성 '가'를 고름): 마법궁수의 생존 스킬(흡혈) — 멀리서(AR.far 밖) 쓰러뜨린 적의 혼이 날아와 체력 +v(1초에 최대 체력의 cap 까지). 각성 = 넘치는 회복이 보호막(soulSh, 최대 체력의 shield 까지, 체력보다 먼저 깎임)으로 */
    desc: function (l) { return '적을 쓰러뜨리면 혼이 날아와 체력 +' + this.v(l) + ' (1초에 최대 체력의 ' + pc(this.cap) + '까지)'; } });
  AS('heye', { only: 'marcher', name: '헌터즈 아이', tree: 'pas', icon: 47, v: L5([0.1, 0.2, 0.3, 0.4, 0.5]), dmg: L5([0.04, 0.08, 0.12, 0.16, 0.2]), crit: L5([0.03, 0.06, 0.09, 0.12, 0.15]), pot: L5([0.03, 0.04, 0.05, 0.06, 0.08]),   /* 719번(사용자 "헌터즈 아이에 일정 확률 포션 드랍, 피해와 크리티컬률 상승"): 모든 피해 +dmg · 치명타 +crit · 적을 쓰러뜨리면 pot 확률로 회복 물약(수치는 내가 정한 값) */
    desc: function (l) { return '멀리 있는 적(거리 ' + AR.far + ' 밖)에게 주는 피해 +' + pc(this.v(l)) + ', 모든 피해 +' + pc(this.dmg(l)) + ', 치명타 +' + pc(this.crit(l)) + ', 쓰러뜨리면 ' + pc(this.pot(l)) + ' 확률로 회복 물약'; } });
  /* 596번(2026-12-04 사용자 "마법창병에 다크 웨폰 추가(원작에 있음): 궁수의 매직 웨폰과 효과는 같음. 이펙트만 다르게"): 수치는 매직 웨폰 것을 그대로 읽는다(cd·dur·mul·fast). 아이콘·이펙트는 원작 요마술사·인챈터의 다크웨폰(아이콘 83·이펙트 34), 소리는 매직 웨폰 것 */
  AS('mweapon', { awk: { name: '과충전', text: '켜져 있는 동안 기본 공격 간격 −30%' }, only: 'marcher', name: '매직 웨폰', tree: 'marc', icon: 21, slot: 1, cd: L5([20, 19, 18, 17, 16]), dur: L5([4, 4.5, 5, 5.5, 6]), mul: 2, fast: 0.7, fx: 9, snd: 5021,   /* 502번(2026-12-03 사용자 "액티브로 매직 웨폰을 추가 — 일정 시간 동안 모든 공격력 2배" · "매직 웨폰은 마법궁수 전용"): 적이 사거리 안에 있으면 저절로 켜진다. dur 초 동안 _aHit 을 지나는 모든 피해 × mul(화상·불길의 지속 피해는 걸 때의 값이라 제외). 아이콘·이펙트·소리는 원작 연금술사의 매직 웨폰(아이콘 21·이펙트 9·소리 5021) */
    desc: function (l) { return this.dur(l) + '초 동안 모든 공격의 피해가 ' + this.mul + '배가 됩니다. 대기 ' + this.cd(l) + '초'; } });
  AS('interval', { awk: { name: '쌍둥이 활', text: '마법 활이 한 번에 두 발씩 쏩니다' }, only: 'marcher', name: '인터벌 슈터', tree: 'marc', icon: 107, slot: 1, cd: L5([20, 19, 18, 17, 16]), dur: L5([8, 9, 10, 11, 12]), sec: 0.5, v: L5([1, 1.2, 1.4, 1.6, 1.8]) /* 510번(2026-12-03 사용자 "인터벌 슈터는 처음부터 100%였다 계속 올려 줘"): 60~140% → 100~180% */,   /* 504번(2026-12-03 사용자 "인터벌 슈터도 액티브로 옮겨서 매직 웨폰과 비교해서 선택(강제는 아님)하도록"): 패시브(스킬을 쓸 때마다 한 발) → 액티브. dur 초 동안 곁에 마법 활이 떠서 sec 초마다 가장 가까운 적에게 한 발(피해 v). 매직 웨폰 = 짧고 센 폭발, 인터벌 슈터 = 길게 이어지는 화력. 각성 = 활 둘. 수치는 내가 고른 값 */
    desc: function (l) { return this.dur(l) + '초 동안 곁에 마법 활이 떠서 ' + this.sec + '초마다 한 발 쏩니다. 피해 ' + pc(this.v(l)) + ', 대기 ' + this.cd(l) + '초'; } });
  /* 마법창병: 기본 공격 둘(찌르기 = 단일 · 휘두르기 = 범위)이 늘 함께 돈다 */
  /* 528번(2026-12-03 사용자 "래피드 스팅거는 연달아 찌르는 아이콘으로, 레이디얼 아크는 번개가 사방으로 뻗어 나가는 모양으로, 자벨린 템페스트는 모양은 유지하되 가운데가 막힌 원이 아니라 창이 원을 그리며 날아가는 모습"): 원본 아이콘 한 칸(ic)을 가운데(ax·ay = 칸 안의 기준점 비율)를 축으로 돌려 그리는 도우미 */
  function icRot(ctx, ic, px, py, s, rot, al, ax, ay) { var D0 = root.__defense, IC = D0 && D0.data.fx.icon, im = D0 && D0.assets.get('acticons'); if (!IC || !im) return; var fi = ic * 2; ctx.save(); ctx.translate(px, py); ctx.rotate(rot); ctx.globalAlpha *= al; ctx.drawImage(im, (fi % IC.cols) * IC.w, Math.floor(fi / IC.cols) * IC.h, IC.w, IC.h, -s * (ax == null ? 0.5 : ax), -s * (ay == null ? 0.5 : ay), s, s); ctx.restore(); }
  /* 532번(2026-12-03 사용자 "기본 공격 스킬 아이콘 창 모양으로 해 줘, 지금은 너무 단도 같음"): 긴 자루 + 잎 모양 창날 + 날 밑 가로대를 직접 그린다 (길이 L, 오른쪽을 보는 그림을 rot 만큼 돌림). 래피드 스팅거·자벨린 템페스트도 이 창을 쓴다 */
  function spearIc(ctx, px, py, L, rot, al) { var a = L / 2, hw = L * 0.085, hx = -L * 0.04 /* 창날이 전체 길이의 절반 남짓 — 사용자 "창끝이 너무 짧잖아" */, sw = L * 0.042, lw = Math.max(1, L * 0.024); ctx.save(); ctx.translate(px, py); ctx.rotate(rot); ctx.globalAlpha *= al; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = '#4a4000'; ctx.lineWidth = sw + lw * 2; ctx.beginPath(); ctx.moveTo(-a + lw, 0); ctx.lineTo(hx, 0); ctx.stroke(); ctx.strokeStyle = '#d8c832'; ctx.lineWidth = sw; ctx.beginPath(); ctx.moveTo(-a + lw, 0); ctx.lineTo(hx, 0); ctx.stroke();   /* 자루 */
    ctx.beginPath(); ctx.moveTo(a - lw, 0); ctx.lineTo(hx + (a - hx) * 0.3, -hw); ctx.lineTo(hx, -hw * 0.4); ctx.lineTo(hx, hw * 0.4); ctx.lineTo(hx + (a - hx) * 0.3, hw); ctx.closePath(); ctx.fillStyle = '#fbf45a'; ctx.strokeStyle = '#4a4000'; ctx.lineWidth = lw; ctx.fill(); ctx.stroke();   /* 창날 */
    ctx.fillStyle = '#fbf45a'; ctx.beginPath(); ctx.rect(hx - L * 0.03, -hw * 0.95, L * 0.035, hw * 1.9); ctx.fill(); ctx.stroke();   /* 가로대 */ ctx.restore(); }
  AS('thrust', { only: 'lancer', name: '창 찌르기', tree: 'lance', icon: 63, slot: 1, art: function (ctx, x, y, w, h) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); spearIc(ctx, x + w / 2, y + h / 2, w * 1.22, -0.7854, 1); ctx.restore(); }, dmg: L5([1.6, 1.9, 2.2, 2.6, 3]), sec: L5([1, 0.93, 0.86, 0.8, 0.72]),
    desc: function (l) { return '기본 공격 — 가장 가까운 적 하나를 긴 창으로 찌릅니다. 피해 ' + pc(this.dmg(l)) + ', 찌르는 간격 ' + pc(this.sec(l)); } });
  AS('sweep', { awk: { name: '연속 베기', text: '휘두른 뒤 한 번 더 휘두릅니다' }, again: 0.35 /* 618번(사용자 "각성은 한 번 더 휘두르기"): 0.35초 뒤 같은 반경·피해로 한 번 더 */, only: 'lancer', name: '창 휘두르기', tree: 'lance', icon: 54, slot: 1, r: L5([100, 112, 125, 137, 150]) /* 618번(사용자 "창 휘두르기 반경 점점 넓혀줘, 시작 100에서 150까지"): 90 고정 → 레벨마다 */, cd: L5([5.2, 4.8, 4.4, 4, 3.6]), dmg: L5([2.1, 2.4, 2.7, 3.15, 3.6]),   /* 605번(사용자 "휘두르기 데미지 1.5배 상향"): 140~240% → 210~360% */   /* 468번(2026-12-03 사용자 "창 돌리기를 기본 공격에서 액티브 스킬로 — 너무 자주 씀"): 전직 때 저절로 주지 않고 카드로 배운다. 간격 1.9~1.3초 → 6.5~4.5초, 대신 피해 90~150% → 140~240% */
    desc: function (l) { return '창을 크게 돌려 둘레(반경 ' + this.r(l) + ')의 적 모두를 벱니다. 피해 ' + pc(this.dmg(l)) + ', 대기 ' + this.cd(l) + '초'; } });
  AS('stinger', { awk: { name: '약점 노출', text: '찔린 적이 4초 동안 모든 공격에 받는 피해 +20%' }, vuln: 0.2, vulnT: 4,   /* 752번(2026-12-08 사용자 "래피드 스팅거 각성을 다른 방향으로" → 후보 중 "1번 약점 노출"): 래피드 팽(끝난 뒤 4초 기본 공격 빠르게)을 뺐다 */ only: 'lancer', name: '래피드 스팅거', tree: 'lance', icon: 21, slot: 1,
    art: function (ctx, x, y, w, h) {   /* 창 찌르기 아이콘(63번, 오른쪽 위를 보는 창) 셋을 나란히 — 뒤의 둘은 흐리게 처져 있고 꼬리에 빠른 선 */
      var o = [-0.25, 0.25, 0], d = [-0.13, -0.04, 0.07], al = [0.5, 0.72, 1], q = 0.7071, i, cx, cy; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.lineCap = 'round';
      for (i = 0; i < 3; i++) { cx = x + w / 2 + (o[i] + d[i]) * q * w; cy = y + h / 2 + (o[i] - d[i]) * q * h; ctx.globalAlpha = al[i] * 0.75; ctx.strokeStyle = '#f6ee4a'; ctx.lineWidth = Math.max(1, w * 0.035); ctx.beginPath(); ctx.moveTo(cx - 0.3 * w * q, cy + 0.3 * h * q); ctx.lineTo(cx - 0.47 * w * q, cy + 0.47 * h * q); ctx.stroke(); ctx.globalAlpha = 1; spearIc(ctx, cx, cy, w * 0.86, -0.7854, al[i]); }
      ctx.restore(); }, cd: L5([4.8, 4.5, 4.2, 3.8, 3.5]), n: L5([4, 5, 6, 7, 8]), dmg: L5([0.7, 0.75, 0.8, 0.85, 0.9]),
    desc: function (l) { return '한 적을 ' + this.n(l) + '번 연달아 찌릅니다(각 ' + pc(this.dmg(l)) + '). 맞는 동안 그 적은 움직이지 못합니다. 대기 ' + this.cd(l) + '초'; } });
  AS('desert', { off: true /* 605번(2026-12-04 사용자 "창병의 휘두르기와 데저트 스킬이 겹쳐서 데저트를 없애 줘"): 카드·도감에서 뺀다(코드는 남김) */, awk: { name: '돌려 일어나기', text: '맞으면 저절로 한 번 발동합니다(5초에 한 번)' }, only: 'lancer', name: '데저트 블래스트', tree: 'lance', icon: 59, slot: 1, cd: L5([5.6, 5.2, 4.8, 4.4, 4]), dmg: L5([0.6, 0.7, 0.8, 0.9, 1]),
    desc: function (l) { return '창을 돌려 둘레의 적을 멀리 밀어냅니다. 피해 ' + pc(this.dmg(l)) + ', 대기 ' + this.cd(l) + '초'; } });
  AS('lunge', { awk: { name: '런지 스트라이크', text: '창이 지나간 줄에서 번개가 터집니다' }, only: 'lancer', name: '런지 임팩트', tree: 'lance', icon: 22, slot: 1, cd: L5([6, 5.6, 5.2, 4.8, 4.4]), dmg: L5([5, 6, 7, 8, 9]), step: L5([0.1, 0.12, 0.14, 0.16, 0.18]), cap: L5([0.6, 0.8, 1, 1.2, 1.5]), r: 30, range: 560,   /* 613번(2026-12-04 사용자 "런지 임팩트를 마법궁수의 빅 스패로우처럼 강하게, 연출만 더 얇은 창이 나가게"): 대기·피해·꿰뚫을수록 강해짐(step·cap)·겨누는 법을 빅 스패로우와 같게(피해 200~360% → 500~900%). 각성(번개)은 그대로 */
    desc: function (l) { return '적이 가장 많이 늘어선 쪽으로 창을 던져 화면 끝까지 꿰뚫습니다. 피해 ' + pc(this.dmg(l)) + ', 꿰뚫을 때마다 +' + pc(this.step(l)) + ' (최대 +' + pc(this.cap(l)) + '), 대기 ' + this.cd(l) + '초'; } });
  AS('javelin', { awk: { name: '자벨린 스톰', text: '둘레의 적을 창 쪽으로 끌어모읍니다' }, only: 'lancer', name: '자벨린 템페스트', tree: 'lance', icon: 15, slot: 1,
    art: function (ctx, x, y, w, h) {   /* 원래 소용돌이(15번)의 팔랑개비 모양은 살리고 가운데는 비운다 — 창 넷이 원을 그리며 돌고 뒤로 굽은 꼬리가 끌린다 */
      var cx = x + w / 2, cy = y + h / 2, R = w * 0.27, i, j, a, a0, a1; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.lineCap = 'round';
      for (i = 0; i < 4; i++) { a = i * 1.5708 + 0.5; for (j = 0; j < 6; j++) { a0 = a - 1.35 + j * 0.2; a1 = a0 + 0.24; ctx.globalAlpha = 0.3 + j * 0.14; ctx.strokeStyle = '#f6ee4a'; ctx.lineWidth = w * (0.03 + j * 0.022); ctx.beginPath(); ctx.arc(cx, cy, R * (0.8 + j * 0.04), a0, a1); ctx.stroke(); } ctx.globalAlpha = 1; spearIc(ctx, cx + Math.cos(a) * R, cy + Math.sin(a) * R, w * 0.5, a + 1.5708, 1); }
      ctx.restore(); }, cd: L5([7.2, 6.8, 6.4, 6, 5.6]), dmg: L5([0.75, 0.9, 1.05, 1.2, 1.35]), out: 230, spd: 125, back: 170,   /* 606번(2026-12-04 사용자 "창을 회전해서 던지는 스킬이 돌아오면서 데미지를 주도록 다시 설계. 데미지는 지금보다 1.5배"): 한쪽으로 330 날아가 사라지던 것 → out 만큼 날아간 뒤 주인공에게 되돌아온다(가는 길·오는 길 모두 벰, 돌아올 때는 더 빠르게 back). 피해 50~90% → 75~135% */
    desc: function (l) { return '도는 창이 날아갔다가 되돌아오며 둘레의 적을 0.3초마다 벱니다(각 ' + pc(this.dmg(l)) + '). 대기 ' + this.cd(l) + '초'; } });
  AS('shaker', { awk: { name: '대지 진동', text: '범위가 넓어집니다' }, only: 'lancer', name: '그라운드 쉐이커', tree: 'lance', icon: 57, slot: 1, cd: L5([6.4, 6.1, 5.8, 5.4, 5.1]), dmg: L5([0.8, 0.9, 1, 1.1, 1.2]), stun: L5([1, 1.2, 1.4, 1.6, 1.8]),
    desc: function (l) { return '창으로 땅을 찍어 둘레의 적을 ' + this.stun(l) + '초 기절시킵니다. 피해 ' + pc(this.dmg(l)) + ', 대기 ' + this.cd(l) + '초'; } });
  AS('radial', { awk: { name: '크레센트 라이트닝', text: '범위가 넓어집니다' }, only: 'lancer', name: '레이디얼 아크', tree: 'lance', icon: 17, slot: 1,
    art: function (ctx, x, y, w, h) {   /* 번개 아이콘(17번, 왼쪽 아래 → 오른쪽 위)의 꼬리를 칸 가운데에 모으고 여섯 갈래로 돌려 그린다 */
      var cx = x + w / 2, cy = y + h / 2, i, g; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
      for (i = 0; i < 6; i++) icRot(ctx, 17, cx, cy, w * 0.6, i * 1.0472 + 0.26, 1, 0.1, 0.93);
      g = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 0.17); g.addColorStop(0, 'rgba(255,255,220,1)'); g.addColorStop(0.45, 'rgba(250,238,80,.9)'); g.addColorStop(1, 'rgba(250,238,80,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, w * 0.17, 0, 6.2832); ctx.fill(); ctx.restore(); }, cd: L5([7.2, 6.8, 6.4, 6, 5.6]), dmg: L5([1.4, 1.7, 2, 2.3, 2.6]),
    desc: function (l) { return '창을 땅에 박아 번개를 사방으로 방사합니다. 피해 ' + pc(this.dmg(l)) + ', 대기 ' + this.cd(l) + '초'; } });
  AS('ldrain', { awk: { name: '블러드 서지', text: '창으로 준 피해의 5%를 체력으로 흡수합니다 (1초에 최대 체력의 3%까지 — 처치 회복과 따로)' }, only: 'lancer', name: '블러드 스피어', tree: 'pas', icon: 44, v: L5([1, 1.25, 1.5, 1.75, 2.25]), cap: 0.04, steal: 0.05, awkCap: 0.03,   /* 638번(사용자 "블러드 스피어 현재의 절반 정도 수치로 너프"): 처치 회복 2~4.5 → 1~2.25, 초당 한도 8 → 4%, 각성 흡수 10 → 5%·한도 6 → 3% */   /* 629번(사용자 "초당 최대 4% → 8%로 올리기"): 처치 회복 한도 4 → 8%. 각성 흡수는 한도를 따로(awkCap 6%) — 둘을 한 한도로 묶어 두면 8% > 6% 라 각성이 손해가 된다 */   /* 531번(2026-12-03 사용자 "블러드 스피어 소폭 버프해 주고 각성하면 공격 데미지의 10%를 흡혈하는 건 어때"): 처치 회복 1.5~4 → 2~4.5, 초당 한도 3 → 4%. 각성 = 준 피해의 steal(10%)을 흡수 — 피해가 체력보다 훨씬 커서 한도 없이는 한 대에 가득 차므로 같은 초당 한도(각성하면 awkCap 6%) 안에서만 */
    desc: function (l) { return '창으로 적을 쓰러뜨릴 때마다 체력 +' + this.v(l) + ' (1초에 최대 체력의 ' + pc(this.cap) + '까지)'; } });   /* 흡혈: 무사의 처치 회복(BLADE.killHeal)과 같은 틀 — 초당 상한 */
  AS('lench', { only: 'lancer', name: '라이트닝 인챈트', tree: 'pas', icon: 42, v: L5([0.06, 0.12, 0.18, 0.24, 0.3]), shock: L5([0.02, 0.04, 0.06, 0.08, 0.1]), bossK: 0.5 /* 628번(사용자 "우두머리와 보스에게도 적용되게, 대신 효과가 반감되게"): 우두머리는 감속·불발·패턴 늦춤 모두 이 비율만큼 */, shockSlow: 0.5 /* 627번(사용자 "감전의 상태 이상 효과 추가: 50%로 느려짐"): 감전된 적의 걸음 × shockSlow — 덫의 감속과 겹치면 더 느린 쪽 */, shockSec: 1.5 /* 625번(사용자 "감전은 1.5초로 고정하고 마스터했을 때 10% 확률로"): 8~20%·3초 → 2~10%·1.5초 */,   /* 623번(2026-12-04 사용자 "라이트닝 인챈트에 효과 추가: 상태 이상 감전을 일정 확률로 건다. 감전에 걸린 적은 일정 시간 투사체와 마법을 쓰지 못함"): 때릴 때마다 shock 확률로 shockSec 초 감전(STATE.shock) — 원거리 적의 화살·탄, 술사의 마법·포격이 불발. 우두머리는 걸리지 않는다(보스 패턴은 그대로) */
    desc: function (l) { return '준 피해의 ' + pc(this.v(l)) + '만큼 번개 추가 피해. ' + pc(this.shock(l)) + ' 확률로 ' + this.shockSec + '초 동안 감전 — 감전된 적은 화살·마법을 쓰지 못하고 ' + Math.round((1 - this.shockSlow) * 100) + '% 느려집니다 (우두머리는 효과 절반)'; } });
  /* 753번(2026-12-08 사용자: 마법창병 패시브가 4개뿐이라 고를 게 없음 → 후보 중 「1·2·4」 = 포위 돌파·배수진·롱 리치, 다크 웨폰은 폐기. 공격 속도는 넣지 않는다 — 사용자 "기본 공격은 느린 것이 그 직업의 패널티, 대신 스킬 연계와 데미지"). 수치는 내 첫 값, 아이콘은 원작 액션 아이콘 */
  AS('siege', { awk: { name: '철옹성', text: '세는 적이 8명까지 늘어납니다' }, only: 'lancer', name: '포위 돌파', tree: 'pas', icon: 70, v: L5([0.02, 0.025, 0.03, 0.035, 0.04]), r: 110, n: 5, awkN: 8,
    desc: function (l) { return '가까운 적 한 명마다 받는 피해 −' + pc(this.v(l)) + ' (최대 ' + this.n + '명)'; } });
  AS('lastst', { awk: { name: '사지의 각오', text: '체력 30% 아래에서 받는 피해 −15%' }, only: 'lancer', name: '배수진', tree: 'pas', icon: 82, v: L5([0.01, 0.015, 0.02, 0.025, 0.03]), low: 0.3, def: 0.15,
    desc: function (l) { return '잃은 체력 10%마다 모든 피해 +' + pc(this.v(l)); } });
  AS('reach', { awk: { name: '창끝 일격', text: '사거리 끝 1/3에 맞은 적은 피해 +30%' }, only: 'lancer', name: '롱 리치', tree: 'pas', icon: 43, v: L5([0.08, 0.12, 0.16, 0.2, 0.24]), tip: 1.3,
    desc: function (l) { return '창 찌르기(기본 공격) 사거리 +' + pc(this.v(l)); } });
  AS('bpoint', { awk: { name: '철벽', text: '막기에 성공하면 0.8초 동안 무적이 됩니다' }, inv: 0.8 /* 614번(2026-12-04 사용자 "창 막기의 각성으로 성공 시 잠시 무적"): 무사의 검 막기 각성(567번, 0.5초)과 같은 틀 */, only: 'lancer', name: '창 막기' /* 529번(2026-12-03 사용자 "왜 막기 스킬이 안 나타나지? 사이드 스텝 말고 막기가 나와야 하는데"): 카드에는 나오고 있었는데 이름이 '브레이킹 포인트'라 막기인 줄 알 수 없었다 → 이름을 바꿈 */, tree: 'pas', icon: 1, v: L5([0.06, 0.1, 0.14, 0.18, 0.22]), desc: function (l) { return pc(this.v(l)) + ' 확률로 공격을 창으로 막습니다'; } });
  /* 530번(2026-12-03 사용자 "사이드 스텝 대신 파운틴 배리어를 넣고 체력 30% 이하면 발동으로 패시브 스킬 만들어서 넣어 줘"): 사이드 스텝(회피 5~17%)을 빼고 그 자리에 — 체력이 hp(30%) 이하가 되면 저절로 물의 장벽이 dur 초 동안 서서 받는 피해를 v 만큼 줄인다. 한 번 서면 cd 초 뒤에 다시. 수치(지속·감소량·대기)는 내가 고른 값 */
  AS('fbarrier', { only: 'lancer', name: '파운틴 배리어', tree: 'lance', slot: 1, icon: 16 /* 원본 파운틴 베리어(행동 16)의 아이콘 그대로 — 사용자 "파운틴 배리어 스킬 모양도 원본 거 사용해" */, cd: L5([25, 25, 25, 25, 25]), dur: L5([4, 5, 6, 7, 8]), v: L5([0.4, 0.5, 0.6, 0.7, 0.8]),   /* 612번(2026-12-04 사용자 "파운틴 배리어를 액티브로 옮기고 체력 이하 조건 없애 줘. 초도 레벨업당 증가"): 패시브(체력 30% 이하면 저절로, 5초) → 액티브(대기마다 적이 가까우면 펼침), 지속 4~8초. 대기 25초·피해 감소 40~80% 는 그대로 */
    desc: function (l) { return '물의 장벽을 펼쳐 ' + this.dur(l) + '초 동안 받는 피해를 ' + pc(this.v(l)) + ' 줄입니다. 대기 ' + this.cd(l) + '초'; } });
  /* 544번(2026-12-03 사용자가 붉은보석 빅 스패로우 아이콘을 보여 주며 "빅 스패로우 스킬 모양이 밋밋해, 참고해 봐. 활도 들어가게"): 비스듬히 당긴 활 위에 활보다 긴 큰 화살(창날 같은 촉, spearIc) + 화살을 감싼 빛줄기와 반짝임. 색은 원본 아이콘의 노랑 */
  SK.bsparrow.art = function (ctx, x, y, w, h) { var Y = '#fbf45a', Y2 = '#d8c832', K = '#4a4000', lw = Math.max(1, w * 0.03), i, g, st = [[0.3, -0.36, 0.09], [0.4, -0.12, 0.05], [0.12, -0.42, 0.05]], sx, sy, sr; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(x + w / 2, y + h / 2); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.save(); ctx.rotate(-0.7854);
    g = ctx.createLinearGradient(-0.5 * w, 0, 0.55 * w, 0); g.addColorStop(0, 'rgba(250,240,80,0)'); g.addColorStop(0.55, 'rgba(250,240,80,.28)'); g.addColorStop(1, 'rgba(255,250,170,.5)'); ctx.strokeStyle = g; ctx.lineWidth = w * 0.3; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(-0.5 * w, 0); ctx.lineTo(0.5 * w, 0); ctx.stroke(); ctx.lineCap = 'round';   /* 화살을 감싼 빛줄기 */
    ctx.strokeStyle = Y2; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(-0.2 * w, -0.4 * w); ctx.lineTo(-0.42 * w, 0); ctx.lineTo(-0.2 * w, 0.4 * w); ctx.stroke();   /* 당긴 시위 */
    for (i = 0; i < 2; i++) { ctx.strokeStyle = i ? Y : K; ctx.lineWidth = w * 0.065 + (i ? 0 : lw * 2); ctx.beginPath(); ctx.moveTo(-0.2 * w, -0.4 * w); ctx.quadraticCurveTo(0.1 * w, -0.3 * w, 0.04 * w, 0); ctx.quadraticCurveTo(0.1 * w, 0.3 * w, -0.2 * w, 0.4 * w); ctx.stroke(); }   /* 활대 */ ctx.restore();
    spearIc(ctx, 0.035 * w, -0.035 * h, w * 1.12, -0.7854, 1);   /* 큰 화살 */
    ctx.fillStyle = '#fffbe0'; for (i = 0; i < st.length; i++) { sx = st[i][0] * w; sy = st[i][1] * h; sr = st[i][2] * w; ctx.beginPath(); ctx.moveTo(sx, sy - sr); ctx.quadraticCurveTo(sx, sy, sx + sr, sy); ctx.quadraticCurveTo(sx, sy, sx, sy + sr); ctx.quadraticCurveTo(sx, sy, sx - sr, sy); ctx.quadraticCurveTo(sx, sy, sx, sy - sr); ctx.fill(); }
    ctx.restore(); };
  CLS.marcher = { name: '마법궁수', of: 'archer', icon: 5,
    art: function (ctx, x, y, w, h) {   /* 536번(2026-12-03 사용자가 붉은보석 보이드 보우 아이콘을 보여 주며 "전직 그림에서 마법궁수 아이콘을 이거 참고해서 다시 그려. 활이 나와야 함. 색깔은 기존과 동일"): 비스듬히 당긴 활 + 메긴 화살 + 마법의 반짝임. 색은 원본 아이콘의 노랑 */
      var Y = '#fbf45a', Y2 = '#d8c832', K = '#4a4000', lw = Math.max(1, w * 0.03), i, st = [[-0.34, -0.3, 0.1], [0.3, 0.33, 0.075], [0.36, -0.06, 0.05]], sx, sy, sr; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(x + w / 2, y + h / 2); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.save(); ctx.rotate(-0.7854);   /* 화살이 오른쪽 위를 본다 */
      ctx.strokeStyle = Y2; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(-0.06 * w, -0.43 * w); ctx.lineTo(-0.3 * w, 0); ctx.lineTo(-0.06 * w, 0.43 * w); ctx.stroke();   /* 당긴 시위 */
      for (i = 0; i < 2; i++) { ctx.strokeStyle = i ? Y : K; ctx.lineWidth = w * (i ? 0.075 : 0.075) + (i ? 0 : lw * 2); ctx.beginPath(); ctx.moveTo(-0.06 * w, -0.43 * w); ctx.quadraticCurveTo(0.27 * w, -0.34 * w, 0.2 * w, 0); ctx.quadraticCurveTo(0.27 * w, 0.34 * w, -0.06 * w, 0.43 * w); ctx.stroke(); }   /* 활대 */
      ctx.strokeStyle = K; ctx.lineWidth = w * 0.045 + lw * 2; ctx.beginPath(); ctx.moveTo(-0.3 * w, 0); ctx.lineTo(0.36 * w, 0); ctx.stroke(); ctx.strokeStyle = Y; ctx.lineWidth = w * 0.045; ctx.beginPath(); ctx.moveTo(-0.3 * w, 0); ctx.lineTo(0.36 * w, 0); ctx.stroke();   /* 화살대 */
      ctx.fillStyle = Y; ctx.strokeStyle = K; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(0.5 * w, 0); ctx.lineTo(0.32 * w, -0.1 * w); ctx.lineTo(0.36 * w, 0); ctx.lineTo(0.32 * w, 0.1 * w); ctx.closePath(); ctx.fill(); ctx.stroke();   /* 촉 */
      ctx.beginPath(); ctx.moveTo(-0.3 * w, 0); ctx.lineTo(-0.4 * w, -0.08 * w); ctx.lineTo(-0.3 * w, -0.08 * w); ctx.lineTo(-0.2 * w, 0); ctx.lineTo(-0.3 * w, 0.08 * w); ctx.lineTo(-0.4 * w, 0.08 * w); ctx.closePath(); ctx.fill(); ctx.stroke();   /* 깃 */ ctx.restore();
      ctx.fillStyle = Y; for (i = 0; i < st.length; i++) { sx = st[i][0] * w; sy = st[i][1] * h; sr = st[i][2] * w; ctx.beginPath(); ctx.moveTo(sx, sy - sr); ctx.quadraticCurveTo(sx, sy, sx + sr, sy); ctx.quadraticCurveTo(sx, sy, sx, sy + sr); ctx.quadraticCurveTo(sx, sy, sx - sr, sy); ctx.quadraticCurveTo(sx, sy, sx, sy - sr); ctx.fill(); }   /* 마법의 반짝임 (네 갈래 별) */
      ctx.restore(); }, col: '#ff9db0', unit: ARC_ID, hp: 50, hpLv: 6, armor: 0.9,   /* 479번: 전직 체력 +30 → +50, 레벨마다 +5 → +6, 받는 피해 ×1.05 → ×0.9 — 버프를 올려도 마법궁수만 무사에 못 미쳐서 */ lines: ['활에 마법을 실어 더 멀리, 더 세게 쏩니다', '관통하는 화살, 저격·얼음 화살·미끼', '궁극기 「화염 폭우」: 불화살 세례'] };
  CLS.lancer = { name: '마법창병', of: 'archer', icon: 95, col: '#8fd0ff', unit: LAN_ID, hp: 90, hpLv: 8, armor: 0.85, drop: ['spread', 'dshot', 'machine', 'astorm', 'bstep', 'bmast', 'regen'],   /* 595번(사용자 "해독 스킬도 창병에서 빼줘"): regen 도 전직 때 사라지고 카드로 환급 */   /* 594번(2026-12-04 사용자 "창병인데 궁수 기본 스킬이 계속 선택지로 뜨는 현상"): 보우 스트라이킹(bmast, 542번에 새 열쇠로 다시 만든 활 패시브)이 빠져 있어 마법창병 카드에 계속 떴다 */   /* 475번(2026-12-03 사용자 "보우 스트라이킹은 마법창병에서 사라지는 게 낫고 신규 스킬을 줘야 할 듯"): 활 패시브도 전직 때 사라지고 그 단계만큼 카드로 — 대신 마법창병 전용 패시브 블러드 스피어(ldrain) */ lines: ['활을 내려놓고 긴 창으로 가까이서 찌릅니다', '적을 밀어내고 기절시키며 버팁니다', '궁극기 「가디언 포스트」: 번개 기둥'] };   /* 487번(2026-12-03 사용자 "전직 설명을 윤문, 너무 길어 — '활 스킬은~'부터 빼 줘") */
  ULT.marcher = { name: '화염 폭우', icon: 97, cd: q('raincd', 40),
    art: function (ctx, x, y, w, h) {   /* 555번(2026-12-04 사용자 "궁수의 궁극기 아이콘이 화살과 불로 … 뭉개지는 느낌으로", 참고 그림 = 붉은보석풍 아이콘: 한 색 불길 위에 오른쪽 아래로 꽂히는 어두운 화살) → 558·563번(세 겹 불길, 물방울 불꽃 + 화살 셋 — "초등학생이 그린 그림 같아", "불을 여러 겹으로 하지 말고 단순명료하게") → 564번(사용자가 참고 그림을 다시 주며 "이것과 가장 유사하게"): 참고 그림을 확대해 읽은 구도 그대로 **20×20 점을 직접 찍는다** — 높이가 다른 뾰족한 불길 다섯이 솟은 한 색 덩어리, 그 위에 화살대와 촉을 비워 둔다(skArt 가 빈 자리에 검은 테를 둘러 어두운 화살이 된다). 곡선으로 그려 굳히는 방식과 pixelfx 불덩이 합성은 해 보고 버림 */
      /* 663번(사용자 "화살 모양을 너무 대충 그렸어"): 661번의 20×20 점(세모 + 한 점 대)이 화살로 안 읽혀 → 40×40 칸(원작 아이콘 크기, 굳힐 때 그대로)에 제대로 된 화살 셋을 그린다: 미늘 있는 촉(뒤가 파인 마름모) · 두 점 대 · 꼬리 깃 세 쌍. 665번(사용자 "비스듬히 하지 말고 위에서 똑바로 떨어지게"): 셋이 하늘에서 곧장 아래로 떨어지고(높이 엇갈림), 위로 끊긴 속도선. skArt 가 원작 노랑으로 굳히고 검은 테를 두른다 */
      var k = w / 40, dx = 0, dy = 1, nx = 1, ny = 0, P = function (cx, cy, a, o) { return [x + (cx + a * dx + o * nx) * k, y + (cy + a * dy + o * ny) * k]; }, A = [[-11, 13, 25], [0, 17, 27], [11, 11, 24]], i, j;
      ctx.save(); ctx.fillStyle = ctx.strokeStyle = 'rgb(255,250,65)'; ctx.lineCap = 'butt';
      for (i = 0; i < A.length; i++) { var o = A[i][0], ta = A[i][1], L = A[i][2], p, q2, b;
        ctx.lineWidth = 2.2 * k; p = P(20, 20, ta - 6, o); q2 = P(20, 20, ta - L, o); ctx.beginPath(); ctx.moveTo(q2[0], q2[1]); ctx.lineTo(p[0], p[1]); ctx.stroke();   /* 대 */
        ctx.beginPath(); p = P(20, 20, ta, o); ctx.moveTo(p[0], p[1]); b = P(20, 20, ta - 8, o + 4.2); ctx.lineTo(b[0], b[1]); b = P(20, 20, ta - 5.5, o); ctx.lineTo(b[0], b[1]); b = P(20, 20, ta - 8, o - 4.2); ctx.lineTo(b[0], b[1]); ctx.closePath(); ctx.fill();   /* 미늘 촉 */
        ctx.lineWidth = 1.6 * k; for (j = 0; j < 3; j++) { var fa = ta - L + 1 + j * 2.6; p = P(20, 20, fa + 2.2, o); ctx.beginPath(); b = P(20, 20, fa, o + 3.2); ctx.moveTo(b[0], b[1]); ctx.lineTo(p[0], p[1]); b = P(20, 20, fa, o - 3.2); ctx.lineTo(b[0], b[1]); ctx.stroke(); }   /* 꼬리 깃 */
        ctx.lineWidth = 1.2 * k; for (j = 0; j < 1; j++) { var sa = ta - L - 3 - j * 6; p = P(20, 20, sa, o); q2 = P(20, 20, sa - 3, o); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q2[0], q2[1]); ctx.stroke(); } }   /* 속도선 */
      ctx.restore(); }, cast: 1, n: q('rainn', 40), nGrow: 0.05, nMax: 70, grow: 0.05, mulMax: 2.5, gap: 0.045, r: 46, mul: q('rainmul', 2.5), burn: 0.6, sea: 5,   /* 565번: 563번에서 그림을 바꾸다 이 줄을 같이 지워 1.2.41·1.2.42 의 화염 폭우가 수치 없이 나갔다(설명에 undefined, 불화살이 안 쏟아짐) — 되살림 */
    desc: function () { return '하늘로 화살 한 발을 쏘면 불화살 ' + this.n + '발이 화면 전체에 쏟아집니다. 착탄 피해 ' + pc(this.mul) + ', 떨어진 자리는 ' + this.sea + '초 동안 불바다(초당 ' + pc(this.burn) + '). 쏘는 ' + this.cast + '초 동안 무적이고 움직일 수 없습니다. 레벨이 오를수록 화살 수·피해가 늘어납니다. 대기 ' + this.cd + '초'; } };
  ULT.lancer = { name: '가디언 포스트', icon: 18, cd: q('postcd', 30), dur: 8, r: 175, def: 0.5 /* 694번: 안 쓴다(회피로 바뀜) */,   /* 597번(2026-12-04 사용자 "(궁의) 반경 내에 있으면 방어력 두 배로 상승"): 기둥이 서 있는 동안 반경 r 안에 있으면 받는 피해 × def */   /* 526번(2026-12-03 사용자 "마법창병의 궁 지속 시간이 너무 김, 쿨타임도 너무 길어"): 지속 20→8초, 대기 45→30초 */ n: q('postn', 999), tick: 0.5, mul: q('postmul', 1.8),   /* 598번(2026-12-04 사용자 "6,7에서 창병이 약해진다는 피드백" → 궁만, "1번인데 6마리 제한 없이 모두 다"): 피해 1.2 → 1.8, 대상 6 → 반경 안 전부 */
    desc: function () { return '창을 땅에 꽂아 번개 기둥을 세웁니다. 기둥은 ' + this.dur + '초 동안 둘레(반경 ' + this.r + ')의 모든 적에게 ' + this.tick + '초마다 방전합니다(각 ' + pc(this.mul) + '). 맞은 적은 감전(화살·마법 못 씀, 느려짐). 기둥 둘레 안에서는 모든 공격을 회피합니다. 대기 ' + this.cd + '초'; } };

  P._bossStar = function (u, bs) {   /* 723번(사용자 \"중간보스·최종보스 왼쪽 발 아래에, 완전한 분홍이 아니라 살짝 투명하게\"): 원작 별(bar.spr 7번)을 분홍으로 물들여(722번) 발 왼쪽 아래에 반투명으로. 체력바 옆 별은 뺌. 그림 전체가 bs 배로 그려지므로 bs 로 나눠 화면에서 원작 크기(15×14) */
    var HB = root.MW && root.MW.hpbar, him = this.D.assets.get('hpbar'), ctx = this.D.ctx; if (!HB || !him || !HB.frames) return; var f = HB.frames[7], bk = 1 / (bs || 1), sw = Math.round(f[2] * bk), sh = Math.round(f[3] * bk);
    var pk = this._pinkStar || (this._pinkStar = (function () { var c = document.createElement('canvas'), g; c.width = f[2]; c.height = f[3]; g = c.getContext('2d'); g.drawImage(him, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]); var im = g.getImageData(0, 0, c.width, c.height), d = im.data, i, t; for (i = 0; i < d.length; i += 4) { t = Math.min(1, (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 240); var C0 = [175, 45, 60], C1 = [240, 100, 130], C2 = [253, 180, 200], u2 = t < 0.6 ? t / 0.6 : (t - 0.6) / 0.4, A = t < 0.6 ? C0 : C1, B = t < 0.6 ? C1 : C2, k; for (k = 0; k < 3; k++) d[i + k] = A[k] + (B[k] - A[k]) * u2; if (t < 0.25) d[i + 3] = Math.round(d[i + 3] * 0.35); } g.putImageData(im, 0, 0); return c; })());   /* 724번(사용자 "캡처 화면과 최대한 비슷한 색"): 원작 캡처 두 장에서 뽑은 색 — 어두운 가장자리 (175,45,60) · 몸통 (240,100,130) · 밝은 가운데 (253,180,200). 검은 테두리는 거의 투명하게(캡처엔 테두리가 안 보임) */
    var sx = Math.round(u.x - 26 * bk - sw / 2), sy = Math.round(u.y + 3 * bk - sh / 2), hx = sx + sw / 2, hy = sy + sh / 2, hr = sw * 0.72, hg; ctx.save(); hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, hr); hg.addColorStop(0, 'rgba(245,105,135,0.6)'); hg.addColorStop(0.72, 'rgba(225,75,105,0.5)'); hg.addColorStop(1, 'rgba(225,75,105,0)');   /* 725번(사용자 "별 주변의 원 같은 것도"): 원작처럼 별을 감싸는 둥근 분홍 원판(가장자리만 흐리게) */ ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hx, hy, hr, 0, 6.2832); ctx.fill();   ctx.globalAlpha *= 0.85; ctx.drawImage(pk, 0, 0, f[2], f[3], sx, sy, sw, sh); ctx.restore(); };
  P._arcStart = function () {
    var self = this, D = this.D, S = root.location.search; arc0Type(D); arcType(D); lanType(D); this._need([ARC0_ID, ARC_ID, LAN_ID]); Object.keys(AFX).forEach(function (k) { var d = D.data.fx.arms[AFX[k]]; (d && d.sheets || []).forEach(function (n) { D._loadFxSheet(n); }); });
    this.sk = { bow: 1, blink: 1 }; this.order = ['bow']; this.cls = null;
    this.A = { shots: [], fires: [], fx: [], bolts: [], post: null, lock: 0, pose: null, sweepAt: 0, mwUntil: 0, ivUntil: 0, ivNext: 0, autoAt: 0, bowT: -9, promoted: null, sndT: -9 };
    if (this._has(ARC0_ID)) this._arcSkin();
    if (D.rsMin !== 2) { D.rsMin = 2; D._resize(); }   /* 463번: 2배 그림이 보이도록 캔버스를 2배로(화면이 그만큼 촘촘할 때만) */
    var pre = /[?&]sk=([a-z,]+)/.exec(S), pc0 = /[?&]cls=([a-z]+)/.exec(S);   /* 시험용: ?hero=archer&cls=lancer&sk=lunge,radial&sklv=5 */
    if (pc0 && CLS[pc0[1]] && CLS[pc0[1]].of === 'archer') this._promote(pc0[1]);
    if (pre) pre[1].split(',').forEach(function (k) { var s = SK[k]; if (!s || !s.ch || (s.only && s.only !== self.cls)) return; if (!self.sk[k] && s.slot) self.order.push(k); self.sk[k] = q('sklv', 3); });
  };
  P._arcSkin = function () { var D = this.D, h = this.hero, mh = h.maxHp, hp = h.hp; h.setType(arc0Type(D)); D._applyType(h); h.imgKey = null; h.maxHp = mh; h.hp = Math.min(mh, hp); this.speed = h.speedPx * CFG.SPEED; };   /* 그림만 바꾼다 — 체력·걸음은 도둑 것 */
  P._arcPromoted = function (cls) {   /* 전직하는 순간 한 번: 마법창병은 활(화살 쏘기)을 내려놓고 찌르기(그 단계 그대로)·휘두르기를 받는다 */
    var A = this.A, h = this.hero; if (!A || A.promoted === cls) return; A.promoted = cls;
    /* 524번(2026-12-03 사용자 "전직하자마자 왜 빅 스패로우를 주고 스프레드 애로우는 한 번도 스킬 선택에 안 나오게 해 놨어? 전부 선택 가능으로 바꿔 놔"): 516번의 '전직하는 순간 빅 스패로우 1단계 지급'을 뺐다 — 다른 스킬처럼 카드로 고른다 */
    if (cls === 'lancer') { var bl = this.sk.bow || 1; delete this.sk.bow; this.order = this.order.filter(function (k) { return k !== 'bow'; }); if (!this.sk.thrust) this.sk.thrust = bl; this.order = ['thrust'].concat(this.order.filter(function (k) { return k !== 'thrust'; })); }
  };
  P._decoyBoom = function (Q) {   /* 미끼가 사라지며 터진다 — 둘레 r 안의 적에게 피해 */
    var D = this.D, T = D.time, F = this.foes, i = this.decoys.indexOf(Q); if (i < 0) return; this.decoys.splice(i, 1);
    for (i = 0; i < F.length; i++) { var u = F[i]; if (u.state === 'dead' || u.rush) continue; var qd = Math.hypot(u.x - Q.x, (u.y - Q.y) / 0.62) - (u.bf ? CFG.BOSSF.bodyR : 0); if (qd <= Q.r) this._aHit(u, Q.mul); if (!u.boss && u.state !== 'dead' && qd <= (Q.stoneR || Q.r)) u.stunUntil = Math.max(u.stunUntil || 0, T + Q.stone); }   /* 726번: 피해는 r 안, 석화는 더 넓은 stoneR 안 */
    this._afx(Q.x, Q.y, 14, (Q.stoneR || Q.r) / 80, 1);   /* 726번: 원작 턴 언데드(이펙트 칸 14) */
    for (i = 0; i < F.length; i++) F[i].lureUntil = 0;   /* 다른 미끼가 남아 있으면 다음 프레임에 다시 걸린다 */
    this.bursts.push({ x: Q.x, y: Q.y, t0: T, k: 'h', a: D.rng.next() * 6.28, life: 0.5, r: 54 }); this.bursts.push({ x: Q.x, y: Q.y - 14, t0: T, k: 'e', a: D.rng.next() * 6.28, life: 0.6, r: 64, c: '255,240,170' });   /* 491번(사용자 "디코이 폭발 연출을 좀 더 확장해도 좋을 듯"): 34 → 54 */   /* 489번(사용자 "폭발 이펙트가 너무 넓어 — 몸 밖으로 크게 퍼지지 않게" · "폭발이라는 느낌이 안 들긴 해"): 넓게 퍼지는 고리(디스트로이 언홀리) 대신 몸 크기의 빛 폭발 — 피해 범위는 그대로 */ D._play(5064, 0.45); this.shakeUntil = T + 0.2; this.shakeLen = 0.2; this.shakeAmp = 3;
  };
  P._aHit = function (u, mul, big, cb) {   /* 궁수 계열의 모든 피해가 여기를 지난다: 마법창병의 공격 배수·라이트닝 인챈트, 마법궁수의 헌터즈 아이 */
    var h = this.hero, lench = this.cls === 'lancer' ? this._pv('lench') : 0, k = (this.cls === 'marcher' ? AR.marAtk : AR.newAtk) * (this.cls === 'lancer' ? AR.lanAtk * (1 + lench) : 1); if (this.cls === 'marcher' && this.sk.heye && Math.hypot(u.x - h.x, u.y - h.y) > AR.far) k *= 1 + this._pv('heye'); if (this.A && this.D.time < this.A.mwUntil) k *= SK.mweapon.mul;   /* mwUntil = 매직 웨폰·다크 웨폰 공용 */
    var hp0 = u.state === 'dead' ? 0 : u.hp; this._hitFoe(u, this._base() * mul * k, h.act.arm, big || 0, cb, lench > 0 ? lench / (1 + lench) : 0);   /* 615번: 라이트닝 인챈트의 번개 몫은 따로 파란 숫자 */
    if (lench > 0 && u.state !== 'dead' && this.D.rng.next() < SK.lench.shock(this._lvOf('lench'))) {   /* 628번: 우두머리도 (효과는 shockOK·slowK·_bEvery 에서 절반) */ var TS0 = this.D.time; if (!(u.shockUntil > TS0)) this._afx(u.x, u.y - (u.headY || 30) * 0.5, AFX.bolt, 0.55, 0.8); u.shockUntil = TS0 + SK.lench.shockSec; }   /* 623번: 감전 — 새로 걸릴 때만 작은 번개 */
    if (this.cls === 'marcher' && this.sk.sharvest && u.state === 'dead' && !u.souled) { u.souled = 1; if (true /* 718번(사용자 "소울 하베스트의 멀리 있는 적 조건을 없애줘"): 거리 조건 삭제 — 어디서 쓰러뜨려도 */) { var selfS = this, TS = this.D.time, sl2 = this.sk.sharvest; this.A.fx.push({ k: 'soul', x: u.x, y: u.y - (u.headY || 30) * 0.5, t0: TS, life: 0.5 });
      this.queue.push({ at: TS + 0.5, fn: function () { var hh = selfS.hero, G = SK.sharvest; if (selfS.over || hh.state === 'dead') return; var sc2 = Math.floor(selfS.D.time); if (selfS.soulSec !== sc2) { selfS.soulSec = sc2; selfS.soulGot = 0; } var sv = Math.min(G.v(sl2), hh.maxHp * G.cap - selfS.soulGot); if (!(sv > 0)) return; selfS.soulGot += sv; selfS._heal(sv); } }); } }
    if (this.cls === 'marcher' && this.sk.sharvest && this._awk('sharvest') && hp0 > 0) { var GS = SK.sharvest, TS2 = this.D.time; this.soulAcc = (this.soulAcc || 0) + (u.state === 'dead' ? hp0 : Math.max(0, hp0 - Math.max(0, u.hp))) * GS.steal;   /* 659번 각성 '영혼 수확': 준 피해(남은 체력을 넘긴 몫은 빼고)의 steal 을 모아 */
      if (this.soulAcc > 0 && TS2 - (this.soulFxT || -9) >= GS.soulGap) { var selfA = this, amt = this.soulAcc; this.soulAcc = 0; this.soulFxT = TS2; this.A.fx.push({ k: 'soul', x: u.x, y: u.y - (u.headY || 30) * 0.5, t0: TS2, life: 0.5 });
        this.queue.push({ at: TS2 + 0.5, fn: function () { var hh2 = selfA.hero; if (selfA.over || hh2.state === 'dead') return; var sc3 = Math.floor(selfA.D.time); if (selfA.soulSecS !== sc3) { selfA.soulSecS = sc3; selfA.soulGotS = 0; } var sv2 = Math.min(amt, hh2.maxHp * GS.awkCap - selfA.soulGotS); if (sv2 > 0) { selfA.soulGotS += sv2; selfA._heal(sv2); } } }); } }
    if (this.cls === 'lancer' && this.sk.ldrain) { var LD = SK.ldrain, la = this._awk('ldrain'), want = 0, wantS = 0; if (u.state === 'dead' && !u.drained) { u.drained = 1; want += LD.v(this.sk.ldrain); } if (la && hp0 > 0) wantS += (u.state === 'dead' ? hp0 : Math.max(0, hp0 - Math.max(0, u.hp))) * LD.steal;   /* 쓰러진 적은 hp 가 안 깎인 채 남으므로 남아 있던 체력 전부로 친다 */   /* 각성: 준 피해(남은 체력을 넘긴 몫은 빼고)의 10% */
      if (want > 0 || wantS > 0) { var sec = Math.floor(this.D.time); if (this.drainSec !== sec) { this.drainSec = sec; this.drainGot = 0; this.drainGotS = 0; } var dv = Math.max(0, Math.min(want, h.maxHp * LD.cap - this.drainGot)), dvS = Math.max(0, Math.min(wantS, h.maxHp * LD.awkCap - (this.drainGotS || 0))); this.drainGot += dv; this.drainGotS = (this.drainGotS || 0) + dvS; if (dv + dvS > 0) this._heal(dv + dvS); } } };   /* 629번: 처치 회복(cap 8%)과 각성 흡수(awkCap 6%)는 1초 한도를 따로 센다 */
  P._ashot = function (o) { var h = this.hero; if (o.x == null) { o.x = h.x; o.y = h.y; } o.z = o.z != null ? o.z : h.headY * 0.55; o.t0 = this.D.time; o.hit = {}; o.go = 0; if (this.A.shots.length < 260) this.A.shots.push(o); return o; };
  P._arrow = function (tgt, mul, o) { var h = this.hero, dx = tgt.x - h.x, dy = tgt.y - h.y, d = Math.hypot(dx, dy) || 1, s = { kind: 'arrow', tgt: tgt, vx: dx / d, vy: dy / d, spd: AR.shot, max: 440, mul: mul }; if (o) Object.keys(o).forEach(function (k) { s[k] = o[k]; }); return this._ashot(s); };
  P._shootPose = function (u) { var D = this.D, h = this.hero; if (this.cls === 'lancer') { this._lanPose(u.x - h.x, u.y - h.y, false); return; } D._faceVec(h, u.x - h.x, u.y - h.y, true); h.state = 'attack'; h.at = 0; this.aimUntil = D.time + h.t.anim.atk.n / (D.rules.tps * CFG.ATK.anim) + 0.05; };
  P._lanPose = function (dx, dy, spin) { var D = this.D, h = this.hero; if (dx || dy) D._faceVec(h, dx, dy, true); if (h.t.spinA) h.t.anim.atk = spin ? h.t.spinA : h.t.thrustA; h.state = 'attack'; h.at = 0; this.aimUntil = D.time + h.t.anim.atk.n / (D.rules.tps * CFG.ATK.anim) + 0.05; };
  P._lanSpin = function (r, mul, push, stun, col) {   /* 창을 돌린다: 둘레 r(세로는 눌린 타원) 안의 적 모두에게 피해 — push 만큼 밀어내고 stun 초 기절(우두머리 제외) */
    var h = this.hero, F = this.foes, T = this.D.time, i; this._lanPose(0, 0, true);
    for (i = 0; i < F.length; i++) { var u = F[i]; if (u.state === 'dead' || u.rush) continue; var dx = u.x - h.x, dy = u.y - h.y, d = Math.hypot(dx, dy / 0.62) - (u.bf ? CFG.BOSSF.bodyR : 0); if (d > r) continue; this._aHit(u, mul); if (u.state === 'dead' || u.boss) continue;
      if (push) { var dd = Math.hypot(dx, dy) || 1; u.x += dx / dd * push; u.y += dy / dd * push; } if (stun) u.stunUntil = Math.max(u.stunUntil || 0, T + stun); }
    this.A.fx.push({ k: 'ring', x: h.x, y: h.y, r: r, t0: T, life: 0.3, col: col || '190,225,255' }); this._afx(h.x, h.y - h.headY * 0.4, AFX.swirl, Math.max(0.55, r / 150), 0.85);   /* 468번: 사용자 "이펙트가 너무 커" — 1~1.97배 → 0.6~0.92배 */ this.D._play(h.act.snd, 0.35); };
  P._fireBlast = function (x, y, r, mul, burn, bolt, sec) {   /* 터지는 자리: 둘레 r 안에 피해 + 화상(출혈과 같은 틀 — 초당 burn). bolt = 번개 색 */
    var F = this.foes, T = this.D.time, i, A = this.A;
    for (i = 0; i < F.length; i++) { var u = F[i]; if (u.state === 'dead' || u.rush || Math.hypot(u.x - x, (u.y - y) / 0.62) > r + (u.bf ? CFG.BOSSF.bodyR : 0)) continue; this._aHit(u, mul); if (burn && u.state !== 'dead') { u.bleedUntil = Math.max(u.bleedUntil || 0, T + (sec || 3)); u.bleed = Math.max(u.bleed || 0, this._base() * burn); } }
    if (bolt) { this._afx(x, y, AFX.bolt, 0.6, 0.75); } else { this._afx(x, y - 10, AFX.boom, Math.max(0.45, r / 70)); this._afx(x, y, AFX.fring, Math.max(0.5, r / 50), 0.8); }
    if (T - A.sndT > 0.1) { A.sndT = T; this.D._play(bolt ? 5012 : 5064, 0.2); } };
  P._firePatch = function (x, y, r, dur, dps, cold) { var A = this.A, T = this.D.time; if (A.fires.length >= 70) A.fires.shift(); A.fires.push({ x: x, y: y, r: r, t0: T, until: T + dur, next: T + 0.5, mul: dps * 0.5, ph: this.D.rng.next() * 6.28, cold: !!cold }); };   /* cold = 냉기(글레이셜 샤드 각성): 같은 틀, 그림만 푸른 서리 */
  P._interval = function (sd) {   /* 인터벌 슈터: 곁에 뜬 마법 활이 한 발 (sd = −1 왼쪽 · 1 오른쪽) */
    var l = this.sk.interval, h = this.hero; if (!l) return; var u = this._nearest(1, AR.mrange, null)[0]; if (!u) return; var bx = h.x, by = h.y, dx = u.x - bx, dy = u.y - by, d = Math.hypot(dx, dy) || 1;   /* 657번: 머리 위의 활에서 쏜다 */
    this._ashot({ kind: 'seek', x: bx, y: by, z: h.headY + 15, tgt: u, vx: dx / d, vy: dy / d, spd: AR.shot, max: 460, mul: SK.interval.v(l) }); this.A.bowT = this.D.time; };
  /* 기본 공격 (update 가 부른다): 궁수·마법궁수 = 화살 쏘기 / 마법창병 = 찌르기(단일)와 휘두르기(범위)가 각자의 박자로 */
  P._arcAtk = function () {
    var D = this.D, T = D.time, h = this.hero, A = this.A; if (!A || this.over || T < A.lock || h.state === 'dead') return;
    var spd = (1 - this._pv('haste')) / (T < this.buff.magic ? 1.15 : 1), lvk = Math.max(CFG.ATK.min, CFG.ATK.sec - CFG.ATK.lv * (this.lv - 1));
    if (this.cls === 'lancer') {
      var rl = this._lvOf('reach'), tR = AR.thrustR * (1 + (rl ? SK.reach.v(rl) : 0)), n1 = this._nearest(1, tR, null)[0];
      if (this.atkCd <= 0 && n1) { var tl = this.sk.thrust || 1; this.atkCd = lvk * SK.thrust.sec(tl) * spd; this._lanPose(n1.x - h.x, n1.y - h.y, false); this._aHit(n1, SK.thrust.dmg(tl) * (this._awk('reach') && Math.hypot(n1.x - h.x, n1.y - h.y) > tR * 2 / 3 ? SK.reach.tip : 1), 1.4);
        A.fx.push({ k: 'stab', x: h.x, y: h.y - h.headY * 0.5, a: Math.atan2(n1.y - h.y, n1.x - h.x), len: Math.hypot(n1.x - h.x, n1.y - h.y) + 16, t0: T, life: 0.16 }); this._afx(n1.x, n1.y - n1.headY * 0.5, AFX.cut, 0.7); D._play(h.act.snd, 0.3); }
      if (this.sk.sweep && T >= A.sweepAt && this._nearest(1, SK.sweep.r(this.sk.sweep), null).length) { var sl = this.sk.sweep; A.sweepAt = T + SK.sweep.cd(sl) * spd; this._lanSpin(SK.sweep.r(sl), SK.sweep.dmg(sl), 0, 0); if (this._awk('sweep')) A.sweep2 = T + SK.sweep.again; }
      if (A.sweep2 && T >= A.sweep2) { A.sweep2 = 0; this._lanSpin(SK.sweep.r(this.sk.sweep), SK.sweep.dmg(this.sk.sweep), 0, 0); }   /* 618번: 휘두르기 각성 — 한 번 더 */
      return; }
    var near = this._nearest(1, this.cls === 'marcher' ? AR.mrange : AR.range, null)[0];
    if (this.atkCd <= 0 && near) { var bl = this.sk.bow || 1; this.atkCd = lvk * SK.bow.sec(bl) * spd * (T < A.mwUntil && this._awk('mweapon') ? SK.mweapon.fast : 1); this._shootPose(near); var dsl = this.sk.dshot, dc = dsl ? SK.dshot.n(dsl) : 1, dcb = dsl && this._awk('dshot') ? 9 : 0, ddx = near.x - h.x, ddy = near.y - h.y, ddd = Math.hypot(ddx, ddy) || 1, di; for (di = 0; di < dc; di++) { var ao = this.cls === 'marcher' ? { tgt: null, pierce: AR.mpierce } : {}, dof = (di - (dc - 1) / 2) * SK.dshot.gap; if (dcb) ao.cb = dcb; ao.x = h.x - ddy / ddd * dof; ao.y = h.y + ddx / ddd * dof; if (di) ao.nohit = 1; var dsh = this._arrow(near, SK.bow.dmg(bl) * (di ? SK.dshot.dmg(dsl) : 1), ao); if (!di) var ds0 = dsh; else (function (g, a0, b0) { a0.on = function (s0, u0) { if (u0.state !== 'dead') g._aHit(u0, b0.mul, 0, b0.cb); }; a0.end = function () { b0.go = b0.max; }; })(this, ds0, dsh); }   /* 더블 샷: 나란히 2발 */   /* 514번(2026-12-03 사용자 "더블 샷을 타게팅 스킬로 — 두 개는 무조건 맞든지 안 맞든지"): 두 화살은 한 묶음 — 판정은 첫 화살만 하고(둘째는 nohit, 그림만), 첫 화살이 맞은 적에게 둘째 화살의 피해도 그 자리에서 함께 들어간다. 첫 화살이 사라지면 둘째도 사라진다. 따로 날아가 다른 적을 맞히는 일은 없다 */   /* 497번(2026-12-03 사용자 "마법궁수로 전직하면 기본 공격을 관통으로"): 곧게 날아 적 mpierce 명을 더 꿰뚫는다(쫓아가지 않음) */ D._play(h.act.snd, 0.3); }
  };
  /* 스킬 (_growStep 이 부른다) */
  P._arcStep = function (dt, due, HS) {
    var self = this, D = this.D, T = D.time, h = this.hero, A = this.A, tm = this.tm, F = this.foes, l, k, i; if (!A) return;
    /* 파운틴 배리어: 612번부터 액티브 — 아래 due('fbarrier') */
    var FC =(1 - this._pv('focus')) * HS, rng = this.cls === 'marcher' ? AR.mrange : AR.range, cast = function (key) { tm[key] = SK[key].cd(self.sk[key]) * FC; };
    if (T < A.lock && h.state !== 'dead') { h.state = 'attack'; h.at = Math.min(h.t.anim.atk.n - 1, A.pose === 'up' ? 2 : 4); this.aimUntil = T + 0.1; if (A.pose === 'up') D._faceVec(h, 0, -1, true); else if (A.pose === 'aim') D._faceVec(h, Math.cos(A.aimAng), Math.sin(A.aimAng), true); }   /* 668번: 빅 스패로우를 겨누는 동안 그쪽을 본다 */
    tm.sweep = this.cls === 'lancer' ? Math.max(0, A.sweepAt - T) : 0;
    if (due('spread')) { l = this.sk.spread; var sn = this._nearest(1, rng, null)[0];
      if (sn) { cast('spread'); var sa = Math.atan2(sn.y - h.y, sn.x - h.x), pr = this._awk('spread') ? 1 : 0, n = SK.spread.n(l) + (pr ? SK.spread.awkN : 0), half = 0.2 + n * 0.035; this._shootPose(sn);
        for (k = 0; k < n; k++) { var a = sa - half + (n > 1 ? k / (n - 1) : 0.5) * 2 * half; this._ashot({ kind: 'arrow', vx: Math.cos(a), vy: Math.sin(a), spd: AR.shot, max: rng + 40, mul: SK.spread.dmg(l), pierce: pr }); } D._play(h.act.snd, 0.4); } else tm.spread = 0.3; }
    if (due('astorm')) { l = this.sk.astorm; var zA = this._awk('astorm'), zR = rng * (zA ? SK.astorm.awkR : 1), zF = this._nearest(1, zR, null)[0];
      if (zF) { cast('astorm'); var zN = SK.astorm.n(l) + (zA ? SK.astorm.awkN : 0), zD = SK.astorm.dmg(l); this._shootPose(zF);
        for (k = 0; k < SK.astorm.w(l); k++) (function (wi) { self.queue.push({ at: T + wi * 0.22, fn: function () { var hh = self.hero, T2 = self.D.time; if (self.over || hh.state === 'dead') return;
          self._nearest(zN, zR, null).forEach(function (u) { self._aHit(u, zD, 1.7); });   /* 495번(사용자 "하얀 선 같은 게 안 보이고 타격 효과만"): 빛줄기 없이 맞는 자리의 섬광만 (다팅 피버와 같은 크기 1.7) */ self.D._play(hh.act.snd, 0.4); } }); })(k); } else tm.astorm = 0.3; }
    if (due('machine')) { l = this.sk.machine; var mn = this._nearest(1, rng, null)[0];
      if (mn) { cast('machine'); var aw = this._awk('machine'), cnt = SK.machine.n(l) + (aw ? 2 : 0), gap = aw ? 0.055 : 0.09, mm = SK.machine.dmg(l);
        for (k = 0; k < cnt; k++) (function (k) { self.queue.push({ at: T + k * gap, fn: function () { if (self.over || self.hero.state === 'dead') return; var u = mn.state !== 'dead' ? mn : self._nearest(1, rng, null)[0]; if (!u) return; self._shootPose(u); self.hero.at = 3; self._arrow(u, mm); if (k % 2 === 0) self.D._play(self.hero.act.snd, 0.22); } }); })(k); } else tm.machine = 0.3; }
    /* 마법궁수 */
    if (due('snipe')) { l = this.sk.snipe; var st = null; this._nearest(60, 430, null).forEach(function (u) { if (!st || (u.boss && !st.boss) || (!!u.boss === !!st.boss && u.life > st.life)) st = u; });
      if (st) { cast('snipe'); this._shootPose(st); A.fx.push({ k: 'scope', u: st, t0: T, life: SK.snipe.aim + 0.15 });   /* 516번(2026-12-03 사용자 "스나이프는 조준경 표시가 적에게 먼저 나온 뒤에 무조건 더블 크리티컬로 적중해야 함. 가장 강력한 한 방"): 조준경이 aim 초 동안 그 적을 따라다니며 조여든 뒤 쏜다 — 반드시 더블 크리티컬(cb 99). 그 사이 적이 쓰러졌으면 곧 다시 겨눈다 */
        (function (g, tg, lv) { g.queue.push({ at: T + SK.snipe.aim, fn: function () { var hh = g.hero; if (g.over || hh.state === 'dead') return; if (tg.state === 'dead') { g.tm.snipe = 0.3; return; } g._shootPose(tg); g.A.fx.push({ k: 'beam', x: hh.x, y: hh.y - hh.headY * 0.55, x1: tg.x, y1: tg.y - tg.headY * 0.5, t0: g.D.time, life: 0.28 }); g._aHit(tg, SK.snipe.dmg(lv), 1.9, 99); g._afx(tg.x, tg.y - tg.headY * 0.5, 28, 0.8); if (tg.state === 'dead' && g._awk('snipe')) g.tm.snipe = 0.6; g.D._play(5012, 0.4); } }); })(this, st, l); } else tm.snipe = 0.3; }
    if (due('bsparrow')) { l = this.sk.bsparrow; var BS = SK.bsparrow, bb = -1, bc = 0, ba, bcand = this._nearest(40, BS.range, null); for (k = 0; k < bcand.length; k++) { var bang = Math.atan2(bcand[k].y - h.y, bcand[k].x - h.x), bx = Math.cos(bang), by = Math.sin(bang), bn = 0; for (var bi2 = 0; bi2 < F.length; bi2++) { var bu2 = F[bi2]; if (bu2.state === 'dead' || bu2.rush) continue; var bdx = bu2.x - h.x, bdy = bu2.y - h.y, bal = bdx * bx + bdy * by; if (bal < 0 || bal > BS.range || Math.abs(bdx * by - bdy * bx) > BS.r + 8) continue; bn += bu2.boss || bu2.bf ? 3 : 1; } if (bn > bc) { bc = bn; bb = k; ba = bang; } }   /* 516번 빅 스패로우: 가까운 적 40명 각각을 겨눈 방향 가운데 적이 가장 많이 꿰이는 쪽으로(우두머리는 셋으로 친다). 처음엔 고정 16방향이었는데 다섯 발에 세 발이 빗나갔다 — 반드시 적 하나를 정면으로 겨눈다 */
      if (bb >= 0) { cast('bsparrow'); var BW = BS.wind; A.lock = T + BW; A.pose = 'aim'; A.aimAng = ba; A.bspAim = { t0: T, at: T + BW, ang: ba }; if (BW) D._play(5059, 0.35); var bm = BS.dmg(l), bst = BS.step(l), bcap = BS.cap(l), baw = this._awk('bsparrow');
        this.queue.push({ at: T + BW, fn: function () { if (self.over || self.hero.state === 'dead') return; var hb = self.hero; self._shootPose({ x: hb.x + Math.cos(ba) * 50, y: hb.y + Math.sin(ba) * 50 });   /* 668번: 겨눈 뒤에 쏜다 */
        self._ashot({ kind: 'big', vx: Math.cos(ba), vy: Math.sin(ba), spd: 620, max: BS.range, mul: bm, pierce: 1e9, r: BS.r, big: 1.7, ck: baw ? BS.awkCrit : 0, n: 0, end: function (s) { if (!s.n) self.tm.bsparrow = Math.min(self.tm.bsparrow, 1); }   /* 겨눈 적이 날아가는 사이 다른 공격에 쓰러져 아무도 못 맞혔으면 1초 뒤 다시 쏜다 */, on: function (s, u) { s.n++; s.mul = bm * (1 + Math.min(bcap, s.n * bst)); self._afx(u.x, u.y - (u.headY || 30) * 0.5, 137, 1.1, 0.9);   /* 꿰뚫는 자리마다 원작의 흰 섬광(이펙트 137) */ if (baw && !u.boss && !u.bf && u.state !== 'dead') { u.x += s.vx * BS.push; u.y += s.vy * BS.push; } } }); D._play(5012, 0.6); } }); } else tm.bsparrow = 0.3; }
    if (due('glacial')) { l = this.sk.glacial; var gn = this._nearest(1, rng, null)[0];
      if (gn) { cast('glacial'); this._shootPose(gn); var ga = Math.atan2(gn.y - h.y, gn.x - h.x), frz = this._awk('glacial'), gz = SK.glacial.frz(l), gm = SK.glacial.dmg(l), chill = function (s, u) { var T3 = self.D.time; if (T3 - (self.A.iceT || -9) > 0.07) { self.A.iceT = T3; self._afx(u.x, u.y - 6, AFX.ice, 0.8, 0.9);   /* 467번: 파운틴 베리어(7) → 눈꽃의 환상(12) — 물의 장벽이 얼음 화살에 어색하다는 사용자 의견 */ } if (u.state === 'dead' || u.bf) return; if (u.boss) { u.iceB = Math.max(u.iceB || 0, T3 + gz / 2); u.iceUntil = u.iceB; return; }   /* 720번(사용자 "글레이셜을 보스도 똑같이 얼게, 지속은 절반, 설명엔 넣지 말자"): 웨이브 우두머리·중간 우두머리는 절반 시간 빙결(iceB — 아래 보스 멈춤 해제에서 살려 둔다). 보스전의 보스(bf)는 스크립트라 제외 */ u.stunUntil = Math.max(u.stunUntil || 0, T3 + gz); u.iceUntil = Math.max(u.iceUntil || 0, T3 + gz); };
        this._ashot({ kind: 'ice', vx: Math.cos(ga), vy: Math.sin(ga), spd: 250, max: 370, mul: gm, r: 24, on: chill, acc: 0, end: function (s) { var G = SK.glacial, FF = self.foes, bi; for (bi = 0; bi < FF.length; bi++) { var bu = FF[bi]; if (bu.state === 'dead' || bu.rush || s.hit[bu.uid] || Math.hypot(bu.x - s.x, (bu.y - s.y) / 0.62) > G.burstR + (bu.bf ? CFG.BOSSF.bodyR : 0)) continue; self._aHit(bu, gm * G.burst); chill(s, bu); } self._afx(s.x, s.y - 6, AFX.ice, 1.5, 0.95); self.A.fx.push({ k: 'ring', x: s.x, y: s.y, r: G.burstR, t0: self.D.time, life: 0.3, col: '170,225,255' }); if (frz) self._firePatch(s.x, s.y, G.coldR, G.coldSec, G.cold, true); }, tick: function (s, dt2) { s.acc += dt2; if (s.acc < 0.16) return; s.acc = 0; for (var q2 = -1; q2 <= 1; q2 += 2) { var a2 = Math.atan2(s.vy, s.vx) + q2 * (1.2 + self.D.rng.next() * 0.5); self._ashot({ kind: 'shard', x: s.x, y: s.y, vx: Math.cos(a2), vy: Math.sin(a2), spd: 330, max: 75, mul: gm * 0.4, r: 12, on: chill }); } } }); D._play(5012, 0.3); } else tm.glacial = 0.3; }
    if (due('decoy')) { l = this.sk.decoy; if (this._nearest(1, rng * 1.3, null).length) { cast('decoy'); while (this.decoys.length) this._decoyBoom(this.decoys[0]); var DK = SK.decoy, tw = this._awk('decoy'), tk = tw ? DK.twinK : 1, dh = h.maxHp * DK.hp(l) * tk;
        for (k = 0; k < (tw ? 2 : 1); k++) this.decoys.push({ x: h.x + (tw ? (k ? 1 : -1) * DK.twin : 0), y: h.y, dir: h.dir, mir: h.mir, t0: T, until: T + DK.dur(l) * tk, hp: dh, hp0: dh, lure: DK.lure(l), r: DK.r(l), mul: DK.dmg(l), stone: DK.stone, stoneR: DK.r(l) * DK.stoneK }); D._play(5012, 0.4); } }
    for (k = this.decoys.length - 1; k >= 0; k--) if (T >= this.decoys[k].until || this.decoys[k].hp <= 0) this._decoyBoom(this.decoys[k]);
    if (due('interval')) { l = this.sk.interval; if (this._nearest(1, rng, null).length) { cast('interval'); A.ivUntil = T + SK.interval.dur(l); A.ivNext = T; D._play(SK.mweapon.snd, 0.3); } else tm.interval = 0.3; }
    if (T < A.ivUntil && T >= A.ivNext) { A.ivNext = T + SK.interval.sec; this._interval(0); if (this._awk('interval')) A.iv2At = T + 0.1; }   /* 660번: 각성 = 활 하나가 두 발(0.1초 간격) */
    if (A.iv2At && T >= A.iv2At) { A.iv2At = 0; if (T < A.ivUntil + 0.2) this._interval(0); }
    if (due('mweapon')) { l = this.sk.mweapon; if (this._nearest(1, rng, null).length) { cast('mweapon'); A.mwUntil = T + SK.mweapon.dur(l); D._play(SK.mweapon.snd, 0.4); } else tm.mweapon = 0.3; }
    if (due('glide')) { l = this.sk.glide; var fn2 = this._nearest(1, rng, null)[0];
      if (fn2) { cast('glide'); this._shootPose(fn2); var fa = Math.atan2(fn2.y - h.y, fn2.x - h.x), gaw = this._awk('glide'), fm = SK.glide.dmg(l), fb = SK.glide.burn(l);
        this._ashot({ kind: 'fire', vx: Math.cos(fa), vy: Math.sin(fa), spd: 420, max: 390, mul: 0, nohit: true, next: 50, tick: function (s) { if (s.go < s.next) return; s.next += 62; self._fireBlast(s.x, s.y, 38, fm, fb, false, SK.glide.burnSec); if (gaw) self._firePatch(s.x, s.y, 34, SK.glide.patchSec, fb); } }); D._play(5064, 0.25); } else tm.glide = 0.3; }
    /* 마법창병 */
    if (due('stinger')) { l = this.sk.stinger; var sg = this._nearest(8, AR.thrustR + 10, null), st2 = sg.filter(function (u) { return u.boss; })[0] || sg[0];
      if (st2) { cast('stinger'); var cnt2 = SK.stinger.n(l), sd = SK.stinger.dmg(l), fang = this._awk('stinger'); if (!st2.boss) st2.stunUntil = Math.max(st2.stunUntil || 0, T + cnt2 * 0.09 + 0.1);
        for (k = 0; k < cnt2; k++) (function (k) { self.queue.push({ at: T + k * 0.09, fn: function () { var hh = self.hero; if (self.over || hh.state === 'dead') return; var u = st2.state !== 'dead' ? st2 : self._nearest(1, AR.thrustR + 10, null)[0];
          if (u) { self._lanPose(u.x - hh.x, u.y - hh.y, false); hh.at = 3; if (fang) { u.vulnUntil = Math.max(u.vulnUntil || 0, self.D.time + SK.stinger.vulnT); u.exposeUntil = self.D.time + SK.stinger.vulnT; u.vuln = Math.max(u.vuln || 0, SK.stinger.vuln); } self._aHit(u, sd, 1.2); self.A.fx.push({ k: 'stab', x: hh.x, y: hh.y - hh.headY * (0.35 + (k % 3) * 0.15), a: Math.atan2(u.y - hh.y, u.x - hh.x) + ((k % 3) - 1) * 0.12, len: Math.hypot(u.x - hh.x, u.y - hh.y) + 16, t0: self.D.time, life: 0.14 }); }
          if (k === 0 && fang && u) self._text(u.x, u.y - (u.headY || 30) - 14, '약점 노출', '#ffb0a0'); } }); })(k); D._play(h.act.snd, 0.4); } else tm.stinger = 0.3; }
    if (due('desert')) { l = this.sk.desert; if (this._nearest(1, 100, null).length) { cast('desert'); this._lanSpin(108, SK.desert.dmg(l), 58, 0, '255,215,150'); } else tm.desert = 0.3; }
    if (due('fbarrier')) { l = this.sk.fbarrier; if (this._nearest(1, 220, null).length) { cast('fbarrier'); this.fbUntil = T + SK.fbarrier.dur(l); this._text(h.x, h.y - h.headY - 8, '파운틴 배리어', '#9fd4ff'); D._play(5012, 0.35); } else tm.fbarrier = 0.3; }   /* 612번: 적이 가까이(220) 있으면 펼친다 */
    if (due('lunge')) { l = this.sk.lunge; var LG = SK.lunge, lb = -1, lc = 0, la, lcand = this._nearest(40, LG.range, null); for (k = 0; k < lcand.length; k++) { var lang = Math.atan2(lcand[k].y - h.y, lcand[k].x - h.x), lvx = Math.cos(lang), lvy = Math.sin(lang), lnn = 0; for (var li2 = 0; li2 < F.length; li2++) { var lu2 = F[li2]; if (lu2.state === 'dead' || lu2.rush) continue; var ldx = lu2.x - h.x, ldy = lu2.y - h.y, lal = ldx * lvx + ldy * lvy; if (lal < 0 || lal > LG.range || Math.abs(ldx * lvy - ldy * lvx) > LG.r + 8) continue; lnn += lu2.boss || lu2.bf ? 3 : 1; } if (lnn > lc) { lc = lnn; lb = k; la = lang; } }   /* 613번: 빅 스패로우와 같은 겨눔 — 적이 가장 많이 꿰이는 쪽 */
      if (lb >= 0) { cast('lunge'); this._lanPose(Math.cos(la), Math.sin(la), false); var law = this._awk('lunge'), lx0 = h.x, ly0 = h.y, lm = LG.dmg(l), lst = LG.step(l), lcap = LG.cap(l);
        this._ashot({ kind: 'lunge', vx: Math.cos(la), vy: Math.sin(la), spd: 880, max: LG.range, mul: lm, pierce: 1e9, r: LG.r, big: 1.7, n: 0, on: function (s, u) { s.n++; s.mul = lm * (1 + Math.min(lcap, s.n * lst)); var uy = u.y - (u.headY || 30) * 0.5, TT = self.D.time; self._afx(u.x, uy, 137, 1.25, 1); self._afx(u.x, uy, AFX.bolt, 1.05, 1); self.A.fx.push({ k: 'ring', x: u.x, y: u.y - 4, r: 34, t0: TT, life: 0.28, col: '150,210,255' }); for (var zq = 0; zq < 3; zq++) { var za = self.D.rng.next() * 6.2832, zr = 26 + self.D.rng.next() * 24; self.A.bolts.push({ x0: u.x, y0: uy, x1: u.x + Math.cos(za) * zr, y1: uy + Math.sin(za) * zr * 0.7, t0: TT, life: 0.18, seed: u.uid * 7 + zq + s.n * 13 }); } if (TT - (self.A.lgSnd || -9) > 0.12) { self.A.lgSnd = TT; self.D._play(5012, 0.22); } }   /* 616번: 꿰뚫는 자리마다 원작 번개. 617번(사용자 "적 뚫릴 때 이펙트가 거의 없는데? 마법궁수 거랑 비교하면 그냥 지나가는 수준"): + 빅 스패로우의 흰 섬광(137)보다 조금 크게, 번개 84 를 1.05 로, 푸른 고리, 맞은 자리에서 사방으로 튀는 짧은 번개 셋(A.bolts), 꿰뚫는 소리(0.12초에 한 번) */, end: function (s) { if (!s.n) self.tm.lunge = Math.min(self.tm.lunge, 1); if (!law) return; for (var q3 = 60; q3 < 560; q3 += 75) (function (q3) { self.queue.push({ at: self.D.time + 0.08 + q3 / 2600, fn: function () { if (!self.over) self._fireBlast(lx0 + Math.cos(la) * q3, ly0 + Math.sin(la) * q3, 46, 1, 0, true); } }); })(q3); } }); D._play(5012, 0.5); } else tm.lunge = 0.3; }
    if (due('javelin')) { l = this.sk.javelin; var jn = this._nearest(1, 260, null)[0];
      if (jn) { cast('javelin'); this._lanPose(jn.x - h.x, jn.y - h.y, false); var ja = Math.atan2(jn.y - h.y, jn.x - h.x), jaw = this._awk('javelin'), jm = SK.javelin.dmg(l);
        this._ashot({ kind: 'tempest', vx: Math.cos(ja), vy: Math.sin(ja), spd: SK.javelin.spd, max: 2400, mul: 0, nohit: true, acc: 0.3, tick: function (s, dt2) { var FF = self.foes, i2, u2;
          if (!s.back && s.go >= SK.javelin.out) { s.back = 1; s.spd = SK.javelin.back; } if (s.back) { var bx = self.hero.x - s.x, by = self.hero.y - s.y, bd = Math.hypot(bx, by); if (bd < 14 || self.hero.state === 'dead') { s.go = s.max; return; } s.vx = bx / bd; s.vy = by / bd; }   /* 606번: 되돌아온다 — 주인공 손에 닿으면 끝 */
          if (jaw) for (i2 = 0; i2 < FF.length; i2++) { u2 = FF[i2]; if (u2.state === 'dead' || u2.boss || u2.rush) continue; var px2 = s.x - u2.x, py2 = s.y - u2.y, pd = Math.hypot(px2, py2); if (pd < 115 && pd > 14) { u2.x += px2 / pd * 60 * dt2; u2.y += py2 / pd * 60 * dt2; } }
          s.acc += dt2; if (s.acc < 0.3) return; s.acc = 0; for (i2 = 0; i2 < FF.length; i2++) { u2 = FF[i2]; if (u2.state !== 'dead' && !u2.rush && Math.hypot(u2.x - s.x, u2.y - s.y) < 46 + (u2.bf ? CFG.BOSSF.bodyR : 0)) self._aHit(u2, jm); } } }); D._play(h.act.snd, 0.4); } else tm.javelin = 0.3; }
    if (due('shaker')) { l = this.sk.shaker; if (this._nearest(1, 90, null).length) { cast('shaker'); this._lanSpin(this._awk('shaker') ? 138 : 100, SK.shaker.dmg(l), 0, SK.shaker.stun(l), '255,190,110'); this._lanPose(0, 1, false); h.at = 3; for (k = 0; k < 7; k++) { var ka = k * 0.8976, kr = (this._awk('shaker') ? 138 : 100) * (k ? 0.62 : 0); this._afx(h.x + Math.cos(ka) * kr, h.y + Math.sin(ka) * kr * 0.62 + 4, AFX.spike, 0.8, 0.8); } if (!(D.time < (this.shakeUntil || 0))) { this.shakeUntil = T + 0.22; this.shakeLen = 0.22; this.shakeAmp = 3; } D._play(5064, 0.35); } else tm.shaker = 0.3; }
    if (due('radial')) { l = this.sk.radial; var rr = this._awk('radial') ? 205 : 155;
      if (this._nearest(1, rr, null).length) { cast('radial'); this._lanPose(0, 1, false); h.at = 3; var rm = SK.radial.dmg(l); for (k = 0; k < 8; k++) { var ra = k * 0.7854 + 0.39; A.bolts.push({ x0: h.x, y0: h.y - 12, x1: h.x + Math.cos(ra) * rr, y1: h.y + Math.sin(ra) * rr * 0.62, t0: T, life: 0.3, seed: k * 7.1 }); if (k % 2 === 0) this._afx(h.x + Math.cos(ra) * rr * 0.8, h.y + Math.sin(ra) * rr * 0.5, AFX.bolt, 0.6, 0.7); }
        for (i = 0; i < F.length; i++) { var ru = F[i]; if (ru.state !== 'dead' && !ru.rush && Math.hypot(ru.x - h.x, (ru.y - h.y) / 0.62) <= rr + (ru.bf ? CFG.BOSSF.bodyR : 0)) this._aHit(ru, rm, 1.3); } A.fx.push({ k: 'ring', x: h.x, y: h.y, r: rr, t0: T, life: 0.35, col: '140,190,255' }); D._play(5012, 0.5); } else tm.radial = 0.3; }
    /* 탄 */
    for (i = A.shots.length - 1; i >= 0; i--) { var s = A.shots[i], dead = false, j, sub = Math.max(1, Math.ceil(s.spd * dt / 10)), si, sdt = dt / sub;   /* 한 걸음이 10px 을 넘지 않게 잘게 나눠 옮긴다 — 배속을 올려도 적을 건너뛰지 않는다 */
      for (si = 0; si < sub && !dead && s.go < s.max; si++) {
        if (s.tgt && s.tgt.state !== 'dead') { var qx = s.tgt.x - s.x, qy = s.tgt.y - s.y, qd = Math.hypot(qx, qy) || 1; s.vx = qx / qd; s.vy = qy / qd; }
        var sp = s.spd * sdt; s.x += s.vx * sp; s.y += s.vy * sp; s.go += sp; if (s.tick) s.tick(s, sdt);
        if (!s.nohit) for (j = 0; j < F.length && !dead; j++) { var u = F[j]; if (u.state === 'dead' || u.rush || s.hit[u.uid]) continue; if (Math.hypot(u.x - s.x, u.y - s.y) > (s.r || 15) + (u.boss ? 12 : 0) + (u.bf ? CFG.BOSSF.bodyR : 0)) continue;
          s.hit[u.uid] = 1; if (s.ck) this.critK = s.ck; this._aHit(u, s.mul, s.big, s.cb); this.critK = 0; if (s.on) s.on(s, u); if (s.pierce > 0) s.pierce--; else dead = true; } }
      if (dead || s.go >= s.max) { if (s.end) s.end(s); A.shots.splice(i, 1); } }
    /* 불바다 · 번개 기둥 */
    for (i = A.fires.length - 1; i >= 0; i--) { var f = A.fires[i]; if (T >= f.until) { A.fires.splice(i, 1); continue; } if (T < f.next) continue; f.next += 0.5; this.dotHit = true;
      for (k = 0; k < F.length; k++) { var fu = F[k]; if (fu.state !== 'dead' && !fu.rush && Math.hypot(fu.x - f.x, (fu.y - f.y) / 0.62) <= f.r + (fu.bf ? CFG.BOSSF.bodyR : 0)) this._aHit(fu, f.mul); } this.dotHit = false; }
    var PO = A.post, U = ULT.lancer; if (PO && T >= PO.until) A.post = PO = null;
    if (PO && T >= PO.next) { PO.next += U.tick; var pl = []; for (i = 0; i < F.length; i++) { var pu = F[i]; if (pu.state === 'dead' || pu.rush) continue; var pd2 = Math.hypot(pu.x - PO.x, (pu.y - PO.y) / 0.62) - (pu.bf ? CFG.BOSSF.bodyR : 0); if (pd2 <= U.r) pl.push([pd2, pu]); }
      pl.sort(function (a3, b3) { return a3[0] - b3[0]; }); pl.slice(0, U.n).forEach(function (e) { A.bolts.push({ x0: PO.x, y0: PO.y - 74, x1: e[1].x, y1: e[1].y - e[1].headY * 0.5, t0: T, life: 0.2, seed: e[1].uid }); self._afx(e[1].x, e[1].y, AFX.bolt, 0.55, 0.9); self._aHit(e[1], U.mul); if (e[1].state !== 'dead') e[1].shockUntil = Math.max(e[1].shockUntil || 0, T + SK.lench.shockSec); });   /* 626번(사용자 "궁극기 가디언 포스트는 100%로 감전"): 방전에 맞은 적은 모두 감전(라이트닝 인챈트를 안 배웠어도). 628번: 우두머리도 — 효과 절반 */ if (pl.length && T - A.sndT > 0.4) { A.sndT = T; D._play(5012, 0.18); } }
    A.fx = A.fx.filter(function (e) { return T - e.t0 < e.life; }); A.bolts = A.bolts.filter(function (e) { return T - e.t0 < e.life; });
  };
  /* 궁극기 (_ultFire 가 부른다): 마법궁수 = 화염 폭우 / 마법창병 = 가디언 포스트 */
  P._arcUlt = function () {
    var self = this, D = this.D, T = D.time, h = this.hero, A = this.A, U = ULT[this.cls], k; if (!A) return; this.tm.ult = U.cd * (1 - this._pv('haste'));
    if (this.cls === 'marcher') { var G = 1 + (this.lv - 1) * U.grow, N = Math.min(U.nMax, Math.round(U.n * (1 + (this.lv - 1) * U.nGrow))), M = U.mul * Math.min(U.mulMax, G);   /* 715번(사용자 "3번으로" — 화염 폭우가 레벨이 오를수록 화살 수·배율 증가): 영웅 레벨마다 화살 +nGrow 비율(상한 nMax), 배율 +grow 비율(상한 ×mulMax) */ A.lock = T + U.cast; A.pose = 'up'; this.invUntil = Math.max(this.invUntil, T + 0.75 + N * U.gap + 0.22 + 0.3);   /* 490번(2026-12-03 사용자 "궁수나 창병이 궁을 쓰거나 쓰고 난 후 잠깐 무적이어야"): 시전 1.2초만 무적이라 불비가 내리는 동안(약 2.8초) 맞고 있었다 → 불비가 끝나고 0.3초 뒤까지. 도둑 계열 궁극기와 같은 규칙 */ this.stick = null; A.fx.push({ k: 'up', x: h.x, y: h.y - h.headY, t0: T + 0.2, life: 0.55 }); this._afx(h.x, h.y - h.headY * 0.5, AFX.hex, 1);
      for (k = 0; k < N; k++) (function (k) { self.queue.push({ at: T + 0.75 + k * U.gap, fn: function () { if (self.over) return; var hh = self.hero, T2 = self.D.time, rn = self.D.rng, vw = self.D.W / CFG.ZOOM, vh = self.D.H / CFG.ZOOM, px, py;
        var C = self.foes.filter(function (u) { return u.state !== 'dead' && !u.rush && Math.abs(u.x - hh.x) < vw * 0.52 && Math.abs(u.y - hh.y) < vh * 0.52; });
        if (C.length && k % 2 === 0) { var tg = C[Math.floor(rn.next() * C.length)]; px = tg.x + (rn.next() - 0.5) * 24; py = tg.y + (rn.next() - 0.5) * 16; } else { px = hh.x + (rn.next() - 0.5) * vw * 0.96; py = hh.y + (rn.next() - 0.5) * vh * 0.9; }
        self.A.fx.push({ k: 'fall', x: px, y: py, t0: T2, life: 0.22 }); self.queue.push({ at: T2 + 0.22, fn: function () { if (self.over) return; self._fireBlast(px, py, U.r, M, U.burn); self._firePatch(px, py, U.r * 0.85, U.sea, U.burn); } }); } }); })(k); }
    else { A.lock = T + 0.45; A.pose = 'plant'; this.invUntil = Math.max(this.invUntil, T + 1.5);   /* 490번: 0.65 → 1.5초(창을 꽂고 1초쯤 더) — 기둥은 20초라 내내 무적일 수는 없다 */ this._lanPose(0, 1, false); A.post = { x: h.x, y: h.y + 4, t0: T + 0.25, until: T + 0.25 + U.dur, next: T + 0.4 }; A.fx.push({ k: 'ring', x: h.x, y: h.y, r: U.r, t0: T + 0.2, life: 0.5, col: '140,190,255' }); D._play(5012, 0.6); }
  };
  /* 마법창병이 맞기 직전 (_hitHero): 브레이킹 포인트(막기) · 사이드 스텝(회피). 못 막았으면 각성한 데저트 블래스트가 저절로 한 번 */
  P._backstep = function () { var self = this, h = this.hero, T = this.D.time, u = this._nearest(1, 400, null)[0], k; if (!u) return; var dx = h.x - u.x, dy = h.y - u.y, d = Math.hypot(dx, dy) || 1, sx = dx / d * SK.bstep.step / 4, sy = dy / d * SK.bstep.step / 4;
    for (k = 0; k < 4; k++) this.queue.push({ at: T + k * 0.03, fn: function () { if (self.over || self.hero.state === 'dead') return; self.hero.x += sx; self.hero.y += sy; } }); };
  P._lanGuard = function () {
    var self = this, D = this.D, h = this.hero, T = D.time, A = this.A, l1 = this._lvOf('bpoint');
    if (l1 && D.rng.next() < SK.bpoint.v(l1)) { var bpk = this._awk('bpoint'); this._text(h.x, h.y - h.headY - 8, '막기', '#bfe0ff'); this.invUntil = Math.max(this.invUntil, T + (bpk ? SK.bpoint.inv : CFG.HURT.inv)); if (bpk) { h.glowT0 = T; h.glowUntil = this.invUntil; } D._play(5012, 0.3); return true; }   /* 614번: 각성하면 막은 뒤 0.8초 무적(몸이 빛난다) */
    if (A && this.sk.desert && this._awk('desert') && T >= A.autoAt) { A.autoAt = T + 5; this.queue.push({ at: T + 0.05, fn: function () { if (!self.over && self.hero.hp > 0) self._lanSpin(108, SK.desert.dmg(self.sk.desert), 58, 0, '255,215,150'); } }); }
    return false; };
  /* 그리기 — 바닥에 깔리는 것(불바다·번개 기둥의 바닥 고리): 유닛보다 먼저 */
  P._arcDrawGround = function () {
    var A = this.A, D = this.D, ctx = D.ctx, T = D.time, i, k; if (!A) return;
    var PD = D.data.fx.arms[AFX.flame], PF = PD && (PD.fly.length ? PD.fly : PD.hit);   /* 467번: 불바다의 불길 = 투룡이 지나간 자리와 같은 그림(플레임 윈드 26) — 사용자 "불타는 이펙트를 투룡의 그것으로" */
       /* 474번(2026-12-03 사용자 "글레이셜 샤드에 아이스 웨폰 효과 같이 쓰지 마"): 아이스 웨폰(10)을 모두 뺐다 — 얼어붙은 적 발밑의 서리는 없애고(몸이 파랗게 굳는 것으로 충분), 서리 지대에서 솟는 것은 눈꽃의 환상(12)의 얼음 결정으로 */
    for (i = 0; i < A.fires.length; i++) { var f = A.fires[i], al = Math.min(1, (T - f.t0) / 0.2) * Math.min(1, (f.until - T) / 0.5), fs = f.r / 46 * 0.8;
      if (f.cold) { var FD = D.data.fx.arms[AFX.fog], FF = FD && FD.hit;   /* 476번(2026-12-03 사용자 "너무 연못 같은 느낌. 차라리 연기가 깔리는 느낌으로"): 바닥 원판·테두리·얼음 결정을 빼고, 낮게 깔려 천천히 퍼지는 냉기 — 흐린 김 열 덩이(안에서 밖으로 흘러 사라짐) + 원작 아이스 브레스(37)의 안개 고리 넷 */
        ctx.save(); ctx.translate(f.x, f.y); ctx.scale(1, 0.5); for (k = 0; k < 10; k++) { var mp = (T * 0.22 + k * 0.1 + f.ph) % 1, ma = f.ph + k * 2.399 + mp * 0.6, mr = f.r * (0.15 + 0.9 * mp), mx = Math.cos(ma) * mr, my = Math.sin(ma) * mr, mw = f.r * (0.38 + 0.25 * mp), mal = 0.2 * Math.sin(mp * 3.1416) * al;
          var mg = ctx.createRadialGradient(mx, my, 0, mx, my, mw); mg.addColorStop(0, 'rgba(205,228,250,' + mal.toFixed(3) + ')'); mg.addColorStop(0.55, 'rgba(165,200,238,' + (mal * 0.55).toFixed(3) + ')'); mg.addColorStop(1, 'rgba(170,200,235,0)'); ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, mw, 0, 6.2832); ctx.fill(); } ctx.restore();
        if (FF && FF.length > 3) for (k = 0; k < 4; k++) { var fa2 = f.ph + k * 1.5708 + T * 0.12, fr2 = k ? f.r * 0.5 : 0, fp = (T * 0.5 + k * 0.27 + f.ph) % 1; ctx.save(); ctx.translate(Math.round(f.x + Math.cos(fa2) * fr2), Math.round(f.y + Math.sin(fa2) * fr2 * 0.5)); ctx.scale(f.r / 80 * (0.7 + 0.5 * fp), f.r / 80 * (0.6 + 0.4 * fp)); ctx.globalAlpha = 0.3 * Math.sin(fp * 3.1416) * al; D._fxFrame(FF[Math.min(3, Math.floor(fp * 4))], 0, 0, true); ctx.restore(); }
        ctx.globalAlpha = 1; continue; }
      ctx.save(); ctx.translate(f.x, f.y); ctx.scale(1, 0.62); ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createRadialGradient(0, 0, 2, 0, 0, f.r); g.addColorStop(0, 'rgba(255,150,50,' + (0.3 * al).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,40,10,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, f.r, 0, 6.2832); ctx.fill(); ctx.restore();
      if (PF && PF.length) { for (var fj = 0; fj < 2; fj++) { ctx.save(); ctx.translate(Math.round(f.x + (fj ? 0.42 : -0.42) * f.r), Math.round(f.y + (fj ? 0.16 : -0.1) * f.r)); ctx.scale(fs * 0.55, fs * 0.55); ctx.globalAlpha = 0.72 * al; D._fxFrame(PF[Math.floor((T + f.ph + fj * 0.2) * 14) % PF.length], 0, 0, true); ctx.restore(); } ctx.globalAlpha = 1; } }
    var SD = D.data.fx.arms[AFX.sigil], SF = SD && (SD.fly.length ? SD.fly : SD.hit);
    var PO = A.post; if (PO && T >= PO.t0) { var pa = Math.min(1, (PO.until - T) / 1.2), U = ULT.lancer; ctx.save(); ctx.translate(PO.x, PO.y); ctx.scale(1, 0.62); ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(120,180,255,' + (0.22 * pa).toFixed(3) + ')'; ctx.lineWidth = 2; ctx.setLineDash([8, 10]); ctx.lineDashOffset = -T * 30; ctx.beginPath(); ctx.arc(0, 0, U.r, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]);
      var pg = ctx.createRadialGradient(0, 0, 2, 0, 0, 34); pg.addColorStop(0, 'rgba(190,225,255,' + (0.6 * pa).toFixed(3) + ')'); pg.addColorStop(1, 'rgba(60,120,255,0)'); ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(0, 0, 34, 0, 6.2832); ctx.fill(); ctx.restore();
      if (SF && SF.length) { ctx.save(); ctx.translate(Math.round(PO.x), Math.round(PO.y + 2)); ctx.scale(0.45, 0.45); ctx.globalAlpha = 0.75 * pa; D._fxFrame(SF[9 + Math.floor((T - PO.t0) * 14) % (SF.length - 11)], 0, 0, true); ctx.restore(); ctx.globalAlpha = 1; } }   /* 467번: 문양(12 리플렉터스 소환)을 0.45배로 — 사용자 "너무 커서 맵을 너무 가림". 다 펼쳐진 그림만 돈다 */
  };
  var SPEAR_KEY = {};
  function drawSpearKey(D, x, y, vx, vy, sc) {   /* 667번: 엔젤 나이트의 창(이펙트 80, 서쪽 그림 17장 — drawDir 과 같은 방향 셈)에서 어두운 점을 걷어 낸 그림을 장마다 한 번 만들어 둔다 */
    var d = D.data.fx.arms[AFX.spear]; if (!d || !d.fly.length) return; var ha = Math.atan2(vx, -vy) * 57.2958; if (ha < 0) ha += 360; var east = ha < 180, tt = east ? ha : 360 - ha, f = d.fly[Math.min(d.fly.length - 1, Math.round(tt / 180 * (d.fly.length - 1)))], c = SPEAR_KEY[f], ctx = D.ctx;
    if (!c) { c = document.createElement('canvas'); c.width = c.height = 200; var g = c.getContext('2d'), c0 = D.ctx, ok = false; D.ctx = g; g.translate(100, 100); try { D._fxFrame(f, 0, 0, false); ok = true; } catch (e) {} D.ctx = c0; if (!ok) return;
      var im = g.getImageData(0, 0, 200, 200), dd = im.data, n = 0, p; for (p = 0; p < dd.length; p += 4) { if (!dd[p + 3]) continue; if (Math.max(dd[p], dd[p + 1], dd[p + 2]) < 40) dd[p + 3] = 0; else n++; } if (!n) return;   /* 그림이 아직 안 왔으면(빈 칸) 기억하지 않는다 */ g.putImageData(im, 0, 0); SPEAR_KEY[f] = c; }
    var sm = ctx.imageSmoothingEnabled; ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(Math.round(x), Math.round(y)); if (east) ctx.scale(-1, 1); ctx.scale(sc, sc); ctx.drawImage(c, -100, -100); ctx.restore(); ctx.imageSmoothingEnabled = sm;
  }
  var trail = function (ctx, x, y, s, len, col, w) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x - s.vx * Math.min(len, s.go), y - s.vy * Math.min(len, s.go)); ctx.lineTo(x, y); ctx.stroke(); ctx.restore(); };   /* 탄 뒤의 빛 꼬리 */
  /* 그리기 — 유닛 위: 불길의 불꽃, 탄, 번개, 연출, 번개 기둥, 곁에 뜬 마법 활 */
  P._arcDraw = function () {
    var A = this.A, D = this.D, ctx = D.ctx, T = D.time, h = this.hero, i, k; if (!A) return;
    if (T < A.mwUntil && h.state !== 'dead') { var md = D.data.fx.arms[SK.mweapon.fx], mf = md && (md.fly.length ? md.fly : md.hit); if (mf && mf.length) D._fxFrame(mf[Math.floor(T * 15) % mf.length], h.x, h.y, !md.dir); }   /* 매직 웨폰: 켜져 있는 동안 발아래에서 솟는 원작 이펙트 (505번 사용자 "발아래에서 나와야 하는데" — 머리 위 → 발 자리) */
    var Q, qi; for (qi = 0; h.state !== 'dead' && qi < this.decoys.length; qi++) { Q = this.decoys[qi]; var S0 = { x: h.x, y: h.y, hp: h.hp, tint: h.tint, hitT: h.hitT, state: h.state, at: h.at, dir: h.dir, mir: h.mir }; h.x = Q.x; h.y = Q.y; h.hp = h.maxHp; h.hitT = Q.hitT && T - Q.hitT < 0.15 ? Q.hitT : null; h.tint = null; h.state = 'idle'; h.at = 0; h.dir = Q.dir; h.mir = Q.mir; var qa = Math.min(1, (T - Q.t0) / 0.2, Math.max(0, (Q.until - T) / 0.3));
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; var qg = ctx.createRadialGradient(Q.x, Q.y, 0, Q.x, Q.y, 28); qg.addColorStop(0, 'rgba(255,235,170,' + (0.35 * qa).toFixed(3) + ')'); qg.addColorStop(1, 'rgba(255,215,130,0)'); ctx.fillStyle = qg; ctx.beginPath(); ctx.ellipse(Q.x, Q.y, 28, 12, 0, 0, 6.2832); ctx.fill(); ctx.restore();
      for (var qk = 2; qk >= 0; qk--) { h.x = Q.x + (qk ? (qk === 1 ? -1 : 1) * (3 + 1.5 * Math.sin(T * 5 + qk)) : 0); h.ghostA = qk ? 0.16 * qa : (0.55 + 0.07 * Math.sin(T * 8 + qi)) * qa; D._drawUnit(h); }
      h.ghostA = null; Object.keys(S0).forEach(function (k2) { h[k2] = S0[k2]; }); ctx.globalAlpha = 1;
      var HB = root.MW && root.MW.hpbar, qw = 30, qx = Math.round(Q.x) - 15, qy = Math.round(Q.y) - h.headY - 8; ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(qx - 1, qy - 1, qw + 2, 5); ctx.fillStyle = (HB && HB.hp) || '#3c3'; ctx.fillRect(qx, qy, Math.max(0, Math.round(qw * Q.hp / Q.hp0)), 3); }   /* 디코이 (726번, 사용자 "무사의 분신처럼 퀄리티를"): 푸른 물감 없이 제 빛깔 반투명 + 좌우로 흔들리는 옅은 잔상 둘 + 발밑 금빛 + 원작 체력 줄 빛깔 */
    if (T < (this.fbUntil || 0) && h.state !== 'dead') { var fsd = D.data.fx.arms[7]; if (!this.fbBuff || this.fbBuff.until !== this.fbUntil) this.fbBuff = { arm: 7, until: this.fbUntil }; var fsi = fsd && root.MWE ? root.MWE.shieldFrame(fsd, this.fbBuff, h.t, T) : -1; if (fsi >= 0) D._fxFrame(fsi, h.x, h.y - (h.headY >> 1), !fsd.dir); }   /* 주인공 그림이 커서 머리 높이 전부를 올리면 물막이 머리 위로 뜬다 → 절반만 */   /* 파운틴 배리어: 원본 이펙트 칸 7(파운틴 베리어) — 물이 솟는 시전 그림 한 번 뒤 물줄기 유지 그림 되풀이, 원본처럼 머리 높이만큼 위 (분석 8-34, 디펜스 장로와 같은 그리기). 사용자 "파운틴 배리어 이펙트를 원본 거 사용해, 왜 이상한 원으로 만들어 놨어" */
    for (i = 0; i < A.shots.length; i++) { var s = A.shots[i], sx = s.x, sy = s.y - s.z, sa = Math.atan2(s.vy, s.vx);
      if (s.kind === 'arrow') { trail(ctx, sx, sy, s, 30, 'rgba(255,240,200,.35)', 1.5); drawDir(D, AFX.arrow, sx, sy, s.vx, s.vy, false, 1.25); }
      else if (s.kind === 'big') drawSpearKey(D, sx, sy, s.vx, s.vy, 1.1);   /* 667번(사용자 "차라리 1번(엔젤 나이트의 창) 원래대로에서 주변 검은 그림자만 걷어 내고 너무 두껍지 않게"): 664·666번에서 직접 그린 창을 버리고 원작 이펙트 80 으로 돌아가되, 검은 그림자(어두운 점, 가장 밝은 색 40 미만)를 걷어 낸 그림으로 — 빛 꼬리·더하기 섞기 없음 */   /* 519번(사용자 "빅 스패로우 너무 큼"): 1.45 → 1.1 — 원작 창 던지기 크기에서 살짝만 키움. 판정 폭(r 34)은 그대로 */   /* 빅 스패로우: 원작의 큰 강철 살(이펙트 80 — 방향별 17장, 원작에서 가장 큰 방향 탄) + 가는 잔상. 517번(사용자 "그림체가 너무 UI 스러운데? 거울전쟁에서 얻을 수 있는 거 찾아 봐"): 기본 화살을 3.5배로 늘리고 굵은 금빛 선을 깔던 것을 버림 */
      else if (s.kind === 'seek') { trail(ctx, sx, sy, s, 44, 'rgba(150,110,255,.6)', 4); drawDir(D, AFX.blue, sx, sy, s.vx, s.vy, false, 1.4); }
      else if (s.kind === 'shard') { trail(ctx, sx, sy, s, 16, 'rgba(120,200,255,.6)', 3); drawDir(D, AFX.blue, sx, sy, s.vx, s.vy, false, 0.9); }
      else if (s.kind === 'ice') { ctx.save(); ctx.translate(sx, sy); ctx.globalCompositeOperation = 'lighter'; var ig = ctx.createRadialGradient(0, 0, 0, 0, 0, 20); ig.addColorStop(0, 'rgba(220,245,255,.9)'); ig.addColorStop(0.5, 'rgba(110,190,255,.4)'); ig.addColorStop(1, 'rgba(60,140,255,0)'); ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(0, 0, 20, 0, 6.2832); ctx.fill();
        ctx.rotate(T * 13); ctx.fillStyle = '#eaf8ff'; for (k = 0; k < 4; k++) { ctx.rotate(1.5708); ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(15, 0); ctx.lineTo(0, 3); ctx.closePath(); ctx.fill(); } ctx.restore(); }
      else if (s.kind === 'fire') { ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (k = 3; k >= 1; k--) { ctx.fillStyle = 'rgba(255,' + (150 - k * 25) + ',30,' + (0.5 - k * 0.1).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(sx - s.vx * k * 7, sy - s.vy * k * 7 + Math.sin(T * 25 + k) * 1.5, 7 - k * 1.2, 0, 6.2832); ctx.fill(); }
        var fg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 14); fg.addColorStop(0, 'rgba(255,235,160,.95)'); fg.addColorStop(0.45, 'rgba(255,130,30,.6)'); fg.addColorStop(1, 'rgba(255,60,10,0)'); ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(sx, sy, 14, 0, 6.2832); ctx.fill(); ctx.restore(); drawDir(D, AFX.red, sx, sy, s.vx, s.vy, false, 1.5); }
      else if (s.kind === 'lunge') { lungeFx(ctx, D, sx, sy, s, T); }   /* 616번: 빛과 전격의 창 — lungeFx */
      else if (s.kind === 'tempest') { ctx.save(); ctx.translate(s.x, s.y); ctx.scale(1, 0.62); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(150,205,255,.35)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 44, T * 9, T * 9 + 4.2); ctx.stroke(); ctx.strokeStyle = 'rgba(235,245,255,.55)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 36, -T * 12, -T * 12 + 2.4); ctx.stroke(); ctx.restore(); drawDir(D, AFX.spear, sx, sy + 6, Math.cos(T * 15), Math.sin(T * 15), true, 1.15); } }
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (i = 0; i < A.fx.length; i++) { var e = A.fx[i], ek = (T - e.t0) / e.life; if (ek < 0) continue; ek = Math.min(1, ek); ctx.globalCompositeOperation = 'lighter';
      if (e.k === 'stab') { var sl2 = e.len * (0.55 + 0.45 * ek), ca = Math.cos(e.a), sn = Math.sin(e.a); ctx.strokeStyle = 'rgba(110,180,255,' + (0.8 * (1 - ek)).toFixed(3) + ')'; ctx.lineWidth = 6 * (1 - ek) + 1; ctx.beginPath(); ctx.moveTo(e.x + ca * 14, e.y + sn * 14); ctx.lineTo(e.x + ca * sl2, e.y + sn * sl2); ctx.stroke(); ctx.strokeStyle = 'rgba(240,250,255,' + (1 - ek).toFixed(3) + ')'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(e.x + ca * 14, e.y + sn * 14); ctx.lineTo(e.x + ca * sl2, e.y + sn * sl2); ctx.stroke(); }
      else if (e.k === 'scope') { var su = e.u, sr = 30 - 16 * Math.min(1, ek * 1.25), scx = su.x, scy = su.y - (su.headY || 30) * 0.5, sa2 = Math.min(1, ek * 5) * (ek > 0.85 ? (1 - ek) / 0.15 : 1); ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = 'rgba(255,60,50,' + (0.95 * sa2).toFixed(3) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(scx, scy, sr, 0, 6.2832); ctx.stroke(); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(scx - sr - 6, scy); ctx.lineTo(scx - sr * 0.35, scy); ctx.moveTo(scx + sr * 0.35, scy); ctx.lineTo(scx + sr + 6, scy); ctx.moveTo(scx, scy - sr - 6); ctx.lineTo(scx, scy - sr * 0.35); ctx.moveTo(scx, scy + sr * 0.35); ctx.lineTo(scx, scy + sr + 6); ctx.stroke(); ctx.fillStyle = 'rgba(255,60,50,' + sa2.toFixed(3) + ')'; ctx.beginPath(); ctx.arc(scx, scy, 1.8, 0, 6.2832); ctx.fill(); }   /* 스나이프 조준경(516번): 붉은 원 + 십자선이 적을 따라다니며 조여든다 */
      else if (e.k === 'ring') { ctx.save(); ctx.translate(e.x, e.y); ctx.scale(1, 0.62); var rr2 = e.r * (0.35 + 0.65 * Math.sqrt(ek)); ctx.strokeStyle = 'rgba(' + e.col + ',' + (0.75 * (1 - ek)).toFixed(3) + ')'; ctx.lineWidth = 7 * (1 - ek) + 1; ctx.beginPath(); ctx.arc(0, 0, rr2, 0, 6.2832); ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,' + (0.8 * (1 - ek)).toFixed(3) + ')'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, rr2, ek * 5, ek * 5 + 3.6); ctx.stroke(); ctx.restore(); }
      else if (e.k === 'beam') { var bc = e.col || '255,225,150'; ctx.strokeStyle = 'rgba(' + bc + ',' + (0.7 * (1 - ek)).toFixed(3) + ')'; ctx.lineWidth = 7 * (1 - ek) + 1; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x1, e.y1); ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,' + (1 - ek).toFixed(3) + ')'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x1, e.y1); ctx.stroke(); }
      else if (e.k === 'soul') { var sq = ek * ek, hx2 = h.x, hy2 = h.y - h.headY * 0.5, sx2 = e.x + (hx2 - e.x) * sq, sy2 = e.y + (hy2 - e.y) * sq - 26 * Math.sin(ek * 3.1416), sq0 = Math.max(0, ek - 0.07), sq1 = sq0 * sq0, tx2 = e.x + (hx2 - e.x) * sq1, ty2 = e.y + (hy2 - e.y) * sq1 - 26 * Math.sin(sq0 * 3.1416); ctx.strokeStyle = 'rgba(255,90,130,.55)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(tx2, ty2); ctx.lineTo(sx2, sy2); ctx.stroke(); var sg2 = ctx.createRadialGradient(sx2, sy2, 0, sx2, sy2, 7); sg2.addColorStop(0, 'rgba(255,235,240,.95)'); sg2.addColorStop(0.4, 'rgba(255,100,140,.7)'); sg2.addColorStop(1, 'rgba(255,40,90,0)'); ctx.fillStyle = sg2; ctx.beginPath(); ctx.arc(sx2, sy2, 7, 0, 6.2832); ctx.fill(); }   /* 소울 하베스트: 쓰러진 자리에서 붉은 혼이 포물선으로 날아든다 */
      else if (e.k === 'up') { var uy = e.y - 420 * ek; ctx.strokeStyle = 'rgba(255,150,50,' + (0.8 * (1 - ek * 0.5)).toFixed(3) + ')'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(e.x, uy + 60); ctx.lineTo(e.x, uy); ctx.stroke(); ctx.strokeStyle = '#fff6d0'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(e.x, uy + 26); ctx.lineTo(e.x, uy); ctx.stroke(); }
      else if (e.k === 'fall') { var fx0 = e.x + 70 * (1 - ek), fy0 = e.y - 280 * (1 - ek); ctx.strokeStyle = 'rgba(255,130,40,.75)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(fx0 + 14, fy0 - 56); ctx.lineTo(fx0, fy0); ctx.stroke(); ctx.strokeStyle = '#fff3c8'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(fx0 + 6, fy0 - 24); ctx.lineTo(fx0, fy0); ctx.stroke(); } }
    for (i = 0; i < A.bolts.length; i++) { var b = A.bolts[i], bk = (T - b.t0) / b.life, bdx = b.x1 - b.x0, bdy = b.y1 - b.y0, bl = Math.hypot(bdx, bdy) || 1, nx = -bdy / bl, ny = bdx / bl, seg = Math.max(3, Math.round(bl / 26)), pass; ctx.globalCompositeOperation = 'lighter';
      for (pass = 0; pass < 2; pass++) { ctx.strokeStyle = pass ? 'rgba(245,250,255,' + (1 - bk).toFixed(3) + ')' : 'rgba(90,150,255,' + (0.7 * (1 - bk)).toFixed(3) + ')'; ctx.lineWidth = pass ? 1.4 : 5; ctx.beginPath(); ctx.moveTo(b.x0, b.y0);
        for (k = 1; k < seg; k++) { var jt = Math.sin(b.seed * 3.7 + k * 5.3 + Math.floor(T * 30) * 1.9) * 9; ctx.lineTo(b.x0 + bdx * k / seg + nx * jt, b.y0 + bdy * k / seg + ny * jt); } ctx.lineTo(b.x1, b.y1); ctx.stroke(); } }
    var PO = A.post; if (PO && T >= PO.t0) { var pa = Math.min(1, (PO.until - T) / 1.2) * Math.min(1, (T - PO.t0) / 0.2), fl = 0.8 + 0.2 * Math.sin(T * 31), XD = D.data.fx.arms[AFX.spear]; if (XD && XD.hit.length) { ctx.save(); ctx.translate(Math.round(PO.x), Math.round(PO.y)); ctx.scale(1.5, 1.5); ctx.globalAlpha = pa; D._fxFrame(XD.hit[Math.min(XD.hit.length - 1, Math.max(1, Math.floor((T - PO.t0) * 15)), 5)], 0, 0, true); ctx.restore(); ctx.globalAlpha = 1; } ctx.globalCompositeOperation = 'lighter';   /* 번개 기둥: 빛의 기둥 + 꼭대기의 구슬 (창 그림은 따로 두지 않는다) */
      var bg = ctx.createLinearGradient(PO.x - 9, 0, PO.x + 9, 0); bg.addColorStop(0, 'rgba(60,120,255,0)'); bg.addColorStop(0.5, 'rgba(200,230,255,' + (0.75 * pa * fl).toFixed(3) + ')'); bg.addColorStop(1, 'rgba(60,120,255,0)'); ctx.fillStyle = bg; ctx.fillRect(PO.x - 9, PO.y - 74, 18, 74);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * pa).toFixed(3) + ')'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(PO.x, PO.y - 74); ctx.lineTo(PO.x, PO.y); ctx.stroke();
      var og = ctx.createRadialGradient(PO.x, PO.y - 76, 0, PO.x, PO.y - 76, 15); og.addColorStop(0, 'rgba(255,255,255,' + pa.toFixed(3) + ')'); og.addColorStop(0.4, 'rgba(130,190,255,' + (0.7 * pa).toFixed(3) + ')'); og.addColorStop(1, 'rgba(60,120,255,0)'); ctx.fillStyle = og; ctx.beginPath(); ctx.arc(PO.x, PO.y - 76, 15, 0, 6.2832); ctx.fill(); }
    var BA = A.bspAim; if (BA && T < BA.at && h.state !== 'dead') { var bk = Math.max(0, Math.min(1, (T - BA.t0) / (BA.at - BA.t0))), bcx = Math.cos(BA.ang), bcy = Math.sin(BA.ang), bx0 = h.x + bcx * 16, by0 = h.y - h.headY * 0.55 + bcy * 16, bln = SK.bsparrow.range * (0.25 + 0.75 * bk);   /* 668번 빅 스패로우 선딜레이: 겨눈 쪽으로 자라는 조준선과, 활 앞으로 줄어들며 모이는 고리 */
      ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,235,190,' + (0.12 + 0.3 * bk).toFixed(3) + ')'; ctx.lineWidth = 1 + 2.5 * bk; ctx.beginPath(); ctx.moveTo(bx0, by0); ctx.lineTo(bx0 + bcx * bln, by0 + bcy * bln); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,225,160,' + (0.35 + 0.55 * bk).toFixed(3) + ')'; ctx.lineWidth = 1.5 + bk; ctx.beginPath(); ctx.arc(bx0, by0, 4 + 22 * (1 - bk), 0, 6.2832); ctx.stroke(); if (bk > 0.75 && Math.floor(T * 20) % 2) { ctx.fillStyle = 'rgba(255,250,220,.9)'; ctx.beginPath(); ctx.arc(bx0, by0, 3, 0, 6.2832); ctx.fill(); } ctx.restore(); }
    if (T < A.ivUntil && h.state !== 'dead') { var bx = h.x + 1, by = h.y - h.headY - 15 + Math.sin(T * 3) * 1.5,   /* 660번(사용자 "인터벌 슈터 활 그림을 지금의 반 크기로, 각성해도 두 개가 안 뜨고 하나가 두 발 쏘도록 — 정신없음"): 활 하나·반 크기 */   /* 657번(사용자 "인터벌 슈터의 위치를 캐릭터 머리 위로"): 곁(좌우 18) → 머리 위 가운데, 쌍둥이 활이면 좌우 13 씩 */ bf = Math.max(0, 1 - (T - A.bowT) / 0.25); ctx.globalCompositeOperation = 'lighter';   /* 인터벌 슈터: 곁에 뜬 빛의 활 */
      ctx.strokeStyle = 'rgba(170,120,255,' + (0.55 + 0.4 * bf).toFixed(3) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bx - 3, by, 5, -1.1, 1.1); ctx.stroke(); ctx.strokeStyle = 'rgba(245,235,255,' + (0.8 + 0.2 * bf).toFixed(3) + ')'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(bx - 3, by, 5, -1.1, 1.1); ctx.stroke(); ctx.beginPath(); ctx.moveTo(bx - 0.75, by - 4.5); ctx.lineTo(bx - 0.75, by + 4.5); ctx.stroke(); }
    ctx.restore(); ctx.globalAlpha = 1;
  };

  MWE.SurvivalGame = SurvivalGame;
})(typeof window !== 'undefined' ? window : globalThis);
