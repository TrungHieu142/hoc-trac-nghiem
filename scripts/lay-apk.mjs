// Tải APK mới nhất do GitHub Actions build rồi ký bằng khóa trong khoa-ky/: npm run apk
// Cần: gh đã đăng nhập, Java 11 trở lên (JAVA_HOME)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'java') : 'java';
const ks = 'khoa-ky/hoc-trac-nghiem.jks';
if (!existsSync(ks)) throw new Error(`Thiếu ${ks}. Phải dùng đúng khóa cũ thì mới cài đè lên app đang có.`);

const id = process.argv[2] || run('gh', ['run', 'list', '-w', 'apk.yml', '-s', 'success', '-L', '1', '--json', 'databaseId', '-q', '.[0].databaseId']).trim();
if (!id) throw new Error('Chưa có bản build nào thành công.');
const tmp = mkdtempSync(join(tmpdir(), 'apk-'));
try {
  run('gh', ['run', 'download', id, '-n', 'apk-chua-ky', '-D', tmp]);
  mkdirSync('apk', { recursive: true });
  const out = 'apk/HocTracNghiem.apk';
  const signer = ['-jar', join(tmp, 'apksigner.jar')];
  run(java, [...signer, 'sign', '--ks', ks, '--ks-pass', 'file:khoa-ky/mat-khau.txt', '--v4-signing-enabled', 'false', '--out', out, join(tmp, 'app-release-unsigned.apk')]);
  run(java, [...signer, 'verify', out]);
  console.log(`Xong: ${out} (bản build ${id})`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
