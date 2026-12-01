/**
 * 사용자 제보 물건의 '주인 찾기' 흐름 (상세 화면 아래쪽)
 *
 *   주인이라는 사람 (ClaimBox)
 *     [🙋 제 물건이에요] → 주운 분이 적은 특징으로 AI 가 만든 질문에 답하기 → AI 가 비교
 *     → 통과: 주운 분 확인 기다리기 (24시간 안에 답이 없으면 자동 공개)
 *     → 공개: 정확한 위치 · 지도 · 인계 코드 4자리 → 받을 때 코드 보여 주기 → [받았어요]
 *     이어폰류는 질문 없이 '현장에서 내 휴대폰과 연결'로 확인
 *
 *   올린 사람 (FinderBox)
 *     들어온 요청의 답을 보고 [맞아요] / [아니에요] → 건넬 때 주인의 코드 입력 → [전달 완료]
 *
 *   누구나 (ReportBox): 🚩 신고하기 — 가짜 글 · 다른 사람이 가져감 · 위치가 틀림 · 기타
 */
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Button } from "@/components/ui";
import { apiClaim, apiClaimAction, apiReportAbuse, IS_MOCK, type ReportReason } from "@/lib/api";
import { ask, notify } from "@/lib/dialog";
import { timeText } from "@/lib/format";
import { useApp } from "@/lib/store";
import { C, F } from "@/lib/theme";
import type { ClaimResult, FoundItemDetail } from "@/lib/types";

const fail = (title: string) => (e: unknown) => notify(title, (e as Error).message);

/* ───── 주인이라는 사람 ───── */
export function ClaimBox({ item, reload }: { item: FoundItemDetail; reload: () => void }) {
  const loggedIn = useApp((s) => !!s.user);
  const [open, setOpen] = useState(false);
  const [answer, setAnswer] = useState("");
  const [res, setRes] = useState<ClaimResult | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = item.myClaim;
  const onsite = item.verify === "onsite";

  async function submit() {
    const a = answer.trim();
    if (!onsite && a.length < (res?.result === "question" ? 1 : 2)) return notify("답을 적어 주세요");
    setBusy(true);
    try {
      const r =
        res?.result === "question" && res.ticket
          ? await apiClaim({ ticket: res.ticket, answer2: a })
          : await apiClaim(onsite ? { id: item.atcId } : { id: item.atcId, answer: a });
      setRes(r);
      setAnswer("");
      if (r.result !== "question" && r.result !== "rejected") reload();
    } catch (e) {
      fail("확인하지 못했어요")(e);
    } finally {
      setBusy(false);
    }
  }
  const act = (action: "received" | "cancel", title: string, body: string, ok: string) =>
    ask(title, body, ok, () =>
      apiClaimAction({ claimId: mine!.id, action })
        .then((r) => {
          notify(r.message);
          reload();
        })
        .catch(fail("처리하지 못했어요")),
    );

  // 1) 이미 요청한 게 있으면 그 진행 상황
  if (mine && mine.status !== "못찾음") {
    if (mine.status === "찾음") return <Box tone="ok" title="받은 물건이에요" text="다시 찾아서 다행이에요! 기록은 마이페이지 > 확인 요청에 남아 있어요." />;
    if (!mine.released)
      return (
        <Box tone="wait" step={2} title="주운 분의 확인을 기다리고 있어요" text={`질문은 통과했어요. 안전을 위해 주운 분이 답을 한 번 더 확인해요.\n늦어도 ${mine.waitHours}시간 뒤에는 위치와 인계 코드가 공개돼요. 알림으로 알려 드릴게요.`}>
          <Button title="요청 취소" kind="line" onPress={() => act("cancel", "요청을 취소할까요?", "물건은 다시 목록에 보여요.", "취소하기")} />
        </Box>
      );
    return (
      <Box tone="ok" step={3} title="주인으로 확인됐어요" text="위에 정확한 위치와 지도가 열렸어요. 물건을 받을 때 아래 인계 코드를 보여 주세요.">
        <View style={s.code}>
          <Text style={s.codeLabel}>인계 코드</Text>
          <Text style={s.codeText}>{mine.code}</Text>
        </View>
        {onsite && <Text style={s.small}>이어폰은 현장에서 블루투스를 켜고 케이스를 열어 내 휴대폰에 연결되는지 확인하고 받으세요.</Text>}
        <Button title="물건을 받았어요" onPress={() => act("received", "물건을 받으셨나요?", "'주인 찾음'으로 기록하고 주운 분에게 알려요.", "받았어요")} />
        <Button title="요청 취소" kind="line" onPress={() => act("cancel", "요청을 취소할까요?", "물건은 다시 목록에 보여요.", "취소하기")} />
      </Box>
    );
  }
  if (item.status !== "현장에 있음" && item.status !== "현장에 없음") return null;

  // 2) 아직 요청 전
  return (
    <View style={{ gap: 10, marginTop: 18 }}>
      {res && res.result !== "question" && (
        <Box tone={res.result === "rejected" ? "no" : "ok"} title={res.result === "rejected" ? "확인하지 못했어요" : "요청했어요"} text={res.message.replace(/\*\*/g, "")} />
      )}
      {mine?.status === "못찾음" && !res && <Box tone="no" title="지난번 요청은 확인되지 않았어요" text="정말 내 물건이라면 아래에서 다시 답하거나, 신고하기로 운영자에게 알려 주세요." />}
      {!open && (
        <View style={s.intro}>
          <Text style={s.introTitle}>잃어버린 내 물건인가요?</Text>
          <Text style={s.text}>{onsite ? "현장에서 내 휴대폰과 연결해 확인하면 받을 수 있어요." : "질문 하나에 답하고, 주운 분이 확인하면 위치를 알려 드려요."}</Text>
        </View>
      )}
{!open && (
      <Button
        title="제 물건이에요"
        onPress={() => {
          if (IS_MOCK) return notify("예시 모드", "서버를 연결하면 확인할 수 있어요.");
          if (!loggedIn) return ask("로그인이 필요해요", "로그인하면 주인 확인을 할 수 있어요.", "로그인하러 가기", () => router.push("/my"));
          setOpen(!open);
        }}
      />
      )}
      {open && (
        <View style={[s.panel, s.panelFocus]}>
          <ClaimSteps step={1} />
          {onsite ? (
            <>
              <Text style={s.title}>이어폰은 현장에서 확인해요</Text>
              <Text style={s.text}>생김새가 다 비슷해서 질문 대신, 물건이 있는 곳에서 내 휴대폰과 연결해 확인해요. 요청하면 주운 분이 확인한 뒤 위치와 인계 코드가 열려요.</Text>
            </>
          ) : res?.result === "question" ? (
            <>
              <Text style={s.title}>하나만 더 물어볼게요</Text>
              <Text style={s.question}>{res.question}</Text>
            </>
          ) : (
            <>
              <Text style={s.title}>주인 확인 질문</Text>
              <Text style={s.small}>주운 분이 남긴 정보로 만든 질문이에요. 진짜 주인만 알 수 있어요.</Text>
              <Text style={s.question}>{item.claimQuestion}</Text>
            </>
          )}
          {!onsite && (
            <TextInput value={answer} onChangeText={setAnswer} multiline placeholder="답을 적어 주세요" placeholderTextColor={C.faint} style={s.input} maxLength={300} />
          )}
          <Button title={busy ? "확인하는 중…" : onsite ? "현장 확인 요청하기" : "답 보내기"} disabled={busy} onPress={submit} />
          <Text style={s.small}>한 물건에 2번까지 요청할 수 있어요. 통과하면 주운 분이 한 번 더 확인하고, 그다음 위치가 열려요.</Text>
          <Button title="취소" kind="line" disabled={busy} onPress={() => setOpen(false)} />
        </View>
      )}
    </View>
  );
}

/* ───── 올린 사람 ───── */
export function FinderBox({ item, reload }: { item: FoundItemDetail; reload: () => void }) {
  const [codes, setCodes] = useState<Record<string, string>>({});
  if (!item.isReporter || !item.pendingClaims?.length) return null;
  const decide = (id: string, ok: boolean) =>
    ask(ok ? "주인이 맞나요?" : "주인이 아닌가요?", ok ? "주인에게 정확한 위치와 인계 코드가 열려요." : "요청을 거절하고 물건을 다시 목록에 보여요.", ok ? "맞아요" : "아니에요", () =>
      apiClaimAction({ claimId: id, action: "finder", ok })
        .then((r) => {
          notify(r.message.replace(/\*\*/g, ""));
          reload();
        })
        .catch(fail("처리하지 못했어요")),
    );
  const handover = (id: string) =>
    apiClaimAction({ claimId: id, action: "handover", code: codes[id] ?? "" })
      .then((r) => {
        notify(r.message);
        reload();
      })
      .catch(fail("전달 완료를 못 했어요"));
  return (
    <View style={{ gap: 10, marginTop: 18 }}>
      <Text style={s.h2}>들어온 주인 확인 요청</Text>
      {item.pendingClaims.map((c) => (
        <View key={c.id} style={s.panel}>
          <Text style={s.small}>
            {c.claimer} · {timeText(c.at)}
            {c.aiScore != null ? ` · AI ${Math.round(c.aiScore * 100)}점` : ""}
          </Text>
          {c.by === "onsite" ? (
            <Text style={s.text}>이어폰 현장 확인 요청이에요. 만나서 그분 휴대폰에 연결되는지 확인하고 건네주세요.</Text>
          ) : (
            <>
              <Text style={s.label}>질문에 대한 답</Text>
              <Text style={s.answer}>“{c.answer}”</Text>
              {!!c.question && (
                <Text style={s.small}>
                  AI 추가 질문: {c.question} → “{c.answer2}”
                </Text>
              )}
              {!!c.aiReason && <Text style={s.small}>{c.aiReason}</Text>}
            </>
          )}
          {c.finderOk === null ? (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button title="맞아요" style={{ flex: 1 }} onPress={() => decide(c.id, true)} />
              <Button title="아니에요" kind="line" style={{ flex: 1 }} onPress={() => decide(c.id, false)} />
            </View>
          ) : (
            <>
              {c.by === "ai" && <Text style={s.small}>AI가 주인으로 확인해서 주인에게 위치가 공개됐어요.</Text>}
              <Text style={s.text}>건넬 때 주인이 보여 주는 인계 코드 4자리를 입력해 주세요.</Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  value={codes[c.id] ?? ""}
                  onChangeText={(v) => setCodes({ ...codes, [c.id]: v.replace(/\D/g, "").slice(0, 4) })}
                  placeholder="0000"
                  keyboardType="number-pad"
                  placeholderTextColor={C.faint}
                  style={[s.input, { flex: 1, minHeight: 48, fontSize: 20, letterSpacing: 6, textAlign: "center" }]}
                />
                <Button title="전달 완료" disabled={(codes[c.id] ?? "").length !== 4} onPress={() => handover(c.id)} />
              </View>
              {/* AI 가 통과시켰어도 주운 사람이 보기에 이상하면 되돌릴 수 있게 */}
              <Pressable onPress={() => decide(c.id, false)} hitSlop={8} accessibilityRole="button">
                <Text style={[s.small, { textDecorationLine: "underline" }]}>주인이 아닌 것 같아요 (요청 취소)</Text>
              </Pressable>
            </>
          )}
        </View>
      ))}
    </View>
  );
}

/* ───── 신고 ───── */
const REASONS: [ReportReason, string][] = [
  ["taken", "다른 사람이 가져갔어요"],
  ["fake", "가짜·장난 글이에요"],
  ["wrong_place", "위치가 틀려요"],
  ["other", "기타"],
];

export function ReportBox({ item }: { item: FoundItemDetail }) {
  const loggedIn = useApp((s) => !!s.user);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason>("taken");
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  if (item.isReporter) return null;
  async function send() {
    setBusy(true);
    try {
      const r = await apiReportAbuse(item.atcId, reason, detail);
      notify(r.message);
      setOpen(false);
      setDetail("");
    } catch (e) {
      fail("신고하지 못했어요")(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ marginTop: 24 }}>
      <Pressable
        onPress={() => (loggedIn ? setOpen(!open) : ask("로그인이 필요해요", "로그인하면 신고할 수 있어요.", "로그인하러 가기", () => router.push("/my")))}
        hitSlop={8}
        accessibilityRole="button"
      >
        <Text style={s.report}>문제가 있나요? 신고하기</Text>
      </Pressable>
      {open && (
        <View style={[s.panel, { marginTop: 10 }]}>
          {REASONS.map(([k, label]) => (
            <Pressable key={k} onPress={() => setReason(k)} style={s.radio} accessibilityRole="radio" accessibilityState={{ checked: reason === k }}>
              <View style={[s.dot, reason === k && s.dotOn]} />
              <Text style={s.text}>{label}</Text>
            </Pressable>
          ))}
          <TextInput value={detail} onChangeText={setDetail} multiline placeholder="자세히 적어 주세요 (선택)" placeholderTextColor={C.faint} style={s.input} maxLength={300} />
          <Button title={busy ? "보내는 중…" : "신고 보내기"} disabled={busy} onPress={send} />
        </View>
      )}
    </View>
  );
}

/* ───── 위치 잠금 안내 ───── */
export function LockedNote({ item }: { item: FoundItemDetail }) {
  return (
    <View style={s.lock}>
      <View style={s.lockIcon}>
        <Icon name="lock" size={20} color={C.ink2} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.lockKey}>대략 위치</Text>
        <Text style={s.lockPlace}>{item.currentPlace}</Text>
        <Text style={s.lockText}>정확한 장소와 지도는 주인 확인이 끝나면 보여요. 다른 사람이 가져가지 않게 하려는 거예요.</Text>
      </View>
    </View>
  );
}

/** 주인 확인 진행 단계 (확인을 시작한 사람에게만 보여 줌) */
export function ClaimSteps({ step }: { step: 1 | 2 | 3 | 4 }) {
  const names = ["질문에 답하기", "주운 분 확인", "만나서 받기"];
  return (
    <View style={s.stepsWrap} accessibilityLabel={`주인 확인 ${Math.min(step, 3)}단계 중 ${names[Math.min(step, 3) - 1]}`}>
      <View style={s.steps}>
        {names.map((_, i) => (
          <View key={i} style={[s.stepBar, i + 1 < step && s.stepDone, i + 1 === step && s.stepOn]} />
        ))}
      </View>
      <View style={s.stepLabels}>
        {names.map((t, i) => (
          <Text key={t} style={[s.stepLabel, i + 1 === step && s.stepLabelOn, i + 1 < step && { color: C.ok }]}>
            {i + 1 < step ? "✓ " : `${i + 1}. `}
            {t}
          </Text>
        ))}
      </View>
    </View>
  );
}

function Box({ tone, title, text, step, children }: { tone: "ok" | "no" | "wait"; title: string; text: string; step?: 1 | 2 | 3; children?: React.ReactNode }) {
  const bg = tone === "ok" ? { backgroundColor: C.okSoft, borderColor: "#9BD3B0" } : tone === "no" ? { backgroundColor: C.dangerSoft, borderColor: "#E9B4AE" } : { backgroundColor: C.reportSoft, borderColor: "#E8CF92" };
  return (
    <View style={[s.panel, bg, { marginTop: 18 }]}>
      {step && <ClaimSteps step={step} />}
      <Text style={s.title}>{title}</Text>
      <Text style={s.text}>{text}</Text>
      {children}
    </View>
  );
}


const s = StyleSheet.create({
  panel: { gap: 10, padding: 16, borderRadius: 16, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  title: { fontSize: F.md, fontWeight: "800", color: C.ink },
  h2: { fontSize: F.lg, fontWeight: "800", color: C.ink },
  text: { fontSize: F.sm, color: C.ink2, lineHeight: 21 },
  small: { fontSize: F.xs, color: C.sub, lineHeight: 18 },
  label: { fontSize: F.xs, fontWeight: "700", color: C.sub },
  question: { fontSize: F.lg, fontWeight: "700", color: C.ink, lineHeight: 26 },
  answer: { fontSize: F.md, color: C.ink, fontWeight: "600" },
  input: { minHeight: 80, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.bg, fontSize: F.md, color: C.ink, textAlignVertical: "top" },
  code: { alignItems: "center", paddingVertical: 14, borderRadius: 14, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.deep, borderStyle: "dashed" },
  codeLabel: { fontSize: F.xs, color: C.sub, fontWeight: "700" },
  codeText: { fontSize: 40, fontWeight: "900", letterSpacing: 12, color: C.ink },
  report: { fontSize: F.sm, color: C.sub, textDecorationLine: "underline", textAlign: "center" },
  radio: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: C.line },
  dotOn: { borderColor: C.brand, backgroundColor: C.brand },
  lock: { flexDirection: "row", gap: 12, marginTop: 16, padding: 16, borderRadius: 16, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  lockIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.paper2, alignItems: "center", justifyContent: "center" },
  lockKey: { fontSize: F.xs, fontWeight: "700", color: C.sub },
  lockPlace: { fontSize: F.lg, fontWeight: "800", color: C.ink, marginTop: 2 },
  lockText: { fontSize: F.sm, color: C.ink2, marginTop: 6, lineHeight: 21 },
  stepsWrap: { marginBottom: 4 },
  steps: { flexDirection: "row", gap: 6 },
  stepBar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: C.paper2 },
  stepDone: { backgroundColor: C.ok },
  stepOn: { backgroundColor: C.brand },
  stepLabels: { flexDirection: "row", marginTop: 6 },
  stepLabel: { flex: 1, fontSize: 13, color: C.faint, fontWeight: "700" },
  stepLabelOn: { color: C.ink, fontWeight: "900" },
  intro: { gap: 4 },
  introTitle: { fontSize: F.lg, fontWeight: "900", color: C.ink },
  panelFocus: { borderWidth: 1.5, borderColor: C.deep },
});
