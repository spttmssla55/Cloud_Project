/**
 * 새로고침 안 해도 새 데이터가 보이게
 *   - 화면을 보고 있는 동안 10초마다 서버에 '바뀐 게 있나?'만 아주 가볍게 물어봄 (GET /stats?ping)
 *   - 누가 물건을 올리거나, 주인을 찾거나, 위치를 옮기면 그 값이 바뀜 → 그때만 목록·지도·숫자를 다시 불러옴
 *   - 다른 탭에 갔다가 돌아오면 바로 한 번 물어봄
 *   - 브라우저 탭을 안 보고 있으면 쉬어서 서버를 괜히 부르지 않음
 *   여러 화면이 함께 써도 물어보는 건 하나 (화면마다 따로 묻지 않음)
 */
import { useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";
import { Platform } from "react-native";
import { clearApiCache, livePing } from "./api";

const POLL_MS = 10000;
const subs = new Set<() => void>();
let last = "";
let timer: ReturnType<typeof setInterval> | null = null;
let busy = false;

const isWeb = Platform.OS === "web" && typeof document !== "undefined";
const hidden = () => isWeb && document.visibilityState === "hidden";

async function poll() {
  if (busy || hidden() || !subs.size) return;
  busy = true;
  try {
    const v = (await livePing()).v;
    if (last && v !== last) {
      clearApiCache();
      subs.forEach((f) => f());
    }
    last = v;
  } catch {
    /* 인터넷이 잠깐 끊겨도 다음에 다시 */
  } finally {
    busy = false;
  }
}

const onVis = () => !hidden() && poll();

function start() {
  if (timer) return;
  timer = setInterval(poll, POLL_MS);
  if (isWeb) document.addEventListener("visibilitychange", onVis);
}
function stop() {
  if (subs.size || !timer) return;
  clearInterval(timer);
  timer = null;
  if (isWeb) document.removeEventListener("visibilitychange", onVis);
}

/** 이 화면을 보는 동안, 서버 데이터가 바뀌면 fn 을 부름
 *  everyMs: 바뀐 게 없어도 이 간격마다 한 번 더 (알림·확인 요청처럼 내 것만 바뀌는 화면용) */
export function useAutoRefresh(fn: () => void, everyMs?: number) {
  const ref = useRef(fn);
  ref.current = fn;
  useFocusEffect(
    useCallback(() => {
      const run = () => ref.current();
      subs.add(run);
      start();
      poll(); // 화면에 들어오자마자 한 번 (다른 탭에서 바뀐 것)
      const t = everyMs ? setInterval(() => !hidden() && run(), everyMs) : null;
      return () => {
        subs.delete(run);
        if (t) clearInterval(t);
        stop();
      };
    }, [everyMs]),
  );
}
