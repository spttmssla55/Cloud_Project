/**
 * 앱 안에서 기억하는 값: 로그인한 사용자, 내가 등록한 습득물, 잃어버린 물건, 알림.
 *
 * 서버 모드(EXPO_PUBLIC_API_URL 있음): 값은 DB 에 있고, refreshMe() 가 GET /me 로 가져와서 화면에 보여 준다.
 * 목업 모드: 앱을 끄면 사라지는 메모리 저장 (mock-chat.ts 가 addFoundItem / addLost 를 부른다).
 */
import { useSyncExternalStore } from "react";
import { apiDeleteNotices, apiLogin, apiSignup, apiLostFound, apiMe, apiReadNotices, clearApiCache, IS_MOCK, setToken } from "./api";
import { MOCK_ITEMS } from "./mock-data";
import { loadSession, saveSession } from "./session";
import { save as saveStored } from "./storage";
import { notify } from "./dialog";
import type { FoundItem, LostItem, Notice, SignupForm, User, MyClaimRow } from "./types";

interface AppState {
  user: User | null;
  myItems: FoundItem[]; // 내가 등록한 습득물
  lost: LostItem[]; // 내가 잃어버린 물건 (matches 포함)
  notices: Notice[];
  version: number; // 습득물이 바뀔 때마다 +1 (홈 숫자·목록 새로 고침용)
  meError: string; // 마이페이지를 못 불러왔을 때 이유 (조용히 넘기지 않고 화면에 보여 준다)
  claims: MyClaimRow[]; // 내가 [제 물건이에요]를 누른 기록
}

let state: AppState = { user: null, myItems: [], lost: [], notices: [], claims: [], version: 0, meError: "" };
const listeners = new Set<() => void>();

function set(patch: Partial<AppState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function useApp<T>(pick: (s: AppState) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => pick(state),
    () => pick(state),
  );
}
export const getApp = () => state;

/* ───── 로그인 · 회원가입 ───── */
/** AI봇 대화 저장 이름. 로그인·로그아웃하면 지움 → 다른 계정에 이전 대화가 남지 않음 */
export const CHAT_SAVE_KEY = "chat:v1";

async function signedIn(token: string, user: User) {
  setToken(token);
  await saveStored(CHAT_SAVE_KEY, null); // 새로 로그인 → 챗봇 처음부터
  meAt = 0; // 다른 계정이면 바로 새로 받게
  clearApiCache();
  set({ user });
  await saveSession({ token, user }); // 앱을 다시 켜도 로그인 유지
  await refreshMe();
}

export async function login(loginId: string, password: string) {
  if (IS_MOCK) {
    set({ user: { id: `u-${loginId}`, name: loginId, loginId } });
    return;
  }
  const r = await apiLogin(loginId.trim(), password);
  await signedIn(r.token, r.user);
}

export async function signup(f: SignupForm) {
  if (IS_MOCK) {
    set({ user: { id: `u-${f.loginId}`, name: f.nickname, loginId: f.loginId } });
    return;
  }
  const r = await apiSignup({ ...f, nickname: f.nickname.trim(), loginId: f.loginId.trim().toLowerCase() });
  await signedIn(r.token, r.user);
}

export function logout() {
  setToken(null);
  saveSession(null);
  saveStored(CHAT_SAVE_KEY, null); // 로그아웃 → 챗봇 처음부터
  meAt = 0;
  clearApiCache();
  set({ user: null, myItems: [], lost: [], notices: [], claims: [] });
}

/** 앱을 켤 때 한 번: 저장해 둔 로그인이 있으면 이어서 (토큰이 만료됐으면 refreshMe 가 로그아웃) */
export async function restoreSession() {
  if (IS_MOCK || state.user) return;
  const s = await loadSession();
  if (!s) return;
  setToken(s.token);
  set({ user: s.user });
  await refreshMe();
}

/** 서버에서 마이페이지 데이터 새로 가져오기 (챗봇 등록 뒤, 화면에 들어올 때) */
/** 같은 순간에 여러 화면이 불러도 서버에는 한 번만 (앱을 켤 때·홈에 들어올 때 겹침) */
let meRun: Promise<void> | null = null;
let meAt = 0;
export function refreshMe(): Promise<void> {
  if (IS_MOCK || !state.user) return Promise.resolve();
  if (meRun) return meRun;
  if (Date.now() - meAt < 2000) return Promise.resolve(); // 방금 받았으면 그대로
  meRun = loadMe().finally(() => ((meRun = null), (meAt = Date.now())));
  return meRun;
}

async function loadMe() {
  try {
    const me = await apiMe();
    // 내 정보만 새로 받는다. version 은 올리지 않는다 (올리면 홈·목록이 같은 요청을 한 번 더 보냄)
    set({ user: me.user, myItems: me.myItems, lost: me.lost, notices: me.notices, claims: me.claims ?? [], meError: "" });
  } catch (e) {
    const msg = String((e as Error).message);
    if (msg.includes("로그인이 필요")) return logout(); // 토큰이 만료(30일)·위조 → 다시 로그인
    if (msg.includes("정지된 계정")) {
      logout(); // 정지된 회원 → 바로 로그아웃
      return notify("이용이 정지된 계정이에요", "문의는 운영자에게 해 주세요.");
    }
    set({ meError: msg }); // 그 밖의 에러는 마이페이지에 보여 준다
  }
}

export async function markLostFound(id: string) {
  if (!IS_MOCK) {
    await apiLostFound(id);
    return refreshMe();
  }
  set({ lost: state.lost.map((l) => (l.id === id ? { ...l, status: "찾음" } : l)) });
}

export async function readAllNotices() {
  if (!IS_MOCK) {
    await apiReadNotices().catch(() => {});
    return refreshMe();
  }
  set({ notices: state.notices.map((n) => ({ ...n, read: true })) });
}

/** 알림 지우기 (화면에서 바로 빼고, 서버에도 지움) */
export async function deleteNotices(ids: string[] | "all") {
  set({ notices: ids === "all" ? [] : state.notices.filter((n) => !ids.includes(n.id)) });
  if (!IS_MOCK) await apiDeleteNotices(ids).catch(() => refreshMe());
}

/* ───── 아래는 목업 모드 전용 (실제로는 서버의 chat.py · matching.py 가 한다) ───── */

/** 습득물 등록 → 잃어버린 물건과 비교해서 알림 */
/** 습득물이 새로 생기거나 바뀌었을 때: 저장해 둔 목록을 비우고 홈·목록이 다시 불러오게 */
export function itemsChanged() {
  clearApiCache();
  set({ version: state.version + 1 });
}

export function addFoundItem(item: FoundItem) {
  MOCK_ITEMS.unshift({
    ...item,
    sightings: [{ at: new Date().toISOString(), foundPlace: item.foundPlace ?? item.depPlace, currentPlace: item.currentPlace ?? item.depPlace, note: item.fdSbjt }],
  });
  const notices = [...state.notices];
  const lost = state.lost.map((l) => {
    if (l.status !== "찾는 중" || !isSimilar(l, item)) return l;
    notices.unshift({
      id: `n${Date.now()}${l.id}`,
      at: new Date().toISOString(),
      lostId: l.id,
      itemId: item.atcId,
      text: `잃어버린 ‘${l.color} ${l.kind}’과 비슷한 물건이 등록됐어요. 지금 위치: ${item.currentPlace ?? item.depPlace}`,
      read: false,
    });
    return { ...l, matchIds: [item.atcId, ...l.matchIds], matches: [item, ...(l.matches ?? [])] };
  });
  clearApiCache(); // 새 물건이 생겼으니 홈 숫자·목록은 저장해 둔 것 말고 새로
  set({ myItems: state.user ? [item, ...state.myItems] : state.myItems, lost, notices, version: state.version + 1 });
}

/** 같은 종류 + (색이 같거나 특징이 겹치면) 비슷하다고 본다. 서버는 이미지 임베딩 + 위치 거리까지 본다 */
export function isSimilar(l: Pick<LostItem, "category" | "color" | "features">, it: FoundItem): boolean {
  if (!it.prdtClNm.startsWith(l.category)) return false;
  const color = !!it.clrNm && !!l.color && (it.clrNm.includes(l.color) || l.color.includes(it.clrNm.split("(")[0]));
  const feature = l.features.some((f) => (it.features ?? []).some((g) => g.includes(f) || f.includes(g)) || it.fdSbjt.includes(f));
  return color || feature;
}

/** 잃어버린 물건 등록 */
export function addLost(l: Omit<LostItem, "id" | "createdAt" | "status" | "matchIds">, matchIds: string[]): LostItem {
  const item: LostItem = {
    ...l,
    id: `L${Date.now()}`,
    createdAt: new Date().toISOString(),
    status: "찾는 중",
    matchIds,
    matches: MOCK_ITEMS.filter((it) => matchIds.includes(it.atcId)),
  };
  set({ lost: [item, ...state.lost] });
  return item;
}
