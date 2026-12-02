/**
 * 선 아이콘 (이모지 대신). 추가 라이브러리 없이 View 선으로 그린다 → 웹·안드로이드·아이폰 모두 똑같이 보임.
 * 24×24 칸 기준, size 로 크기 조절
 */
import { View, type ViewStyle } from "react-native";
import { C } from "@/lib/theme";

export type IconName = "home" | "list" | "map" | "chat" | "user" | "pin" | "search" | "chart" | "lock" | "bell" | "camera" | "chevron";

export function Icon({ name, size = 24, color = C.ink }: { name: IconName; size?: number; color?: string }) {
  const k = size / 24;
  const w = Math.max(1.5, 2 * k); // 선 굵기
  const abs = (st: ViewStyle): ViewStyle => ({ position: "absolute", borderColor: color, ...st });
  const n = (v: number) => v * k;
  let parts: ViewStyle[] = [];
  switch (name) {
    case "home":
      parts = [
        abs({ left: n(6), top: n(3.5), width: n(12), height: n(12), borderLeftWidth: w, borderTopWidth: w, transform: [{ rotate: "45deg" }] }),
        abs({ left: n(5), top: n(11), width: n(14), height: n(10), borderLeftWidth: w, borderRightWidth: w, borderBottomWidth: w }),
        abs({ left: n(10), top: n(15), width: n(4), height: n(6), borderLeftWidth: w, borderRightWidth: w, borderTopWidth: w }),
      ];
      break;
    case "list":
      parts = [4, 11, 18].map((t, i) => ({ position: "absolute", left: n(4), top: n(t), width: n(i === 2 ? 11 : 16), height: w, borderRadius: w, backgroundColor: color }));
      break;
    case "map":
      parts = [
        abs({ left: n(3), top: n(5), width: n(18), height: n(15), borderWidth: w, borderRadius: n(2) }),
        abs({ left: n(9), top: n(5), width: 0, height: n(15), borderLeftWidth: w }),
        abs({ left: n(15), top: n(5), width: 0, height: n(15), borderLeftWidth: w }),
      ];
      break;
    case "chat":
      parts = [
        abs({ left: n(3), top: n(4), width: n(18), height: n(13), borderWidth: w, borderRadius: n(4) }),
        { position: "absolute", left: n(6), top: n(15), width: n(5), height: n(5), borderLeftWidth: w, borderBottomWidth: w, borderColor: color, backgroundColor: "transparent", transform: [{ skewY: "-35deg" }] },
      ];
      break;
    case "user":
      parts = [
        abs({ left: n(8), top: n(3), width: n(8), height: n(8), borderWidth: w, borderRadius: n(4) }),
        abs({ left: n(4), top: n(14), width: n(16), height: n(9), borderWidth: w, borderBottomWidth: 0, borderTopLeftRadius: n(8), borderTopRightRadius: n(8) }),
      ];
      break;
    case "pin":
      parts = [
        abs({ left: n(5), top: n(2), width: n(14), height: n(14), borderWidth: w, borderTopLeftRadius: n(7), borderTopRightRadius: n(7), borderBottomLeftRadius: n(7), transform: [{ rotate: "45deg" }] }),
        { position: "absolute", left: n(10), top: n(7), width: n(4), height: n(4), borderRadius: n(2), backgroundColor: color },
      ];
      break;
    case "search":
      parts = [
        abs({ left: n(3), top: n(3), width: n(14), height: n(14), borderWidth: w, borderRadius: n(7) }),
        { position: "absolute", left: n(15), top: n(18), width: n(7), height: w, borderRadius: w, backgroundColor: color, transform: [{ rotate: "45deg" }] },
      ];
      break;
    case "chart":
      parts = [
        { position: "absolute", left: n(4), top: n(12), width: n(4), height: n(9), backgroundColor: color, borderRadius: 1 },
        { position: "absolute", left: n(10), top: n(5), width: n(4), height: n(16), backgroundColor: color, borderRadius: 1 },
        { position: "absolute", left: n(16), top: n(9), width: n(4), height: n(12), backgroundColor: color, borderRadius: 1 },
      ];
      break;
    case "lock":
      parts = [
        abs({ left: n(7), top: n(3), width: n(10), height: n(10), borderWidth: w, borderBottomWidth: 0, borderTopLeftRadius: n(5), borderTopRightRadius: n(5) }),
        { position: "absolute", left: n(4), top: n(10), width: n(16), height: n(11), borderRadius: n(2.5), backgroundColor: color },
      ];
      break;
    case "bell":
      parts = [
        abs({ left: n(5), top: n(3), width: n(14), height: n(15), borderWidth: w, borderBottomWidth: 0, borderTopLeftRadius: n(7), borderTopRightRadius: n(7) }),
        { position: "absolute", left: n(3), top: n(17), width: n(18), height: w, borderRadius: w, backgroundColor: color },
        { position: "absolute", left: n(10), top: n(19.5), width: n(4), height: n(2.5), borderBottomLeftRadius: n(2), borderBottomRightRadius: n(2), backgroundColor: color },
      ];
      break;
    case "camera":
      parts = [
        abs({ left: n(2), top: n(6), width: n(20), height: n(15), borderWidth: w, borderRadius: n(3) }),
        abs({ left: n(8), top: n(9), width: n(8), height: n(8), borderWidth: w, borderRadius: n(4) }),
        { position: "absolute", left: n(7), top: n(3), width: n(8), height: n(4), borderTopLeftRadius: n(1.5), borderTopRightRadius: n(1.5), backgroundColor: color },
      ];
      break;
    case "chevron":
      parts = [abs({ left: n(6), top: n(7), width: n(9), height: n(9), borderRightWidth: w, borderTopWidth: w, transform: [{ rotate: "45deg" }] })];
      break;
  }
  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      {parts.map((p, i) => (
        <View key={i} style={p} />
      ))}
    </View>
  );
}
