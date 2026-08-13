/* ============================================================
   باشگاه من — سرور همگام‌سازی + لایسنس + حساب‌ها (بدون وابستگی)
   اجرا:  node server.js
   متغیرها:
     PORT=3000          پورت
     DATA_DIR=./data    محل داده‌ها
     ADMIN_KEY=xxx      کلید ساخت کد فعال‌سازی (پیش‌فرض: change-me-123)
   ============================================================ */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const ADMIN_KEY = process.env.ADMIN_KEY || 'change-me-123';

const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const hmac = (key, msg) => crypto.createHmac('sha256', key).update(msg).digest('hex');
const rand = (len, chars) => {
  let out = '';
  const bytes = crypto.randomBytes(len);
  for (let i = 0; i < len; i++) out += chars[bytes[i] % chars.length];
  return out;
};
const CLUB_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const SECRET_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';

function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function fa(n){const f=['۰','۱','۲','۳','۴','۵','۶','۷','۸','۹'];return String(n).replace(/[0-9]/g,d=>f[d]);}

/* ---- کد فعال‌سازی ---- */
function makeCode(clubId, days) {
  const h = hmac(ADMIN_KEY, clubId + '|pro|' + days).slice(0, 8).toUpperCase();
  return 'PRO-' + days + '-' + h.slice(0, 4) + h.slice(4);
}
function verifyCode(clubId, code) {
  const m = String(code || '').trim().toUpperCase().match(/^PRO-(\d{1,4})-([A-F0-9]{8})$/);
  if (!m) return null;
  const days = parseInt(m[1], 10);
  const h = hmac(ADMIN_KEY, clubId + '|pro|' + days).slice(0, 8).toUpperCase();
  if (h !== m[2]) return null;
  return days; /* 0 = مادام‌العمر */
}

/* ---- دستگاه‌ها (اثر انگشت) ---- */
const FP_KEYS = ['screen', 'tz', 'lang', 'cores', 'platform', 'gl', 'canvas'];
function fpSim(a, b) {
  let m = 0, n = 0;
  for (const k of FP_KEYS) {
    if (a[k] != null || b[k] != null) {
      n++;
      if (String(a[k]) === String(b[k])) m++;
    }
  }
  return n ? m / n : 0;
}
function trackDevice(club, fp) {
  if (!fp || typeof fp !== 'object') return;
  club.devices = club.devices || [];
  let best = null, bs = 0;
  for (const d of club.devices) {
    const s = fpSim(d.fp, fp);
    if (s > bs) { bs = s; best = d; }
  }
  if (best && bs >= 0.6) { best.fp = fp; best.lastSeen = Date.now(); }
  else club.devices.push({ fp, lastSeen: Date.now() });
}
function devSummary(club) {
  const pro = club.license && club.license.plan === 'pro' && (!club.license.expiresAt || club.license.expiresAt > Date.now());
  const limit = pro ? 6 : 2;
  const count = (club.devices || []).length;
  return { count, limit, over: count > limit };
}

function loadClub(id) {
  try {
    return JSON.parse(fs.readFileSync(path.join(DATA_DIR, id + '.json'), 'utf8'));
  } catch (e) { return null; }
}
function saveClub(id, club) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = path.join(DATA_DIR, id + '.tmp');
  fs.writeFileSync(tmp, JSON.stringify(club));
  fs.renameSync(tmp, path.join(DATA_DIR, id + '.json'));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let b = '';
    req.on('data', c => { b += c; if (b.length > 8e6) req.destroy(); });
    req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
};
function json(res, code, obj) {
  res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, CORS));
  res.end(JSON.stringify(obj));
}
function html(res, code, body) {
  res.writeHead(code, Object.assign({ 'Content-Type': 'text/html; charset=utf-8' }, CORS));
  res.end(body);
}

/* ---------- صفحات ---------- */
function statusPage() {
  const files = fs.existsSync(DATA_DIR) ? fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.json')) : [];
  return `<!doctype html><html dir="rtl" lang="fa"><head><meta charset="utf-8"><title>سرور باشگاه من</title>
  <style>body{font-family:Tahoma;background:#0F0B14;color:#F5F3F7;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}
  .card{background:#1A1420;border:1px solid rgba(255,255,255,.08);border-radius:22px;padding:34px;text-align:center;max-width:420px}
  h1{font-size:20px;color:#A855F7} p{font-size:13px;color:#9B8FA8;line-height:2} b{color:#F5F3F7}</style></head>
  <body><div class="card"><h1>🏋️ سرور «باشگاه من» روشن است</h1>
  <p>این سرور نقش همگام‌سازی، لایسنس و حساب‌ها را دارد.<br/>اتصال برنامه‌ها از طریق کد باشگاه انجام می‌شود.<br/><br/>
  باشگاه‌های ثبت‌شده: <b>${fa(files.length)}</b><br/>آخرین بازدید: <b>${new Date().toLocaleTimeString('fa-IR')}</b></p></div></body></html>`;
}

function sharePage(clubId, athId, club) {
  const aRec = club.doc['athlete:' + athId];
  const planRec = club.doc['plan:' + athId];
  const gymRec = club.doc['gymSettings'];
  const a = aRec.v, plan = planRec ? planRec.v : { workout: [], nutrition: [] };
  const gym = gymRec ? gymRec.v : {};
  const rows = (arr, cols) => arr.length
    ? arr.map((it, i) => `<tr>${cols(it, i).map(c => `<td>${c}</td>`).join('')}</tr>`).join('')
    : `<tr><td colspan="5">ثبت نشده</td></tr>`;
  const table = (headers, arr, cols) => `<table><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows(arr, cols)}</tbody></table>`;
  const page = `<!doctype html><html dir="rtl" lang="fa"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>برنامه ${esc(a.name)}</title>
  <style>
    *{box-sizing:border-box}body{font-family:Tahoma,Arial,sans-serif;background:#f4f1f8;color:#1A1420;margin:0;padding:16px}
    .wrap{max-width:640px;margin:0 auto;background:#fff;border:1px solid #ddd;border-radius:16px;padding:22px}
    h1{font-size:19px;margin:4px 0;text-align:center}
    .sub{text-align:center;color:#777;font-size:12px;margin-bottom:14px}
    .meta{display:grid;grid-template-columns:1fr 1fr;border:1px solid #bbb;margin-bottom:14px;font-size:12px}
    .meta div{padding:7px;border:1px solid #ccc}
    h3{background:#eee;border:1px solid #999;padding:7px 10px;font-size:13px;margin:16px 0 6px}
    table{width:100%;border-collapse:collapse;font-size:12px}
    th,td{border:1px solid #888;padding:6px;text-align:center}
    th{background:#eee}
    .btns{display:flex;gap:8px;margin-top:16px}
    button{flex:1;padding:12px;border:none;border-radius:12px;font-family:inherit;font-size:13px;font-weight:700;cursor:pointer}
    .print{background:linear-gradient(135deg,#A855F7,#EC4899);color:#fff}
    .doc{background:#eee;color:#222}
    @media print{.btns{display:none}body{background:#fff;padding:0}.wrap{border:0;padding:0}}
    @page{size:A4;margin:10mm}
  </style></head><body><div class="wrap">
    <h1>${esc(gym.gymName || 'باشگاه من')}</h1>
    <div class="sub">${esc(gym.slogan || 'برنامه ورزشی و تغذیه')} · مربی: ${esc(gym.coachName || '—')}</div>
    <div class="meta"><div><b>ورزشکار:</b> ${esc(a.name)}</div><div><b>هدف:</b> ${esc(a.goal || '—')}</div>
    <div><b>قد:</b> ${a.height ? fa(a.height) + ' سانتی‌متر' : '—'}</div><div><b>وزن:</b> ${a.weight ? fa(a.weight) + ' کیلوگرم' : '—'}</div></div>
    <h3>برنامه تمرینی</h3>
    ${table(['ردیف', 'حرکت', 'ست', 'تکرار', 'توضیحات'], plan.workout, (w, i) => [fa(i + 1), esc(w.name), fa(w.sets), fa(w.reps), esc(w.notes || '—')])}
    <h3>برنامه غذایی</h3>
    ${table(['ردیف', 'وعده', 'ماده غذایی', 'مقدار', 'واحد'], plan.nutrition, (n, i) => [fa(i + 1), esc(n.meal || '—'), esc(n.name), fa(n.amount), esc(n.unit || '')])}
    ${a.notes ? `<p style="font-size:11px;color:#666;border-top:1px dashed #aaa;padding-top:8px">📝 ${esc(a.notes)}</p>` : ''}
    <div class="btns">
      <button class="print" onclick="window.print()">🖨 چاپ برنامه</button>
      <button class="doc" onclick="downloadDoc()">⬇️ دانلود Word</button>
    </div>
  </div>
  <script>
    function downloadDoc(){
      var wrap = document.querySelector('.wrap').cloneNode(true);
      var btns = wrap.querySelector('.btns'); if (btns) btns.remove();
      var html = '<html dir="rtl"><head><meta charset="utf-8"><style>body{font-family:Tahoma}table{width:100%;border-collapse:collapse}th,td{border:1px solid #555;padding:6px;text-align:center}th{background:#eee}</style></head><body>' + wrap.innerHTML + '</body></html>';
      var blob = new Blob(['\ufeff', html], {type:'application/msword'});
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'برنامه-${esc(a.name)}.doc';
      a.click();
    }
  <\/script>
  </body></html>`;
  return page;
}

/* ---------- صفحه ادمین ---------- */
function adminPage() {
  const files = fs.existsSync(DATA_DIR) ? fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.json')) : [];
  let rows = '';
  files.forEach(f => {
    const id = f.replace('.json', '');
    try {
      const club = JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'));
      const lic = club.license || null;
      const athleteCount = Object.keys(club.doc || {}).filter(k => k.startsWith('athlete:')).length;
      rows += `<tr><td class="mono">${esc(id)}</td><td>${lic ? '✅ حرفه‌ای' : 'رایگان'}</td>
        <td>${lic && lic.expiresAt ? new Date(lic.expiresAt).toLocaleDateString('fa-IR') : (lic ? 'مادام‌العمر' : '—')}</td>
        <td>${fa(athleteCount)}</td><td>${fa((club.devices || []).length)}</td>
        <td>${new Date(club.createdAt || 0).toLocaleDateString('fa-IR')}</td></tr>`;
    } catch (e) {}
  });
  return `<!doctype html><html dir="rtl" lang="fa"><head><meta charset="utf-8"><title>ادمین — سرور باشگاه من</title>
  <style>body{font-family:Tahoma;background:#0F0B14;color:#F5F3F7;margin:0;padding:24px}
  h1{font-size:18px;color:#A855F7}.card{background:#1A1420;border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:18px;margin-bottom:16px;max-width:760px}
  table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #333;padding:7px;text-align:center}
  th{background:#221B2B}.mono{font-family:monospace;direction:ltr}
  input,select{width:100%;padding:9px;border-radius:10px;border:1px solid #333;background:#221B2B;color:#F5F3F7;font-size:13px;margin-bottom:8px}
  button{background:linear-gradient(135deg,#A855F7,#EC4899);color:#fff;border:none;padding:10px 18px;border-radius:10px;font-weight:700;cursor:pointer}
  .code{font-size:16px;font-weight:800;color:#2DD4BF;direction:ltr;text-align:center;padding:10px;background:#221B2B;border-radius:10px;margin-top:8px}
  label{font-size:11px;color:#9B8FA8;display:block;margin:8px 0 4px}
  .row{display:flex;gap:8px}.row>div{flex:1}</style></head><body>
  <h1>🔐 ادمین سرور «باشگاه من»</h1>
  <div class="card"><h3 style="margin:0 0 10px">ساخت کد فعال‌سازی</h3>
    <div class="row"><div><label>کد باشگاه</label><input id="cClub" class="mono" placeholder="ABC123"/></div>
    <div><label>مدت اعتبار</label><select id="cDays"><option value="30">۳۰ روز</option><option value="90">۹۰ روز</option><option value="180">۱۸۰ روز</option><option value="365">۳۶۵ روز</option><option value="0">مادام‌العمر</option></select></div></div>
    <button onclick="gen()">ساخت کد</button>
    <div class="code" id="out"></div>
  </div>
  <div class="card"><h3 style="margin:0 0 10px">باشگاه‌ها (${fa(files.length)})</h3>
  <table><thead><tr><th>کد باشگاه</th><th>اشتراک</th><th>اعتبار</th><th>ورزشکار</th><th>دستگاه</th><th>ساخته‌شده</th></tr></thead><tbody>${rows || '<tr><td colspan="6">هیچ باشگاهی نیست</td></tr>'}</tbody></table></div>
  <script>
    async function gen(){
      const club = document.getElementById('cClub').value.trim().toUpperCase();
      const days = document.getElementById('cDays').value;
      if(!club){ alert('کد باشگاه را وارد کن'); return; }
      const r = await fetch('/api/admin/code?clubId=' + club + '&days=' + days + '&key=' + encodeURIComponent('${esc(ADMIN_KEY)}'));
      const d = await r.json();
      document.getElementById('out').textContent = d.code || d.error || 'خطا';
    }
  <\/script></body></html>`;
}

/* ---------- سرور ---------- */
const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); res.end(); return; }
  const url = new URL(req.url, 'http://localhost');

  try {
    /* GET / — وضعیت */
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) {
      return html(res, 200, statusPage());
    }

    /* GET /admin — پنل ادمین */
    if (req.method === 'GET' && url.pathname === '/admin') {
      if (url.searchParams.get('key') !== ADMIN_KEY) return html(res, 401, '<h1>دسترسی غیرمجاز — ?key=ADMIN_KEY لازم است</h1>');
      return html(res, 200, adminPage());
    }

    /* GET /api/admin/code — ساخت کد فعال‌سازی */
    if (req.method === 'GET' && url.pathname === '/api/admin/code') {
      if (url.searchParams.get('key') !== ADMIN_KEY) return json(res, 401, { error: 'کلید نامعتبر' });
      const clubId = (url.searchParams.get('clubId') || '').trim().toUpperCase();
      const days = parseInt(url.searchParams.get('days') || '365', 10);
      if (!clubId) return json(res, 400, { error: 'کد باشگاه لازم است' });
      return json(res, 200, { code: makeCode(clubId, days) });
    }

    /* GET /share/:clubId/:athId?t=token */
    if (req.method === 'GET' && url.pathname.startsWith('/share/')) {
      const parts = url.pathname.split('/').filter(Boolean);
      const clubId = parts[1], athId = parts[2];
      const club = loadClub(clubId);
      if (!club) return html(res, 404, '<h1>باشگاه پیدا نشد</h1>');
      if (sha(club.secret + athId) !== (url.searchParams.get('t') || '')) {
        return html(res, 401, '<h1>لینک نامعتبر است</h1>');
      }
      if (!club.doc['athlete:' + athId]) return html(res, 404, '<h1>ورزشکار پیدا نشد</h1>');
      return html(res, 200, sharePage(clubId, athId, club));
    }

    const body = await readBody(req);

    /* POST /api/club/create */
    if (req.method === 'POST' && url.pathname === '/api/club/create') {
      let clubId = rand(6, CLUB_CHARS), secret = rand(24, SECRET_CHARS);
      while (loadClub(clubId)) clubId = rand(6, CLUB_CHARS);
      saveClub(clubId, { secret, secretHash: sha(secret), doc: {}, license: null, devices: [], createdAt: Date.now() });
      return json(res, 200, { clubId, secret });
    }

    /* POST /api/sync */
    if (req.method === 'POST' && url.pathname === '/api/sync') {
      const { clubId, secret, pushes = [], since = 0, athleteId = null, fp = null } = body;
      if (!clubId || !secret) return json(res, 400, { error: 'پارامتر ناقص' });
      const club = loadClub(clubId);
      if (!club || sha(secret) !== club.secretHash) return json(res, 401, { error: 'کد اتصال نامعتبر است' });
      pushes.forEach(p => {
        if (!p || !p.id || typeof p.t !== 'number') return;
        const old = club.doc[p.id];
        if (!old || p.t >= old.t) club.doc[p.id] = { t: p.t, v: p.v }; /* LWW */
      });
      trackDevice(club, fp);
      const pulls = Object.entries(club.doc)
        .filter(([id, r]) => r.t > since)
        .filter(([id]) => !athleteId || id === 'gymSettings' || id === 'coachAccount' || id === 'staffList' || id.endsWith(':' + athleteId))
        .map(([id, r]) => ({ id, t: r.t, v: r.v }));
      saveClub(clubId, club);
      return json(res, 200, { pulls, serverTime: Date.now(), license: club.license || null, devices: devSummary(club) });
    }

    /* POST /api/activate — فعال‌سازی لایسنس */
    if (req.method === 'POST' && url.pathname === '/api/activate') {
      const { clubId, secret, code, fp } = body;
      if (!clubId || !secret || !code) return json(res, 400, { error: 'پارامتر ناقص' });
      const club = loadClub(clubId);
      if (!club || sha(secret) !== club.secretHash) return json(res, 401, { error: 'کد اتصال نامعتبر است' });
      const days = verifyCode(clubId, code);
      if (days === null) return json(res, 400, { error: 'کد فعال‌سازی نامعتبر است' });
      const now = Date.now();
      club.license = { plan: 'pro', activatedAt: now, expiresAt: days ? now + days * 864e5 : null, code };
      trackDevice(club, fp);
      saveClub(clubId, club);
      return json(res, 200, { license: club.license, devices: devSummary(club) });
    }

    /* POST /api/login — ورود از دستگاه جدید */
    if (req.method === 'POST' && url.pathname === '/api/login') {
      const { clubId, username, passHash, fp } = body;
      if (!clubId || !username || !passHash) return json(res, 400, { error: 'پارامتر ناقص' });
      const club = loadClub(clubId);
      if (!club) return json(res, 404, { error: 'باشگاه پیدا نشد — کد باشگاه را چک کن' });
      const coach = club.doc['coachAccount'] ? club.doc['coachAccount'].v : null;
      const staff = (club.doc['staffList'] && club.doc['staffList'].v) || [];
      if (coach && coach.username === String(username).toLowerCase() && coach.passHash === passHash) {
        trackDevice(club, fp);
        saveClub(clubId, club);
        return json(res, 200, { secret: club.secret, role: 'coach', name: coach.name || 'مربی', license: club.license || null, serverTime: Date.now(), devices: devSummary(club) });
      }
      const st = staff.find(s => s.username === String(username).toLowerCase() && s.passHash === passHash && s.active !== false);
      if (st) {
        trackDevice(club, fp);
        saveClub(clubId, club);
        return json(res, 200, { secret: club.secret, role: 'staff', staffId: st.id, name: st.name, license: club.license || null, serverTime: Date.now(), devices: devSummary(club) });
      }
      return json(res, 401, { error: 'نام کاربری یا رمز اشتباه است' });
    }

    /* POST /api/join */
    if (req.method === 'POST' && url.pathname === '/api/join') {
      const { clubId, secret, nationalCode } = body;
      if (!clubId || !secret || !nationalCode) return json(res, 400, { error: 'پارامتر ناقص' });
      const club = loadClub(clubId);
      if (!club || sha(secret) !== club.secretHash) return json(res, 401, { error: 'کد اتصال نامعتبر است' });
      const nc = String(nationalCode).trim();
      let found = null;
      Object.keys(club.doc).forEach(id => {
        if (id.startsWith('athlete:') && String(club.doc[id].v.nationalCode || '') === nc) {
          found = id.split(':')[1];
        }
      });
      if (!found) return json(res, 404, { error: 'ورزشکاری با این کد ملی پیدا نشد — از مربی بخواه کد ملی را در پروفایل ثبت کند' });
      const get = k => { const r = club.doc[k + ':' + found]; return r ? r.v : undefined; };
      return json(res, 200, {
        athlete: get('athlete'), plan: get('plan'), weight: get('weight'),
        meas: get('meas'), photos: get('photos'), habits: get('habits'), snotes: get('snotes'),
        gymSettings: club.doc['gymSettings'] ? club.doc['gymSettings'].v : undefined,
        serverTime: Date.now()
      });
    }

    json(res, 404, { error: 'مسیر پیدا نشد' });
  } catch (e) {
    json(res, 500, { error: 'خطای سرور: ' + e.message });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('🏋️  سرور «باشگاه من» روی پورت ' + PORT + ' روشن شد');
  console.log('   داده‌ها در: ' + DATA_DIR);
  if (ADMIN_KEY === 'change-me-123') console.log('   ⚠️  ADMIN_KEY پیش‌فرض است — آن را عوض کن!');
});
