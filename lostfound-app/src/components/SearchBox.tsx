/**
 * 검색창 + 연관 검색어
 *   글자를 치다가 0.25초 멈추면 서버에 "이 글자가 들어간 물건 이름·종류·보관 장소"를 묻고 아래에 보여 줌
 *   누르면 그 말로 바로 검색. 같은 글자는 1분 동안 다시 안 물어봄 (api.ts 의 cachedGet)
 *   학교·역 같은 장소 이름이면 (예: 신구대 → 신구대학교) 맨 위에 '그 근처에서 주운 물건'도 보여 줌
 */
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from "react-native";
import { Icon } from "@/components/Icon";
import { suggestItems } from "@/lib/api";
import { C, F } from "@/lib/theme";
import { categoryName, relDate } from "@/lib/format";
import type { SuggestPlace, Suggestion } from "@/lib/types";

const KIND_COLOR: Record<Suggestion["kind"], string> = { 물건: C.deep, 종류: "#2B8A3E", 장소: "#D9480F" };

export function SearchBox(props: {
  value: string;
  onChangeText: (t: string) => void;
  onSubmit: (t: string) => void;
  placeholder: string;
  style?: StyleProp<ViewStyle>; // 검색창 겉모양 (테두리·높이)
  showGo?: boolean; // [찾기] 버튼 보이기
}) {
  const { value, onChangeText, onSubmit } = props;
  const [focus, setFocus] = useState(false);
  const [list, setList] = useState<Suggestion[]>([]);
  const [place, setPlace] = useState<SuggestPlace | undefined>();
  const [picked, setPicked] = useState(""); // 방금 고르거나 검색한 말 → 같은 말이면 목록 다시 안 띄움
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const t = value.trim();
    if (!t || t === picked) {
      setList([]);
      setPlace(undefined);
      return;
    }
    let alive = true;
    const h = setTimeout(() => {
      suggestItems(t)
        .then((r) => {
          if (!alive) return;
          setList(r.items.filter((s) => s.text !== t || r.items.length > 1));
          setPlace(r.place);
        })
        .catch(() => alive && (setList([]), setPlace(undefined)));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(h);
    };
  }, [value, picked]);

  const go = (t: string) => {
    setPicked(t.trim());
    setList([]);
    setPlace(undefined);
    onSubmit(t.trim());
  };
  const close = () => {
    setPicked(value.trim());
    setList([]);
    setPlace(undefined);
  };
  const choose = (s: Suggestion) => {
    onChangeText(s.text);
    go(s.text);
  };
  const open = focus && (list.length > 0 || !!place) && !!value.trim();

  return (
    <View>
      <View style={props.style}>
        <Icon name="search" size={20} color={C.sub} />
        <TextInput
          value={value}
          onChangeText={(t) => {
            setPicked("");
            onChangeText(t);
          }}
          onSubmitEditing={() => go(value)}
          onFocus={() => {
            if (blurTimer.current) clearTimeout(blurTimer.current);
            setFocus(true);
            setPicked(""); // 검색한 뒤 다시 돌아와 검색창을 누르면 연관 검색어를 다시 보여 줌
          }}
          // 목록을 누르는 사이에 창이 먼저 닫히지 않게 조금 늦게 닫음
          onBlur={() => (blurTimer.current = setTimeout(() => setFocus(false), 200))}
          returnKeyType="search"
          placeholder={props.placeholder}
          placeholderTextColor={C.faint}
          style={[st.input, Platform.OS === "web" && ({ outlineStyle: "none" } as object)]}
          accessibilityLabel="습득물 검색"
          autoCorrect={false}
        />
        {!!value && (
          <Pressable onPress={() => (onChangeText(""), setPicked(""))} hitSlop={8} accessibilityRole="button" accessibilityLabel="검색어 지우기" style={st.clear}>
            <Text style={st.clearText}>✕</Text>
          </Pressable>
        )}
        {props.showGo && !!value.trim() && (
          <Pressable onPress={() => go(value)} hitSlop={8} accessibilityRole="button" style={st.go}>
            <Text style={st.goText}>찾기</Text>
          </Pressable>
        )}
      </View>
      {open && (
        <View style={st.drop} accessibilityRole="menu">
          {place && <PlaceBlock place={place} done={close} />}
          {list.length > 0 && <Text style={[st.dropHead, place && { marginTop: 6 }]}>연관 검색어</Text>}
          {list.map((s) => (
            <Pressable key={s.kind + s.text} onPress={() => choose(s)} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [st.row, (pressed || hovered) && { backgroundColor: C.paper2 }]} accessibilityRole="menuitem">
              <Icon name="search" size={15} color={C.faint} />
              <Text style={st.rowText} numberOfLines={1}>
                <Mark text={s.text} q={value.trim()} />
              </Text>
              <Text style={[st.kind, { color: KIND_COLOR[s.kind] }]}>{s.kind}</Text>
              {s.n != null && <Text style={st.n}>{s.n.toLocaleString("ko-KR")}</Text>}
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

/** 장소 + 그 근처에서 주운 물건 (최근 4개) */
function PlaceBlock({ place, done }: { place: SuggestPlace; done: () => void }) {
  const all = () => {
    done();
    router.push({ pathname: "/items", params: { near: `${place.lat},${place.lng}`, nearName: place.name, t: String(Date.now()) } });
  };
  return (
    <View style={st.place}>
      <View style={st.placeHead}>
        <View style={st.pin}>
          <Icon name="pin" size={16} color="#fff" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.placeName} numberOfLines={1}>{place.name}</Text>
          <Text style={st.placeSub} numberOfLines={1}>
            {place.n > 0 ? `근처 ${place.radius}m 안에서 주운 물건 ${place.n.toLocaleString("ko-KR")}개` : "아직 근처에서 주운 물건이 없어요"}
          </Text>
        </View>
        <Text style={[st.kind, { color: KIND_COLOR.장소 }]}>장소</Text>
      </View>
      {place.items.map((it) => (
        <Pressable
          key={it.atcId + it.fdSn}
          onPress={() => (done(), router.push({ pathname: "/item/[id]", params: { id: it.atcId, sn: it.fdSn } }))}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [st.nearRow, (pressed || hovered) && { backgroundColor: C.paper2 }]}
          accessibilityRole="link"
        >
          <Text style={st.nearName} numberOfLines={1}>{it.fdPrdtNm}</Text>
          <Text style={st.nearMeta} numberOfLines={1}>
            {categoryName(it.prdtClNm)} · {relDate(it.fdYmd)}
          </Text>
        </Pressable>
      ))}
      {place.n > 0 ? (
        <Pressable onPress={all} style={st.placeAll} accessibilityRole="button">
          <Text style={st.placeAllText}>{place.n > place.items.length ? `근처 물건 ${place.n.toLocaleString("ko-KR")}개 전체 보기` : "목록으로 보기"} ›</Text>
        </Pressable>
      ) : (
        <Pressable onPress={() => (done(), router.push({ pathname: "/chat", params: { start: "lost" } }))} style={st.placeAll} accessibilityRole="button">
          <Text style={st.placeAllText}>AI봇에 분실 등록하면 들어올 때 알려 줘요 ›</Text>
        </Pressable>
      )}
    </View>
  );
}

/** 친 글자 부분만 굵게 */
function Mark({ text, q }: { text: string; q: string }) {
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <Text style={{ fontWeight: "900", color: C.deep }}>{text.slice(i, i + q.length)}</Text>
      {text.slice(i + q.length)}
    </>
  );
}

const st = StyleSheet.create({
  input: { flex: 1, fontSize: F.md, color: C.ink, paddingVertical: 12, minWidth: 0 },
  clear: { width: 26, height: 26, borderRadius: 13, backgroundColor: C.paper2, alignItems: "center", justifyContent: "center" },
  clearText: { fontSize: 12, color: C.sub, fontWeight: "800" },
  go: { backgroundColor: C.deep, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9 },
  goText: { color: "#fff", fontWeight: "800", fontSize: F.sm },
  drop: { marginTop: 6, borderRadius: 14, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, paddingVertical: 6, shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  dropHead: { fontSize: 12, fontWeight: "800", color: C.faint, paddingHorizontal: 14, paddingTop: 4, paddingBottom: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  rowText: { flex: 1, fontSize: F.md, color: C.ink },
  kind: { fontSize: 12, fontWeight: "800" },
  place: { marginHorizontal: 8, marginTop: 2, marginBottom: 2, borderRadius: 12, backgroundColor: "#F4F6FA", paddingVertical: 6 },
  placeHead: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, paddingVertical: 6 },
  pin: { width: 30, height: 30, borderRadius: 15, backgroundColor: C.deep, alignItems: "center", justifyContent: "center" },
  placeName: { fontSize: F.md, fontWeight: "900", color: C.ink },
  placeSub: { fontSize: 12, color: C.sub, marginTop: 1 },
  nearRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 50, paddingRight: 12, paddingVertical: 7 },
  nearName: { flexShrink: 1, fontSize: F.sm, fontWeight: "700", color: C.ink },
  nearMeta: { flex: 1, fontSize: 12, color: C.faint },
  placeAll: { paddingLeft: 50, paddingRight: 12, paddingVertical: 8 },
  placeAllText: { fontSize: F.sm, fontWeight: "800", color: C.deep },
  n: { fontSize: 12, color: C.faint, minWidth: 28, textAlign: "right" },
});
