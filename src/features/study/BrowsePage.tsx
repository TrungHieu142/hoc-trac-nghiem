import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { Button, Card, DeckPicker, Markdown } from '../../components/ui';
import { LETTERS } from '../../lib/parser/normalize';
import type { Question } from '../../types';
import { BookOpenText, Check, ChevronLeft, ChevronRight, Lightbulb, X } from 'lucide-react';

const PAGE = 30;

function BrowseItem({ q, n, hide }: { q: Question; n: number; hide: boolean }) {
  const [show, setShow] = useState(false);
  const visible = !hide || show;
  return (
    <Card className="space-y-2">
      <div className="flex gap-2">
        <span className="text-sm font-semibold text-slate-400">{n}.</span>
        <Markdown src={q.text} className="font-medium" />
      </div>
      <ul className="space-y-1 pl-6 text-sm">
        {q.options.map((o, i) => (
          <li key={i} className={visible && q.correct.includes(i) ? 'font-semibold text-emerald-700 dark:text-emerald-400' : ''}>
            {LETTERS[i]}. <Markdown inline src={o.text} /> {visible && q.correct.includes(i) && <Check className="text-emerald-600" />}
          </li>
        ))}
      </ul>
      {hide && !show && (
        <Button size="sm" variant="ghost" onClick={() => setShow(true)}>
          Xem đáp án
        </Button>
      )}
      {visible && q.explanation && (
        <p className="pl-6 text-sm text-slate-500">
          <Lightbulb className="mr-1" /> <Markdown inline src={q.explanation} />
        </p>
      )}
    </Card>
  );
}

export default function BrowsePage() {
  const [sp] = useSearchParams();
  const [decks, setDecks] = useState<number[]>((sp.get('decks') ?? '').split(',').filter(Boolean).map(Number));
  const [page, setPage] = useState(0);
  const [hide, setHide] = useState(false);

  const data = useLiveQuery(async () => {
    const coll = decks.length ? db.questions.where('deckId').anyOf(decks) : db.questions.toCollection();
    const total = await coll.count();
    const items = await (decks.length ? db.questions.where('deckId').anyOf(decks) : db.questions.toCollection())
      .offset(page * PAGE)
      .limit(PAGE)
      .toArray();
    return { total, items };
  }, [decks.join(','), page]);

  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE));

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      <div className="flex items-center gap-3">
        <Link to="/" className="grid size-10 place-items-center rounded-xl text-2xl text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800">
          <X className="size-6" />
        </Link>
        <h1 className="flex-1 text-2xl font-bold"><BookOpenText className="mr-1.5" />Duyệt nhanh</h1>
        <Button size="sm" onClick={() => setHide(!hide)}>
          {hide ? 'Hiện đáp án' : 'Ẩn đáp án'}
        </Button>
      </div>
      <DeckPicker value={decks} onChange={(v) => { setDecks(v); setPage(0); }} />
      <p className="text-sm text-slate-500">{data?.total.toLocaleString('vi') ?? '…'} câu</p>
      <div className="space-y-3">
        {data?.items.map((q, i) => <BrowseItem key={q.id} q={q} n={page * PAGE + i + 1} hide={hide} />)}
      </div>
      <div className="flex items-center justify-center gap-3 pb-8">
        <Button size="sm" disabled={page === 0} onClick={() => { setPage(page - 1); scrollTo(0, 0); }}>
          <ChevronLeft /> Trước
        </Button>
        <span className="text-sm">
          Trang {page + 1}/{pages}
        </span>
        <Button size="sm" disabled={page >= pages - 1} onClick={() => { setPage(page + 1); scrollTo(0, 0); }}>
          Sau <ChevronRight />
        </Button>
      </div>
    </div>
  );
}
