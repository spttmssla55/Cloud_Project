/**
 * 마이페이지: 로그인 / 알림 / 내가 등록한 습득물 / 내가 잃어버린 물건
 */
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { EmailVerify, LoginForm, PasswordField } from "@/components/auth";
import { Button, ItemCard } from "@/components/ui";
import { apiChangePassword, apiLinkEmail, apiMailNotify, apiPushTest, IS_MOCK } from "@/lib/api";
import { enablePush, pushEnabled } from "@/lib/push";
import { localYmd, relDate, timeText } from "@/lib/format";
import { useAutoRefresh } from "@/lib/autoRefresh";
import { logout, markLostFound, readAllNotices, refreshMe, useApp, deleteNotices } from "@/lib/store";
import { C, F } from "@/lib/theme";
import { centered } from "@/lib/layout";
import type { FoundItem, LostItem } from "@/lib/types";
import { ask, notify } from "@/lib/dialog";

export default function MyScreen() {
  const user = useApp((s) => s.user);
  // 로그인 안 했으면 로그인 폼 (아래에 회원가입 · 아이디 찾기 · 비밀번호 찾기)
  return user ? <MyPage /> : <LoginForm />;
}

/* ───── 푸시 알림 ───── */
function PushCard() {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    pushEnabled().then(setOn).catch(() => setOn(false));
  }, []);
  async function turnOn() {
    setBusy(true);
    try {
      const err = await enablePush();
      if (err) return notify("알림을 켜지 못했어요", err);
      setOn(true);
      await apiPushTest();
      notify("알림을 켰어요", "시험 알림을 보냈어요. 잠시 뒤 알림이 오는지 확인해 보세요.");
    } catch (e) {
      notify("알림을 켜지 못했어요", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={st.pushCard}>
      <Text style={st.pushTitle}>{on ? "이 기기로 알림 받는 중" : "푸시 알림 꺼짐"}</Text>
      <Text style={st.pushSub}>
        {on
          ? "비슷한 물건이 들어오거나, 보관 기한이 다가오거나, 주인 확인 결과가 나오면 바로 알려 드려요."
          : "앱을 안 열어도 비슷한 물건이 들어오면 바로 알려 드려요. 전화번호는 필요 없어요."}
      </Text>
      {on ? (
        <Button title="시험 알림 보내기" kind="line" disabled={busy} onPress={() => apiPushTest().then(() => notify("보냈어요", "잠시 뒤 알림을 확인해 보세요.")).catch((e) => notify("보내지 못했어요", (e as Error).message))} />
      ) : (
        <Button title={busy ? "켜는 중…" : "알림 켜기"} disabled={busy || on === null} onPress={turnOn} />
      )}
    </View>
  );
}

/* ───── 이메일 (알림 메일 · 예전 계정은 메일 등록) ───── */
function EmailCard() {
  const user = useApp((s) => s.user)!;
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  async function toggle() {
    setBusy(true);
    try {
      await apiMailNotify(!user.mailNotify);
      await refreshMe();
    } catch (e) {
      notify("바꾸지 못했어요", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (user.email) {
    return (
      <View style={st.pushCard}>
        <Text style={st.pushTitle}>{user.mailNotify ? "알림 메일 받는 중" : "알림 메일 꺼짐"}</Text>
        <Text style={st.pushSub}>{user.email} · 비슷한 물건, 보관 기한, 주인 확인 결과를 메일로도 알려 드려요.</Text>
        <Button title={user.mailNotify ? "알림 메일 끄기" : "알림 메일 켜기"} kind="line" disabled={busy} onPress={toggle} />
      </View>
    );
  }
  return (
    <View style={st.pushCard}>
      <Text style={st.pushTitle}>이메일을 등록해 주세요</Text>
      <Text style={st.pushSub}>이메일 없이 가입한 계정이에요. 등록하면 알림을 메일로 받고, 아이디·비밀번호도 메일로 찾을 수 있어요.</Text>
      {adding ? (
        <EmailVerify
          purpose="link"
          onVerified={async (r) => {
            if (!r) return;
            try {
              await apiLinkEmail(r.emailToken);
              await refreshMe();
              notify("이메일을 등록했어요", r.email);
            } catch (e) {
              notify("등록하지 못했어요", (e as Error).message);
            }
          }}
        />
      ) : (
        <Button title="이메일 등록하기" onPress={() => setAdding(true)} />
      )}
    </View>
  );
}

/* ───── 비밀번호 바꾸기 (로그인한 상태) ───── */
function PasswordCard() {
  const [open, setOpen] = useState(false);
  const [cur, setCur] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const reset = () => (setCur(""), setPw(""), setPw2(""), setErr(""));
  async function save() {
    setBusy(true);
    setErr("");
    try {
      await apiChangePassword({ current: cur, password: pw, password2: pw2 });
      notify("비밀번호를 바꿨어요", "다음에 로그인할 때 새 비밀번호를 쓰세요.");
      reset();
      setOpen(false);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={st.pushCard}>
      <Text style={st.pushTitle}>비밀번호</Text>
      {!open ? (
        <>
          <Text style={st.pushSub}>지금 비밀번호를 알면 여기서 바로 바꿀 수 있어요. 잊어버렸으면 로그아웃한 뒤 ‘비밀번호 찾기’를 이용하세요.</Text>
          <Button title="비밀번호 바꾸기" kind="line" onPress={() => setOpen(true)} />
        </>
      ) : (
        <View style={{ gap: 10 }}>
          <PasswordField label="지금 비밀번호" value={cur} onChangeText={setCur} placeholder="지금 쓰는 비밀번호" />
          <PasswordField label="새 비밀번호" value={pw} onChangeText={setPw} placeholder="영어와 숫자를 섞어 8~30자" />
          <PasswordField label="새 비밀번호 확인" value={pw2} onChangeText={setPw2} placeholder="한 번 더" returnKeyType="go" onSubmitEditing={save} />
          {!!err && <Text style={st.error}>{err}</Text>}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button title="취소" kind="line" style={{ flex: 1 }} onPress={() => (reset(), setOpen(false))} />
            <Button title={busy ? "바꾸는 중…" : "바꾸기"} style={{ flex: 2 }} disabled={busy || !cur || pw.length < 8 || !pw2} onPress={save} />
          </View>
        </View>
      )}
    </View>
  );
}

/* ───── 마이페이지 ───── */
type Tab = "notice" | "lost" | "items" | "claims" | "settings";

function MyPage() {
  const user = useApp((s) => s.user)!;
  const notices = useApp((s) => s.notices);
  const lost = useApp((s) => s.lost);
  const myItems = useApp((s) => s.myItems) as (FoundItem & { pendingClaims?: number })[];
  const claims = useApp((s) => s.claims);
  const meError = useApp((s) => s.meError);
  const unread = notices.filter((n) => !n.read).length;
  const pending = myItems.reduce((n, it) => n + (it.pendingClaims ?? 0), 0);
  const [tab, setTab] = useState<Tab>("notice");

  // 화면에 들어올 때마다 서버에서 새로 가져오기 (새 알림 확인)
  useFocusEffect(
    useCallback(() => {
      refreshMe();
    }, []),
  );
  // 보고 있는 동안: 물건 상태가 바뀌면 바로, 아니어도 20초마다 (새 알림·확인 요청)
  useAutoRefresh(refreshMe, 20000);

  // 알림 탭을 보면 읽은 것으로 처리 (조금 뒤에, 새 알림 표시를 한 번은 보게)
  useFocusEffect(
    useCallback(() => {
      if (!unread || tab !== "notice") return;
      const t = setTimeout(readAllNotices, 2500);
      return () => clearTimeout(t);
    }, [unread, tab]),
  );

  const tabs: { key: Tab; label: string; badge?: number }[] = [
    { key: "notice", label: "알림", badge: unread },
    { key: "lost", label: "분실물", badge: lost.filter((l) => l.status === "찾는 중").length || undefined },
    { key: "items", label: "내 제보", badge: pending },
    { key: "claims", label: "확인 요청", badge: claims.filter((c) => c.status === "대기").length },
    { key: "settings", label: "설정" },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* 프로필 + 요약 숫자 */}
      <View style={st.head}>
        <View style={st.profile}>
          <View style={st.avatar}>
            <Text style={{ color: "#fff", fontSize: 20, fontWeight: "800" }}>{user.name.slice(0, 1)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={st.name}>{user.name}님</Text>
            <Text style={st.email}>{user.email || `아이디 ${user.loginId}`}</Text>
          </View>
          {user.role === "admin" && (
            <Pressable onPress={() => router.push("/admin")} style={st.adminChip} accessibilityRole="button">
              <Text style={st.adminChipText}>운영자</Text>
            </Pressable>
          )}
          <Pressable onPress={() => ask("로그아웃할까요?", undefined, "로그아웃", logout)} style={st.logoutChip} accessibilityRole="button" accessibilityLabel="로그아웃">
            <Text style={st.logoutText}>로그아웃</Text>
          </Pressable>
        </View>
        <View style={st.summary}>
          <Stat n={lost.filter((l) => l.status === "찾는 중").length} label="찾는 중" onPress={() => setTab("lost")} />
          <Stat n={myItems.length} label="내 제보" cut onPress={() => setTab("items")} />
          <Stat n={claims.filter((c) => c.status === "찾음").length + lost.filter((l) => l.status === "찾음").length} label="찾은 물건" cut />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.tabs}>
          {tabs.map((t) => (
            <Pressable key={t.key} onPress={() => setTab(t.key)} style={[st.tab, tab === t.key && st.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: tab === t.key }}>
              <Text style={[st.tabText, tab === t.key && st.tabTextOn]}>{t.label}</Text>
              {!!t.badge && <Text style={st.badge}>{t.badge}</Text>}
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={[{ padding: 16, paddingBottom: 40 }, centered(820)]}>
        {/* 서버에서 못 불러왔으면 이유를 보여 준다 */}
        {!!meError && (
          <Pressable onPress={() => refreshMe()} style={st.errBox} accessibilityRole="button">
            <Text style={st.errTitle}>마이페이지를 불러오지 못했어요</Text>
            <Text style={st.errText}>{meError}</Text>
            <Text style={st.errRetry}>눌러서 다시 시도 ↻</Text>
          </Pressable>
        )}

        {tab === "notice" &&
          (notices.length === 0 ? (
            <Empty text="아직 알림이 없어요. 잃어버린 물건과 비슷한 습득물이 등록되면 여기에 알려 드려요." />
          ) : (
            <>
              <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
                <Pressable onPress={() => ask("알림을 모두 지울까요?", "지운 알림은 다시 볼 수 없어요.", "모두 지우기", () => deleteNotices("all"))} hitSlop={8} accessibilityRole="button">
                  <Text style={st.clearAll}>모두 지우기</Text>
                </Pressable>
              </View>
              {notices.map((n) => (
                <Pressable
                  key={n.id}
                  onPress={() => n.itemId && router.push({ pathname: "/item/[id]", params: { id: n.itemId, sn: "1" } })}
                  style={[st.notice, !n.read && { borderColor: C.deep }]}
                >
                  {!n.read && <View style={st.unreadDot} />}
                  <View style={{ flex: 1 }}>
                    <Text style={st.noticeText}>{n.text}</Text>
                    <Text style={st.small}>{timeText(n.at)}</Text>
                  </View>
                  <Pressable onPress={() => deleteNotices([n.id])} hitSlop={10} style={st.noticeX} accessibilityRole="button" accessibilityLabel="이 알림 지우기">
                    <Text style={st.noticeXText}>✕</Text>
                  </Pressable>
                </Pressable>
              ))}
            </>
          ))}

        {tab === "lost" && (
          <>
            <Text style={st.keywordHint}>‘찾는 중’인 물건은 알림 구독이에요. 같은 종류·같은 색 물건이 새로 들어오면 자동으로 알려 드려요.</Text>
            {lost.length === 0 ? (
              <Empty text="챗봇에 “잃어버렸어요”라고 말하면 여기에 등록돼요." action="챗봇으로 찾기" onAction={() => router.push({ pathname: "/chat", params: { start: "lost" } })} />
            ) : (
              lost.map((l) => <LostCard key={l.id} lost={l} />)
            )}
          </>
        )}

        {tab === "items" &&
          (myItems.length === 0 ? (
            <Empty text="주운 물건을 챗봇으로 등록하면 여기에 모여요." action="주운 물건 등록하기" onAction={() => router.push({ pathname: "/chat", params: { start: "found" } })} />
          ) : (
            myItems.map((it) => (
              <View key={it.atcId} style={{ marginBottom: 10 }}>
                {!!it.pendingClaims && (
                  <Pressable onPress={() => router.push({ pathname: "/item/[id]", params: { id: it.atcId, sn: "1" } })} style={st.pendingBar}>
                    <Text style={st.pendingText}>주인 확인 요청 {it.pendingClaims}건 — 눌러서 답을 확인해 주세요 ›</Text>
                  </Pressable>
                )}
                <ItemCard item={it} />
              </View>
            ))
          ))}

        {tab === "claims" &&
          (claims.length === 0 ? (
            <Empty text="물건 화면에서 [제 물건이에요]를 누르면 진행 상황이 여기에 보여요." />
          ) : (
            claims.map((c) => (
              <Pressable key={c.id} onPress={() => router.push({ pathname: "/item/[id]", params: { id: c.itemId, sn: "1" } })} style={st.claimRow}>
                <View style={{ flex: 1 }}>
                  <Text style={st.claimItem}>{c.item}</Text>
                  <Text style={st.small}>{timeText(c.at)}</Text>
                </View>
                <Text style={[st.step, c.status === "찾음" ? { color: C.ok } : c.status === "못찾음" ? { color: C.sub } : { color: C.brand }]}>{c.step}</Text>
              </Pressable>
            ))
          ))}

        {tab === "settings" && (
          <>
            {!IS_MOCK && <PushCard />}
            {!IS_MOCK && <EmailCard />}
            <View style={st.pushCard}>
              <Text style={st.pushTitle}>계정</Text>
              <Text style={st.pushSub}>닉네임 {user.name} · 아이디 {user.loginId}</Text>
              <Button title="로그아웃" kind="line" onPress={() => ask("로그아웃할까요?", undefined, "로그아웃", logout)} />
            </View>
            {!IS_MOCK && <PasswordCard />}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Stat({ n, label, cut, onPress }: { n: number; label: string; cut?: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={[st.stat, cut && st.statCut]}>
      <Text style={st.statN}>{n}</Text>
      <Text style={st.statL}>{label}</Text>
    </Pressable>
  );
}

function LostCard({ lost }: { lost: LostItem }) {
  const [open, setOpen] = useState(false);
  const matches = lost.matches ?? [];
  const done = lost.status === "찾음";
  return (
    <View style={[st.lost, done && { opacity: 0.6 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={st.lostTitle}>{lost.color} {lost.kind}</Text>
        <View style={[st.pill, { backgroundColor: done ? C.okSoft : C.reportSoft }]}>
          <Text style={{ fontSize: F.xs, fontWeight: "700", color: done ? C.ok : C.report }}>{lost.status}</Text>
        </View>
      </View>
      <Text style={st.lostSub}>{lost.place} · {relDate(localYmd(new Date(lost.createdAt)))} 등록</Text>
      {lost.features.length > 0 && <Text style={st.lostSub}>특징: {lost.features.join(", ")}</Text>}

      <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
        <Button title={matches.length ? `비슷한 물건 ${matches.length}건 ${open ? "접기" : "보기"}` : "아직 비슷한 물건 없음"} kind="line" disabled={!matches.length} onPress={() => setOpen(!open)} style={{ flex: 1, minHeight: 44 }} />
        {!done && <Button title="찾았어요" onPress={() => markLostFound(lost.id)} style={{ minHeight: 44 }} />}
      </View>
      {open && <View style={{ gap: 8, marginTop: 10 }}>{matches.map((it) => <ItemCard key={it.atcId} item={it} />)}</View>}
    </View>
  );
}

function Empty({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) {
  return (
    <View style={st.empty}>
      <Text style={st.emptyText}>{text}</Text>
      {action && <Button title={action} kind="line" onPress={onAction} style={{ marginTop: 12, minHeight: 44 }} />}
    </View>
  );
}

const st = StyleSheet.create({
  errBox: { marginTop: 14, padding: 14, borderRadius: 16, backgroundColor: "#FDECEC", borderWidth: 1, borderColor: "#F3B5B5", gap: 4 },
  errTitle: { fontSize: F.md, fontWeight: "800", color: "#B71C1C" },
  errText: { fontSize: F.sm, color: "#7F1D1D" },
  errRetry: { fontSize: F.sm, fontWeight: "700", color: "#B71C1C", marginTop: 4 },
  adminCard: { marginTop: 14, padding: 16, borderRadius: 18, backgroundColor: C.brand, gap: 4 },
  adminTitle: { color: "#fff", fontSize: F.lg, fontWeight: "800" },
  adminSub: { color: "#fff", opacity: 0.9, fontSize: F.sm },
  h1: { fontSize: F.xxl, fontWeight: "800", color: C.ink },
  lead: { fontSize: F.md, color: C.sub, marginTop: 8, lineHeight: 25 },
  form: { marginTop: 22, gap: 14, padding: 18, backgroundColor: C.card, borderRadius: 20, borderWidth: 1, borderColor: C.line },
  label: { fontSize: F.sm, color: C.sub, fontWeight: "600" },
  input: { minHeight: 50, borderRadius: 12, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, fontSize: F.md, color: C.ink, backgroundColor: C.card },
  error: { color: C.danger, fontSize: F.sm, fontWeight: "600" },
  hint: { color: C.sub, fontSize: F.xs, textAlign: "center" },
  mock: { fontSize: F.xs, color: C.sub, marginTop: 12, textAlign: "center", lineHeight: 19 },
  profile: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16 },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.deep, alignItems: "center", justifyContent: "center" },
  name: { fontSize: F.lg, fontWeight: "900", color: C.ink },
  email: { fontSize: F.sm, color: C.sub },
  h2: { fontSize: F.xl, fontWeight: "800", color: C.ink },
  notice: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 16, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  clearAll: { fontSize: F.sm, color: C.sub, fontWeight: "700", textDecorationLine: "underline", paddingVertical: 4 },
  noticeX: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: C.paper2 },
  noticeXText: { fontSize: 13, color: C.sub, fontWeight: "800" },
  noticeText: { fontSize: F.md, color: C.ink, lineHeight: 23, fontWeight: "600" },
  small: { fontSize: F.xs, color: C.sub, marginTop: 3 },
  lost: { padding: 16, borderRadius: 18, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  lostTitle: { fontSize: F.lg, fontWeight: "800", color: C.ink },
  lostSub: { fontSize: F.sm, color: C.ink2, marginTop: 4 },
  pill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  empty: { padding: 18, borderRadius: 16, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  emptyText: { fontSize: F.sm, color: C.sub, lineHeight: 22, textAlign: "center" },
  pushCard: { marginTop: 14, padding: 16, borderRadius: 18, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, gap: 8 },
  pushTitle: { fontSize: F.md, fontWeight: "800", color: C.ink },
  pushSub: { fontSize: F.sm, color: C.sub, lineHeight: 21 },
  keywordHint: { fontSize: F.xs, color: C.sub, lineHeight: 18, marginBottom: 8 },
  head: { backgroundColor: C.bg, paddingTop: 16, paddingBottom: 4, width: "100%", maxWidth: 820, alignSelf: "center" },
  summary: { flexDirection: "row", marginHorizontal: 16, marginTop: 14, borderRadius: 16, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  stat: { flex: 1, paddingVertical: 14, paddingHorizontal: 14 },
  statCut: { borderLeftWidth: 1.5, borderLeftColor: C.line, borderStyle: "dashed" },
  statN: { fontSize: 26, fontWeight: "900", color: C.ink },
  statL: { fontSize: F.xs, color: C.sub, marginTop: 2 },
  tabs: { marginHorizontal: 16, marginTop: 14, padding: 4, gap: 4, borderRadius: 12, backgroundColor: C.paper2 },
  tab: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 13, paddingVertical: 10, borderRadius: 9 },
  tabOn: { backgroundColor: C.card },
  tabText: { fontSize: F.sm, color: C.ink2, fontWeight: "700" },
  tabTextOn: { color: C.ink, fontWeight: "800" },
  badge: { minWidth: 18, paddingHorizontal: 5, borderRadius: 9, overflow: "hidden", backgroundColor: C.brand, color: "#fff", fontSize: 11, fontWeight: "800", textAlign: "center" },
  adminChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: C.deep },
  adminChipText: { color: "#fff", fontSize: F.xs, fontWeight: "800" },
  logoutChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1.5, borderColor: C.deep },
  logoutText: { color: C.ink, fontSize: F.xs, fontWeight: "800" },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.brand, marginTop: 6 },
  pendingBar: { padding: 12, borderTopLeftRadius: 14, borderTopRightRadius: 14, backgroundColor: C.brand, borderWidth: 0, borderBottomWidth: 0 },
  pendingText: { fontSize: F.sm, fontWeight: "800", color: "#fff" },
  claimRow: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, marginBottom: 8, borderRadius: 14, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  claimItem: { fontSize: F.md, fontWeight: "700", color: C.ink },
  step: { fontSize: F.sm, fontWeight: "800" },
});
