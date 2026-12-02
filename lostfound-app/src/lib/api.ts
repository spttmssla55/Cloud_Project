/**
 * 앱이 서버를 부르는 곳은 이 파일 하나뿐.
 * EXPO_PUBLIC_API_URL 이 비어 있으면 목업으로 동작하고, 있으면 우리 Lambda 를 부른다.
 *
 * ⚠️ 공공데이터포털 API 와 인증키는 앱에서 직접 쓰지 않는다.
 *   앱 안의 값은 누구나 꺼내 볼 수 있다. 인증키는 Lambda 환경 변수에만 둔다.
 *   수집 기능이 주기적으로 받아 DB(Supabase PostgreSQL)에 저장하고, 앱은 우리 API 만 부른다.
 *
 * 우리 API (Lambda) 약속
 *   GET  /items?keyword=&category=&source=&days=&from=&to=&photo=&page=&size=  → ListPage (30건씩)
 *   GET  /items/detail?atcId=&fdSn=                → FoundItemDetail
 *   GET  /stats                                    → { total, today }
 *   GET  /me                                       → { user, myItems, lost, notices }   (로그인 후)
 *   POST /chat   ChatRequest                       → ChatReply
 *   POST /auth/login {loginId, password} · /auth/signup · /auth/check · /auth/reset-password (이메일 인증)
 *   POST /me/notices/read · POST /lost/found {id}
 */
import { MOCK_ITEMS } from "./mock-data";
import { mockChat } from "./mock-chat";
import { hasPhoto, localYmd } from "./format";
import type { AdminItemRow, AdminLog, AdminReport, AdminUser, AdminPopup, AdminStats, ChatReply, ChatRequest, Claim, ClaimResult, FoundItem, FoundItemDetail, Insights, ListPage, ListQuery, MyData, SignupForm, HomeData, Stats, SuggestResult, User } from "./types";

const API = (process.env.EXPO_PUBLIC_API_URL || "").replace(/\/$/, "");
export const IS_MOCK = !API;

/** 로그인 토큰 (로그인하면 저장, 요청마다 Authorization 헤더로 보냄) */
let token: string | null = null;
export const setToken = (t: string | null) => {
  token = t;
};

/** 같은 목록·숫자를 짧은 시간에 또 부르면 저장해 둔 결과를 쓴다 (탭을 오갈 때마다 서버에 다시 묻지 않게 → Lambda·DB 호출 절약)
 *  새 물건을 등록하면 clearApiCache() 로 비운다 */
const CACHE_MS = 60_000;
const cache = new Map<string, { at: number; data: Promise<unknown> }>();
export const clearApiCache = () => cache.clear();
function cachedGet<T>(path: string): Promise<T> {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data as Promise<T>;
  const data = call<T>(path).catch((e) => {
    cache.delete(path); // 실패한 건 저장하지 않음
    throw e;
  });
  cache.set(path, { at: Date.now(), data });
  if (cache.size > 50) cache.delete(cache.keys().next().value as string);
  return data;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      ...init,
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...(init?.headers || {}) },
    });
  } catch {
    throw new Error("인터넷 연결을 확인해 주세요.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = data as { error?: string; message?: string };
    // error: 우리 Lambda 가 준 설명 / message: API Gateway 가 준 말 (경로·권한 설정 문제일 때)
    if (d.error) throw new Error(d.error);
    if (d.message) throw new Error(`서버 설정 문제예요 (${res.status} ${d.message}). API Gateway 경로·권한을 확인해 주세요.`);
    throw new Error(`잠시 후 다시 시도해 주세요. (${res.status})`);
  }
  return data as T;
}

export async function listItems(q: ListQuery = {}): Promise<ListPage> {
  const page = q.page ?? 1;
  const size = q.size ?? 30;
  if (IS_MOCK) {
    await new Promise((r) => setTimeout(r, 250));
    const since = q.days ? Date.now() - q.days * 86400000 : 0;
    // 검색어를 띄어쓰기로 나눠서 모든 단어가 어딘가에 들어 있으면 보여 준다 ("검정 지갑")
    const words = (q.keyword || "").trim().split(/\s+/).filter(Boolean);
    const hit = (it: FoundItem) =>
      words.every((w) => [it.fdPrdtNm, it.prdtClNm, it.clrNm, it.fdSbjt, it.depPlace, it.foundPlace, ...(it.features ?? [])].some((v) => v?.includes(w)));
    const base = MOCK_ITEMS.filter(
      (it) =>
        (!q.source || q.source === "all" || it.source === q.source) &&
        (!since || new Date(it.fdYmd).getTime() >= since - 86400000) &&
        (!q.from || it.fdYmd >= q.from) &&
        (!q.to || it.fdYmd <= q.to) &&
        (!q.photo || hasPhoto(it.fdFilePathImg)) &&
        hit(it),
    );
    const counts: Record<string, number> = {};
    for (const it of base) {
      const c = it.prdtClNm.split(">")[0].trim();
      counts[c] = (counts[c] ?? 0) + 1;
    }
    const all = base.filter((it) => !q.category || it.prdtClNm.startsWith(q.category));
    return { items: all.slice((page - 1) * size, page * size), page, hasMore: all.length > page * size, total: all.length, counts };
  }
  const params = Object.entries({ ...q, page, size })
    .filter(([k, v]) => v !== undefined && v !== "" && !(k === "source" && v === "all"))
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join("&");
  return cachedGet<ListPage>(`/items?${params}`);
}

/** 검색창 연관 검색어 (글자를 칠 때마다, 잠깐 멈추면 부름). 같은 글자는 1분 동안 다시 안 물어봄 */
export async function suggestItems(text: string): Promise<SuggestResult> {
  const t = text.trim().slice(0, 20);
  if (!t) return { items: [] };
  if (IS_MOCK) {
    const n = new Map<string, number>();
    for (const it of MOCK_ITEMS) if (it.fdPrdtNm.includes(t)) n.set(it.fdPrdtNm, (n.get(it.fdPrdtNm) ?? 0) + 1);
    return { items: [...n].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([text, c]) => ({ text, kind: "물건" as const, n: c })) };
  }
  return cachedGet<SuggestResult>(`/items?suggest=${encodeURIComponent(t)}`).then((r) => ({ items: r.items ?? [], place: r.place }));
}

/** '바뀐 게 있나?' (10초마다, 캐시 안 씀) — autoRefresh.ts */
export async function livePing(): Promise<{ v: string }> {
  if (IS_MOCK) return { v: `${MOCK_ITEMS.length}|${MOCK_ITEMS.map((it) => it.status).join("")}` };
  return call<{ v: string }>("/stats?ping=1");
}

/** 홈 화면 한 번에: 숫자 + 최근 물건 + 기한 임박 (요청 3번 → 1번) */
export async function getHome(n: number): Promise<HomeData> {
  if (IS_MOCK) {
    const [s, r, k] = await Promise.all([getStats(), listItems({ photo: 1, size: n }), listItems({ soon: 1, sort: "deadline", size: 8 })]);
    return { ...s, recent: r.items, soon: k.items };
  }
  return cachedGet<HomeData>(`/stats?home=1&n=${n}`);
}

/** 홈 화면 숫자: 보관 중인 습득물 수, 오늘 들어온 수 */
export async function getStats(): Promise<Stats> {
  if (IS_MOCK) {
    const today = localYmd();
    const live = MOCK_ITEMS.filter((it) => it.status === "보관중" || it.status === "현장에 있음");
    return { total: live.length, today: MOCK_ITEMS.filter((it) => it.fdYmd === today).length };
  }
  return cachedGet<Stats>("/stats");
}

export async function getItem(atcId: string, fdSn: string): Promise<FoundItemDetail | null> {
  if (IS_MOCK) return MOCK_ITEMS.find((it) => it.atcId === atcId && it.fdSn === fdSn) ?? null;
  return call<FoundItemDetail>(`/items/detail?atcId=${encodeURIComponent(atcId)}&fdSn=${encodeURIComponent(fdSn)}`);
}

export async function sendChat(req: ChatRequest): Promise<ChatReply> {
  if (IS_MOCK) return mockChat(req);
  // 사진은 uri 가 아니라 base64 로 보낸다 (서버가 S3 에 저장하고 Bedrock 으로 분석)
  const image = req.image?.base64 ? { name: req.image.name, base64: req.image.base64, thumb: req.image.thumb } : undefined;
  return call<ChatReply>("/chat", { method: "POST", body: JSON.stringify({ ...req, image }) });
}

/* ───── 로그인 · 마이페이지 (서버 모드에서만 부름. 목업은 store.ts 가 처리) ───── */
export const apiLogin = (loginId: string, password: string) =>
  call<{ token: string; user: User }>("/auth/login", { method: "POST", body: JSON.stringify({ loginId, password }) });
export const apiSignup = (f: SignupForm) => call<{ token: string; user: User }>("/auth/signup", { method: "POST", body: JSON.stringify(f) });
/** 중복 확인: { loginId } 또는 { nickname } */
export const apiCheck = (q: { loginId: string } | { nickname: string }) =>
  call<{ available: boolean; message: string }>("/auth/check", { method: "POST", body: JSON.stringify(q) });
/** 찾기 1단계: 닉네임(아이디 찾기) 또는 아이디(비밀번호 찾기) → 가입 때 고른 질문 */
/** 이메일 인증번호 (AWS SES): purpose = signup(가입) / find(아이디·비밀번호 찾기) / link(예전 계정에 메일 등록) */
export type EmailPurpose = "signup" | "find" | "link";
export const apiEmailSend = (email: string, purpose: EmailPurpose) =>
  call<{ ok: boolean; message: string }>("/auth/email/send", { method: "POST", body: JSON.stringify({ email, purpose }) });
export const apiEmailVerify = (email: string, purpose: EmailPurpose, code: string) =>
  call<{ ok: boolean; email: string; emailToken: string; loginId?: string }>("/auth/email/verify", { method: "POST", body: JSON.stringify({ email, purpose, code }) });
export const apiChangePassword = (b: { current: string; password: string; password2: string }) =>
  call<{ ok: boolean }>("/auth/change-password", { method: "POST", body: JSON.stringify(b) });
export const apiLinkEmail = (emailToken: string) => call<{ ok: boolean; email: string }>("/auth/email/link", { method: "POST", body: JSON.stringify({ emailToken }) });
export const apiMailNotify = (on: boolean) => call<{ ok: boolean; mailNotify: boolean }>("/auth/email/notify", { method: "POST", body: JSON.stringify({ on }) });
export const apiResetPassword = (b: { emailToken: string; password: string; password2: string }) =>
  call<{ ok: boolean }>("/auth/reset-password", { method: "POST", body: JSON.stringify(b) });
export const apiMe = () => call<MyData>("/me");
export const apiReadNotices = () => call<{ ok: boolean }>("/me/notices/read", { method: "POST", body: "{}" });
/** 알림 지우기: "all" 전부, 아니면 고른 id 들 (내 알림만) */
export const apiDeleteNotices = (ids: string[] | "all") =>
  call<{ ok: boolean }>("/me/notices/read", { method: "POST", body: JSON.stringify({ delete: ids }) });
/** 사용자 제보 물건: 아직 여기 있어요(here) / 현장에 없어요(gone) / 다른 곳으로 옮겼어요(moved: place + 좌표) */
export const apiReportItem = (id: string, kind: "here" | "gone" | "mine" | "moved", extra?: { place?: string; lat?: number; lng?: number; acc?: number }) =>
  call<{ ok: boolean; message: string; status?: string }>("/items/report", { method: "POST", body: JSON.stringify({ id, kind, ...extra }) });
/** [제 물건이에요] → AI 본인 확인. 1차 {id, answer}, AI 가 질문하면 2차 {ticket, answer2} */
export const apiClaim = (b: { id: string; answer: string } | { ticket: string; answer2: string } | { id: string; picked?: boolean }) =>
  call<ClaimResult>("/items/claim", { method: "POST", body: JSON.stringify(b) });
export const API_BASE = API;
/** 통계 (누구나) */
export const apiInsights = (days = 30) => call<Insights>(`/stats/insights?days=${days}`);
/** 웹 푸시: 이 브라우저 구독 저장 / 시험 알림 */
export const apiPushSubscribe = (subscription: unknown) =>
  call<{ ok: boolean }>("/me/push-subscription", { method: "POST", body: JSON.stringify({ subscription }) });
export const apiPushTest = () => call<{ sent: number }>("/me/push-test", { method: "POST", body: "{}" });
export const apiAdminStats = () => call<AdminStats>("/admin/stats");
/** 확인 요청 뒤 단계: 주운 사람 확인(finder) · 전달 완료(handover) · 찾았어요(received) · 취소(cancel) */
export const apiClaimAction = (b: { claimId: string; action: "finder" | "handover" | "received" | "cancel"; ok?: boolean }) =>
  call<{ ok: boolean; message: string }>("/items/claim", { method: "POST", body: JSON.stringify(b) });
/** 신고 */
export type ReportReason = "fake" | "taken" | "wrong_place" | "other";
export const apiReportAbuse = (id: string, reason: ReportReason, detail: string) =>
  call<{ ok: boolean; message: string }>("/items/report", { method: "POST", body: JSON.stringify({ id, kind: "abuse", reason, detail }) });
/** 운영자 */
const post = <T,>(path: string, b: unknown) => call<T>(path, { method: "POST", body: JSON.stringify(b) });
const qs = (o: Record<string, string | number | undefined>) =>
  Object.entries(o).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join("&");
export const admin = {
  claimAction: (id: string, action: "approve" | "reject" | "complete" | "reopen" | "unlock") => post<{ ok: boolean; logId: number }>("/admin/claims/action", { id, action }),
  items: (o: { q?: string; status?: string; source?: string; page?: number }) => call<{ items: AdminItemRow[]; hasMore: boolean }>(`/admin/items?${qs(o)}`),
  itemAction: (id: string, action: "hide" | "unhide" | "delete" | "restore") => post<{ ok: boolean; logId: number }>("/admin/items/action", { id, action }),
  reports: (status = "접수") => call<{ reports: AdminReport[] }>(`/admin/reports?${qs({ status })}`),
  reportAction: (id: string, action: "resolve" | "dismiss" | "reopen", hideItem = false) => post<{ ok: boolean; logId: number }>("/admin/reports/action", { id, action, hideItem }),
  users: (q = "") => call<{ users: AdminUser[] }>(`/admin/users?${qs({ q })}`),
  userAction: (id: string, action: "ban" | "unban" | "make_admin" | "remove_admin" | "unlock_claims", reason?: string) => post<{ ok: boolean; logId: number }>("/admin/users/action", { id, action, reason }),
  log: (page = 1) => call<{ log: AdminLog[]; hasMore: boolean }>(`/admin/log?${qs({ page })}`),
  undo: (id: number) => post<{ ok: boolean; logId: number }>("/admin/log/undo", { id }),
  sync: () => post<{ ok: boolean; message: string }>("/admin/sync", {}),
  popup: () => call<{ popup: AdminPopup }>("/admin/popup"),
  savePopup: (b: { active: boolean; title: string; body: string; linkLabel: string; linkPath: string; startsAt: string; endsAt: string }) =>
    post<{ ok: boolean; logId: number; popup: AdminPopup; message: string }>("/admin/popup", b),
};
/** 운영자 페이지 */
export const apiAdminClaims = () => call<{ waiting: Claim[]; done: Claim[] }>("/admin/claims");
export const apiLostFound = (id: string) => call<{ ok: boolean }>("/lost/found", { method: "POST", body: JSON.stringify({ id }) });
