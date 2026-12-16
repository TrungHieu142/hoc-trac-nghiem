import { db, getMeta, setMeta } from '../db/db';
import { createDeck, importQuestions } from '../db/repo';
import { parseText } from './parser/textParser';

/** Bộ đề có sẵn, file nằm trong public/decks */
export interface BuiltinDeck {
  id: string;
  name: string;
  description: string;
  file: string;
  color: string;
  count: number;
  /** Tự thêm vào máy người dùng ở lần mở ứng dụng kế tiếp */
  autoInstall: boolean;
}

export const BUILTIN_DECKS: BuiltinDeck[] = [
  {
    id: 'cnxhkh',
    name: 'Chủ nghĩa xã hội khoa học (330 câu)',
    description: 'Câu hỏi trắc nghiệm khách quan CNXHKH, đáp án do AI soạn – nên đối chiếu với giáo trình.',
    file: 'decks/cnxhkh.txt',
    color: '#dc2626',
    count: 330,
    autoInstall: true,
  },
];

const metaKey = (id: string) => `library:${id}`;

/** Id bộ đề đã cài (nếu còn tồn tại) */
export async function installedDeckId(id: string): Promise<number | null> {
  const deckId = await getMeta<number | null>(metaKey(id), null);
  if (deckId == null) return null;
  return (await db.decks.get(deckId)) ? deckId : null;
}

export async function installBuiltinDeck(deck: BuiltinDeck): Promise<number> {
  const res = await fetch(import.meta.env.BASE_URL + deck.file);
  if (!res.ok) throw new Error(`Không tải được bộ đề (${res.status})`);
  const parsed = parseText(await res.text()).filter((q) => q.errors.length === 0);
  const deckId = await createDeck(deck.name, deck.description, deck.color);
  await importQuestions(deckId, parsed, 'keep');
  await setMeta(metaKey(deck.id), deckId);
  return deckId;
}

let running: Promise<void> | null = null;

/** Cài các bộ đề autoInstall đúng một lần cho mỗi máy (kể cả người dùng cũ) */
export function autoInstallLibrary() {
  running ??= (async () => {
    for (const deck of BUILTIN_DECKS) {
      if (!deck.autoInstall) continue;
      const flag = `library-auto:${deck.id}`;
      if (await getMeta(flag, false)) continue;
      await setMeta(flag, true);
      try {
        await installBuiltinDeck(deck);
      } catch (e) {
        await setMeta(flag, false);
        throw e;
      }
    }
  })();
  return running;
}
