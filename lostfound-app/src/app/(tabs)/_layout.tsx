/**
 * 아래 탭 다섯 개: 홈 / 습득물 / 지도 / 챗봇 / 마이페이지
 */
import { Tabs } from "expo-router/js-tabs";
import { Icon, type IconName } from "@/components/Icon";
import { SITE_NAME } from "@/lib/site";
import { useApp } from "@/lib/store";
import { C, F } from "@/lib/theme";

const icon = (name: IconName) =>
  function TabIcon({ focused }: { focused: boolean }) {
    return <Icon name={name} size={22} color={focused ? C.deep : C.faint} />;
  };

export default function TabsLayout() {
  const unread = useApp((s) => s.notices.filter((n) => !n.read).length);
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: C.deep,
        tabBarInactiveTintColor: C.faint,
        tabBarLabelStyle: { fontSize: F.xs, fontWeight: "700" },
        tabBarStyle: { backgroundColor: C.card, borderTopColor: C.line },
        tabBarBadgeStyle: { backgroundColor: C.brand, color: "#fff", fontSize: 11, fontWeight: "800" },
        headerStyle: { backgroundColor: C.bg },
        headerShadowVisible: false,
        headerTitleStyle: { fontSize: F.lg, fontWeight: "900", color: C.ink },
        sceneStyle: { backgroundColor: C.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: SITE_NAME, headerShown: false, tabBarLabel: "홈", tabBarIcon: icon("home") }} />
      <Tabs.Screen name="items" options={{ title: "습득물", tabBarLabel: "습득물", tabBarIcon: icon("list") }} />
      <Tabs.Screen name="map" options={{ title: "지도", tabBarLabel: "지도", tabBarIcon: icon("map") }} />
      <Tabs.Screen name="chat" options={{ title: "AI봇 · 등록하고 찾기", tabBarLabel: "AI봇", tabBarIcon: icon("chat") }} />
      <Tabs.Screen
        name="my"
        options={{ title: "마이페이지", tabBarLabel: "마이", tabBarIcon: icon("user"), tabBarBadge: unread || undefined }}
      />
    </Tabs>
  );
}
