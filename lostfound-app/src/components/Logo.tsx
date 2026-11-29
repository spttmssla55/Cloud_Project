/** 다시찾기 로고 (주머니를 뒤지며 "?" 하는 사람) + 글자 */
import { Image, StyleSheet, Text, View } from "react-native";
import { SITE_NAME } from "@/lib/site";
import { C } from "@/lib/theme";

const MARK = require("../assets/logo-mark.png");

export function Logo({ size = 28, text = true }: { size?: number; text?: boolean }) {
  return (
    <View style={st.row} accessibilityRole="image" accessibilityLabel={SITE_NAME}>
      <Image source={MARK} style={{ width: size, height: size }} resizeMode="contain" />
      {text && (
        <Text style={[st.word, { fontSize: Math.round(size * 0.8) }]}>
          다시<Text style={{ color: C.brand }}>찾기</Text>
        </Text>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  word: { fontWeight: "900", color: C.ink, letterSpacing: -0.6 },
});
