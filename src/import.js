/* ================= Excel import: monthly payment ledgers ("Invoice MP <Mon>") =================
   Mirrors scripts/normalize2.py (ledger part). One row = one student's payment for that billing month. */
let IMP = null;
const MON3 = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
// Subject names from files: "Mathematics", "IGCSE Maths", "maths (extended)", "คณิต" all mean Maths; "A-Math", "Add Maths" mean
// Additional Mathematics. A name that means a subject the app already has takes the app's spelling, so file and app always match.
const SUBJ_ALIAS = [
  [/^(add(itional)?|a)[\s.-]*math/, 'addmaths', 'Additional Mathematics'],
  [/^further[\s.-]*math/, 'furthermaths', 'Further Mathematics'],
  [/^(math|คณิต)/, 'maths', 'Maths'],
  [/^(bio|ชีว)/, 'biology', 'Biology'],
  [/^(chem|เคมี)/, 'chemistry', 'Chemistry'],
  [/^(phy|ฟิสิก)/, 'physics', 'Physics'],
  [/^(econ|เศรษฐ)/, 'economics', 'Economics'],
  [/^((combined|co-ordinated|coordinated)\s*)?sci|^วิทย/, 'science', 'Science'],
  [/^(eng|อังกฤษ)/, 'english', 'English'],
  [/^(thai|ภาษาไทย|ไทย)/, 'thai', 'Thai'],
  [/^bus/, 'business', 'Business'],
  [/^(comp(uter)?[\s.-]*sci|computing|cs$|ict$)/, 'compsci', 'Computer Science'],
];
const SUBJ_CACHE = new Map();
function subjInfo(s) {
  const raw = String(s || ''); if (SUBJ_CACHE.has(raw)) return SUBJ_CACHE.get(raw);
  const x = raw.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/\b(i?gcse|a[\s-]*levels?|as[\s-]*levels?|as|a2|ib|hl|sl|ap|extended|core|higher|foundation|standard)\b/g, ' ')
    .replace(/\b(y|yr|year|g|grade)\s*\d{1,2}\b/g, ' ').replace(/\s+/g, ' ').trim();
  const hit = SUBJ_ALIAS.find(([re]) => re.test(x));
  const out = hit ? { key: hit[1], name: hit[2] } : { key: x.replace(/[^a-z0-9฀-๿]/g, ''), name: x.replace(/(^|\s)[a-z]/g, c => c.toUpperCase()) };
  SUBJ_CACHE.set(raw, out); return out;
}
const subjKey = s => subjInfo(s).key;
const sameSubj = (a, b) => { const k = subjKey(a); return !!k && k === subjKey(b); };
const appSubjects = () => uniq(((S.settings && S.settings.subjects) || []).concat(S.courses.map(c => c.subject)).filter(Boolean));
const subjName = s => { const i = subjInfo(s); if (!i.key) return String(s || '').trim(); return appSubjects().find(a => subjKey(a) === i.key) || i.name; };
// subjects an import added that the app's subject list does not have yet: settings/main to save, or null
function settingsWithSubjects(names) {
  const have = (S.settings.subjects || []).slice(), add = uniq(names.filter(Boolean)).filter(n => !have.some(h => sameSubj(h, n)));
  return add.length ? clean({ ...S.settings, subjects: have.concat(add) }) : null;
}
const isTick = v => v !== null && v !== undefined && !['', '-'].includes(String(v).trim());
const numv = v => typeof v === 'number' ? v : null;
const normBank = b => { const s = String(b ?? '').trim().toUpperCase().replace(/[-\s]/g, ''); return ({ KRUNGTHAI: 'KTB', BAY: 'KRUNGSRI' })[s] || s; };
const normYear = y => { const s = String(y ?? '').trim(); let m = s.match(/^(?:yr|y|year)\s*(\d+)$/i); if (m) return 'Yr' + (+m[1]); m = s.match(/^(?:grade|g)\s*(\d+)$/i); if (m) return 'G' + (+m[1]); return s || '-'; };
function cleanName(s) {
  s = String(s ?? '').trim(); const m = s.match(/^([^\p{L}\p{N}_]+)?([\s\S]*)$/u);
  return { name: m[2].replace(/\*/g, '').replace(/\s*\(.*?\)\s*/g, ' ').trim(), tag: (m[1] || '').trim(), flag: s.includes('***') };
}
function dateCell(v) {
  if (typeof v === 'number') { const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5); let y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1, da = d.getUTCDate(); if (da <= 12) [mo, da] = [da, mo]; return `${y}-${pad(mo)}-${pad(da)}`; }
  const m = String(v ?? '').match(/^\s*(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{2,4})\s*$/);
  if (m) { let y = +m[3]; if (y < 100) y += 2000; const dt = new Date(y, +m[2] - 1, +m[1]); if (dt.getMonth() !== +m[2] - 1) return null; return `${y}-${pad(+m[2])}-${pad(+m[1])}`; }
  return null;
}
const timeCell = v => { if (typeof v !== 'number') return null; const mins = Math.round((v % 1) * 1440); return `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}`; };
const colNext = c => { const n = [...c].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) + 1; let s = '', x = n; while (x) { const r = (x - 1) % 26; s = String.fromCharCode(65 + r) + s; x = Math.floor((x - 1) / 26); } return s; };
const stdPrices = () => new Set(allQuals().map(q => Math.round(+q.price || 0)));

function parseLedgers(wb) {
  const X = window.XLSX, issues = [], issue = (sh, m) => issues.push(`${sh}: ${m}`);
  const STD = stdPrices();
  const students = {}, courses = {}, invoices = {}, accounts = {}, teachers = {};
  S.students.forEach(s => { students[s.id] = { ...s, _old: true }; });
  S.accounts.forEach(a => { accounts[a.id] = { ...a, _old: true }; });
  S.teachers.forEach(t => { teachers[t.id] = { ...t, _old: true }; });
  S.courses.forEach(c => { courses[c.id] = { ...c, _old: true }; });
  const courseRates = {}, courseAcc = {};
  const tidOf = n => 'T_' + n.toUpperCase().replace('KRU', '').replace(/[^A-Z0-9]/g, '');
  const ensureTeacher = (n, subj) => { const id = tidOf(n); teachers[id] ||= { id, name: n, subject: subj, accountId: '', active: true, order: Object.keys(teachers).length + 1 }; return id; };
  const ensureAccount = (bank, no, name) => {
    const dg = String(no ?? '').replace(/\D/g, ''); if (!dg) return null;
    const hit = Object.values(accounts).find(a => String(a.accountNo).replace(/\D/g, '') === dg); if (hit) return hit.id;
    const id = `ACC_${normBank(bank)}_${dg.slice(-4)}`; accounts[id] = { id, bank: normBank(bank), accountNo: String(no).trim(), accountName: String(name ?? '').trim(), note: '' }; return id;
  };
  const sheets = wb.SheetNames.filter(n => /^\s*invoice\s+mp\s+[a-z]{3}/i.test(n));
  if (!sheets.length) return { error: 'ไม่พบชีตที่ชื่อขึ้นต้นด้วย "Invoice MP" ตามด้วยชื่อเดือน (เช่น Invoice MP Dec)' };
  for (const sn of sheets) {
    const sname = sn.trim(), mon = MON3[sn.match(/^\s*invoice\s+mp\s+([a-z]{3})/i)[1].toLowerCase()];
    const rows = X.utils.sheet_to_json(wb.Sheets[sn], { header: 'A', raw: true, defval: null, blankrows: true });
    const head = rows[0] || {};
    const pairs = [], checks = {};
    for (const [col, h] of Object.entries(head)) {
      const h2 = String(h ?? '').replace(/\s+/g, ' ').trim(), m = h2.match(/^([A-Za-z]+)\s+(Kru\s+[A-Za-z]+)\s+amount/i);
      if (m) { const tn = 'Kru ' + m[2].split(/\s+/).pop().replace(/^\w/, c => c.toUpperCase()).replace(/^(.)(.*)$/, (a, b, c) => b + c.toLowerCase()); const subj = subjName(m[1]); pairs.push({ amt: col, hrs: colNext(col), tid: ensureTeacher(tn, subj), subj }); }
      if (h && /check/i.test(String(h))) { const who = (String(h).match(/by\s*([A-Za-z]+)/i) || [])[1] || ''; checks[col] = who.toLowerCase() === 'admin' ? 'admin' : tidOf('Kru ' + who); }
    }
    pairs.sort((a, b) => a.amt.length - b.amt.length || a.amt.localeCompare(b.amt));
    const body = rows.slice(1).map((r, i) => ({ r, rn: i + 2 })).filter(x => x.r.A !== null && String(x.r.A).trim());
    const yc = {}; body.forEach(({ r }) => { const d = dateCell(r.G); if (d) yc[d.slice(0, 4)] = (yc[d.slice(0, 4)] || 0) + 1; });
    const yr = Object.keys(yc).sort((a, b) => yc[b] - yc[a] || 0)[0] || '2026';
    const month = `${yr}-${pad(mon)}`, seen = new Set();
    for (const { r, rn } of body) {
      const { name, tag, flag } = cleanName(r.A), year = normYear(r.B);
      const same = Object.values(students).filter(s => s.name.toLowerCase() === name.toLowerCase());
      let sid = (same.find(s => s.year === year) || {}).id;
      if (!sid) { const cand = same.filter(s => !seen.has(s.id)); const yn = x => +(String(x).match(/\d+/) || [NaN])[0]; if (cand.length === 1 && Math.abs(yn(cand[0].year) - yn(year)) === 1) { sid = cand[0].id; if (!cand[0]._old) { issue(sname, `แถว ${rn} (${name}): ชั้นปี ${year} ต่างจากเดิม (${cand[0].year}) ถือเป็นคนเดียวกันและใช้ชั้นปีล่าสุด`); cand[0].year = year; } } }
      sid ||= `S_${slug(name)}_${slug(year)}`;
      seen.add(sid);
      const st = students[sid] ||= { id: sid, name, year, board: boardOfYear(year), school: '', family: tag, parentName: '', phone: '', note: '', active: true };
      if (tag && !st.family) { st.family = tag; st._dirty = true; }
      const aid = r.L ? ensureAccount(r.L, r.M, r.N) : null;
      const secs = [];
      for (const p of pairs) {
        const a = numv(r[p.amt]); let h = numv(r[p.hrs]);
        if (a && a > 0) {
          if (!h) { issue(sname, `แถว ${rn} (${name}): ${p.subj} ${fmt(a)} บาท ไม่มีจำนวนชั่วโมง`); h = 0; }
          const rate = h ? a / h : a, cid = `C_${sid.slice(2)}_${p.tid.slice(2).toLowerCase()}`;
          courses[cid] ||= { id: cid, studentId: sid, teacherId: p.tid, subject: p.subj, rate, accountId: aid || '', active: true, adjustments: [] };
          (courseRates[cid] ||= []).push([month, rate]); courseAcc[cid] = [month, aid];
          secs.push({ courseId: cid, subject: p.subj, teacherId: p.tid, rate, plannedHours: h, classes: [], carry: 0 });
          if (!STD.has(Math.round(rate)) && h) issue(sname, `แถว ${rn} (${name} ${year}): ${p.subj} ${fmt(a)} บาท / ${fmt(h)} ชม. = ${money(rate)} บาท/ชม. ไม่ตรงอัตราปกติ`);
        }
      }
      for (const col of ['I', 'J', 'K']) { const hv = String(head[col] ?? '').trim(); if (isTick(r[col]) && hv && !secs.some(s => s.subject === subjName(hv)) && !String(r[col]).trim().toLowerCase().endsWith('econ')) issue(sname, `แถว ${rn} (${name}): ติ๊กวิชา ${subjName(hv)} แต่ไม่มียอดเงิน`); }
      if (!secs.length) { if (name) issue(sname, `แถว ${rn} (${name}): ไม่มียอดเงิน ข้ามแถวนี้`); continue; }
      const date = dateCell(r.G); if (r.G !== null && r.G !== undefined && String(r.G).trim() && !date) issue(sname, `แถว ${rn} (${name}): อ่านวันที่ '${r.G}' ไม่ได้`);
      const tm = timeCell(r.H), chk = {}; Object.entries(checks).forEach(([col, k]) => { chk[k] = isTick(r[col]); });
      const paid = !!date || !!tm || !!chk.admin, total = sum(secs, s => s.plannedHours * s.rate);
      const key = `${month}|${sid}`;
      let inv = invoices[key];
      if (!inv) inv = invoices[key] = { studentId: sid, month, issueDate: `${month}-01`, dueDate: `${month}-03`, sections: [], extras: [], payToAccountId: aid || '', status: 'sent', payments: [], checks: {}, note: '', source: `${sname} แถว ${rn}`, srcKeys: [] };
      else inv.source += `, ${rn}`;
      for (const s of secs) { const ex = inv.sections.find(x => x.courseId === s.courseId); if (ex) ex.plannedHours += s.plannedHours; else inv.sections.push(s); }
      Object.entries(chk).forEach(([k, v]) => { inv.checks[k] = !!inv.checks[k] || v; });
      inv.srcKeys.push(`${month}|${name}|${year}|${date || ''}|${Math.trunc(total)}`);
      if (flag) inv.note = (inv.note ? inv.note + ' ' : '') + '*** โอนรวม/ต้องเคลียร์ระหว่างบัญชี (ดูหมายเหตุในชีตเดิม)';
      if (paid) {
        const p = inv.payments.find(p => p.date === date && p.time === tm && p.toAccountId === (aid || ''));
        if (p) p.amount += total; else inv.payments.push({ date, time: tm, fromBank: normBank(r.F), toAccountId: aid || '', amount: total, note: date ? '' : 'ชำระแล้ว (ไม่มีวันที่ในชีต)' });
        if (!date) issue(sname, `แถว ${rn} (${name}): ติ๊กว่าตรวจแล้วแต่ไม่มีวันที่โอน ถือว่าชำระแล้ว`);
      } else issue(sname, `แถว ${rn} (${name}): ยังไม่มีวันที่โอนและแอดมินยังไม่ติ๊ก ตั้งเป็นรอชำระ`);
    }
    rows.slice(1).forEach(r => {
      if (r.C && r.D && r.E && !r.A && !String(r.C).startsWith('☑')) {
        const tag = String(r.C).trim();
        for (const nm of [r.D, r.E]) { const hits = Object.values(students).filter(s => s.name.toLowerCase() === String(nm).trim().toLowerCase()); if (hits.length === 1 && !hits[0].family) { hits[0].family = tag; hits[0]._dirty = true; } }
      }
    });
  }
  for (const [cid, lst] of Object.entries(courseRates)) {
    if (courses[cid]._old) continue;
    const sorted = lst.slice().sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1]); const std = sorted.filter(x => STD.has(Math.round(x[1])));
    courses[cid].rate = (std.length ? std[std.length - 1] : sorted[sorted.length - 1])[1]; courses[cid].accountId = courseAcc[cid][1] || '';
  }
  const use = {};
  Object.values(invoices).forEach(inv => { if (inv.sections.length === 1 && inv.payToAccountId) { const t = inv.sections[0].teacherId; (use[t] ||= new Map()).set(inv.payToAccountId, ((use[t].get(inv.payToAccountId)) || 0) + 1); } });
  Object.entries(use).forEach(([t, m]) => { if (teachers[t] && !teachers[t]._old && !teachers[t].accountId) { let best = null, n = -1; m.forEach((v, k) => { if (v > n) { best = k; n = v; } }); teachers[t].accountId = best; } });
  // skip student-months that already have a bill
  let skipped = 0; const out = [];
  for (const inv of Object.values(invoices)) { if (S.invoices.some(i => i.studentId === inv.studentId && i.month === inv.month)) skipped++; else out.push(inv); }
  const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  const nums = S.invoices.map(i => i.number), rnums = S.invoices.map(i => i.receiptNo);
  for (const m of uniq(out.map(i => i.month)).sort()) {
    const lst = out.filter(i => i.month === m).map(i => ({ i, k1: i.payments.map(p => p.date || '9999').sort()[0] || '9999', k2: i.payments.map(p => p.time || '99').sort()[0] || '99' }))
      .sort((a, b) => cmp(a.k1, b.k1) || cmp(a.k2, b.k2) || cmp(a.i.source, b.i.source)).map(x => x.i);
    for (const inv of lst) {
      inv.number = nextNo(S.settings.invoicePrefix || 'INV', m, nums); nums.push(inv.number);
      if (inv.payments.length) { inv.receiptNo = nextNo(S.settings.receiptPrefix || 'RC', m, rnums); rnums.push(inv.receiptNo); } else inv.receiptNo = null;
      inv.total = r2(invTotal(inv));
      const paid = invPaid(inv); if (paid && Math.abs(paid - inv.total) > 0.01) issue('ตรวจยอด', `${inv.number}: ยอดบิล ${fmt(inv.total)} แต่รับ ${fmt(paid)}`);
    }
  }
  const pick = o => Object.values(o).filter(x => !x._old || x._dirty);
  return { students: pick(students), courses: Object.values(courses).filter(c => !c._old), teachers: pick(teachers), accounts: Object.values(accounts).filter(a => !a._old), invoices: out, skipped, issues: uniq(issues), sheets };
}
async function previewImport(file) {
  const box = $('#imp-preview'); box.innerHTML = '<div class="muted">กำลังอ่านไฟล์…</div>';
  try { await loadLib('xlsx'); } catch (e) { box.innerHTML = '<div class="banner">โหลดตัวอ่าน Excel ไม่ได้ ตรวจการเชื่อมต่ออินเทอร์เน็ตแล้วลองใหม่</div>'; return; }
  try {
    const res = parseLedgers(window.XLSX.read(await file.arrayBuffer(), { type: 'array' }));
    if (res.error) { box.innerHTML = `<div class="banner">${esc(res.error)}</div>`; IMP = null; return; }
    IMP = { ...res, fileName: file.name };
    const months = uniq(res.invoices.map(i => i.month)).sort();
    box.innerHTML = `<div class="sect"><h3>ตรวจก่อนนำเข้า: ${esc(file.name)}</h3>
      <dl class="kv"><dt>ชีตที่อ่าน</dt><dd>${res.sheets.map(esc).join(', ')}</dd>
      ${months.map(m => { const l = res.invoices.filter(i => i.month === m); return `<dt>บิล${esc(thMonthLong(m))}</dt><dd><b>${l.length}</b> ใบ · เรียกเก็บ ${baht(sum(l, i => i.total))} · รับแล้ว ${baht(sum(l, invPaid))}</dd>`; }).join('')}
      <dt>ข้าม (มีบิลเดือนนั้นอยู่แล้ว)</dt><dd>${res.skipped} ใบ</dd><dt>นักเรียนใหม่/อัปเดต</dt><dd>${res.students.length} คน</dd><dt>วิชาใหม่</dt><dd>${res.courses.length}</dd>
      <dt>ครูใหม่</dt><dd>${res.teachers.filter(t => !t._old).map(t => esc(t.name)).join(', ') || '–'}</dd><dt>บัญชีใหม่</dt><dd>${res.accounts.map(a => esc(accLabel(a))).join(', ') || '–'}</dd></dl>
      ${res.issues.length ? `<details><summary>ข้อสังเกต ${res.issues.length} ข้อ</summary><ul class="notes small">${res.issues.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
      <div><button class="btn primary" data-act="imp-run" ${res.invoices.length || res.students.length ? '' : 'disabled'}>นำเข้า ${res.invoices.length} บิล</button></div></div>`;
  } catch (e) { console.error(e); box.innerHTML = '<div class="banner">อ่านไฟล์นี้ไม่ได้ ตรวจว่าเป็นไฟล์ .xlsx ที่มีชีต Invoice MP</div>'; }
}
async function runImport() {
  if (!IMP) return;
  const btn = $('[data-act="imp-run"]'); btn.disabled = true;
  const strip = o => clean(Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('_'))));
  const jobs = [];
  IMP.teachers.forEach(t => jobs.push(['teachers', t.id, strip(t)]));
  IMP.accounts.forEach(a => jobs.push(['accounts', a.id, strip(a)]));
  IMP.students.forEach(s => jobs.push(['students', s.id, strip(s)]));
  IMP.courses.forEach(c => jobs.push(['courses', c.id, strip(c)]));
  IMP.invoices.forEach(i => jobs.push(['invoices', store.newId('invoices'), strip(i)]));
  if (!S.settings.defaultAccountId) { const ttb = IMP.accounts.concat(S.accounts).find(a => a.bank === 'TTB'); if (ttb) jobs.push(['settings', 'main', clean({ ...S.settings, defaultAccountId: ttb.id })]); }
  jobs.push(['settings', 'importIssues', { items: IMP.issues, source: `${IMP.fileName} · นำเข้าเมื่อ ${thDate(todayISO())}`, at: todayISO() }]);
  let done = 0;
  try { for (const [c, id, data] of jobs) { await saveWithRetry(c, id, data); done++; btn.textContent = `กำลังนำเข้า ${done}/${jobs.length}`; } }
  catch (e) { IMP = null; btn.textContent = `หยุดที่ ${done}/${jobs.length}: เลือกไฟล์อีกครั้งเพื่อทำต่อ (บิลที่นำเข้าแล้วจะถูกข้าม)`; return; }
  IMP = null; toast(`นำเข้าเรียบร้อย ${done} รายการ`); location.hash = '#invoices';
}

