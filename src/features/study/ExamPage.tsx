import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { db } from '../../db/db';
import { randomQuestionIds, recordAnswer } from '../../db/repo';
import { useSettings } from '../../lib/settings';
import type { Question } from '../../types';
import { Button, Card, DeckPicker, Field, inputCls, Markdown, Toggle } from '../../components/ui';
import { LETTERS } from '../../lib/parser/normalize';
import { isCorrectSelection, QuestionView, shuffledOrder } from './QuestionView';
import { Check, ChevronLeft, ChevronRight, Lightbulb, Target, Timer, X } from 'lucide-react';

type Phase = 'setup' | 'running' | 'done';

function fmt(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function ExamPage() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { settings, update } = useSettings();
  const [decks, setDecks] = useState<number[]>((sp.get('decks') ?? '').split(',').filter(Boolean).map(Number));
  const [count, setCount] = useState(40);
  const [minutes, setMinutes] = useState(45);
  const [phase, setPhase] = useState<Phase>('setup');
  const [qs, setQs] = useState<Question[]>([]);
  const [orders, setOrders] = useState<number[][]>([]);
  const [answers, setAnswers] = useState<Record<number, number[]>>({});
  const [idx, setIdx] = useState(0);
  const [left, setLeft] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const [usedSec, setUsedSec] = useState(0);
  const [err, setErr] = useState('');
  const submitting = useRef(false);

  async function start() {
    const ids = await randomQuestionIds(decks, count);
    if (!ids.length) return setErr('Không có câu hỏi nào trong phạm vi đã chọn.');
    const list = (await db.questions.bulkGet(ids)).filter(Boolean) as Question[];
    setQs(list);
    setOrders(list.map((q) => shuffledOrder(q, settings.shuffleOptions)));
    setAnswers({});
    setIdx(0);
    setLeft(minutes * 60);
    setStartedAt(Date.now());
    setPhase('running');
    submitting.current = false;
  }

  async function submit() {
    if (submitting.current) return;
    submitting.current = true;
    const used = Math.round((Date.now() - startedAt) / 1000);
    setUsedSec(used);
    const avgMs = (used * 1000) / Math.max(1, qs.length);
    for (const q of qs) {
      const sel = answers[q.id!];
      if (!sel?.length) continue; // câu bỏ trống không tính vào lịch ôn
      await recordAnswer(q, { correct: isCorrectSelection(q, sel), confidence: null, ms: avgMs }, 'exam', settings, settings.examUpdatesFsrs);
    }
    setPhase('done');
  }

  useEffect(() => {
    if (phase !== 'running') return;
    const t = setInterval(() => {
      const l = minutes * 60 - Math.floor((Date.now() - startedAt) / 1000);
      setLeft(l);
      if (l <= 0) submit();
    }, 500);
    return () => clearInterval(t);
  });

  useEffect(() => {
    if (phase !== 'running') return;
    const h = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setIdx((i) => Math.min(qs.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [phase, qs.length]);

  const result = useMemo(() => {
    const wrong = qs.filter((q) => !isCorrectSelection(q, answers[q.id!] ?? []));
    const correct = qs.length - wrong.length;
    return { wrong, correct, score: qs.length ? (correct / qs.length) * 10 : 0 };
  }, [qs, answers]);

  if (phase === 'setup')
    return (
      <div className="mx-auto max-w-xl space-y-5 p-4">
        <div className="flex items-center gap-3">
          <Link to="/" className="grid size-10 place-items-center rounded-xl text-2xl text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800">
            <X className="size-6" />
          </Link>
          <h1 className="text-2xl font-bold"><Timer className="mr-1.5" />Thi thử</h1>
        </div>
        <Card className="space-y-4">
          <div>
            <span className="mb-2 block text-sm font-medium">Bộ đề</span>
            <DeckPicker value={decks} onChange={setDecks} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Số câu">
              <input type="number" min={1} max={500} className={inputCls} value={count} onChange={(e) => setCount(Math.max(1, Number(e.target.value)))} />
            </Field>
            <Field label="Thời gian (phút)">
              <input type="number" min={1} max={600} className={inputCls} value={minutes} onChange={(e) => setMinutes(Math.max(1, Number(e.target.value)))} />
            </Field>
          </div>
          <Toggle
            checked={settings.examUpdatesFsrs}
            onChange={(v) => update({ examUpdatesFsrs: v })}
            label="Tính kết quả thi vào lịch ôn tập"
            hint="Tắt: bài thi không làm thay đổi lịch lặp lại ngắt quãng"
          />
          {err && <p className="text-sm text-red-600">{err}</p>}
          <Button variant="primary" size="lg" className="w-full" onClick={start}>
            Bắt đầu thi
          </Button>
        </Card>
      </div>
    );

  if (phase === 'done') {
    const pct = qs.length ? Math.round((result.correct / qs.length) * 100) : 0;
    return (
      <div className="mx-auto max-w-2xl space-y-5 p-4">
        <Card className="text-center">
          <div className="text-sm text-slate-500">Điểm của bạn</div>
          <div className={`text-6xl font-bold ${pct >= 80 ? 'text-emerald-600' : pct >= 50 ? 'text-amber-600' : 'text-red-600'}`}>
            {result.score.toFixed(2).replace('.', ',')}
          </div>
          <div className="mt-2 text-slate-600 dark:text-slate-300">
            Đúng {result.correct}/{qs.length} câu ({pct}%) · Thời gian {fmt(usedSec)}
          </div>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
            {result.wrong.length > 0 && (
              <Button
                variant="primary"
                onClick={() => {
                  sessionStorage.setItem('htn-ids', JSON.stringify(result.wrong.map((q) => q.id)));
                  nav('/study?mode=ids');
                }}
              >
                <Target /> Ôn lại {result.wrong.length} câu sai này
              </Button>
            )}
            <Button onClick={() => setPhase('setup')}>Thi lại</Button>
            <Button variant="ghost" onClick={() => nav('/')}>
              Về trang chủ
            </Button>
          </div>
        </Card>
        {result.wrong.length > 0 && <h2 className="font-semibold">Các câu sai hoặc bỏ trống</h2>}
        {result.wrong.map((q) => {
          const sel = answers[q.id!] ?? [];
          return (
            <Card key={q.id} className="space-y-2">
              <Markdown src={q.text} className="font-medium" />
              <ul className="space-y-1 text-sm">
                {(orders[qs.indexOf(q)] ?? q.options.map((_, i) => i)).map((i, pos) => (
                  <li
                    key={i}
                    className={
                      q.correct.includes(i)
                        ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                        : sel.includes(i)
                          ? 'text-red-600 line-through'
                          : 'text-slate-500'
                    }
                  >
                    {LETTERS[pos]}. <Markdown inline src={q.options[i].text} /> {q.correct.includes(i) ? <Check className="text-emerald-600" /> : sel.includes(i) ? <X className="text-red-600" /> : null}
                  </li>
                ))}
              </ul>
              {!sel.length && <p className="text-sm text-amber-600">Bỏ trống</p>}
              {q.explanation && (
                <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800">
                  <Lightbulb className="mr-1" /> <Markdown inline src={q.explanation} />
                </div>
              )}
            </Card>
          );
        })}
      </div>
    );
  }

  const q = qs[idx];
  const answeredCount = Object.values(answers).filter((a) => a.length).length;
  return (
    <div data-confirm-exit="Thoát bài thi? Bài đang làm sẽ mất." className="mx-auto flex min-h-dvh max-w-3xl flex-col p-4">
      <header className="sticky top-0 z-10 -mx-4 flex items-center justify-between gap-3 bg-slate-50/95 px-4 py-2 backdrop-blur dark:bg-slate-950/95">
        <span className="font-semibold">
          Câu {idx + 1}/{qs.length}
        </span>
        <span className={`rounded-lg px-3 py-1 font-mono text-lg font-bold tabular-nums ${left < 60 ? 'bg-red-100 text-red-700 dark:bg-red-950' : 'bg-slate-200 dark:bg-slate-800'}`}>
          <Timer className="mr-1" /> {fmt(Math.max(0, left))}
        </span>
        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            const miss = qs.length - answeredCount;
            if (!miss || confirm(`Còn ${miss} câu chưa làm. Nộp bài?`)) submit();
          }}
        >
          Nộp bài
        </Button>
      </header>

      <div className="mt-3 flex-1">
        <QuestionView
          key={q.id}
          q={q}
          shuffleOptions={false}
          fixedOrder={orders[idx]}
          askConfidence={false}
          hideOptionsFirst={false}
          result={null}
          instantFeedback={false}
          initialSelected={answers[q.id!]}
          onSelectChange={(sel) => setAnswers((a) => ({ ...a, [q.id!]: sel }))}
          onAnswer={() => {}}
        />
        <div className="mt-4 flex justify-between gap-2">
          <Button disabled={idx === 0} onClick={() => setIdx(idx - 1)}>
            <ChevronLeft /> Câu trước
          </Button>
          <Button variant="primary" disabled={idx === qs.length - 1} onClick={() => setIdx(idx + 1)}>
            Câu sau <ChevronRight />
          </Button>
        </div>
      </div>

      <div className="mt-6">
        <p className="mb-2 text-sm text-slate-500">
          Đã làm {answeredCount}/{qs.length}
        </p>
        <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-12">
          {qs.map((x, i) => (
            <button
              key={x.id}
              onClick={() => setIdx(i)}
              className={`h-9 rounded-lg text-sm font-medium ${
                i === idx
                  ? 'bg-indigo-600 text-white'
                  : answers[x.id!]?.length
                    ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300'
                    : 'bg-white ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700'
              }`}
            >
              {i + 1}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
