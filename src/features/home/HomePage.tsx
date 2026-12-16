import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { getDeckStats, getOverview } from '../../db/repo';
import { Button, Card, DeckPicker, Empty, ProgressBar } from '../../components/ui';
import { exportAll, needsBackupReminder } from '../../lib/backup';
import { useSettings } from '../../lib/settings';
import type { Deck, StudyMode } from '../../types';

const MODES: { mode: StudyMode | 'exam' | 'browse'; title: string; desc: string; icon: string }[] = [
  { mode: 'learn', title: 'Học mới', desc: 'Từng nhóm nhỏ, đúng 2 lần liên tiếp mới tính là thuộc', icon: '🌱' },
  { mode: 'review', title: 'Ôn tập hôm nay', desc: 'Các câu đến hạn theo lịch lặp lại ngắt quãng', icon: '🔁' },
  { mode: 'recall', title: 'Nghĩ trước', desc: 'Ẩn lựa chọn, tự nhớ đáp án rồi mới xem', icon: '🧠' },
  { mode: 'wrong', title: 'Ôn câu sai', desc: 'Tập trung vào các câu hay sai nhất', icon: '🎯' },
  { mode: 'interleave', title: 'Ôn xen kẽ', desc: 'Trộn câu từ nhiều bộ đề để phân biệt tốt hơn', icon: '🔀' },
  { mode: 'exam', title: 'Thi thử', desc: 'Bấm giờ, bốc đề ngẫu nhiên, chấm điểm', icon: '⏱️' },
  { mode: 'browse', title: 'Duyệt nhanh', desc: 'Lướt xem câu hỏi kèm đáp án', icon: '📖' },
];

const SCOPE_KEY = 'htn-scope';

function DeckRow({ deck, onStudy }: { deck: Deck; onStudy: () => void }) {
  const s = useLiveQuery(() => getDeckStats(deck.id!), [deck.id]);
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="size-3 shrink-0 rounded-full" style={{ background: deck.color }} />
            <h3 className="truncate font-semibold">{deck.name}</h3>
          </div>
          {s && (
            <p className="mt-1 text-sm text-slate-500">
              {s.total.toLocaleString('vi')} câu · {s.due > 0 ? <b className="text-amber-600">{s.due} cần ôn</b> : 'không có câu đến hạn'}
            </p>
          )}
        </div>
        <Button size="sm" variant="primary" onClick={onStudy}>
          Học
        </Button>
      </div>
      {s && s.total > 0 && (
        <>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="bg-emerald-500" style={{ width: `${(s.mastered / s.total) * 100}%` }} title="Đã thuộc" />
            <div className="bg-sky-500" style={{ width: `${(s.learning / s.total) * 100}%` }} title="Đang học" />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
            <span><i className="mr-1 inline-block size-2 rounded-full bg-emerald-500" />Đã thuộc {Math.round((s.mastered / s.total) * 100)}%</span>
            <span><i className="mr-1 inline-block size-2 rounded-full bg-sky-500" />Đang học {s.learning}</span>
            <span><i className="mr-1 inline-block size-2 rounded-full bg-slate-300 dark:bg-slate-700" />Chưa học {s.newCount}</span>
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

  const newToday = Math.max(0, settings.newPerDay - (ov?.today.newCount ?? 0));

  return (
    <div className="space-y-6">
      {remind && (
        <div className="flex flex-col gap-3 rounded-2xl bg-amber-50 p-4 text-amber-900 ring-1 ring-amber-200 sm:flex-row sm:items-center sm:justify-between dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-900">
          <span>💾 Đã hơn 7 ngày bạn chưa sao lưu. Dữ liệu chỉ nằm trên trình duyệt này — hãy xuất file để không bị mất.</span>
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

      <section className="rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 p-5 text-white shadow-lg sm:p-7">
        <div className="grid grid-cols-3 gap-3 text-center sm:max-w-md">
          <div>
            <div className="text-3xl font-bold tabular-nums">{ov?.due ?? '–'}</div>
            <div className="text-sm text-indigo-100">cần ôn</div>
          </div>
          <div>
            <div className="text-3xl font-bold tabular-nums">{ov ? Math.min(newToday, ov.newCount) : '–'}</div>
            <div className="text-sm text-indigo-100">câu mới hôm nay</div>
          </div>
          <div>
            <div className="text-3xl font-bold tabular-nums">🔥 {ov?.streak ?? 0}</div>
            <div className="text-sm text-indigo-100">ngày liên tiếp</div>
          </div>
        </div>
        <button
          onClick={() => go(settings.recallByDefault ? 'recall' : 'smart')}
          className="mt-6 flex min-h-16 w-full items-center justify-center gap-2 rounded-2xl bg-white text-xl font-bold text-indigo-700 shadow transition hover:bg-indigo-50 active:scale-[0.99] sm:w-auto sm:px-12"
        >
          ▶ Bắt đầu học
        </button>
        <p className="mt-3 text-sm text-indigo-100">
          Ôn các câu đến hạn trước, sau đó học câu mới. Hôm nay đã làm {ov?.today.count ?? 0} câu
          {ov && ov.today.count > 0 ? `, đúng ${Math.round((ov.today.correct / ov.today.count) * 100)}%` : ''}.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold tracking-wide text-slate-500 uppercase">Phạm vi học</h2>
        <DeckPicker value={scope} onChange={setScope} />
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold tracking-wide text-slate-500 uppercase">Chế độ học</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {MODES.map((m) => (
            <button
              key={m.mode}
              onClick={() => go(m.mode)}
              className="flex flex-col items-start gap-1 rounded-2xl bg-white p-4 text-left ring-1 ring-slate-200 transition hover:ring-indigo-400 active:scale-[0.99] dark:bg-slate-900 dark:ring-slate-800"
            >
              <span className="text-2xl">{m.icon}</span>
              <span className="font-semibold">{m.title}</span>
              <span className="text-xs text-slate-500">{m.desc}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">Bộ đề của bạn</h2>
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
            Chưa có bộ đề nào. <Link className="text-indigo-600 underline" to="/import">Nhập câu hỏi</Link> để bắt đầu.
          </Empty>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          {decks?.map((d) => <DeckRow key={d.id} deck={d} onStudy={() => go('smart', [d.id!])} />)}
        </div>
        {ov && ov.total > 0 && (
          <div className="mt-4">
            <ProgressBar value={ov.total - ov.newCount} max={ov.total} />
            <p className="mt-1 text-xs text-slate-500">
              Đã học {(ov.total - ov.newCount).toLocaleString('vi')} / {ov.total.toLocaleString('vi')} câu
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
