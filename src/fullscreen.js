// 問 Windows：窄條所在的螢幕，最前面是不是全螢幕程式（簡報、影片、遊戲）。
let api = null;
try {
  const koffi = require('koffi'), u = koffi.load('user32.dll');
  koffi.struct('RECT', { left: 'int32', top: 'int32', right: 'int32', bottom: 'int32' });
  koffi.struct('MONITORINFO', { cbSize: 'uint32', rcMonitor: 'RECT', rcWork: 'RECT', dwFlags: 'uint32' });
  api = {
    fg: u.func('intptr_t __stdcall GetForegroundWindow()'),
    cls: u.func('int __stdcall GetClassNameW(intptr_t h, void *buf, int n)'),
    rect: u.func('int __stdcall GetWindowRect(intptr_t h, _Out_ RECT *r)'),
    style: u.func('int32 __stdcall GetWindowLongW(intptr_t h, int i)'),
    mon: u.func('intptr_t __stdcall MonitorFromWindow(intptr_t h, uint32 f)'),
    info: u.func('int __stdcall GetMonitorInfoW(intptr_t m, _Inout_ MONITORINFO *i)'),
  };
} catch (e) { console.error('無法偵測全螢幕：' + e.message); }
const DESKTOP = new Set(['Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd', 'XamlExplorerHostIslandWindow', 'ForegroundStaging', 'MultitaskingViewFrame']);
const WS_CAPTION = 0x00c00000;

function fullscreenOver(handleBuffer) {
  if (!api) return false;
  const h = api.fg(), mine = Number(handleBuffer.readBigUInt64LE(0));
  if (!h || Number(h) === mine) return false;
  const m = api.mon(h, 2);
  if (Number(m) !== Number(api.mon(mine, 2))) return false;
  const buf = Buffer.alloc(512), n = api.cls(h, buf, 256);
  if (DESKTOP.has(buf.toString('utf16le', 0, n * 2))) return false;
  const r = {}, i = { cbSize: 40, rcMonitor: { left: 0, top: 0, right: 0, bottom: 0 }, rcWork: { left: 0, top: 0, right: 0, bottom: 0 }, dwFlags: 0 };
  if (!api.rect(h, r) || !api.info(m, i)) return false;
  const a = i.rcMonitor;
  return r.left <= a.left && r.top <= a.top && r.right >= a.right && r.bottom >= a.bottom && (api.style(h, -16) & WS_CAPTION) !== WS_CAPTION;
}
// 最前面的視窗，以及它和自己的視窗是不是在同一個螢幕
function frontWindow(handleBuffer) {
  if (!api) return undefined;
  const h = api.fg();
  if (!h) return null;
  const buf = Buffer.alloc(512), n = api.cls(h, buf, 256);
  return { cls: buf.toString('utf16le', 0, n * 2), same: Number(api.mon(h, 2)) === Number(api.mon(Number(handleBuffer.readBigUInt64LE(0)), 2)) };
}
module.exports = { fullscreenOver, frontWindow };
