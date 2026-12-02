/**
 * 아이디 찾기
 *   가입한 이메일 → 메일로 온 인증번호 → 아이디 (메일 주인이 확인됐으니 가리지 않고 보여 줌)
 */
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { EmailVerify, LinkRow, st } from "@/components/auth";
import { Button } from "@/components/ui";
import { C } from "@/lib/theme";
import { centered } from "@/lib/layout";

export default function FindIdScreen() {
  const [found, setFound] = useState<{ email: string; loginId: string } | null>(null);
  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={[{ padding: 20, paddingBottom: 40 }, centered(520)]} keyboardShouldPersistTaps="handled">
      <Text style={st.h1}>아이디 찾기</Text>
      {found ? (
        <View style={st.doneBox}>
          <Text style={st.note}>{found.email} 로 가입한 아이디는</Text>
          <Text style={st.doneBig}>{found.loginId}</Text>
          <Button title="로그인하러 가기" onPress={() => router.dismissTo("/my")} style={{ alignSelf: "stretch", marginTop: 8 }} />
          <LinkRow links={[{ label: "비밀번호도 잊었어요", href: "/auth/find-password" }]} />
        </View>
      ) : (
        <>
          <Text style={st.lead}>가입할 때 인증한 이메일로 인증번호를 받으면 아이디를 바로 알려 드려요.</Text>
          <View style={st.form}>
            <EmailVerify purpose="find" label="가입한 이메일" onVerified={(r) => r && setFound({ email: r.email, loginId: r.loginId ?? "" })} />
          </View>
        </>
      )}
    </ScrollView>
  );
}
