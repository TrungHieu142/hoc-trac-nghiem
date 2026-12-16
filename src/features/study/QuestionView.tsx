import { useEffect, useMemo, useRef, useState } from 'react';
import type { Confidence, Question } from '../../types';
import { Button, Markdown } from '../../components/ui';
import { LETTERS } from '../../lib/parser/normalize';
import { shuffle } from '../../db/repo';
import { Brain, Check } from 'lucide-react';

/** Xáo thứ tự lựa chọn, giữ nguyên vị trí các lựa chọn "cố định" */
export function shuffledOrder(q: Question, enabled: boolean): number[] {
  const idx = q.options.map((_, i) => i);
  if (!enabled) return idx;
  const movable = idx.filter((i) => !q.options[i].fixed);
  const sh = shuffle(movable);
  let k = 0;
  return idx.map((i) => (q.options[i].fixed ? i : sh[k++]));
}

export function isCorrectSelection(q: Question, selected: number[]): boolean {
  const a = [...selected].sort((x, y) => x - y);
  return a.length === q.correct.length && a.every((v, i) => v === q.correct[i]);
}

export interface AnswerResult {
  selected: number[];
  correct: boolean;
  confidence: Confidence | null;
  ms: number;
}

const CONF: { key: Confidence; label: string; hint: string; cls: string }[] = [
  { key: 'sure', label: 'Chắc chắn', hint: '1', cls: 'bg-emerald-600 hover:bg-emerald-700 text-white' },
  { key: 'unsure', label: 'Phân vân', hint: '2', cls: 'bg-amber-500 hover:bg-amber-600 text-white' },
  { key: 'guess', label: 'Đoán bừa', hint: '3', cls: 'bg-slate-500 hover:bg-slate-600 text-white' },
];

/**
 * Hiển thị một câu hỏi và xử lý trả lời.
 * Luồng: (ẩn lựa chọn nếu "Nghĩ trước") → chọn → (hỏi mức tự tin) → hiện kết quả.
 */
export function QuestionView({
  q,
  shuffleOptions,
  askConfidence,
  hideOptionsFirst,
  result,
  onAnswer,
  instantFeedback = true,
  initialSelected,
  onSelectChange,
  fixedOrder,
}: {
  q: Question;
  shuffleOptions: boolean;
  askConfidence: boolean;
  hideOptionsFirst: boolean;
  result: AnswerResult | null;
  onAnswer: (r: AnswerResult) => void;
  /** false: chế độ thi – chỉ ghi nhận lựa chọn */
  instantFeedback?: boolean;
  initialSelected?: number[];
  onSelectChange?: (sel: number[]) => void;
  /** Thứ tự lựa chọn cố định (dùng trong thi thử để không xáo lại khi quay lại câu cũ) */
  fixedOrder?: number[];
}) {
  const order = useMemo(() => fixedOrder ?? shuffledOrder(q, shuffleOptions), [q, shuffleOptions, fixedOrder]);
  const multi = q.correct.length > 1;
  const [revealed, setRevealed] = useState(!hideOptionsFirst);
  const [selected, setSelected] = useState<number[]>(initialSelected ?? []);
  const [pendingConf, setPendingConf] = useState(false);
  const shownAt = useRef(performance.now());

  useEffect(() => {
    setRevealed(!hideOptionsFirst);
    setSelected(initialSelected ?? []);
    setPendingConf(false);
    shownAt.current = performance.now();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.id, hideOptionsFirst]);

  useEffect(() => {
    if (revealed) shownAt.current = performance.now();
  }, [revealed]);

  const answered = !!result;
  const elapsedRef = useRef(0);

  function finish(sel: number[], confidence: Confidence | null) {
    onAnswer({ selected: sel, correct: isCorrectSelection(q, sel), confidence, ms: elapsedRef.current || performance.now() - shownAt.current });
    setPendingConf(false);
  }

  function choose(origIdx: number) {
    if (answered || !revealed) return;
    // Đang hỏi mức tự tin: vẫn cho đổi đáp án trước khi chốt
    if (pendingConf) {
      if (multi) {
        setPendingConf(false);
        setSelected((s) => (s.includes(origIdx) ? s.filter((x) => x !== origIdx) : [...s, origIdx]));
      } else {
        setSelected([origIdx]);
        elapsedRef.current = performance.now() - shownAt.current;
      }
      return;
    }
    if (!instantFeedback) {
      const n = multi ? (selected.includes(origIdx) ? selected.filter((x) => x !== origIdx) : [...selected, origIdx]) : [origIdx];
      setSelected(n);
      onSelectChange?.(n);
      return;
    }
    if (multi) {
      setSelected((s) => (s.includes(origIdx) ? s.filter((x) => x !== origIdx) : [...s, origIdx]));
      return;
    }
    submit([origIdx]);
  }

  function submit(sel: number[]) {
    if (!sel.length) return;
    setSelected(sel);
    elapsedRef.current = performance.now() - shownAt.current;
    if (askConfidence) setPendingConf(true);
    else finish(sel, null);
  }

  // Phím tắt
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable) return;
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        setRevealed(true);
        return;
      }
      if (pendingConf) {
        const c = CONF[Number(e.key) - 1];
        if (c) {
          e.preventDefault();
          finish(selected, c.key);
          return;
        }
        // Phím chữ cái A, B, C... để đổi đáp án
        const p = /^[a-i]$/i.test(e.key) && !['e', 'f', 'z'].includes(e.key.toLowerCase()) ? LETTERS.indexOf(e.key.toUpperCase()) : -1;
        if (p >= 0 && p < order.length) {
          e.preventDefault();
          choose(order[p]);
        } else if (e.key === 'Escape') {
          setPendingConf(false);
          if (!multi) setSelected([]);
        }
        return;
      }
      if (answered) return;
      let pos = -1;
      if (/^[1-9]$/.test(e.key)) pos = Number(e.key) - 1;
      else if (/^[a-i]$/i.test(e.key) && !['e', 'f', 'z'].includes(e.key.toLowerCase())) pos = LETTERS.indexOf(e.key.toUpperCase());
      if (pos >= 0 && pos < order.length) {
        e.preventDefault();
        choose(order[pos]);
      } else if (multi && e.key === 'Enter' && instantFeedback) {
        e.preventDefault();
        submit(selected);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  return (
    <div className="space-y-4">
      <div className="text-lg leading-relaxed font-medium sm:text-xl">
        <Markdown src={q.text} />
      </div>
      {multi && <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">Chọn tất cả đáp án đúng ({q.correct.length} đáp án)</p>}

      {!revealed ? (
        <div className="space-y-3 rounded-2xl border-2 border-dashed bg-[#fff8d6] p-6 text-center dark:bg-amber-950/30">
          <p className="text-slate-600 dark:text-slate-300"><Brain className="mr-1" /> Hãy tự nghĩ ra đáp án trước khi xem các lựa chọn.</p>
          <Button variant="primary" size="lg" onClick={() => setRevealed(true)}>
            Hiện lựa chọn <kbd className="ml-1 rounded bg-white/20 px-1.5 text-sm">Space</kbd>
          </Button>
        </div>
      ) : (
        <div className="grid gap-2.5">
          {order.map((orig, pos) => {
            const isSel = selected.includes(orig);
            const isRight = q.correct.includes(orig);
            let cls = 'bg-white hover:bg-[#fff8d6] dark:bg-slate-900 dark:hover:bg-slate-800';
            if (answered && instantFeedback) {
              if (isRight) cls = 'bg-emerald-50 ring-emerald-500 ring-2 dark:bg-emerald-950/60';
              else if (isSel) cls = 'bg-red-50 ring-red-500 ring-2 dark:bg-red-950/60 animate-shake';
              else cls = 'bg-white opacity-55 dark:bg-slate-900';
            } else if (isSel) cls = 'bg-indigo-50 ring-indigo-500 ring-2 dark:bg-indigo-950/60';
            return (
              <button
                key={orig}
                onClick={() => choose(orig)}
                disabled={answered}
                className={`flex min-h-14 w-full items-start gap-3 rounded-2xl p-3.5 text-left ring-1 ${answered ? '' : 'sk-press'} ${cls}`}
              >
                <span
                  className={`grid size-8 shrink-0 place-items-center rounded-md border-2 text-sm font-bold ${
                    answered && instantFeedback && isRight
                      ? 'bg-emerald-600 text-white'
                      : answered && instantFeedback && isSel
                        ? 'bg-red-600 text-white'
                        : isSel
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {multi && !answered ? (isSel ? <Check className="size-4" /> : LETTERS[pos]) : LETTERS[pos]}
                </span>
                <span className="pt-1">
                  <Markdown inline src={q.options[orig].text} />
                </span>
              </button>
            );
          })}
        </div>
      )}

      {multi && revealed && !answered && !pendingConf && instantFeedback && (
        <Button variant="primary" size="lg" className="w-full" disabled={!selected.length} onClick={() => submit(selected)}>
          Kiểm tra <kbd className="rounded bg-white/20 px-1.5 text-sm">Enter</kbd>
        </Button>
      )}

      {pendingConf && (
        <div className="sk-tape animate-pop mt-5 rounded-2xl bg-[#fff8d6] p-3 ring-1 dark:bg-slate-800">
          <p className="text-center text-sm font-medium">Bạn chắc chắn đến mức nào?</p>
          <p className="mb-2 text-center text-xs text-slate-500">Muốn đổi đáp án? Bấm vào lựa chọn khác.</p>
          <div className="grid grid-cols-3 gap-2">
            {CONF.map((c) => (
              <button key={c.key} onClick={() => finish(selected, c.key)} className={`sk-press sk-hatch min-h-12 rounded-xl font-semibold ring-1 ${c.cls}`}>
                {c.label}
                <span className="ml-1 text-xs opacity-75">({c.hint})</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
