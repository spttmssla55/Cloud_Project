/**
 * 상세 화면: 맨 위에 "지금 어디 있는지"를 가장 크게
 *   + 보관 기한 D-day (경찰서 물건) · 전화·길찾기·운영 시간
 *   + 지도: 처음 발견한 곳 → 옮긴 곳 → 지금 있는 곳 (이동 경로)
 *   + [제 물건이에요] → AI 본인 확인 (운영자 없이 자동)
 */
import { accText, preciseLocation, TRUST_M } from "@/lib/location";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import LeafletMap from "@/components/LeafletMap";
import { ClaimBox, FinderBox, LockedNote, ReportBox } from "@/components/OwnerFlow";
import { Button, DeadlineLine, SourceBadge, StatusBadge, Thumb } from "@/components/ui";
import { apiReportItem, getItem, IS_MOCK } from "@/lib/api";
import { ddayText, deadlineOf, directionsUrl, OFFICE_HOURS, relDate, tagNo, timeText, urgency } from "@/lib/format";
import { pathHtml } from "@/lib/mapHtml";
import { itemsChanged, useApp } from "@/lib/store";
import { useAutoRefresh } from "@/lib/autoRefresh";
import { C, F, MONO } from "@/lib/theme";
import { centered, useWide } from "@/lib/layout";
import type { FoundItemDetail } from "@/lib/types";
import { notify } from "@/lib/dialog";

export default function ItemScreen() {
  const { id, sn } = useLocalSearchParams<{ id: string; sn?: string }>();
  const [item, setItem] = useState<FoundItemDetail | null | undefined>(undefined);
  const [sending, setSending] = useState(false);
  // [옮겼어요] 입력 칸
  const [panel, setPanel] = useState<"" | "move">("");
  const [movePlace, setMovePlace] = useState("");

  const load = () =>
    getItem(String(id), String(sn ?? "1"))
      .then((it) => {
        // 주운 분이 경찰서에 맡겨서 경찰서 물건으로 합쳐진 경우 → 그 물건 화면으로 (알림 링크가 안 깨지게)
        if (it?.movedTo) {
          notify("경찰서에 맡겨진 물건이에요", "같은 물건이 경찰서에 등록돼서, 경찰서 물건 화면으로 옮겨 드릴게요.");
          router.replace({ pathname: "/item/[id]", params: { id: it.movedTo, sn: "1" } });
          return;
        }
        setItem(it);
      })
      .catch(() => setItem(null));
  // 로그인 정보가 늦게 복원돼도(링크로 바로 들어온 경우) 다시 불러서 '올린 사람/주인' 화면이 맞게 보이도록
  const userId = useApp((s) => s.user?.id);
  const wide = useWide();
  useEffect(() => {
    load();
  }, [id, sn, userId]); // eslint-disable-line react-hooks/exhaustive-deps
  // 보고 있는 동안 상태가 바뀌면(주인 확인·위치 이동·찾음) 저절로 새로
  useAutoRefresh(load);

  const path = item?.path ?? [];
  const mapHtml = useMemo(() => (path.length ? pathHtml({ points: path, name: item?.fdPrdtNm ?? "" }) : ""), [item]); // eslint-disable-line react-hooks/exhaustive-deps

  if (item === undefined) return <ActivityIndicator style={{ marginTop: 40 }} color={C.brand} />;
  if (item === null) return <Text style={st.missing}>이 습득물을 찾을 수 없어요.</Text>;

  const isUser = item.source === "user";
  const deadline = deadlineOf(item);
  const now = path.find((p) => p.kind === "now");
  const placeName = isUser ? item.currentPlace ?? item.depPlace : item.depPlace;
  const goUrl = now ? directionsUrl(placeName, now.lat, now.lng) : `https://map.kakao.com/link/search/${encodeURIComponent(placeName)}`;

  // 사용자 제보 물건의 버튼 → 서버에 기록하고 결과를 알려 준다
  async function report(kind: "here" | "gone" | "moved", extra?: { place?: string; lat?: number; lng?: number }) {
    if (IS_MOCK) return notify("예시 모드", "서버(EXPO_PUBLIC_API_URL)를 연결하면 실제로 기록돼요.");
    setSending(true);
    try {
      const r = await apiReportItem(item!.atcId, kind, extra);
      notify("알려 주셔서 고마워요", r.message);
      setPanel("");
      setMovePlace("");
      load(); // 상태·이동 기록·지도 새로 고침
      itemsChanged(); // 목록에 보이는 상태도 새로
    } catch (e) {
      notify("보내지 못했어요", (e as Error).message);
    } finally {
      setSending(false);
    }
  }

  /** 옮겼어요: 적은 장소 + (허락하면) 지금 휴대폰 위치 = 옮긴 곳 좌표 */
  async function reportMove(useHere: boolean) {
    const place = movePlace.trim();
    if (place.length < 2) return notify("옮긴 장소를 적어 주세요", "예: 학생회관 1층 경비실");
    let coords: { lat: number; lng: number; acc?: number } | undefined;
    if (useHere) {
      try {
        const f = await preciseLocation({ maxMs: 8000, goodM: 50 });
        // 부정확한 위치(PC 와이파이 등)는 버리고 장소 이름으로만 기록 → 엉뚱한 곳에 핀이 찍히지 않게
        if (f && (f.acc ?? 0) <= TRUST_M) coords = { lat: f.lat, lng: f.lng, acc: f.acc };
        else if (f) notify("위치가 정확하지 않아요", `오차 ${accText(f.acc ?? 0)}라서 적어 주신 장소 이름으로만 기록할게요.`);
      } catch {
        /* 위치 없이도 기록 (서버가 장소 이름으로 찾아봄) */
      }
    }
    report("moved", { place, ...coords });
  }

  const summary = (
    <>

      <View style={st.head}>
        <Text style={st.h1}>{item.fdPrdtNm}</Text>
        <Text style={[st.no, MONO]}>{tagNo(item.atcId)}</Text>
      </View>
      <View style={st.badges}>
        <SourceBadge source={item.source} />
        <StatusBadge status={item.status} />
        <View style={st.catPill}>
          <Text style={st.catText}>{item.prdtClNm}</Text>
        </View>
      </View>
      {/* 보관 기한이 30일 안으로 남았으면 제목 바로 아래에 크게 */}
      {urgency(item) && <DeadlineLine urg={urgency(item)!} />}

    </>
  );
  const details = (
    <>
      {/* 가장 중요한 정보 (사용자 제보는 주인 확인 전엔 대략 위치만) */}
      {isUser && !item.canSeeLocation ? <LockedNote item={item} /> : <View style={st.where}>
        <Text style={st.labelInv}>{isUser ? "지금 물건이 있는 곳" : "보관 장소"}</Text>
        <Text style={st.whereText}>{isUser ? item.currentPlace : item.depPlace}</Text>
        {!isUser && <Text style={st.hours}>{OFFICE_HOURS}</Text>}
        <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
          {!isUser && (
            // 보관 기관 번호가 아직 없으면 경찰 민원콜센터(182, 유실물 문의 가능)로
            <Button title={item.tel ? "전화하기" : "182 전화 문의"} style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${item.tel || "182"}`)} />
          )}
          <Button title="길찾기" kind="line" style={[{ flex: 1, borderColor: "#fff" }]} textColor="#fff" onPress={() => Linking.openURL(goUrl)} />
        </View>
        {!isUser && <Text style={[st.hours, MONO]}>{item.tel || "보관 기관 번호가 아직 없어요 · 182 경찰 민원콜센터에서 유실물 문의를 받아요"}</Text>}
      </View>}

      {/* 주인 찾기는 위치 바로 아래 (가장 먼저 할 일): 올린 사람에게는 들어온 요청, 그 밖의 사람에게는 [제 물건이에요] */}
      {isUser && <FinderBox item={item} reload={load} />}
      {isUser && !item.isReporter && <ClaimBox item={item} reload={load} />}

      {/* 보관 기한 (경찰서·기관 물건) */}
      {deadline && item.status === "보관중" && (
        <View style={[st.dday, deadline.left <= 7 && st.ddayHot, deadline.left < 0 && st.ddayOver]}>
          <Text style={[st.ddayBig, deadline.left <= 7 && { color: C.danger }]}>{ddayText(deadline.left)}</Text>
          <View style={{ flex: 1 }}>
            <Text style={st.ddayTitle}>
              {deadline.left < 0 ? "보관 기한이 지났어요" : `보관 기한 ${deadline.date}까지 (약)`}
            </Text>
            <Text style={st.ddayText}>
              경찰서에 맡겨진 물건은 공고 후 6개월이 지나면 주인이 찾아갈 수 없어요. 습득일 기준으로 계산한 날짜라 실제 기한은 며칠 더 늦을 수 있어요.
            </Text>
          </View>
        </View>
      )}

      {/* 지도: 위치 / 이동 경로 */}
      {mapHtml ? (
        <View style={{ marginTop: 14 }}>
          <Text style={st.mapTitle}>{path.length > 1 ? "이동 경로" : "위치"}</Text>
          {path.length > 1 && (
            <Text style={st.hint}>
              {path.map((p, i) => `${i + 1}. ${p.kind === "found" ? "처음 발견" : p.kind === "now" ? "지금 여기" : "옮김"}`).join("  →  ")}
            </Text>
          )}
          <LeafletMap html={mapHtml} style={st.map} />
        </View>
      ) : null}

      <View style={st.table}>
        <Row k={isUser ? "발견한 곳" : "습득 장소"} v={isUser ? item.foundPlace : item.fdPlace} />
        <Row k="습득일" v={`${item.fdYmd} (${relDate(item.fdYmd)})${item.fdHor ? ` · ${item.fdHor}시쯤` : ""}`} />
        <Row k="색상" v={item.clrNm} />
        <Row k="특징" v={item.features?.join(", ")} />
        {!isUser && <Row k="보관 기관" v={[item.orgNm, item.fndKeepOrgnSeNm && `(${item.fndKeepOrgnSeNm})`].filter(Boolean).join(" ")} />}
      </View>

      {item.uniq ? (
        <View style={st.note}>
          <Text style={st.label}>안내</Text>
          <Text style={st.noteText}>{item.uniq}</Text>
        </View>
      ) : null}

      {isUser && item.status === "주인 찾음" && !item.myClaim && (
        <View style={st.note}>
          <Text style={st.noteText}>주인을 찾은 물건이에요.</Text>
        </View>
      )}

      {/* 위치를 아는 사람만: 아직 있어요 / 없어요 / (올린 사람) 옮겼어요 */}
      {isUser && item.canSeeLocation && item.status !== "주인 찾음" && (
        <View style={{ gap: 8, marginTop: 18 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button title="아직 여기 있어요" kind="line" style={{ flex: 1 }} disabled={sending} onPress={() => report("here")} />
            <Button title="현장에 없어요" kind="line" style={{ flex: 1 }} disabled={sending} onPress={() => report("gone")} />
          </View>
          {item.isReporter && (
            <Button title="다른 곳으로 옮겼어요" kind="line" disabled={sending} onPress={() => setPanel(panel === "move" ? "" : "move")} />
          )}
          {panel === "move" && (
            <View style={st.panel}>
              <Text style={st.panelTitle}>어디로 옮기셨어요?</Text>
              <TextInput value={movePlace} onChangeText={setMovePlace} placeholder="예: 학생회관 1층 경비실" placeholderTextColor={C.faint} style={[st.input, { minHeight: 48 }]} maxLength={60} />
              <Button title="지금 내 위치로 기록 (옮긴 곳에 있을 때)" disabled={sending} onPress={() => reportMove(true)} />
              <Button title="작성한 장소로 기록" kind="line" disabled={sending} onPress={() => reportMove(false)} />
            </View>
          )}
        </View>
      )}

      {/* 사용자 제보: 이동 기록 (지우지 않고 쌓임) */}
      {isUser && item.canSeeLocation && item.sightings?.length ? (
        <View style={{ marginTop: 32 }}>
          <Text style={st.h2}>이동 기록</Text>
          <Text style={st.hint}>같은 물건이라고 확인된 제보가 시간 순서로 쌓여요. 예전 기록은 지워지지 않아요.</Text>
          {item.sightings.map((s, i) => {
            const last = i === item.sightings!.length - 1;
            return (
              <View key={s.at} style={st.step}>
                <View style={st.rail}>
                  <View style={[st.dot, last && { backgroundColor: C.brand }]} />
                  {!last && <View style={st.line} />}
                </View>
                <View style={{ flex: 1, paddingBottom: 20 }}>
                  <Text style={st.time}>
                    {timeText(s.at)}
                    {last ? <Text style={{ color: C.brand }}>  · 최신</Text> : null}
                  </Text>
                  <Text style={st.stepText}>
                    <Text style={{ fontWeight: "700" }}>{s.foundPlace}</Text>에서 발견
                    {s.currentPlace !== s.foundPlace ? (
                      <Text>
                        {" → "}
                        <Text style={{ fontWeight: "700" }}>{s.currentPlace}</Text>(으)로 옮김
                      </Text>
                    ) : null}
                  </Text>
                  {!!s.note && <Text style={st.quote}>“{s.note}”</Text>}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
      <ReportBox item={item} />
    </>
  );

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={[{ padding: wide ? 32 : 16, paddingBottom: 40 }, centered(1120)]}>
      {wide ? (
        // PC 웹: 왼쪽에 사진·이름, 오른쪽에 위치·주인 찾기·정보
        <View style={{ flexDirection: "row", gap: 36, alignItems: "flex-start" }}>
          <View style={{ width: 420 }}>
            <View style={{ borderRadius: 16, overflow: "hidden", borderWidth: 1, borderColor: C.line }}>
              <Thumb item={item} size="full" />
            </View>
            {summary}
          </View>
          <View style={{ flex: 1, minWidth: 0, marginTop: -16 }}>{details}</View>
        </View>
      ) : (
        <>
          <View style={{ marginHorizontal: -16, marginTop: -16 }}>
            <Thumb item={item} size="full" />
          </View>
          {summary}
          {details}
        </>
      )}
    </ScrollView>
  );
}

function Row({ k, v }: { k: string; v?: string }) {
  if (!v) return null;
  return (
    <View style={st.row}>
      <Text style={st.rowK}>{k}</Text>
      <Text style={st.rowV}>{v}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  missing: { textAlign: "center", marginTop: 40, fontSize: F.md, color: C.ink2 },
  head: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 10, marginTop: 18 },
  no: { fontSize: 12, color: C.sub, letterSpacing: 1, paddingBottom: 6 },
  badges: { flexDirection: "row", gap: 6, marginTop: 8, flexWrap: "wrap" },
  catPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: C.paper2 },
  catText: { fontSize: F.xs, fontWeight: "700", color: C.ink2 },
  h1: { flex: 1, fontSize: F.xxl, fontWeight: "900", color: C.ink, letterSpacing: -0.6 },
  sub: { fontSize: F.md, color: C.sub, marginTop: 2 },
  where: { marginTop: 16, padding: 18, borderRadius: 16, backgroundColor: C.deep },
  label: { fontSize: F.sm, color: C.sub, fontWeight: "700" },
  labelInv: { fontSize: F.sm, color: "rgba(255,255,255,0.65)", fontWeight: "700" },
  whereText: { fontSize: F.xl, fontWeight: "900", color: "#fff", marginTop: 4, lineHeight: 30 },
  table: { marginTop: 14, backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, overflow: "hidden" },
  row: { flexDirection: "row", gap: 14, paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.line },
  rowK: { width: 76, fontSize: F.sm, color: C.sub, fontWeight: "600", paddingTop: 2 },
  rowV: { flex: 1, fontSize: F.md, color: C.ink, lineHeight: 24 },
  note: { marginTop: 14, padding: 16, backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.line, gap: 4 },
  noteText: { fontSize: F.sm, color: C.ink2, lineHeight: 22 },
  h2: { fontSize: F.xl, fontWeight: "800", color: C.ink },
  hint: { fontSize: F.sm, color: C.sub, marginTop: 4, marginBottom: 16, lineHeight: 21 },
  step: { flexDirection: "row", gap: 12 },
  rail: { width: 16, alignItems: "center" },
  dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: C.faint, marginTop: 4 },
  line: { flex: 1, width: 2, backgroundColor: C.line, marginTop: 2 },
  time: { fontSize: F.sm, color: C.sub, fontWeight: "700" },
  stepText: { fontSize: F.md, color: C.ink, marginTop: 2, lineHeight: 24 },
  quote: { fontSize: F.sm, color: C.sub, marginTop: 4 },
  hours: { fontSize: F.xs, color: "rgba(255,255,255,0.7)", marginTop: 8 },
  dday: { flexDirection: "row", gap: 14, alignItems: "center", marginTop: 14, padding: 16, borderRadius: 18, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  ddayHot: { borderColor: C.danger, backgroundColor: C.dangerSoft },
  ddayOver: { opacity: 0.7 },
  ddayBig: { fontSize: F.xxl, fontWeight: "900", color: C.brandDark, minWidth: 74, textAlign: "center" },
  ddayTitle: { fontSize: F.md, fontWeight: "800", color: C.ink },
  ddayText: { fontSize: F.xs, color: C.sub, marginTop: 2, lineHeight: 18 },
  mapTitle: { fontSize: F.lg, fontWeight: "800", color: C.ink, marginBottom: 4 },
  map: { height: 280, borderRadius: 18, borderWidth: 1, borderColor: C.line, marginTop: 6 },
  panel: { gap: 10, padding: 16, borderRadius: 16, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.deep },
  panelTitle: { fontSize: F.md, fontWeight: "800", color: C.ink },
  question: { fontSize: F.lg, fontWeight: "700", color: C.ink, lineHeight: 26 },
  example: { fontSize: F.xs, color: C.sub, lineHeight: 18 },
  input: { minHeight: 80, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, fontSize: F.md, color: C.ink, textAlignVertical: "top" },
  small: { fontSize: F.xs, color: C.sub },
  result: { marginTop: 18, padding: 16, borderRadius: 18, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, gap: 6 },
  resultOk: { backgroundColor: C.okSoft, borderColor: "#9BD3B0" },
  resultNo: { backgroundColor: C.dangerSoft, borderColor: "#E9B4AE" },
  resultTitle: { fontSize: F.lg, fontWeight: "800", color: C.ink },
});
