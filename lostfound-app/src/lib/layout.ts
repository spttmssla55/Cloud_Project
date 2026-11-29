/**
 * 넓은 화면(PC 웹)용 배치 기준
 *   휴대폰·앱: 지금처럼 한 줄 화면 + 아래 탭
 *   PC 웹(가로 900px 이상): 왼쪽 메뉴 + 가운데 정렬된 넓은 화면, 홈·상세는 두 칸
 */
import { Platform, useWindowDimensions, type ViewStyle } from "react-native";

export const WIDE_MIN = 900;

export function useWide(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === "web" && width >= WIDE_MIN;
}

/** 내용을 가운데에 두고 너무 넓어지지 않게 (ScrollView 의 contentContainerStyle 에 같이 넣음) */
export const centered = (max: number): ViewStyle => ({ width: "100%", maxWidth: max, alignSelf: "center" });
