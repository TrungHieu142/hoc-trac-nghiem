import { db } from '../../db/db';
import { FAR_FUTURE, HARD_LAPSES, MASTERED_DAYS } from '../../lib/constants';
import { removeDiacritics } from '../../lib/parser/normalize';

export type StatusFilter = 'all' | 'new' | 'learning' | 'mastered' | 'wrong' | 'hard' | 'confident' | 'starred' | 'flagged';

export const STATUS_LABEL: Record<StatusFilter, string> = {
  all: 'Tất cả trạng thái',
  new: 'Chưa học',
  learning: 'Đang học',
  mastered: 'Đã thuộc',
  wrong: 'Từng sai',
  hard: 'Câu khó (quên ≥ 3 lần)',
  confident: 'Tự tin nhưng sai',
  starred: 'Gắn sao',
  flagged: 'Báo sai đề',
};

export interface QuestionFilter {
  deckId: number | 'all';
  tag: string;
  status: StatusFilter;
  search: string;
}

function intersect(a: number[], b: Iterable<number>): number[] {
  const s = new Set(b);
  return a.filter((x) => s.has(x));
}

/** Trả về danh sách id câu hỏi khớp bộ lọc (chạy được với hàng trăm nghìn câu) */
export async function queryQuestionIds(f: QuestionFilter): Promise<number[]> {
  let ids = (
    f.deckId === 'all' ? await db.questions.toCollection().primaryKeys() : await db.questions.where('deckId').equals(f.deckId).primaryKeys()
  ) as number[];

  if (f.tag.trim()) ids = intersect(ids, (await db.questions.where('tags').equals(f.tag.trim()).primaryKeys()) as number[]);

  switch (f.status) {
    case 'starred':
      ids = intersect(ids, (await db.questions.where('starred').equals(1).primaryKeys()) as number[]);
      break;
    case 'flagged':
      ids = intersect(ids, (await db.questions.where('flagged').equals(1).primaryKeys()) as number[]);
      break;
    case 'new': {
      const grad = new Set((await db.states.where('due').below(FAR_FUTURE).primaryKeys()) as number[]);
      ids = ids.filter((id) => !grad.has(id));
      break;
    }
    case 'learning':
      ids = intersect(ids, (await db.states.where('due').below(FAR_FUTURE).filter((s) => s.stability < MASTERED_DAYS).primaryKeys()) as number[]);
      break;
    case 'mastered':
      ids = intersect(ids, (await db.states.where('due').below(FAR_FUTURE).filter((s) => s.stability >= MASTERED_DAYS).primaryKeys()) as number[]);
      break;
    case 'wrong':
      ids = intersect(ids, (await db.states.where('wrongCount').above(0).primaryKeys()) as number[]);
      break;
    case 'hard':
      ids = intersect(ids, (await db.states.filter((s) => s.lapses >= HARD_LAPSES).primaryKeys()) as number[]);
      break;
    case 'confident':
      ids = intersect(ids, (await db.states.where('confidentWrong').equals(1).primaryKeys()) as number[]);
      break;
  }

  const term = removeDiacritics(f.search.trim().toLowerCase());
  if (term) {
    const out: number[] = [];
    for (let i = 0; i < ids.length; i += 2000) {
      const chunk = await db.questions.bulkGet(ids.slice(i, i + 2000));
      for (const q of chunk) if (q && q.searchText.includes(term)) out.push(q.id!);
    }
    ids = out;
  }
  return ids;
}
