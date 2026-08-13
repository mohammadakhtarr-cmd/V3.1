#!/usr/bin/env node
/* ============================================================
   باشگاه من — ابزار ادمین (ساخت کد فعال‌سازی و مشاهده باشگاه‌ها)
   استفاده:
     node admin-tools.js gen-code <کد_باشگاه> [روز]   مثلاً: node admin-tools.js gen-code ABC123 365
     node admin-tools.js list                        لیست باشگاه‌ها
     node admin-tools.js show <کد_باشگاه>            جزئیات یک باشگاه
   متغیرها: ADMIN_KEY (الزامی — باید با سرور یکی باشد)، DATA_DIR (پیش‌فرض ./data)
   ============================================================ */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ADMIN_KEY = process.env.ADMIN_KEY || 'change-me-123';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const hmac = (key, msg) => crypto.createHmac('sha256', key).update(msg).digest('hex');

function makeCode(clubId, days) {
  const h = hmac(ADMIN_KEY, clubId + '|pro|' + days).slice(0, 8).toUpperCase();
  return 'PRO-' + days + '-' + h.slice(0, 4) + h.slice(4);
}
function fa(n){const f=['۰','۱','۲','۳','۴','۵','۶','۷','۸','۹'];return String(n).replace(/[0-9]/g,d=>f[d]);}

function loadClub(id) {
  try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR, id + '.json'), 'utf8')); }
  catch (e) { return null; }
}

const cmd = process.argv[2];
if (!cmd) {
  console.log('استفاده:');
  console.log('  node admin-tools.js gen-code <کد_باشگاه> [روز]');
  console.log('  node admin-tools.js list');
  console.log('  node admin-tools.js show <کد_باشگاه>');
  process.exit(0);
}

if (cmd === 'gen-code') {
  const clubId = String(process.argv[3] || '').trim().toUpperCase();
  const days = parseInt(process.argv[4] || '365', 10);
  if (!clubId) { console.log('کد باشگاه را وارد کن: node admin-tools.js gen-code ABC123 365'); process.exit(1); }
  if (isNaN(days)) { console.log('تعداد روز نامعتبر است'); process.exit(1); }
  console.log('کد فعال‌سازی برای ' + clubId + ' (' + (days ? fa(days) + ' روز' : 'مادام‌العمر') + '):');
  console.log('');
  console.log('   ' + makeCode(clubId, days));
  console.log('');
} else if (cmd === 'list') {
  if (!fs.existsSync(DATA_DIR)) { console.log('هیچ داده‌ای نیست.'); process.exit(0); }
  const files = fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.json'));
  console.log('باشگاه‌ها (' + fa(files.length) + '):');
  files.forEach(f => {
    const id = f.replace('.json', '');
    try {
      const club = JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'));
      const lic = club.license || null;
      const athletes = Object.keys(club.doc || {}).filter(k => k.startsWith('athlete:')).length;
      const licTxt = lic ? (lic.expiresAt ? 'حرفه‌ای تا ' + new Date(lic.expiresAt).toLocaleDateString('fa-IR') : 'حرفه‌ای (مادام‌العمر)') : 'رایگان';
      console.log(`  ${id}  |  ${licTxt}  |  ورزشکار: ${fa(athletes)}  |  دستگاه: ${fa((club.devices || []).length)}  |  ساخته‌شده: ${new Date(club.createdAt || 0).toLocaleDateString('fa-IR')}`);
    } catch (e) { console.log('  ' + id + ' (خطا در خواندن)'); }
  });
} else if (cmd === 'show') {
  const id = String(process.argv[3] || '').trim().toUpperCase();
  const club = loadClub(id);
  if (!club) { console.log('باشگاه پیدا نشد: ' + id); process.exit(1); }
  console.log('کد باشگاه: ' + id);
  console.log('اشتراک: ' + (club.license ? JSON.stringify(club.license, null, 2) : 'رایگان'));
  console.log('دستگاه‌ها: ' + (club.devices || []).length);
  (club.devices || []).forEach((d, i) => console.log(`  ${i + 1}. آخرین بازدید: ${new Date(d.lastSeen || 0).toLocaleString('fa-IR')}`));
  const athletes = Object.keys(club.doc || {}).filter(k => k.startsWith('athlete:'));
  console.log('ورزشکاران (' + fa(athletes.length) + '):');
  athletes.forEach(k => {
    const a = club.doc[k].v;
    console.log('  - ' + (a.name || '؟') + (a.phone ? ' (' + a.phone + ')' : ''));
  });
} else {
  console.log('دستور ناشناخته: ' + cmd);
}
