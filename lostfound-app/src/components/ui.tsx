/**
 * 여러 화면에서 같이 쓰는 작은 부품들
 */
import { router } from "expo-router";
import { Image, Pressable, StyleSheet, Text, View, type PressableProps, type ImageStyle, type StyleProp, type ViewStyle } from "react-native";
import { Icon } from "@/components/Icon";
import { SOURCE_LABEL, categoryName, hasPhoto, relDate, tagNo, urgency } from "@/lib/format";
import { C, F, MONO, STATUS_COLOR } from "@/lib/theme";
import type { FoundItem } from "@/lib/types";

/** 사진 (없으면 종류별 그림) */
export function Thumb({ item, size = 88, uri }: { item: FoundItem; size?: number | "full"; uri?: string }) {
  const src = uri ?? (hasPhoto(item.fdFilePathImg) ? item.fdFilePathImg : undefined);
  // 사진이 없으면 큰 칸 대신 낮은 띠로 (빈 칸이 화면을 다 차지하지 않게)
  const box: ViewStyle & ImageStyle = size === "full" ? { width: "100%", aspectRatio: src ? 4 / 3 : 16 / 6 } : { width: size, height: size };
  const font = size === "full" ? 30 : Math.min(20, Math.max(13, Math.round((size as number) * 0.16)));
  const radius = size === "full" ? 0 : 10;
  if (src && item.photoBlur) {
    // 주인 확인 전: 흐리게 + 자물쇠 (사진 속 세부가 주인 확인의 답이라서)
    const small = size !== "full" && (size as number) < 120;
    return (
      <View style={[box as ViewStyle, { borderRadius: radius, overflow: "hidden" }]}>
        <Image source={{ uri: src }} blurRadius={small ? 6 : 14} style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.15 }] }]} accessibilityLabel={`${item.fdPrdtNm} (흐린 사진)`} />
        <View style={s.blurTag}>
          <Icon name="lock" size={small ? 12 : 16} color="#fff" />
          {!small && <Text style={s.blurText}>선명한 사진은 주인 확인 후</Text>}
        </View>
      </View>
    );
  }
  return src ? (
    <Image source={{ uri: src }} style={[box as ImageStyle, { borderRadius: radius }]} accessibilityLabel={item.fdPrdtNm} />
  ) : (
    // 사진이 없으면 분류 이름을 크게 (이모지 대신)
    <View style={[box as ViewStyle, s.thumbEmpty, { borderRadius: radius }]}>
      <Text style={[s.thumbCat, { fontSize: font }]} numberOfLines={1}>{categoryName(item.prdtClNm)}</Text>
    </View>
  );
}

export function Badge({ text, bg, fg }: { text: string; bg: string; fg: string }) {
  return (
    <View style={[s.badge, { backgroundColor: bg }]}>
      <Text style={[s.badgeText, { color: fg }]}>{text}</Text>
    </View>
  );
}

export function SourceBadge({ source }: { source: FoundItem["source"] }) {
  return source === "user" ? (
    <Badge text={SOURCE_LABEL.user} bg={C.reportSoft} fg={C.report} />
  ) : (
    <Badge text={SOURCE_LABEL[source]} bg={C.paper2} fg={C.ink2} />
  );
}

export function StatusBadge({ status }: { status: FoundItem["status"] }) {
  return <Badge text={status} {...STATUS_COLOR[status]} />;
}

/** 목록 카드: 보관 태그 모양 (왼쪽 사진 | 절취선 | 번호·이름·장소) */
export function ItemCard({ item }: { item: FoundItem }) {
  const where = item.source === "user" ? item.currentPlace ?? item.depPlace : item.depPlace;
  const urg = urgency(item); // 보관 기한 30일 안이면 남은 날 표시 (7일 이하는 빨간색)
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/item/[id]", params: { id: item.atcId, sn: item.fdSn } })}
      style={({ pressed }) => [s.card, urg?.hot && { borderColor: C.danger }, pressed && { opacity: 0.75 }]}
      accessibilityRole="button"
      accessibilityLabel={`${item.fdPrdtNm}, ${where}, ${relDate(item.fdYmd)}`}
    >
      <View style={s.cardPhoto}>
        <Thumb item={item} size={96} />
      </View>
      <View style={s.hole} />
      <View style={s.cardBody}>
        <View style={s.cardTop}>
          <Text style={[s.no, MONO]}>{tagNo(item.atcId)}</Text>
          <Text style={s.date}>{relDate(item.fdYmd)}</Text>
        </View>
        <Text style={s.title} numberOfLines={1}>{item.fdPrdtNm}</Text>
        <View style={s.whereRow}>
          <Icon name="pin" size={14} color={C.sub} />
          <Text style={s.where} numberOfLines={1}>{where}</Text>
        </View>
        <View style={s.badges}>
          <SourceBadge source={item.source} />
          {item.status !== "보관중" && <StatusBadge status={item.status} />}
        </View>
        {urg && <DeadlineLine urg={urg} />}
        {item.match && <MatchBars match={item.match} />}
      </View>
    </Pressable>
  );
}

/** 왜 비슷한지: 항목별 일치도 막대 (종류·색·이름·날짜·장소·사진) + 전체 점수 */
const MATCH_LABEL: [string, string][] = [["kind", "종류"], ["color", "색"], ["name", "이름"], ["date", "날짜"], ["place", "장소"], ["photo", "사진"]];
export function MatchBars({ match }: { match: NonNullable<FoundItem["match"]> }) {
  const tone = match.score >= 75 ? C.ok : match.score >= 55 ? C.brand : C.sub;
  return (
    <View style={s.mWrap} accessibilityLabel={`일치도 ${match.score}점`}>
      <View style={s.mHead}>
        <Text style={[s.mScore, { color: tone }]}>일치도 {match.score}점</Text>
        {!!match.reason && <Text style={s.mReason} numberOfLines={1}>{match.reason}</Text>}
      </View>
      <View style={s.mRow}>
        {MATCH_LABEL.map(([k, label]) => {
          const v = match.parts[k as keyof typeof match.parts];
          return (
            <View key={k} style={s.mCell}>
              <View style={s.mTrack}>
                {v != null && <View style={[s.mFill, { width: `${Math.round(Number(v) * 100)}%`, backgroundColor: Number(v) >= 0.7 ? C.ok : Number(v) >= 0.4 ? C.brand : C.faint }]} />}
              </View>
              <Text style={s.mLabel}>{v == null ? `${label} -` : label}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** 보관 기한 임박 한 줄 (카드 아래) */
export function DeadlineLine({ urg }: { urg: NonNullable<ReturnType<typeof urgency>> }) {
  return (
    <View style={[s.dl, urg.hot ? s.dlHot : s.dlSoon]}>
      <Text style={[s.dlD, { color: urg.hot ? "#fff" : C.brandDark }]}>{urg.left === 0 ? "D-DAY" : `D-${urg.left}`}</Text>
      <Text style={[s.dlText, { color: urg.hot ? "#fff" : C.brandDark }]} numberOfLines={1}>{urg.text}</Text>
    </View>
  );
}

/** 쇼핑앱처럼 두 줄 격자 카드: 사진이 크게, 아래에 이름·장소 */
export function ProductCard({ item, width }: { item: FoundItem; width: number }) {
  const where = item.source === "user" ? item.currentPlace ?? item.depPlace : item.depPlace;
  const urg = urgency(item);
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/item/[id]", params: { id: item.atcId, sn: item.fdSn } })}
      style={({ pressed }) => [{ width }, pressed && { opacity: 0.75 }]}
      accessibilityRole="button"
      accessibilityLabel={`${item.fdPrdtNm}, ${where}, ${relDate(item.fdYmd)}${urg ? `, ${urg.text}` : ""}`}
    >
      <View style={[s.pPhoto, urg?.hot && { borderColor: C.danger, borderWidth: 2 }]}>
        <Thumb item={item} size={width - (urg?.hot ? 4 : 2)} />
        {urg && (
          <View style={[s.pBadge, { backgroundColor: urg.hot ? C.danger : C.brand }]}>
            <Text style={s.pBadgeText}>{urg.left === 0 ? "오늘 마감" : `마감 D-${urg.left}`}</Text>
          </View>
        )}
        {item.source === "user" && (
          <View style={[s.pBadge, s.pUser]}>
            <Text style={[s.pBadgeText, { color: C.report }]}>사용자 제보</Text>
          </View>
        )}
      </View>
      <Text style={s.pName} numberOfLines={1}>{item.fdPrdtNm}</Text>
      <Text style={s.pWhere} numberOfLines={1}>{where}</Text>
      <Text style={s.pDate}>
        {relDate(item.fdYmd)}
        {item.clrNm ? ` · ${item.clrNm}` : ""}
      </Text>
    </Pressable>
  );
}

/** 큰 버튼 (높이 52) */
export function Button({
  title,
  kind = "primary",
  style,
  textColor,
  ...rest
}: PressableProps & { title: string; kind?: "primary" | "ink" | "line"; style?: StyleProp<ViewStyle>; textColor?: string }) {
  const primary = kind !== "line";
  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [s.btn, kind === "ink" ? s.btnInk : primary ? s.btnPrimary : s.btnLine, pressed && { opacity: 0.75 }, rest.disabled && { opacity: 0.4 }, style]}
      {...rest}
    >
      <Text style={[s.btnText, { color: textColor ?? (primary ? "#fff" : C.ink) }]}>{title}</Text>
    </Pressable>
  );
}

/** 동그란 선택 칩 */
export function Chip({ label, on, onPress, disabled }: { label: string; on?: boolean; onPress?: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: on, disabled }}
      style={[s.chip, on && s.chipOn, disabled && { opacity: 0.35 }]}
    >
      <Text style={[s.chipText, on && { color: "#fff" }]}>{label}</Text>
    </Pressable>
  );
}

export const s = StyleSheet.create({
  mWrap: { marginTop: 6, gap: 4 },
  mHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  mScore: { fontSize: 12, fontWeight: "900" },
  mReason: { flex: 1, fontSize: 11, color: C.sub },
  mRow: { flexDirection: "row", gap: 4 },
  mCell: { flex: 1, gap: 2 },
  mTrack: { height: 5, borderRadius: 3, backgroundColor: C.paper2, overflow: "hidden" },
  mFill: { height: 5, borderRadius: 3 },
  mLabel: { fontSize: 10, color: C.sub, textAlign: "center" },
  blurTag: { position: "absolute", left: 8, bottom: 8, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: "rgba(15,23,42,0.6)", borderRadius: 8, paddingHorizontal: 7, paddingVertical: 4 },
  blurText: { color: "#fff", fontSize: 12, fontWeight: "800" },
  thumbEmpty: { backgroundColor: C.paper2, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  thumbCat: { fontWeight: "800", color: C.sub, letterSpacing: -0.3 },
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontSize: F.xs, fontWeight: "700" },
  badges: { flexDirection: "row", gap: 6, flexWrap: "wrap", marginTop: 8 },
  card: {
    flexDirection: "row",
    backgroundColor: C.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.line,
    overflow: "hidden",
  },
  cardPhoto: { padding: 8, backgroundColor: C.paper2, borderRightWidth: 1.5, borderRightColor: C.line, borderStyle: "dashed", justifyContent: "center" },
  hole: { position: "absolute", left: 107, top: "50%", marginTop: -6, width: 12, height: 12, borderRadius: 6, backgroundColor: C.bg, borderWidth: 1, borderColor: C.line },
  cardBody: { flex: 1, minWidth: 0, paddingVertical: 12, paddingLeft: 16, paddingRight: 14 },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  no: { fontSize: 12, color: C.sub, letterSpacing: 1 },
  title: { fontSize: F.lg, fontWeight: "800", color: C.ink, marginTop: 2, letterSpacing: -0.3 },
  sub: { fontSize: F.sm, color: C.sub, marginTop: 1 },
  whereRow: { flexDirection: "row", alignItems: "center", marginTop: 5, gap: 5 },
  where: { flex: 1, fontSize: F.sm, color: C.ink2 },
  date: { fontSize: F.xs, color: C.sub, fontWeight: "600" },
  dl: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  dlHot: { backgroundColor: C.danger },
  dlSoon: { backgroundColor: C.brandSoft },
  dlD: { fontSize: F.sm, fontWeight: "900" },
  dlText: { flex: 1, fontSize: F.xs, fontWeight: "800" },
  pPhoto: { borderRadius: 12, overflow: "hidden", borderWidth: 1, borderColor: C.line, backgroundColor: C.paper2 },
  pBadge: { position: "absolute", left: 8, top: 8, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 },
  pUser: { left: undefined, right: 8, backgroundColor: C.reportSoft },
  pBadgeText: { fontSize: 12, fontWeight: "900", color: "#fff" },
  pName: { fontSize: F.md, fontWeight: "800", color: C.ink, marginTop: 8 },
  pWhere: { fontSize: F.xs, color: C.ink2, marginTop: 2 },
  pDate: { fontSize: 12, color: C.sub, marginTop: 2 },
  btn: { minHeight: 52, borderRadius: 14, paddingHorizontal: 18, alignItems: "center", justifyContent: "center" },
  btnPrimary: { backgroundColor: C.brand },
  btnInk: { backgroundColor: C.deep },
  btnLine: { backgroundColor: "transparent", borderWidth: 1.5, borderColor: C.deep },
  btnText: { fontSize: F.md, fontWeight: "800" },
  chip: {
    minHeight: 40,
    paddingHorizontal: 15,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: C.deep,
    backgroundColor: C.card,
    justifyContent: "center",
  },
  chipOn: { backgroundColor: C.deep, borderColor: C.deep },
  chipText: { fontSize: F.sm, fontWeight: "700", color: C.ink },
});
