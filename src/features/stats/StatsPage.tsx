import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import Dexie from 'dexie';
import { db, dayKey } from '../../db/db';
import { getDeckStats, getStreak } from '../../db/repo';
import { FAR_FUTURE } from '../../lib/constants';
import { Button, Card, Empty, Stat } from '../../components/ui';
import { BarChart, Heatmap, LineChart } from './charts';
import { Flame, Target, TriangleAlert } from 'lucide-react';

function useDark() {
  const [dark, setDark] = useState(document.documentElement.classList.contains('dark'));
  useEffect(() => {
    const o = new MutationObserver(() => setDark(document.documentElement.classList.contains('dark')));
    o.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => o.disconnect();
  }, []);
  return dark;
}

function DeckStatRow({ id, name, color }: { id: number; name: string; color: string }) {
  const s = useLiveQuery(() => getDeckStats(id), [id]);
  if (!s) return null;
  const pct = s.total ? Math.round((s.mastered / s.total) * 100) : 0;
  return (
    <tr className="border-t border-slate-200 dark:border-slate-800">
      <td className="py-2 pr-2">
        <span className="mr-2 inline-block size-2.5 rounded-full" style={{ background: color }} />
        {name}
      </td>
      <td className="px-2 text-right tabular-nums">{s.total}</td>
      <td className="px-2 text-right tabular-nums">{pct}%</td>
      <td className="px-2 text-right tabular-nums">{s.learning}</td>
      <td className="px-2 text-right tabular-nums">{s.newCount}</td>
      <td className="px-2 text-right tabular-nums">{s.hard}</td>
    </tr>
  );
}

export default function StatsPage() {
  const nav = useNavigate();
  const dark = useDark();
  const data = useLiveQuery(async () => {
    const daily = await db.daily.toArray();
    const heat = new Map(daily.map((d) => [d.day, d.count]));
    const totals = daily.reduce((a, d) => ({ count: a.count + d.count, correct: a.correct + d.correct, ms: a.ms + d.ms }), { count: 0, correct: 0, ms: 0 });

    // Dự báo 30 ngày tới (chỉ đọc khóa chỉ mục, rất nhanh)
    const now = new Date();
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const end = start.getTime() + 30 * 86400000;
    const dues = (await db.states.where('due').between(Dexie.minKey, end).keys()) as number[];
    const forecast = Array.from({ length: 30 }, (_, i) => {
      const d = new Date(start.getTime() + i * 86400000);
      return { label: i === 0 ? 'Hôm nay' : `${d.getDate()}/${d.getMonth() + 1}`, value: 0 };
    });
    for (const due of dues) {
      if (due >= FAR_FUTURE) continue;
      const i = Math.max(0, Math.floor((due - start.getTime()) / 86400000));
      if (i < 30) forecast[i].value++;
    }

    // Tỉ lệ đúng 30 ngày qua
    const accuracy = Array.from({ length: 30 }, (_, i) => {
      const d = new Date(start.getTime() - (29 - i) * 86400000);
      const row = daily.find((x) => x.day === dayKey(d));
      return {
        label: `${d.getDate()}/${d.getMonth() + 1}`,
        value: row && row.count ? Math.round((row.correct / row.count) * 100) : null,
        n: row?.count ?? 0,
      };
    });

    const worst = await db.states.orderBy('wrongCount').reverse().limit(20).toArray();
    const worstQ = await db.questions.bulkGet(worst.map((s) => s.questionId));
    const top = worst
      .map((s, i) => ({ s, q: worstQ[i] }))
      .filter((x) => x.q && x.s.wrongCount > 0);

    return {
      heat,
      totals,
      forecast,
      accuracy,
      top,
      streak: await getStreak(),
      questions: await db.questions.count(),
      days: daily.filter((d) => d.count > 0).length,
      decks: await db.decks.toArray(),
    };
  }, []);

  if (!data) return <div className="text-slate-500">Đang tính...</div>;
  const acc = data.totals.count ? Math.round((data.totals.correct / data.totals.count) * 100) : 0;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Thống kê</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Chuỗi ngày học" value={<span className="inline-flex items-center gap-1"><Flame className="text-orange-600" />{data.streak}</span>} />
        <Stat label="Lượt trả lời" value={data.totals.count.toLocaleString('vi')} />
        <Stat label="Tỉ lệ đúng" value={`${acc}%`} />
        <Stat label="Thời gian học" value={`${Math.round(data.totals.ms / 60000)} phút`} />
      </div>

      <Card>
        <h2 className="mb-3 font-semibold">Lịch học ({data.days} ngày có học)</h2>
        <Heatmap data={data.heat} dark={dark} />
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Dự báo số câu đến hạn – 30 ngày tới</h2>
          <p className="mb-2 text-sm text-slate-500">Tổng {data.forecast.reduce((a, d) => a + d.value, 0).toLocaleString('vi')} câu</p>
          <BarChart data={data.forecast} unit="câu" />
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer text-slate-500">Xem dạng bảng</summary>
            <table className="mt-2 w-full">
              <tbody>
                {data.forecast.filter((d) => d.value).map((d) => (
                  <tr key={d.label} className="border-t border-slate-200 dark:border-slate-800">
                    <td className="py-1">{d.label}</td>
                    <td className="text-right tabular-nums">{d.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </Card>
        <Card>
          <h2 className="font-semibold">Tỉ lệ trả lời đúng – 30 ngày qua</h2>
          <p className="mb-2 text-sm text-slate-500">Rê chuột để xem từng ngày</p>
          <LineChart data={data.accuracy} />
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer text-slate-500">Xem dạng bảng</summary>
            <table className="mt-2 w-full">
              <tbody>
                {data.accuracy.filter((d) => d.n).map((d) => (
                  <tr key={d.label} className="border-t border-slate-200 dark:border-slate-800">
                    <td className="py-1">{d.label}</td>
                    <td className="text-right tabular-nums">{d.value}%</td>
                    <td className="text-right text-slate-500 tabular-nums">{d.n} câu</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </Card>
      </div>

      <Card>
        <h2 className="mb-2 font-semibold">Theo bộ đề</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-slate-500">
              <tr>
                <th className="py-1 text-left font-medium">Bộ đề</th>
                <th className="px-2 text-right font-medium">Số câu</th>
                <th className="px-2 text-right font-medium">Đã thuộc</th>
                <th className="px-2 text-right font-medium">Đang học</th>
                <th className="px-2 text-right font-medium">Chưa học</th>
                <th className="px-2 text-right font-medium">Câu khó</th>
              </tr>
            </thead>
            <tbody>
              {data.decks.map((d) => (
                <DeckStatRow key={d.id} id={d.id!} name={d.name} color={d.color} />
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-semibold">Top câu hay sai nhất</h2>
          {data.top.length > 0 && (
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                sessionStorage.setItem('htn-ids', JSON.stringify(data.top.map((x) => x.q!.id)));
                nav('/study?mode=ids');
              }}
            >
              <Target /> Ôn các câu này
            </Button>
          )}
        </div>
        {data.top.length === 0 ? (
          <Empty>Chưa có câu nào bị sai. Tuyệt vời!</Empty>
        ) : (
          <ol className="space-y-2">
            {data.top.map(({ s, q }, i) => (
              <li key={s.questionId} className="flex gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                <span className="w-6 shrink-0 font-bold text-slate-400">{i + 1}</span>
                <span className="line-clamp-2 flex-1">{q!.text}</span>
                <span className="shrink-0 text-sm font-semibold text-red-600">
                  sai {s.wrongCount}
                  {s.confidentWrong ? <TriangleAlert className="ml-1 text-amber-600" /> : null}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
