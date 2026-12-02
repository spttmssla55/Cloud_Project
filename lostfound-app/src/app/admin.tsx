/**
 * 운영자 페이지 (role = admin 만)
 *   대시보드 · 확인 요청 · 물건 · 신고 · 회원 · 작업 기록
 *   모든 작업은 기록에 남고 [되돌리기] 할 수 있다. 되돌린 것도 다시 [되돌리기] 하면 '다시 하기'
 */
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Button, Chip } from "@/components/ui";
import { admin, apiAdminClaims, apiAdminStats } from "@/lib/api";
import { ask, notify } from "@/lib/dialog";
import { timeText } from "@/lib/format";
import { useApp } from "@/lib/store";
import { useAutoRefresh } from "@/lib/autoRefresh";
import { C, F } from "@/lib/theme";
import { centered } from "@/lib/layout";
import type { AdminItemRow, AdminLog, AdminPopup, AdminReport, AdminStats, AdminUser, Claim } from "@/lib/types";

type Tab = "home" | "claims" | "items" | "reports" | "users" | "popup" | "log";
const TABS: [Tab, string][] = [
  ["home", "대시보드"],
  ["claims", "확인 요청"],
  ["items", "물건"],
  ["reports", "신고"],
  ["users", "회원"],
  ["popup", "팝업"],
  ["log", "작업 기록"],
];

/** 작업 실행 → 결과 알림 (되돌리기 안내) → 새로 고침 */
function run(p: Promise<unknown>, done: () => void, okText = "처리했어요") {
  p.then(() => {
    notify(okText, "작업 기록 탭에서 되돌릴 수 있어요.");
    done();
  }).catch((e) => notify("처리하지 못했어요", (e as Error).message));
}

export default function AdminScreen() {
  const user = useApp((s) => s.user);
  const [tab, setTab] = useState<Tab>("home");
  const [stats, setStats] = useState<AdminStats | null>(null);
  useEffect(() => {
    if (user?.role === "admin") apiAdminStats().then(setStats).catch(() => {});
  }, [user, tab]);

  if (user?.role !== "admin") {
    return (
      <View style={st.center}>
        <Text style={st.muted}>운영자만 볼 수 있어요.</Text>
      </View>
    );
  }
  const t = stats?.totals ?? {};
  const badge: Partial<Record<Tab, number>> = { claims: t.claims_open, reports: t.reports_open };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={st.tabBar} contentContainerStyle={st.tabs}>
        {TABS.map(([k, label]) => (
          <Pressable key={k} onPress={() => setTab(k)} style={[st.tab, tab === k && st.tabOn]} accessibilityRole="tab">
            <Text style={[st.tabText, tab === k && st.tabTextOn]}>{label}</Text>
            {!!badge[k] && <Text style={st.badge}>{badge[k]}</Text>}
          </Pressable>
        ))}
      </ScrollView>
      {tab === "home" && <Dashboard stats={stats} go={setTab} reload={() => apiAdminStats().then(setStats)} />}
      {tab === "claims" && <ClaimsTab />}
      {tab === "items" && <ItemsTab />}
      {tab === "reports" && <ReportsTab />}
      {tab === "users" && <UsersTab />}
      {tab === "popup" && <PopupTab />}
      {tab === "log" && <LogTab />}
    </View>
  );
}

/* ───── 공통 ───── */
function Page({ loading, reload, children, auto = true }: { loading: boolean; reload: () => void; children: React.ReactNode; auto?: boolean }) {
  useAutoRefresh(() => auto && reload()); // 새 확인 요청·신고·물건이 들어오면 저절로 새로 (팝업 편집 중엔 안 함 — 쓰던 글이 지워지지 않게)
  return (
    <ScrollView contentContainerStyle={[{ padding: 16, gap: 10, paddingBottom: 40 }, centered(1100)]} refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}>
      {children}
    </ScrollView>
  );
}
const Empty = ({ text }: { text: string }) => <Text style={[st.muted, { textAlign: "center", marginTop: 30 }]}>{text}</Text>;
const Mini = ({ title, kind = "line", onPress }: { title: string; kind?: "line" | "solid" | "danger"; onPress: () => void }) => (
  <Pressable onPress={onPress} style={[st.mini, kind === "solid" && st.miniSolid, kind === "danger" && st.miniDanger]} accessibilityRole="button">
    <Text style={[st.miniText, kind === "solid" && { color: "#fff" }, kind === "danger" && { color: C.danger }]}>{title}</Text>
  </Pressable>
);
const openItem = (id: string) => router.push({ pathname: "/item/[id]", params: { id, sn: "1" } });

/* ───── 대시보드 ───── */
function Dashboard({ stats, go, reload }: { stats: AdminStats | null; go: (t: Tab) => void; reload: () => void }) {
  if (!stats) return <ActivityIndicator style={{ marginTop: 40 }} color={C.brand} />;
  const t = stats.totals;
  const todo: [string, number, Tab][] = [
    ["처리할 확인 요청", t.claims_open, "claims"],
    ["주운 분 답 기다리는 요청", t.claims_wait_finder, "claims"],
    ["처리할 신고", t.reports_open, "reports"],
  ];
  const boxes: [string, number][] = [
    ["주인에게 돌아간 물건", t.returned], ["찾는 중 분실물", t.lost_active], ["사용자 제보", t.user_items],
    ["7일 매칭 알림", t.matches_7d], ["AI 확인 거절", t.ai_no], ["숨김·삭제 물건", t.hidden_items],
    ["가입자", t.users], ["정지 회원", t.banned], ["푸시 구독", t.push_subs],
  ];
  const max = Math.max(1, ...stats.daily.map((d) => Math.max(d.lost, d.found, d.matches, d.returned ?? 0)));
  return (
    <Page loading={false} reload={reload}>
      <Text style={st.h2}>할 일</Text>
      {todo.map(([label, n, tab]) => (
        <Pressable key={label} onPress={() => go(tab)} style={st.todo}>
          <Text style={st.todoLabel}>{label}</Text>
          <Text style={[st.todoN, n > 0 && { color: C.danger }]}>{n}</Text>
        </Pressable>
      ))}
      <Text style={[st.h2, { marginTop: 8 }]}>운영 현황</Text>
      <View style={st.grid}>
        {boxes.map(([k, v]) => (
          <View key={k} style={st.box}>
            <Text style={st.boxV}>{(v ?? 0).toLocaleString()}</Text>
            <Text style={st.boxK}>{k}</Text>
          </View>
        ))}
      </View>
      <View style={st.card}>
        <Text style={st.small}>
          최근 2주 · <Text style={{ color: "#E08600" }}>■</Text> 분실 <Text style={{ color: C.brand }}>■</Text> 제보 <Text style={{ color: C.ok }}>■</Text> 매칭{" "}
          <Text style={{ color: "#7C3AED" }}>■</Text> 돌려줌
        </Text>
        <View style={st.cols}>
          {stats.daily.map((d) => (
            <View key={d.day} style={st.col}>
              <View style={st.colBars}>
                {[[d.lost, "#E08600"], [d.found, C.brand], [d.matches, C.ok], [d.returned ?? 0, "#7C3AED"]].map(([v, c], i) => (
                  <View key={i} style={{ width: 3, height: Math.max(2, ((v as number) / max) * 70), backgroundColor: c as string, borderRadius: 2 }} />
                ))}
              </View>
              <Text style={st.colLabel}>{d.day.slice(8)}</Text>
            </View>
          ))}
        </View>
      </View>
      <View style={st.card}>
        <Text style={st.cardTitle}>경찰청 수집</Text>
        {stats.sync.map((x) => (
          <Text key={x.source} style={st.small}>
            {x.source === "portal" ? "포털기관" : "경찰청"}: {x.lastRunAt ? timeText(x.lastRunAt) : "아직"} · {x.lastDate ?? "-"}까지{x.error ? `  ${x.error.slice(0, 60)}` : ""}
          </Text>
        ))}
        <Button title="지금 수집하기" kind="line" onPress={() => admin.sync().then((r) => notify(r.message)).catch((e) => notify("실행하지 못했어요", (e as Error).message))} />
      </View>
    </Page>
  );
}

/* ───── 확인 요청 ───── */
function ClaimsTab() {
  const [data, setData] = useState<{ waiting: Claim[]; done: Claim[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(() => {
    setLoading(true);
    apiAdminClaims().then(setData).catch((e) => notify("불러오지 못했어요", (e as Error).message)).finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);
  const act = (c: Claim, action: "approve" | "reject" | "complete" | "reopen" | "unlock", title: string) =>
    ask(title, `${c.item.clrNm ?? ""} ${c.item.fdPrdtNm} · ${c.claimer.name}`, "확인", () => run(admin.claimAction(c.id, action), load));
  if (!data) return <ActivityIndicator style={{ marginTop: 40 }} color={C.brand} />;
  return (
    <Page loading={loading} reload={load}>
      <Text style={st.h2}>진행 중 {data.waiting.length}</Text>
      {data.waiting.length === 0 && <Empty text="진행 중인 요청이 없어요." />}
      {data.waiting.map((c) => (
        <View key={c.id} style={st.card}>
          <ClaimHead c={c} />
          <Text style={st.small}>
            {c.finderOk === null ? "주운 분 확인 기다리는 중" : c.finderOk ? "주운 분이 맞다고 함 · 전달 대기" : "주운 분이 아니라고 함"}
          </Text>
          <View style={st.actions}>
            {c.finderOk !== true && <Mini title="주인 맞음 (위치 공개)" kind="solid" onPress={() => act(c, "approve", "주인으로 인정할까요?")} />}
            <Mini title="전달 완료" onPress={() => act(c, "complete", "전달 완료로 처리할까요?")} />
            <Mini title="주인 아님" kind="danger" onPress={() => act(c, "reject", "주인이 아니라고 처리할까요?")} />
          </View>
        </View>
      ))}
      <Text style={[st.h2, { marginTop: 12 }]}>최근 처리</Text>
      {data.done.length === 0 && <Empty text="처리한 요청이 없어요." />}
      {groupByItem(data.done).map((g) => (
        <DoneGroup key={g[0].item.atcId} claims={g} onReopen={(c) => act(c, "reopen", "다시 진행 중으로 돌릴까요?")}
                     onUnlock={(c) => act(c, "unlock", "이 사람이 바로 다시 답할 수 있게 풀어 줄까요?")} />
      ))}
    </Page>
  );
}

/** 같은 물건에 대한 요청끼리 묶기 (최신 요청이 먼저) */
function groupByItem(list: Claim[]): Claim[][] {
  const m = new Map<string, Claim[]>();
  for (const c of list) {
    const k = c.item.atcId;
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(c);
  }
  return [...m.values()];
}

const doneText = (c: Claim) =>
  c.status === "찾음"
    ? `전달 완료${c.handedBy ? ` (${({ finder: "주운 분 코드 확인", owner: "주인이 받음", admin: "운영자" } as Record<string, string>)[c.handedBy] ?? c.handedBy})` : ""}`
    : "확인 안 됨";

/** 최근 처리: 한 줄(물건 이름 · 몇 건 · 보기 · 다시 진행) → [보기]를 누르면 요청마다 자세히 */
function DoneGroup({ claims, onReopen, onUnlock }: { claims: Claim[]; onReopen: (c: Claim) => void; onUnlock: (c: Claim) => void }) {
  const [open, setOpen] = useState(false);
  const last = claims[0];
  const title = `${last.item.clrNm ?? ""} ${last.item.fdPrdtNm}`.trim();
  return (
    <View style={st.card}>
      <View style={st.groupRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={[st.cardTitle, { flexShrink: 1 }]} numberOfLines={1}>{title}</Text>
            {claims.length > 1 && (
              <View style={st.countBadge} accessibilityLabel={`요청 ${claims.length}건`}>
                <Text style={st.countText}>{claims.length}</Text>
              </View>
            )}
          </View>
          <Text style={st.small}>
            {doneText(last)} · {last.resolvedAt ? timeText(last.resolvedAt) : timeText(last.claimedAt)}
            {claims.length > 1 ? ` · 요청 ${claims.length}건` : ""}
          </Text>
        </View>
        <Mini title={open ? "접기" : "보기"} onPress={() => setOpen(!open)} />
        {claims.length === 1 && <Mini title="다시 진행" onPress={() => onReopen(last)} />}
        {/* 확인에 실패해서 막힌 사람 → 바로 다시 답할 수 있게 (10분 기다림·잠금 풀기) */}
        {last.status === "못찾음" && <Mini title="다시 시도 허용" onPress={() => onUnlock(last)} />}
      </View>
      {open && (
        <View style={{ marginTop: 10, gap: 10 }}>
          {claims.map((c, i) => (
            <View key={c.id} style={[st.sub, i > 0 && { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10 }]}>
              {claims.length > 1 && <Text style={st.subNo}>{i + 1}번째 요청</Text>}
              <ClaimDetail c={c} />
              <Text style={st.small}>
                {doneText(c)} · {c.resolvedAt ? timeText(c.resolvedAt) : ""}
              </Text>
              {claims.length > 1 && (
                <View style={st.actions}>
                  <Mini title="이 요청 다시 진행" onPress={() => onReopen(c)} />
                </View>
              )}
            </View>
          ))}
          <Pressable onPress={() => openItem(last.item.atcId)} accessibilityRole="link">
            <Text style={st.link}>물건 페이지 열기 ›</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function ClaimHead({ c }: { c: Claim }) {
  return (
    <>
      <Pressable onPress={() => openItem(c.item.atcId)}>
        <Text style={st.cardTitle}>
          {`${c.item.clrNm ?? ""} ${c.item.fdPrdtNm}`.trim()} <Text style={st.link}>보기 ›</Text>
        </Text>
      </Pressable>
      <ClaimDetail c={c} />
    </>
  );
}

/** 요청 하나의 자세한 내용 (요청한 사람 · 특징 · 답 · AI 판단) */
function ClaimDetail({ c }: { c: Claim }) {
  return (
    <>
      <Text style={st.small}>
        요청 {c.claimer.name}({c.claimer.loginId}) · 제보 {c.reporter ?? "-"} · {timeText(c.claimedAt)}
      </Text>
      {!!c.secret && <Text style={st.line}>주운 분이 적은 특징: {c.secret}</Text>}
      {!!c.secretQuestion && <Text style={st.line}>질문: {c.secretQuestion}</Text>}
      {!!c.ai?.answer && <Text style={st.line}>답: “{c.ai.answer}”</Text>}
      {!!c.ai?.question && (
        <Text style={st.line}>
          AI 추가 질문: {c.ai.question} → “{c.ai.answer2}”
        </Text>
      )}
      {!!c.ai?.reason && (
        <Text style={st.line}>
          {c.ai.by === "ai" ? "AI" : c.ai.by === "onsite" ? "현장 확인" : "운영자"}
          {c.ai.score != null ? ` ${Math.round(c.ai.score * 100)}점` : ""} · {c.ai.reason}
        </Text>
      )}
    </>
  );
}

/* ───── 물건 ───── */
const ITEM_FILTERS: [string, { status?: string; source?: string }][] = [
  ["사용자 제보", {}],
  ["확인 중", { status: "확인 중" }],
  ["숨김", { status: "숨김" }],
  ["삭제됨", { status: "삭제됨" }],
  ["경찰청", { source: "police" }],
];
function ItemsTab() {
  const [rows, setRows] = useState<AdminItemRow[]>([]);
  const [qText, setQText] = useState("");
  const [filter, setFilter] = useState(0);
  const [loading, setLoading] = useState(false);
  const load = useCallback(() => {
    setLoading(true);
    admin
      .items({ q: qText, ...ITEM_FILTERS[filter][1] })
      .then((r) => setRows(r.items))
      .catch((e) => notify("불러오지 못했어요", (e as Error).message))
      .finally(() => setLoading(false));
  }, [qText, filter]);
  useEffect(load, [filter]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = (it: AdminItemRow, action: "hide" | "unhide" | "delete" | "restore", label: string) =>
    ask(`${label}할까요?`, `${it.clrNm ?? ""} ${it.fdPrdtNm}`, label, () => run(admin.itemAction(it.atcId, action), load));
  return (
    <Page loading={loading} reload={load}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <TextInput value={qText} onChangeText={setQText} onSubmitEditing={load} placeholder="물건·장소·제보자 검색" placeholderTextColor={C.faint} style={st.search} returnKeyType="search" />
        <Button title="검색" onPress={load} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {ITEM_FILTERS.map(([label], i) => (
          <Chip key={label} label={label} on={filter === i} onPress={() => setFilter(i)} />
        ))}
      </ScrollView>
      {rows.length === 0 && !loading && <Empty text="물건이 없어요." />}
      {rows.map((it) => (
        <View key={it.atcId} style={st.card}>
          <Pressable onPress={() => openItem(it.atcId)}>
            <Text style={st.cardTitle}>
              {`${it.clrNm ?? ""} ${it.fdPrdtNm}`.trim()} <Text style={st.link}>보기 ›</Text>
            </Text>
          </Pressable>
          <Text style={st.small}>
            {it.status} · {it.currentPlace} · {it.fdYmd}
            {it.reporter ? ` · 제보 ${it.reporter}` : ""}
          </Text>
          {(it.claims > 0 || it.openReports > 0) && (
            <Text style={st.line}>
              확인 요청 {it.claims} · 처리 안 된 신고 <Text style={it.openReports ? { color: C.danger, fontWeight: "800" } : undefined}>{it.openReports}</Text>
            </Text>
          )}
          <View style={st.actions}>
            {it.status === "숨김" ? <Mini title="숨김 해제" onPress={() => act(it, "unhide", "숨김 해제")} /> : it.status !== "삭제됨" && <Mini title="숨기기" onPress={() => act(it, "hide", "숨기기")} />}
            {it.status === "삭제됨" ? <Mini title="복구" kind="solid" onPress={() => act(it, "restore", "복구")} /> : <Mini title="삭제" kind="danger" onPress={() => act(it, "delete", "삭제")} />}
          </View>
        </View>
      ))}
    </Page>
  );
}

/* ───── 신고 ───── */
function ReportsTab() {
  const [rows, setRows] = useState<AdminReport[]>([]);
  const [status, setStatus] = useState("접수");
  const [loading, setLoading] = useState(false);
  const load = useCallback(() => {
    setLoading(true);
    admin.reports(status).then((r) => setRows(r.reports)).catch((e) => notify("불러오지 못했어요", (e as Error).message)).finally(() => setLoading(false));
  }, [status]);
  useEffect(load, [load]);
  const act = (r: AdminReport, action: "resolve" | "dismiss" | "reopen", hide: boolean, label: string) =>
    ask(`${label}할까요?`, `${r.item} · ${r.reason}`, label, () => run(admin.reportAction(r.id, action, hide), load));
  return (
    <Page loading={loading} reload={load}>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {["접수", "처리", "기각", "전체"].map((s) => (
          <Chip key={s} label={s} on={status === s} onPress={() => setStatus(s)} />
        ))}
      </View>
      {rows.length === 0 && !loading && <Empty text="신고가 없어요." />}
      {rows.map((r) => (
        <View key={r.id} style={st.card}>
          <Pressable onPress={() => r.itemId && openItem(r.itemId)}>
            <Text style={st.cardTitle}>
              {r.reason} <Text style={st.link}>{r.item} ›</Text>
            </Text>
          </Pressable>
          {!!r.detail && <Text style={st.line}>“{r.detail}”</Text>}
          <Text style={st.small}>
            {r.by ?? "-"}({r.byLogin ?? "-"}) · {timeText(r.at)} · 물건 상태 {r.itemStatus ?? "-"} · {r.status}
          </Text>
          <View style={st.actions}>
            {r.status === "접수" ? (
              <>
                <Mini title="처리" kind="solid" onPress={() => act(r, "resolve", false, "처리")} />
                <Mini title="처리 + 물건 숨김" onPress={() => act(r, "resolve", true, "처리하고 물건을 숨기기")} />
                <Mini title="기각" kind="danger" onPress={() => act(r, "dismiss", false, "기각")} />
              </>
            ) : (
              <Mini title="다시 열기" onPress={() => act(r, "reopen", false, "다시 열기")} />
            )}
          </View>
        </View>
      ))}
    </Page>
  );
}

/* ───── 회원 ───── */
function UsersTab() {
  const [rows, setRows] = useState<AdminUser[]>([]);
  const [qText, setQText] = useState("");
  const [loading, setLoading] = useState(false);
  const me = useApp((s) => s.user);
  const load = useCallback(() => {
    setLoading(true);
    admin.users(qText).then((r) => setRows(r.users)).catch((e) => notify("불러오지 못했어요", (e as Error).message)).finally(() => setLoading(false));
  }, [qText]);
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  const act = (u: AdminUser, action: "ban" | "unban" | "make_admin" | "remove_admin" | "unlock_claims", label: string) =>
    ask(`${u.name}님을 ${label}할까요?`, action === "ban" ? "바로 로그아웃되고 다시 로그인할 수 없어요." : undefined, label, () => run(admin.userAction(u.id, action, "운영 정책 위반"), load));
  return (
    <Page loading={loading} reload={load}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <TextInput value={qText} onChangeText={setQText} onSubmitEditing={load} placeholder="닉네임·아이디·이메일" placeholderTextColor={C.faint} style={st.search} returnKeyType="search" />
        <Button title="검색" onPress={load} />
      </View>
      {rows.map((u) => (
        <View key={u.id} style={[st.card, u.banned && { backgroundColor: C.dangerSoft }]}>
          <Text style={st.cardTitle}>
            {u.name} <Text style={st.small}>({u.loginId || "-"})</Text>
            {u.role === "admin" ? "  · 운영자" : ""}
            {u.banned ? "  정지" : ""}
          </Text>
          <Text style={st.small}>
            {u.email || "이메일 없음"} · 가입 {u.createdAt.slice(0, 10)}
          </Text>
          <Text style={st.line}>
            제보 {u.items} · 분실물 {u.lost} · 확인 요청 {u.claims}
            {u.failedClaims ? <Text style={{ color: C.danger }}> (실패 {u.failedClaims})</Text> : null} · 받은 신고 {u.reportedOnTheirItems}
          </Text>
          {me?.id !== u.id && (
            <View style={st.actions}>
              {u.banned ? <Mini title="정지 해제" kind="solid" onPress={() => act(u, "unban", "정지 해제")} /> : <Mini title="이용 정지" kind="danger" onPress={() => act(u, "ban", "정지")} />}
              {/* '오늘은 확인 요청을 너무 많이 했어요'로 막힌 사람 → 바로 다시 할 수 있게 */}
              <Mini title="요청 제한 풀기" onPress={() => act(u, "unlock_claims", "확인 요청 제한 풀기")} />
              {u.role === "admin" ? <Mini title="운영자 해제" onPress={() => act(u, "remove_admin", "운영자 해제")} /> : <Mini title="운영자 지정" onPress={() => act(u, "make_admin", "운영자로 지정")} />}
            </View>
          )}
        </View>
      ))}
    </Page>
  );
}

/* ───── 작업 기록 (되돌리기 / 다시 하기) ───── */
/* ───── 홈 안내 팝업 ───── */
const PRESETS: { label: string; path: string }[] = [
  { label: "기한 임박 물건", path: "/items?soon=1" },
  { label: "습득물 전체", path: "/items" },
  { label: "AI봇 (분실 등록)", path: "/chat?start=lost" },
  { label: "지도", path: "/map" },
  { label: "분실 통계", path: "/stats" },
];
const ymd = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }) : "");
function PopupTab() {
  const [p, setP] = useState<AdminPopup | null>(null);
  const [f, setF] = useState({ active: false, title: "", body: "", linkLabel: "", linkPath: "", startsAt: "", endsAt: "" });
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    admin
      .popup()
      .then(({ popup }) => {
        setP(popup);
        setF({ active: popup.active, title: popup.title, body: popup.body, linkLabel: popup.linkLabel, linkPath: popup.linkPath, startsAt: ymd(popup.startsAt), endsAt: ymd(popup.endsAt) });
      })
      .catch((e) => notify("불러오지 못했어요", (e as Error).message));
  }, []);
  useEffect(load, [load]);
  const saveIt = (active: boolean) => {
    setBusy(true);
    admin
      .savePopup({ ...f, active })
      .then((r) => {
        notify(r.message, "작업 기록 탭에서 되돌릴 수 있어요.");
        load();
      })
      .catch((e) => notify("저장하지 못했어요", (e as Error).message))
      .finally(() => setBusy(false));
  };
  if (!p) return <ActivityIndicator style={{ marginTop: 40 }} color={C.brand} />;
  const field = (label: string, key: keyof typeof f, ph: string, multi = false) => (
    <View style={{ gap: 6 }}>
      <Text style={st.fLabel}>{label}</Text>
      <TextInput
        value={String(f[key])}
        onChangeText={(v) => setF({ ...f, [key]: v })}
        placeholder={ph}
        placeholderTextColor={C.faint}
        multiline={multi}
        style={[st.fInput, multi && { height: 110, paddingTop: 10, textAlignVertical: "top" }]}
      />
    </View>
  );
  return (
    <Page loading={false} reload={load} auto={false}>
      <View style={[st.card, { flexDirection: "row", alignItems: "center", gap: 10 }]}>
        <View style={[st.dot, { backgroundColor: p.active ? "#2B8A3E" : C.faint }]} />
        <View style={{ flex: 1 }}>
          <Text style={st.h2}>{p.active ? "홈에 팝업이 켜져 있어요" : "팝업이 꺼져 있어요"}</Text>
          <Text style={st.muted}>
            홈에 들어온 사람에게 하루 한 번 뜸 · [오늘 하루 보지 않기] 가능 · 내용을 바꾸면 다시 뜸
            {p.active && (p.startsAt || p.endsAt) ? `\n기간: ${ymd(p.startsAt) || "지금"} ~ ${ymd(p.endsAt) || "끌 때까지"}` : ""}
          </Text>
        </View>
      </View>
      <View style={[st.card, { gap: 12 }]}>
        {field("제목 (60자까지)", "title", "예: 보관 기한이 곧 끝나는 물건이 있어요")}
        {field("내용 (400자까지)", "body", "줄바꿈 가능", true)}
        {field("버튼 글자 (비우면 버튼 없음)", "linkLabel", "예: 기한 임박 물건 보기")}
        {field("버튼을 누르면 갈 화면", "linkPath", "/items?soon=1")}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {PRESETS.map((x) => (
            <Chip key={x.path} label={x.label} on={f.linkPath === x.path} onPress={() => setF({ ...f, linkPath: x.path })} />
          ))}
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>{field("시작 날 (비우면 바로)", "startsAt", "2026-12-01")}</View>
          <View style={{ flex: 1 }}>{field("끝나는 날 (비우면 끌 때까지)", "endsAt", "2026-12-31")}</View>
        </View>
      </View>
      {/* 미리 보기 */}
      <Text style={st.h2}>미리 보기</Text>
      <View style={[st.card, { padding: 20, gap: 8, maxWidth: 380 }]}>
        <Text style={{ fontSize: F.xl, fontWeight: "900", color: C.ink }}>{f.title || "제목"}</Text>
        {!!f.body && <Text style={{ fontSize: F.md, color: C.ink2, lineHeight: 23 }}>{f.body}</Text>}
        {!!f.linkLabel && !!f.linkPath && (
          <View style={{ marginTop: 6, backgroundColor: C.deep, borderRadius: 12, paddingVertical: 12, alignItems: "center" }}>
            <Text style={{ color: "#fff", fontWeight: "900" }}>{f.linkLabel}</Text>
          </View>
        )}
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button title={p.active ? "저장 (켜진 채로)" : "저장하고 켜기"} onPress={() => saveIt(true)} disabled={busy} style={{ flex: 1 }} />
        {p.active ? (
          <Button title="끄기" kind="line" onPress={() => ask("팝업을 끌까요?", "홈에서 1분 안에 사라져요.", "끄기", () => saveIt(false))} disabled={busy} style={{ flex: 1 }} />
        ) : (
          <Button title="켜지 않고 저장" kind="line" onPress={() => saveIt(false)} disabled={busy} style={{ flex: 1 }} />
        )}
      </View>
    </Page>
  );
}

function LogTab() {
  const [rows, setRows] = useState<AdminLog[]>([]);
  const [loading, setLoading] = useState(false);
  const load = useCallback(() => {
    setLoading(true);
    admin.log().then((r) => setRows(r.log)).catch((e) => notify("불러오지 못했어요", (e as Error).message)).finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);
  return (
    <Page loading={loading} reload={load}>
      <Text style={st.small}>모든 운영 작업이 여기에 남아요. [되돌리기]를 누르면 그 작업 전으로 돌아가고, 되돌리기 기록을 다시 되돌리면 원래대로(다시 하기) 돼요.</Text>
      {rows.length === 0 && !loading && <Empty text="아직 작업 기록이 없어요." />}
      {rows.map((l) => (
        <View key={l.id} style={[st.card, l.undone && { opacity: 0.55 }]}>
          <Text style={st.cardTitle}>
            #{l.id} {l.label}
            {l.undone ? "  (되돌림)" : ""}
          </Text>
          <Text style={st.small}>
            {l.admin ?? "-"} · {timeText(l.at)} · {({ item: "물건", claim: "확인 요청", report: "신고", user: "회원" } as Record<string, string>)[l.targetType] ?? l.targetType}
            {l.note ? ` · ${l.note}` : ""}
          </Text>
          {!l.undone && (
            <View style={st.actions}>
              <Mini
                title={l.action === "undo" ? "다시 하기" : "되돌리기"}
                onPress={() => ask(l.action === "undo" ? "다시 할까요?" : "되돌릴까요?", `#${l.id} ${l.label}`, "확인", () => run(admin.undo(l.id), load, "바꿨어요"))}
              />
              {l.targetType === "item" && <Mini title="물건 보기" onPress={() => openItem(l.targetId)} />}
            </View>
          )}
        </View>
      ))}
    </Page>
  );
}

const st = StyleSheet.create({
  groupRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  countBadge: { minWidth: 24, height: 24, paddingHorizontal: 7, borderRadius: 12, backgroundColor: C.brand, alignItems: "center", justifyContent: "center" },
  countText: { color: "#fff", fontSize: 13, fontWeight: "900" },
  sub: { gap: 4 },
  subNo: { fontSize: F.xs, fontWeight: "900", color: C.deep },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.bg },
  muted: { color: C.sub, fontSize: F.sm },
  fLabel: { fontSize: F.sm, fontWeight: "800", color: C.ink2 },
  fInput: { height: 46, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, fontSize: F.md, color: C.ink },
  dot: { width: 12, height: 12, borderRadius: 6 },
  tabBar: { flexGrow: 0, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.line },
  tabs: { paddingHorizontal: 8 },
  tab: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 14, borderBottomWidth: 2, borderBottomColor: "transparent" },
  tabOn: { borderBottomColor: C.ink },
  tabText: { fontSize: F.md, color: C.sub, fontWeight: "600" },
  tabTextOn: { color: C.ink, fontWeight: "800" },
  badge: { minWidth: 18, paddingHorizontal: 5, borderRadius: 9, overflow: "hidden", backgroundColor: "#E5484D", color: "#fff", fontSize: 11, fontWeight: "800", textAlign: "center" },
  h2: { fontSize: F.lg, fontWeight: "800", color: C.ink },
  todo: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 14, borderRadius: 14, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  todoLabel: { fontSize: F.md, color: C.ink, fontWeight: "600" },
  todoN: { fontSize: F.xl, fontWeight: "800", color: C.ink },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  box: { width: "31.5%", padding: 10, borderRadius: 14, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  boxV: { fontSize: F.lg, fontWeight: "800", color: C.ink },
  boxK: { fontSize: F.xs, color: C.sub },
  card: { gap: 6, padding: 14, borderRadius: 14, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  cardTitle: { fontSize: F.md, fontWeight: "800", color: C.ink },
  link: { fontSize: F.sm, color: C.brand, fontWeight: "700" },
  small: { fontSize: F.xs, color: C.sub, lineHeight: 18 },
  line: { fontSize: F.sm, color: C.ink2, lineHeight: 20 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  mini: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  miniSolid: { backgroundColor: C.deep, borderColor: C.deep },
  miniDanger: { borderColor: "#E9B4AE", backgroundColor: C.dangerSoft },
  miniText: { fontSize: F.sm, fontWeight: "700", color: C.ink },
  search: { flex: 1, height: 46, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, fontSize: F.md, color: C.ink },
  cols: { flexDirection: "row", alignItems: "flex-end", height: 90 },
  col: { flex: 1, alignItems: "center", gap: 3 },
  colBars: { flexDirection: "row", alignItems: "flex-end", gap: 1, height: 72 },
  colLabel: { fontSize: 9, color: C.sub },
});
