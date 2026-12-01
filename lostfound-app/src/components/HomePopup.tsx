/**
 * 홈 안내 팝업 (공지·이벤트). 운영자 페이지 '팝업' 탭에서 켜고 끔
 *   - [오늘 하루 보지 않기] → 오늘은 다시 안 뜸 (내용이 바뀌면 version 이 올라서 새로 뜸)
 *   - [닫기] → 앱을 다시 열 때까지 안 뜸
 *   - 버튼을 누르면 앱 안 화면으로만 이동 (바깥 사이트로는 안 나감)
 */
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { localYmd } from "@/lib/format";
import { load, save } from "@/lib/storage";
import { C, F } from "@/lib/theme";
import type { SitePopup } from "@/lib/types";

const KEY = "popup_hide"; // { v: 버전, day: 'YYYY-MM-DD' }
const closed = new Set<number>(); // 이번에 앱을 켠 동안 [닫기] 한 버전

export function HomePopup({ popup }: { popup: SitePopup }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (closed.has(popup.version)) return;
    let alive = true;
    load<{ v: number; day: string }>(KEY).then((h) => {
      if (alive && !(h && h.v === popup.version && h.day === localYmd())) setShow(true);
    });
    return () => {
      alive = false;
    };
  }, [popup.version]);

  const close = () => {
    closed.add(popup.version);
    setShow(false);
  };
  const hideToday = () => {
    save(KEY, { v: popup.version, day: localYmd() });
    close();
  };
  const open = () => {
    close();
    const p = popup.linkPath;
    if (!p.startsWith("/") || p.startsWith("//")) return;
    // t: 같은 화면에 이미 있어도 조건(예: 기한 임박)을 다시 적용하게
    router.push(`${p}${p.includes("?") ? "&" : "?"}t=${Date.now()}` as never);
  };
  if (!show) return null;

  return (
    <Modal transparent animationType="fade" visible onRequestClose={close}>
      <Pressable style={st.back} onPress={close} accessibilityLabel="팝업 닫기">
        {/* 카드 안을 눌러도 닫히지 않게 */}
        <Pressable style={st.card} onPress={() => {}} accessibilityRole="alert">
          <View style={st.top}>
            <Text style={st.tag}>알림</Text>
            <Text style={st.title}>{popup.title}</Text>
            {!!popup.body && <Text style={st.body}>{popup.body}</Text>}
            {!!popup.linkLabel && !!popup.linkPath && (
              <Pressable onPress={open} style={({ pressed }) => [st.go, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                <Text style={st.goText}>{popup.linkLabel}</Text>
              </Pressable>
            )}
          </View>
          <View style={st.bottom}>
            <Pressable onPress={hideToday} style={st.btm} accessibilityRole="button">
              <Text style={st.btmText}>오늘 하루 보지 않기</Text>
            </Pressable>
            <View style={st.sep} />
            <Pressable onPress={close} style={st.btm} accessibilityRole="button">
              <Text style={[st.btmText, { color: C.ink, fontWeight: "800" }]}>닫기</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const st = StyleSheet.create({
  back: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", alignItems: "center", justifyContent: "center", padding: 24 },
  card: { width: "100%", maxWidth: 380, borderRadius: 18, backgroundColor: C.card, overflow: "hidden" },
  top: { padding: 24, paddingBottom: 20, gap: 10 },
  tag: { alignSelf: "flex-start", fontSize: 12, fontWeight: "900", color: "#D9480F", backgroundColor: "#FFF4E6", paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, overflow: "hidden" },
  title: { fontSize: F.xl, fontWeight: "900", color: C.ink, lineHeight: 30 },
  body: { fontSize: F.md, color: C.ink2, lineHeight: 23 },
  go: { marginTop: 8, backgroundColor: C.deep, borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  goText: { color: "#fff", fontWeight: "900", fontSize: F.md },
  bottom: { flexDirection: "row", borderTopWidth: 1, borderTopColor: C.line },
  btm: { flex: 1, paddingVertical: 15, alignItems: "center" },
  btmText: { fontSize: F.sm, color: C.sub },
  sep: { width: 1, backgroundColor: C.line },
});
