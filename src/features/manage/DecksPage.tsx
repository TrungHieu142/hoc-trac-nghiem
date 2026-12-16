import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { db } from '../../db/db';
import { createDeck, DECK_COLORS, deleteDeck, getDeckStats, mergeDecks, resetProgress, updateDeck } from '../../db/repo';
import { exportDeck } from '../../lib/backup';
import type { Deck } from '../../types';
import { Button, Card, Field, inputCls, Modal } from '../../components/ui';
import { Download, Pencil, RotateCcw, Trash2 } from 'lucide-react';

function DeckCard({ deck, decks, onEdit }: { deck: Deck; decks: Deck[]; onEdit: () => void }) {
  const nav = useNavigate();
  const s = useLiveQuery(() => getDeckStats(deck.id!), [deck.id]);
  const [mergeTo, setMergeTo] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="space-y-3">
      <div className="flex items-start gap-3">
        <span className="mt-1.5 size-3.5 shrink-0 rounded-full" style={{ background: deck.color }} />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">{deck.name}</h3>
          {deck.description && <p className="text-sm text-slate-500">{deck.description}</p>}
        </div>
        <Button size="sm" variant="ghost" onClick={onEdit}>
          <Pencil /> Sửa
        </Button>
      </div>
      {s && (
        <div className="grid grid-cols-3 gap-2 text-center text-sm sm:grid-cols-6">
          {[
            ['Tổng', s.total, ''],
            ['Chưa học', s.newCount, 'text-slate-500'],
            ['Đang học', s.learning, 'text-sky-600'],
            ['Đã thuộc', s.mastered, 'text-emerald-600'],
            ['Đến hạn', s.due, 'text-amber-600'],
            ['Câu khó', s.hard, 'text-red-600'],
          ].map(([l, v, c]) => (
            <div key={l as string} className="rounded-xl bg-slate-50 p-2 dark:bg-slate-800">
              <div className={`text-lg font-bold tabular-nums ${c}`}>{(v as number).toLocaleString('vi')}</div>
              <div className="text-xs text-slate-500">{l}</div>
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="primary" onClick={() => nav(`/study?mode=smart&decks=${deck.id}`)}>
          Học
        </Button>
        <Button size="sm" disabled={busy} onClick={() => run(() => exportDeck(deck.id!, 'xlsx'))}>
          <Download /> Excel
        </Button>
        <Button size="sm" disabled={busy} onClick={() => run(() => exportDeck(deck.id!, 'json'))}>
          <Download /> JSON
        </Button>
        <Button
          size="sm"
          disabled={busy}
          onClick={() => confirm(`Đặt lại toàn bộ tiến độ học của "${deck.name}"?`) && run(() => resetProgress({ deckId: deck.id! }))}
        >
          <RotateCcw /> Đặt lại tiến độ
        </Button>
        <Button
          size="sm"
          variant="danger"
          disabled={busy}
          onClick={() => confirm(`Xóa vĩnh viễn bộ đề "${deck.name}" và ${s?.total ?? 0} câu hỏi? Không thể hoàn tác.`) && run(() => deleteDeck(deck.id!))}
        >
          <Trash2 /> Xóa
        </Button>
      </div>
      {decks.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-slate-500">Gộp vào:</span>
          <select className="rounded-lg border border-slate-300 bg-white p-1.5 dark:border-slate-700 dark:bg-slate-900" value={mergeTo} onChange={(e) => setMergeTo(e.target.value)}>
            <option value="">Chọn bộ đề...</option>
            {decks
              .filter((d) => d.id !== deck.id)
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
          </select>
          <Button
            size="sm"
            disabled={!mergeTo || busy}
            onClick={() => {
              const target = decks.find((d) => d.id === Number(mergeTo));
              if (confirm(`Chuyển toàn bộ câu hỏi của "${deck.name}" sang "${target?.name}" và xóa "${deck.name}"?`))
                run(() => mergeDecks(deck.id!, Number(mergeTo)));
            }}
          >
            Gộp
          </Button>
        </div>
      )}
    </Card>
  );
}

export default function DecksPage() {
  const decks = useLiveQuery(() => db.decks.orderBy('createdAt').toArray(), []) ?? [];
  const [edit, setEdit] = useState<Deck | null>(null);
  const [form, setForm] = useState({ name: '', description: '', color: DECK_COLORS[0] });

  const open = (d: Deck | null) => {
    setEdit(d ?? ({ id: undefined } as Deck));
    setForm(d ? { name: d.name, description: d.description, color: d.color } : { name: '', description: '', color: DECK_COLORS[decks.length % DECK_COLORS.length] });
  };

  async function save() {
    if (!edit) return;
    if (edit.id) await updateDeck(edit.id, form);
    else await createDeck(form.name, form.description, form.color);
    setEdit(null);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Bộ đề</h1>
        <Button variant="primary" onClick={() => open(null)}>
          + Bộ đề mới
        </Button>
      </div>
      <div className="grid gap-3">
        {decks.map((d) => (
          <DeckCard key={d.id} deck={d} decks={decks} onEdit={() => open(d)} />
        ))}
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Sửa bộ đề' : 'Bộ đề mới'}>
        <div className="space-y-4">
          <Field label="Tên">
            <input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
          </Field>
          <Field label="Mô tả">
            <textarea className={inputCls} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <div>
            <span className="mb-1 block text-sm font-medium">Màu</span>
            <div className="flex gap-2">
              {DECK_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setForm({ ...form, color: c })}
                  className={`size-9 rounded-full ${form.color === c ? 'ring-4 ring-offset-2 ring-slate-400 dark:ring-offset-slate-900' : ''}`}
                  style={{ background: c }}
                  aria-label={c}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setEdit(null)}>Hủy</Button>
            <Button variant="primary" onClick={save} disabled={!form.name.trim()}>
              Lưu
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
