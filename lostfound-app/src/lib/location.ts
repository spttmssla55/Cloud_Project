/**
 * 정확한 내 위치 (지도·챗봇 같이 씀)
 *   첫 값은 와이파이·기지국으로 대충 잡힌 위치일 때가 많다 (PC 는 몇 km 틀리기도 함)
 *   → GPS 를 가장 정확하게 켜고, 정해진 시간 동안 더 정확한 값이 오면 바꾼다. 충분히 정확해지면 바로 끝
 */
import * as Location from "expo-location";

export type Fix = { lat: number; lng: number; acc?: number };

/** 이 정도보다 오차가 크면 "정확하지 않음"으로 보고 장소 이름을 적어 달라고 한다 (m) */
export const TRUST_M = 300;

export async function preciseLocation(opts: { maxMs?: number; goodM?: number; onUpdate?: (f: Fix) => void } = {}): Promise<Fix | null> {
  const { maxMs = 8000, goodM = 50, onUpdate } = opts;
  const perm = await Location.requestForegroundPermissionsAsync();
  if (!perm.granted) throw new Error("denied");
  return new Promise((resolve) => {
    let best: Fix | null = null;
    let done = false;
    let sub: { remove: () => void } | null = null;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      sub?.remove();
      resolve(best);
    };
    const timer = setTimeout(finish, maxMs);
    Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 }, (pos) => {
      const acc = pos.coords.accuracy ?? undefined;
      if (!best || best.acc === undefined || (acc !== undefined && acc < best.acc)) {
        best = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc };
        onUpdate?.(best);
      }
      if ((acc ?? 9999) <= goodM) finish();
    })
      .then((s) => {
        sub = s;
        if (done) s.remove();
      })
      .catch(finish);
  });
}

/** 1234 → "약 1.2km", 80 → "약 80m" */
export const accText = (m: number) => (m >= 1000 ? `약 ${(m / 1000).toFixed(1)}km` : `약 ${Math.round(m)}m`);
