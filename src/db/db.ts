import Dexie, { type Table } from 'dexie';
import type { DailyStat, Deck, Meta, Question, ReviewLogEntry, ReviewState } from '../types';

export class AppDB extends Dexie {
  decks!: Table<Deck, number>;
  questions!: Table<Question, number>;
  states!: Table<ReviewState, number>;
  logs!: Table<ReviewLogEntry, number>;
  daily!: Table<DailyStat, string>;
  meta!: Table<Meta, string>;

  constructor() {
    super('hoc-trac-nghiem');
    this.version(1).stores({
      decks: '++id, name, createdAt',
      questions: '++id, deckId, normText, *tags, starred, flagged, [deckId+normText]',
      states:
        'questionId, deckId, due, wrongCount, confidentWrong, [deckId+due], [deckId+graduated], [deckId+stability], [deckId+lapses], [deckId+wrongCount]',
      logs: '++id, questionId, deckId, at, day',
      daily: 'day',
      meta: 'key',
    });
  }
}

export const db = new AppDB();

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const m = await db.meta.get(key);
  return m ? (m.value as T) : fallback;
}

export async function setMeta(key: string, value: unknown) {
  await db.meta.put({ key, value });
}

/** Ngày dạng YYYY-MM-DD theo giờ địa phương */
export function dayKey(t: number | Date = Date.now()): string {
  const d = new Date(t);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${dd}`;
}

export { FAR_FUTURE, MASTERED_DAYS, HARD_LAPSES } from '../lib/constants';
