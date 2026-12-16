import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { updateQuestion } from '../db/repo';
import type { Option, Question } from '../types';
import { Button, Field, inputCls, Modal } from './ui';
import { LETTERS } from '../lib/parser/normalize';
import { Pin, X } from 'lucide-react';

export function QuestionEditor({ q, onClose, onSaved }: { q: Question | null; onClose: () => void; onSaved?: (q: Question) => void }) {
  const decks = useLiveQuery(() => db.decks.toArray(), []) ?? [];
  const [text, setText] = useState('');
  const [options, setOptions] = useState<Option[]>([]);
  const [correct, setCorrect] = useState<number[]>([]);
  const [explanation, setExplanation] = useState('');
  const [tags, setTags] = useState('');
  const [deckId, setDeckId] = useState(0);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!q) return;
    setText(q.text);
    setOptions(q.options.map((o) => ({ ...o })));
    setCorrect([...q.correct]);
    setExplanation(q.explanation);
    setTags(q.tags.join(', '));
    setDeckId(q.deckId);
    setErr('');
  }, [q]);

  if (!q) return null;

  async function save() {
    const opts = options.map((o) => ({ ...o, text: o.text.trim() }));
    if (!text.trim()) return setErr('Câu hỏi không được trống');
    if (opts.length < 2 || opts.some((o) => !o.text)) return setErr('Cần ít nhất 2 lựa chọn và không lựa chọn nào trống');
    if (!correct.length) return setErr('Hãy đánh dấu ít nhất 1 đáp án đúng');
    const patch = {
      text: text.trim(),
      options: opts,
      correct: [...correct].sort((a, b) => a - b),
      explanation: explanation.trim(),
      tags: tags.split(',').map((s) => s.trim()).filter(Boolean),
      deckId,
    };
    await updateQuestion(q!.id!, patch);
    const updated = await db.questions.get(q!.id!);
    if (updated) onSaved?.(updated);
    onClose();
  }

  return (
    <Modal open={!!q} onClose={onClose} title="Sửa câu hỏi" wide>
      <div className="space-y-4">
        <Field label="Câu hỏi (hỗ trợ Markdown, ảnh ![](url))">
          <textarea className={`${inputCls} min-h-24`} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <div className="space-y-2">
          <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Lựa chọn — tích ô ✓ cho đáp án đúng, <Pin className="size-4" /> để giữ cố định khi xáo</span>
          {options.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <label className="flex shrink-0 cursor-pointer items-center gap-1" title="Đáp án đúng">
                <input
                  type="checkbox"
                  className="size-5 accent-emerald-600"
                  checked={correct.includes(i)}
                  onChange={(e) => setCorrect((c) => (e.target.checked ? [...c, i] : c.filter((x) => x !== i)))}
                />
                <b className="w-4">{LETTERS[i]}</b>
              </label>
              <input
                className={inputCls}
                value={o.text}
                onChange={(e) => setOptions((arr) => arr.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
              />
              <button
                type="button"
                title="Giữ cố định vị trí khi xáo"
                className={`grid size-10 shrink-0 place-items-center rounded-lg ${o.fixed ? 'bg-indigo-100 dark:bg-indigo-900' : 'opacity-40 hover:opacity-100'}`}
                onClick={() => setOptions((arr) => arr.map((x, j) => (j === i ? { ...x, fixed: !x.fixed } : x)))}
              >
                <Pin className="size-4" />
              </button>
              <button
                type="button"
                title="Xóa lựa chọn"
                className="grid size-10 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                onClick={() => {
                  setOptions((arr) => arr.filter((_, j) => j !== i));
                  setCorrect((c) => c.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x)));
                }}
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
          {options.length < 10 && (
            <Button size="sm" variant="ghost" onClick={() => setOptions((a) => [...a, { text: '' }])}>
              + Thêm lựa chọn
            </Button>
          )}
        </div>
        <Field label="Giải thích">
          <textarea className={`${inputCls} min-h-20`} value={explanation} onChange={(e) => setExplanation(e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tags (cách nhau bởi dấu phẩy)">
            <input className={inputCls} value={tags} onChange={(e) => setTags(e.target.value)} />
          </Field>
          <Field label="Bộ đề">
            <select className={inputCls} value={deckId} onChange={(e) => setDeckId(Number(e.target.value))}>
              {decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {err && <p className="text-sm font-medium text-red-600">{err}</p>}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Hủy</Button>
          <Button variant="primary" onClick={save}>
            Lưu
          </Button>
        </div>
      </div>
    </Modal>
  );
}
