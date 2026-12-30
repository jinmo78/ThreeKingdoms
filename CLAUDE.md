# Oath & Banner (ThreeKingdoms) — 작업 메모

삼국지 장수 수집 + 6칸 부대(주장·부장×2·참모·보좌×2) 시너지 자동 전투 웹게임. 구조와 규칙 요약은 README.md 참고.

공통 개발 규칙(3대 뷰포트 대응 · 검증 보고): @AGENTS.md

## 개발 · 배포
- `npm install` → `npm run dev` (http://localhost:5173), `npm run build` = 타입 체크 + 빌드
- `main`에 푸시하면 GitHub Actions가 GitHub Pages로 자동 배포 → https://jinmo78.github.io/ThreeKingdoms/
- 빌드 base 경로는 `/ThreeKingdoms/` (vite.config.ts)
- 공개 저장소이므로 커밋 이메일은 noreply 사용: 새로 clone한 PC에서는
  `git config user.email "109587767+jinmo78@users.noreply.github.com"` 를 이 저장소에 설정

## 원칙
- UI는 SVG · CSS · 이모지 · lucide-react 아이콘만 사용. 외부 URL 이미지(핫링크) 금지
- 예외: 장수 초상 그림은 저장소 안 `public/portraits/`에 직접 만든 webp로만 둔다 (아래 '장수 초상' 참고)
- 코에이 '삼국지 패도'는 장르 참고만. 고유 명칭·UI·능력치 체계는 베끼지 않음
- 저장은 localStorage(`oath-banner-save`, zustand persist). 저장 구조를 바꾸면 persist `version`을 올리고 `migrate` 작성
- UI 문구와 커밋 메시지는 한국어

## 코드 구조 요점
- 전투·편성 로직은 `src/engine/`(순수 함수, localStorage 의존 없음 → Web Worker에서도 사용)
- 적군 맞춤 편성은 `src/workers/counter.worker.ts`에서 실행
- 편성 편집기는 `src/components/FormationEditor.tsx` 하나를 편성 탭 · 토벌전 · 모의전이 공용으로 씀
- 모바일 레이아웃: grid 열은 `minmax(0,1fr)` + `min-w-0`로 가로 넘침 방지
- `Modal`은 `createPortal(..., document.body)` — sticky/overflow 조상 안에 두면 PC에서 레이아웃이 깨짐

## 조합과 편성 (2026-12-30)
- 사용자가 밝힌 게임의 중심: "장수 조합으로 상대를 이기면서 재미를 찾는 게임". 새 기능은 조합을 바꿔 볼 이유를 늘리는 쪽으로
- 편성 화면은 예상 승률(`Forecast.tsx` · `engine/forecast.ts` · `forecast.worker.ts`)과 힌트가 중심. 힌트는 방향·효과 크기·후보 최대 6명까지만 보이고, 장수·자리·진형 이름과 바뀔 승률은 밝히지 않는다(2026-12-30 사용자 요청: 답은 직접 찾게). 전투 규칙을 바꾸면 승률 계산은 `simulateBattle`을 그대로 쓰므로 따라오지만, 실제 전투와 인자(각인·예고)를 맞출 것
- 군영 레벨(`engine/camp.ts`): 덜 키운 장수도 12번째 레벨로 싸운다. 전투용 레벨이 필요하면 `roster`가 아니라 `fieldRoster(roster)`를 쓴다
- 전장 규칙(`engine/battlefield.ts`, 2026-12-30): 토벌전 101층부터 층마다 하나, 양군 적용. 토벌전 전투를 계산하는 곳은 아군·적군 프로필을 반드시 `onField(p, floor.field)`에 통과시킨다. 규칙·적 레벨 기울기를 바꾸면 '편성 그대로'와 '힌트를 따랐을 때' 승률을 함께 다시 잰다 (스펙 9.4)
- 진형: 자동 편성과 토벌전(11층부터)·모의전의 적이 진형을 쓴다. 진형 수치를 바꾸면 진형끼리의 승률과 층별 승률을 다시 잰다 (스펙 3.0, 7.3, 7.4, 9.4)

## 장수 초상 · 전신
- 기본은 SVG 상반신 (`src/components/Portrait.tsx`, 외형 정의 `src/data/portraits.ts`). 모든 장수 토큰(`GeneralToken`)이 사용
- 그림 초상: `public/portraits/<id>.webp` + `PORTRAIT_IMAGES` (목록에 없으면 SVG)
- 전신: `public/portraits/<id>-full.webp` + `PORTRAIT_FULL_IMAGES`. 상세에서 초상 클릭 → 전체화면
- 상반신 규격: 정사각형 512×512 webp, 장당 60KB 이하 목표, 얼굴이 위쪽 절반 중앙 (`object-top`)
- 전신 비율: 등애 전신 정도의 자연스러운 ~7등신. 과도하게 긴 패션 크로키는 피할 것
- 화풍: 실사풍 디지털 페인팅, 극적인 역광, 어두운 배경에 세력 색 기운
  (위 파랑 · 촉 초록 · 오 빨강 · 군웅 주황/황금). 글자·테두리·워터마크 없음
- 저작권: 코에이 CG를 참고 이미지로 넣거나 디자인을 따라 하지 말 것. 프롬프트에는 게임 이름 없이
  화풍과 역사·연의 속 특징만 (예: 관우 = 붉은 얼굴, 긴 수염, 녹색 두건)
- 장수 id 목록: `src/data/generals.json` (약 100명). 초상·전신 webp는 전원 등록된 상태(2026-11-15)

## 등용 · 출석 · 금화
- 유료: 1회 100 · 10연 900. 무료 잔여가 있으면 먼저 소모 (`src/engine/attendance.ts`)
- 매일 무료 10회 자동 지급. 출석(하루 1회, 연속 보상 1·1·2·2·3·3·5)으로 추가 무료
- 원정·토벌 금화 보상은 2026-11-15에 약 절반으로 축소. 체감이 가혹하면 재조정
- 인연패(2026-12-29, SAVE_VERSION 18 `bondTokens`): 중복이면 ★+1과 함께 받고, 장수 상세에서 원하는 장수의 ★을 올린다(`raiseStar`). 수치·근거는 `src/engine/bondTokens.ts`와 `docs/GAME_DESIGN_SPEC.md` 8.1
- 훈련(2026-12-29): 금화로 레벨을 올린다(`train`, `src/engine/training.ts`). 금화 1 = 경험치 10, 한도 = 이긴 가장 강한 적의 레벨. 경험치 비용·적 레벨을 바꾸면 토벌전 승률을 다시 잰다
- SAVE_VERSION 9: `freePulls`, `freeGrantDay`, `attendDay`, `attendStreak`

## 공성 (패도식 개편 1단계, 2026-11-17)
- 원정 스테이지 = 성. 부대 1~3개를 골라 나눠 출정 (`SiegePanel`, `startBattle(stageId, picks)`)
- 부상: 출정 부대(주장 id 기준 `u:<id>`)와 공격받은 수비대(`c:<스테이지>:<번호>`)의 남은 병력 비율을 `wounds`에 저장 (SAVE_VERSION 12)
- 회복은 타이머 없이 저장 시각으로 계산 (`src/engine/siege.ts`): 부대 3분, 수비대 15분, 병력 10% 미만은 출정 불가
- 2단계 행군(SAVE_VERSION 13): `startMarch`가 `marches`에 출발 편성 스냅샷과 도착 시각(eta)을 저장, 도착하면 Campaign 화면이 `resolveMarches`로 전투 계산 → 전투 화면. 행군 시간 `marchMs` = (10 + 스테이지번호×3)초, 동시 행군 3개, 행군 중 부대는 잠김
- 3단계 전술(`src/engine/tactics.ts`): 성마다 지형(강·숲·관문·평지, `STAGE_TERRAIN`), 날씨는 30분마다 시각으로 계산. 출정 때 정면/수공/화공/기습을 고름(금화 0/40/40/30, March.tactic). 수공·화공=수비대 전체 병력 %, 기습=선공+지원군 차단. 지원군(확률 20~50%, 행군 id로 고정)은 수비대에 부대 1개 추가
- 4단계 내정(SAVE_VERSION 14, `src/engine/domain.ts`): 점령하면 `castles[stageId]` 생성(레벨·수비 부대·마지막 징수 시각). 수입 = (6+번호×1.5)×(1+0.35×(Lv-1))×(수비 1.25) 금/시, 최대 8시간분 적립, 징수는 `collectGold`, 투자는 `upgradeCastle` (최대 Lv5). 수비 부대는 `setGarrison`(출정 불가로 잠김). 이전 저장은 `ensureCastles`가 보충
- AI 군주 방어전(2026-12-29): '전투'를 누르면 `DefenseModal`(DomainPanel.tsx)에서 부대를 고른다. 수비 부대 + 편성 부대 최대 3(`fieldDefenders`), `acceptThreat(id, picks)`, 전투 모드 `defense`. '수비대만/포기'는 편성 부대가 나가지 않는다. 부대 목록 `SquadList`는 성 공격과 공용
- 로드맵: 비동기 대전
- UI 규칙(2026-11-17): 긴 목록은 `HSlide`(ui.tsx, 가로 슬라이드 · PC 화살표/폰 스와이프) 사용. 모바일 군령 시트(`Briefing`)는 처음엔 닫힘 + ✕ 버튼, 출정 버튼은 시트 맨 위 고정. 지도 틀(`.war-map`)은 `overflow-clip`이라 `scrollIntoView` 금지(`window.scrollTo` 사용)

## 전투 중 군령 (시험판, 2026-12-29)
- 토벌전에만 있음. 집중·방어·전법 + 적장 큰 전법 예고. 규칙·수치·승률표는 `docs/GAME_DESIGN_SPEC.md` 9.4
- 군령을 내리면 같은 시드로 `simulateBattle`을 다시 돌린다(`issueOrder`). 군령 이전 기록이 바뀌면 화면이 어긋나므로 `orders.test.ts`를 깨지 말 것
- 토벌 보상은 시작이 아니라 전투가 끝날 때 `settleConquest`가 한 번 준다
- 2026-12-29 사용자가 해 보고 "재미없다" → 원정으로 넓히지 않는다. 방향은 아래 천하 유람

## 천하 유람 (시험판, 2026-12-29)
- 도전 → 유람. 장수 셋으로 시작해 갈림길 9걸음을 고르며 부대를 키우는 한 판짜리 모험. 사용자가 고른 새 방향("매번 다른 모험")
- 규칙은 `src/engine/journey.ts`(순수 함수), 자료는 `src/data/journey.ts`(시작 부대·보물·사건·적장), 화면은 `src/components/Journey.tsx`
- 저장은 `src/store/journeyStore.ts`가 `oath-banner-journey`에 따로 한다. 본게임 세이브·클라우드·금화와 섞지 않는다
- 전투 결과는 길을 고르는 순간 정해져 저장되고, 전투 화면은 재생만 한다(`showBattle`)
- 재미의 핵심은 "고르는 것이 승패를 가른다". 수치를 바꾸면 끝까지 돌리는 시뮬레이션으로 완주율을 다시 잰다 (아무거나 약 4% / 잘 고르면 약 66%, 규칙은 `docs/GAME_DESIGN_SPEC.md` 9.7)

## 폰 가로 모드 (2026-11-18, 1단계)
- 조건: 가로 + 높이 500px 이하. CSS는 `land:` 변형(index.css `@custom-variant`), JS는 `useLandscape()`(ui.tsx) — 두 조건은 항상 같게 유지
- 가로면 `App.tsx`의 `LandShell`로 전환 (패도식 HUD, 2026-11-18): 스크롤 없이 한 화면에 24성이 전부 보이는 `LandMap`(Campaign.tsx) + 그 위에 HUD. 위 얇은 반투명 바(가운데에 영지 요약 한 줄 `DomainBar compact`), 오른쪽 메뉴 버튼 열(편성·도전·등용·장수록 → `Modal wide`), 좌하단 드롭 필터, 행군 목록, 성을 누르면 군령 패널이 떠오름(✕로 닫기, 5장 이후 성이면 왼쪽에 떠서 성을 안 가림). 세로는 기존 UI 그대로
- `LandMap`: 장 = 열 8개 × 3행 뱀 모양 진군로, 좌표는 지도 상자 % (`LAND_ROWS`, `LAND_SPOTS`). 성 노드 `Gate`는 세로 지도와 공용, 크기는 index.css `.land-map` 오버라이드. 산·나무·강 장식은 시드 고정(`LAND_DECOR`)
- 전투는 가로에서도 종이 판 위에 로그를 옆으로 (HUD화는 미착수)
- PWA 설치 앱은 manifest `orientation: any`로 바꿨지만 이미 설치된 앱은 지우고 다시 설치해야 반영됨
- 참고한 '삼국지 패도' 화면은 배치 구조만 참고 (HUD가 지도 위, 기능은 모달). 그림·명칭 모방 금지
- 가로에서 편성·도전·등용·장수록은 모달이 아니라 출진처럼 전체 화면 페이지(LandShell의 scroll-sheet main, 오른쪽 메뉴 열 유지 + 출진 버튼으로 지도 복귀). 4개 화면 가로화 (2026-11-19): 각 페이지가 `useLandscape()`로 가로 전용 배치를 따로 그림(세로 UI는 그대로). 편성 = 3부대 가로 한 줄 + 장수 선택은 모달 목록(`picker`, 2열), 저장·불러오기는 버튼→모달, 스탯·시너지·장비는 숨김. 도전 = 왼쪽 17rem 요약·출진 / 오른쪽 편성(각각 자체 스크롤). 등용 = 왼쪽 출석·뽑기 / 오른쪽 장면. 장수록 = 탭·필터 한 줄 + 2행 가로 스크롤 타일. `.hslide` 열 너비는 가로에서 11.5rem 고정
- 다음: 가로 전용 천하 지도(드래그 이동), 전투 HUD화, 장비 탭 가로 최적화

## PC 게임 화면 (2026-12-28)
- 조건: 폭 1024px 이상 + 높이 501px 이상. CSS `pc:` 변형 ↔ JS `usePc()`(ui.tsx), 두 조건은 항상 같게 유지. 세로·가로 폰 UI는 따로 두고 건드리지 않는다
- `App.tsx`가 PC면 `PcShell`(src/components/PcShell.tsx)을 그린다: 위 자원 바(영지·수입·징수·금화) + 장면 배경 + 아래 메뉴(숫자키 1~5, 입력 중이거나 모달·`[data-overlay]`가 떠 있으면 무시). 전투 중에는 둘 다 숨김
- 각 페이지가 `usePc()`로 PC 배치를 따로 그림. 출진 = 전체 화면 지도 + 오른쪽 고정 군령, 편성 = `PcFormation`(3부대 판 + 아래 대기 명단, 끌어 놓기), 도전 = `PcVersus`(아군 · 대결 · 적군), 장수록 = 카드 격자 + 오른쪽 상세
- 색은 `.pc-ui`(index.css)가 양피지용 색 변수를 어두운 판용으로 다시 매핑한다. 새 색을 하드코딩하면 PC에서 안 보일 수 있으니 확인. `Modal`은 PC에서 자동으로 어두운 판
- 초상 크기는 화면 높이로 정한다(`.pc-slots`, `.pc-row-slots`, `.pc-battle-slots`의 clamp). 높이 800px 이하는 `@media (max-height: 800px)` 묶음에서 위아래 바를 얇게

## 보안
- Firebase 웹 키는 공개되는 값이고, 접근 권한은 `firestore.rules`가 막는다. 규칙은 자동 배포되지 않으니 고치면 `npx firebase-tools deploy --only firestore:rules`
- 배포본에만 CSP가 들어간다. 새 외부 주소를 쓰면 `vite.config.ts`의 `csp()`에도 추가하고 `npm run build` + `npm run preview`로 확인 (dev에서는 막히지 않음)
- 브라우저 저장소는 `src/store/storage.ts`의 `safeStorage`로 접근 (차단된 브라우저에서 예외가 나지 않게)
- 세이브는 브라우저에서 계산하므로 조작할 수 있다. 순위표·대전처럼 남과 겨루는 기능은 서버 검증이 먼저다

## 밸런스 점검 방법
수치를 바꿀 때는 감으로 하지 말고 시뮬레이션으로 확인:
`src/engine`의 `simulateBattle`, `autoFormation`, `rollGenerals`(시드 고정)를 import하는 임시 스크립트를
`npx esbuild <script>.ts --bundle --platform=node --outfile=<out>.cjs` 로 묶어 `node`로 실행
(임시 스크립트는 저장소 밖에 둘 것). 기준: 자동 편성 덱이 일반 스테이지는 무난히, 장 보스는 60~90%,
시너지를 무시한 무작위 배치는 보스에서 크게 지도록.

## 다음 단계 후보
- 출석·무료 등용 UX, 금화 수급 재조정
- 폰 가로 모드(2026-11-17 논의, 미착수): `docs/작업기록-2026-11-17.md` 참고
- 일기토(장수 1:1 미니게임), 장수·스테이지 확장, 장비/보물
- 일자별 상세 기록: `docs/작업기록-YYYY-MM-DD.md` (최근: 2026-12-30)

## PWA
- `vite-plugin-pwa` + Workbox. 빌드 산출물에 SW·manifest 포함 (`registerType: autoUpdate`)
- 아이콘은 `npm run icons:pwa`로 `public/pwa-*.png` · `apple-touch-icon.png` 재생성
- 오프라인은 앱 셸·정적 에셋·웹폰트까지. Firebase(로그인·동기화)는 온라인 필요
