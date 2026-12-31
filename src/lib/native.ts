import { Capacitor } from '@capacitor/core';

/** true khi chạy trong app Android (APK), false khi chạy trên trình duyệt */
export const isNative = Capacitor.isNativePlatform();

/** Nút Back của Android: đóng hộp thoại → lùi trang → thu nhỏ app */
export async function initNative() {
  if (!isNative) return;
  const { App } = await import('@capacitor/app');
  await App.addListener('backButton', ({ canGoBack }) => {
    if (document.querySelector('[role="dialog"]')) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      return;
    }
    const ask = document.querySelector<HTMLElement>('[data-confirm-exit]')?.dataset.confirmExit;
    if (ask && !confirm(ask)) return;
    const atHome = location.hash === '' || location.hash === '#/';
    if (atHome) App.minimizeApp();
    else if (canGoBack) window.history.back();
    else location.hash = '#/';
  });
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve((r.result as string).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/** WebView không tải được blob: ghi vào thư mục Documents của máy, rồi cho chia sẻ nếu muốn */
export async function saveNative(blob: Blob, filename: string) {
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const { Share } = await import('@capacitor/share');
  const data = await toBase64(blob);
  let uri: string;
  let saved = false;
  try {
    ({ uri } = await Filesystem.writeFile({ path: `HocTracNghiem/${filename}`, data, directory: Directory.Documents, recursive: true }));
    saved = true;
  } catch {
    // Không ghi được vào Documents (từ chối quyền, máy cũ): vẫn chia sẻ được từ bộ nhớ tạm
    ({ uri } = await Filesystem.writeFile({ path: filename, data, directory: Directory.Cache }));
  }
  if (saved && !confirm(`Đã lưu vào Documents/HocTracNghiem/${filename}\n\nGửi file này sang ứng dụng khác (Drive, Zalo...)?`)) return;
  try {
    await Share.share({ title: filename, files: [uri] });
  } catch (e) {
    // Người dùng đóng bảng chia sẻ: file đã lưu thì không sao, chưa lưu thì coi như chưa xuất
    if (!saved) throw e;
  }
}
