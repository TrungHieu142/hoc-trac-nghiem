import Dexie from 'dexie';
import { db, dayKey } from './db';
import { HARD_LAPSES, MASTERED_DAYS } from '../lib/constants';
import type { Confidence, DailyStat, Deck, Option, Question, ReviewLogEntry, ReviewState, StudyMode } from '../types';
import { makeNormText, makeSearchText } from '../lib/parser/normalize';
import { applyAnswer, newLearningState } from '../lib/scheduler/scheduler';
import type { Settings } from '../lib/settings';
import { computeQuota, type PlanQuota } from '../lib/plan';

export const DECK_COLORS = ['#4f46e5', '#0891b2', '#059669', '#d97706', '#dc2626', '#db2777', '#7c3aed', '#475569'];

export interface QuestionInput {
  text: string;
  options: Option[];
  correct: number[];
  explanation: string;
  tags: string[];
}

// ---------------- Bộ đề ----------------

export async function createDeck(name: string, description = '', color?: string): Promise<number> {
  const count = await db.decks.count();
  return db.decks.add({
    name: name.trim() || 'Bộ đề mới',
    description,
    color: color ?? DECK_COLORS[count % DECK_COLORS.length],
    createdAt: Date.now(),
    tags: [],
  });
}

export async function updateDeck(id: number, patch: Partial<Deck>) {
  await db.decks.update(id, patch);
}

export async function deleteDeck(id: number) {
  await db.transaction('rw', [db.decks, db.questions, db.states, db.logs], async () => {
    await db.questions.where('deckId').equals(id).delete();
    await db.states.where('deckId').equals(id).delete();
    await db.logs.where('deckId').equals(id).delete();
    await db.decks.delete(id);
  });
}

/** Gộp bộ đề src vào dst */
export async function mergeDecks(src: number, dst: number) {
  if (src === dst) return;
  await db.transaction('rw', [db.decks, db.questions, db.states, db.logs], async () => {
    await db.questions.where('deckId').equals(src).modify({ deckId: dst });
    await db.states.where('deckId').equals(src).modify({ deckId: dst });
    await db.logs.where('deckId').equals(src).modify({ deckId: dst });
    await db.decks.delete(src);
  });
}

// ---------------- Câu hỏi ----------------

export function buildQuestion(deckId: number, q: QuestionInput): Question {
  return {
    deckId,
    text: q.text.trim(),
    options: q.options,
    correct: [...new Set(q.correct)].sort((a, b) => a - b),
    explanation: q.explanation ?? '',
    tags: q.tags ?? [],
    starred: 0,
    flagged: 0,
    normText: makeNormText(q.text, q.options),
    searchText: makeSearchText(q.text, q.options, q.explanation),
    createdAt: Date.now(),
  };
}

export async function updateQuestion(id: number, patch: Partial<QuestionInput & Pick<Question, 'starred' | 'flagged' | 'deckId'>>) {
  const q = await db.questions.get(id);
  if (!q) return;
  const n = { ...q, ...patch };
  if (patch.text !== undefined || patch.options !== undefined || patch.explanation !== undefined) {
    n.normText = makeNormText(n.text, n.options);
    n.searchText = makeSearchText(n.text, n.options, n.explanation);
  }
  await db.questions.put(n);
  if (patch.deckId !== undefined) await db.states.update(id, { deckId: patch.deckId });
}

/** Tìm câu đã có trong CSDL trùng với các câu sắp nhập. Trả về map: chỉ số → câu đã có */
export async function findExistingDuplicates(items: QuestionInput[]): Promise<Map<number, Question>> {
  const res = new Map<number, Question>();
  const CH = 2000;
  for (let i = 0; i < items.length; i += CH) {
    const slice = items.slice(i, i + CH);
    const norms = slice.map((q) => makeNormText(q.text, q.options));
    const found = await db.questions.where('normText').anyOf(norms).toArray();
    const byNorm = new Map(found.map((q) => [q.normText, q]));
    norms.forEach((n, j) => {
      const q = byNorm.get(n);
      if (q) res.set(i + j, q);
    });
  }
  return res;
}

export interface ImportResult {
  added: number;
  updated: number;
  skipped: number;
}

/** Nhập theo lô 1000 câu, có báo tiến độ */
export async function importQuestions(
  deckId: number,
  items: QuestionInput[],
  dupMode: 'skip' | 'overwrite' | 'keep',
  onProgress?: (done: number, total: number) => void,
): Promise<ImportResult> {
  const result: ImportResult = { added: 0, updated: 0, skipped: 0 };
  const seen = new Set<string>();
  const CH = 1000;
  for (let i = 0; i < items.length; i += CH) {
    const chunk = items.slice(i, i + CH).map((q) => buildQuestion(deckId, q));
    await db.transaction('rw', db.questions, async () => {
      const existing =
        dupMode === 'keep' ? [] : await db.questions.where('normText').anyOf(chunk.map((q) => q.normText)).toArray();
      const byNorm = new Map(existing.map((q) => [q.normText, q]));
      const toAdd: Question[] = [];
      const toPut: Question[] = [];
      for (const q of chunk) {
        if (dupMode !== 'keep') {
          if (seen.has(q.normText)) {
            result.skipped++;
            continue;
          }
          seen.add(q.normText);
          const ex = byNorm.get(q.normText);
          if (ex) {
            if (dupMode === 'overwrite') {
              toPut.push({ ...q, id: ex.id, deckId: ex.deckId, starred: ex.starred, flagged: ex.flagged, createdAt: ex.createdAt });
              result.updated++;
            } else result.skipped++;
            continue;
          }
        }
        toAdd.push(q);
      }
      if (toAdd.length) await db.questions.bulkAdd(toAdd);
      if (toPut.length) await db.questions.bulkPut(toPut);
      result.added += toAdd.length;
    });
    onProgress?.(Math.min(i + CH, items.length), items.length);
    await new Promise((r) => setTimeout(r, 0)); // nhường luồng cho giao diện
  }
  return result;
}

export async function deleteQuestions(ids: number[]) {
  await db.transaction('rw', [db.questions, db.states, db.logs], async () => {
    await db.questions.bulkDelete(ids);
    await db.states.bulkDelete(ids);
    await db.logs.where('questionId').anyOf(ids).delete();
  });
}

export async function moveQuestions(ids: number[], deckId: number) {
  await db.transaction('rw', [db.questions, db.states, db.logs], async () => {
    await db.questions.where(':id').anyOf(ids).modify({ deckId });
    await db.states.where(':id').anyOf(ids).modify({ deckId });
    await db.logs.where('questionId').anyOf(ids).modify({ deckId });
  });
}

/** Xóa sạch tiến độ: trạng thái ôn, lịch sử trả lời và phần số liệu theo ngày do các lượt đó đóng góp */
export async function resetProgress(opts: { deckId?: number; ids?: number[] }) {
  await db.transaction('rw', [db.states, db.logs, db.daily], async () => {
    let logs: ReviewLogEntry[] = [];
    if (opts.ids) {
      await db.states.bulkDelete(opts.ids);
      logs = await db.logs.where('questionId').anyOf(opts.ids).toArray();
    } else if (opts.deckId !== undefined) {
      await db.states.where('deckId').equals(opts.deckId).delete();
      logs = await db.logs.where('deckId').equals(opts.deckId).toArray();
    }
    if (!logs.length) return;
    await db.logs.bulkDelete(logs.map((l) => l.id!));
    const byDay = new Map<string, ReviewLogEntry[]>();
    for (const l of logs) byDay.set(l.day, [...(byDay.get(l.day) ?? []), l]);
    for (const [day, ls] of byDay) {
      const d = await db.daily.get(day);
      if (!d) continue;
      const count = Math.max(0, d.count - ls.length);
      if (count === 0) {
        await db.daily.delete(day);
        continue;
      }
      const reviews = ls.filter((l) => !l.isNew && l.mode !== 'exam').length;
      await db.daily.put({
        day,
        count,
        correct: Math.max(0, d.correct - ls.filter((l) => l.correct).length),
        newCount: Math.max(0, d.newCount - ls.filter((l) => l.isNew).length),
        reviewCount: Math.max(0, (d.reviewCount ?? 0) - reviews),
        ms: Math.max(0, d.ms - ls.reduce((t, l) => t + l.ms, 0)),
      });
    }
  });
}

// ---------------- Ghi kết quả trả lời ----------------

export interface UndoToken {
  questionId: number;
  prevState?: ReviewState;
  logId: number;
  day: string;
  delta: Pick<DailyStat, 'count' | 'correct' | 'newCount' | 'reviewCount' | 'ms'>;
}

export async function recordAnswer(
  q: Question,
  ans: { correct: boolean; confidence: Confidence | null; ms: number },
  mode: StudyMode,
  settings: Settings,
  updateFsrs: boolean,
): Promise<{ state: ReviewState; undo: UndoToken }> {
  const now = new Date();
  const day = dayKey(now);
  return db.transaction('rw', [db.states, db.logs, db.daily], async () => {
    const prev = await db.states.get(q.id!);
    const base = prev ? { ...prev, deckId: q.deckId } : newLearningState(q.id!, q.deckId);
    const state = applyAnswer(base, ans, {
      retention: settings.retention,
      fastSeconds: settings.fastSeconds,
      updateFsrs,
      learning: true,
      now,
    });
    await db.states.put(state);
    const ms = Math.min(ans.ms, 10 * 60 * 1000);
    const logId = await db.logs.add({
      questionId: q.id!,
      deckId: q.deckId,
      at: now.getTime(),
      day,
      correct: ans.correct ? 1 : 0,
      confidence: ans.confidence,
      ms,
      mode,
      isNew: prev ? 0 : 1,
    });
    const delta = {
      count: 1,
      correct: ans.correct ? 1 : 0,
      newCount: prev ? 0 : 1,
      reviewCount: updateFsrs && prev?.graduated === 1 ? 1 : 0,
      ms,
    };
    const d = (await db.daily.get(day)) ?? { day, count: 0, correct: 0, newCount: 0, reviewCount: 0, ms: 0 };
    await db.daily.put({
      day,
      count: d.count + delta.count,
      correct: d.correct + delta.correct,
      newCount: d.newCount + delta.newCount,
      reviewCount: (d.reviewCount ?? 0) + delta.reviewCount,
      ms: d.ms + delta.ms,
    });
    return { state, undo: { questionId: q.id!, prevState: prev, logId, day, delta } };
  });
}

export async function undoAnswer(t: UndoToken) {
  await db.transaction('rw', [db.states, db.logs, db.daily], async () => {
    if (t.prevState) await db.states.put(t.prevState);
    else await db.states.delete(t.questionId);
    await db.logs.delete(t.logId);
    const d = await db.daily.get(t.day);
    if (d)
      await db.daily.put({
        day: t.day,
        count: Math.max(0, d.count - t.delta.count),
        correct: Math.max(0, d.correct - t.delta.correct),
        newCount: Math.max(0, d.newCount - t.delta.newCount),
        reviewCount: Math.max(0, (d.reviewCount ?? 0) - t.delta.reviewCount),
        ms: Math.max(0, d.ms - t.delta.ms),
      });
  });
}

// ---------------- Tạo hàng đợi học ----------------

async function allDeckIds(): Promise<number[]> {
  return (await db.decks.toCollection().primaryKeys()) as number[];
}

/** Câu chưa tốt nghiệp (mới hoặc đang học dở), ưu tiên câu đang học dở */
/** Câu đang học dở (chưa tốt nghiệp) và câu chưa học lần nào của một bộ đề */
async function newCandidates(d: number): Promise<{ learning: number[]; fresh: number[] }> {
  const [qids, grad, learning] = await Promise.all([
    db.questions.where('deckId').equals(d).primaryKeys(),
    db.states.where('[deckId+graduated]').equals([d, 1]).primaryKeys(),
    db.states.where('[deckId+graduated]').equals([d, 0]).primaryKeys(),
  ]);
  const g = new Set(grad as number[]);
  const l = learning as number[];
  const ls = new Set(l);
  return { learning: l, fresh: (qids as number[]).filter((id) => !g.has(id) && !ls.has(id)) };
}

// ---------------- Kế hoạch học ----------------

export async function getPlanQuota(deck: Deck): Promise<(PlanQuota & { introducedToday: number }) | null> {
  if (!deck.plan) return null;
  const today = dayKey();
  const [total, touched, introducedToday] = await Promise.all([
    db.questions.where('deckId').equals(deck.id!).count(),
    db.states.where('deckId').equals(deck.id!).count(),
    db.logs
      .where('day')
      .equals(today)
      .filter((l) => l.deckId === deck.id && l.isNew === 1)
      .count(),
  ]);
  return { ...computeQuota(deck.plan, today, Math.max(0, total - touched), introducedToday), introducedToday };
}

/**
 * Câu mới được phép học hôm nay, theo từng bộ đề.
 * Bộ đề có kế hoạch dùng chỉ tiêu riêng; các bộ còn lại chia nhau giới hạn "câu mới mỗi ngày" trong Cài đặt.
 * Câu đang học dở luôn được đưa vào (không tính vào chỉ tiêu).
 */
export async function getNewToday(deckIds: number[], s: Settings): Promise<Map<number, { learning: number[]; fresh: number[] }>> {
  const planDecks = await db.decks.filter((d) => !!d.plan).toArray();
  const quotas = new Map<number, number>();
  let planIntroduced = 0;
  for (const d of planDecks) {
    const q = await getPlanQuota(d);
    if (!q) continue;
    quotas.set(d.id!, q.leftToday);
    planIntroduced += q.introducedToday;
  }
  const today = await getToday();
  let shared = Math.max(0, s.newPerDay - Math.max(0, today.newCount - planIntroduced));
  const out = new Map<number, { learning: number[]; fresh: number[] }>();
  for (const d of deckIds) {
    const { learning, fresh } = await newCandidates(d);
    const n = quotas.has(d) ? quotas.get(d)! : shared;
    const take = fresh.slice(0, n);
    if (!quotas.has(d)) shared -= take.length;
    out.set(d, { learning, fresh: take });
  }
  return out;
}

/** Số câu chưa học lần nào sẽ được học hôm nay (hiển thị ở trang chủ) */
export async function countNewToday(deckIds: number[], s: Settings): Promise<number> {
  const m = await getNewToday(deckIds.length ? deckIds : await allDeckIds(), s);
  let n = 0;
  for (const g of m.values()) n += g.fresh.length;
  return n;
}

export async function getDueIds(deckIds: number[], limit: number, now = Date.now()): Promise<number[]> {
  const states: ReviewState[] = [];
  for (const d of deckIds) {
    states.push(...(await db.states.where('[deckId+due]').between([d, Dexie.minKey], [d, now], true, true).toArray()));
  }
  states.sort((a, b) => b.confidentWrong - a.confidentWrong || a.due - b.due);
  return states.slice(0, limit).map((s) => s.questionId);
}

export async function getWrongIds(deckIds: number[], limit: number): Promise<number[]> {
  const states: ReviewState[] = [];
  for (const d of deckIds) {
    states.push(...(await db.states.where('[deckId+wrongCount]').between([d, 1], [d, Dexie.maxKey], true, true).toArray()));
  }
  states.sort((a, b) => b.confidentWrong - a.confidentWrong || b.wrongCount - a.wrongCount || b.lastWrongAt - a.lastWrongAt);
  return states.slice(0, limit).map((s) => s.questionId);
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Xen kẽ các nhóm theo vòng tròn: d1, d2, d3, d1, d2... */
export function roundRobin<T>(groups: T[][]): T[] {
  const out: T[] = [];
  const max = Math.max(0, ...groups.map((g) => g.length));
  for (let i = 0; i < max; i++) for (const g of groups) if (i < g.length) out.push(g[i]);
  return out;
}

export async function getToday(): Promise<DailyStat> {
  const day = dayKey();
  return (await db.daily.get(day)) ?? { day, count: 0, correct: 0, newCount: 0, reviewCount: 0, ms: 0 };
}

export async function buildQueue(mode: StudyMode, deckIdsIn: number[], s: Settings): Promise<number[]> {
  const deckIds = deckIdsIn.length ? deckIdsIn : await allDeckIds();
  const today = await getToday();
  const reviewLeft = Math.max(0, s.reviewLimit - (today.reviewCount ?? 0));
  const newIds = async () =>
    [...(await getNewToday(deckIds, s)).values()].flatMap((g) => [...g.learning, ...g.fresh]).slice(0, s.sessionNew);
  switch (mode) {
    case 'learn':
      return newIds();
    case 'review':
      return getDueIds(deckIds, reviewLeft);
    case 'smart':
    case 'recall': {
      const due = await getDueIds(deckIds, reviewLeft);
      return [...due, ...(await newIds())];
    }
    case 'wrong':
      return getWrongIds(deckIds, 50);
    case 'interleave': {
      const groups: number[][] = [];
      const fresh = await getNewToday(deckIds, s);
      const per = Math.ceil(s.sessionNew / deckIds.length);
      let freshTotal = 0;
      for (const d of deckIds) {
        const due = await getDueIds([d], reviewLeft);
        const g = fresh.get(d);
        const f = g ? [...g.learning, ...g.fresh].slice(0, per) : [];
        freshTotal += f.length;
        groups.push(shuffle([...due, ...f]));
      }
      return roundRobin(groups).slice(0, reviewLeft + freshTotal);
    }
    default:
      return [];
  }
}

/** Bốc ngẫu nhiên n câu từ các bộ đề (cho thi thử) */
export async function randomQuestionIds(deckIds: number[], n: number): Promise<number[]> {
  const ids: number[] = [];
  for (const d of deckIds.length ? deckIds : await allDeckIds()) {
    ids.push(...((await db.questions.where('deckId').equals(d).primaryKeys()) as number[]));
  }
  return shuffle(ids).slice(0, n);
}

// ---------------- Thống kê ----------------

export interface DeckStats {
  total: number;
  newCount: number;
  learning: number;
  mastered: number;
  due: number;
  hard: number;
  wrong: number;
}

export async function getDeckStats(deckId: number, now = Date.now()): Promise<DeckStats> {
  const [total, touched, mastered, due, hard, wrong] = await Promise.all([
    db.questions.where('deckId').equals(deckId).count(),
    db.states.where('deckId').equals(deckId).count(),
    db.states.where('[deckId+stability]').between([deckId, MASTERED_DAYS], [deckId, Dexie.maxKey], true, true).count(),
    db.states.where('[deckId+due]').between([deckId, Dexie.minKey], [deckId, now], true, true).count(),
    db.states.where('[deckId+lapses]').between([deckId, HARD_LAPSES], [deckId, Dexie.maxKey], true, true).count(),
    db.states.where('[deckId+wrongCount]').between([deckId, 1], [deckId, Dexie.maxKey], true, true).count(),
  ]);
  return { total, newCount: Math.max(0, total - touched), learning: Math.max(0, touched - mastered), mastered, due, hard, wrong };
}

export async function getOverview(now = Date.now()) {
  const [total, due, graduated, today, streak] = await Promise.all([
    db.questions.count(),
    db.states.where('due').belowOrEqual(now).count(),
    db.states.count(),
    getToday(),
    getStreak(),
  ]);
  return { total, due, newCount: Math.max(0, total - graduated), today, streak };
}

export async function getStreak(): Promise<number> {
  let streak = 0;
  const d = new Date();
  const todayHas = ((await db.daily.get(dayKey(d)))?.count ?? 0) > 0;
  if (!todayHas) d.setDate(d.getDate() - 1);
  for (;;) {
    const row = await db.daily.get(dayKey(d));
    if (!row || row.count === 0) break;
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}
