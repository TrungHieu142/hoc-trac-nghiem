import { useState, type ReactNode } from 'react';

/** Tooltip nổi dùng chung cho các biểu đồ */
function useTip() {
  const [tip, setTip] = useState<{ x: number | string; y: number; text: ReactNode } | null>(null);
  const node = tip && (
    <div
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs whitespace-nowrap text-white shadow-lg dark:bg-slate-100 dark:text-slate-900"
      style={{ left: tip.x, top: tip.y - 8 }}
    >
      {tip.text}
    </div>
  );
  return { setTip, node };
}

// Thang tuần tự một màu (indigo), nhạt → đậm; ô 0 dùng màu nền trung tính
const SEQ_LIGHT = ['#e2e8f0', '#c7d2fe', '#818cf8', '#4f46e5', '#312e81'];
const SEQ_DARK = ['#1e293b', '#312e81', '#4338ca', '#6366f1', '#a5b4fc'];

function level(v: number, max: number) {
  if (v <= 0) return 0;
  if (max <= 1) return 4;
  return Math.min(4, 1 + Math.floor((v / max) * 3.999));
}

/** Lịch nhiệt số câu học mỗi ngày trong 53 tuần gần nhất */
export function Heatmap({ data, dark }: { data: Map<string, number>; dark: boolean }) {
  const { setTip, node } = useTip();
  const cell = 12;
  const gap = 3;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(start.getDate() - 52 * 7 - ((today.getDay() + 6) % 7)); // bắt đầu từ thứ Hai
  const days: { d: Date; key: string; v: number }[] = [];
  for (const d = new Date(start); d <= today; d.setDate(d.getDate() + 1)) {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    days.push({ d: new Date(d), key, v: data.get(key) ?? 0 });
  }
  const max = Math.max(1, ...days.map((x) => x.v));
  const pal = dark ? SEQ_DARK : SEQ_LIGHT;
  const weeks = Math.ceil(days.length / 7);
  const w = weeks * (cell + gap) + 24;
  const h = 7 * (cell + gap) + 18;
  const months: { x: number; label: string }[] = [];
  days.forEach((x, i) => {
    if (x.d.getDate() === 1) months.push({ x: 24 + Math.floor(i / 7) * (cell + gap), label: `T${x.d.getMonth() + 1}` });
  });
  return (
    <div className="relative overflow-x-auto" onMouseLeave={() => setTip(null)}>
      <svg width={w} height={h} role="img" aria-label="Lịch nhiệt số câu học mỗi ngày">
        {months.map((m) => (
          <text key={m.x} x={m.x} y={10} className="fill-slate-500 text-[10px]">
            {m.label}
          </text>
        ))}
        {['T2', 'T4', 'T6'].map((l, i) => (
          <text key={l} x={0} y={18 + (i * 2 + 1) * (cell + gap) - 3} className="fill-slate-500 text-[10px]">
            {l}
          </text>
        ))}
        {days.map((x, i) => {
          const cx = 24 + Math.floor(i / 7) * (cell + gap);
          const cy = 16 + (i % 7) * (cell + gap);
          return (
            <rect
              key={x.key}
              x={cx}
              y={cy}
              width={cell}
              height={cell}
              rx={3}
              fill={pal[level(x.v, max)]}
              onMouseEnter={() => setTip({ x: cx + cell / 2, y: cy, text: `${x.d.toLocaleDateString('vi')}: ${x.v} câu` })}
            />
          );
        })}
      </svg>
      <div className="mt-1 flex items-center justify-end gap-1 text-xs text-slate-500">
        Ít
        {pal.map((c) => (
          <span key={c} className="inline-block size-3 rounded-[3px]" style={{ background: c }} />
        ))}
        Nhiều
      </div>
      {node}
    </div>
  );
}

/** Biểu đồ cột một chuỗi (dự báo số câu đến hạn) */
export function BarChart({ data, unit }: { data: { label: string; value: number }[]; unit: string }) {
  const { setTip, node } = useTip();
  const W = 640;
  const H = 180;
  const pad = { l: 32, r: 8, t: 10, b: 22 };
  const max = Math.max(1, ...data.map((d) => d.value));
  const nice = Math.ceil(max / 5) * 5 || 5;
  const bw = (W - pad.l - pad.r) / data.length;
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / nice);
  return (
    <div className="relative" onMouseLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Biểu đồ cột">
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={pad.l} x2={W - pad.r} y1={y(nice * f)} y2={y(nice * f)} className="stroke-slate-200 dark:stroke-slate-800" />
            <text x={pad.l - 6} y={y(nice * f) + 3} textAnchor="end" className="fill-slate-500 text-[10px]">
              {Math.round(nice * f)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = pad.l + i * bw;
          const top = y(d.value);
          const bh = Math.max(0, y(0) - top);
          const w = Math.max(2, bw - 2);
          const r = Math.min(4, w / 2, bh);
          return (
            <g key={i} onMouseEnter={() => setTip({ x: `${((x + bw / 2) / W) * 100}%`, y: 14, text: `${d.label}: ${d.value} ${unit}` })}>
              <rect x={x} y={pad.t} width={bw} height={H - pad.t - pad.b} fill="transparent" />
              {bh > 0 && (
                <path
                  d={`M${x + 1},${y(0)} V${top + r} q0,-${r} ${r},-${r} h${w - 2 * r} q${r},0 ${r},${r} V${y(0)} Z`}
                  className="fill-indigo-500 dark:fill-indigo-400"
                />
              )}
              {(i % 5 === 0 || i === data.length - 1) && (
                <text x={x + bw / 2} y={H - 6} textAnchor="middle" className="fill-slate-500 text-[10px]">
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
        <line x1={pad.l} x2={W - pad.r} y1={y(0)} y2={y(0)} className="stroke-slate-300 dark:stroke-slate-700" />
      </svg>
      {node}
    </div>
  );
}

/** Đường tỉ lệ đúng theo ngày (0–100%) */
export function LineChart({ data }: { data: { label: string; value: number | null; n: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = 180;
  const pad = { l: 36, r: 10, t: 12, b: 22 };
  const step = (W - pad.l - pad.r) / Math.max(1, data.length - 1);
  const x = (i: number) => pad.l + i * step;
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / 100);
  const pts = data.map((d, i) => (d.value === null ? null : [x(i), y(d.value)] as const));
  let path = '';
  pts.forEach((p, i) => {
    if (!p) return;
    path += `${i === 0 || !pts[i - 1] ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)} `;
  });
  const h = hover !== null ? data[hover] : null;
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label="Tỉ lệ trả lời đúng theo ngày"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          setHover(Math.max(0, Math.min(data.length - 1, Math.round((px - pad.l) / step))));
        }}
      >
        {[0, 50, 100].map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="stroke-slate-200 dark:stroke-slate-800" />
            <text x={pad.l - 6} y={y(v) + 3} textAnchor="end" className="fill-slate-500 text-[10px]">
              {v}%
            </text>
          </g>
        ))}
        {data.map((d, i) =>
          i % 5 === 0 || i === data.length - 1 ? (
            <text key={i} x={x(i)} y={H - 6} textAnchor="middle" className="fill-slate-500 text-[10px]">
              {d.label}
            </text>
          ) : null,
        )}
        <path d={path} fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className="stroke-indigo-500 dark:stroke-indigo-400" />
        {pts.map((p, i) =>
          p && (!pts[i - 1] && !pts[i + 1]) ? <circle key={i} cx={p[0]} cy={p[1]} r={4} className="fill-indigo-500 dark:fill-indigo-400" /> : null,
        )}
        {hover !== null && (
          <>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} className="stroke-slate-400" strokeDasharray="3 3" />
            {pts[hover] && <circle cx={pts[hover]![0]} cy={pts[hover]![1]} r={5} strokeWidth={2} className="fill-indigo-500 stroke-white dark:stroke-slate-900" />}
          </>
        )}
      </svg>
      {h && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs whitespace-nowrap text-white shadow-lg dark:bg-slate-100 dark:text-slate-900"
          style={{ left: `${(x(hover!) / W) * 100}%` }}
        >
          {h.label}: {h.value === null ? 'không học' : `${h.value}% đúng (${h.n} câu)`}
        </div>
      )}
    </div>
  );
}
