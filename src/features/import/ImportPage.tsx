import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { db } from '../../db/db';
import { createDeck, findExistingDuplicates, importQuestions, type ImportResult } from '../../db/repo';
import { Button, Card, Field, inputCls, Markdown, ProgressBar } from '../../components/ui';
import { parseText, questionToText, type ParsedQuestion } from '../../lib/parser/textParser';
import { guessMapping, parseJsonQuestions, parseRows, type ColumnMapping, type ColumnRole } from '../../lib/parser/sheetParser';
import { isNative } from '../../lib/native';
import { downloadText, downloadXlsx, readImportFile, SAMPLE_SHEET, SAMPLE_TEXT } from '../../lib/parser/files';
import { LETTERS, makeNormText } from '../../lib/parser/normalize';
import { isBackupFile } from '../../lib/backup';
import { BUILTIN_DECKS, installBuiltinDeck, installedDeckId, type BuiltinDeck } from '../../lib/library';
import { ArrowRight, Check, ChevronLeft, ChevronRight, CircleCheck, Download, FileUp, Library, Lightbulb, Save, TriangleAlert, X } from 'lucide-react';

const ROLE_LABEL: Record<ColumnRole, string> = {
  question: 'Câu hỏi',
  option: 'Lựa chọn',
  answer: 'Đáp án',
  explanation: 'Giải thích',
  tags: 'Tags',
  ignore: 'Bỏ qua',
};
const PAGE = 50;

type Filter = 'all' | 'error' | 'dup' | 'ok';

function ColumnMapper({ rows, mapping, onChange }: { rows: unknown[][]; mapping: ColumnMapping; onChange: (m: ColumnMapping) => void }) {
  const width = Math.max(mapping.roles.length, ...rows.slice(0, 5).map((r) => r.length));
  const roles = Array.from({ length: width }, (_, i) => mapping.roles[i] ?? 'ignore');
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Ghép cột</h3>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4" checked={mapping.headerRow} onChange={(e) => onChange({ ...mapping, headerRow: e.target.checked })} />
          Dòng đầu là tiêu đề
        </label>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr>
              {roles.map((r, i) => (
                <th key={i} className="p-1">
                  <select
                    className="w-full rounded-lg border border-slate-300 bg-white p-1.5 dark:border-slate-700 dark:bg-slate-900"
                    value={r}
                    onChange={(e) => {
                      const n = [...roles];
                      n[i] = e.target.value as ColumnRole;
                      onChange({ ...mapping, roles: n });
                    }}
                  >
                    {Object.entries(ROLE_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 4).map((row, ri) => (
              <tr key={ri} className={ri === 0 && mapping.headerRow ? 'font-semibold text-slate-500' : ''}>
                {roles.map((_, ci) => (
                  <td key={ci} className="max-w-48 truncate border-t border-slate-200 p-1.5 dark:border-slate-800">
                    {String(row[ci] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function PreviewItem({
  q,
  index,
  dup,
  onSave,
  onRemove,
}: {
  q: ParsedQuestion;
  index: number;
  dup: string | null;
  onSave: (q: ParsedQuestion) => void;
  onRemove: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const bad = q.errors.length > 0;
  return (
    <div className={`rounded-xl p-3 ring-1 ${bad ? 'bg-red-50 ring-red-300 dark:bg-red-950/40 dark:ring-red-900' : dup ? 'bg-amber-50 ring-amber-300 dark:bg-amber-950/30 dark:ring-amber-900' : 'bg-white ring-slate-200 dark:bg-slate-900 dark:ring-slate-800'}`}>
      <div className="mb-1 flex items-start justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500">#{index + 1}</span>
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" onClick={() => { setDraft(questionToText(q)); setEditing(!editing); }}>
            {editing ? 'Hủy' : 'Sửa'}
          </Button>
          <Button size="sm" variant="ghost" onClick={onRemove}>
            Xóa
          </Button>
        </div>
      </div>
      {editing ? (
        <div className="space-y-2">
          <textarea className={`${inputCls} min-h-40 font-mono text-sm`} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              const p = parseText(draft)[0];
              if (p) onSave({ ...p, number: q.number });
              setEditing(false);
            }}
          >
            Lưu thay đổi
          </Button>
        </div>
      ) : (
        <>
          <Markdown src={q.text || '_(trống)_'} className="font-medium" />
          <ul className="mt-2 space-y-1 text-sm">
            {q.options.map((o, i) => (
              <li key={i} className={q.correct.includes(i) ? 'font-semibold text-emerald-700 dark:text-emerald-400' : ''}>
                {LETTERS[i]}. <Markdown inline src={o.text} /> {q.correct.includes(i) && <Check className="text-emerald-600" />} {o.fixed && <span className="text-xs text-slate-400">(cố định)</span>}
              </li>
            ))}
          </ul>
          {q.explanation && <p className="mt-1 text-sm text-slate-500"><Lightbulb className="mr-1" /> {q.explanation}</p>}
          {bad && <p className="mt-2 text-sm font-medium text-red-600"><TriangleAlert className="mr-1" /> {q.errors.join(' · ')}</p>}
          {dup && <p className="mt-2 text-sm font-medium text-amber-700 dark:text-amber-400">⧉ {dup}</p>}
        </>
      )}
    </div>
  );
}

function BuiltinLibrary() {
  const installed = useLiveQuery(async () => {
    const out: Record<string, number | null> = {};
    for (const d of BUILTIN_DECKS) out[d.id] = await installedDeckId(d.id);
    return out;
  }, []);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const add = async (d: BuiltinDeck) => {
    setBusy(d.id);
    setErr('');
    try {
      await installBuiltinDeck(d);
    } catch (e) {
      setErr(String((e as Error).message ?? e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Card className="space-y-3">
      <h2 className="font-semibold"><Library className="mr-1.5" />Thư viện bộ đề có sẵn</h2>
      {BUILTIN_DECKS.map((d) => (
        <div key={d.id} className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-medium">
              <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />
              {d.name}
            </div>
            <div className="text-sm text-slate-500">{d.description}</div>
          </div>
          {installed?.[d.id] != null ? (
            <Link to="/" className="text-sm font-semibold text-emerald-600">
              <Check /> Đã có trong máy – học ngay <ArrowRight />
            </Link>
          ) : (
            <Button size="sm" variant="primary" disabled={busy === d.id} onClick={() => add(d)}>
              {busy === d.id ? 'Đang thêm...' : `+ Thêm ${d.count} câu`}
            </Button>
          )}
        </div>
      ))}
      {err && <div className="text-sm text-red-600">{err}</div>}
    </Card>
  );
}

export default function ImportPage() {
  const decks = useLiveQuery(() => db.decks.orderBy('createdAt').toArray(), []) ?? [];
  const [deckId, setDeckId] = useState<number | 'new'>('new');
  const [newName, setNewName] = useState('');
  const [text, setText] = useState('');
  const [rows, setRows] = useState<{ sheets: Record<string, unknown[][]>; sheet: string } | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [items, setItems] = useState<ParsedQuestion[]>([]);
  const [dbDups, setDbDups] = useState<Map<number, string>>(new Map());
  const [dupMode, setDupMode] = useState<'skip' | 'overwrite' | 'keep'>('skip');
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(0);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (decks.length && deckId === 'new' && !newName) setDeckId(decks[decks.length - 1].id!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decks.length]);

  // Phân tích văn bản (debounce)
  useEffect(() => {
    if (rows) return;
    const t = setTimeout(() => {
      setItems(text.trim() ? parseText(text) : []);
      setPage(0);
    }, 350);
    return () => clearTimeout(t);
  }, [text, rows]);

  useEffect(() => {
    if (rows && mapping) {
      setItems(parseRows(rows.sheets[rows.sheet] ?? [], mapping));
      setPage(0);
    }
  }, [rows, mapping]);

  // Phát hiện trùng trong CSDL và trong chính lô nhập
  useEffect(() => {
    let cancel = false;
    const t = setTimeout(async () => {
      const map = new Map<number, string>();
      const seen = new Map<string, number>();
      items.forEach((q, i) => {
        const n = makeNormText(q.text, q.options);
        const prev = seen.get(n);
        if (prev !== undefined) map.set(i, `Trùng với câu #${prev + 1} trong danh sách này`);
        else seen.set(n, i);
      });
      const ex = await findExistingDuplicates(items);
      const deckNames = new Map((await db.decks.toArray()).map((d) => [d.id!, d.name]));
      ex.forEach((q, i) => {
        if (!map.has(i)) map.set(i, `Đã có trong bộ đề "${deckNames.get(q.deckId) ?? '?'}"`);
      });
      if (!cancel) setDbDups(map);
    }, 400);
    return () => {
      cancel = true;
      clearTimeout(t);
    };
  }, [items]);

  const counts = useMemo(() => {
    const err = items.filter((q) => q.errors.length).length;
    return { total: items.length, err, dup: dbDups.size, ok: items.length - err };
  }, [items, dbDups]);

  const visible = useMemo(() => {
    const idx = items.map((_, i) => i);
    if (filter === 'error') return idx.filter((i) => items[i].errors.length);
    if (filter === 'dup') return idx.filter((i) => dbDups.has(i));
    if (filter === 'ok') return idx.filter((i) => !items[i].errors.length && !dbDups.has(i));
    return idx;
  }, [items, filter, dbDups]);

  async function onFile(f: File) {
    setMsg('');
    setResult(null);
    try {
      const c = await readImportFile(f);
      if (c.kind === 'text') {
        setRows(null);
        setMapping(null);
        setText(c.text);
      } else if (c.kind === 'rows') {
        const sheet = Object.keys(c.sheets)[0];
        setRows({ sheets: c.sheets, sheet });
        setMapping(guessMapping(c.sheets[sheet]));
      } else {
        if (isBackupFile(c.data)) {
          setMsg('Đây là file sao lưu toàn bộ. Hãy khôi phục trong Cài đặt → Sao lưu & khôi phục.');
          return;
        }
        setRows(null);
        setText('');
        setTimeout(() => setItems(parseJsonQuestions(c.data)), 400);
      }
      if (deckId === 'new' && !newName) setNewName(f.name.replace(/\.[^.]+$/, ''));
    } catch (e) {
      setMsg(`Không đọc được file: ${(e as Error).message}`);
    }
  }

  async function save() {
    const valid = items.filter((q) => !q.errors.length);
    if (!valid.length) return;
    let target = deckId;
    if (target === 'new') {
      target = await createDeck(newName || `Bộ đề ${new Date().toLocaleDateString('vi')}`);
      setDeckId(target);
      setNewName('');
    }
    setProgress({ done: 0, total: valid.length });
    const r = await importQuestions(target, valid, dupMode, (done, total) => setProgress({ done, total }));
    setProgress(null);
    setResult(r);
    setItems([]);
    setText('');
    setRows(null);
    setMapping(null);
  }

  const pageItems = visible.slice(page * PAGE, page * PAGE + PAGE);
  const pages = Math.ceil(visible.length / PAGE);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Nhập câu hỏi</h1>
          <p className="text-slate-500">Dán văn bản hoặc tải file .docx, .xlsx, .csv, .json, .txt</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => downloadText(SAMPLE_TEXT, 'mau-cau-hoi.txt')}>
            <Download /> Mẫu văn bản
          </Button>
          <Button size="sm" onClick={() => downloadXlsx(SAMPLE_SHEET, 'mau-cau-hoi.xlsx')}>
            <Download /> Mẫu Excel
          </Button>
        </div>
      </div>

      {result && (
        <div className="rounded-2xl bg-emerald-50 p-4 text-emerald-900 ring-1 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:ring-emerald-900">
          <CircleCheck className="mr-1" /> Đã thêm <b>{result.added}</b> câu{result.updated ? `, cập nhật ${result.updated}` : ''}
          {result.skipped ? `, bỏ qua ${result.skipped} câu trùng` : ''}.{' '}
          <Link to="/" className="font-semibold underline">
            Bắt đầu học <ArrowRight />
          </Link>
        </div>
      )}
      {msg && <div className="rounded-xl bg-amber-50 p-3 text-amber-900 dark:bg-amber-950 dark:text-amber-200">{msg}</div>}

      <BuiltinLibrary />

      <Card className="grid gap-4 sm:grid-cols-2">
        <Field label="Nhập vào bộ đề">
          <select className={inputCls} value={deckId} onChange={(e) => setDeckId(e.target.value === 'new' ? 'new' : Number(e.target.value))}>
            <option value="new">+ Tạo bộ đề mới</option>
            {decks.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </Field>
        {deckId === 'new' && (
          <Field label="Tên bộ đề mới">
            <input className={inputCls} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="VD: Triết học Mác-Lênin" />
          </Field>
        )}
      </Card>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={() => fileRef.current?.click()}>
            <FileUp /> Chọn file
          </Button>
          <input
            ref={fileRef}
            type="file"
            hidden
            accept={isNative ? undefined : '.txt,.md,.docx,.xlsx,.xls,.csv,.ods,.json'}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFile(f);
              e.target.value = '';
            }}
          />
          <span className="text-sm text-slate-500">hoặc dán văn bản bên dưới</span>
          {rows && (
            <Button size="sm" variant="ghost" onClick={() => { setRows(null); setMapping(null); setItems([]); }}>
              <X /> Bỏ file bảng tính
            </Button>
          )}
        </div>
        {!rows && (
          <textarea
            className={`${inputCls} min-h-56 font-mono text-sm`}
            placeholder={SAMPLE_TEXT}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setResult(null);
            }}
          />
        )}
        <details className="text-sm text-slate-500">
          <summary className="cursor-pointer font-medium">Các định dạng được hỗ trợ</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Số câu: "Câu 1:", "Câu 1.", "1.", "1)", "Question 1"; hoặc không đánh số và cách nhau bằng dòng trống.</li>
            <li>Lựa chọn: "A.", "A)", "a.", "(A)"; có thể nhiều lựa chọn trên một dòng.</li>
            <li>Đáp án đúng: dòng "Đáp án: B" / "ĐA: B" / "Answer: B", nhiều đáp án "Đáp án: A, C", dấu * đầu dòng (*B. ...), in đậm **B. ...** (kể cả in đậm trong file Word), hoặc bảng đáp án cuối bài "1.A 2.B 3.C".</li>
            <li>Giải thích: "Giải thích: ..."; Tags: "Tags: toán, đại số". Hỗ trợ Markdown và ảnh ![](url).</li>
            <li>Excel/CSV: Câu hỏi | A | B | C | D | Đáp án | Giải thích | Tags (ghép cột thủ công nếu khác).</li>
          </ul>
        </details>
      </Card>

      {rows && mapping && (
        <>
          {Object.keys(rows.sheets).length > 1 && (
            <Field label="Trang tính">
              <select
                className={inputCls}
                value={rows.sheet}
                onChange={(e) => {
                  setRows({ ...rows, sheet: e.target.value });
                  setMapping(guessMapping(rows.sheets[e.target.value]));
                }}
              >
                {Object.keys(rows.sheets).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
          )}
          <ColumnMapper rows={rows.sheets[rows.sheet]} mapping={mapping} onChange={setMapping} />
        </>
      )}

      {items.length > 0 && (
        <section className="space-y-3">
          <div className="sticky top-14 z-20 -mx-4 space-y-3 border-b border-slate-200 bg-slate-50/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {(
                [
                  ['all', `Tất cả ${counts.total}`],
                  ['ok', `Hợp lệ ${counts.ok - [...dbDups.keys()].filter((i) => !items[i]?.errors.length).length}`],
                  ['error', `Lỗi ${counts.err}`],
                  ['dup', `Trùng ${counts.dup}`],
                ] as [Filter, string][]
              ).map(([k, l]) => (
                <button
                  key={k}
                  onClick={() => { setFilter(k); setPage(0); }}
                  className={`rounded-full px-3 py-1.5 font-medium ring-1 ${filter === k ? 'bg-indigo-600 text-white ring-indigo-600' : 'bg-white ring-slate-200 dark:bg-slate-900 dark:ring-slate-700'} ${k === 'error' && counts.err ? 'text-red-600' : ''}`}
                >
                  {l}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {counts.dup > 0 && (
                <select className="rounded-lg border border-slate-300 bg-white p-2 text-sm dark:border-slate-700 dark:bg-slate-900" value={dupMode} onChange={(e) => setDupMode(e.target.value as typeof dupMode)}>
                  <option value="skip">Câu trùng: bỏ qua</option>
                  <option value="overwrite">Câu trùng: ghi đè (giữ tiến độ)</option>
                  <option value="keep">Câu trùng: vẫn thêm</option>
                </select>
              )}
              <Button variant="primary" disabled={!counts.ok || !!progress} onClick={save}>
                <Save /> Lưu {counts.ok.toLocaleString('vi')} câu hợp lệ
              </Button>
              {counts.err > 0 && <span className="text-sm text-red-600">{counts.err} câu lỗi sẽ không được lưu — hãy sửa hoặc xóa.</span>}
            </div>
            {progress && (
              <div>
                <ProgressBar value={progress.done} max={progress.total} />
                <p className="mt-1 text-xs text-slate-500">
                  Đang lưu {progress.done.toLocaleString('vi')} / {progress.total.toLocaleString('vi')}...
                </p>
              </div>
            )}
          </div>

          <div className="space-y-2">
            {pageItems.map((i) => (
              <PreviewItem
                key={`${i}-${items[i].text.slice(0, 20)}`}
                q={items[i]}
                index={i}
                dup={dbDups.get(i) ?? null}
                onSave={(q) => setItems((arr) => arr.map((x, j) => (j === i ? q : x)))}
                onRemove={() => setItems((arr) => arr.filter((_, j) => j !== i))}
              />
            ))}
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-center gap-3">
              <Button size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
                <ChevronLeft /> Trước
              </Button>
              <span className="text-sm">
                Trang {page + 1}/{pages}
              </span>
              <Button size="sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>
                Sau <ChevronRight />
              </Button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
