import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, dayKey } from '../../db/db';
import { countNewToday, getDeckStats, getOverview, getPlanQuota, updateDeck } from '../../db/repo';
import { Button, Card, DeckPicker, Empty, Field, inputCls, Modal, ProgressBar } from '../../components/ui';
import { addDays, formatDay, previewPlan } from '../../lib/plan';
import { exportAll, needsBackupReminder } from '../../lib/backup';
import { useSettings } from '../../lib/settings';
import type { Deck, StudyMode } from '../../types';
import {
  BookOpenText,
  Brain,
  CalendarDays,
  CircleCheck,
  Compass,
  Flame,
  Layers,
  Library,
  PartyPopper,
  PencilLine,
  Repeat,
  Save,
  Shuffle,
  Sprout,
  Target,
  Timer,
  type LucideIcon,
} from 'lucide-react';

const MODES: { mode: StudyMode | 'exam' | 'browse'; title: string; desc: string; icon: LucideIcon }[] = [
  { mode: 'learn', title: 'Học mới', desc: 'Từng nhóm nhỏ, đúng 2 lần liên tiếp mới tính là thuộc', icon: Sprout },
  { mode: 'review', title: 'Ôn tập hôm nay', desc: 'Các câu đến hạn theo lịch lặp lại ngắt quãng', icon: Repeat },
  { mode: 'recall', title: 'Nghĩ trước', desc: 'Ẩn lựa chọn, tự nhớ đáp án rồi mới xem', icon: Brain },
  { mode: 'wrong', title: 'Ôn câu sai', desc: 'Tập trung vào các câu hay sai nhất', icon: Target },
  { mode: 'interleave', title: 'Ôn xen kẽ', desc: 'Trộn câu từ nhiều bộ đề để phân biệt tốt hơn', icon: Shuffle },
  { mode: 'exam', title: 'Thi thử', desc: 'Bấm giờ, bốc đề ngẫu nhiên, chấm điểm', icon: Timer },
  { mode: 'browse', title: 'Duyệt nhanh', desc: 'Lướt xem câu hỏi kèm đáp án', icon: BookOpenText },
];

const SCOPE_KEY = 'htn-scope';

function PlanModal({ deck, untouched, onClose }: { deck: Deck; untouched: number; onClose: () => void }) {
  const today = dayKey();
  const [days, setDays] = useState(() => (deck.plan ? Math.max(1, daysUntil(today, deck.plan.endDay)) : 12));
  const [reviewDays, setReviewDays] = useState(deck.plan?.reviewDays ?? 0);
  const validDays = Math.max(1, Math.floor(days) || 1);
  const validReview = Math.min(Math.max(0, Math.floor(reviewDays) || 0), validDays - 1);
  const p = previewPlan(untouched, validDays, validReview);
  const endDay = addDays(today, validDays - 1);
  const save = async () => {
    await updateDeck(deck.id!, { plan: { endDay, reviewDays: validReview, createdAt: Date.now() } });
    onClose();
  };
  const remove = async () => {
    await updateDeck(deck.id!, { plan: undefined });
    onClose();
  };
  return (
    <Modal open onClose={onClose} title={`Kế hoạch học – ${deck.name}`}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Học hết trong (ngày)">
            <input type="number" min={1} max={3650} className={inputCls} value={days} onChange={(e) => setDays(Number(e.target.value))} />
          </Field>
          <Field label="Dành ngày cuối để ôn" hint="Không học câu mới">
            <input type="number" min={0} max={30} className={inputCls} value={reviewDays} onChange={(e) => setReviewDays(Number(e.target.value))} />
          </Field>
        </div>
        <div className="rounded-2xl bg-indigo-50 p-4 dark:bg-indigo-950/50">
          {untouched === 0 ? (
            <p>
              Bạn đã học hết các câu của bộ đề này rồi <PartyPopper className="inline text-amber-600" />
            </p>
          ) : (
            <>
              <div className="text-3xl font-bold text-indigo-700 tabular-nums dark:text-indigo-300">
                {p.perDay} <span className="text-base font-medium">câu mới / ngày</span>
              </div>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {untouched.toLocaleString('vi')} câu chưa học ÷ {p.learnDays} ngày học
                {validReview > 0 ? ` (+${validReview} ngày ôn cuối)` : ''} · hạn chót {formatDay(endDay)}
                {p.daysNeeded < p.learnDays ? ` · thực tế xong sau ${p.daysNeeded} ngày` : ''}
              </p>
            </>
          )}
        </div>
        <p className="text-xs text-slate-500">
          Chỉ tiêu được tính lại mỗi ngày theo số câu còn lại: học dư thì hôm sau nhẹ hơn, bỏ một ngày thì phần thiếu được chia đều cho các ngày sau. Câu ôn tập
          đến hạn vẫn được thêm vào bên cạnh câu mới.
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          {deck.plan && (
            <Button variant="ghost" onClick={remove}>
              Bỏ kế hoạch
            </Button>
          )}
          <Button variant="primary" onClick={save} disabled={untouched === 0 && !deck.plan}>
            Lưu kế hoạch
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function daysUntil(from: string, to: string) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
}

function PlanLine({ deck, onEdit }: { deck: Deck; onEdit: () => void }) {
  const q = useLiveQuery(() => getPlanQuota(deck), [deck]);
  if (!deck.plan || !q) return null;
  const doneToday = q.perDay > 0 && q.leftToday === 0;
  return (
    <button
      onClick={onEdit}
      className="sk-press flex flex-col gap-1.5 rounded-xl border-2 border-dashed bg-[#fff8d6] p-3 text-left text-sm hover:bg-[#fff1b0] dark:bg-amber-950/30 dark:hover:bg-amber-950/50"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <span className="font-medium">
          <CalendarDays className="mr-1" />
          {q.overdue ? (
            <span className="text-red-600">Đã quá hạn {formatDay(deck.plan.endDay)}</span>
          ) : q.reviewPhase ? (
            'Giai đoạn ôn tổng'
          ) : (
            `Hôm nay: ${q.introducedToday}/${q.perDay} câu mới`
          )}
          {doneToday && <CircleCheck className="ml-1 text-emerald-600" />}
        </span>
        <span className="text-xs text-slate-500">{q.overdue ? '' : `còn ${q.daysLeft} ngày · hạn ${formatDay(deck.plan.endDay)}`}</span>
      </div>
      {!q.reviewPhase && q.perDay > 0 && <ProgressBar value={q.introducedToday} max={q.perDay} color={doneToday ? 'bg-emerald-500' : 'bg-indigo-600'} />}
      {q.perDay === 0 && !q.overdue && <span className="text-xs text-emerald-600">Đã học hết câu mới – tập trung ôn tập nhé!</span>}
    </button>
  );
}

function DeckRow({ deck, onStudy }: { deck: Deck; onStudy: () => void }) {
  const s = useLiveQuery(() => getDeckStats(deck.id!), [deck.id]);
  const untouched = useLiveQuery(
    async () => (await db.questions.where('deckId').equals(deck.id!).count()) - (await db.states.where('deckId').equals(deck.id!).count()),
    [deck.id],
  );
  const [planOpen, setPlanOpen] = useState(false);
  return (
    <Card className="flex min-w-0 flex-col gap-3">
      <div className="flex items-start gap-2">
        <span className="mt-1.5 size-3.5 shrink-0 rounded-full border-2 border-current" style={{ background: deck.color }} />
        <h3 className="line-clamp-2 min-w-0 text-lg leading-snug" title={deck.name}>
          {deck.name}
        </h3>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {s && (
          <p className="text-sm text-slate-500">
            {s.total.toLocaleString('vi')} câu · {s.due > 0 ? <b className="text-amber-600">{s.due} cần ôn</b> : 'không có câu đến hạn'}
          </p>
        )}
        <div className="ml-auto flex shrink-0 gap-2">
          <Button size="sm" onClick={() => setPlanOpen(true)} title="Đặt số ngày học hết bộ đề">
            <CalendarDays /> {deck.plan ? 'Kế hoạch' : 'Đặt hạn'}
          </Button>
          <Button size="sm" variant="primary" onClick={onStudy}>
            Học
          </Button>
        </div>
      </div>
      <PlanLine deck={deck} onEdit={() => setPlanOpen(true)} />
      {planOpen && untouched != null && <PlanModal deck={deck} untouched={Math.max(0, untouched)} onClose={() => setPlanOpen(false)} />}
      {s && s.total > 0 && (
        <>
          <div className="flex h-3.5 overflow-hidden rounded-lg border-2 bg-white dark:bg-slate-950">
            <div className="sk-hatch bg-emerald-500" style={{ width: `${(s.mastered / s.total) * 100}%` }} title="Đã thuộc" />
            <div className="sk-hatch bg-sky-500" style={{ width: `${(s.learning / s.total) * 100}%` }} title="Đang học" />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
            <span>
              <i className="mr-1 inline-block size-2 rounded-full bg-emerald-500" />
              Đã thuộc {Math.round((s.mastered / s.total) * 100)}%
            </span>
            <span>
              <i className="mr-1 inline-block size-2 rounded-full bg-sky-500" />
              Đang học {s.learning}
            </span>
            <span>
              <i className="mr-1 inline-block size-2 rounded-full bg-slate-300 dark:bg-slate-700" />
              Chưa học {s.newCount}
            </span>
            {s.hard > 0 && <span className="text-red-500">Câu khó {s.hard}</span>}
          </div>
        </>
      )}
    </Card>
  );
}

export default function HomePage() {
  const nav = useNavigate();
  const { settings } = useSettings();
  const [scope, setScope] = useState<number[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(SCOPE_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [remind, setRemind] = useState(false);
  const decks = useLiveQuery(() => db.decks.orderBy('createdAt').toArray(), []);
  const ov = useLiveQuery(() => getOverview(), []);

  useEffect(() => {
    needsBackupReminder().then(setRemind);
  }, []);
  useEffect(() => {
    localStorage.setItem(SCOPE_KEY, JSON.stringify(scope));
  }, [scope]);

  const go = (mode: string, deckIds = scope) => {
    const q = deckIds.length ? `&decks=${deckIds.join(',')}` : '';
    if (mode === 'exam') nav(`/exam?${q.slice(1)}`);
    else if (mode === 'browse') nav(`/browse?${q.slice(1)}`);
    else nav(`/study?mode=${mode}${q}`);
  };

  const newToday = useLiveQuery(() => countNewToday(scope, settings), [scope, settings]);

  return (
    <div className="space-y-6">
      {remind && (
        <div className="flex flex-col gap-3 rounded-2xl bg-amber-50 p-4 text-amber-900 ring-1 ring-amber-200 sm:flex-row sm:items-center sm:justify-between dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-900">
          <span>
            <Save className="mr-1" /> Đã hơn 7 ngày bạn chưa sao lưu. Dữ liệu chỉ nằm trên trình duyệt này — hãy xuất file để không bị mất.
          </span>
          <div className="flex gap-2">
            <Button size="sm" variant="primary" onClick={() => exportAll().then(() => setRemind(false))}>
              Sao lưu ngay
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setRemind(false)}>
              Để sau
            </Button>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)] lg:items-start">
        <div className="min-w-0 space-y-6">
          <section className="sk-tape mt-3 rounded-3xl bg-white px-6 py-7 ring-1 sm:p-8 dark:bg-slate-900">
            <div className="md:flex md:items-center md:gap-7 lg:block xl:flex">
              <div className="grid grid-cols-3 gap-3 text-center md:flex-1">
                <div className="flex rotate-[-2deg] flex-col justify-center rounded-xl bg-[#ffe9a8] px-1 py-2 ring-1 md:py-4 dark:bg-amber-900/60">
                  <div className="text-3xl font-bold tabular-nums">{ov?.due ?? '–'}</div>
                  <div className="text-sm">cần ôn</div>
                </div>
                <div className="flex rotate-[1.5deg] flex-col justify-center rounded-xl bg-[#cfe8ff] px-1 py-2 ring-1 md:py-4 dark:bg-sky-900/60">
                  <div className="text-3xl font-bold tabular-nums">{newToday ?? '–'}</div>
                  <div className="text-sm">câu mới hôm nay</div>
                </div>
                <div className="flex rotate-[-1deg] flex-col justify-center rounded-xl bg-[#ffd6cc] px-1 py-2 ring-1 md:py-4 dark:bg-rose-900/60">
                  <div className="text-3xl font-bold tabular-nums">
                    <Flame className="text-orange-600" /> {ov?.streak ?? 0}
                  </div>
                  <div className="text-sm">ngày liên tiếp</div>
                </div>
              </div>
              <div className="md:w-64 md:shrink-0 lg:w-auto xl:w-64">
                <button
                  onClick={() => go(settings.recallByDefault ? 'recall' : 'smart')}
                  className="sk-press sk-hatch mt-6 flex min-h-16 w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 text-2xl text-white ring-1 hover:bg-indigo-700 md:mt-0 lg:mt-6 xl:mt-0"
                >
                  <PencilLine className="size-6" /> Bắt đầu học
                </button>
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                  Ôn các câu đến hạn trước, sau đó học câu mới. Hôm nay đã làm {ov?.today.count ?? 0} câu
                  {ov && ov.today.count > 0 ? `, đúng ${Math.round((ov.today.correct / ov.today.count) * 100)}%` : ''}.
                </p>
              </div>
            </div>
            <div className="mt-5 border-t-2 border-dashed pt-4">
              <h2 className="mb-2 text-lg">
                <Layers className="mr-1.5" />
                Phạm vi học
              </h2>
              <DeckPicker value={scope} onChange={setScope} />
            </div>
          </section>

          <section>
            <h2 className="mb-2 text-xl">
              <Compass className="mr-1.5" />
              Chế độ học
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-12">
              {MODES.map((m, i) => (
                <button
                  key={m.mode}
                  onClick={() => go(m.mode)}
                  className={`group sk-press flex flex-col items-start gap-1 rounded-2xl ${i < 4 ? 'sm:col-span-3' : i === MODES.length - 1 ? 'col-span-2 sm:col-span-4' : 'sm:col-span-4'} bg-white p-4 text-left ring-1 odd:rotate-[-0.6deg] even:rotate-[0.6deg] hover:bg-[#fff8d6] dark:bg-slate-900 dark:hover:bg-slate-800`}
                >
                  <span className="grid size-11 place-items-center rounded-lg border-2 bg-[#fff1b0] text-slate-900 group-odd:rotate-3 group-even:-rotate-3 dark:bg-amber-900/60 dark:text-slate-100">
                    <m.icon className="size-6" />
                  </span>
                  <span className="text-lg">{m.title}</span>
                  <span className="text-xs text-slate-500">{m.desc}</span>
                </button>
              ))}
            </div>
          </section>
        </div>

        <aside className="min-w-0 lg:sticky lg:top-20">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-xl">
              <Library className="mr-1.5" />
              Bộ đề của bạn
            </h2>
            <div className="flex gap-2">
              <Link to="/decks" className="text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                Quản lý
              </Link>
              <Link to="/import" className="text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                + Nhập câu hỏi
              </Link>
            </div>
          </div>
          {decks && decks.length === 0 && (
            <Empty>
              Chưa có bộ đề nào.{' '}
              <Link className="text-indigo-600 underline" to="/import">
                Nhập câu hỏi
              </Link>{' '}
              để bắt đầu.
            </Empty>
          )}
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-1">
            {decks?.map((d) => (
              <DeckRow key={d.id} deck={d} onStudy={() => go('smart', [d.id!])} />
            ))}
          </div>
          {ov && ov.total > 0 && (
            <div className="mt-4">
              <ProgressBar value={ov.total - ov.newCount} max={ov.total} />
              <p className="mt-1 text-xs text-slate-500">
                Đã học {(ov.total - ov.newCount).toLocaleString('vi')} / {ov.total.toLocaleString('vi')} câu
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
