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
    <div class="d-title"><h2>${title}</h2><div class="d-meta">${metaRows.map(([k, v]) => `<span>${k}</span><b>${esc(v)}</b>`).join('')}</div>${extra}</div></div>`;
}
function forBlock(inv) {
  const s = studentById(inv.studentId) || {};
  return `<div class="d-box"><div class="lbl">Invoice for</div><b>${esc(s.name || '')}</b><div>${esc(yearEn(s.year))}</div>${s.school ? `<div>${esc(s.school)}</div>` : ''}${s.parentName ? `<div>Parent: ${esc(s.parentName)}</div>` : ''}</div>`;
}
/* ---------- invoice ---------- */
const thb = n => `${en(n)} THB`, sthb = n => `${signed(n)} THB`;
const hr1 = h => { const r = r2(+h || 0); return Number.isInteger(r * 10) ? r.toFixed(1) : String(r); }; // 2.0 · 1.5 · 0.25
const hrWord = h => { const a = Math.abs(r2(+h || 0)); return `${hr1(h)} ${a > 0 && a <= 1 ? 'hour' : 'hours'}`; };
const timeRange = c => c.start ? ` (${esc(c.start)}–${esc(c.end)})` : '';
function yearPair(y) { // ['Year', '12'] · ['Grade', '11'] · ['Level', 'University']
  const v = String(y || ''), m = v.match(/^Yr\s*(\d+)$/i), g = v.match(/^G(?:rade)?\s*(\d+)$/i);
  return m ? ['Year', m[1]] : g ? ['Grade', g[1]] : v ? ['Level', /^uni/i.test(v) ? 'University' : v] : null;
}
const kvRows = rows => `<div class="kv">${rows.filter(r => r && r[1]).map(([k, v]) => `<span>${k}</span><b>${esc(v)}</b>`).join('')}</div>`;
function partiesBlock(inv) {
  const s = studentById(inv.studentId) || {}, acc = accountById(inv.payToAccountId);
  return `<div class="d-parties inv"><div class="d-box"><div class="lbl">Invoice For</div>${kvRows([['Student', s.name], yearPair(s.year), ['School', s.school], ['Parent', s.parentName]])}</div>
    <div class="d-box"><div class="lbl">Payable To</div>${acc ? kvRows([['Name', acc.accountName], ['Bank', BANK_LABEL[acc.bank] || acc.bank], ['Account No.', acc.accountNo]]) : '<div class="kv"><span>Account</span><b>–</b></div>'}</div></div>`;
}
const PAY_LABEL = { paid: ['Paid', 'paid'], partial: ['Partially Paid', 'partial'] };
function payStatusTag(inv) {
  const [txt, cls] = PAY_LABEL[payState(inv)] || ['Unpaid', 'unpaid'];
  return `<div class="d-status ${cls}">Payment Status: <b>${txt}</b></div><div class="d-req">This invoice is a payment request, not a receipt.</div>`;
}
// One class from last month at the real hourly price (e.g. 1,300 per hour): charged classes count toward "Total Hours Used";
// a late cancellation reads Cancelled and is still charged; cancellations with notice show "—". The credit is not drawn
// down class by class: the month's total is taken from the prepaid credit once, in the Credit Summary.
function classRowHTML(c, rate) {
  const st = CLASS_STATUS[c.status] || CLASS_STATUS.completed, h = +c.hours || 0, tutor = /tutor/i.test(c.note || '');
  const label = c.status === 'late_cancel' ? 'Cancelled' : c.status === 'cancelled' ? (tutor ? 'Cancelled by tutor' : 'Cancelled (credit kept)') : c.date && c.date > todayISO() ? 'Scheduled' : c.status === 'added' ? 'Completed (extra class)' : 'Completed';
  return st.charge
    ? `<tr><td>${esc(enDay(c.date))}${timeRange(c)}</td><td>${label}</td><td class="n">${hr1(h)}</td><td class="n">${en(rate)}</td><td class="n">${en(h * rate)}</td></tr>`
    : `<tr class="free"><td>${esc(enDay(c.date))}${timeRange(c)}</td><td>${label}</td><td class="n">—</td><td class="n">${en(rate)}</td><td class="n">—</td></tr>`;
}
const ACT_COLS = '<colgroup><col><col style="width:29%"><col style="width:9%"><col style="width:18%"><col style="width:16%"></colgroup>';
const PLAN_COLS = '<colgroup><col><col style="width:9%"><col style="width:18%"><col style="width:16%"></colgroup>';
function statementHTML(inv, sec) {
  const prev = (ledgers()[sec.courseId] || []).filter(x => x.month < inv.month).pop();
  if (!prev) return '';
  const course = courseById(sec.courseId) || {};
  const pm = enMonth(prev.month), nm = enMonth(inv.month), rows = [];
  if (prev.usage?.list?.length) rows.push(...prev.usage.list.map(c => classRowHTML(c, prev.rate))); // class by class from the timetable
  else if (prev.usage) { // timetable totals only (summary file, no dates)
    const u = prev.usage, line = (label, st, h) => h > 0.0001 ? `<tr><td>${label}</td><td>${st}</td><td class="n">${hr1(h)}</td><td class="n">${en(prev.rate)}</td><td class="n">${en(h * prev.rate)}</td></tr>` : '';
    rows.push(line('Classes taught', 'Completed', u.taught), line('Cancelled classes', 'Cancelled', u.late), line('Classes not yet held', 'Scheduled', u.pending));
    if (u.cancelled > 0.0001) rows.push(`<tr class="free"><td>Cancelled with notice (${hrWord(u.cancelled)})</td><td>Cancelled (credit kept)</td><td class="n">—</td><td class="n">${en(prev.rate)}</td><td class="n">—</td></tr>`);
  }
  for (const { sec: ps } of prev.usage ? [] : prev.items) { // no timetable that month: the bill's own classes at the real hourly price
    const r = realRate(course, ps.rate);
    rows.push(...[...(ps.classes || [])].sort((a, b) => String(a.date).localeCompare(String(b.date))).map(c => classRowHTML(c, r)));
    const rest = Math.max(0, (+ps.plannedHours || 0) - plannedClassHours(ps));
    if (rest > 0.001) rows.push(`<tr><td>${(ps.classes || []).length ? 'Other booked classes' : 'Booked classes (dates not recorded)'}</td><td>Completed</td><td class="n">${hr1(rest)}</td><td class="n">${en(r)}</td><td class="n">${en(rest * r)}</td></tr>`);
  }
  // the teacher's money in whole baht: prepaid credit − tuition used = balance carried (the lines always add up)
  const bal = Math.round(prev.closing), used = Math.round(prev.charged), credit = bal + used, pos = bal >= 0;
  const booked = r2(sum(prev.items, x => +x.sec.plannedHours || 0)); // hours booked (and prepaid) on last month's bill
  return `<div class="d-cap act">${esc(pm)} Classes Completed &amp; Credit Summary</div>
  <table class="d-t sm act">${ACT_COLS}<thead><tr><th>Date</th><th>Status</th><th class="n">Hours</th><th class="n">Rate (THB)</th><th class="n">Amount (THB)</th></tr></thead><tbody>${rows.join('') || `<tr class="free"><td colspan="5">No classes in ${esc(pm)}</td></tr>`}</tbody>
    <tfoot><tr class="tot"><td colspan="2">Total Hours Used</td><td class="n">${hr1(prev.chargedHrs)}</td><td></td><td class="n">${en(used)}</td></tr></tfoot></table>
  <div class="d-explain">The total above has been deducted from the prepaid tuition credit.</div>
  <table class="d-t sm act credit"><colgroup><col><col style="width:31%"></colgroup><thead><tr><th>${esc(pm)} Credit Summary</th><th class="n">Amount</th></tr></thead><tbody>
    <tr><td>${credit < 0 ? `Outstanding Balance before ${esc(pm)}` : `Prepaid Tuition Credit${booked > 0 ? ` (${hrWord(booked)})` : ''}`}</td><td class="n">${thb(credit)}</td></tr>
    <tr><td>${esc(pm)} Tuition Used (${hrWord(prev.chargedHrs)})</td><td class="n">${sthb(-used)}</td></tr>
    <tr class="bal${pos ? '' : ' neg'}"><td>${pos ? `Balance Carried Forward to ${esc(nm)}` : `Outstanding Balance Carried Forward to ${esc(nm)}`}<div class="sub">${pos ? `Credit from ${esc(pm)}, deducted from this subject’s ${esc(nm)} tuition` : `Unpaid balance from ${esc(pm)}, added to this subject’s ${esc(nm)} tuition`}</div></td><td class="n">${thb(bal)}</td></tr></tbody></table>
`;
}
// a bill from the timetable file: last month's classes in this subject, from the class-by-class timetable file imported
// for that month (ข้อมูลหลัก › นำเข้าข้อมูล, or the bills page's file button), and the hours left over, as the bill's file
// gives them ("Credit from previous month (hours)")
const ST_COLS = '<colgroup><col style="width:21%"><col style="width:19%"><col><col style="width:12%"></colgroup>';
const enWeekDay = iso => toDate(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); // Mon 2 Nov 2026
const nowKey = () => { const d = new Date(); return `${isoOf(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
// a class whose time is over counts as completed unless the timetable file recorded a cancellation
const classOver = x => !!x.date && `${x.date}T${x.end || x.start || '23:59'}` <= nowKey();
function classLabel(x) {
  if (x.status === 'late_cancel') return 'Late cancellation (charged)';
  if (x.status === 'cancelled') return /tutor/i.test(x.note || '') ? 'Cancelled by tutor' : 'Cancelled with notice (credit kept)';
  if (!classOver(x)) return 'Scheduled';
  return x.status === 'added' ? 'Completed (extra class)' : 'Completed';
}
const attended = x => !['late_cancel', 'cancelled'].includes(x.status) && classOver(x);
// last month's classes for one course of a bill from the timetable (usage of that month, class by class)
function lastMonthClasses(inv, sec) {
  const pmKey = shiftMonth(inv.month, -1), u = S.usage.find(x => (x.month || x.id) === pmKey), ur = u && u.rows ? u.rows[sec.courseId] : null;
  const list = ur && Array.isArray(ur.list) ? [...ur.list].sort((a, b) => `${a.date} ${a.start || ''}`.localeCompare(`${b.date} ${b.start || ''}`)) : [];
  return { pmKey, ur, list, went: list.filter(attended) };
}
// a bill from the timetable file: every class booked last month in this subject (from the class-by-class timetable file
// imported for that month: ข้อมูลหลัก › นำเข้าข้อมูล, or the bills page's file button) with what happened, so parents can
// check the days attended; then the hours left over, as the bill's file gives them ("Credit from previous month (hours)")
function creditHTML(inv, sec) {
  const { pmKey, ur, list, went } = lastMonthClasses(inv, sec), pm = enMonth(pmKey), nm = enMonth(inv.month);
  const c = Math.round(+sec.carry || 0), h = secCreditHours(sec);
  if (!ur && c <= 0) return '';
  const charged = x => (CLASS_STATUS[x.status] || CLASS_STATUS.completed).charge;
  const rows = list.map(x => `<tr class="${attended(x) ? 'went' : charged(x) ? '' : 'free'}"><td>${esc(enWeekDay(x.date))}</td><td>${x.start ? `${esc(x.start)}–${esc(x.end)}` : ''}</td><td>${classLabel(x)}</td><td class="n">${charged(x) ? hr1(x.hours) : '—'}</td></tr>`);
  if (ur && !list.length) { // only totals for that month (summary file, no dates)
    const line = (l, st, v) => +v > 0.0001 ? `<tr><td colspan="2">${l}</td><td>${st}</td><td class="n">${hr1(v)}</td></tr>` : '';
    rows.push(line('Classes taught', 'Completed', ur.taught), line('Late cancellations', 'Late cancellation (charged)', ur.late), line('Other booked classes', 'Completed', ur.pending));
    if (+ur.cancelled > 0.0001) rows.push(`<tr class="free"><td colspan="2">Cancelled with notice (${hrWord(ur.cancelled)})</td><td>Cancelled with notice (credit kept)</td><td class="n">—</td></tr>`);
  }
  const used = ur ? r2(list.length ? sum(list.filter(charged), x => +x.hours || 0) : (+ur.taught || 0) + (+ur.late || 0) + (+ur.pending || 0)) : 0;
  const wentH = r2(sum(went, x => +x.hours || 0));
  return `<div class="d-cap act">${esc(pm)} ${ur ? 'Attendance &amp; Remaining Hours' : 'Remaining Hours'}</div>
  ${list.length ? `<div class="d-went"><b>Completed in ${esc(pm)}:</b> ${went.length ? `${went.map(x => esc(toDate(x.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }))).join(', ')} ${esc(toDate(pmKey + '-01').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }))} <span>(${went.length} ${went.length === 1 ? 'class' : 'classes'}, ${hrWord(wentH)})</span>` : 'no classes completed'}</div>` : ''}
  <table class="d-t sm act">${ST_COLS}${ur ? `<thead><tr><th>Date</th><th>Time</th><th>Status</th><th class="n">Hours</th></tr></thead><tbody>${rows.join('') || `<tr class="free"><td colspan="4">No classes booked in ${esc(pm)}</td></tr>`}</tbody>` : ''}
    <tfoot>${ur ? `<tr class="tot"><td colspan="3">Total Hours Used in ${esc(pm)}</td><td class="n">${hr1(used)}</td></tr>` : ''}
    <tr class="tot rem"><td colspan="3">Hours Remaining, carried forward to ${esc(nm)}<div class="sub">${c > 0 ? `${h ? `${hrWord(h)} × ${en(sec.rate)} = ` : ''}${en(c)} THB, deducted from this subject’s ${esc(nm)} tuition` : 'No unused hours from ' + esc(pm)}</div></td><td class="n">${c > 0 ? (h ? hr1(h) : '—') : '0.0'}</td></tr></tfoot></table>
`;
}
function planHTML(inv, sec) {
  const planned = (sec.classes || []).filter(c => c.planned);
  const rest = r2((+sec.plannedHours || 0) - plannedClassHours(sec));
  const rows = planned.map(c => `<tr><td>${esc(enDay(c.date))}${timeRange(c)}</td><td class="n">${hr1(c.hours)}</td><td class="n">${en(sec.rate)}</td><td class="n">${en(c.hours * sec.rate)}</td></tr>`);
  if (rest > 0.001) rows.push(`<tr><td>${planned.length ? 'Additional Booked Hours' : 'Booked Tuition Hours'}</td><td class="n">${hr1(rest)}</td><td class="n">${en(sec.rate)}</td><td class="n">${en(rest * sec.rate)}</td></tr>`);
  if (rest < -0.001) rows.push(`<tr><td>Adjustment to booked hours</td><td class="n">${hr1(rest)}</td><td class="n">${en(sec.rate)}</td><td class="n">${en(rest * sec.rate)}</td></tr>`);
  return `<div class="d-cap plan">${esc(enMonth(inv.month))} Planned Classes</div>
  <table class="d-t sm plan">${PLAN_COLS}<thead><tr><th>Description</th><th class="n">Hours</th><th class="n">Rate per Hour (THB)</th><th class="n">Amount (THB)</th></tr></thead><tbody>${rows.join('')}</tbody>
  <tfoot><tr class="tot"><td>Total Planned Hours</td><td class="n">${hr1(sec.plannedHours)}</td><td></td><td class="n">${en(secSub(sec))}</td></tr></tfoot></table>
`;
}
// Notes are left for the admin to write per invoice: only the invoice's own note is printed (no automatic lines)
function invoiceNotes(inv) {
  const t = String(inv.note || '').trim();
  return t ? [esc(t)] : [];
}
function paySummary(inv) {
  const secs = inv.sections || [], multi = secs.length > 1, m = enMonth(inv.month), pm = enMonth(shiftMonth(inv.month, -1));
  const total = invTotal(inv), paid = invPaid(inv), row = (k, v, cls = '') => `<div class="ps-r${cls}"><span>${k}</span><span>${v}</span></div>`;
  const carryRow = s => { const c = Math.round(+s.carry || 0), h = secCreditHours(s); return c > 0 ? row(`Less: Credit Carried Forward from ${esc(pm)}${h ? ` (${hrWord(h)})` : ''}`, sthb(-c)) : c < 0 ? row(`Add: Outstanding Balance from ${esc(pm)}`, thb(-c)) : ''; };
  const body = multi
    ? secs.map(s => { const c = Math.round(+s.carry || 0); return `<div class="ps-g">${esc(s.subject)} – ${esc(tName(s.teacherId))}</div>${row(`${esc(m)} Tuition`, thb(secSub(s)))}${carryRow(s)}${row('Subtotal', thb(secSub(s) - c), ' sub')}`; }).join('')
    : row(`${esc(m)} Tuition`, thb(invSub(inv))) + (secs[0] ? carryRow(secs[0]) : '');
  return `<div class="d-paysum"><div class="ps-h">Payment Summary</div>${body}
    ${(inv.extras || []).map(x => row(esc(x.label), sthb(x.amount))).join('')}
    <div class="ps-total"><span>TOTAL AMOUNT DUE</span><span>${thb(Math.max(0, total))}</span></div>
    ${total < -0.005 ? row('Credit remaining after this invoice', thb(-total)) : ''}
    ${paid > 0.005 && total > 0.005 ? row('Paid to date', thb(paid)) + (total - paid > 0.5 ? row('<b>Balance due</b>', `<b>${thb(total - paid)}</b>`) : '') : ''}</div>`;
}
function invoiceDoc(inv) {
  const notes = invoiceNotes(inv);
  return `<div class="paper auto inv">
    ${headBlock('Tuition Fee Invoice', [['Invoice No.', inv.number], ['Invoice Date', enDate(inv.issueDate)], ['Payment Due Date', enDate(inv.dueDate)]], '<div class="d-req">This invoice is a payment request, not a receipt.</div>')}
    ${partiesBlock(inv)}
    ${(inv.sections || []).map(sec => `<div class="d-sec"><div class="d-sec-h"><b>${esc(sec.subject)} ${esc(tName(sec.teacherId))}</b><div class="d-sec-meta">${secQual(sec) ? `<div><i>Level</i><span>${esc(secQual(sec))}</span></div>` : ''}<div><i>Month</i><span>${esc(enMonthYear(inv.month))}</span></div><div><i>Rate</i><span>${en(sec.rate)} THB per hour</span></div></div></div>${fromTimetable(inv) ? creditHTML(inv, sec) : statementHTML(inv, sec)}${planHTML(inv, sec)}</div>`).join('')}
    <div class="d-sum">${notes.length ? `<div class="d-remark"><div class="lbl">Notes</div>${notes.map(n => `<div>${n}</div>`).join('')}</div>` : '<div></div>'}${paySummary(inv)}</div>
    <div class="d-foot">${esc(S.settings.schoolName || 'Morpheus Academy')} · Thank you</div></div>`;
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
function renderDocModal() {
  const inv = docInv(); if (!inv) { closeModal(); return toast('ไม่พบเอกสาร'); }
  openModal(`${modalHead(DOC.kind === 'receipt' ? 'ใบเสร็จ (Receipt)' : 'ใบแจ้งค่าเรียน (Tuition Fee Invoice)', esc(docFileBase()))}
    <div class="modal-b"><div class="toolbar"><button class="btn primary" data-act="doc-pdf">${I.dl}ดาวน์โหลด PDF</button><button class="btn" data-act="doc-png">${I.dl}รูป PNG (ส่ง LINE)</button><button class="btn" data-act="doc-copy" data-v="th">${I.copy}ข้อความไทย</button><button class="btn" data-act="doc-copy" data-v="en">${I.copy}ข้อความ EN</button>${DOC.kind === 'invoice' ? `<button class="btn ghost" data-act="inv-edit" data-id="${esc(inv.id)}">แก้ไขบิล</button>` : ''}</div>
    <div id="doc-out"></div><div class="paper-wrap" id="paper-wrap"><div class="paper-scale" id="paper-scale">${docHTML()}</div></div></div>`, 'wide');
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
  if (!fromTimetable(inv)) return '';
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
    return { ...row, 'ยอดยกมา (−เครดิต/+ค้าง)': r2(-invCarry(i)), 'ปรับยอด': r2(invExtras(i)), 'ยอดชำระ': invTotal(i), 'รับแล้ว': invPaid(i), 'เช็คโดย': checkedBy(i).map(c => personName(c.id)).join(', '), 'สถานะ': STATE_TH[payState(i)], 'ตรวจครบ': verified(i) ? 'ครบ' : '' }; }));
  add('รับเงิน', invs.flatMap(i => (i.payments || []).map(p => ({ 'วันที่โอน': p.date || '', 'เวลา': p.time || '', 'นักเรียน': studentById(i.studentId)?.name, 'บิล': i.number, 'ใบเสร็จ': i.receiptNo || '', 'โอนจาก': p.fromBank || '', 'เข้าบัญชี': accLabel(accountById(p.toAccountId)), 'ยอด': +p.amount || 0 }))));
  add('เครดิตรายวิชา', invs.flatMap(i => (i.sections || []).map(sec => { const L = ledgerRow(sec.courseId, m) || {}; return { 'นักเรียน': studentById(i.studentId)?.name, 'วิชา': sec.subject, 'ครู': tName(sec.teacherId), 'ชม.ที่จอง': sec.plannedHours, 'ชม.ที่คิดเงิน': chargedHours(sec), 'ยกมา': r2((L.opening || 0) + (L.adj || 0)), 'จ่ายเดือนนี้': r2(L.paid), 'คิดเงิน': r2(L.charged), 'ยกไป': r2(L.closing) }; })));
  add('คลาส', invs.flatMap(i => (i.sections || []).flatMap(sec => (sec.classes || []).map(c => ({ 'วันที่': c.date, 'เวลา': c.start ? `${c.start}-${c.end}` : '', 'นักเรียน': studentById(i.studentId)?.name, 'วิชา': sec.subject, 'ครู': tName(sec.teacherId), 'ชม.': c.hours, 'สถานะ': CLASS_STATUS[c.status]?.th, 'อยู่ในแผน': c.planned ? 'ใช่' : 'เพิ่ม', 'หมายเหตุ': c.note || '' })))));
  const buf = X.write(wb, { type: 'array', bookType: 'xlsx' });
  if (await saveFile(`${(S.settings.schoolName || 'MP').replace(/\s+/g, '')}-รายรับ-${m}.xlsx`, new Blob([buf])) === false) toast('ดาวน์โหลดไม่ได้ในหน้าจอนี้ เปิดใน claude.ai แล้วลองใหม่');
}
