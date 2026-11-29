/**
 * 앱 전체 틀: 아래 탭(목록·챗봇) 위에 상세 화면이 쌓이는 구조
 */
import { router, Stack } from "expo-router";
import { Pressable, Text } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { setupPwa } from "@/lib/push";
import { restoreSession } from "@/lib/store";
import { C, F } from "@/lib/theme";

/** 뒤로 버튼: 앞 화면이 있으면 뒤로, 주소로 바로 들어왔거나 새로 고침해서 앞 화면이 없으면 정한 화면으로 */
function back(fallback: string) {
  return function BackButton() {
    return (
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback as never))}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel="뒤로 가기"
        style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 6 }, pressed && { opacity: 0.6 }]}
      >
        <Text style={{ fontSize: 26, lineHeight: 28, color: C.ink, marginTop: -2 }}>‹</Text>
        <Text style={{ fontSize: F.md, fontWeight: "700", color: C.ink, marginLeft: 4 }}>뒤로</Text>
      </Pressable>
    );
  };
}

export default function RootLayout() {
  // 앱을 켜면 저장해 둔 로그인부터 불러온다
  useEffect(() => {
    restoreSession();
    setupPwa(); // 웹: 홈 화면에 추가 + 푸시 알림 준비 (휴대폰 앱은 아무것도 안 함)
  }, []);

  return (
    <>
      {/* 휴대폰이 다크 모드여도 밝은 화면으로 통일 (글자가 잘 보이게) */}
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: C.ink,
          headerStyle: { backgroundColor: C.bg },
          headerShadowVisible: false,
          headerTitleStyle: { fontWeight: "800" },
          contentStyle: { backgroundColor: C.bg },
          headerBackTitle: "뒤로",
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="item/[id]" options={{ title: "습득물 자세히", headerLeft: back("/items") }} />
        <Stack.Screen name="auth/login" options={{ title: "로그인", headerLeft: back("/my") }} />
        <Stack.Screen name="auth/signup" options={{ title: "회원가입", headerLeft: back("/my") }} />
        <Stack.Screen name="auth/find-id" options={{ title: "아이디 찾기", headerLeft: back("/my") }} />
        <Stack.Screen name="auth/find-password" options={{ title: "비밀번호 찾기", headerLeft: back("/my") }} />
        <Stack.Screen name="admin" options={{ title: "운영자 페이지", headerLeft: back("/my") }} />
        <Stack.Screen name="stats" options={{ title: "분실 통계", headerLeft: back("/") }} />
      </Stack>
    </>
  );
}
