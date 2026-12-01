/**
 * 화면을 보고 있는 동안 자동 새로고침
 *   - 30초마다 (다른 사람이 새로 올린 물건·사라진 물건이 저절로 반영)
 *   - 다른 탭에 갔다가 돌아오면 바로 한 번
 *   - 화면을 안 보고 있으면(브라우저 탭 숨김) 쉬어서 서버를 괜히 부르지 않음
 */
import { useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";
import { Platform } from "react-native";

export function useAutoRefresh(fn: () => void, ms = 30000) {
  const ref = useRef(fn);
  ref.current = fn;
  useFocusEffect(
    useCallback(() => {
      const hidden = () => Platform.OS === "web" && typeof document !== "undefined" && document.visibilityState === "hidden";
      const t = setInterval(() => !hidden() && ref.current(), ms);
      const onVis = () => !hidden() && ref.current();
      if (Platform.OS === "web" && typeof document !== "undefined") document.addEventListener("visibilitychange", onVis);
      return () => {
        clearInterval(t);
        if (Platform.OS === "web" && typeof document !== "undefined") document.removeEventListener("visibilitychange", onVis);
      };
    }, [ms]),
  );
}
