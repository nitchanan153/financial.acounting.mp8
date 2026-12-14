'use strict';
/* ================= utilities ================= */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const r2 = n => Math.round((+n || 0) * 100) / 100;
const r4 = n => Math.round((+n || 0) * 10000) / 10000;
const fmt = n => r2(n).toLocaleString('th-TH', { maximumFractionDigits: 2 });
const money = n => (+n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const en = n => r2(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const baht = n => '฿' + fmt(n);
const short = n => { n = +n || 0; const a = Math.abs(n); if (a >= 1e6) return '฿' + r2(n / 1e6) + 'M'; if (a >= 1e3) return '฿' + Math.round(n / 1e3) + 'k'; return '฿' + Math.round(n); };
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => isoOf(new Date());
const toDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d || 1); };
const thDate = iso => iso ? toDate(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' }) : '–';
const thMonth = ym => toDate(ym + '-01').toLocaleDateString('th-TH', { month: 'short', year: '2-digit' });
const thMonthLong = ym => toDate(ym + '-01').toLocaleDateString('th-TH', { month: 'long', year: 'numeric' });
const enDate = iso => iso ? toDate(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '–';
const enDay = iso => toDate(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const enMonth = ym => toDate(ym + '-01').toLocaleDateString('en-GB', { month: 'long' });
const enMonthYear = ym => toDate(ym + '-01').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const shiftMonth = (ym, n) => { const d = toDate(ym + '-01'); d.setMonth(d.getMonth() + n); return isoOf(d).slice(0, 7); };
const monthDays = ym => { const d = toDate(ym + '-01'); d.setMonth(d.getMonth() + 1); d.setDate(0); return d.getDate(); };
const uniq = a => [...new Set(a)];
const sum = (a, f = x => x) => a.reduce((s, x) => s + (+f(x) || 0), 0);
const hashStr = s => { let h = 5381; for (const c of s) h = ((h << 5) + h + c.codePointAt(0)) >>> 0; return h.toString(36); };
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '') || ('x' + hashStr(String(s)));
const timeHours = (a, b) => { const m = t => +t.slice(0, 2) * 60 + +t.slice(3, 5); return r2((m(b) - m(a)) / 60); };
const parseRange = s => { const m = String(s || '').match(/(\d{1,2})[:.](\d{2})\s*[-–]\s*(\d{1,2})[:.](\d{2})/); if (!m) return null; const a = `${pad(m[1])}:${m[2]}`, b = `${pad(m[3])}:${m[4]}`; return { start: a, end: b, hours: timeHours(a, b) }; };

function bahtText(amount) {
  const nums = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'], units = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน'];
  const readInt = n => { if (n === 0) return ''; let out = ''; if (n >= 1e6) { out += readInt(Math.floor(n / 1e6)) + 'ล้าน'; n %= 1e6; } const s = String(n); for (let i = 0; i < s.length; i++) { const d = +s[i], pos = s.length - i - 1; if (d === 0) continue; if (pos === 1 && d === 1) out += 'สิบ'; else if (pos === 1 && d === 2) out += 'ยี่สิบ'; else if (pos === 0 && d === 1 && (s.length > 1 || out !== '')) out += 'เอ็ด'; else out += nums[d] + units[pos]; } return out; };
  amount = r2(amount); const neg = amount < 0; amount = Math.abs(amount);
  const b = Math.floor(amount), st = Math.round((amount - b) * 100);
  let t = (b === 0 && st === 0) ? 'ศูนย์บาทถ้วน' : '';
  if (b > 0) t += readInt(b) + 'บาท'; if (st > 0) t += readInt(st) + 'สตางค์'; else if (b > 0) t += 'ถ้วน';
  return (neg ? 'ลบ' : '') + t;
}
function enWords(amount) {
  const ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const h = n => { let s = ''; if (n >= 100) { s += ones[Math.floor(n / 100)] + ' hundred'; n %= 100; if (n) s += ' '; } if (n >= 20) { s += tens[Math.floor(n / 10)]; if (n % 10) s += '-' + ones[n % 10]; } else if (n) s += ones[n]; return s; };
  const w = n => { if (n === 0) return 'zero'; const parts = []; for (const [v, l] of [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand'], [1, '']]) { if (n >= v) { parts.push(h(Math.floor(n / v)) + (l ? ' ' + l : '')); n %= v; } } return parts.join(' '); };
  amount = Math.abs(r2(amount)); const b = Math.floor(amount), st = Math.round((amount - b) * 100);
  const s = w(b) + ' baht' + (st ? ' and ' + w(st) + ' satang' : ' only');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* ================= state ================= */
const DEFAULT_SETTINGS = {
  schoolName: 'Morpheus Academy', address: '', taxId: '', phone: '', lineId: '',
  invoicePrefix: 'INV', receiptPrefix: 'RC', issueDay: 1, dueDay: 3, defaultAccountId: '',
  subjects: ['Maths', 'Biology', 'Chemistry', 'Economics', 'Physics'],
};
/* Exam board -> qualifications -> price per hour. `years` only drives the automatic pick
   for a student's class year; the admin can always choose another qualification per subject. */
const BOARDS = { UK: 'UK', US: 'US', UNI: 'University' };
const DEFAULT_PRICING = {
  UK: [
    { id: 'UK_PRE', name: 'Pre-IGCSE', years: ['Yr1', 'Yr2', 'Yr3', 'Yr4', 'Yr5', 'Yr6', 'Yr7', 'Yr8'], price: 1200 },
    { id: 'UK_IGCSE', name: 'IGCSE', years: ['Yr9', 'Yr10', 'Yr11'], price: 1300 },
    { id: 'UK_AL', name: 'AS / A-level', years: ['Yr12', 'Yr13'], price: 1500 },
  ],
  US: [
    { id: 'US_MY67', name: 'Middle Year (Grade 6–7)', years: ['G6', 'G7'], price: 1200 },
    { id: 'US_MY89', name: 'Middle Year (Grade 8–9)', years: ['G8', 'G9'], price: 1300 },
    { id: 'US_G10', name: 'Grade 10', years: ['G10'], price: 1300 },
    { id: 'US_IB', name: 'IB / A-level (Grade 11–12)', years: ['G11', 'G12'], price: 1500 },
  ],
  UNI: [
    { id: 'UNI', name: 'University', years: ['Uni'], price: 1800 },
  ],
};
const BOARD_YEARS = {
  UK: ['Yr1', 'Yr2', 'Yr3', 'Yr4', 'Yr5', 'Yr6', 'Yr7', 'Yr8', 'Yr9', 'Yr10', 'Yr11', 'Yr12', 'Yr13'],
  US: ['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8', 'G9', 'G10', 'G11', 'G12'],
  UNI: ['Uni'],
};
// usage/{YYYY-MM}: hours per course from the class planner's monthly summary (replaces class-based charging for that month)
const COLLS = ['teachers', 'accounts', 'students', 'courses', 'invoices', 'usage'];
const S = {
  settings: { ...DEFAULT_SETTINGS }, importIssues: null, plannerMap: null, pricingHistory: [],
  teachers: [], accounts: [], students: [], courses: [], invoices: [], usage: [],
  mode: 'connecting', loaded: new Set(), canWrite: true,
  ui: { month: null, invStatus: 'all', invQ: '', invLevel: 'all', clsTeacher: 'all', clsFilter: 'todo', payMonth: null, masterTab: 'school', stuQ: '' },
};
const BANKS = ['KBANK', 'SCB', 'BBL', 'KTB', 'TTB', 'KRUNGSRI', 'UOB', 'GSB', 'CIMB', 'LH', 'PromptPay', 'Cash', 'Other'];
const BANK_LABEL = { KBANK: 'K-Bank', SCB: 'SCB', BBL: 'Bangkok Bank', KTB: 'Krungthai', TTB: 'TTB', KRUNGSRI: 'Krungsri', UOB: 'UOB', GSB: 'GSB' };
// the banks a parent pays from, as the pickers show them (the stored value stays the code)
const BANK_TH = { KBANK: 'กสิกรไทย (KBank)', SCB: 'ไทยพาณิชย์ (SCB)', BBL: 'กรุงเทพ (BBL)', KTB: 'กรุงไทย (KTB)', TTB: 'ทีทีบี (TTB)', KRUNGSRI: 'กรุงศรี (Krungsri)', UOB: 'ยูโอบี (UOB)', GSB: 'ออมสิน (GSB)', CIMB: 'ซีไอเอ็มบี (CIMB)', LH: 'แลนด์ แอนด์ เฮ้าส์ (LH Bank)', PromptPay: 'พร้อมเพย์', Cash: 'เงินสด', Other: 'อื่นๆ' };
const bankOpts = cur => `<option value="">– ธนาคาร –</option>${uniq(BANKS.concat(cur ? [cur] : [])).map(b => opt(b, BANK_TH[b] || b, b === cur)).join('')}`;
// "K-Bank · Somchai 123-4-56789-0": the bank and the account a payment came from
const payFrom = p => [BANK_LABEL[p.fromBank] || p.fromBank || '', p.fromAccount || ''].filter(Boolean).join(' · ');
// a class's status, in the order the lists offer them; "other" carries its own words (statusText) and the hours typed
const CLASS_STATUS = {
  completed: { th: 'Completed', en: 'Completed', charge: true },
  added: { th: 'Added', en: 'Added', charge: true },
  moved: { th: 'Moved', en: 'Moved', charge: false },
  cancelled: { th: 'Cancelled', en: 'Cancelled', charge: false },
  late_cancel: { th: 'Late Cancelled', en: 'Late Cancelled', charge: true },
  tutor_cancel: { th: 'Cancelled by Tutor', en: 'Cancelled by Tutor', charge: false },
  other: { th: 'Other', en: 'Other', charge: true },
  scheduled: { th: 'Scheduled', en: 'Scheduled', charge: true },
};

/* ================= data layer ================= */
let DB = null;
const RAW = {}; // the last snapshot of each collection, as stored (move.js exports it)
// every saved document records who saved it and when, so a change nobody expected can be traced (shown as "แก้ล่าสุดโดย")
const STAMPED = new Set(['invoices', 'students', 'courses', 'teachers', 'accounts']);
// what was typed on a page form (pricing, school details) and not saved yet: kept in memory, so redrawing the page
// when other data arrives no longer wipes it (a save then used to write the old values back)
const FD = { pricing: null, school: null };
function stamp(coll, id, data, note) {
  if (!data || typeof data !== 'object' || !(STAMPED.has(coll) || (coll === 'settings' && id === 'main'))) return data;
  const out = { ...data, editedBy: (typeof ME !== 'undefined' && ME.id) || null, editedAt: new Date().toISOString() };
  if (note) out.editedNote = note; else delete out.editedNote;
  return out;
}
const whenText = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }); };
function editedLine(doc) { // "แก้ล่าสุดโดย … · 2 ธ.ค. 69 20:39"
  if (!doc || !doc.editedAt) return '';
  if (doc.editedBy) wantPeople([doc.editedBy]);
  return `แก้ล่าสุดโดย ${esc(doc.editedBy ? personName(doc.editedBy) : 'ไม่ทราบชื่อ')} · ${esc(whenText(doc.editedAt))}${doc.editedNote ? ' · ' + esc(doc.editedNote) : ''}`;
}
// someone else saved this document after it was opened here: the next save would replace their change
const changedSince = (doc, baseAt) => !!doc && (doc.editedAt || '') !== (baseAt || '') && doc.editedBy && doc.editedBy !== ME.id;
const conflictText = doc => `${doc.editedBy ? personName(doc.editedBy) : 'มีคน'} แก้ข้อมูลนี้เมื่อ ${whenText(doc.editedAt)} ระหว่างที่เปิดอยู่ กดบันทึกอีกครั้งเพื่อใช้ค่าของคุณแทน หรือปิดแล้วเปิดใหม่เพื่อดูค่าล่าสุด`;
const store = {
  async set(coll, id, data) {
    data = stamp(coll, id, data);
    if (DB) { try { await DB.collection(coll).doc(id).set(data); } catch (e) { handleWriteError(e); throw e; } }
    else {
      if (coll === 'settings') { if (id === 'main') S.settings = { ...DEFAULT_SETTINGS, ...data }; else if (id === 'importIssues') S.importIssues = data; else if (id === 'plannerMap') S.plannerMap = data; else if (id === 'pricingHistory') S.pricingHistory = data.items || []; }
      else { const arr = S[coll]; const i = arr.findIndex(x => x.id === id); let doc = { ...JSON.parse(JSON.stringify(data)), id }; if (NORM[coll]) doc = NORM[coll](doc); if (i >= 0) arr[i] = doc; else arr.push(doc); invalidate(); }
      scheduleRender();
    }
  },
  async del(coll, id) {
    if (DB) { try { await DB.collection(coll).doc(id).delete(); } catch (e) { handleWriteError(e); throw e; } }
    else { S[coll] = S[coll].filter(x => x.id !== id); invalidate(); scheduleRender(); }
  },
  newId(coll) { return DB ? DB.collection(coll).doc().id : 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); },
};
const WRITE_DENIED = ['invalid_argument', 'permission_denied', 'unauthenticated', 'forbidden', 'unauthorized'];
// why a save did not go through, in words the person can act on
function writeErrorText(e) {
  const c = e && e.code;
  if (!DB) return 'หน้านี้ไม่ได้เชื่อมฐานข้อมูล (ยังไม่ได้เข้าสู่ระบบ claude.ai หรือเปิดจากไฟล์ที่ดาวน์โหลดไว้) เปิดแอปจากลิงก์ claude.ai แล้วเข้าสู่ระบบด้วยบัญชีเจ้าของ';
  if (WRITE_DENIED.includes(c) && MP_CLOUD) return 'บัญชีนี้มีสิทธิ์ดูอย่างเดียว ให้เจ้าของเปลี่ยนเป็น "แก้ไขได้" ที่ ข้อมูลหลัก › ผู้ใช้งาน';
  if (WRITE_DENIED.includes(c)) return 'บัญชีที่เปิดอยู่มีสิทธิ์ดูอย่างเดียว (เช่น เปิดจากลิงก์สาธารณะด้วยบัญชีอื่น) เปิดด้วยบัญชีเจ้าของแอป หรือให้เจ้าของแชร์สิทธิ์แก้ไขให้บัญชีนี้';
  if (c === 'quota_exceeded') return 'พื้นที่ฐานข้อมูลเต็ม ลบข้อมูลเดือนเก่าที่ไม่ใช้ก่อน';
  if (c === 'resource_exhausted') return 'บันทึกถี่เกินไป รอสักครู่';
  if (c === 'revoked') return 'สิทธิ์เข้าฐานข้อมูลถูกยกเลิก เปิดหน้าใหม่';
  return `ฐานข้อมูลตอบกลับว่า ${c || (e && e.message) || 'ไม่ทราบสาเหตุ'} ลองอีกครั้ง`;
}
function handleWriteError(e) {
  if (e && WRITE_DENIED.includes(e.code)) { S.canWrite = false; toast('บันทึกไม่ได้: บัญชีนี้มีสิทธิ์ดูอย่างเดียว หรือข้อมูลไม่ถูกต้อง'); }
  else if (e && e.code === 'quota_exceeded') toast('พื้นที่ฐานข้อมูลเต็ม ลบรายการเก่าที่ไม่ใช้ก่อนแล้วลองใหม่');
  else if (e && e.code === 'resource_exhausted') toast('บันทึกถี่เกินไป รอสักครู่แล้วลองใหม่');
  else toast('บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง');
}
function normInv(i) { // fill defaults that the stored documents may leave out
  i.issueDate ||= i.month + '-01'; i.dueDate ||= i.month + '-03'; i.status ||= 'sent';
  i.sections ||= []; i.sections.forEach(x => { x.classes ||= []; x.carry = Math.round(+x.carry || 0) || 0; }); // carried balances are whole baht
  i.extras ||= []; i.payments ||= []; i.checks ||= {}; i.checkedBy ||= []; i.note ||= ''; return i;
}
const NORM = { invoices: normInv, courses: c => { c.adjustments ||= []; return c; } };
// drop the document's own id and UI-only `_` keys; nested ids (qualification ids in settings.pricing) stay
const clean = o => { const x = JSON.parse(JSON.stringify(o, (k, v) => (k.startsWith('_') ? undefined : v))); if (x && typeof x === 'object') delete x.id; return x; };

async function connect() {
  let db = null;
  try { db = window.claude && window.claude.use ? await window.claude.use('db') : null; } catch (e) { db = null; }
  if (!db) { S.mode = 'local'; render(); return; }
  DB = db;
  const timer = setTimeout(() => { if (S.mode === 'connecting') { S.mode = 'slow'; render(); } }, 10000);
  const done = name => { S.loaded.add(name); if (S.loaded.size >= COLLS.length + 1 && ['connecting', 'slow'].includes(S.mode)) { clearTimeout(timer); S.mode = 'db'; } scheduleRender(); };
  const onErr = () => e => { clearTimeout(timer); S.mode = e && e.code === 'revoked' ? 'local' : 'error'; scheduleRender(); };
  db.doc('settings/main').onSnapshot(snap => { S.settings = { ...DEFAULT_SETTINGS, ...(snap.exists ? snap.data() : {}) }; invalidate(); if (!snap.metadata.fromCache) done('settings'); else scheduleRender(); }, onErr());
  db.doc('settings/importIssues').onSnapshot(snap => { S.importIssues = snap.exists ? snap.data() : null; scheduleRender(); }, () => {});
  db.doc('settings/plannerMap').onSnapshot(snap => { S.plannerMap = snap.exists ? JSON.parse(JSON.stringify(snap.data())) : null; }, () => {});
  db.doc('settings/pricingHistory').onSnapshot(snap => { S.pricingHistory = snap.exists ? JSON.parse(JSON.stringify(snap.data().items || [])) : []; scheduleRender(); }, () => {});
  for (const c of COLLS) db.collection(c).onSnapshot(snap => { RAW[c] = snap; S[c] = snap.docs.map(d => { const o = { ...JSON.parse(JSON.stringify(d.data())), id: d.id }; return NORM[c] ? NORM[c](o) : o; }); invalidate(); if (!snap.metadata.fromCache) done(c); else scheduleRender(); }, onErr());
}

/* ================= domain ================= */
const byId = (coll, id) => S[coll].find(x => x.id === id);
const teacherById = id => byId('teachers', id), accountById = id => byId('accounts', id), studentById = id => byId('students', id), courseById = id => byId('courses', id);
const teachersSorted = () => [...S.teachers].sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name));
const tName = id => teacherById(id)?.name || id || '–';
const accLabel = a => a ? `${BANK_LABEL[a.bank] || a.bank} ${a.accountNo}${a.accountName ? ' · ' + a.accountName : ''}` : '–';
const accShort = a => a ? `${BANK_LABEL[a.bank] || a.bank} ···${String(a.accountNo).replace(/\D/g, '').slice(-4)}` : '–';
const yearNum = y => +(String(y).match(/\d+/) || [99])[0];
const yearsSorted = ys => uniq(ys).sort((a, b) => yearNum(a) - yearNum(b) || String(a).localeCompare(String(b)));
const stuLabel = s => s ? `${s.family ? s.family + ' ' : ''}${s.name}` : '–';
const yearEn = y => String(y || '').replace(/^Yr(\d+)$/, 'Yr $1').replace(/^G(\d+)$/, 'Grade $1');
// --- pricing: exam board + qualification ---
const pricing = () => { const p = S.settings.pricing; return p && typeof p === 'object' ? { ...DEFAULT_PRICING, ...p } : DEFAULT_PRICING; };
const allQuals = (p = pricing()) => Object.keys(BOARDS).flatMap(b => (p[b] || []).map(q => ({ ...q, board: b })));
const qualById = (id, p) => (id ? allQuals(p).find(q => q.id === id) : null) || null;
const boardOfYear = y => /^G\d/i.test(String(y)) ? 'US' : /^uni/i.test(String(y)) ? 'UNI' : 'UK';
const stuBoard = s => s && BOARDS[s.board] ? s.board : boardOfYear(s?.year || '');
// a student's level for the bills page, in its order: University, then UK Year 13 → Year 1, then US Grade 12 → Grade 1
function stuLevel(s) {
  if (!s) return { k: '?', rank: 999, label: 'ไม่ระบุชั้น', board: '' };
  const b = stuBoard(s), n = yearNum(s.year);
  if (b === 'UNI') return { k: 'UNI', rank: 0, label: 'University', short: 'University', board: 'UNI' };
  if (n === 99) return { k: `${b}:?`, rank: b === 'US' ? 299 : 199, label: `${b} · ไม่ระบุชั้น`, short: 'ไม่ระบุชั้น', board: b };
  return b === 'US' ? { k: `US:${n}`, rank: 200 + (50 - n), label: `US · Grade ${n}`, short: `Grade ${n}`, board: 'US' }
    : { k: `UK:${n}`, rank: 100 + (50 - n), label: `UK · Year ${n}`, short: `Year ${n}`, board: 'UK' };
}
function inferQualId(s, p = pricing()) {
  if (!s) return '';
  const qs = p[stuBoard(s)] || [];
  return (qs.find(q => (q.years || []).includes(s.year)) || (qs.length === 1 ? qs[0] : null))?.id || '';
}
// A course's price always comes from its qualification (ข้อมูลหลัก › ราคาค่าเรียน); there are no per-course prices.
// Older documents may lack qualId: those follow the qualification picked by the student's year.
const courseQualId = (c, p) => c.qualId !== undefined && c.qualId !== '' ? c.qualId : inferQualId(studentById(c.studentId), p);
const courseQual = (c, p) => qualById(courseQualId(c, p), p);
const wholeBaht = r => +r > 0 && Math.abs(+r - Math.round(+r)) < 0.005;
// The hourly price a class is worth: the price billed that month, unless that price was a package total divided by
// its hours (not whole baht, e.g. 14,150 / 9.5 = 1,489.47); then the qualification price.
// Whatever the parent paid above that stays as credit and comes off the next bill at the end.
function realRate(c, r) { if (wholeBaht(r)) return +r; const cr = courseRate(c); if (wholeBaht(cr)) return cr; return +r || cr; }
// the price of a course is the one in the latest timetable file that priced it (Price per hour); the Qualification
// table (ข้อมูลหลัก › ราคาค่าเรียน) is only for courses no file has priced yet
const fileRate = c => c && c.fileRate && +c.fileRate.rate > 0 ? +c.fileRate.rate : 0;
function courseRate(c, p) { const f = fileRate(c); if (f) return f; const q = courseQual(c, p); return q ? +q.price || 0 : 0; }
const noQualCourses = () => S.courses.filter(c => c.active !== false && !courseQual(c) && !fileRate(c));
// Draft bills always charge each course's current qualification price (sent bills keep the price they went out with).
// Brings the drafts in memory up to date and remembers which ones now differ from the database.
const DIRTY_DRAFTS = new Set();
// Bills made from the timetable file (billsfile.js) keep the file's price per hour and its credit from last month:
// the app does not re-price them, re-carry them, or count an older balance into them.
const fromTimetable = inv => !!inv && inv.src === 'timetable';
// the credit hours behind a section's carried-forward credit: the file's "Credit from previous month (hours)", or the
// amount at the section's price when that comes to whole quarter hours (0 = not hours; an outstanding balance is not)
function secCreditHours(sec) {
  const c = +sec.carry || 0, rate = +sec.rate || 0;
  if (c <= 0.5 || rate <= 0) return 0;
  if (+sec.creditHours > 0 && Math.abs(sec.creditHours * rate - c) < 1) return +sec.creditHours;
  const h = c / rate; return Math.abs(h * 4 - Math.round(h * 4)) < 0.01 ? Math.round(h * 4) / 4 : 0;
}
const invCreditHours = inv => r2(sum(inv.sections || [], secCreditHours));
let WIPING = false; // while bills are being cleared, nothing may write a draft back
function syncDraftRates() {
  if (!['db', 'local'].includes(S.mode) || WIPING) return; // prices are only known once settings and courses have loaded
  for (const inv of S.invoices) {
    if (inv.status !== 'draft' || fromTimetable(inv)) continue;
    let ch = false;
    for (const sec of inv.sections || []) {
      const c = courseById(sec.courseId), q = c && courseQual(c), price = c ? courseRate(c) : 0; if (!q || !price || sec.rateManual) continue; // a price typed on the bill stays
      if (Math.abs((+sec.rate || 0) - price) > 0.001 || (sec.qual !== undefined && sec.qual !== q.name)) { sec.rate = price; sec.qual = q.name; ch = true; }
      else if (sec.qual === undefined) sec.qual = q.name; // older drafts: the name is filled in, saved with the next change
    }
    if (ch) { if (inv.total !== undefined) inv.total = invTotal(inv); DIRTY_DRAFTS.add(inv.id); }
  }
  if (DIRTY_DRAFTS.size && S.canWrite && DB) schedulePersistDrafts();
}
let _persistT = null;
function schedulePersistDrafts() {
  clearTimeout(_persistT);
  _persistT = setTimeout(async () => {
    if (WIPING) return DIRTY_DRAFTS.clear();
    const ids = [...DIRTY_DRAFTS]; let n = 0;
    for (const id of ids) {
      if (ED && ED.kind === 'invoice' && ED.id === id) continue; // the open editor saves it
      const inv = S.invoices.find(i => i.id === id); DIRTY_DRAFTS.delete(id);
      if (!inv || inv.status !== 'draft') continue;
      let ok = false;
      for (let a = 0; a < 4 && !ok; a++) {
        try { await DB.collection('invoices').doc(id).set(stamp('invoices', id, clean(inv), 'ราคาตาม Qualification (อัตโนมัติ)')); ok = true; n++; }
        catch (e) {
          if (e && ['resource_exhausted', 'unavailable'].includes(e.code) && a < 3) { await new Promise(r => setTimeout(r, 2000 * (a + 1))); continue; }
          if (e && e.code === 'invalid_argument') S.canWrite = false; // view-only accounts: the drafts still show the right price
          DIRTY_DRAFTS.clear(); return;
        }
      }
      if (ids.length > 10) await new Promise(r => setTimeout(r, 250)); // pace large updates
    }
    if (n) toast(`อัปเดตราคาในบิลร่าง ${n} ใบ ตาม Qualification`, 4000);
  }, 1200);
}
const qualName = c => courseQual(c)?.name || '';
const secQual = sec => sec.qual !== undefined ? sec.qual : (courseById(sec.courseId) ? qualName(courseById(sec.courseId)) : '');
const coursesOf = sid => S.courses.filter(c => c.studentId === sid);
const secLabel = sec => `${sec.subject} · ${tName(sec.teacherId)}`;

// --- section money ---
const plannedClassHours = sec => sum((sec.classes || []).filter(c => c.planned), c => c.hours);
const hasV = v => v !== undefined && v !== null && v !== '';
const charges = c => (CLASS_STATUS[c.status] || CLASS_STATUS.completed).charge;
/* A month's bill charges every class booked for that month, whatever later happens to it (as the timetable's Hours
   booked does): a class cancelled in time is paid for now and comes back as next month's credit. Only a class moved
   to another day is not counted, the new day being booked in its place. */
const bookedClass = c => c.status !== 'moved';
// the booked hours that carry a date on the bill (its Planned Classes rows)
const bookedRowHours = sec => r2(sum((sec.classes || []).filter(bookedClass), c => +c.hours || 0));
// booked hours × price, with any row whose unit price or total price was typed on the bill
const secSub = sec => r2((+sec.plannedHours || 0) * (+sec.rate || 0) + sum((sec.classes || []).filter(c => hasV(c.rate) || hasV(c.amt)), c => {
  const on = bookedClass(c), r = hasV(c.rate) ? +c.rate : +sec.rate || 0, base = on ? (+c.hours || 0) * (+sec.rate || 0) : 0;
  return (hasV(c.amt) ? Math.abs(+c.amt) : on ? (+c.hours || 0) * r : 0) - base;
}));
const chargedHours = sec => {
  const cl = sec.classes || [];
  return sum(cl.filter(c => CLASS_STATUS[c.status]?.charge), c => c.hours) + Math.max(0, (+sec.plannedHours || 0) - plannedClassHours(sec));
};
const secCharged = sec => r2(chargedHours(sec) * (+sec.rate || 0));
const invSub = inv => sum(inv.sections || [], secSub);
const invCarry = inv => sum(inv.sections || [], s => s.carry);
const invExtras = inv => sum(inv.extras || [], e => e.amount);
const invTotal = inv => r2(invSub(inv) - invCarry(inv) + invExtras(inv));
const invPaid = inv => r2(sum(inv.payments || [], p => p.amount));
const invHours = inv => sum(inv.sections || [], s => s.plannedHours);
function payState(inv) {
  if (inv.status === 'draft') return 'draft';
  const due = invTotal(inv), paid = invPaid(inv);
  if (due <= 0.005 || paid >= due - 0.5) return 'paid';
  if (paid > 0) return 'partial';
  return inv.dueDate && inv.dueDate < todayISO() ? 'overdue' : 'sent';
}
const STATE_TH = { draft: 'ร่าง', sent: 'รอชำระ', overdue: 'เกินกำหนด', partial: 'จ่ายบางส่วน', paid: 'ชำระแล้ว' };
const statePill = st => `<span class="pill ${st === 'sent' ? 'unpaid' : st === 'partial' ? 'unpaid' : st}">${STATE_TH[st]}</span>`;
function secShare(inv, sec) { // share of invoice-level extras and payments that belongs to this section
  const subs = invSub(inv); const extraShare = subs ? invExtras(inv) * secSub(sec) / subs : invExtras(inv) / Math.max(1, (inv.sections || []).length);
  const due = secSub(sec) - (+sec.carry || 0) + extraShare, tot = invTotal(inv), paid = invPaid(inv);
  const paidShare = tot > 0.005 ? due * paid / tot : (subs ? paid * secSub(sec) / subs : 0);
  return { due, extraShare, paidShare };
}
function checkersFor(inv) { return ['admin', ...uniq((inv.sections || []).map(s => s.teacherId))]; }
// Who verified a bill: [{ id, at }] with the claude.ai account id of each person who pressed the check.
// Only ids are stored; names are looked up when drawing. `checks` holds the role ticks imported from the old sheet.
const checkedBy = inv => (inv.checkedBy || []).filter(c => c && c.id);
const legacyChecks = inv => { const c = inv.checks || {}; return checkersFor(inv).filter(k => c[k]); };
// The people who check each bill (ข้อมูลโรงเรียน › ผู้ตรวจบิล, "Mo, Oil" unless changed), then the admin marks it ready
// to send. inv.review = { mo: {at, by}, oil: {at, by} } · inv.ready = {at, by} · inv.reviewed: the one "ตรวจบิล" tick used
// until 7 Dec 2026, read as ready.
const DEFAULT_REVIEWERS = ['Mo', 'Oil'];
const reviewers = () => uniq((S.settings.reviewers && S.settings.reviewers.length ? S.settings.reviewers : DEFAULT_REVIEWERS).map(x => String(x).trim()).filter(Boolean))
  .map(name => ({ k: name.toLowerCase().replace(/[.\s/\\]+/g, '_'), name }));
const reviewOf = (inv, k) => (inv.review || {})[k] || null;
const allReviewed = inv => reviewers().every(r => reviewOf(inv, r.k));
const readyMark = inv => inv.ready || inv.reviewed || null;
function verified(inv) { if (checkedBy(inv).length) return true; const c = inv.checks || {}; return checkersFor(inv).every(k => c[k]); }

/* ================= signed-in person (claude.ai account) ================= */
const ME = { id: null, name: '', ready: false };
const PEOPLE = {};
let USER = null;
async function connectUser() {
  try { USER = window.claude && window.claude.use ? await window.claude.use('user') : null; } catch (e) { USER = null; }
  if (USER) { try { const me = await USER.me(); ME.id = me.id; ME.name = me.name || ''; if (me.id) PEOPLE[me.id] = { name: me.name, avatarUrl: me.avatarUrl, color: me.color }; } catch (e) { /* stays signed out */ } }
  ME.ready = true; scheduleRender();
}
function wantPeople(ids) { // called while drawing: resolve names in the background, redraw when something changed
  ids = uniq(ids.filter(Boolean)); if (!USER || !ids.length) return;
  USER.profiles(ids).then(ps => {
    let ch = false;
    for (const [id, p] of Object.entries(ps || {})) { const o = PEOPLE[id]; if (!o || o.name !== p.name || o.avatarUrl !== p.avatarUrl) { PEOPLE[id] = { name: p.name, avatarUrl: p.avatarUrl, color: p.color }; ch = true; } }
    if (ch) scheduleRender();
  }).catch(() => {});
}
const personName = id => (PEOPLE[id] && PEOPLE[id].name) || (id && id === ME.id ? (ME.name || 'ฉัน') : 'ผู้ใช้');
async function toggleCheck(invId) {
  if (!ME.id) return toast(`ต้องเข้าสู่ระบบ${MP_CLOUD ? '' : ' claude.ai'} ก่อน จึงจะเช็คและบันทึกชื่อได้`);
  const inv = S.invoices.find(i => i.id === invId); if (!inv) return;
  const d = JSON.parse(JSON.stringify(inv)), before = checkedBy(d), had = before.some(c => c.id === ME.id);
  d.checkedBy = had ? before.filter(c => c.id !== ME.id) : before.concat([{ id: ME.id, at: new Date().toISOString() }]);
  await saveWithRetry('invoices', invId, clean(d)); toast(had ? 'ยกเลิกการเช็คแล้ว' : 'เช็คแล้ว บันทึกชื่อคุณไว้ในบิลนี้');
}

// --- course wallet: (balance brought in + tuition paid) - classes charged = balance carried forward ---
let _ledger = null;
function invalidate() { _ledger = null; }
function ledgers() {
  if (_ledger) return _ledger;
  const per = {};
  for (const inv of S.invoices) {
    if (inv.status === 'draft') continue;
    for (const sec of inv.sections || []) (per[sec.courseId] ||= []).push({ inv, sec });
  }
  const use = {};
  for (const d of S.usage) for (const [cid, u] of Object.entries(d.rows || {})) (use[cid] ||= {})[d.month || d.id] = u;
  const out = {};
  for (const c of S.courses) {
    const rows = (per[c.id] || []).sort((a, b) => a.inv.month.localeCompare(b.inv.month));
    const adjM = {}; (c.adjustments || []).forEach(a => { adjM[a.month] = (adjM[a.month] || 0) + (+a.amount || 0); });
    const um = use[c.id] || {};
    const months = uniq(rows.map(r => r.inv.month).concat(Object.keys(adjM), Object.keys(um))).sort();
    let bal = 0; const list = [];
    for (const m of months) {
      const here = rows.filter(r => r.inv.month === m);
      // a bill from the timetable file brings its own credit from last month: that is this month's opening balance
      const tt = here.filter(r => fromTimetable(r.inv));
      const opening = tt.length ? Math.round(sum(tt, r => +r.sec.carry || 0)) : bal, adj = adjM[m] || 0;
      let paid = 0, charged = 0, chargedHrs = 0, extra = 0;
      const u = um[m] || null;
      for (const { inv, sec } of here) { const sh = secShare(inv, sec); paid += sh.paidShare; extra += sh.extraShare; if (!u) { charged += secCharged(sec); chargedHrs += chargedHours(sec); } }
      // with a class-planner summary, the month is charged on the hours on the timetable at the real hourly price (see realRate)
      const rate = u ? realRate(c, +(here.find(x => +x.sec.rate > 0)?.sec.rate) || courseRate(c)) : null;
      if (u) { chargedHrs = usageHours(u); charged = r2(chargedHrs * rate); }
      bal = Math.round(opening + adj + paid - extra - charged) || 0; // balances carry in whole baht (package prices give odd hourly rates)
      list.push({ month: m, opening, adj, paid: r2(paid - extra), charged, chargedHrs, closing: bal, items: here, usage: u, rate });
    }
    out[c.id] = list;
  }
  return (_ledger = out);
}
// Drafts whose carried balance no longer matches last month's closing (sent bills keep theirs on purpose)
const staleDrafts = month => S.invoices.filter(i => i.month === month && i.status === 'draft' && !fromTimetable(i) && (i.sections || []).some(x => Math.abs(balanceBefore(x.courseId, i.month) - (+x.carry || 0)) > 0.5));
async function refreshDraftCarries(month) {
  const list = staleDrafts(month); let n = 0;
  for (const inv of list) {
    const d = JSON.parse(JSON.stringify(inv));
    d.sections.forEach(x => { x.carry = balanceBefore(x.courseId, d.month); });
    await saveWithRetry('invoices', inv.id, clean(d)); n++;
  }
  toast(n ? `อัปเดตยอดยกมาในบิลร่าง ${n} ใบแล้ว` : 'ยอดยกมาในบิลร่างเป็นปัจจุบันแล้ว');
}
const usageHours = u => r4((+u.taught || 0) + (+u.late || 0) + (+u.pending || 0));
const usageDoc = month => S.usage.find(d => (d.month || d.id) === month) || null;
const usageOf = (courseId, month) => usageDoc(month)?.rows?.[courseId] || null;
function balanceBefore(courseId, month) { // closing balance of the latest month before `month`
  const l = (ledgers()[courseId] || []).filter(x => x.month < month);
  const adj = sum((courseById(courseId)?.adjustments || []).filter(a => a.month === month), a => a.amount);
  return r2((l.length ? l[l.length - 1].closing : 0) + adj);
}
function ledgerRow(courseId, month) { return (ledgers()[courseId] || []).find(x => x.month === month); }
function balanceNow(courseId) { const l = ledgers()[courseId] || []; return l.length ? l[l.length - 1].closing : 0; }

function nextNo(prefix, ym, existing) {
  const head = `${prefix}-${ym.slice(2, 4)}${ym.slice(5, 7)}-`; let max = 0;
  for (const n of existing) if (n && n.startsWith(head)) max = Math.max(max, +n.slice(head.length) || 0);
  return head + String(max + 1).padStart(3, '0');
}
const invMonths = () => uniq(S.invoices.map(i => i.month)).sort();
const nextBillingMonth = () => shiftMonth(todayISO().slice(0, 7), 1);
function defaultPayTo(sections) {
  const accs = uniq(sections.map(s => courseById(s.courseId)?.accountId || teacherById(s.teacherId)?.accountId).filter(Boolean));
  return accs.length === 1 ? accs[0] : (S.settings.defaultAccountId || accs[0] || '');
}

/* ================= render loop & router ================= */
let renderQueued = false;
function scheduleRender() { if (!renderQueued) { renderQueued = true; requestAnimationFrame(() => { renderQueued = false; render(); }); } }
const ROUTES = ['dashboard', 'invoices', 'classes', 'payments', 'master'];
const route = () => { const h = location.hash.replace('#', ''); return ROUTES.includes(h) ? h : 'dashboard'; };
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

/* Redraws keep where the person was. Drawing a page again builds new table boxes, which would start at the first row
   and the left edge (and the page could move), so each box that was scrolled gets its place back. Boxes are matched by
   id, else by their order on the page. */
const SCROLLERS = '.tbl-wrap,.ed-wrap,.seg';
function keepScroll(root, draw) {
  const boxes = () => (root ? [...root.querySelectorAll(SCROLLERS)] : []);
  const was = boxes().map((el, i) => ({ id: el.id, i, t: el.scrollTop, l: el.scrollLeft })).filter(x => x.t || x.l);
  const wx = scrollX, wy = scrollY;
  draw();
  if (was.length) { const now = boxes(); for (const x of was) { const el = x.id ? now.find(n => n.id === x.id) : now[x.i]; if (el) { el.scrollTop = x.t; el.scrollLeft = x.l; } } }
  if (scrollX !== wx || scrollY !== wy) window.scrollTo(wx, wy);
}

/* Wheel and trackpad move the page and its tables as one scroll. A main table scrolls inside its own box (so its header
   row can stay in view); left alone, the wheel would scroll that box while its lower rows are still below the screen,
   then stop with a bounce and move the whole page on the next swipe. Instead: going down, the page first brings the
   whole table on screen, then the table scrolls, then the page goes on; going up runs the same way back. Touch screens
   keep the browser's own scrolling. */
const WHEEL_GAP = 12;
let wheelAnim = null;
function wheelTopInset() { if (innerWidth > 860) return 0; const bar = $('.side'); return bar && getComputedStyle(bar).position === 'sticky' ? Math.max(0, bar.getBoundingClientRect().bottom) : 0; } // the top bar on narrow screens
function pageScrollBy(dy, smooth) { // smooth: a mouse wheel's click-sized steps glide instead of jumping
  const max = document.scrollingElement.scrollHeight - innerHeight;
  if (!smooth) { if (wheelAnim) { cancelAnimationFrame(wheelAnim.f); wheelAnim = null; } window.scrollTo(scrollX, Math.max(0, Math.min(max, scrollY + dy))); return; }
  const to = Math.max(0, Math.min(max, (wheelAnim ? wheelAnim.to : scrollY) + dy));
  if (wheelAnim) cancelAnimationFrame(wheelAnim.f);
  const a = wheelAnim = { from: scrollY, to, t0: performance.now() };
  const step = now => { const k = Math.min(1, (now - a.t0) / 140), e = 1 - Math.pow(1 - k, 3); window.scrollTo(scrollX, a.from + (a.to - a.from) * e); if (k < 1 && wheelAnim === a) a.f = requestAnimationFrame(step); else if (wheelAnim === a) wheelAnim = null; };
  a.f = requestAnimationFrame(step);
}
document.addEventListener('wheel', e => {
  if (e.defaultPrevented || e.ctrlKey || e.shiftKey) return;
  const wrap = e.target.closest && e.target.closest('#main .tbl-wrap'); if (!wrap) return;
  const px = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1, dy = e.deltaY * px, dx = e.deltaX * px;
  if (!dy || Math.abs(dx) > Math.abs(dy)) return; // sideways swipes stay with the table
  const pend = wheelAnim ? wheelAnim.to - scrollY : 0; // page distance a glide has still to go
  const r = wrap.getBoundingClientRect(), top = r.top - pend, bottom = r.bottom - pend;
  const head = wheelTopInset() + WHEEL_GAP, foot = innerHeight - WHEEL_GAP;
  const pageRoom = dy > 0 ? document.scrollingElement.scrollHeight - innerHeight - (scrollY + pend) : scrollY + pend;
  const boxRoom = dy > 0 ? wrap.scrollHeight - wrap.clientHeight - wrap.scrollTop : wrap.scrollTop;
  // how far the page moves before the table's whole box is on screen (never past the top of the table)
  const toView = dy > 0 ? Math.min(bottom - foot, top - head) : Math.min(head - top, foot - bottom);
  let left = Math.abs(dy), page = Math.min(left, Math.max(0, toView), pageRoom); left -= page;
  const box = Math.min(left, Math.max(0, boxRoom)); left -= box;
  page += Math.min(left, pageRoom - page);
  if (!page && box) return; // the table scrolls by itself, as smoothly as the browser does it
  e.preventDefault(); // at the very end nothing moves, so nothing bounces
  const sign = dy > 0 ? 1 : -1;
  if (box) wrap.scrollTop += sign * box;
  if (dx) wrap.scrollLeft += dx;
  if (!page) return;
  pageScrollBy(sign * page, e.deltaMode !== 0 || Math.abs(dy) >= 50);
}, { passive: false });
function toast(msg, ms = 3200) { document.querySelectorAll('.toast').forEach(t => t.remove()); const el = document.createElement('div'); el.className = 'toast'; el.textContent = msg; document.body.appendChild(el); setTimeout(() => el.remove(), ms); }
