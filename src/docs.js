/* ================= documents: Tuition Fee Invoice / Receipt (English, as sent to parents) ================= */
const LIBS = {
  h2c: ['https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', () => window.html2canvas],
  pdf: ['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', () => window.jspdf],
  xlsx: ['https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js', () => window.XLSX],
};
const libPromises = {};
function loadLib(k) {
  const [src, ready] = LIBS[k]; if (ready()) return Promise.resolve();
  return libPromises[k] ||= new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = () => res(); s.onerror = () => { delete libPromises[k]; rej(new Error('load ' + k)); }; document.head.appendChild(s); });
}
let DL;
async function getDownloads() { if (DL !== undefined) return DL; try { DL = window.claude && window.claude.use ? await window.claude.use('downloads') : null; } catch (e) { DL = null; } return DL; }
async function saveFile(filename, data) {
  const dl = await getDownloads(); if (!dl) return false;
  try { await dl.save({ filename, data }); return true; }
  catch (e) { toast(e && e.code === 'declined' ? 'ยกเลิกการดาวน์โหลด' : e && e.code === 'rate_limited' ? 'มีหน้าต่างดาวน์โหลดเปิดอยู่ ลองอีกครั้ง' : 'ดาวน์โหลดไม่ได้ในหน้าจอนี้'); return null; }
}

let DOC = null;
function openDoc(kind, id) { DOC = { kind, id }; renderDocModal(); }
const docInv = () => S.invoices.find(i => i.id === DOC.id);
// Morpheus Academy logo (cropped, transparent background); build.py fills in the image
const LOGO_SRC = '__LOGO_DATA_URI__';
const signed = n => (n > 0 ? '' : n < 0 ? '-' : '') + en(Math.abs(n));
function headBlock(title, metaRows, extra = '') {
  const st = S.settings;
  return `<div class="d-head"><div class="d-org"><img class="d-logo" src="${LOGO_SRC}" alt="${esc(st.schoolName || 'Morpheus Academy')}">${st.phone ? `<div>Call : ${esc(st.phone)}</div>` : ''}${st.lineId ? `<div>Line : ${esc(st.lineId)}</div>` : ''}${st.address ? `<div>${esc(st.address)}</div>` : ''}</div>
    <div class="d-title"><h2>${title}</h2><div class="d-meta">${metaRows.map(([k, v]) => `<span>${k}</span><b>${v && v.h !== undefined ? v.h : esc(v)}</b>`).join('')}</div>${extra}</div></div>`;
}
function forBlock(inv) {
  const s = studentById(inv.studentId) || {};
  return `<div class="d-box"><div class="lbl">Invoice for</div><b>${esc(s.name || '')}</b><div>${esc(yearEn(s.year))}</div>${s.school ? `<div>${esc(s.school)}</div>` : ''}${s.parentName ? `<div>Parent: ${esc(s.parentName)}</div>` : ''}</div>`;
}
/* ---------- invoice ---------- */
const thb = n => `${en(n)} THB`, sthb = n => `${signed(n)} THB`;
const hr1 = h => { const r = r2(+h || 0); return Number.isInteger(r * 10) ? r.toFixed(1) : String(r); }; // 2.0 · 1.5 · 0.25
const hrWord = h => { const a = Math.abs(r2(+h || 0)); return `${hr1(h)} ${a > 0 && a <= 1 ? 'hour' : 'hours'}`; };
/* The invoice, as the school's sample (6 Dec 2026): per subject "Actual Classes Conducted – {last month}" (credit hours
   at the start, each class at the hourly price, the hours left, last month's payment and the balance carried forward),
   then "Planned Classes – {this month}", and at the bottom each subject's subtotal, the balances carried forward as one
   adjustment, and the total. */
const nowKey = () => { const d = new Date(); return `${isoOf(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
// a class whose time is over counts as completed unless the timetable file recorded a cancellation
const classOver = x => !!x.date && `${x.date}T${x.end || x.start || '23:59'}` <= nowKey();
const byTutor = x => x.status === 'tutor_cancel' || (x.status === 'cancelled' && /tutor/i.test(x.note || ''));
function classLabel(x) { // HTML-safe
  if (byTutor(x)) return 'Canceled by Tutor';
  switch (x.status) {
    case 'late_cancel': return 'Late Canceled';
    case 'cancelled': return 'Canceled';
    case 'moved': return 'Moved';
    case 'added': return 'Added';
    case 'other': return esc(x.statusText || 'Other');
  }
  return x.status === 'completed' || classOver(x) ? 'Completed' : 'Scheduled';
}
const attended = x => !['late_cancel', 'cancelled', 'tutor_cancel', 'moved'].includes(x.status) && classOver(x);
const chargedClass = charges;
const byTime = (a, b) => `${a.date || '9999'} ${a.start || ''}`.localeCompare(`${b.date || '9999'} ${b.start || ''}`); // a row with no date yet goes last
const hn = h => (h < -0.0001 ? '-' : '') + en(Math.abs(r2(+h || 0))); // 4.5 · -2 · -0.5
const bt = n => signed(Math.round(+n || 0));
// "5 Nov (15:00-17:00)", or the words typed for the class on the bill
const descText = x => x.desc || `${x.date ? enDay(x.date) : ''}${x.start ? ` (${x.start}-${x.end || ''})` : ''}`;
const classDesc = x => esc(descText(x));
// last month's bill for the same subject: its booked days, when that month's timetable was not imported
function prevBillClasses(inv, sec) {
  const pm = shiftMonth(inv.month, -1);
  for (const b of S.invoices) if (b.month === pm && b.studentId === inv.studentId) { const s = (b.sections || []).find(x => x.courseId === sec.courseId); if (s && (s.classes || []).length) return s.classes; }
  return [];
}
// last month's classes for one course, from the timetable file imported for that month
function lastMonthClasses(inv, sec) {
  const pmKey = shiftMonth(inv.month, -1), u = S.usage.find(x => (x.month || x.id) === pmKey), ur = u && u.rows ? u.rows[sec.courseId] : null;
  const list = ur && Array.isArray(ur.list) ? [...ur.list].sort(byTime) : [];
  return { pmKey, ur, list, went: list.filter(attended) };
}

/* The bill editor draws this same invoice with a field in place of each word and number (EDM is on while it draws),
   so a change is made where the parents will read it. A grey number in a field is worked out by the app; a number
   typed over it stays on the bill, and clearing the field brings the worked-out number back. */
let EDM = false;
const ein = (k, v, o = {}) => {
  const val = v ?? '', w = o.grow ? ` style="width:${Math.max(String(val).length, String(o.ph ?? '').length, 3) + 3}ch"` : ''; // fitIn sets the real width
  return `<input class="ein${o.n ? ' n' : ''}${o.ov ? ' ov' : ''}${o.grow ? ' grow' : ''}${o.cls ? ' ' + o.cls : ''}" data-k="${k}" value="${esc(val)}"${o.ph !== undefined ? ` placeholder="${esc(o.ph)}"` : ''}${o.list ? ` list="${o.list}"` : ''}${o.type ? ` type="${o.type}"` : ''}${o.n ? ' inputmode="decimal"' : ''}${o.title ? ` title="${esc(o.title)}"` : ''}${w} aria-label="${esc(o.label || '')}" autocomplete="off">`;
};
const calc = (k, h) => EDM ? `<span data-calc="${k}">${h}</span>` : h;
const xBtn = (act, i, label = 'ลบแถวนี้') => `<button class="ed-x" data-act="${act}" data-i="${i}" title="${label}" aria-label="${label}">×</button>`;
const ovNum = (v, f) => hasV(v) ? f(+v) : '';
// a class's status in the editor: the six the school uses, Scheduled for a class still to come, or words typed in
const STATUS_PICK = [['completed', 'Completed'], ['cancelled', 'Canceled'], ['late_cancel', 'Late Canceled'], ['added', 'Added'], ['moved', 'Moved'], ['tutor_cancel', 'Canceled by Tutor'], ['scheduled', 'Scheduled'], ['other', 'Other (พิมพ์เอง)']];
const statusKey = x => byTutor(x) ? 'tutor_cancel' : x.status === 'scheduled' && classOver(x) ? 'completed' : CLASS_STATUS[x.status] ? x.status : 'completed';
function statusPick(k, x) {
  const cur = statusKey(x);
  return `<select class="ein sel" data-k="${k}.status" aria-label="Status">${STATUS_PICK.map(([v, l]) => opt(v, l, v === cur)).join('')}</select>${cur === 'other' ? ein(`${k}.statusText`, x.statusText || '', { ph: 'พิมพ์สถานะ', label: 'สถานะ', cls: 'st-t' }) : ''}`;
}
const descIn = (k, x, eg, extra = '') => `<div class="d-in">${ein(`${k}.desc`, descText(x), { ph: `เช่น ${eg}`, label: 'Description', cls: x.desc ? 'free-t' : '', title: x.desc ? 'อ่านเป็นวันที่ไม่ได้ บิลจะพิมพ์ตามนี้' : `วันที่ (เวลาเริ่ม-เลิก) เช่น ${eg}` })}<button type="button" class="ed-cal" data-act="dt-pick" data-for="${k}" title="เลือกวันที่และเวลา" aria-label="เลือกวันที่และเวลา">${I.cal}</button>${extra}</div>`;

// what last month looked like for this subject: {month, rate, credits (hours), rows, usedHrs, usedAmt, opening, payment, balance}
function lastMonthStatement(inv, sec) {
  const rows = [], cls = [];
  const addClass = (x, rate, ci) => { // ci: the class's place on this bill (the editor changes it there)
    cls.push(x);
    const on = chargedClass(x), r = hasV(x.rate) ? +x.rate : rate, auto = on ? -(+x.hours || 0) * r : null;
    rows.push({ desc: classDesc(x), status: classLabel(x), hrs: on ? -(+x.hours || 0) : null, rate: r, amt: hasV(x.amt) ? -Math.abs(+x.amt) : auto, auto, free: !on, dated: !!x.date, x, ci });
  };
  const addTotals = (u, rate) => { // the month's timetable totals only (summary file, no dates)
    [['Classes taught', 'Completed', u.taught], ['Late cancellations', 'Late Canceled', u.late], ['Other booked classes', 'Completed', u.pending]]
      .forEach(([d, st, h]) => { if (+h > 0.0001) rows.push({ desc: d, status: st, hrs: -h, rate, amt: -h * rate }); });
    if (+u.cancelled > 0.0001) rows.push({ desc: `Canceled with notice (${hrWord(u.cancelled)})`, status: 'Canceled', hrs: null, rate, amt: null, free: true });
  };
  // last month's classes as changed on this bill; the editor also shows them unchanged, so they can be changed
  const own = Array.isArray(sec.prevClasses) && (!sec._prevAuto || (EDM && sec.prevClasses.length)) ? sec.prevClasses : null;
  const c = Math.round(+sec.carry || 0), pmKey = shiftMonth(inv.month, -1);
  /* Credits Hr. = the hours booked for last month, used or not; last month's payment = Credits Hr. × unit price (what was
     booked, any earlier credit having been taken off that month's bill); the balance carried into this bill = payment −
     the classes charged. credits(used) gives the booked hours from the classes as the month's data had them, so a class
     changed on this bill (e.g. to Canceled) moves the balance, not the credits. Credits Hr. and the payment can be typed
     over; auto is the balance the bill editor carries into this bill when any of them change there. */
  const done = (month, rate, credits, dated, why) => {
    const used0 = r2(-sum(rows, r => r.hrs || 0)), crAuto = r2(credits(used0));
    if (own) { rows.length = 0; cls.length = 0; own.map((x, i) => [x, i]).sort((a, b) => byTime(a[0], b[0])).forEach(([x, i]) => addClass(x, rate, i)); dated = own.length > 0; }
    const usedHrs = r2(-sum(rows, r => r.hrs || 0)), usedAmt = Math.round(-sum(rows, r => r.amt || 0));
    const cr = hasV(sec.prevCredits) ? r2(+sec.prevCredits) : crAuto, payAuto = Math.round(cr * rate);
    const op = hasV(sec.prevOpening) ? Math.round(+sec.prevOpening) : 0, payment = hasV(sec.prevPaid) ? Math.round(+sec.prevPaid) : payAuto;
    return { month, rate, credits: cr, crAuto, crWhy: why(used0), rows, classes: cls, usedHrs, usedAmt, opening: op, openAuto: 0, payment, payAuto, balance: c, auto: op + payment - usedAmt, dated };
  };
  if (fromTimetable(inv) || !sec.courseId) { // the bill's file gives the hours left; last month's classes come from that month's timetable
    const { ur, list } = sec.courseId ? lastMonthClasses(inv, sec) : { ur: null, list: [] }, rate = +sec.rate || 0;
    const src = ur ? list : [...prevBillClasses(inv, sec)].sort(byTime);
    if (!ur && !src.length && c <= 0 && !own && !hasV(sec.prevCredits)) return null;
    if (ur && !list.length) addTotals(ur, rate); else src.forEach(x => addClass(x, rate));
    const left = secCreditHours(sec) || (c > 0 && rate ? r2(c / rate) : 0);
    return done(pmKey, rate, used => used + left, src.length > 0, used => `ใช้ไป ${fmt(used)} ชม. + เครดิตเหลือ ${fmt(left)} ชม.${sec.creditHours !== undefined ? ' (ตามไฟล์ตารางเรียน)' : ''}`);
  }
  const prev = (ledgers()[sec.courseId] || []).filter(x => x.month < inv.month).pop();
  if (!prev) { const rate = +sec.rate || 0; return own || c || hasV(sec.prevCredits) ? done(pmKey, rate, used => used + (rate ? c / rate : 0), false, used => `ใช้ไป ${fmt(used)} ชม. + ยอดยกมา ${baht(c)}`) : null; }
  const course = courseById(sec.courseId) || {};
  const rate = prev.rate || realRate(course, +(prev.items.find(x => +x.sec.rate > 0)?.sec.rate) || courseRate(course));
  if (prev.usage) { if (prev.usage.list?.length) [...prev.usage.list].sort(byTime).forEach(x => addClass(x, rate)); else addTotals(prev.usage, rate); }
  else for (const { sec: ps } of prev.items) { // no timetable that month: the classes written on that month's bill
    const r = realRate(course, ps.rate);
    [...(ps.classes || [])].sort(byTime).forEach(x => addClass(x, r));
    const rest = Math.max(0, (+ps.plannedHours || 0) - plannedClassHours(ps));
    if (rest > 0.001) rows.push({ desc: (ps.classes || []).length ? 'Other booked classes' : 'Booked classes (dates not recorded)', status: 'Completed', hrs: -rest, rate: r, amt: -rest * r });
  }
  const booked = r2(sum(prev.items, x => +x.sec.plannedHours || 0));
  return done(prev.month, rate, () => booked, rows.some(r => r.dated), () => `ชั่วโมงที่จองในบิล${thMonthLong(prev.month)}`);
}
const ACT_COLS = '<colgroup><col><col style="width:21%"><col style="width:9%"><col style="width:15%"><col style="width:16%"></colgroup>';
const PLAN_COLS = '<colgroup><col><col style="width:9%"><col style="width:15%"><col style="width:16%"></colgroup>';
// "Actual Classes Conducted – {last month}" (green): the credit hours, each class at its price, the hours left, last
// month's payment and the balance carried into this bill
function actualHTML(inv, sec, si) {
  const st = lastMonthStatement(inv, sec), E = EDM;
  if (!st) return E ? `<div class="ed-only ed-tools"><span>ไม่มีคลาสของ${esc(thMonthLong(shiftMonth(inv.month, -1)))}ในบิลนี้</span><button class="ed-add" data-act="pcls-row" data-i="${si}">+ เพิ่มคลาสเดือนก่อน (โซนสีเขียว)</button></div>` : '';
  const pm = enMonth(st.month), k = `s.${si}`;
  const row = r => {
    if (!E || r.ci === undefined) return `<tr${r.free ? ' class="free"' : ''}><td>${r.desc}</td><td>${r.status}</td><td class="n">${r.hrs === null ? '—' : hn(r.hrs)}</td><td class="n">${en(r.rate)}</td><td class="n">${r.amt === null ? '—' : bt(r.amt)}</td></tr>`;
    const x = r.x, rk = `pc.${si}.${r.ci}`;
    return `<tr${r.free ? ' class="free"' : ''}><td>${descIn(rk, x, '5 Nov (15:00-17:00)')}</td><td>${statusPick(rk, x)}</td>
      <td class="n">${ein(rk + '.hours', r.free ? hn(+x.hours || 0) : hn(-(+x.hours || 0)), { n: 1, label: 'Hr.', title: r.free ? 'สถานะนี้ไม่หักชั่วโมง' : '' })}</td>
      <td class="n">${ein(rk + '.rate', ovNum(x.rate, en), { n: 1, ov: 1, ph: en(st.rate), label: 'Unit price' })}</td>
      <td class="n x-cell">${ein(rk + '.amt', ovNum(x.amt, v => bt(-Math.abs(v))), { n: 1, ov: 1, ph: r.auto === null ? '—' : bt(r.auto), label: 'Total price' })}${xBtn('pcls-del', `${si}.${r.ci}`)}</td></tr>`;
  };
  const openRow = st.opening || (E && (st.openAuto || hasV(sec.prevOpening)))
    ? `<tr><td colspan="4">Balance brought forward from ${esc(enMonth(shiftMonth(st.month, -1)))}</td><td class="n">${E ? ein(k + '.prevOpening', ovNum(sec.prevOpening, bt), { n: 1, ov: 1, ph: bt(st.openAuto), label: 'Balance brought forward' }) : bt(st.opening)}</td></tr>` : '';
  return `<div class="d-cap act">Actual Classes Conducted – ${esc(pm)}</div>
  <table class="d-t sm act">${ACT_COLS}<thead><tr><th>Description</th><th>Status</th><th class="n">Hr.</th><th class="n">Unit price</th><th class="n">Total price</th></tr></thead>
    <tbody><tr class="cred"><td>Credits Hr.</td><td></td><td class="n">${E ? ein(k + '.prevCredits', ovNum(sec.prevCredits, hn), { n: 1, ov: 1, ph: hn(st.crAuto), label: 'Credits Hr.', title: `ชั่วโมงที่จองของ${thMonthLong(st.month)} (เรียนแล้วหรือไม่ก็ตาม) · ค่าที่ระบบให้ ${fmt(st.crAuto)} ชม.: ${st.crWhy} · Credits Hr. × Unit price = ${st.month ? enMonth(st.month) : ''} payment` }) : hn(st.credits)}</td><td></td><td></td></tr>${st.rows.map(row).join('')}</tbody>
    <tfoot><tr><td>Remaining Credits Hr.</td><td></td><td class="n">${calc(k + '.left', hn(st.credits - st.usedHrs))}</td><td class="n">Subtotal</td><td class="n">${calc(k + '.used', bt(-st.usedAmt))}</td></tr>
    ${openRow}
    <tr><td colspan="4">${esc(pm)} payment</td><td class="n">${E ? ein(k + '.prevPaid', ovNum(sec.prevPaid, bt), { n: 1, ov: 1, ph: bt(st.payAuto), label: `${pm} payment`, title: `= Credits Hr. ${fmt(st.credits)} × ${en(st.rate)} (พิมพ์ทับได้ถ้ายอดที่จ่ายจริงต่างออกไป)` }) : bt(st.payment)}</td></tr>
    <tr class="bcf"><td colspan="4">${esc(pm)} Tuition Statement &amp; Balance Carry Forward</td><td class="n">${E ? ein(k + '.carry', bt(st.balance), { n: 1, label: 'Balance Carry Forward', title: 'ยอดนี้ยกมาคิดในบิลนี้ ติดลบ = ค้างจ่าย (บวกเข้าบิล) · บวก = เครดิต (หักออก)' }) : bt(st.balance)}</td></tr></tfoot></table>
  ${E ? edPrevTools(inv, sec, si, st) : ''}`;
}
// "Planned Classes – {this month}" (blue): each booked class, from the bill or else from the uploaded timetable, and the
// booked hours that have no date yet
function planRows(inv, sec) {
  const own = (sec.classes || []).length || sec.noDates;
  const list = own ? (sec.classes || []).map((x, ci) => ({ x, ci })) : (sec.courseId ? usageOf(sec.courseId, inv.month)?.list || [] : []).map(x => ({ x }));
  return list.sort((a, b) => byTime(a.x, b.x)).map(p => {
    const x = p.x, on = chargedClass(x), r = hasV(x.rate) ? +x.rate : +sec.rate || 0, auto = on ? (+x.hours || 0) * r : null;
    return { ...p, on, r, auto, amt: hasV(x.amt) ? Math.abs(+x.amt) : auto, hrs: on ? +x.hours || 0 : null };
  });
}
function planHTML(inv, sec, si) {
  const E = EDM, rows = planRows(inv, sec), k = `s.${si}`, rate = +sec.rate || 0;
  const rest = r2((+sec.plannedHours || 0) - sum(rows, p => p.hrs || 0));
  const label = sec.planLabel || (sec.classText && !rows.length ? `Booked hours (${sec.classText})` : 'Booked hours (schedule to be confirmed)');
  const line = p => {
    if (!E || p.ci === undefined) return `<tr${p.on ? '' : ' class="free"'}><td>${classDesc(p.x)}${p.on ? '' : ` · ${classLabel(p.x)}`}</td><td class="n">${p.hrs === null ? '—' : hn(p.hrs)}</td><td class="n">${en(p.r)}</td><td class="n">${p.amt === null ? '—' : bt(p.amt)}</td></tr>`;
    const x = p.x, rk = `c.${si}.${p.ci}`;
    return `<tr${p.on ? '' : ' class="free"'}><td>${descIn(rk, x, '18 Dec (13:00-14:00)', p.on ? '' : `<span class="ed-tag">${classLabel(x)}</span>`)}</td>
      <td class="n">${ein(rk + '.hours', hn(+x.hours || 0), { n: 1, label: 'Hr.' })}</td>
      <td class="n">${ein(rk + '.rate', ovNum(x.rate, en), { n: 1, ov: 1, ph: en(rate), label: 'Unit price' })}</td>
      <td class="n x-cell">${ein(rk + '.amt', ovNum(x.amt, v => bt(Math.abs(v))), { n: 1, ov: 1, ph: p.auto === null ? '—' : bt(p.auto), label: 'Total price' })}${xBtn('cls-del', `${si}.${p.ci}`)}</td></tr>`;
  };
  const restRow = !rows.length || rest > 0.001 ? (E
    ? `<tr><td>${ein(k + '.planLabel', sec.planLabel || '', { ov: 1, ph: label, label: 'Description' })}</td><td class="n">${ein(k + '.rest', hn(Math.max(0, rest)), { n: 1, label: 'Hr.' })}</td><td class="n">${calc(k + '.rr', en(rate))}</td><td class="n x-cell">${calc(k + '.ra', bt(Math.max(0, rest) * rate))}${rows.length ? xBtn('rest-del', si, 'เอาบรรทัดนี้ออก') : ''}</td></tr>`
    : `<tr><td>${esc(label)}</td><td class="n">${hn(rest)}</td><td class="n">${en(rate)}</td><td class="n">${bt(rest * rate)}</td></tr>`) : '';
  return `<div class="d-cap plan">Planned Classes – ${esc(enMonth(inv.month))}</div>
  <table class="d-t sm plan">${PLAN_COLS}<thead><tr><th>Description</th><th class="n">Hr.</th><th class="n">Unit price</th><th class="n">Total price</th></tr></thead>
  <tbody>${rows.map(line).join('')}${restRow}</tbody>
  <tfoot><tr><td>Total hr.</td><td class="n">${calc(k + '.hrs', hn(sec.plannedHours))}</td><td class="n">Subtotal</td><td class="n">${calc(k + '.sub', bt(secSub(sec)))}</td></tr></tfoot></table>
  ${E ? edPlanTools(inv, sec, si, rest) : ''}`;
}
// Notes are left for the admin to write per invoice: only the invoice's own note is printed (no automatic lines)
function invoiceNotes(inv) {
  const t = String(inv.note || '').trim();
  return t ? [esc(t)] : [];
}
function totalsHTML(inv) {
  const E = EDM, secs = inv.sections || [], total = invTotal(inv), paid = invPaid(inv), row = (k, v) => `<div class="tr"><span>${k}</span><span>${v}</span></div>`;
  const twice = s => secs.filter(x => x.subject === s.subject).length > 1;
  const pm = enMonth(shiftMonth(inv.month, -1));
  const credHrs = s => { // the hours a credit is worth, when they add up
    const st = lastMonthStatement(inv, s), cv = Math.round(+s.carry || 0), left = st ? r2(st.credits - st.usedHrs) : 0;
    return st && left > 0 && Math.abs(left * st.rate - cv) < 1 ? left : secCreditHours(s);
  };
  const carryRow = (s, si) => { const cv = Math.round(+s.carry || 0); if (!cv) return '';
    const who = `${esc(s.subject)}${twice(s) ? ` (${esc(tName(s.teacherId))})` : ''}`, h = cv > 0 ? credHrs(s) : 0;
    return row(calc(`t.c${si}.l`, cv > 0 ? `${who} remaining credit from ${esc(pm)}${h ? ` (${hn(h)} ${h > 1 ? 'hours' : 'hour'})` : ''}` : `${who} balance owed from ${esc(pm)}`), calc(`t.c${si}`, bt(-cv))); };
  const extra = (x, i) => E ? `<div class="tr ex"><span>${ein(`x.${i}.label`, x.label || '', { ph: 'รายการ เช่น ส่วนลด', label: 'รายการ' })}</span><span class="x-cell">${ein(`x.${i}.amount`, bt(x.amount), { n: 1, label: 'จำนวนเงิน (ส่วนลดใส่ติดลบ)' })}${xBtn('extra-del', i)}</span></div>` : row(esc(x.label), bt(x.amount));
  return `<div class="d-tot">${secs.map((s, si) => row(calc(`t.${si}.l`, `${esc(s.subject)}${twice(s) ? ` (${esc(tName(s.teacherId))})` : ''} subtotal`), calc(`t.${si}`, bt(secSub(s))))).join('')}
    ${secs.map(carryRow).join('')}
    ${(inv.extras || []).map(extra).join('')}
    ${E ? '<div class="ed-only ed-tools"><button class="ed-add" data-act="extra-add">+ เพิ่มรายการปรับยอด</button></div>' : ''}
    <div class="tr gt"><span>Total Amount Due</span><span>${calc('t.total', `฿${en(Math.max(0, Math.round(total)))}`)}</span></div>
    ${total < -0.5 ? row('Credit remaining after this invoice', calc('t.cr', bt(-total))) : ''}
    ${paid > 0.005 && total > 0.005 ? row('Paid to date', calc('t.paid', bt(paid))) + (total - paid > 0.5 ? row('<b>Balance due</b>', calc('t.bal', `<b>${bt(total - paid)}</b>`)) : '') : ''}</div>`;
}
function partiesBlock(inv) {
  const E = EDM, s = studentById(inv.studentId) || {}, nu = E && ED && ED.newStu ? ED.newStu : null;
  const yrAuto = s.year ? yearEn(s.year) : nu ? yearEn(nu.year) : '';
  const yr = inv.billYear !== undefined ? inv.billYear : yrAuto; // the bill's own words when changed on it
  const accId = inv.payToAccountId || (E ? defaultPayTo(inv.sections || []) || S.settings.defaultAccountId || '' : ''), acc = accountById(accId);
  const forBox = E
    ? `<div class="d-box"><div class="lbl">Invoice for</div><b>${ein('f.billName', inv.billName || '', { ov: 1, cls: 'b', ph: s.name || (nu && nu.name) || 'ชื่อนักเรียน', label: 'ชื่อบนบิล' })}</b><div>${ein('f.billYear', inv.billYear ?? '', { ov: 1, ph: yrAuto || 'Yr / Grade', label: 'Year / Grade บนบิล' })}</div>${s.school ? `<div>${esc(s.school)}</div>` : ''}</div>`
    : `<div class="d-box"><div class="lbl">Invoice for</div><b>${esc(inv.billName || s.name || '')}</b>${yr ? `<div>${esc(yr)}</div>` : ''}${s.school ? `<div>${esc(s.school)}</div>` : ''}</div>`;
  const payBox = E
    ? `<div class="d-box"><div class="lbl">Payable to</div><b><select class="ein sel b" data-k="f.payToAccountId" aria-label="Payable to">${S.accounts.map(a => opt(a.id, `${a.accountName || ''} · ${BANK_LABEL[a.bank] || a.bank}`, a.id === accId)).join('')}</select></b>${acc ? `<div>${esc(BANK_LABEL[acc.bank] || acc.bank || '')}</div><div>${esc(acc.accountNo || '')}</div>` : ''}</div>`
    : `<div class="d-box"><div class="lbl">Payable to</div>${acc ? `<b>${esc(acc.accountName || '')}</b><div>${esc(BANK_LABEL[acc.bank] || acc.bank || '')}</div><div>${esc(acc.accountNo || '')}</div>` : '<b>–</b>'}</div>`;
  return `<div class="d-parties">${forBox}${payBox}</div>`;
}
function secHead(inv, sec, si) {
  if (!EDM) return `<div class="d-sec-h"><b>${esc(sec.subject)} ${esc(tName(sec.teacherId))}</b><span>${[secQual(sec), enMonthYear(inv.month), `${en(sec.rate)} THB / hr`].filter(Boolean).map(esc).join(' · ')}</span></div>`;
  const ts = teachersSorted(), tOpts = (ts.some(t => t.id === sec.teacherId) ? [] : [opt(sec.teacherId || '', tName(sec.teacherId) || '— ครู —', true)]).concat(ts.map(t => opt(t.id, t.name, t.id === sec.teacherId))).join('');
  const level = sec._new
    ? `<select class="ein sel" data-nq="${si}" aria-label="Qualification"><option value="">Qualification</option>${(pricing()[edBoard()] || []).map(q => opt(q.id, qualOptLabel(q, edBoard()), q.id === sec._new.qualId)).join('')}</select>`
    : ein(`s.${si}.qual`, secQual(sec), { grow: 1, ph: 'Level', label: 'Level (Qualification)' });
  return `<div class="d-sec-h"><b>${ein(`s.${si}.subject`, sec.subject || '', { grow: 1, cls: 'b', list: 'subj-dl', ph: 'Subject', label: 'Subject' })} <select class="ein sel b" data-k="s.${si}.teacherId" aria-label="Teacher">${tOpts}</select></b>
    <span>${level} · ${esc(enMonthYear(inv.month))} · ${ein(`s.${si}.rate`, en(sec.rate), { n: 1, grow: 1, label: 'THB / hr' })} THB / hr</span></div>`;
}
function invoiceDoc(inv, edit) {
  EDM = !!edit;
  try {
    const E = EDM, notes = invoiceNotes(inv), date = k => ({ h: ein(`f.${k}`, inv[k] ? enDate(inv[k]) : '', { cls: 'b', ph: '1 December 2026', label: k === 'dueDate' ? 'Due date' : 'Submitted on' }) });
    const meta = E ? [['Invoice #', { h: ein('f.number', inv.number || '', { cls: 'b', ph: 'ออกเลขให้ตอนบันทึก', label: 'Invoice #' }) }], ['Submitted on', date('issueDate')], ['Due date', date('dueDate')]]
      : [['Invoice #', inv.number], ['Submitted on', enDate(inv.issueDate)], ['Due date', enDate(inv.dueDate)]];
    const noteBox = E ? `<div class="d-remark"><div class="lbl">Notes</div><textarea class="ein" data-k="f.note" rows="2" placeholder="หมายเหตุบนบิล (เว้นว่าง = ไม่แสดงในบิล)" aria-label="หมายเหตุบนบิล">${esc(inv.note || '')}</textarea></div>`
      : notes.length ? `<div class="d-remark"><div class="lbl">Notes</div>${notes.map(n => `<div>${n}</div>`).join('')}</div>` : '<div></div>';
    return `<div class="paper auto inv${E ? ' edit' : ''}">
    ${headBlock('Tuition Fee Invoice', meta)}
    ${partiesBlock(inv)}
    ${(inv.sections || []).map((sec, si) => `<div class="d-sec">${E ? edSecBar(inv, sec, si) : ''}${secHead(inv, sec, si)}${actualHTML(inv, sec, si)}${planHTML(inv, sec, si)}</div>`).join('')}
    ${E ? edAddSubject(inv) : ''}
    <div class="d-sum">${noteBox}${totalsHTML(inv)}</div>
    <div class="d-foot">${esc(S.settings.schoolName || 'Morpheus Academy')} · Thank you</div></div>`;
  } finally { EDM = false; }
}
function receiptDoc(inv) {
  const total = invTotal(inv), paid = invPaid(inv), pays = (inv.payments || []).slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const last = pays.filter(p => p.date).pop();
  return `<div class="paper auto">${paid >= total - 0.5 ? `<div class="stamp">PAID<small>${esc(last ? enDay(last.date) : '')}</small></div>` : ''}
    ${headBlock('Receipt', [['Receipt #', inv.receiptNo || '–'], ['Date', enDate(last ? last.date : inv.issueDate)], ['Invoice #', inv.number]])}
    <div class="d-parties">${forBlock(inv).replace('Invoice for', 'Received from')}<div class="d-box"><div class="lbl">For</div><b>Tuition fee – ${esc(enMonthYear(inv.month))}</b><div>${(inv.sections || []).map(s => `${esc(s.subject)} · ${esc(tName(s.teacherId))} (${en(s.plannedHours)} hr)`).join('<br>')}</div></div></div>
    <table class="d-t"><thead><tr><th>Description</th><th class="n">Hr.</th><th class="n">Unit price</th><th class="n">Amount</th></tr></thead><tbody>
      ${(inv.sections || []).map(s => `<tr><td>${esc(s.subject)} ${esc(tName(s.teacherId))} – ${esc(enMonth(inv.month))}</td><td class="n">${en(s.plannedHours)}</td><td class="n">${en(s.rate)}</td><td class="n">${en(secSub(s))}</td></tr>${Math.abs(+s.carry || 0) > 0.005 ? `<tr><td>${s.carry > 0 ? 'Credit' : 'Balance'} brought forward – ${esc(s.subject)}</td><td></td><td></td><td class="n">${signed(-s.carry)}</td></tr>` : ''}`).join('')}
      ${(inv.extras || []).map(x => `<tr><td>${esc(x.label)}</td><td></td><td></td><td class="n">${signed(x.amount)}</td></tr>`).join('')}
    </tbody><tfoot><tr><td colspan="3">Total Amount Due</td><td class="n">${en(total)}</td></tr></tfoot></table>
    <table class="d-t sm"><thead><tr><th>Payment received</th><th>From</th><th>To account</th><th class="n">Amount</th></tr></thead><tbody>
      ${pays.map(p => { const a = accountById(p.toAccountId); return `<tr><td>${p.date ? esc(enDate(p.date)) : 'Received'}${p.time ? ' ' + esc(p.time) : ''}</td><td>${esc(BANK_LABEL[p.fromBank] || p.fromBank || '')}</td><td>${a ? esc(`${BANK_LABEL[a.bank] || a.bank} ${a.accountNo}`) : ''}</td><td class="n">${en(p.amount)}</td></tr>`; }).join('')}
    </tbody></table>
    <div class="d-sum"><div class="d-words">${esc(enWords(paid))}</div><div class="d-totals"><span class="gt">Amount received</span><span class="gt">฿${en(paid)}</span>${total - paid > 0.5 ? `<span>Balance due</span><span>${en(total - paid)}</span>` : ''}</div></div>
    <div class="d-sign"><div><div class="ln">Received by</div></div><div><div class="ln">Date</div></div></div>
    <div class="d-foot">${esc(S.settings.schoolName || 'Morpheus Academy')} · Thank you</div></div>`;
}
const docHTML = () => { const inv = docInv(); return inv ? (DOC.kind === 'receipt' ? receiptDoc(inv) : invoiceDoc(inv)) : ''; };
function docFileBase() { const inv = docInv(), s = studentById(inv.studentId); return `${DOC.kind === 'receipt' ? (inv.receiptNo || inv.number) : inv.number}-${(s?.name || '').replace(/\s+/g, '')}`; }
// in the app only (not on the invoice): subjects whose classes last month have no dates, and the file that brings them
function noDatesHint(inv) {
  const miss = (inv.sections || []).filter(sec => { const st = lastMonthStatement(inv, sec); return st && !st.dated; });
  if (!miss.length) return '';
  const pm = shiftMonth(inv.month, -1);
  return `<div class="banner" style="margin-bottom:10px"><b>ยังไม่มีวันที่เรียนของ${esc(thMonthLong(pm))}</b> (${esc(miss.map(s => s.subject).join(', '))}) บิลจึงแสดงแค่ยอดรวม · ไปที่หน้าบิลรายเดือน กด “สร้างบิลจากตารางเรียน” แล้วเลือกไฟล์รายคลาส <b>student-bills-${esc(pm)}-lines.csv</b> (ไฟล์ที่มีวันที่และเวลาเรียนทีละคลาส) แล้วเปิดบิลนี้อีกครั้ง</div>`;
}
function renderDocModal() {
  const inv = docInv(); if (!inv) { closeModal(); return toast('ไม่พบเอกสาร'); }
  openModal(`${modalHead(DOC.kind === 'receipt' ? 'ใบเสร็จ (Receipt)' : 'ใบแจ้งค่าเรียน (Tuition Fee Invoice)', esc(docFileBase()))}
    <div class="modal-b"><div class="toolbar"><button class="btn primary" data-act="doc-pdf">${I.dl}ดาวน์โหลด PDF</button><button class="btn" data-act="doc-png">${I.dl}รูป PNG (ส่ง LINE)</button><button class="btn" data-act="doc-copy" data-v="th">${I.copy}ข้อความไทย</button><button class="btn" data-act="doc-copy" data-v="en">${I.copy}ข้อความ EN</button>${DOC.kind === 'invoice' ? `<button class="btn ghost" data-act="inv-edit" data-id="${esc(inv.id)}">แก้ไขบิล</button>` : ''}</div>
    ${DOC.kind === 'receipt' ? '' : noDatesHint(inv)}<div id="doc-out"></div><div class="paper-wrap" id="paper-wrap"><div class="paper-scale" id="paper-scale">${docHTML()}</div></div></div>`, 'wide');
  fitPaper();
}
function fitPaper() { const w = $('#paper-wrap'), s = $('#paper-scale'); if (!w || !s) return; const p = s.firstElementChild, k = Math.min(1, (w.clientWidth - 32) / 794); s.style.transform = `scale(${k})`; s.style.height = (p.offsetHeight * k) + 'px'; s.style.width = (794 * k) + 'px'; }
window.addEventListener('resize', () => fitPaper());
async function capturePaper() {
  await Promise.all([loadLib('h2c'), ...(document.fonts ? ['300 15px Lexend', '400 15px Lexend', '500 15px Lexend', '600 15px Lexend', '700 15px Lexend', '500 21px "Lexend Giga"', '700 22px "Lexend Giga"', '400 11px "Lexend Giga"'].map(f => document.fonts.load(f).catch(() => null)) : [])]);
  if (document.fonts) await document.fonts.ready;
  const stage = $('#render-stage'); stage.innerHTML = docHTML(); const paper = stage.firstElementChild;
  const top = paper.getBoundingClientRect().top;
  const breaks = $$('tbody tr, tfoot tr, .d-sec-h, .d-sum, .d-pay, .d-sign, .d-parties, .d-head, .d-note, .d-remark > div', paper).map(el => el.getBoundingClientRect().bottom - top).sort((a, b) => a - b);
  const cssH = paper.offsetHeight;
  const canvas = await window.html2canvas(paper, { scale: 2, backgroundColor: '#ffffff', logging: false, windowWidth: 1200 });
  stage.innerHTML = '';
  return { canvas, breaks, cssH };
}
async function exportDoc(kind) {
  const btn = $(`[data-act="doc-${kind}"]`); if (btn) btn.disabled = true; const out = $('#doc-out');
  try {
    const { canvas, breaks, cssH } = await capturePaper(), name = docFileBase();
    if (kind === 'png') {
      const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
      if (await saveFile(name + '.png', blob) === false) out.innerHTML = `<div class="banner info">ดาวน์โหลดโดยตรงไม่ได้ในหน้าจอนี้ คลิกขวาหรือกดค้างที่รูปเพื่อบันทึก</div><img alt="เอกสาร" style="max-width:100%;border:1px solid var(--line);border-radius:8px;margin-top:8px" src="${canvas.toDataURL('image/png')}">`;
    } else {
      await loadLib('pdf');
      const pdf = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4', compress: true }), pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight();
      const k = canvas.width / 794, pageCss = ph / (pw / 794); let y = 0, page = 0;
      if (cssH > pageCss && cssH <= pageCss * 1.15) { // a little over one A4 page: shrink it onto one page rather than spilling a few lines
        const w = pw * pageCss / cssH; pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', (pw - w) / 2, 0, w, ph); y = cssH;
      }
      while (y < cssH - 1) {
        let end = Math.min(cssH, y + pageCss);
        if (end < cssH) { const b = breaks.filter(v => v > y + 40 && v <= end); if (b.length) end = b[b.length - 1]; }
        const sh = Math.round((end - y) * k), c = document.createElement('canvas'); c.width = canvas.width; c.height = sh;
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(canvas, 0, Math.round(y * k), canvas.width, sh, 0, 0, canvas.width, sh);
        if (page++) pdf.addPage(); pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pw, (end - y) * pw / 794); y = end;
      }
      if (await saveFile(name + '.pdf', pdf.output('blob')) === false) out.innerHTML = '<div class="banner">ดาวน์โหลด PDF ไม่ได้ในหน้าจอนี้ ลองเปิดใน claude.ai บนเบราว์เซอร์ หรือใช้ปุ่มรูป PNG</div>';
    }
  } catch (e) { console.error(e); toast('สร้างไฟล์ไม่สำเร็จ ตรวจการเชื่อมต่ออินเทอร์เน็ตแล้วลองใหม่'); }
  finally { if (btn) btn.disabled = false; }
}
function attendedText(inv, sec, lang) {
  const { pmKey, list, went } = lastMonthClasses(inv, sec); if (!list.length) return '';
  const hrs = r2(sum(went, x => +x.hours || 0));
  if (lang === 'en') return `\n   Completed in ${enMonth(pmKey)}: ${went.length ? `${went.map(x => toDate(x.date).getDate()).join(', ')} ${toDate(pmKey + '-01').toLocaleDateString('en-GB', { month: 'short' })} (${hrWord(hrs)})` : 'none'}`;
  return `\n   เรียนแล้วเดือน${thMonthLong(pmKey).split(' ')[0]}: ${went.length ? `${went.map(x => toDate(x.date).getDate()).join(', ')} ${toDate(pmKey + '-01').toLocaleDateString('th-TH', { month: 'short' })} (${went.length} ครั้ง ${fmt(hrs)} ชม.)` : 'ไม่มีคลาสที่เรียน'}`;
}
function docText(lang) {
  const inv = docInv(), s = studentById(inv.studentId) || {}, acc = accountById(inv.payToAccountId), school = S.settings.schoolName || 'Morpheus Academy', total = invTotal(inv);
  const prevM = shiftMonth(inv.month, -1);
  if (DOC.kind === 'receipt') return lang === 'en'
    ? `${school}: payment received for ${s.name}'s ${enMonthYear(inv.month)} tuition, ฿${en(invPaid(inv))}. Receipt ${inv.receiptNo}. Thank you!`
    : `${school} ได้รับค่าเรียนเดือน${thMonthLong(inv.month)} ของน้อง${s.name} จำนวน ${fmt(invPaid(inv))} บาท เรียบร้อยแล้ว (ใบเสร็จ ${inv.receiptNo}) ขอบคุณค่ะ`;
  const lines = (inv.sections || []).map(x => lang === 'en'
    ? `• ${x.subject} ${tName(x.teacherId)}: ${en(x.plannedHours)} hr × ${en(x.rate)} = ${en(secSub(x))} THB${attendedText(inv, x, 'en')}${Math.round(+x.carry || 0) ? `\n   ${x.carry > 0 ? `Less: Credit carried forward from ${enMonth(prevM)}${secCreditHours(x) ? ` (${hrWord(secCreditHours(x))})` : ''}: ${signed(-Math.round(x.carry))} THB` : `Add: Outstanding balance from ${enMonth(prevM)}: ${en(-Math.round(x.carry))} THB`}` : ''}`
    : `• ${x.subject} (${tName(x.teacherId)}) ${fmt(x.plannedHours)} ชม. × ${fmt(x.rate)} = ${fmt(secSub(x))} บาท${attendedText(inv, x, 'th')}${Math.round(+x.carry || 0) ? `\n   ${x.carry > 0 ? 'หักเครดิต' : 'บวกยอดค้าง'}จากเดือน${thMonthLong(prevM).split(' ')[0]}${secCreditHours(x) ? ` ${fmt(secCreditHours(x))} ชม.` : ''} ${fmt(Math.abs(Math.round(x.carry)))} บาท` : ''}`).join('\n');
  const extras = (inv.extras || []).map(x => `• ${x.label} ${lang === 'en' ? signed(x.amount) : fmt(x.amount) + ' บาท'}`).join('\n');
  return lang === 'en'
    ? `Tuition Fee Invoice – ${enMonthYear(inv.month)}\n${s.name} (${yearEn(s.year)})\n${lines}${extras ? '\n' + extras : ''}\nTotal Amount Due: ${en(Math.max(0, total))} THB (please pay by ${enDate(inv.dueDate)})${acc ? `\nPayable to ${acc.accountName} · ${BANK_LABEL[acc.bank] || acc.bank} ${acc.accountNo}` : ''}\nPlease send the payment slip here. Thank you – ${school}`
    : `แจ้งค่าเรียนเดือน${thMonthLong(inv.month)} ของน้อง${s.name}\n${lines}${extras ? '\n' + extras : ''}\nยอดชำระ ${fmt(Math.max(0, total))} บาท ภายใน ${thDate(inv.dueDate)}${acc ? `\nโอนเข้า ${BANK_LABEL[acc.bank] || acc.bank} ${acc.accountNo} ชื่อบัญชี ${acc.accountName}` : ''}\nโอนแล้วรบกวนส่งสลิปในแชทนี้ ขอบคุณค่ะ`;
}
function copyDocText(lang) {
  const t = docText(lang);
  const show = () => { $('#doc-out').innerHTML = `<label class="f">คัดลอกข้อความด้านล่าง<textarea class="input" rows="9" readonly>${esc(t)}</textarea></label>`; $('#doc-out textarea').select(); };
  try { navigator.clipboard.writeText(t).then(() => toast('คัดลอกแล้ว วางในแชท LINE ได้เลย'), show); } catch (e) { show(); }
}

/* ================= Excel export (one billing month) ================= */
async function exportXlsx(month) {
  try { await loadLib('xlsx'); } catch (e) { return toast('โหลดตัวสร้าง Excel ไม่ได้ ตรวจการเชื่อมต่อแล้วลองใหม่'); }
  const X = window.XLSX, wb = X.utils.book_new(), m = month || S.ui.month;
  const add = (name, rows) => { if (!rows.length) rows = [{ '': 'ไม่มีข้อมูล' }]; const ws = X.utils.json_to_sheet(rows); ws['!cols'] = Object.keys(rows[0]).map(k => ({ wch: Math.max(10, k.length + 4) })); X.utils.book_append_sheet(wb, ws, name); };
  const invs = S.invoices.filter(i => i.month === m).sort((a, b) => String(a.number).localeCompare(String(b.number)));
  const tIds = teachersSorted().map(t => t.id);
  add('บิล', invs.map(i => { const s = studentById(i.studentId) || {}; const row = { 'เลขที่บิล': i.number, 'ใบเสร็จ': i.receiptNo || '', 'นักเรียน': s.name, 'ชั้นปี': s.year, 'ครอบครัว': s.family || '' };
    tIds.forEach(t => { const secs = (i.sections || []).filter(x => x.teacherId === t); row[`${tName(t)} ชม.`] = sum(secs, x => x.plannedHours) || ''; row[`${tName(t)} บาท`] = r2(sum(secs, secSub)) || ''; });
    return { ...row, 'ยอดยกมา (−เครดิต/+ค้าง)': r2(-invCarry(i)), 'ปรับยอด': r2(invExtras(i)), 'ยอดชำระ': invTotal(i), 'รับแล้ว': invPaid(i), 'เช็คโดย': checkedBy(i).map(c => personName(c.id)).join(', '), ...Object.fromEntries(reviewers().map(r => [`ตรวจ ${r.name}`, reviewOf(i, r.k) ? '✓' : ''])), 'พร้อมส่ง': readyMark(i) ? '✓' : '', 'สถานะ': STATE_TH[payState(i)], 'ตรวจครบ': verified(i) ? 'ครบ' : '' }; }));
  add('รับเงิน', invs.flatMap(i => (i.payments || []).map(p => ({ 'วันที่โอน': p.date || '', 'เวลา': p.time || '', 'นักเรียน': studentById(i.studentId)?.name, 'บิล': i.number, 'ใบเสร็จ': i.receiptNo || '', 'โอนจาก': p.fromBank || '', 'เข้าบัญชี': accLabel(accountById(p.toAccountId)), 'ยอด': +p.amount || 0 }))));
  add('เครดิตรายวิชา', invs.flatMap(i => (i.sections || []).map(sec => { const L = ledgerRow(sec.courseId, m) || {}; return { 'นักเรียน': studentById(i.studentId)?.name, 'วิชา': sec.subject, 'ครู': tName(sec.teacherId), 'ชม.ที่จอง': sec.plannedHours, 'ชม.ที่คิดเงิน': chargedHours(sec), 'ยกมา': r2((L.opening || 0) + (L.adj || 0)), 'จ่ายเดือนนี้': r2(L.paid), 'คิดเงิน': r2(L.charged), 'ยกไป': r2(L.closing) }; })));
  add('คลาส', invs.flatMap(i => (i.sections || []).flatMap(sec => (sec.classes || []).map(c => ({ 'วันที่': c.date, 'เวลา': c.start ? `${c.start}-${c.end}` : '', 'นักเรียน': studentById(i.studentId)?.name, 'วิชา': sec.subject, 'ครู': tName(sec.teacherId), 'ชม.': c.hours, 'สถานะ': CLASS_STATUS[c.status]?.th, 'อยู่ในแผน': c.planned ? 'ใช่' : 'เพิ่ม', 'หมายเหตุ': c.note || '' })))));
  const buf = X.write(wb, { type: 'array', bookType: 'xlsx' });
  if (await saveFile(`${(S.settings.schoolName || 'MP').replace(/\s+/g, '')}-รายรับ-${m}.xlsx`, new Blob([buf])) === false) toast('ดาวน์โหลดไม่ได้ในหน้าจอนี้ เปิดใน claude.ai แล้วลองใหม่');
}
