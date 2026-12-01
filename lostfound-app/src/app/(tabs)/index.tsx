/**
 * 홈 (디자인 시안 A "분실물 보관 태그")
 *   이름 + 검색창 → 큰 숫자 하나(오늘 들어온 습득물) → 할 일 두 개(주웠어요 / 잃어버렸어요)
 *   → 지도·통계 바로가기 → 최근 등록된 습득물(보관 태그 카드)
 */
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Logo } from "@/components/Logo";
import { HomePopup } from "@/components/HomePopup";
import { SearchBox } from "@/components/SearchBox";
import { Icon, type IconName } from "@/components/Icon";
import { ItemCard, ProductCard } from "@/components/ui";
import { clearApiCache, getStats, IS_MOCK, listItems } from "@/lib/api";
import { centered, useContentWidth, useWide } from "@/lib/layout";
import { useAutoRefresh } from "@/lib/autoRefresh";
import { refreshMe, useApp } from "@/lib/store";
import { C, F } from "@/lib/theme";
import type { FoundItem, Stats } from "@/lib/types";

const fmt = (n?: number) => (n == null ? "–" : n.toLocaleString("ko-KR"));

export default function HomeScreen() {
  const top = useSafeAreaInsets().top;
  const wide = useWide();
  const contentW = useContentWidth();
  // PC 웹 오른쪽 칸의 사진 카드 크기: 칸 폭에 맞춰 한 줄에 2~4개 (창이 좁아도 안 잘리게)
  const rightW = Math.max(160, Math.min(contentW, 1240) - 80 - 380 - 40);
  const homeCols = Math.max(1, Math.min(4, Math.floor((rightW + 14) / (150 + 14))));
  const cardW = Math.floor((rightW - 14 * (homeCols - 1)) / homeCols);
  const [stats, setStats] = useState<Stats | null>(null);
  const [recent, setRecent] = useState<FoundItem[] | null>(null);
  const [soon, setSoon] = useState<FoundItem[]>([]);
  const [kw, setKw] = useState("");
  const version = useApp((s) => s.version); // 새 습득물이 등록되면 숫자도 새로
  const unread = useApp((s) => s.notices.filter((n) => !n.read).length);
  const user = useApp((s) => s.user);

  const loadHome = useCallback(() => {
    getStats().then(setStats).catch(() => setStats(null));
    listItems({ photo: 1, size: wide ? 8 : 5 }).then((r) => setRecent(r.items)).catch(() => setRecent([]));
    listItems({ soon: 1, sort: "deadline", size: 8 }).then((r) => setSoon(r.items)).catch(() => setSoon([]));
  }, [wide]);
  useFocusEffect(
    useCallback(() => {
      loadHome();
      refreshMe(); // 새 알림 확인
    }, [version, loadHome]),
  );
  // 보고 있는 동안 30초마다 조용히 새로 (새로 올라온 물건·찾아간 물건이 저절로 반영)
  useAutoRefresh(() => (clearApiCache(), loadHome()));

  const search = (text?: string) => {
    const k = (text ?? kw).trim();
    router.push({ pathname: "/items", params: { keyword: k, t: String(Date.now()) } });
    setKw(""); // 홈으로 돌아왔을 때 지난 검색어가 남아 있지 않게 (검색어는 습득물 탭에 그대로 보임)
  };

  const header = (
    <>
      <View style={st.brandRow}>
        <Logo size={30} />
        <View style={{ flex: 1 }} />
        {/* 로그인했으면 이름, 아니면 로그인 버튼 */}
        <Pressable onPress={() => router.push("/my")} style={({ pressed }) => [user ? st.userChip : st.loginChip, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={user ? `${user.name}님, 마이페이지` : "로그인"}>
          {user ? (
            <>
              <View style={st.userAv}>
                <Text style={st.userAvText}>{user.name.slice(0, 1)}</Text>
              </View>
              <Text style={st.userName} numberOfLines={1}>{user.name}님</Text>
            </>
          ) : (
            <Text style={st.loginText}>로그인</Text>
          )}
        </Pressable>
      </View>
      {user && <Text style={st.hello}>{user.name}님, 반가워요.</Text>}
    </>
  );
  const page = (
    <>
      {/* 맨 위: 휴대폰은 로고 + 이름, PC 웹은 왼쪽 메뉴에 로고가 있으니 인사만 */}
      {wide ? <Text style={st.wideTitle}>{user ? `${user.name}님, 반가워요` : "잃어버린 물건, 사진 한 장과 한마디로"}</Text> : header}
    </>
  );
  const leftCol = (
    <>
      {/* 검색 */}
      <SearchBox value={kw} onChangeText={setKw} onSubmit={search} placeholder="물건 이름, 장소로 찾기" style={st.search} showGo />

      {/* 새 알림 */}
      {unread > 0 && (
        <Pressable onPress={() => router.push("/my")} style={({ pressed }) => [st.notice, pressed && { opacity: 0.8 }]} accessibilityRole="button">
          <Icon name="bell" size={20} color="#fff" />
          <Text style={st.noticeText}>잃어버린 물건과 비슷한 습득물 알림 {unread}건</Text>
          <Icon name="chevron" size={18} color="#fff" />
        </Pressable>
      )}

      {/* 큰 숫자 하나 */}
      <Pressable onPress={() => router.push({ pathname: "/items", params: { new: "1", t: String(Date.now()) } })} accessibilityRole="button" style={st.big}>
        <Text style={st.bigNum}>
          {fmt(stats?.today)}
          <Text style={st.bigUnit}> 개</Text>
        </Text>
        <Text style={st.bigLabel}>오늘 경찰서·역·공항과 사용자 제보로 새로 들어온 습득물</Text>
        <Text style={st.bigSub}>지금 보관 중 {fmt(stats?.total)}개</Text>
      </Pressable>
      {IS_MOCK && <Text style={st.mock}>지금은 예시 데이터 기준 숫자예요.</Text>}

      {/* 할 일 두 개 */}
      <View style={st.split}>
        <Action dark title="주웠어요" sub="사진 한 장이면 등록 끝" icon="camera" onPress={() => router.push({ pathname: "/chat", params: { start: "found" } })} />
        <Action title="잃어버렸어요" sub="비슷한 물건 찾고 알림 받기" icon="search" onPress={() => router.push({ pathname: "/chat", params: { start: "lost" } })} />
      </View>

      {/* 바로가기 */}
      <View style={st.links}>
        <LinkRow icon="map" title="지도로 보기" sub="내 주변 습득물" onPress={() => router.push("/map")} />
        <View style={st.linkLine} />
        <LinkRow icon="chart" title="분실 통계" sub="많이 잃어버리는 물건·장소" onPress={() => router.push("/stats")} />
      </View>

    </>
  );
  const rightCol = (
    <>
      {/* 보관 기한이 곧 끝나는 물건 (경찰서·기관: 습득일 + 6개월) */}
      {soon.length > 0 && (
        <View style={{ marginTop: 28 }}>
          <View style={st.secHead}>
            <Text style={st.h2}>
              보관 기한이 곧 끝나요 <Text style={{ color: C.danger }}>{soon.length}</Text>
            </Text>
            <Pressable onPress={() => router.push({ pathname: "/items", params: { soon: "1", t: String(Date.now()) } })} accessibilityRole="button" hitSlop={10}>
              <Text style={st.more}>전체 보기</Text>
            </Pressable>
          </View>
          <Text style={st.secSub}>기한이 지나면 주인이 찾아갈 수 없어요. 내 물건인지 한 번 봐 주세요.</Text>
          {wide ? (
            <View style={st.grid}>
              {soon.slice(0, 8).map((it) => (
                <ProductCard key={it.atcId} item={it} width={cardW} />
              ))}
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}>
              {soon.map((it) => (
                <ProductCard key={it.atcId} item={it} width={150} />
              ))}
            </ScrollView>
          )}
        </View>
      )}

      {/* 최근 등록된 습득물 */}
      {!(recent && recent.length === 0) && (
        <View style={{ marginTop: 28 }}>
          <View style={st.secHead}>
            <Text style={st.h2}>최근 등록된 습득물</Text>
            <Pressable onPress={() => router.push("/items")} accessibilityRole="button" hitSlop={10}>
              <Text style={st.more}>전체 보기</Text>
            </Pressable>
          </View>
          {wide ? (
            <View style={st.grid}>
              {(recent ?? []).map((it) => (
                <ProductCard key={it.atcId} item={it} width={cardW} />
              ))}
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {recent ? recent.map((it) => <ItemCard key={it.atcId} item={it} />) : [0, 1, 2].map((i) => <View key={i} style={st.skeleton} />)}
            </View>
          )}
        </View>
      )}
    </>
  );

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={[{ paddingHorizontal: wide ? 40 : 20, paddingTop: wide ? 36 : top + 14, paddingBottom: 40 }, wide && centered(1240)]} keyboardShouldPersistTaps="handled">
      {page}
      {wide ? (
        <View style={st.cols}>
          <View style={st.colLeft}>{leftCol}</View>
          <View style={st.colRight}>{rightCol}</View>
        </View>
      ) : (
        <>
          {leftCol}
          {rightCol}
        </>
      )}
      {/* 운영자가 켠 안내 팝업 (꺼져 있으면 아무것도 안 그림) */}
      {stats?.popup && <HomePopup popup={stats.popup} />}
    </ScrollView>
  );
}

function Action({ title, sub, icon, dark, onPress }: { title: string; sub: string; icon: IconName; dark?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [st.action, dark ? st.actionDark : st.actionTag, pressed && { opacity: 0.85 }]}>
      <Icon name={icon} size={26} color="#fff" />
      <View>
        <Text style={st.actionTitle}>{title}</Text>
        <Text style={st.actionSub}>{sub}</Text>
      </View>
    </Pressable>
  );
}

function LinkRow({ icon, title, sub, onPress }: { icon: IconName; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [st.linkRow, pressed && { opacity: 0.7 }]}>
      <Icon name={icon} size={22} color={C.ink} />
      <View style={{ flex: 1 }}>
        <Text style={st.linkTitle}>{title}</Text>
        <Text style={st.linkSub}>{sub}</Text>
      </View>
      <Icon name="chevron" size={16} color={C.faint} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  wideTitle: { fontSize: 30, fontWeight: "900", color: C.ink, letterSpacing: -0.8, marginBottom: 8 },
  cols: { flexDirection: "row", gap: 40, alignItems: "flex-start" },
  colLeft: { width: 380 },
  colRight: { flex: 1, minWidth: 0, marginTop: -28 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 14, rowGap: 22 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 9 },
  logo: { width: 24, height: 24, borderRadius: 7, backgroundColor: C.brand, justifyContent: "center", paddingLeft: 5 },
  logoHole: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.bg },
  brand: { fontSize: 22, fontWeight: "900", color: C.ink, letterSpacing: -0.5 },
  userChip: { flexDirection: "row", alignItems: "center", gap: 7, maxWidth: 170, paddingLeft: 4, paddingRight: 12, paddingVertical: 4, borderRadius: 999, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  userAv: { width: 28, height: 28, borderRadius: 14, backgroundColor: C.deep, alignItems: "center", justifyContent: "center" },
  userAvText: { color: "#fff", fontWeight: "900", fontSize: 13 },
  userName: { fontSize: F.sm, fontWeight: "800", color: C.ink, flexShrink: 1 },
  loginChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: C.deep },
  loginText: { color: "#fff", fontWeight: "800", fontSize: F.sm },
  hello: { fontSize: F.sm, color: C.ink2, marginTop: 10 },
  search: { marginTop: 16, minHeight: 54, borderRadius: 14, borderWidth: 1.5, borderColor: C.deep, backgroundColor: C.card, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 16, paddingRight: 8 },
  searchInput: { flex: 1, fontSize: F.md, color: C.ink, paddingVertical: 12 },
  searchGo: { backgroundColor: C.deep, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9 },
  searchGoText: { color: "#fff", fontWeight: "800", fontSize: F.sm },
  notice: { marginTop: 14, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 14, backgroundColor: C.brand },
  noticeText: { flex: 1, fontSize: F.sm, fontWeight: "800", color: "#fff" },
  big: { marginTop: 26 },
  bigNum: { fontSize: 60, fontWeight: "900", color: C.ink, letterSpacing: -2, lineHeight: 66 },
  bigUnit: { fontSize: F.lg, fontWeight: "800", letterSpacing: 0 },
  bigLabel: { fontSize: F.sm, color: C.ink2, marginTop: 4, lineHeight: 21 },
  bigSub: { fontSize: F.xs, color: C.sub, marginTop: 4, fontWeight: "700" },
  mock: { fontSize: F.xs, color: C.sub, marginTop: 6 },
  split: { flexDirection: "row", gap: 10, marginTop: 22 },
  action: { flex: 1, minHeight: 128, borderRadius: 18, padding: 16, justifyContent: "space-between" },
  actionDark: { backgroundColor: C.deep },
  actionTag: { backgroundColor: C.brand },
  actionTitle: { fontSize: 21, fontWeight: "900", color: "#fff", letterSpacing: -0.4 },
  actionSub: { fontSize: F.xs, color: "rgba(255,255,255,0.85)", marginTop: 3, lineHeight: 18 },
  links: { marginTop: 12, borderRadius: 16, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, paddingHorizontal: 16 },
  linkRow: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14 },
  linkLine: { height: 1, backgroundColor: C.line },
  linkTitle: { fontSize: F.md, fontWeight: "800", color: C.ink },
  linkSub: { fontSize: F.xs, color: C.sub, marginTop: 1 },
  secHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: 12 },
  h2: { fontSize: F.lg, fontWeight: "900", color: C.ink },
  secSub: { fontSize: F.xs, color: C.sub, marginTop: -6, marginBottom: 12, lineHeight: 18 },
  more: { fontSize: F.sm, fontWeight: "700", color: C.sub, textDecorationLine: "underline" },
  skeleton: { height: 112, borderRadius: 14, backgroundColor: C.paper2 },
});
