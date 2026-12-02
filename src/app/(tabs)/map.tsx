/**
 * 지도 탭: 내 주변 습득물을 지도에서 보기
 *   남색 핀 = 경찰서·기관 보관 / 주황 핀 = 사용자 제보 (숫자 = 그 자리의 물건 수) / 초록 점 = 내 위치(옅은 원 = 오차 범위)
 *   핀을 누르면 최근 물건 5개 + [전체 보기] + [길찾기(카카오맵)]
 *   좌표는 서버가 보관 장소 이름으로 찾아 둔 것 (collector 가 조금씩 채움 → 처음엔 핀이 적을 수 있음)
 */
import * as Location from "expo-location";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import LeafletMap, { type MapMessage } from "@/components/LeafletMap";
import { Chip } from "@/components/ui";
import { API_BASE, IS_MOCK } from "@/lib/api";
import { notify } from "@/lib/dialog";
import { browseHtml } from "@/lib/mapHtml";
import { C, F } from "@/lib/theme";

const DAYS = [3, 7, 14, 30];
const SEOUL = { lat: 37.5665, lng: 126.978 };

export default function MapScreen() {
  const [days, setDays] = useState(14);
  const [center, setCenter] = useState(SEOUL);
  const [me, setMe] = useState<{ lat: number; lng: number; acc?: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [pick, setPick] = useState(false); // 지도에서 직접 내 위치 고르기
  const stopWatch = useRef<(() => void) | null>(null);
  useEffect(() => () => stopWatch.current?.(), []);

  // 설정이 바뀌면 지도 HTML 을 새로 만든다 (그 안에서 API 를 직접 부름)
  const html = useMemo(() => browseHtml({ api: API_BASE, center, zoom: me ? (me.acc && me.acc > 300 ? 14 : 16) : 13, days, me, pick }), [center, days, me, pick]);

  /** 내 위치: GPS 를 가장 정확하게 켜고, 몇 초 동안 더 정확한 값이 오면 계속 바꾼다
   *  (첫 값은 와이파이·기지국으로 대충 잡힌 위치일 때가 많음 → 30m 안쪽이 되거나 10초가 지나면 멈춤) */
  async function locate() {
    stopWatch.current?.();
    setPick(false);
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        setLocating(false);
        return notify("위치 권한이 필요해요", "브라우저나 휴대폰 설정에서 이 사이트(앱)의 위치 권한을 켜 주세요.");
      }
      let best: { lat: number; lng: number; acc?: number } | null = null;
      const use = (pos: Location.LocationObject) => {
        const acc = pos.coords.accuracy ?? undefined;
        // 더 부정확한 값은 버리고, 조금 나아진 정도(30% 미만)면 지도를 다시 그리지 않음 (깜빡임·호출 줄이기)
        if (best && best.acc !== undefined && acc !== undefined && acc > best.acc * 0.7) return;
        best = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc };
        setMe(best);
        setCenter({ lat: best.lat, lng: best.lng });
      };
      const sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
        (pos) => {
          use(pos);
          if ((pos.coords.accuracy ?? 999) <= 30) finish();
        },
      );
      const timer = setTimeout(() => finish(), 10000);
      let done = false;
      function finish() {
        if (done) return;
        done = true;
        clearTimeout(timer);
        sub.remove();
        stopWatch.current = null;
        setLocating(false);
        const b = best as { acc?: number } | null;
        if (!b) notify("위치를 찾지 못했어요", "잠시 후 다시 누르거나, '지도에서 고르기'로 직접 정해 주세요.");
      }
      stopWatch.current = finish;
    } catch {
      setLocating(false);
      notify("위치를 찾지 못했어요", "잠시 후 다시 누르거나, '지도에서 고르기'로 직접 정해 주세요.");
    }
  }

  const onMessage = useCallback((m: MapMessage) => {
    if (m.type === "pick") {
      setMe({ lat: m.lat, lng: m.lng });
      setCenter({ lat: m.lat, lng: m.lng });
      setPick(false);
      return;
    }
    if (m.type === "open") router.push({ pathname: "/item/[id]", params: { id: m.atcId, sn: "1" } });
    if (m.type === "list") router.push({ pathname: "/items", params: { keyword: m.keyword, days: String(days), t: String(Date.now()) } });
  }, [days]);

  if (IS_MOCK) {
    return (
      <View style={st.center}>
        <Text style={st.empty}>서버(EXPO_PUBLIC_API_URL)를 연결하면 지도가 보여요.</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={st.bar} contentContainerStyle={st.barIn}>
        <Chip label={locating ? "위치 찾는 중…" : "내 위치"} on={!!me && !pick} onPress={locate} disabled={locating} />
        <Chip label="지도에서 고르기" on={pick} onPress={() => (stopWatch.current?.(), setPick(!pick))} />
        {DAYS.map((d) => (
          <Chip key={d} label={`최근 ${d}일`} on={days === d} onPress={() => setDays(d)} />
        ))}
      </ScrollView>
      {pick ? (
        <View style={[st.legend, st.pickBar]}>
          <Text style={st.pickText}>내가 있는 곳을 지도에서 눌러 주세요</Text>
        </View>
      ) : me?.acc && me.acc > 100 ? (
        <View style={[st.legend, st.warnBar]}>
          <Text style={st.warnText}>
            위치 오차가 약 {me.acc >= 1000 ? `${(me.acc / 1000).toFixed(1)}km` : `${Math.round(me.acc)}m`}예요. {locating ? "더 정확한 위치를 찾는 중…" : "PC는 와이파이로 대략만 잡혀요. 휴대폰으로 열거나 '지도에서 고르기'를 써 주세요."}
          </Text>
        </View>
      ) : (
        <View style={st.legend}>
          <Text style={st.legendText}><Text style={{ color: C.deep }}>●</Text> 경찰서·기관 보관   <Text style={{ color: C.brand }}>●</Text> 사용자 제보   <Text style={{ color: C.ok }}>●</Text> 내 위치   숫자 = 물건 수</Text>
        </View>
      )}
      <LeafletMap key={html.length + String(center.lat) + days} html={html} onMessage={onMessage} />
    </View>
  );
}

const st = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: C.bg },
  empty: { fontSize: F.md, color: C.sub, textAlign: "center" },
  bar: { flexGrow: 0, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.line },
  barIn: { gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  legend: { paddingHorizontal: 14, paddingVertical: 6, backgroundColor: C.card },
  legendText: { fontSize: F.xs, color: C.sub },
  pickBar: { backgroundColor: C.deep },
  pickText: { fontSize: F.sm, color: "#fff", fontWeight: "800" },
  warnBar: { backgroundColor: C.reportSoft },
  warnText: { fontSize: F.xs, color: C.report, fontWeight: "700", lineHeight: 18 },
});
