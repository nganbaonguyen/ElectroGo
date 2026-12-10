// Bảng điều khiển OTA chạy ở máy: xem các bản OTA đã phát, bật/tắt từng bản, bật/tắt "Bắt buộc cập nhật" (Force Update)
// và đặt tỉ lệ phát (rollout). Chạy: `pnpm code-push-console-live`, rồi mở đường dẫn in ra (mặc định tự mở trình duyệt).
//
// Làm việc trên cùng dữ liệu với `pnpm code-push-live`: lịch sử phát hành trên GitHub Releases (release ota-<identifier>).
// Đổi trạng thái giống lệnh `code-push update-history`, app nhận ở lần mở hoặc quay lại app kế tiếp.
//
// Chỉ mở ở 127.0.0.1 (không ai trong mạng LAN vào được). GITHUB_TOKEN chỉ nằm ở tiến trình này, không gửi ra trình duyệt.
//
// Tùy chọn: OTA_CONSOLE_PORT=1422 (cổng), --no-open (không tự mở trình duyệt).
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {readOtaConfig, ROOT} from './native-fingerprint.mjs';

const require = createRequire(import.meta.url);

// Lấy biến từ scripts/build.local.env nếu môi trường chưa có (giống release.mjs)
const localEnv = path.join(ROOT, 'scripts/build.local.env');
if (fs.existsSync(localEnv)) {
  for (const line of fs.readFileSync(localEnv, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)=(.*)$/);
    if (m && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
}
if (!process.env.GITHUB_TOKEN && !process.env.GH_TOKEN) {
  console.error('\n✗ Thiếu GITHUB_TOKEN (quyền ghi Releases): thêm vào scripts/build.local.env, xem hướng dẫn ở `pnpm code-push-live`.\n');
  process.exit(1);
}

const config = readOtaConfig();
const identifier = config.identifier;
const REPO = config.repo;
const PORT = Number(process.env.OTA_CONSOLE_PORT || 1422);
const storage = require(path.join(ROOT, 'code-push.config.js'));
const GITHUB = 'https://api.github.com';
const ghHeaders = {
  Authorization: `Bearer ${process.env.GITHUB_TOKEN || process.env.GH_TOKEN}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
};

const patchOf = v => Number(String(v).split('.')[2] ?? 0);
const cmpVersion = (a, b) => {
  const [x, y] = [a, b].map(v => String(v).split('.').map(Number));
  return y[0] - x[0] || y[1] - x[1] || y[2] - x[2]; // mới nhất lên đầu
};

/** Mọi asset của release ota-<identifier> (có phân trang). */
async function listAssets() {
  const rel = await fetch(`${GITHUB}/repos/${REPO}/releases/tags/ota-${identifier}`, {headers: ghHeaders});
  if (!rel.ok) {
    throw new Error(`Không đọc được release ota-${identifier}: GitHub trả ${rel.status}`);
  }
  const {id} = await rel.json();
  const assets = [];
  for (let page = 1; ; page++) {
    const res = await fetch(`${GITHUB}/repos/${REPO}/releases/${id}/assets?per_page=100&page=${page}`, {headers: ghHeaders});
    if (!res.ok) {
      throw new Error(`Không liệt kê được file của release: GitHub trả ${res.status}`);
    }
    const batch = await res.json();
    assets.push(...batch);
    if (batch.length < 100) {
      return assets;
    }
  }
}

/** Gom mọi bản OTA của mọi bản app và nền tảng thành một danh sách phẳng, mới nhất lên đầu. */
async function loadReleases() {
  const assets = await listAssets();
  const byName = new Map(assets.map(a => [a.name, a]));
  const histories = assets
    .map(a => a.name.match(new RegExp(`^history-(ios|android)-${identifier}-(\\d+\\.\\d+\\.\\d+)\\.json$`)))
    .filter(Boolean)
    .map(([, platform, binary]) => ({platform, binary}));

  // Đọc các file lịch sử song song (mỗi file một lần gọi GitHub) cho bảng tải nhanh
  const items = (
    await Promise.all(
      histories.map(async ({platform, binary}) => {
        const history = await storage.getReleaseHistory(binary, platform, identifier);
        return Object.entries(history)
          .filter(([, entry]) => entry.downloadUrl) // bỏ mục gốc của bản app (chưa có OTA)
          .map(([version, entry]) => {
            const zip = byName.get(decodeURIComponent(entry.downloadUrl.split('/').pop()));
            return {
              platform,
              binary,
              version,
              bundle: patchOf(version) - patchOf(binary),
              enabled: entry.enabled !== false,
              mandatory: entry.mandatory === true,
              rollout: typeof entry.rollout === 'number' ? entry.rollout : 100,
              hash: entry.packageHash,
              size: zip?.size ?? null,
              createdAt: zip?.created_at ?? null,
            };
          });
      }),
    )
  ).flat();
  items.sort((a, b) => cmpVersion(a.binary, b.binary) || cmpVersion(a.version, b.version) || a.platform.localeCompare(b.platform));
  return items;
}

// Ghi lịch sử là đọc-sửa-ghi trên GitHub: chạy lần lượt để hai thao tác không đè nhau.
// Làm trực tiếp như lệnh `code-push update-history` (đọc lịch sử, sửa mục, ghi lại) nhưng không bật thêm tiến trình CLI nên nhanh hơn.
let queue = Promise.resolve();
function updateHistory({platform, binary, version, enabled, mandatory, rollout}) {
  if (!['ios', 'android'].includes(platform) || !/^\d+\.\d+\.\d+$/.test(binary) || !/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error('Tham số không hợp lệ');
  }
  if (rollout !== undefined && (!Number.isInteger(rollout) || rollout < 0 || rollout > 100)) {
    throw new Error('Rollout phải là số nguyên 0 đến 100');
  }
  if (typeof enabled !== 'boolean' && typeof mandatory !== 'boolean' && rollout === undefined) {
    throw new Error('Không có gì để đổi');
  }
  const job = queue.then(async () => {
    const history = await storage.getReleaseHistory(binary, platform, identifier);
    const entry = history[version];
    if (!entry) {
      throw new Error(`Bản ${version} chưa được phát`);
    }
    if (typeof enabled === 'boolean') entry.enabled = enabled;
    if (typeof mandatory === 'boolean') entry.mandatory = mandatory;
    if (rollout !== undefined) entry.rollout = rollout;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ota-console-'));
    const file = path.join(dir, `history-${platform}-${identifier}-${binary}.json`);
    try {
      fs.writeFileSync(file, JSON.stringify(history, null, 2));
      await storage.setReleaseHistory(binary, file, history, platform, identifier);
    } finally {
      fs.rmSync(dir, {recursive: true, force: true});
    }
  });
  queue = job.catch(() => {});
  return job;
}

const send = (res, status, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(status, {'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'});
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
};

const server = http.createServer(async (req, res) => {
  try {
    // Chặn DNS rebinding: chỉ nhận khi gọi đúng bằng localhost/127.0.0.1 và đúng cổng
    const host = req.headers.host ?? '';
    if (host !== `localhost:${PORT}` && host !== `127.0.0.1:${PORT}`) {
      return send(res, 403, {error: 'Host không hợp lệ'});
    }
    const url = new URL(req.url ?? '/', `http://${host}`);

    if (req.method === 'GET' && url.pathname === '/') {
      return send(res, 200, PAGE, 'text/html; charset=utf-8');
    }
    if (req.method === 'GET' && url.pathname === '/api/releases') {
      return send(res, 200, {repo: REPO, identifier, binaryVersion: config.binaryVersion, items: await loadReleases()});
    }
    if (req.method === 'POST' && url.pathname === '/api/update') {
      // Header tùy chỉnh bắt buộc: trang web khác không gửi được từ trình duyệt (cần preflight, mà ta không cho phép)
      if (req.headers['x-ota-console'] !== '1' || !String(req.headers['content-type']).startsWith('application/json')) {
        return send(res, 403, {error: 'Yêu cầu không hợp lệ'});
      }
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 4096) {
          return send(res, 413, {error: 'Quá lớn'});
        }
      }
      await updateHistory(JSON.parse(raw));
      return send(res, 200, {ok: true});
    }
    send(res, 404, {error: 'Không có'});
  } catch (e) {
    send(res, 500, {error: e instanceof Error ? e.message : String(e)});
  }
});

server.on('error', e => {
  console.error(e.code === 'EADDRINUSE' ? `\n✗ Cổng ${PORT} đang bận: tắt bảng điều khiển cũ hoặc đặt OTA_CONSOLE_PORT=<cổng khác>.\n` : e);
  process.exit(1);
});

server.listen(PORT, '127.0.0.1', () => {
  const url = `http://localhost:${PORT}`;
  console.log(`\nBảng điều khiển OTA (${identifier}, ${REPO})\n  ${url}\n\nNhấn Ctrl+C để tắt.\n`);
  if (!process.argv.includes('--no-open') && process.platform === 'darwin') {
    try {
      execFileSync('open', [url]);
    } catch {
      // không mở được trình duyệt thì người dùng tự mở đường dẫn
    }
  }
});

const PAGE = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>ElectroGo OTA Console</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%230B3AA8'/%3E%3Cpath d='M18 5 9 18h6l-1 9 9-13h-6z' fill='%23FF9A1F'/%3E%3C/svg%3E">
<style>
  :root { --primary:#0B3AA8; --blue:#1D5FE8; --accent:#FF9A1F; --text:#1F2937; --muted:#6B7280; --line:#E5E7EB; --ok:#16A34A; --bad:#EF4444; }
  * { box-sizing:border-box; }
  body { margin:0; background:#fff; color:var(--text); font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif; -webkit-font-smoothing:antialiased; }
  .wrap { max-width:1320px; margin:0 auto; padding:28px 32px 64px; }
  .brand { display:flex; align-items:center; gap:14px; }
  .brand h1 { margin:0; font-size:26px; font-weight:400; letter-spacing:-.01em; }
  .meta { margin:6px 0 0 54px; color:var(--muted); font-size:13px; }
  .stats { display:grid; grid-template-columns:repeat(4,1fr); gap:16px; margin:22px 0 8px; }
  .stat { display:flex; align-items:center; gap:14px; border:1px solid var(--line); border-radius:12px; padding:16px 18px; background:#fff; }
  .stat .ic { width:42px; height:42px; border-radius:12px; display:flex; align-items:center; justify-content:center; flex:none; }
  .stat .lb { color:var(--muted); font-size:13px; } .stat .vl { font-size:20px; font-weight:600; letter-spacing:-.01em; line-height:1.25; }
  @media (max-width:900px) { .stats { grid-template-columns:repeat(2,1fr); } }
  .filters { display:flex; justify-content:flex-end; align-items:center; gap:28px; margin:8px 0 22px; color:var(--muted); }
  .filters label { display:flex; align-items:center; gap:14px; font-size:14px; }
  .filters select { appearance:none; -webkit-appearance:none; border:0; background:transparent url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%236B7280' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") no-repeat right center; padding:6px 20px 6px 0; font:inherit; color:var(--text); cursor:pointer; outline:none; }
  .refresh { border:0; background:transparent; color:var(--muted); cursor:pointer; padding:6px; border-radius:8px; display:flex; }
  .refresh:hover { background:#F3F4F6; color:var(--text); }
  .refresh.spin svg { animation:spin .8s linear infinite; } @keyframes spin { to { transform:rotate(360deg); } }
  .card { border:1px solid var(--line); border-radius:12px; overflow:hidden; background:#fff; }
  .scroll { overflow-x:auto; }
  table { width:100%; border-collapse:collapse; min-width:980px; }
  th { text-align:left; font-weight:500; color:var(--muted); font-size:14px; padding:20px 24px; border-bottom:1px solid var(--line); white-space:nowrap; }
  td { padding:0 24px; height:57px; border-bottom:1px solid var(--line); white-space:nowrap; }
  tbody tr:last-child td { border-bottom:0; }
  tbody tr:hover td { background:#FAFBFF; }
  .plat, .target { display:inline-flex; align-items:center; gap:10px; }
  .mono { font-variant-numeric:tabular-nums; }
  .flag { border:0; background:transparent; cursor:pointer; padding:4px; border-radius:8px; display:inline-flex; vertical-align:middle; }
  .flag:hover { background:#F3F4F6; } .flag:disabled { opacity:.45; cursor:wait; }
  .saving { display:inline-block; width:12px; height:12px; margin-left:10px; border:2px solid var(--line); border-top-color:var(--blue); border-radius:50%; vertical-align:-2px; animation:spin .7s linear infinite; }
  .tagsm { color:var(--muted); font-size:12px; margin-left:8px; }
  .rollout { border:0; background:transparent; color:var(--text); font:inherit; cursor:pointer; padding:4px 8px; border-radius:8px; }
  .rollout:hover { background:#F3F4F6; }
  .state { padding:72px 24px; text-align:center; color:var(--muted); }
  .skeleton td > div { height:14px; width:90px; border-radius:7px; background:linear-gradient(90deg,#F3F4F6,#E5E7EB,#F3F4F6); background-size:200% 100%; animation:sh 1.2s infinite; } @keyframes sh { to { background-position:-200% 0; } }
  .err { color:#B91C1C; }
  #toast { position:fixed; left:50%; bottom:28px; transform:translateX(-50%) translateY(20px); opacity:0; pointer-events:none; background:#111827; color:#fff; padding:11px 18px; border-radius:999px; font-size:14px; transition:all .25s; max-width:80vw; }
  #toast.show { opacity:1; transform:translateX(-50%); } #toast.bad { background:#B91C1C; }
</style>
</head>
<body>
<div class="wrap">
  <div class="brand">
    <svg width="40" height="40" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="#0B3AA8"/><path d="M18 5 9 18h6l-1 9 9-13h-6z" fill="#FF9A1F"/></svg>
    <h1>ElectroGo OTA Console</h1>
  </div>
  <p class="meta" id="meta">Đang tải...</p>

  <div class="stats" id="stats"></div>

  <div class="filters">
    <label>Platform: <select id="fPlatform"><option value="">All</option><option value="android">Android</option><option value="ios">iOS</option></select></label>
    <label>Target: <select id="fBinary"><option value="">All</option></select></label>
    <label>Channel: <select id="fChannel"><option id="chanOpt">live</option></select></label>
    <button class="refresh" id="reload" title="Tải lại" aria-label="Tải lại">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/></svg>
    </button>
  </div>

  <div class="card"><div class="scroll" id="body"></div></div>
</div>
<div id="toast"></div>
<script>
const $ = id => document.getElementById(id);
let data = null;

const ICON = {
  android: '<svg width="22" height="22" viewBox="0 0 24 24" fill="#3DDC84"><path d="M6 10h12v8a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 18z"/><path d="M6 9a6 6 0 0 1 12 0z"/><rect x="3" y="10" width="2" height="6" rx="1"/><rect x="19" y="10" width="2" height="6" rx="1"/><rect x="8.5" y="18" width="2" height="3.5" rx="1"/><rect x="13.5" y="18" width="2" height="3.5" rx="1"/><path d="M8 3.5 9.3 5.6M16 3.5 14.7 5.6" stroke="#3DDC84" stroke-width="1.2" stroke-linecap="round"/><circle cx="9.5" cy="7" r=".85" fill="#fff"/><circle cx="14.5" cy="7" r=".85" fill="#fff"/></svg>',
  ios: '<svg width="19" height="19" viewBox="0 0 24 24" fill="#111827"><path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>',
  cube: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#374151" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/></svg>',
  ok: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#16A34A" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7"/></svg>',
  no: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
};

function toast(msg, bad) {
  const t = $('toast'); t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.className = '', 3200);
}

function skeleton() {
  let rows = '';
  for (let i = 0; i < 5; i++) rows += '<tr class="skeleton">' + '<td><div></div></td>'.repeat(9) + '</tr>';
  $('body').innerHTML = '<table><tbody>' + rows + '</tbody></table>';
}

async function load(silent) {
  if (!silent || !data) skeleton();
  $('reload').classList.add('spin');
  try {
    const res = await fetch('/api/releases');
    const out = await res.json();
    if (!res.ok) throw new Error(out.error || res.status);
    data = out;
    $('meta').textContent = data.repo + '  ·  bản app hiện tại ' + data.binaryVersion;
    $('chanOpt').textContent = data.identifier;
    const binaries = [...new Set(data.items.map(i => i.binary))];
    const cur = $('fBinary').value;
    $('fBinary').innerHTML = '<option value="">All</option>' + binaries.map(b => '<option>' + b + '</option>').join('');
    $('fBinary').value = binaries.includes(cur) ? cur : '';
    render();
  } catch (e) {
    if (silent && data) { toast('Không đồng bộ được: ' + e.message, true); return; }
    $('body').innerHTML = '<div class="state err"></div>'; $('body').firstChild.textContent = 'Không tải được: ' + e.message;
  } finally {
    $('reload').classList.remove('spin');
  }
}

const pad = n => String(n).padStart(2, '0');
function fmtDate(s) {
  if (!s) return '—';
  const d = new Date(s);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
}

function flag(it, field, label) {
  const b = document.createElement('button');
  b.className = 'flag'; b.innerHTML = it[field] ? ICON.ok : ICON.no;
  b.setAttribute('aria-label', label + ': ' + (it[field] ? 'bật' : 'tắt') + ' (bấm để đổi)');
  b.title = (field === 'enabled' ? 'Bật/tắt bản này' : 'Bắt buộc cập nhật') + ': bấm để đổi';
  b.onclick = () => {
    const next = !it[field];
    if (field === 'enabled' && !next && !confirm('Tắt bản v' + it.bundle + ' (' + it.platform + ')?\\nMáy đang chạy bản này sẽ quay về bản bật gần nhất.')) return;
    change(it, {[field]: next});
  };
  return b;
}

function statCard(bg, color, svg, label, value) {
  return '<div class="stat"><div class="ic" style="background:' + bg + ';color:' + color + '">' + svg + '</div><div><div class="lb">' + label + '</div><div class="vl">' + value + '</div></div></div>';
}
const S = d => '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
function renderStats() {
  const items = data.items;
  const cur = items.filter(i => i.binary === data.binaryVersion || i.binary === data.binaryVersion + '.0');
  const latest = cur.slice().sort((a, b) => b.bundle - a.bundle)[0];
  $('stats').innerHTML =
    statCard('#E3EDFF', '#1D5FE8', S('<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>'), 'Bản app đang phát', data.binaryVersion) +
    statCard('#FDEBD3', '#B45309', S('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'), 'OTA mới nhất', latest ? 'v' + latest.bundle + ' · ' + latest.version : '—') +
    statCard('#DDF4F0', '#0F766E', S('<path d="m5 12.5 4.5 4.5L19 7"/>'), 'Đang bật', items.filter(i => i.enabled).length + ' / ' + items.length) +
    statCard('#FEE2E2', '#B91C1C', S('<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>'), 'Bắt buộc cập nhật', items.filter(i => i.mandatory).length);
}

function render() {
  renderStats();
  const p = $('fPlatform').value, b = $('fBinary').value;
  const rows = data.items.filter(i => (!p || i.platform === p) && (!b || i.binary === b));
  const body = $('body');
  if (!rows.length) { body.innerHTML = '<div class="state">Chưa có bản OTA nào.</div>'; return; }
  const table = document.createElement('table');
  table.innerHTML = '<thead><tr><th>ID</th><th>Channel</th><th>Platform</th><th>Target</th><th>Enabled</th><th>Force Update</th><th>Message</th><th>Rollout</th><th>Created At</th></tr></thead>';
  const tbody = document.createElement('tbody');
  for (const it of rows) {
    const tr = document.createElement('tr');
    for (let i = 0; i < 9; i++) tr.append(document.createElement('td'));
    const c = tr.children;
    c[0].textContent = (it.hash || '').slice(0, 12); c[0].className = 'mono';
    c[1].textContent = data.identifier;
    c[2].innerHTML = '<span class="plat">' + ICON[it.platform] + '<span>' + (it.platform === 'ios' ? 'iOS' : 'Android') + '</span></span>';
    c[3].innerHTML = '<span class="target">' + ICON.cube + '<span>' + it.binary + '</span></span>';
    c[4].append(flag(it, 'enabled', 'Enabled'));
    c[5].append(flag(it, 'mandatory', 'Force Update'));
    c[6].innerHTML = 'v' + it.bundle + '<span class="tagsm">' + it.version + '</span>' + (pending.has(it.platform + it.binary + it.version) ? '<span class="saving" title="Đang lưu lên GitHub"></span>' : '');
    const r = document.createElement('button'); r.className = 'rollout'; r.textContent = it.rollout + '%'; r.title = 'Bấm để đổi tỉ lệ phát (0-100)';
    r.onclick = () => { const v = prompt('Tỉ lệ phát (0-100) cho v' + it.bundle + ' (' + it.platform + '):', it.rollout); if (v !== null) change(it, {rollout: Number(v)}); };
    c[7].append(r);
    c[8].textContent = fmtDate(it.createdAt); c[8].className = 'mono';
    tbody.append(tr);
  }
  table.append(tbody); body.replaceChildren(table);
}

const pending = new Set();
// Bấm là đổi ngay trên màn hình, việc ghi lên GitHub chạy nền (vài giây); lỗi thì hoàn tác và báo.
async function change(it, patch) {
  const before = {};
  for (const k of Object.keys(patch)) before[k] = it[k];
  Object.assign(it, patch);
  const key = it.platform + it.binary + it.version;
  pending.add(key);
  render();
  try {
    const res = await fetch('/api/update', {
      method: 'POST', headers: {'Content-Type': 'application/json', 'X-OTA-Console': '1'},
      body: JSON.stringify({platform: it.platform, binary: it.binary, version: it.version, ...patch}),
    });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error || res.status);
    toast('Đã lưu v' + it.bundle + ' (' + it.platform + ')');
  } catch (e) {
    Object.assign(it, before);
    toast('Lỗi, đã hoàn tác: ' + e.message, true);
  } finally {
    pending.delete(key);
    render();
  }
}

$('fPlatform').onchange = render; $('fBinary').onchange = render; $('reload').onclick = () => load(false);
load();
</script>
</body>
</html>`;
