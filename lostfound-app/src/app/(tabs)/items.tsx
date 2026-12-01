/**
 * 습득물 탭 (쇼핑앱처럼): 검색 → 종류 칩 → [필터] [정렬] [빠른 필터] → 사진 중심 2줄 격자
 *   필터 창: 정렬 · 어디서 온 물건 · 기간 · 색 · 사진 있는 것만 · 보관 기한 임박
 *   30건씩, 아래로 스크롤하면 더
 */
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DateRangePicker, shortRange, type Range } from "@/components/DateRangePicker";
import { SearchBox } from "@/components/SearchBox";
import { useContentWidth } from "@/lib/layout";
import { useAutoRefresh } from "@/lib/autoRefresh";
import { Button, Chip, ItemCard, ProductCard } from "@/components/ui";
import { clearApiCache, IS_MOCK, listItems } from "@/lib/api";
import { categoryName, localYmd } from "@/lib/format";
import { useApp } from "@/lib/store";
import { C, F } from "@/lib/theme";
import type { FoundItem, ListQuery, Source } from "@/lib/types";

const SOURCES: { value: Source | "all"; label: string }[] = [
  { value: "all", label: "전체" },
  { value: "police", label: "경찰서" },
  { value: "portal", label: "지하철·공항·쇼핑몰" },
  { value: "user", label: "사용자 제보" },
];
const PERIODS = [
  { value: 0, label: "전체 기간" },
  { value: 1, label: "오늘·어제" },
  { value: 7, label: "최근 7일" },
  { value: 30, label: "최근 30일" },
];
const SORTS = [
  { value: "new", label: "최신순" },
  { value: "deadline", label: "보관 기한 임박순" },
] as const;
const COLORS: { name: string; hex: string }[] = [
  { name: "검정", hex: "#1B1B1B" },
  { name: "흰색", hex: "#FFFFFF" },
  { name: "회색", hex: "#9A9A9A" },
  { name: "갈색", hex: "#7A4E2D" },
  { name: "베이지", hex: "#D9C7A7" },
  { name: "빨강", hex: "#D23A2E" },
  { name: "분홍", hex: "#F2A1B8" },
  { name: "주황", hex: "#F08A24" },
  { name: "노랑", hex: "#F2CF3A" },
  { name: "초록", hex: "#3E8E4F" },
  { name: "파랑", hex: "#2F64C9" },
  { name: "남색", hex: "#1F2E5C" },
  { name: "보라", hex: "#7D4FB3" },
  { name: "은색", hex: "#C9CDD2" },
  { name: "금색", hex: "#C9A13B" },
];

type Filters = {
  source: Source | "all";
  days: number;
  range?: Range;
  colors: string[]; // 비어 있으면 '색 상관없음'
  noColor: boolean; // 색을 골랐을 때, 색이 안 적힌 물건도 같이 보기
  photo: boolean;
  soon: boolean;
  sort: "new" | "deadline";
};
const EMPTY: Filters = { source: "all", days: 0, colors: [], noColor: true, photo: false, soon: false, sort: "new" };

const PAGE = 30;

export default function ItemsScreen() {
  // 홈 '오늘 새로 들어온 물건' → days, 홈 검색·챗봇 '비슷한 물건 전체 보기' → category·from·keyword (t 는 같은 조건으로 또 와도 다시 적용하려고)
  const params = useLocalSearchParams<{ days?: string; category?: string; from?: string; keyword?: string; soon?: string; new?: string; near?: string; nearName?: string; t?: string }>();
  const version = useApp((s) => s.version);
  const contentW = useContentWidth();
  const [items, setItems] = useState<FoundItem[] | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [total, setTotal] = useState<number | undefined>();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [category, setCategory] = useState<string | undefined>();
  const [f, setF] = useState<Filters>(EMPTY);
  const [sheet, setSheet] = useState(false);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [keyword, setKeyword] = useState("");
  const [applied, setApplied] = useState("");
  const [fresh, setFresh] = useState(false); // 홈 '오늘 새로 들어온' → 오늘 DB 에 들어온 것만
  const [near, setNear] = useState<{ at: string; name: string } | null>(null); // 연관 검색어 '신구대학교 근처 전체 보기'

  const reqId = useRef(0); // 조건을 빨리 바꿨을 때 늦게 온 옛 응답은 버린다

  useEffect(() => {
    if (params.days) setF((x) => ({ ...x, days: Number(params.days), range: undefined }));
  }, [params.days]);
  useEffect(() => {
    if (!params.t) return;
    setCategory(params.category || undefined);
    setKeyword(params.keyword ?? "");
    setApplied(params.keyword ?? "");
    setFresh(params.new === "1");
    setNear(params.near ? { at: params.near, name: params.nearName || "고른 장소" } : null);
    setF({ ...EMPTY, range: params.from ? { from: params.from, to: localYmd() } : undefined, soon: params.soon === "1", sort: params.soon === "1" ? "deadline" : "new" });
  }, [params.t]); // eslint-disable-line react-hooks/exhaustive-deps

  const query = (pg: number): ListQuery => ({
    source: f.source,
    days: f.range ? 0 : f.days,
    from: f.range?.from,
    to: f.range?.to,
    keyword: applied,
    category,
    color: f.colors.join(",") || undefined,
    colorless: f.colors.length && f.noColor ? 1 : undefined,
    photo: f.photo ? 1 : undefined,
    soon: f.soon ? 1 : undefined,
    sort: f.sort === "deadline" ? "deadline" : undefined,
    near: near?.at,
    new: fresh ? 1 : undefined,
    page: pg,
    size: PAGE,
  });

  useFocusEffect(
    useCallback(() => {
      const id = ++reqId.current;
      setItems(null);
      listItems(query(1))
        .then((r) => {
          if (id !== reqId.current) return;
          setItems(r.items);
          setPage(1);
          setHasMore(r.hasMore);
          setTotal(r.total);
          setCounts(r.counts ?? {});
        })
        .catch(() => id === reqId.current && (setItems([]), setHasMore(false)));
    }, [f, applied, category, near, fresh, version]), // eslint-disable-line react-hooks/exhaustive-deps
  );

  // 누가 새로 올리거나 찾아가면 조용히 새로 (첫 쪽을 보고 있을 때만 — 아래로 넘겨 보는 중엔 자리가 바뀌지 않게)
  useAutoRefresh(() => {
    if (page !== 1 || loadingMore || !items) return;
    const id = reqId.current;
    clearApiCache();
    listItems(query(1))
      .then((r) => {
        if (id !== reqId.current) return;
        setItems(r.items);
        setHasMore(r.hasMore);
        setTotal(r.total);
        setCounts(r.counts ?? {});
      })
      .catch(() => {});
  });

  const loadMore = () => {
    if (!items || !hasMore || loadingMore) return;
    const id = reqId.current;
    setLoadingMore(true);
    listItems(query(page + 1))
      .then((r) => {
        if (id !== reqId.current) return;
        setItems((prev) => {
          const seen = new Set((prev ?? []).map((it) => it.atcId));
          return [...(prev ?? []), ...r.items.filter((it) => !seen.has(it.atcId))];
        });
        setPage(r.page);
        setHasMore(r.hasMore);
      })
      .catch(() => {})
      .finally(() => setLoadingMore(false));
  };

  const cats = useMemo(() => Object.entries(counts).sort((a, b) => b[1] - a[1]), [counts]);
  const allCount = useMemo(() => cats.reduce((n, [, c]) => n + c, 0), [cats]);

  // 지금 걸려 있는 필터 (칩으로 보여 주고 ✕ 로 하나씩 끄기)
  const active: { key: string; label: string; off: () => void }[] = [];
  if (f.source !== "all") active.push({ key: "src", label: SOURCES.find((s) => s.value === f.source)!.label, off: () => setF({ ...f, source: "all" }) });
  if (f.range) active.push({ key: "range", label: shortRange(f.range), off: () => setF({ ...f, range: undefined }) });
  else if (f.days) active.push({ key: "days", label: PERIODS.find((p) => p.value === f.days)?.label ?? `${f.days}일`, off: () => setF({ ...f, days: 0 }) });
  for (const c of f.colors) active.push({ key: `c-${c}`, label: c, off: () => setF({ ...f, colors: f.colors.filter((x) => x !== c) }) });
  if (f.photo) active.push({ key: "photo", label: "사진 있는 것", off: () => setF({ ...f, photo: false }) });
  if (f.soon) active.push({ key: "soon", label: "기한 임박", off: () => setF({ ...f, soon: false }) });
  if (fresh) active.push({ key: "new", label: "오늘 새로 들어온 것", off: () => setFresh(false) });
  if (near) active.push({ key: "near", label: `${near.name} 근처`, off: () => setNear(null) });
  if (applied) active.push({ key: "kw", label: `“${applied}”`, off: () => (setKeyword(""), setApplied("")) });
  const filterCount = active.filter((a) => a.key !== "kw" && a.key !== "near" && a.key !== "new").length;

  // 격자: 화면 너비에 맞춰 2줄 (넓은 화면은 3~4줄)
  const cw = Math.min(contentW, 1100); // 왼쪽 메뉴를 뺀 본문 폭 기준 (전에는 창 전체 폭이라 오른쪽 카드가 잘렸음)
  const cols = cw >= 860 ? 4 : cw >= 600 ? 3 : 2;
  const gap = 12;
  const cardW = Math.floor((cw - 32 - gap * (cols - 1)) / cols);

  const header = (
    <View style={{ paddingTop: 12, paddingBottom: 4 }}>
      {/* 검색 */}
      <SearchBox value={keyword} onChangeText={setKeyword} onSubmit={(t) => setApplied(t)} placeholder="물건 이름, 색, 장소 (예: 검정 지갑)" style={st.search} showGo={keyword.trim() !== applied} />

      {/* 종류 (개수 많은 순, 옆으로 넘기기) */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.catRow}>
        <CatChip name="전체" count={allCount} on={!category} onPress={() => setCategory(undefined)} />
        {cats.map(([c, n]) => (
          <CatChip key={c} name={categoryName(c)} count={n} on={category === c} onPress={() => setCategory(category === c ? undefined : c)} />
        ))}
      </ScrollView>

      {/* 필터 · 정렬 · 빠른 필터 */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.toolRow}>
        <Pressable onPress={() => setSheet(true)} style={[st.tool, filterCount > 0 && st.toolOn]} accessibilityRole="button" accessibilityLabel={`필터 ${filterCount}개 적용됨`}>
          <FilterGlyph color={filterCount ? "#fff" : C.ink} />
          <Text style={[st.toolText, filterCount > 0 && { color: "#fff" }]}>필터{filterCount ? ` ${filterCount}` : ""}</Text>
        </Pressable>
        <Pressable onPress={() => setF({ ...f, sort: f.sort === "new" ? "deadline" : "new" })} style={st.tool} accessibilityRole="button">
          <Text style={st.toolText}>{SORTS.find((s) => s.value === f.sort)!.label} ⇅</Text>
        </Pressable>
        <Pressable onPress={() => setF({ ...f, soon: !f.soon })} style={[st.tool, f.soon && st.toolHot]} accessibilityRole="button" accessibilityState={{ selected: f.soon }}>
          <Text style={[st.toolText, f.soon && { color: "#fff" }]}>보관 기한 임박</Text>
        </Pressable>
        <Pressable onPress={() => setF({ ...f, photo: !f.photo })} style={[st.tool, f.photo && st.toolOn]} accessibilityRole="button" accessibilityState={{ selected: f.photo }}>
          <Text style={[st.toolText, f.photo && { color: "#fff" }]}>사진 있는 것</Text>
        </Pressable>
      </ScrollView>

      {/* 걸려 있는 필터 */}
      {active.length > 0 && (
        <View style={st.activeRow}>
          {active.map((a) => (
            <Pressable key={a.key} onPress={a.off} style={st.activeChip} accessibilityRole="button" accessibilityLabel={`${a.label} 필터 끄기`}>
              <Text style={st.activeText}>{a.label}</Text>
              <Text style={st.activeX}>✕</Text>
            </Pressable>
          ))}
          <Pressable onPress={() => (setF(EMPTY), setKeyword(""), setApplied(""), setNear(null), setFresh(false))} hitSlop={8} accessibilityRole="button">
            <Text style={st.reset}>모두 지우기</Text>
          </Pressable>
        </View>
      )}

      <View style={st.countRow}>
        <Text style={st.count}>
          {category ? categoryName(category) : "전체"} <Text style={{ color: C.brand }}>{total !== undefined && items ? total.toLocaleString() : ""}</Text>
          {total !== undefined && items ? "건" : ""}
        </Text>
        <View style={st.viewSwitch}>
          <Pressable onPress={() => setView("grid")} style={[st.viewBtn, view === "grid" && st.viewOn]} accessibilityRole="button" accessibilityLabel="사진으로 크게 보기">
            <Text style={[st.viewText, view === "grid" && { color: C.ink }]}>사진</Text>
          </Pressable>
          <Pressable onPress={() => setView("list")} style={[st.viewBtn, view === "list" && st.viewOn]} accessibilityRole="button" accessibilityLabel="목록으로 보기">
            <Text style={[st.viewText, view === "list" && { color: C.ink }]}>목록</Text>
          </Pressable>
        </View>
      </View>
      {f.sort === "deadline" && <Text style={st.hint}>경찰서·기관에 맡겨진 물건 중, 찾아갈 수 있는 기한이 가까운 것부터 보여요.</Text>}
      {IS_MOCK && <Text style={st.hint}>예시 데이터</Text>}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <FlatList
        key={view === "grid" ? `g${cols}` : "l"}
        data={items ?? []}
        numColumns={view === "grid" ? cols : 1}
        keyExtractor={(it) => `${it.atcId}-${it.fdSn}`}
        columnWrapperStyle={view === "grid" ? { gap, paddingHorizontal: 16 } : undefined}
        renderItem={({ item }) =>
          view === "grid" ? (
            <ProductCard item={item} width={cardW} />
          ) : (
            <View style={{ paddingHorizontal: 16 }}>
              <ItemCard item={item} />
            </View>
          )
        }
        ListHeaderComponent={<View style={{ paddingHorizontal: 16 }}>{header}</View>}
        ItemSeparatorComponent={() => <View style={{ height: view === "grid" ? 20 : 10 }} />}
        contentContainerStyle={{ paddingBottom: 32, width: "100%", maxWidth: 1100, alignSelf: "center" }}
        keyboardShouldPersistTaps="handled"
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        ListFooterComponent={
          items && items.length > 0 ? (
            <View style={st.footer}>
              {loadingMore ? (
                <ActivityIndicator color={C.brand} />
              ) : hasMore ? (
                <Pressable onPress={loadMore} style={st.moreBtn} accessibilityRole="button">
                  <Text style={st.moreBtnText}>더 보기 ({items.length.toLocaleString()} / {(total ?? items.length).toLocaleString()})</Text>
                </Pressable>
              ) : (
                <Text style={st.endText}>마지막 물건이에요 · {items.length.toLocaleString()}건</Text>
              )}
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          !items ? (
            <ActivityIndicator style={{ marginTop: 24 }} color={C.brand} />
          ) : (
            <View style={st.emptyBox}>
              <Text style={st.emptyTitle}>조건에 맞는 습득물이 없어요.</Text>
              <Text style={st.emptySub}>필터를 줄여 보거나, AI봇에게 잃어버린 물건을 알려 주세요. 비슷한 물건이 들어오면 알려 드려요.</Text>
              {active.length > 0 && <Button title="필터 모두 지우기" kind="line" style={{ marginTop: 12 }} onPress={() => (setF(EMPTY), setKeyword(""), setApplied(""), setNear(null), setFresh(false))} />}
            </View>
          )
        }
      />
      <FilterSheet visible={sheet} value={f} onClose={() => setSheet(false)} onApply={(v) => (setF(v), setSheet(false))} />
    </View>
  );
}

/* ───── 필터 창 (아래에서 올라옴) ───── */
function FilterSheet({ visible, value, onClose, onApply }: { visible: boolean; value: Filters; onClose: () => void; onApply: (f: Filters) => void }) {
  const bottom = useSafeAreaInsets().bottom;
  const { width, height } = useWindowDimensions();
  const wide = width >= 768; // 넓은 화면(PC 웹)은 오른쪽 패널, 휴대폰은 아래에서 올라오는 창
  const [d, setD] = useState<Filters>(value);
  const [picker, setPicker] = useState(false);
  useEffect(() => {
    if (visible) setD(value);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggleColor = (c: string) => setD({ ...d, colors: d.colors.includes(c) ? d.colors.filter((x) => x !== c) : [...d.colors, c] });
  return (
    <Modal visible={visible} transparent animationType={wide ? "fade" : "slide"} onRequestClose={onClose}>
      <View style={[st.overlay, wide && { flexDirection: "row", justifyContent: "flex-end" }]}>
      <Pressable style={st.dim} onPress={onClose} accessibilityLabel="필터 닫기" />
      <View style={[wide ? st.side : st.sheet, { paddingBottom: 16 + bottom }, wide && { height }]}>
        {!wide && <View style={st.grab} />}
        <View style={st.sheetHead}>
          <Text style={st.sheetTitle}>필터</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button">
            <Text style={st.sheetClose}>닫기</Text>
          </Pressable>
        </View>
        <ScrollView style={wide ? { flex: 1 } : { maxHeight: Math.round(height * 0.62) }} contentContainerStyle={{ paddingBottom: 8 }}>
          <Group title="정렬">
            {SORTS.map((s) => (
              <Chip key={s.value} label={s.label} on={d.sort === s.value} onPress={() => setD({ ...d, sort: s.value })} />
            ))}
          </Group>
          <Group title="보관 기한">
            <Chip label="30일 안에 끝나는 것만" on={d.soon} onPress={() => setD({ ...d, soon: !d.soon })} />
          </Group>
          <Group title="어디서 온 물건">
            {SOURCES.map((s) => (
              <Chip key={s.value} label={s.label} on={d.source === s.value} onPress={() => setD({ ...d, source: s.value })} />
            ))}
          </Group>
          <Group title="주운 날">
            {PERIODS.map((p) => (
              <Chip key={p.value} label={p.label} on={!d.range && d.days === p.value} onPress={() => setD({ ...d, range: undefined, days: p.value })} />
            ))}
            <Chip label={d.range ? shortRange(d.range) : "직접 선택"} on={!!d.range} onPress={() => setPicker(true)} />
          </Group>
          <Group title="색 (여러 개 고를 수 있어요)">
            <Pressable onPress={() => setD({ ...d, colors: [] })} style={st.swatchBox} accessibilityRole="button" accessibilityState={{ selected: !d.colors.length }} accessibilityLabel="색 상관없음">
              <View style={[st.swatch, st.swatchAny, !d.colors.length && st.swatchOn]}>
                <Text style={{ fontSize: 11, fontWeight: "900", color: C.ink2 }}>ALL</Text>
              </View>
              <Text style={[st.swatchText, !d.colors.length && { color: C.ink, fontWeight: "800" }]}>상관없음</Text>
            </Pressable>
            {COLORS.map((c) => {
              const on = d.colors.includes(c.name);
              return (
                <Pressable key={c.name} onPress={() => toggleColor(c.name)} style={st.swatchBox} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={c.name}>
                  <View style={[st.swatch, { backgroundColor: c.hex }, on && st.swatchOn]}>{on && <Text style={{ color: ["흰색", "노랑", "베이지", "은색"].includes(c.name) ? C.ink : "#fff", fontWeight: "900" }}>✓</Text>}</View>
                  <Text style={[st.swatchText, on && { color: C.ink, fontWeight: "800" }]}>{c.name}</Text>
                </Pressable>
              );
            })}
          </Group>
          {d.colors.length > 0 && (
            <View style={{ marginTop: 10 }}>
              <Chip label="색이 안 적힌 물건도 같이 보기" on={d.noColor} onPress={() => setD({ ...d, noColor: !d.noColor })} />
              <Text style={st.swatchHint}>주운 분이 색을 안 적은 물건도 있어서, 켜 두면 놓치지 않아요. 색이 맞는 물건이 먼저 나와요.</Text>
            </View>
          )}
          <Group title="사진">
            <Chip label="사진 있는 것만" on={d.photo} onPress={() => setD({ ...d, photo: !d.photo })} />
          </Group>
        </ScrollView>
        <View style={st.sheetBtns}>
          <Button title="초기화" kind="line" style={{ flex: 1 }} onPress={() => setD(EMPTY)} />
          <Button title="적용하기" kind="ink" style={{ flex: 2 }} onPress={() => onApply(d)} />
        </View>
      </View>
      </View>
      <DateRangePicker visible={picker} value={d.range} onClose={() => setPicker(false)} onApply={(r) => (setD({ ...d, range: r }), setPicker(false))} />
    </Modal>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 18 }}>
      <Text style={st.groupTitle}>{title}</Text>
      <View style={st.groupBody}>{children}</View>
    </View>
  );
}

function CatChip({ name, count, on, onPress }: { name: string; count?: number; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[st.cat, on && st.catOn]}>
      <Text style={[st.catName, on && { color: "#fff" }]}>{name}</Text>
      <Text style={[st.catCount, on && { color: "rgba(255,255,255,0.7)" }]}>{count ?? ""}</Text>
    </Pressable>
  );
}

/** 필터 모양 (선 3개, 길이 다르게) */
function FilterGlyph({ color }: { color: string }) {
  return (
    <View style={{ width: 16, gap: 3 }}>
      {[16, 11, 6].map((w) => (
        <View key={w} style={{ width: w, height: 2, borderRadius: 1, backgroundColor: color, alignSelf: "center" }} />
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  search: { minHeight: 52, borderRadius: 14, borderWidth: 1.5, borderColor: C.deep, backgroundColor: C.card, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 14, paddingRight: 8 },
  searchInput: { flex: 1, fontSize: F.md, color: C.ink, paddingVertical: 12 },
  searchGo: { backgroundColor: C.deep, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9 },
  searchGoText: { color: "#fff", fontWeight: "800", fontSize: F.sm },
  catRow: { gap: 8, paddingTop: 14, paddingRight: 16 },
  cat: { flexDirection: "row", alignItems: "baseline", gap: 5, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  catOn: { backgroundColor: C.deep, borderColor: C.deep },
  catName: { fontSize: F.sm, fontWeight: "800", color: C.ink },
  catCount: { fontSize: 12, color: C.sub, fontWeight: "700" },
  toolRow: { gap: 8, paddingTop: 10, paddingRight: 16 },
  tool: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 40, paddingHorizontal: 13, borderRadius: 10, borderWidth: 1.5, borderColor: C.deep, backgroundColor: C.card },
  toolOn: { backgroundColor: C.deep },
  toolHot: { backgroundColor: C.danger, borderColor: C.danger },
  toolText: { fontSize: F.sm, fontWeight: "800", color: C.ink },
  activeRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 12 },
  activeChip: { flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 11, paddingRight: 9, paddingVertical: 6, borderRadius: 999, backgroundColor: C.paper2 },
  activeText: { fontSize: F.xs, fontWeight: "800", color: C.ink },
  activeX: { fontSize: 11, color: C.sub, fontWeight: "900" },
  reset: { fontSize: F.xs, color: C.sub, textDecorationLine: "underline", marginLeft: 4 },
  countRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 18, marginBottom: 12 },
  count: { fontSize: F.lg, fontWeight: "900", color: C.ink },
  viewSwitch: { flexDirection: "row", backgroundColor: C.paper2, borderRadius: 9, padding: 3 },
  viewBtn: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 7 },
  viewOn: { backgroundColor: C.card },
  viewText: { fontSize: F.xs, fontWeight: "800", color: C.sub },
  hint: { fontSize: F.xs, color: C.sub, marginTop: -6, marginBottom: 12, lineHeight: 18 },
  footer: { paddingVertical: 18, alignItems: "center" },
  moreBtn: { paddingVertical: 12, paddingHorizontal: 20, borderRadius: 999, borderWidth: 1.5, borderColor: C.deep, backgroundColor: C.card },
  moreBtnText: { fontSize: F.sm, fontWeight: "800", color: C.ink },
  endText: { fontSize: F.sm, color: C.sub },
  emptyBox: { marginHorizontal: 16, padding: 24, backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line },
  emptyTitle: { fontSize: F.md, fontWeight: "800", color: C.ink, textAlign: "center" },
  emptySub: { fontSize: F.sm, color: C.sub, textAlign: "center", marginTop: 6, lineHeight: 22 },
  overlay: { flex: 1, justifyContent: "flex-end" },
  dim: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(22,20,15,0.45)" },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 20, paddingTop: 8, width: "100%" },
  side: { backgroundColor: C.card, width: 420, paddingHorizontal: 24, paddingTop: 20, shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: -4, height: 0 } },
  grab: { alignSelf: "center", width: 42, height: 5, borderRadius: 3, backgroundColor: C.line, marginBottom: 8 },
  sheetHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sheetTitle: { fontSize: F.xl, fontWeight: "900", color: C.ink },
  sheetClose: { fontSize: F.sm, fontWeight: "700", color: C.sub },
  groupTitle: { fontSize: F.sm, fontWeight: "800", color: C.ink2, marginBottom: 10 },
  groupBody: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  swatchBox: { width: 56, alignItems: "center", gap: 4 },
  swatch: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center" },
  swatchOn: { borderWidth: 3, borderColor: C.brand },
  swatchText: { fontSize: 12, color: C.sub },
  swatchAny: { backgroundColor: C.card, borderStyle: "dashed", borderColor: C.faint },
  swatchHint: { fontSize: 12, color: C.sub, marginTop: 6, lineHeight: 17 },
  sheetBtns: { flexDirection: "row", gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line, marginTop: 8 },
});
