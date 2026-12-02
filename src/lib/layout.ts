/**
 * 넓은 화면(PC 웹)용 배치 기준
 *   휴대폰·앱: 지금처럼 한 줄 화면 + 아래 탭
 *   PC 웹(가로 900px 이상): 왼쪽 메뉴 + 가운데 정렬된 넓은 화면, 홈·상세는 두 칸
 */
import { Platform, useWindowDimensions, type ViewStyle } from "react-native";

export const WIDE_MIN = 900;
export const SIDE_W = 232; // PC 웹 왼쪽 메뉴 너비 (본문 폭 계산할 때 빼야 오른쪽이 안 잘림)

/** 본문에 실제로 쓸 수 있는 가로 폭 (PC 웹이면 왼쪽 메뉴를 뺌) */
export function useContentWidth(): number {
  const { width } = useWindowDimensions();
  return Platform.OS === "web" && width >= WIDE_MIN ? width - SIDE_W : width;
}

export function useWide(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === "web" && width >= WIDE_MIN;
}

/** 내용을 가운데에 두고 너무 넓어지지 않게 (ScrollView 의 contentContainerStyle 에 같이 넣음) */
export const centered = (max: number): ViewStyle => ({ width: "100%", maxWidth: max, alignSelf: "center" });
