import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { db } from '../../db/db';
import { buildQueue, recordAnswer, undoAnswer, updateQuestion, type UndoToken } from '../../db/repo';
import { useSettings } from '../../lib/settings';
import { formatInterval } from '../../lib/scheduler/scheduler';
import { FAR_FUTURE } from '../../lib/constants';
import type { Question, ReviewState, StudyMode } from '../../types';
import { Button, Markdown, ProgressBar } from '../../components/ui';
import { QuestionEditor } from '../../components/QuestionEditor';
import { QuestionView, type AnswerResult } from './QuestionView';
import { Brain, CircleCheck, CircleX, Coffee, Flag, Lightbulb, PartyPopper, Pencil, Star, TriangleAlert, Undo2, X } from 'lucide-react';

const TITLES: Record<string, string> = {
  smart: 'Học hôm nay',
  learn: 'Học mới',
  review: 'Ôn tập hôm nay',
  recall: 'Nghĩ trước',
  wrong: 'Ôn câu sai',
  interleave: 'Ôn xen kẽ',
  ids: 'Ôn lại câu sai',
};

/** Các chế độ cập nhật lịch FSRS */
const FSRS_MODES: StudyMode[] = ['smart', 'learn', 'review', 'recall', 'interleave'];

interface Snapshot {
  queue: number[];
  stats: Stats;
  undo: UndoToken;
}
interface Stats {
  answered: number;
  correct: number;
  done: number;
  confidentWrong: number;
}

export default function StudyPage() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { settings } = useSettings();
  const mode = (sp.get('mode') ?? 'smart') as StudyMode;
  const deckIds = (sp.get('decks') ?? '').split(',').filter(Boolean).map(Number);
  const [hideFirst, setHideFirst] = useState(mode === 'recall' || settings.recallByDefault);

  const [loading, setLoading] = useState(true);
  const [queue, setQueue] = useState<number[]>([]);
  const [cache, setCache] = useState<Map<number, Question>>(new Map());
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [lastState, setLastState] = useState<ReviewState | null>(null);
  const [stats, setStats] = useState<Stats>({ answered: 0, correct: 0, done: 0, confidentWrong: 0 });
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [editing, setEditing] = useState<Question | null>(null);
  const [toast, setToast] = useState('');
  const [turn, setTurn] = useState(0);
  const busy = useRef(false);
  const answeredTurn = useRef(-1);

  const load = useCallback(async () => {
    setLoading(true);
    let ids: number[];
    if (mode === 'ids') ids = JSON.parse(sessionStorage.getItem('htn-ids') || '[]');
    else ids = await buildQueue(mode, deckIds, settings);
    const qs = await db.questions.bulkGet(ids);
    const m = new Map<number, Question>();
    qs.forEach((q) => q && m.set(q.id!, q));
    setCache(m);
    setQueue(ids.filter((id) => m.has(id)));
    setResult(null);
    setStats({ answered: 0, correct: 0, done: 0, confidentWrong: 0 });
    setHistory([]);
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, sp.get('decks')]);

  useEffect(() => {
    load();
  }, [load]);

  const q = queue.length ? cache.get(queue[0]) ?? null : null;
  const updateFsrs = FSRS_MODES.includes(mode);

  async function onAnswer(r: AnswerResult) {
    if (!q || busy.current) return;
    busy.current = true;
    try {
      setResult(r);
      const { state, undo } = await recordAnswer(q, r, mode, settings, updateFsrs);
      setLastState(state);
      setHistory((h) => [...h.slice(-49), { queue, stats, undo }]);
      setStats((s) => ({
        answered: s.answered + 1,
        correct: s.correct + (r.correct ? 1 : 0),
        done: s.done,
        confidentWrong: s.confidentWrong + (!r.correct && r.confidence === 'sure' ? 1 : 0),
      }));
    } finally {
      busy.current = false;
    }
  }

  const next = useCallback(() => {
    if (!q || !result || answeredTurn.current === turn) return;
    answeredTurn.current = turn;
    const requeue = !result.correct || (updateFsrs && lastState?.graduated === 0);
    setQueue((qq) => (requeue ? [...qq.slice(1), qq[0]] : qq.slice(1)));
    if (!requeue) setStats((s) => ({ ...s, done: s.done + 1 }));
    setResult(null);
    setLastState(null);
    setTurn((t) => t + 1);
  }, [q, result, lastState, updateFsrs, turn]);

  async function undo() {
    const last = history[history.length - 1];
    if (!last) return;
    await undoAnswer(last.undo);
    setHistory((h) => h.slice(0, -1));
    setQueue(last.queue);
    setStats(last.stats);
    setResult(null);
    setLastState(null);
    setTurn((t) => t + 1);
    flash('Đã hoàn tác câu trả lời');
  }

  function flash(t: string) {
    setToast(t);
    setTimeout(() => setToast(''), 1800);
  }

  async function toggleStar() {
    if (!q) return;
    const starred = q.starred ? 0 : 1;
    await updateQuestion(q.id!, { starred });
    setCache((c) => new Map(c).set(q.id!, { ...q, starred }));
    flash(starred ? 'Đã gắn sao' : 'Đã bỏ sao');
  }

  async function toggleFlag() {
    if (!q) return;
    const flagged = q.flagged ? 0 : 1;
    await updateQuestion(q.id!, { flagged });
    setCache((c) => new Map(c).set(q.id!, { ...q, flagged }));
    flash(flagged ? 'Đã báo câu sai đề — lọc trong mục Câu hỏi' : 'Đã gỡ báo lỗi');
  }

  // Tự chuyển câu khi trả lời đúng
  useEffect(() => {
    if (!result?.correct || !settings.autoNextMs) return;
    const t = setTimeout(next, settings.autoNextMs);
    return () => clearTimeout(t);
  }, [result, settings.autoNextMs, next]);

  // Phím tắt cấp trang
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (editing || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') return;
      const k = e.key.toLowerCase();
      if (result && (e.key === 'Enter' || e.key === 'ArrowRight' || e.key === ' ')) {
        e.preventDefault();
        next();
      } else if (k === 'z') undo();
      else if (k === 'e' && q) setEditing(q);
      else if (k === 'f') toggleStar();
      else if (e.key === 'Escape') nav('/');
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  const total = stats.done + queue.length;

  if (loading) return <div className="grid min-h-dvh place-items-center text-slate-500">Đang chuẩn bị câu hỏi...</div>;

  if (!q) {
    const acc = stats.answered ? Math.round((stats.correct / stats.answered) * 100) : 0;
    return (
      <div className="mx-auto grid min-h-dvh max-w-lg place-items-center p-4">
        <div className="w-full space-y-5 text-center">
          <div className="flex justify-center">{stats.answered ? <PartyPopper className="size-16 -rotate-6 text-amber-600" /> : <Coffee className="size-16 rotate-3 text-slate-500" />}</div>
          <h1 className="text-2xl font-bold">{stats.answered ? 'Hoàn thành lượt học!' : 'Không có câu nào cần học lúc này'}</h1>
          {stats.answered > 0 ? (
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl bg-white p-3 ring-1 dark:bg-slate-900">
                <div className="text-2xl font-bold">{stats.done}</div>
                <div className="text-xs text-slate-500">câu hoàn thành</div>
              </div>
              <div className="rounded-2xl bg-white p-3 ring-1 dark:bg-slate-900">
                <div className="text-2xl font-bold">{stats.answered}</div>
                <div className="text-xs text-slate-500">lượt trả lời</div>
              </div>
              <div className="rounded-2xl bg-white p-3 ring-1 dark:bg-slate-900">
                <div className={`text-2xl font-bold ${acc >= 80 ? 'text-emerald-600' : acc >= 50 ? 'text-amber-600' : 'text-red-600'}`}>{acc}%</div>
                <div className="text-xs text-slate-500">trả lời đúng</div>
              </div>
            </div>
          ) : (
            <p className="text-slate-500">
              {mode === 'review'
                ? 'Chưa có câu nào đến hạn ôn. Hãy học thêm câu mới hoặc quay lại sau.'
                : mode === 'wrong'
                  ? 'Bạn chưa sai câu nào trong phạm vi này.'
                  : 'Bạn đã hết câu mới cho hôm nay hoặc chưa có câu hỏi. Có thể tăng giới hạn trong Cài đặt.'}
            </p>
          )}
          {stats.confidentWrong > 0 && (
            <p className="rounded-xl border-2 border-dashed bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
              <TriangleAlert className="mr-1" /> Có {stats.confidentWrong} câu bạn chắc chắn nhưng trả lời sai. Những câu này sẽ được ưu tiên trong lần ôn tới.
            </p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button variant="primary" size="lg" onClick={load}>
              Học tiếp
            </Button>
            <Button size="lg" onClick={() => nav('/')}>
              Về trang chủ
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const interval = lastState && lastState.graduated && lastState.due < FAR_FUTURE ? formatInterval(lastState.due - Date.now()) : null;

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-4 pt-3 pb-28">
      <header className="flex items-center gap-3">
        <Link to="/" className="sk-press grid size-10 place-items-center rounded-lg text-2xl ring-1 hover:bg-[#ffd6d6] dark:hover:bg-red-950" aria-label="Thoát">
          <X className="size-6" />
        </Link>
        <div className="flex-1">
          <div className="mb-1 flex justify-between text-xs text-slate-500">
            <span className="font-semibold">{TITLES[mode] ?? 'Học'}</span>
            <span className="tabular-nums">
              {stats.done}/{total} · đúng {stats.answered ? Math.round((stats.correct / stats.answered) * 100) : 0}%
            </span>
          </div>
          <ProgressBar value={stats.done} max={total}  />
        </div>
      </header>

      <div className="mt-3 flex flex-wrap items-center gap-1 text-sm">
        <Button size="sm" variant="ghost" onClick={() => setHideFirst((v) => !v)} title="Ẩn lựa chọn để tự nghĩ trước">
          <Brain className="mr-1" /> {hideFirst ? 'Đang bật nghĩ trước' : 'Nghĩ trước'}
        </Button>
        <span className="flex-1" />
        <Button size="sm" variant="ghost" onClick={toggleStar} title="Gắn sao (F)">
          <Star className={q.starred ? 'fill-amber-400 text-amber-600' : ''} />
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setEditing(q)} title="Sửa câu hỏi (E)">
          <Pencil />
        </Button>
        <Button size="sm" variant="ghost" onClick={toggleFlag} title="Báo câu này sai đề">
          <Flag className={q.flagged ? 'fill-red-500 text-red-600' : ''} />
        </Button>
        <Button size="sm" variant="ghost" onClick={undo} disabled={!history.length} title="Hoàn tác (Z)">
          <Undo2 />
        </Button>
      </div>

      <main className="mt-2 flex-1">
        <QuestionView
          key={`${q.id}-${turn}`}
          q={q}
          shuffleOptions={settings.shuffleOptions}
          askConfidence={settings.askConfidence}
          hideOptionsFirst={hideFirst}
          result={result}
          onAnswer={onAnswer}
        />

        {result && (
          <div className="animate-pop mt-4 space-y-3">
            <div
              className={`animate-pop rounded-2xl border-2 border-dashed p-4 ${result.correct ? 'rotate-[-0.5deg] bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100' : 'rotate-[0.5deg] bg-red-50 text-red-900 dark:bg-red-950 dark:text-red-100'}`}
            >
              <div className="text-lg font-bold">{result.correct ? <><CircleCheck className="mr-1" />Chính xác!</> : <><CircleX className="mr-1" />Chưa đúng</>}</div>
              {!result.correct && result.confidence === 'sure' && (
                <p className="mt-1 font-medium"><TriangleAlert className="mr-1" /> Bạn chắc chắn nhưng lại sai — hãy đọc kỹ giải thích, câu này sẽ được ưu tiên ôn lại.</p>
              )}
              {result.correct && result.confidence === 'guess' && <p className="mt-1 text-sm">Đúng nhưng do đoán — câu này sẽ được ôn lại sớm hơn.</p>}
              <p className="mt-1 text-sm opacity-80">
                {lastState?.graduated === 0
                  ? `Đúng liên tiếp ${lastState.streak}/2 — câu sẽ quay lại trong lượt này.`
                  : !result.correct
                    ? 'Câu này sẽ quay lại cuối lượt học.'
                    : interval
                      ? `Ôn lại sau khoảng ${interval}.`
                      : ''}
              </p>
            </div>
            {q.explanation && (
              <div className="rounded-2xl bg-white p-5 ring-1 dark:bg-slate-900">
                <div className="mb-1 text-sm font-semibold text-slate-500"><Lightbulb className="mr-1" />Giải thích</div>
                <Markdown src={q.explanation} />
              </div>
            )}
          </div>
        )}
      </main>

      {result && (
        <div className="safe-bottom fixed inset-x-0 bottom-0 border-t-2 bg-slate-50/95 p-3 backdrop-blur dark:bg-slate-950/95">
          <div className="mx-auto max-w-2xl">
            <Button variant={result.correct ? 'success' : 'primary'} size="lg" className="w-full" onClick={next}>
              Câu tiếp theo <kbd className="rounded bg-white/20 px-1.5 text-sm">Enter</kbd>
            </Button>
          </div>
        </div>
      )}

      <p className="mt-6 hidden text-center text-xs text-slate-400 sm:block">
        Phím tắt: 1–9 / A–D chọn · Enter / → câu tiếp · Space hiện lựa chọn · Z hoàn tác · E sửa · F gắn sao · Esc thoát
      </p>

      {toast && <div className="fixed top-4 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-[#fff1b0] px-4 py-2 text-slate-900 ring-1">{toast}</div>}

      <QuestionEditor
        q={editing}
        onClose={() => setEditing(null)}
        onSaved={(nq) => setCache((c) => new Map(c).set(nq.id!, nq))}
      />
    </div>
  );
}
