/**
 * 화면에서 쓰는 데이터 모양.
 * 공공 API 필드 이름(atcId, fdPrdtNm …)은 활용가이드 그대로 두고,
 * 사용자 제보에만 있는 값(발견 장소·현재 위치·이동 기록)을 더했다.
 */

/** 어디서 온 습득물인지 */
export type Source = "portal" | "police" | "user";
// portal: 경찰청_포털기관 습득물 (지하철·공항·쇼핑몰·놀이공원)
// police: 경찰청_습득물 (전국 경찰서·지구대)
// user:   우리 서비스 사용자 제보

/** 보관 상태 */
export type Status = "보관중" | "현장에 있음" | "현장에 없음" | "주인 찾음" | "확인 중" | "숨김" | "삭제됨" | "경찰서로 이동";

/** 목록 한 줄 (getPtLosfundInfoAccToClAreaPd 응답 + 출처) */
export interface FoundItem {
  source: Source;
  atcId: string; // 관리ID
  fdSn: string; // 습득순번
  fdPrdtNm: string; // 물품명
  prdtClNm: string; // 물품분류명 (예: "지갑 > 남성용 지갑")
  clrNm?: string; // 색상명
  fdSbjt: string; // 게시제목
  fdFilePathImg?: string; // 사진 URL (없으면 기본 그림)
  photoBlur?: boolean;
  /** 비슷한 물건으로 보여 줄 때: 항목별 일치도 (0~1, 사진은 비교 못 하면 null) */
  match?: { score: number; reason?: string; parts: Partial<Record<"kind" | "color" | "name" | "date" | "place" | "photo", number | null>> }; // 사용자 제보 물건: 주인 확인 전이라 흐린 공개용 사진 (선명한 원본은 확인 후)
  depPlace: string; // 보관장소
  fdYmd: string; // 습득일자 YYYY-MM-DD
  status: Status;
  /** 사용자 제보: AI 가 글에서 나눈 두 위치 */
  foundPlace?: string; // 발견한 곳
  currentPlace?: string; // 지금 물건이 있는 곳
  features?: string[]; // AI 가 사진에서 뽑은 특징 (스티커·흠집 등)
  locked?: boolean; // 사용자 제보: 정확한 위치 비공개 (대략 동네만)
}

/** 상세 (getPtLosfundDetailInfo 응답) + 사용자 제보 이동 기록 */
export interface FoundItemDetail extends FoundItem {
  movedTo?: string; // 경찰서 물건으로 합쳐졌으면 그 물건 id
  fdHor?: string; // 습득시간
  fdPlace?: string; // 습득장소
  fndKeepOrgnSeNm?: string; // 보관기관 구분 (놀이동산, 관서보관 …)
  orgNm?: string; // 기관명
  tel?: string; // 기관 전화번호
  uniq?: string; // 특이사항
  sightings?: Sighting[]; // 사용자 제보: 목격·이동 기록 (오래된 순)
  path?: PathPoint[]; // 지도: 처음 발견한 곳 → 옮긴 곳 → 지금 있는 곳 (좌표를 아는 것만)
  // 사용자 제보 물건: 위치는 올린 사람 · 운영자 · 주인 확인을 통과한 사람에게만
  canSeeLocation?: boolean;
  claimQuestion?: string; // 주운 사람이 적은 특징으로 AI 가 만든 질문
  isReporter?: boolean;
  myClaim?: ItemClaimState | null;
  pendingClaims?: PendingClaim[];
  verify?: "contents" | "phone" | "onsite"; // 주인 확인 방법: 내용물 / 케이스·잠금화면 / 현장에서 휴대폰 연결
}

/** 지도 위의 점 하나 */
export interface PathPoint {
  lat: number;
  lng: number;
  label: string;
  kind: "found" | "moved" | "now";
  at?: string | null;
}

/** 지도 탭: 같은 자리(경찰서 등)의 물건 묶음 */
export interface MapPlace {
  lat: number;
  lng: number;
  place: string;
  count: number;
  latest: string;
  user: boolean;
  items: { atcId: string; name: string; color?: string; category: string; date: string; source: Source; status: Status }[];
}

/** 통계 화면 (GET /stats/insights) */
export interface Insights {
  days: number;
  total: number;
  withPhoto: number;
  categories: { label: string; count: number }[];
  names: { label: string; count: number }[];
  colors: { label: string; count: number }[];
  places: { label: string; count: number }[];
  weekdays: { label: string; count: number }[];
  daily: { label: string; count: number }[];
  returned: number;
  lostRegistered: number;
  matched: number;
}

/** 운영자 통계 (GET /admin/stats) */
export interface AdminStats {
  totals: Record<string, number>;
  sync: { source: string; lastDate: string | null; lastRunAt: string | null; lastCount: number | null; error: string | null }[];
  daily: { day: string; lost: number; found: number; matches: number; returned?: number }[];
}

/** [제 물건이에요] → AI 본인 확인 결과 */
export interface ClaimResult {
  result: "approved" | "rejected" | "question" | "pending" | "onsite";
  claimId?: string;
  waiting?: boolean; // 주운 분 확인을 기다리는 중
  code?: string; // (없앰) 예전 인계 코드
  message: string;
  question?: string;
  ticket?: string;
  reason?: string;
  place?: string;
  lat?: number | null;
  lng?: number | null;
}

/** 사용자 제보 한 건 (같은 물건이면 한 분실물 아래에 쌓임) */
export interface Sighting {
  at: string; // ISO 시각
  foundPlace: string;
  currentPlace: string;
  note: string; // 제보자가 적은 원문
  kind?: string; // found(처음) · moved(옮김) · here · gone
}

export interface ListQuery {
  keyword?: string;
  category?: string; // 대분류 이름 (지갑, 전자기기 …)
  source?: Source | "all";
  days?: number; // 최근 n일
  from?: string; // 직접 고른 기간 YYYY-MM-DD
  to?: string;
  photo?: 1; // 사진 있는 것만 (홈 '최근 등록된 습득물')
  color?: string; // 색 여러 개면 쉼표로 (검정,흰색)
  colorless?: 1; // 색을 고를 때 '색이 안 적힌 물건'도 같이 (색이 맞는 물건이 먼저)
  soon?: 1; // 보관 기한이 30일 안으로 남은 것만
  new?: 1; // 오늘 새로 들어온 것만
  near?: string; // 장소 근처에서 주운 것만 "위도,경도" (연관 검색어의 '근처 전체 보기')
  sort?: "new" | "deadline"; // 최신순 / 보관 기한 임박순
  page?: number; // 1부터. 아래로 스크롤하면 2, 3 …
  size?: number; // 한 번에 몇 건 (기본 30, 최대 50)
}

/** GET /items 응답 한 페이지 */
export interface ListPage {
  items: FoundItem[];
  page: number;
  hasMore: boolean; // 다음 페이지가 있는지
  total?: number; // page=1 일 때만: 조건에 맞는 전체 수
  counts?: Record<string, number>; // page=1 일 때만: 종류별 수 (종류 필터 빼고)
}

/* ───────── 챗봇 ───────── */

export type Mode = "register" | "find";

/** 챗봇이 대화 중에 기억하는 값. 서버(Lambda)가 돌려주고 화면은 다음 요청에 그대로 보낸다 */
export interface ChatState {
  mode?: Mode;
  step?: "ask_mode" | "ask_photo" | "ask_confirm" | "ask_found_place" | "ask_current_place" | "ask_same" | "ask_features" | "ask_pick" | "picked" | "ask_review" | "ask_more" | "ask_save" | "ask_lost_place" | "done";
  imageName?: string;
  analysis?: Analysis;
  foundPlace?: string;
  currentPlace?: string;
  lostPlace?: string;
  features?: string;
  candidateId?: string; // 같은 물건 후보
}

/** AI 가 사진·글에서 뽑은 정보 */
export interface Analysis {
  kind: string; // 지갑, 무선이어폰 …
  category: string; // 대분류
  color: string;
  features: string[];
  distinctive: boolean; // 고유한 흔적(스티커·각인 등)이 있는지 → 같은 물건 판단에 씀
}

export interface ChatRequest {
  state: ChatState;
  message: string;
  /** 앱: uri 는 휴대폰 안의 사진 위치, base64 는 서버(Lambda → Bedrock)로 보낼 사진 데이터 */
  image?: { name: string; uri: string; base64?: string; thumb?: string }; // thumb: 아주 작게 줄인 사진 (목록에 흐리게 보여 줄 공개용)
  location?: { lat: number; lng: number; acc?: number; address?: string }; // "현재 위치예요" 를 누르면 (acc: 오차 m — 서버가 300m 넘으면 버림, address: 휴대폰이 바꿔 준 실제 주소)
  pickId?: string; // 찾기 결과 카드에서 [이거예요] 를 누른 습득물
}

export interface QuickReply {
  label: string;
  value: string; // 보낼 메시지
  action?: "use_location" | "pick_photo" | "go_mypage" | "open_items" | "open_item";
  params?: { category?: string; from?: string; keyword?: string; id?: string }; // open_items: 습득물 탭을 이 조건으로 / open_item: 그 물건 화면
}

/* ───────── 사용자 · 잃어버린 물건 · 알림 ───────── */

export interface User {
  id: string;
  name: string; // 닉네임
  loginId: string; // 아이디
  role?: "user" | "admin"; // admin = 운영자 (마이페이지에 운영자 페이지 버튼)
  email?: string; // 인증한 이메일 (예전 계정은 비어 있을 수 있음)
  mailNotify?: boolean; // 알림 메일 받기
}

/** 운영자 페이지: [제 물건이에요] 확인 요청 */
export interface Claim {
  id: string;
  status: "대기" | "찾음" | "못찾음";
  claimedAt: string;
  resolvedAt: string | null;
  claimer: { name: string; loginId: string }; // 제 물건이에요를 누른 사람
  reporter: string | null; // 처음 제보한 사람 닉네임
  item: FoundItem;
  finderOk?: boolean | null;
  handedAt?: string | null;
  handedBy?: string | null;
  secret?: string;
  secretQuestion?: string;
  ai?: { by: "ai" | "admin" | "onsite"; score: number | null; reason: string; answer: string; question: string; answer2: string };
}

/** 회원가입 입력 */
export interface SignupForm {
  nickname: string;
  loginId: string;
  password: string;
  password2: string;
  emailToken?: string; // 이메일 인증을 마치면 받는 확인값 (실제 있는 메일로만 가입)
  question?: string; // (예전 방식) 비밀번호 찾기 질문
  answer?: string;
}

/** 챗봇에서 "잃어버렸어요"로 물어보면 저장되는 것 (DB: REQ#<사용자id>) */
export interface LostItem {
  id: string;
  kind: string; // 무선이어폰 …
  category: string; // 대분류
  color: string;
  features: string[];
  place: string; // 잃어버린 곳
  createdAt: string; // ISO
  status: "찾는 중" | "찾음";
  matchIds: string[]; // 비슷하다고 알려 준 습득물 atcId
  matches?: FoundItem[]; // 서버가 같이 보내 주는 비슷한 습득물
}

/** GET /me */
export interface MyData {
  user: User;
  myItems: (FoundItem & { pendingClaims?: number })[];
  lost: LostItem[];
  notices: Notice[];
  claims?: MyClaimRow[]; // 내가 [제 물건이에요]를 누른 기록
  counts?: { unread: number; pendingOnMyItems: number; lostActive: number };
}

/** 마이페이지 > 확인 요청 */
export interface MyClaimRow {
  id: string;
  itemId: string;
  item: string;
  status: "대기" | "찾음" | "못찾음";
  finderOk: boolean | null;
  at: string;
  step: string; // 주운 분 확인 기다리는 중 / 위치 공개 · 받으러 가기 / 전달 완료 / 확인 안 됨
}

/** 상세 화면: 내 확인 요청 (주인이라는 사람) */
export interface ItemClaimState {
  id: string;
  status: "대기" | "찾음" | "못찾음";
  released: boolean; // 위치 공개됐나
  finderOk: boolean | null;
  code: string | null; // (없앰) 예전 인계 코드 — 늘 null
  waitHours: number;
}

/** 상세 화면: 내가 올린 물건에 들어온 확인 요청 (주운 사람에게만) */
export interface PendingClaim {
  id: string;
  answer: string;
  question: string;
  answer2: string;
  aiScore: number | null;
  aiReason: string;
  finderOk: boolean | null;
  by: string;
  claimer: string;
  at: string;
}

/** 운영자 페이지 */
export interface AdminItemRow extends FoundItem {
  reporter: string | null;
  reporterLogin: string | null;
  secret: string;
  claims: number;
  openReports: number;
  createdAt: string;
}
export interface AdminReport {
  id: string;
  itemId: string | null;
  item: string;
  itemStatus: string | null;
  source: string | null;
  reason: string;
  detail: string;
  status: "접수" | "처리" | "기각";
  by: string | null;
  byLogin: string | null;
  at: string;
}
export interface AdminUser {
  id: string;
  name: string;
  loginId: string;
  email: string;
  role: "user" | "admin";
  banned: boolean;
  bannedReason: string;
  createdAt: string;
  items: number;
  lost: number;
  claims: number;
  failedClaims: number;
  reportedOnTheirItems: number;
}
export interface AdminLog {
  id: number;
  action: string;
  label: string;
  targetType: string;
  targetId: string;
  note: string;
  admin: string | null;
  undone: boolean;
  undoOf: number | null;
  at: string;
}

/** 비슷한 습득물이 새로 등록됐을 때 가는 알림 */
export interface Notice {
  id: string;
  at: string; // ISO
  lostId: string;
  itemId: string; // 습득물 atcId
  text: string;
  read: boolean;
}

export interface Stats {
  total: number; // 지금 보관 중인 습득물 수
  today: number; // 오늘 새로 들어온 습득물 수
  popup?: SitePopup; // 운영자가 켠 홈 안내 팝업 (꺼져 있으면 없음)
}
/** 홈 화면 한 번에 (GET /stats?home=1) */
export interface HomeData extends Stats {
  recent: FoundItem[]; // 사진 있는 최근 물건
  soon: FoundItem[]; // 보관 기한 임박
}

/** 홈 안내 팝업 (운영자 페이지 '팝업' 탭에서 켜고 끔) */
export interface SitePopup {
  title: string;
  body: string;
  linkLabel: string;
  linkPath: string; // 앱 안 주소 (예: /items?soon=1)
  version: number; // 내용이 바뀌면 +1 → '오늘 하루 보지 않기' 한 사람에게도 새로 뜸
}
export interface AdminPopup extends SitePopup {
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
  updatedAt: string | null;
}

/** 검색창 연관 검색어 */
export interface Suggestion {
  text: string;
  kind: "물건" | "종류" | "장소";
  n: number | null;
}
/** 친 말이 학교·역 같은 장소면 (예: 신구대 → 신구대학교) 그 근처에서 주운 물건 */
export interface SuggestPlace {
  name: string;
  lat: number;
  lng: number;
  addr: string;
  radius: number; // m
  n: number; // 근처에서 주운 물건 수
  items: FoundItem[]; // 최근 4개
}
export interface SuggestResult {
  items: Suggestion[];
  place?: SuggestPlace;
}

export interface ChatReply {
  state: ChatState;
  messages: BotMessage[];
  quickReplies?: QuickReply[];
}

export type BotMessage =
  | { type: "text"; text: string }
  | { type: "analysis"; analysis: Analysis }
  | { type: "registered"; item: FoundItem }
  | { type: "results"; items: FoundItem[]; title: string; pickable?: boolean } // pickable: 카드마다 [이거예요]
  | { type: "pickup"; item: FoundItem; how: string; tel?: string | null } // [이거예요] → 찾으러 가는 방법
  | { type: "lost_saved"; lost: LostItem }
  | { type: "candidate"; item: FoundItem };
