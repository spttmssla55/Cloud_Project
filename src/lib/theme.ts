/**
 * 색과 글자 크기는 여기 한 곳에서 정한다.
 * 디자인 시안 A "분실물 보관 태그": 흰 바탕 + 먹색 글씨 + 남색 바탕 + 주황 포인트.
 * 가독성 기준: 본문 17, 진한 글자색, 버튼 높이 48 이상. (주황 위 흰 글씨도 읽히게 진한 주황 사용)
 */
import { Platform } from "react-native";
import type { Status } from "./types";

export const C = {
  bg: "#FFFFFF", // 바탕 흰색
  card: "#FFFFFF",
  line: "#E5E2DA",
  ink: "#16140F", // 글자색 (먹색)
  deep: "#1F3A5F", // 버튼·선택된 칩·위치 칸 바탕 (남색). 이 한 줄만 바꾸면 전체 색이 바뀜
  deepSoft: "#E3EAF3",
  ink2: "#3B382F",
  sub: "#6B675B",
  faint: "#A8A293",
  paper2: "#F3F1EC", // 사진 없는 칸, 눌린 탭 바탕 (아주 옅은 회색)
  brand: "#D9480F", // 태그 주황 (버튼·강조)
  brandDark: "#A8370B",
  brandSoft: "#FFE8DC",
  report: "#9A6200",
  reportSoft: "#FBEFD2",
  ok: "#1E7A4C",
  okSoft: "#DFF1E6",
  danger: "#B3261E",
  dangerSoft: "#FBE9E7",
};

export const F = { xs: 13, sm: 15, md: 17, lg: 19, xl: 23, xxl: 28 };

/** 고정폭 글꼴 (보관 번호 No. 표시용) */
export const MONO = {
  fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "ui-monospace, Menlo, Consolas, 'DejaVu Sans Mono', monospace" }),
};

export const STATUS_COLOR: Record<Status, { bg: string; fg: string }> = {
  보관중: { bg: C.okSoft, fg: C.ok },
  "현장에 있음": { bg: C.reportSoft, fg: C.report },
  "현장에 없음": { bg: C.paper2, fg: C.sub },
  "주인 찾음": { bg: C.paper2, fg: C.sub },
  "확인 중": { bg: C.brandSoft, fg: C.brandDark }, // 주인 확인 → 주운 분 확인 → 전달까지
  숨김: { bg: C.dangerSoft, fg: C.danger }, // 운영자가 숨김
  삭제됨: { bg: C.dangerSoft, fg: C.danger },
  "경찰서로 이동": { bg: C.okSoft, fg: C.ok }, // 주운 분이 경찰서에 맡겨서 경찰서 물건으로 합쳐짐
};
