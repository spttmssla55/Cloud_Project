/**
 * 탭 다섯 개: 홈 / 습득물 / 지도 / AI봇 / 마이
 *   휴대폰·앱: 아래 탭
 *   PC 웹(가로 900px 이상): 왼쪽 메뉴 (로고 · 메뉴 · 로그인한 이름)
 */
import { router, usePathname } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { useWide } from "@/lib/layout";
import { SITE_NAME } from "@/lib/site";
import { useApp } from "@/lib/store";
import { C, F } from "@/lib/theme";

const icon = (name: IconName) =>
  function TabIcon({ focused }: { focused: boolean }) {
    return <Icon name={name} size={22} color={focused ? C.deep : C.faint} />;
  };

/** PC 웹 왼쪽 메뉴 — 탭 바깥에 따로 그린다 (탭 막대를 옆으로 옮기는 방식은 버전에 따라 화면 클릭을 막을 수 있어서) */
const MENU: { path: string; label: string; icon: IconName }[] = [
  { path: "/", label: "홈", icon: "home" },
  { path: "/items", label: "습득물", icon: "list" },
  { path: "/map", label: "지도", icon: "map" },
  { path: "/chat", label: "AI봇", icon: "chat" },
  { path: "/my", label: "마이페이지", icon: "user" },
];
function SideNav() {
  const user = useApp((s) => s.user);
  const unread = useApp((s) => s.notices.filter((n) => !n.read).length);
  const path = usePathname();
  return (
    <View style={st.side}>
      <Pressable onPress={() => router.navigate("/")} style={st.brandRow} accessibilityRole="link">
        <View style={st.logo}>
          <View style={st.logoHole} />
        </View>
        <Text style={st.brand}>{SITE_NAME}</Text>
      </Pressable>
      <View style={{ gap: 4, marginTop: 24 }}>
        {MENU.map((m) => {
          const on = m.path === "/" ? path === "/" : path.startsWith(m.path);
          const badge = m.path === "/my" ? unread : 0;
          return (
            <Pressable key={m.path} onPress={() => router.navigate(m.path as never)} style={({ hovered }: { hovered?: boolean }) => [st.item, on && st.itemOn, !on && hovered && st.itemHover]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
              <Icon name={m.icon} size={20} color={on ? "#fff" : C.ink2} />
              <Text style={[st.itemText, on && { color: "#fff" }]}>{m.label}</Text>
              {badge > 0 && (
                <View style={st.badge}>
                  <Text style={st.badgeText}>{badge}</Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
      <View style={{ flex: 1 }} />
      <Pressable onPress={() => router.navigate("/my")} style={st.user} accessibilityRole="link">
        <View style={st.av}>
          <Text style={st.avText}>{user ? user.name.slice(0, 1) : "?"}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.userName} numberOfLines={1}>{user ? `${user.name}님` : "로그인하기"}</Text>
          <Text style={st.userSub} numberOfLines={1}>{user ? user.email || user.loginId : "알림·등록은 로그인 후"}</Text>
        </View>
      </Pressable>
    </View>
  );
}

export default function TabsLayout() {
  const unread = useApp((s) => s.notices.filter((n) => !n.read).length);
  const wide = useWide();
  const tabs = (
    <Tabs
      screenOptions={{
        // PC 웹은 왼쪽 메뉴를 따로 그리니 아래 탭은 숨김
        tabBarStyle: wide ? { display: "none" } : { backgroundColor: C.card, borderTopColor: C.line },
        tabBarActiveTintColor: C.deep,
        tabBarInactiveTintColor: C.faint,
        tabBarLabelStyle: { fontSize: F.xs, fontWeight: "700" },
        tabBarBadgeStyle: { backgroundColor: C.brand, color: "#fff", fontSize: 11, fontWeight: "800" },
        headerStyle: { backgroundColor: C.bg },
        headerShadowVisible: false,
        headerTitleStyle: { fontSize: wide ? F.xl : F.lg, fontWeight: "900", color: C.ink },
        headerTitleAlign: "left",
        sceneStyle: { backgroundColor: C.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: SITE_NAME, headerShown: false, tabBarLabel: "홈", tabBarIcon: icon("home") }} />
      <Tabs.Screen name="items" options={{ title: "습득물", tabBarLabel: "습득물", tabBarIcon: icon("list") }} />
      <Tabs.Screen name="map" options={{ title: "지도", tabBarLabel: "지도", tabBarIcon: icon("map") }} />
      <Tabs.Screen name="chat" options={{ title: "AI봇 · 등록하고 찾기", tabBarLabel: "AI봇", tabBarIcon: icon("chat") }} />
      <Tabs.Screen
        name="my"
        options={{ title: "마이페이지", tabBarLabel: wide ? "마이페이지" : "마이", tabBarIcon: icon("user"), tabBarBadge: unread || undefined }}
      />
    </Tabs>
  );
  if (!wide) return tabs;
  return (
    <View style={{ flex: 1, flexDirection: "row" }}>
      <SideNav />
      <View style={{ flex: 1, minWidth: 0 }}>{tabs}</View>
    </View>
  );
}

const st = StyleSheet.create({
  side: { width: 232, paddingHorizontal: 16, paddingVertical: 22, backgroundColor: C.card, borderRightWidth: 1, borderRightColor: C.line },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 8 },
  logo: { width: 26, height: 26, borderRadius: 7, backgroundColor: C.brand, justifyContent: "center", paddingLeft: 6 },
  logoHole: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.card },
  brand: { fontSize: 22, fontWeight: "900", color: C.ink, letterSpacing: -0.5 },
  item: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 11, borderRadius: 10 },
  itemOn: { backgroundColor: C.deep },
  itemHover: { backgroundColor: C.paper2 },
  itemText: { flex: 1, fontSize: F.md, fontWeight: "800", color: C.ink2 },
  badge: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: C.brand, alignItems: "center", justifyContent: "center" },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "900" },
  user: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: C.line },
  av: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.deep, alignItems: "center", justifyContent: "center" },
  avText: { color: "#fff", fontWeight: "900" },
  userName: { fontSize: F.sm, fontWeight: "800", color: C.ink },
  userSub: { fontSize: 12, color: C.sub },
});
