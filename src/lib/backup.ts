import { db, getMeta, setMeta } from '../db/db';
import type { DailyStat, Deck, Question, ReviewLogEntry, ReviewState } from '../types';
import { downloadText, downloadXlsx } from './parser/files';
import { LETTERS } from './parser/normalize';

export const BACKUP_APP = 'hoc-trac-nghiem';

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: 1;
  exportedAt: string;
  decks: Deck[];
  questions: Question[];
  states: ReviewState[];
  logs: ReviewLogEntry[];
  daily: DailyStat[];
}

function stamp() {
  return new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
}

export async function exportAll(includeLogs = true) {
  const data: BackupFile = {
    app: BACKUP_APP,
    version: 1,
    exportedAt: new Date().toISOString(),
    decks: await db.decks.toArray(),
    questions: await db.questions.toArray(),
    states: await db.states.toArray(),
    logs: includeLogs ? await db.logs.toArray() : [],
    daily: await db.daily.toArray(),
  };
  await downloadText(JSON.stringify(data), `sao-luu-trac-nghiem-${stamp()}.json`, 'application/json');
  await setMeta('lastBackupAt', Date.now());
}

export function isBackupFile(x: unknown): x is BackupFile {
  return !!x && typeof x === 'object' && (x as BackupFile).app === BACKUP_APP && Array.isArray((x as BackupFile).questions);
}

/** Khôi phục từ file sao lưu. merge: gộp vào dữ liệu hiện có; replace: xóa hết rồi nạp lại */
export async function restoreBackup(data: BackupFile, mode: 'merge' | 'replace', onProgress?: (p: string) => void) {
  const tables = [db.decks, db.questions, db.states, db.logs, db.daily];
  if (mode === 'replace') {
    await db.transaction('rw', tables, async () => {
      await Promise.all(tables.map((t) => t.clear()));
    });
    onProgress?.('Đang nạp bộ đề...');
    await db.decks.bulkPut(data.decks);
    for (let i = 0; i < data.questions.length; i += 2000) {
      await db.questions.bulkPut(data.questions.slice(i, i + 2000));
      onProgress?.(`Câu hỏi ${Math.min(i + 2000, data.questions.length)}/${data.questions.length}`);
    }
    await db.states.bulkPut(data.states);
    for (let i = 0; i < data.logs.length; i += 5000) await db.logs.bulkPut(data.logs.slice(i, i + 5000));
    await db.daily.bulkPut(data.daily);
    return { decks: data.decks.length, questions: data.questions.length };
  }

  // Gộp: bộ đề cùng tên thì nhập chung, câu trùng (cùng nội dung) thì bỏ qua
  const deckMap = new Map<number, number>();
  const existingDecks = await db.decks.toArray();
  for (const d of data.decks) {
    const same = existingDecks.find((e) => e.name === d.name);
    if (same) deckMap.set(d.id!, same.id!);
    else {
      const { id: oldId, ...rest } = d;
      deckMap.set(oldId!, await db.decks.add(rest as Deck));
    }
  }
  const qMap = new Map<number, number>();
  let added = 0;
  for (let i = 0; i < data.questions.length; i += 1000) {
    const chunk = data.questions.slice(i, i + 1000);
    const existing = await db.questions.where('normText').anyOf(chunk.map((q) => q.normText)).toArray();
    const byNorm = new Map(existing.map((q) => [`${q.deckId}|${q.normText}`, q.id!]));
    for (const q of chunk) {
      const deckId = deckMap.get(q.deckId);
      if (deckId === undefined) continue;
      const hit = byNorm.get(`${deckId}|${q.normText}`);
      if (hit) qMap.set(q.id!, hit);
      else {
        const { id: oldId, ...rest } = q;
        qMap.set(oldId!, await db.questions.add({ ...rest, deckId } as Question));
        added++;
      }
    }
    onProgress?.(`Câu hỏi ${Math.min(i + 1000, data.questions.length)}/${data.questions.length}`);
  }
  const states = data.states
    .filter((s) => qMap.has(s.questionId))
    .map((s) => ({ ...s, questionId: qMap.get(s.questionId)!, deckId: deckMap.get(s.deckId) ?? s.deckId }));
  // Chỉ ghi đè tiến độ nếu câu hiện tại chưa có tiến độ
  const have = new Set((await db.states.where(':id').anyOf(states.map((s) => s.questionId)).primaryKeys()) as number[]);
  await db.states.bulkPut(states.filter((s) => !have.has(s.questionId)));
  return { decks: data.decks.length, questions: added };
}

/** Xuất một bộ đề để chia sẻ (không kèm tiến độ) */
export async function exportDeck(deckId: number, format: 'json' | 'xlsx') {
  const deck = await db.decks.get(deckId);
  const qs = await db.questions.where('deckId').equals(deckId).toArray();
  const safe = (deck?.name ?? 'bo-de').replace(/[\\/:*?"<>|]+/g, '_');
  if (format === 'json') {
    const out = qs.map((q) => ({
      question: q.text,
      options: q.options.map((o) => o.text),
      answer: q.correct.map((i) => LETTERS[i]),
      explanation: q.explanation,
      tags: q.tags,
    }));
    await downloadText(JSON.stringify({ name: deck?.name, questions: out }, null, 1), `${safe}.json`, 'application/json');
  } else {
    const maxOpt = Math.max(4, ...qs.map((q) => q.options.length));
    const header = ['Câu hỏi', ...LETTERS.slice(0, maxOpt).split(''), 'Đáp án', 'Giải thích', 'Tags'];
    const rows = qs.map((q) => [
      q.text,
      ...Array.from({ length: maxOpt }, (_, i) => q.options[i]?.text ?? ''),
      q.correct.map((i) => LETTERS[i]).join(', '),
      q.explanation,
      q.tags.join(', '),
    ]);
    await downloadXlsx([header, ...rows], `${safe}.xlsx`);
  }
}

export async function needsBackupReminder(): Promise<boolean> {
  const last = await getMeta<number>('lastBackupAt', 0);
  const first = await getMeta<number>('firstUseAt', 0);
  if (!first) {
    await setMeta('firstUseAt', Date.now());
    return false;
  }
  const ref = Math.max(last, first);
  const hasProgress = (await db.logs.count()) > 0;
  return hasProgress && Date.now() - ref > 7 * 86400000;
}

export async function requestPersist(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

