import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useWindowVirtualizer } from '@tanstack/react-virtual';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { db } from '../../db/db';
import { createDeck, deleteQuestions, moveQuestions, resetProgress, updateQuestion } from '../../db/repo';
import { FAR_FUTURE, MASTERED_DAYS } from '../../lib/constants';
import type { Question, ReviewState } from '../../types';
import { Button, Empty, inputCls } from '../../components/ui';
import { QuestionEditor } from '../../components/QuestionEditor';
import { queryQuestionIds, STATUS_LABEL, type QuestionFilter, type StatusFilter } from './query';
import { ChevronLeft, ChevronRight, Flag, RotateCcw, Search, Star, Trash2 } from 'lucide-react';

const PAGE = 1000;

function statusOf(s?: ReviewState): { label: string; cls: string } {
  if (!s || s.due >= FAR_FUTURE) return { label: 'Chưa học', cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' };
  if (s.stability >= MASTERED_DAYS) return { label: 'Đã thuộc', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' };
  return { label: 'Đang học', cls: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300' };
}

export default function QuestionsPage() {
  const decks = useLiveQuery(() => db.decks.orderBy('createdAt').toArray(), []) ?? [];
  const deckMap = useMemo(() => new Map(decks.map((d) => [d.id!, d])), [decks]);
  const [filter, setFilter] = useState<QuestionFilter>({ deckId: 'all', tag: '', status: 'all', search: '' });
  const [searchInput, setSearchInput] = useState('');
  const [ids, setIds] = useState<number[] | null>(null);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [rows, setRows] = useState<Map<number, { q: Question; s?: ReviewState }>>(new Map());
  const [editing, setEditing] = useState<Question | null>(null);
  const [version, setVersion] = useState(0);
  const [moveTo, setMoveTo] = useState('');
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const [margin, setMargin] = useState(0);

  // Tìm kiếm có debounce
  useEffect(() => {
    const t = setTimeout(() => setFilter((f) => ({ ...f, search: searchInput })), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    let cancel = false;
    setIds(null);
    queryQuestionIds(filter).then((r) => {
      if (cancel) return;
      setIds(r);
      setPage(0);
      setRows(new Map());
    });
    return () => {
      cancel = true;
    };
  }, [filter, version]);

  const pageIds = useMemo(() => (ids ?? []).slice(page * PAGE, page * PAGE + PAGE), [ids, page]);
  const pages = Math.max(1, Math.ceil((ids?.length ?? 0) / PAGE));

  useLayoutEffect(() => {
    setMargin(listRef.current?.offsetTop ?? 0);
  }, [ids, selected.size]);

  const virt = useWindowVirtualizer({
    count: pageIds.length,
    estimateSize: () => 76,
    overscan: 10,
    scrollMargin: margin,
  });
  const items = virt.getVirtualItems();

  // Chỉ tải dữ liệu của các dòng đang hiển thị
  useEffect(() => {
    const need = items.map((v) => pageIds[v.index]).filter((id) => id !== undefined && !rows.has(id));
    if (!need.length) return;
    let cancel = false;
    Promise.all([db.questions.bulkGet(need), db.states.bulkGet(need)]).then(([qs, ss]) => {
      if (cancel) return;
      setRows((m) => {
        const n = new Map(m);
        qs.forEach((q, i) => q && n.set(q.id!, { q, s: ss[i] }));
        return n;
      });
    });
    return () => {
      cancel = true;
    };
  });

  const toggle = (id: number) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  async function bulk(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
      setSelected(new Set());
      setVersion((v) => v + 1);
    } finally {
      setBusy(false);
    }
  }

  const sel = [...selected];
  const allTags = useLiveQuery(async () => {
    const keys = (await db.questions.orderBy('tags').uniqueKeys()) as string[];
    return keys.slice(0, 300);
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Câu hỏi</h1>
          <p className="text-slate-500">{ids ? `${ids.length.toLocaleString('vi')} câu khớp bộ lọc` : 'Đang lọc...'}</p>
        </div>
        <div className="flex gap-2">
          <Link to="/decks">
            <Button size="sm">Quản lý bộ đề</Button>
          </Link>
          <Link to="/import">
            <Button size="sm" variant="primary">
              + Nhập
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-slate-500" />
          <input className={`${inputCls} pl-10`} placeholder="Tìm (không cần dấu)..." value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
        </div>
        <select className={inputCls} value={filter.deckId} onChange={(e) => setFilter({ ...filter, deckId: e.target.value === 'all' ? 'all' : Number(e.target.value) })}>
          <option value="all">Tất cả bộ đề</option>
          {decks.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <select className={inputCls} value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value as StatusFilter })}>
          {Object.entries(STATUS_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select className={inputCls} value={filter.tag} onChange={(e) => setFilter({ ...filter, tag: e.target.value })}>
          <option value="">Tất cả tags</option>
          {allTags?.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>

      {sel.length > 0 && (
        <div className="sticky top-14 z-20 -mx-4 flex flex-wrap items-center gap-2 border-y border-indigo-200 bg-indigo-50/95 px-4 py-2 backdrop-blur dark:border-indigo-900 dark:bg-indigo-950/95">
          <b className="text-sm">Đã chọn {sel.length.toLocaleString('vi')}</b>
          <select className="rounded-lg border border-slate-300 bg-white p-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
            <option value="">Chuyển sang bộ đề...</option>
            {decks.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
            <option value="new">+ Tách thành bộ đề mới</option>
          </select>
          <Button
            size="sm"
            disabled={!moveTo || busy}
            onClick={() =>
              bulk(async () => {
                let target = Number(moveTo);
                if (moveTo === 'new') {
                  const name = prompt('Tên bộ đề mới:', 'Bộ đề tách');
                  if (!name) return;
                  target = await createDeck(name);
                }
                await moveQuestions(sel, target);
                setMoveTo('');
              })
            }
          >
            Chuyển
          </Button>
          <Button size="sm" disabled={busy} onClick={() => bulk(() => Promise.all(sel.map((id) => updateQuestion(id, { starred: 1 }))))}>
            <Star /> Gắn sao
          </Button>
          <Button size="sm" disabled={busy} onClick={() => confirm(`Đặt lại tiến độ học của ${sel.length} câu?`) && bulk(() => resetProgress({ ids: sel }))}>
            <RotateCcw /> Đặt lại tiến độ
          </Button>
          <Button size="sm" variant="danger" disabled={busy} onClick={() => confirm(`Xóa vĩnh viễn ${sel.length} câu hỏi? Không thể hoàn tác.`) && bulk(() => deleteQuestions(sel))}>
            <Trash2 /> Xóa
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            Bỏ chọn
          </Button>
        </div>
      )}

      {ids && ids.length > 0 && (
        <div className="flex items-center gap-3 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="size-4"
              checked={selected.size > 0 && selected.size === ids.length}
              onChange={(e) => setSelected(e.target.checked ? new Set(ids) : new Set())}
            />
            Chọn tất cả {ids.length.toLocaleString('vi')} kết quả
          </label>
        </div>
      )}

      {ids && ids.length === 0 && <Empty>Không có câu hỏi nào khớp bộ lọc.</Empty>}

      <div ref={listRef} style={{ height: virt.getTotalSize(), position: 'relative' }}>
        {items.map((v) => {
          const id = pageIds[v.index];
          const r = rows.get(id);
          const st = statusOf(r?.s);
          return (
            <div
              key={id}
              data-index={v.index}
              ref={virt.measureElement}
              className="absolute inset-x-0 pb-2"
              style={{ transform: `translateY(${v.start - virt.options.scrollMargin}px)` }}
            >
              <div className="flex items-start gap-3 rounded-xl bg-white p-3 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
                <input type="checkbox" className="mt-1 size-5 shrink-0" checked={selected.has(id)} onChange={() => toggle(id)} aria-label="Chọn câu" />
                <button className="min-w-0 flex-1 text-left" onClick={() => r && setEditing(r.q)}>
                  <div className="line-clamp-2 font-medium">{r ? r.q.text : '…'}</div>
                  {r && (
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className={`rounded-full px-2 py-0.5 ${st.cls}`}>{st.label}</span>
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <i className="size-2 rounded-full" style={{ background: deckMap.get(r.q.deckId)?.color }} />
                        {deckMap.get(r.q.deckId)?.name}
                      </span>
                      {r.q.starred ? <Star className="fill-amber-400 text-amber-600" /> : null}
                      {r.q.flagged ? <span className="inline-flex items-center gap-1 text-red-600"><Flag className="size-4 fill-red-500" /> sai đề</span> : null}
                      {r.s && r.s.wrongCount > 0 && <span className="text-red-500">sai {r.s.wrongCount} lần</span>}
                      {r.q.tags.map((t) => (
                        <span key={t} className="rounded bg-slate-100 px-1.5 dark:bg-slate-800">
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 pb-4">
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
      )}

      <QuestionEditor
        q={editing}
        onClose={() => setEditing(null)}
        onSaved={(q) => {
          setRows((m) => new Map(m).set(q.id!, { q, s: m.get(q.id!)?.s }));
          if (q.deckId !== editing?.deckId) setVersion((v) => v + 1);
        }}
      />
    </div>
  );
}
