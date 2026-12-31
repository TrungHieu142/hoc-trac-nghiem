import { isNative } from '../../lib/native';
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getMeta } from '../../db/db';
import { useSettings, DEFAULT_SETTINGS, type Settings } from '../../lib/settings';
import { exportAll, isBackupFile, requestPersist, restoreBackup } from '../../lib/backup';
import { Button, Card, Field, inputCls, Toggle } from '../../components/ui';
import { Download, Upload } from 'lucide-react';

function NumberField({ label, hint, value, min, max, step = 1, onChange }: { label: string; hint?: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <Field label={label} hint={hint}>
      <input
        type="number"
        className={inputCls}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (!Number.isNaN(v)) onChange(Math.min(max, Math.max(min, v)));
        }}
      />
    </Field>
  );
}

function fmtBytes(b: number) {
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  if (b < 1024 ** 3) return `${(b / 1024 / 1024).toFixed(1)} MB`;
  return `${(b / 1024 ** 3).toFixed(2)} GB`;
}

export default function SettingsPage() {
  const { settings, update } = useSettings();
  const [storage, setStorage] = useState<{ usage: number; quota: number; persisted: boolean } | null>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const lastBackup = useLiveQuery(() => getMeta<number>('lastBackupAt', 0), []);
  const counts = useLiveQuery(async () => ({ q: await db.questions.count(), d: await db.decks.count(), l: await db.logs.count() }), []);

  const refreshStorage = async () => {
    const est = await navigator.storage?.estimate?.();
    const persisted = (await navigator.storage?.persisted?.()) ?? false;
    if (est) setStorage({ usage: est.usage ?? 0, quota: est.quota ?? 0, persisted });
  };
  useEffect(() => {
    refreshStorage();
  }, [counts]);

  const set = <K extends keyof Settings>(k: K) => (v: Settings[K]) => update({ [k]: v } as Partial<Settings>);

  async function onRestore(f: File) {
    setBusy(true);
    setMsg('Đang đọc file...');
    try {
      const data = JSON.parse(await f.text());
      if (!isBackupFile(data)) throw new Error('File không phải bản sao lưu của ứng dụng này');
      if (mode === 'replace' && !confirm('Thay thế sẽ XÓA toàn bộ dữ liệu hiện tại và nạp lại từ file. Tiếp tục?')) {
        setMsg('');
        return;
      }
      const r = await restoreBackup(data, mode, setMsg);
      setMsg(`Khôi phục xong: ${r.decks} bộ đề, ${r.questions.toLocaleString('vi')} câu hỏi ${mode === 'merge' ? 'mới' : ''}.`);
    } catch (e) {
      setMsg(`Lỗi: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Cài đặt</h1>

      <Card className="space-y-4">
        <h2 className="font-semibold">Học tập</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label="Số câu mới tối đa mỗi ngày" value={settings.newPerDay} min={0} max={10000} onChange={set('newPerDay')} />
          <NumberField label="Số câu mới mỗi lượt học" hint="Chia nhỏ 10–20 câu giúp nhớ chắc hơn" value={settings.sessionNew} min={1} max={500} onChange={set('sessionNew')} />
          <NumberField label="Giới hạn số câu ôn mỗi ngày" value={settings.reviewLimit} min={1} max={100000} onChange={set('reviewLimit')} />
          <NumberField
            label="Độ ghi nhớ mong muốn (FSRS)"
            hint="0.9 = muốn nhớ được 90% khi ôn. Cao hơn → ôn nhiều hơn"
            value={settings.retention}
            min={0.7}
            max={0.99}
            step={0.01}
            onChange={set('retention')}
          />
          <NumberField label="Ngưỡng 'trả lời nhanh' (giây)" hint="Chắc chắn + nhanh hơn ngưỡng → lịch ôn giãn xa hơn" value={settings.fastSeconds} min={1} max={120} onChange={set('fastSeconds')} />
          <NumberField label="Tự chuyển câu khi đúng (ms, 0 = tắt)" value={settings.autoNextMs} min={0} max={10000} step={100} onChange={set('autoNextMs')} />
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          <Toggle checked={settings.shuffleOptions} onChange={set('shuffleOptions')} label="Xáo thứ tự đáp án" hint="Chống nhớ vẹt theo vị trí (A/B/C/D)" />
          <Toggle checked={settings.askConfidence} onChange={set('askConfidence')} label="Hỏi mức độ tự tin" hint="Chắc chắn / Phân vân / Đoán bừa — giúp lên lịch ôn chính xác hơn" />
          <Toggle checked={settings.recallByDefault} onChange={set('recallByDefault')} label="Luôn 'Nghĩ trước'" hint="Ẩn lựa chọn cho tới khi bạn tự nhớ ra đáp án" />
          <Toggle checked={settings.examUpdatesFsrs} onChange={set('examUpdatesFsrs')} label="Thi thử ảnh hưởng lịch ôn" />
        </div>
        <Field label="Giao diện">
          <select className={inputCls} value={settings.theme} onChange={(e) => update({ theme: e.target.value as Settings['theme'] })}>
            <option value="system">Theo hệ thống</option>
            <option value="light">Sáng</option>
            <option value="dark">Tối</option>
          </select>
        </Field>
        <Button size="sm" variant="ghost" onClick={() => update({ ...DEFAULT_SETTINGS, theme: settings.theme })}>
          Khôi phục mặc định
        </Button>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-semibold">Sao lưu & khôi phục</h2>
        <p className="text-sm text-slate-500">
          Dữ liệu chỉ lưu {isNative ? 'trong app trên máy này' : 'trên trình duyệt này'} ({counts?.d ?? 0} bộ đề, {counts?.q.toLocaleString('vi') ?? 0} câu, {counts?.l.toLocaleString('vi') ?? 0} lượt trả lời). {isNative ? 'Gỡ app hoặc xóa dữ liệu app' : 'Xóa dữ liệu trình duyệt'}{' '}
          sẽ mất hết — hãy sao lưu định kỳ, và dùng file sao lưu để chuyển sang máy khác.
          <br />
          Lần sao lưu gần nhất: <b>{lastBackup ? new Date(lastBackup).toLocaleString('vi') : 'chưa bao giờ'}</b>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={busy} onClick={() => exportAll()}>
            <Download /> Xuất toàn bộ (câu hỏi + tiến độ)
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <select className="rounded-xl border border-slate-300 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
            <option value="merge">Gộp vào dữ liệu hiện có</option>
            <option value="replace">Thay thế toàn bộ</option>
          </select>
          <Button disabled={busy} onClick={() => fileRef.current?.click()}>
            <Upload /> Khôi phục từ file .json
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept={isNative ? undefined : '.json,application/json'}
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onRestore(f);
              e.target.value = '';
            }}
          />
        </div>
        {msg && <p className="text-sm">{msg}</p>}
        <p className="text-xs text-slate-500">Muốn chia sẻ một bộ đề cho bạn bè (không kèm tiến độ)? Vào mục Bộ đề, bấm nút tải Excel / JSON.</p>
      </Card>

      <Card className="space-y-2">
        <h2 className="font-semibold">Bộ nhớ</h2>
        {storage ? (
          <>
            <p className="text-sm">
              Đã dùng <b>{fmtBytes(storage.usage)}</b> / khả dụng khoảng {fmtBytes(storage.quota)}
            </p>
            <p className="text-sm">
              Lưu trữ bền vững:{' '}
              {storage.persisted ? (
                <b className="text-emerald-600">Đã bật — trình duyệt sẽ không tự xóa dữ liệu</b>
              ) : (
                <>
                  <b className="text-amber-600">Chưa bật</b>{' '}
                  <Button size="sm" onClick={() => requestPersist().then(refreshStorage)}>
                    Yêu cầu bật
                  </Button>
                </>
              )}
            </p>
            <p className="text-xs text-slate-500">Mẹo: cài ứng dụng lên màn hình chính (Thêm vào màn hình chính / Cài đặt ứng dụng) giúp trình duyệt giữ dữ liệu tốt hơn và học được khi không có mạng.</p>
          </>
        ) : (
          <p className="text-sm text-slate-500">Trình duyệt không hỗ trợ đo dung lượng.</p>
        )}
      </Card>

      <Card className="space-y-2 text-sm">
        <h2 className="font-semibold">Phím tắt khi học</h2>
        <ul className="grid gap-1 sm:grid-cols-2">
          <li><kbd>1</kbd>–<kbd>9</kbd> hoặc <kbd>A</kbd>–<kbd>D</kbd>: chọn đáp án</li>
          <li><kbd>1</kbd>/<kbd>2</kbd>/<kbd>3</kbd> (sau khi chọn): Chắc chắn / Phân vân / Đoán</li>
          <li><kbd>Enter</kbd> / <kbd>→</kbd>: câu tiếp · kiểm tra câu nhiều đáp án</li>
          <li><kbd>Space</kbd>: hiện lựa chọn (Nghĩ trước) · câu tiếp</li>
          <li><kbd>Z</kbd>: hoàn tác · <kbd>E</kbd>: sửa câu · <kbd>F</kbd>: gắn sao</li>
          <li><kbd>Esc</kbd>: thoát lượt học</li>
        </ul>
      </Card>
    </div>
  );
}
