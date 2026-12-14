/* ================= modal framework ================= */
let ED = null;
function openModal(html, cls = '') {
  $('#modal-root').innerHTML = `<div class="modal-bg"><div class="modal ${cls}" role="dialog" aria-modal="true">${html}</div></div>`;
  const first = $('#modal-root .modal-b input:not([type=checkbox]), #modal-root .modal-b select');
  if (first && !('ontouchstart' in window)) first.focus({ preventScroll: true });
}
function closeModal() { $('#modal-root').innerHTML = ''; ED = null; }
const modalHead = (t, sub = '') => `<div class="modal-h"><div><h2>${t}</h2>${sub ? `<div class="muted small">${sub}</div>` : ''}</div><button class="x" data-act="close" aria-label="ปิด">×</button></div>`;
const opt = (v, l, sel) => `<option value="${esc(v)}" ${sel ? 'selected' : ''}>${esc(l)}</option>`;
const WEEKDAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
function confirmBox(msg, okLabel, onOk, back) {
  openModal(`${modalHead('ยืนยัน')}<div class="modal-b"><p style="margin:0">${msg}</p></div><div class="modal-f"><div class="r"><button class="btn" id="cf-no">ยกเลิก</button><button class="btn danger" id="cf-ok">${okLabel}</button></div></div>`, 'narrow');
  $('#cf-no').onclick = () => (back ? back() : closeModal());
  $('#cf-ok').onclick = async () => { $('#cf-ok').disabled = true; try { await onOk(); } catch (e) { $('#cf-ok').disabled = false; } };
}
async function saveWithRetry(coll, id, data) {
  for (let a = 0; a < 4; a++) {
    try { if (DB) await DB.collection(coll).doc(id).set(stamp(coll, id, data)); else await store.set(coll, id, data); return; }
    catch (e) { if (e && ['resource_exhausted', 'unavailable'].includes(e.code) && a < 3) { await new Promise(r => setTimeout(r, 1500 * (a + 1))); continue; } handleWriteError(e); throw e; }
  }
}

/* ================= invoice editor ================= */
function lastPlannedHours(courseId, month) {
  const prev = S.invoices.filter(i => i.month < month).flatMap(i => (i.sections || []).filter(s => s.courseId === courseId).map(s => ({ m: i.month, h: s.plannedHours }))).sort((a, b) => a.m.localeCompare(b.m));
  return prev.length ? prev[prev.length - 1].h : 4;
}
function newSection(course, month) {
  return { courseId: course.id, subject: course.subject, teacherId: course.teacherId, rate: courseRate(course), qual: qualName(course), plannedHours: lastPlannedHours(course.id, month), classes: [], carry: balanceBefore(course.id, month) };
}
function applyDraftPrices(d) { // a draft charges each course's current qualification price
  d.sections.forEach(x => { const c = courseById(x.courseId), q = c && courseQual(c), price = c ? courseRate(c) : 0; if (q && price && !x.rateManual) { x.rate = price; x.qual = q.name; } });
}
/* A bill by hand (บิลใหม่): the student can be typed in (someone new, e.g. a trial class): board, year and qualification
   are chosen for them, subjects come from the class planner's list, and classes are picked by date, start and end. The
   student and the new subjects are added to the app when the bill is saved. */
const SUBJECT_LIST = ['Mathematics', 'Additional Mathematics', 'Further Mathematics', 'Physics', 'Chemistry', 'Biology', 'Combined Science', 'Science', 'English Language', 'English Literature', 'English as a Second Language', 'Economics', 'Business', 'Accounting', 'Computer Science', 'Psychology', 'Geography', 'History', 'Thai', 'Chinese'];
const subjectChoices = () => uniq(SUBJECT_LIST.concat((S.settings.subjects || []).filter(x => !SUBJECT_LIST.some(y => sameSubj(x, y)))));
const appSubject = name => (S.settings.subjects || []).find(x => sameSubj(x, name)) || name; // "Mathematics" is the school's "Maths"
const stuPick = x => `${x.name} · ${yearEn(x.year)}`;
const DAY_TIMES = (() => { const a = []; for (let m = 0; m <= 24 * 60; m += 15) a.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`); return a; })();
const timeSelect = (key, v, label) => `<select class="input tsel" data-c="${key}" aria-label="${label}"><option value="">--:--</option>${uniq(DAY_TIMES.concat(v ? [v] : [])).sort().map(t => opt(t, t, t === v)).join('')}</select>`;
const spanHours = (a, b) => { if (!a || !b) return 0; const m = s => +s.slice(0, 2) * 60 + +s.slice(3, 5); let x = m(b) - m(a); if (x <= 0) x += 24 * 60; return r2(x / 60); };
function qualOptLabel(q, board) { // "IGCSE (Year 9–11)", as the class planner shows it
  if (/\(/.test(q.name)) return q.name;
  const ys = (q.years || []).map(y => +String(y).replace(/\D/g, '')).filter(n => n > 0).sort((a, b) => a - b);
  if (!ys.length) return q.name;
  return `${q.name} (${board === 'US' ? 'Grade' : 'Year'} ${ys[0]}${ys.length > 1 ? '–' + ys[ys.length - 1] : ''})`;
}
const qualSelect = (attr, board, sel) => `<select class="input" ${attr}><option value="">Not set</option>${(pricing()[board] || []).map(q => opt(q.id, qualOptLabel(q, board), q.id === sel)).join('')}</select>`;
const edBoard = () => ED.newStu ? ED.newStu.board : stuBoard(studentById(ED.d.studentId) || {});
function newSubjectHTML() { // add a subject the student has no course for yet
  const board = edBoard(), stu = ED.newStu || studentById(ED.d.studentId), a = ED.add ||= { subject: '', teacherId: '', qualId: inferQualId(stu) };
  return `<div class="sect add-subj"><h3><span>เพิ่มวิชา${ED.newStu ? '' : 'ใหม่'}</span></h3><div class="grid4">
    <label class="f">Subject<select class="input" data-add="subject"><option value="">Choose a subject</option>${subjectChoices().map(x => opt(x, x, x === a.subject)).join('')}</select></label>
    <label class="f">ครู<select class="input" data-add="teacherId"><option value="">— เลือกครู —</option>${teachersSorted().map(t => opt(t.id, `${t.name}${t.subject ? ' · ' + t.subject : ''}`, t.id === a.teacherId)).join('')}</select></label>
    <label class="f">Qualification${qualSelect('data-add="qualId"', board, a.qualId)}</label>
    <div class="f" style="justify-content:flex-end"><button class="btn" data-act="sec-new">${I.plus}เพิ่มวิชานี้ในบิล</button></div></div></div>`;
}
function newStudentHTML() {
  const n = ED.newStu, years = BOARD_YEARS[n.board] || [];
  return `<div class="new-stu"><div class="small"><b>นักเรียนใหม่ / ทดลองเรียน: ${esc(n.name)}</b> <span class="muted">· เพิ่มในรายชื่อนักเรียนเมื่อบันทึกบิล</span></div>
    <div class="grid4"><label class="f">Exam board<select class="input" data-ns="board">${Object.entries(BOARDS).map(([k, l]) => opt(k, l, k === n.board)).join('')}</select></label>
      <label class="f">${n.board === 'US' ? 'Grade' : 'Year'}<select class="input" data-ns="year">${years.map(y => opt(y, yearEn(y), y === n.year)).join('')}</select></label>
      <label class="f">Qualification${qualSelect('data-ns="qualId"', n.board, n.qualId)}</label>
      <label class="f">ผู้ปกครอง / เบอร์โทร (ไม่บังคับ)<input class="input" data-ns="parentName" value="${esc(n.parentName || '')}"></label></div></div>`;
}
function invoiceEditor(id, month, studentId) {
  const src = id ? S.invoices.find(i => i.id === id) : null;
  const m = src ? src.month : (month || nextBillingMonth());
  const d = src ? JSON.parse(JSON.stringify(src)) : { studentId: studentId || '', month: m, issueDate: `${m}-${pad(S.settings.issueDay || 1)}`, dueDate: `${m}-${pad(S.settings.dueDay || 3)}`, sections: [], extras: [], payToAccountId: '', status: 'draft', payments: [], checks: { admin: false }, note: '' };
  ED = { kind: 'invoice', id: src ? src.id : null, d, wasDraft: !src || src.status === 'draft', baseAt: (src && src.editedAt) || '', newStu: null, add: null };
  ED.stuText = d.studentId && studentById(d.studentId) ? stuPick(studentById(d.studentId)) : '';
  if (ED.wasDraft && !fromTimetable(d)) applyDraftPrices(d);
  if (!src && d.studentId) fillSections();
  openModal(invoiceHTML(), 'wide'); bindInvoice(); fitAll($('#ed-paper'));
}
function fillSections() {
  const d = ED.d; d.sections = coursesOf(d.studentId).filter(c => c.active !== false).map(c => newSection(c, d.month));
  d.payToAccountId = defaultPayTo(d.sections);
}
/* The editor shows the classes the invoice shows, to change them: this month's booked days (blue) from the uploaded
   class-by-class timetable when the bill has none, and last month's classes (green). Left unchanged they are not stored
   on the bill (the invoice keeps reading the timetable). */
function edInit(d) {
  for (const sec of d.sections || []) {
    if (sec._edInit) continue; sec._edInit = true;
    if (!(sec.classes || []).length && !sec.noDates && sec.courseId) {
      const u = usageOf(sec.courseId, d.month);
      if (u && u.list && u.list.length) { sec.classes = JSON.parse(JSON.stringify(u.list)).map(c => ({ note: '', ...c, planned: true })); sec._clsAuto = true; }
    }
    if (!Array.isArray(sec.prevClasses)) { sec.prevClasses = prevSourceClasses(d, sec); sec._prevAuto = true; }
  }
}
// last month's classes as the invoice shows them, to edit on this bill
function prevSourceClasses(d, sec) {
  const pm = shiftMonth(d.month, -1), u = sec.courseId ? usageOf(sec.courseId, pm) : null;
  if (u) return JSON.parse(JSON.stringify(u.list || []));
  if (sec.courseId && prevBillClasses(d, sec).length) return JSON.parse(JSON.stringify(prevBillClasses(d, sec))); // last month's bill, sent or not
  const prev = sec.courseId ? (ledgers()[sec.courseId] || []).find(x => x.month === pm) : null;
  return prev ? JSON.parse(JSON.stringify(prev.items.flatMap(({ sec: ps }) => ps.classes || []))) : [];
}
// booked hours with no date yet: the "Booked hours (schedule to be confirmed)" line
const restOf = sec => Math.max(0, r2((+sec.plannedHours || 0) - bookedRowHours(sec)));
// a booked class changed: the bill's booked hours follow its classes; the hours without a date stay as they were unless
// fn returns what they become
function editPlan(sec, fn) {
  const keep0 = restOf(sec); sec.classes ||= [];
  const r = fn(keep0), keep = r === undefined ? keep0 : Math.max(0, r);
  sec._clsAuto = false; sec.classes.forEach(c => { c.planned = true; });
  if (sec.classes.length) delete sec.noDates; else sec.noDates = true; // no booked days: the timetable's are not shown either
  sec.plannedHours = r2(bookedRowHours(sec) + keep);
}
// "5 Nov (15:00-17:00)", "Thu 5 Nov 15:00–17:00", "5 พ.ย.", "5/11", "2026-11-05", "5": a class's day and time typed on the
// bill; the year is the one nearest the bill's month (Thai month names: MON_TH, planner.js)
const MON_EN = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function parseClassDesc(v, month) {
  const s = String(v || '').trim(); if (!s) return null;
  const tm = s.match(/(\d{1,2})[:.](\d{2})\s*(?:-|–|—|to|ถึง)\s*(\d{1,2})[:.](\d{2})/i);
  const rest = (tm ? s.replace(tm[0], ' ') : s).replace(/[(),]/g, ' ').replace(/^\s*(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?\s*/i, '').replace(/\s+/g, ' ').trim();
  let y = 0, mo = 0, dd = 0, m;
  if ((m = rest.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [y, mo, dd] = [+m[1], +m[2], +m[3]];
  else if ((m = rest.match(/^(\d{1,2})\s*([a-z]{3,}|[ก-๙.]+)\.?(?:\s+(\d{4}))?$/i))) { const w = m[2].toLowerCase().replace(/\./g, ''); mo = MON_EN[w.slice(0, 3)] || MON_TH[w] || 0; dd = +m[1]; y = m[3] ? +m[3] : 0; if (y > 2400) y -= 543; }
  else if ((m = rest.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/))) [dd, mo, y] = [+m[1], +m[2], m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : 0];
  else if ((m = rest.match(/^(\d{1,2})$/))) [dd, mo] = [+m[1], +month.slice(5, 7)];
  else return null;
  if (!mo) return null;
  if (!y) { const y0 = +month.slice(0, 4), base = y0 * 12 + +month.slice(5, 7); y = [y0 - 1, y0, y0 + 1].sort((a, b) => Math.abs(a * 12 + mo - base) - Math.abs(b * 12 + mo - base))[0]; }
  if (mo > 12 || dd < 1 || dd > monthDays(`${y}-${pad(mo)}`)) return null;
  return { date: `${y}-${pad(mo)}-${pad(dd)}`, start: tm ? `${pad(tm[1])}:${tm[2]}` : '', end: tm ? `${pad(tm[3])}:${tm[4]}` : '' };
}
const numIn = v => { const n = parseFloat(String(v ?? '').replace(/[,\s฿]/g, '')); return isFinite(n) ? n : 0; };
function setClassField(x, f, v, month) {
  if (f === 'desc') {
    const r = parseClassDesc(v, month), t = String(v || '').trim();
    if (r) { const was = `${x.start || ''}-${x.end || ''}`; Object.assign(x, r); delete x.desc; if (r.start && r.end && `${r.start}-${r.end}` !== was) x.hours = spanHours(r.start, r.end); }
    else if (t) x.desc = t; else delete x.desc;
  } else if (f === 'hours') x.hours = Math.abs(numIn(v));
  else if (f === 'rate' || f === 'amt') { if (String(v).trim() === '') delete x[f]; else x[f] = Math.abs(numIn(v)); }
  else if (f === 'status') { x.status = v; if (v !== 'other') delete x.statusText; if (v !== 'tutor_cancel' && /tutor/i.test(x.note || '')) x.note = ''; }
  else if (f === 'statusText') x.statusText = v;
}
// one field of the bill changed (data-k: f.* bill, s.{i}.* subject, pc.{i}.{j}.* last month's class, c.{i}.{j}.* booked
// class, x.{i}.* adjustment); true when the bill must be drawn again
function edSet(k, v) {
  const d = ED.d, p = k.split('.'), sec = ['s', 'pc', 'c'].includes(p[0]) ? d.sections[+p[1]] : null;
  if (p[0] === 'f') {
    const f = p[1];
    if (f === 'issueDate' || f === 'dueDate') { const r = parseClassDesc(v, d.month); if (r) d[f] = r.date; else toast('พิมพ์วันที่แบบ 1 December 2026'); }
    else if (f === 'billName' || f === 'billYear') { if (String(v).trim()) d[f] = v; else delete d[f]; }
    else d[f] = f === 'number' ? String(v).trim() : v;
    return f === 'payToAccountId';
  }
  if (p[0] === 'x') { const x = d.extras[+p[1]]; if (p[2] === 'amount') x.amount = numIn(v); else x.label = v; return false; }
  if (p[0] === 's') {
    const f = p[2];
    if (f === 'subject' || f === 'qual') sec[f] = v;
    else if (f === 'teacherId') { sec.teacherId = v; return true; }
    else if (f === 'planLabel') { if (String(v).trim()) sec.planLabel = v; else delete sec.planLabel; }
    else if (f === 'rate') { sec.rate = numIn(v); sec.rateManual = true; }
    else if (f === 'rest') sec.plannedHours = r2(bookedRowHours(sec) + Math.abs(numIn(v)));
    else if (f === 'carry') sec.carry = numIn(v);
    else if (['prevCredits', 'prevPaid', 'prevOpening'].includes(f)) { if (String(v).trim() === '') delete sec[f]; else sec[f] = numIn(v); carryFromPrev(sec); } // Credits Hr. → payment → balance
    return false;
  }
  const f = p[3];
  if (p[0] === 'pc') { setClassField(sec.prevClasses[+p[2]], f, v, shiftMonth(d.month, -1)); sec._prevAuto = false; carryFromPrev(sec); }
  else { // a class added in this editor takes its hours from the booked hours that had no date
    const x = sec.classes[+p[2]], h0 = +x.hours || 0;
    editPlan(sec, keep => { setClassField(x, f, v, d.month); if (x._fresh) return keep - ((+x.hours || 0) - h0); });
  }
  return f === 'status';
}
// last month's classes or payment changed: the balance they add up to becomes this bill's carried amount
function carryFromPrev(sec) { const st = lastMonthStatement(ED.d, sec); if (st) sec.carry = st.auto; }
/* The calendar button beside a class: pick the day and the start and end times; the hours follow the times. The
   choice is written as "2026-11-05 (15:00-16:00)" into the class's date field, so it is read like a typed date. */
let DT_SCROLL = [];
function closeDtPick() { const p = $('#dt-pop'); if (p) p.remove(); document.removeEventListener('mousedown', dtOutside, true); DT_SCROLL.forEach(f => f()); DT_SCROLL = []; }
function dtOutside(e) { const p = $('#dt-pop'); if (p && !p.contains(e.target) && !e.target.closest('[data-act="dt-pick"]')) closeDtPick(); }
function dtPick(btn) {
  const k = btn.dataset.for, [z, si, ci] = k.split('.'), sec = ED.d.sections[+si], x = (z === 'pc' ? sec.prevClasses : sec.classes)[+ci];
  if (!x) return; const open = $('#dt-pop'); closeDtPick(); if (open && open.dataset.for === k) return;
  const month = z === 'pc' ? shiftMonth(ED.d.month, -1) : ED.d.month, times = v => `<option value="">--:--</option>${uniq(DAY_TIMES.concat(v ? [v] : [])).sort().map(t => opt(t, t, t === v)).join('')}`;
  const pop = document.createElement('div'); pop.id = 'dt-pop'; pop.className = 'dt-pop'; pop.dataset.for = k; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'เลือกวันที่และเวลา');
  pop.innerHTML = `<label class="f">วันที่<input class="input" type="date" id="dt-d" value="${esc(x.date || `${month}-01`)}"></label>
    <div class="dt-t"><label class="f">เริ่ม<select class="input" id="dt-s">${times(x.start)}</select></label><label class="f">เลิก<select class="input" id="dt-e">${times(x.end)}</select></label></div>
    <div class="muted small" id="dt-h"></div>
    <div class="dt-f"><button type="button" class="btn sm" data-act="dt-cancel">ยกเลิก</button><button type="button" class="btn primary sm" data-act="dt-ok" data-for="${esc(k)}">ใช้วันและเวลานี้</button></div>`;
  btn.closest('.modal').appendChild(pop);
  const r = btn.getBoundingClientRect(), h = pop.offsetHeight, w = pop.offsetWidth;
  pop.style.left = `${Math.max(8, Math.min(r.right - w, innerWidth - w - 8))}px`;
  pop.style.top = `${r.bottom + 6 + h > innerHeight - 8 ? Math.max(8, r.top - h - 6) : r.bottom + 6}px`;
  const hrs = () => { const s = $('#dt-s').value, e = $('#dt-e').value; $('#dt-h').textContent = s && e ? (spanHours(s, e) > 0 ? `= ${fmt(spanHours(s, e))} ชม.` : 'เวลาเลิกต้องหลังเวลาเริ่ม') : 'ไม่ใส่เวลาก็ได้ (ชั่วโมงคงเดิม)'; };
  let len = x.start && x.end && spanHours(x.start, x.end) > 0 ? spanHours(x.start, x.end) : +x.hours || 1; // a new start keeps the class's length
  $('#dt-s').onchange = () => { const s = $('#dt-s').value, e = $('#dt-e'); if (s) { const m = Math.min(+s.slice(0, 2) * 60 + +s.slice(3) + Math.round(len * 60), 24 * 60 - 15); const t = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; if (![...e.options].some(o => o.value === t)) e.add(new Option(t, t)); e.value = t; } hrs(); };
  $('#dt-e').onchange = () => { const s = $('#dt-s').value, e = $('#dt-e').value; if (s && e && spanHours(s, e) > 0) len = spanHours(s, e); hrs(); };
  hrs();
  pop.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); closeDtPick(); btn.focus(); } if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); dtApply(k); } };
  document.addEventListener('mousedown', dtOutside, true);
  // it stays put on screen: scrolling the bill away from it closes it
  DT_SCROLL = [btn.closest('.modal-bg'), btn.closest('.ed-wrap')].filter(Boolean).map(x => {
    const at = [x.scrollTop, x.scrollLeft], f = () => { if (Math.abs(x.scrollTop - at[0]) + Math.abs(x.scrollLeft - at[1]) > 40) closeDtPick(); };
    x.addEventListener('scroll', f); return () => x.removeEventListener('scroll', f);
  });
  const d = $('#dt-d'); d.focus(); try { d.showPicker(); } catch (e) { /* the browser opens it on click */ }
}
function dtApply(k) {
  const d = $('#dt-d').value, s = $('#dt-s').value, e = $('#dt-e').value;
  if (!d) return toast('เลือกวันที่');
  if (s && e && spanHours(s, e) <= 0) return toast('เวลาเลิกต้องหลังเวลาเริ่ม');
  closeDtPick(); edSet(`${k}.desc`, `${d}${s && e ? ` (${s}-${e})` : ''}`); refreshPaper(true);
  const n = $(`[data-k="${CSS.escape(k + '.desc')}"]`); if (n) n.focus({ preventScroll: true });
}
// a field sized to its words (the subject, level and price in a subject's heading)
let FIT_SPAN = null;
function fitIn(el) { // measured in the page, so the width follows whichever font the browser is really using
  const s = FIT_SPAN ||= Object.assign(document.createElement('span'), { ariaHidden: 'true' });
  if (!s.isConnected) { s.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre'; document.body.appendChild(s); }
  const cs = getComputedStyle(el); for (const k of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing']) s.style[k] = cs[k];
  s.textContent = el.value || el.placeholder || '';
  el.style.width = `${Math.ceil(s.getBoundingClientRect().width) + (el.list ? 34 : 12)}px`; // a list field keeps room for its arrow
}
const fitAll = root => root && root.querySelectorAll('.ein.grow').forEach(fitIn);
function edField(t, ev) {
  const k = t.dataset.k, sel = t.tagName === 'SELECT', desc = /\.desc$|Date$/.test(k);
  if (t.classList.contains('grow')) fitIn(t);
  if (sel || desc) { if (ev !== 'change') return; return refreshPaper(edSet(k, t.value) || sel, t); }
  if (ev === 'input') return refreshPaper(edSet(k, t.value));
  refreshPaper(false, t); // the field was left: show the number as the bill prints it
}
/* Draw the bill again after a change. While the same fields are on it, only the worked-out numbers and the other fields
   are updated, so the field being typed in keeps its caret; otherwise it is drawn anew and that field gets focus back. */
function refreshPaper(full, force) {
  const host = $('#ed-paper'); if (!host || !ED) return;
  const html = invoiceDoc(ED.d, true), tpl = document.createElement('div'); tpl.innerHTML = html;
  const keys = el => [...el.querySelectorAll('[data-k],[data-calc]')].map(x => x.dataset.k || '=' + x.dataset.calc).sort().join('|');
  const a = document.activeElement, mine = a && a.dataset && a.dataset.k && host.contains(a);
  if (full || keys(host) !== keys(tpl)) {
    const was = mine ? { k: a.dataset.k, v: a.value, s: a.selectionStart, e: a.selectionEnd, typing: a.tagName !== 'SELECT' && a !== force } : null;
    host.innerHTML = html;
    const n = was && host.querySelector(`[data-k="${CSS.escape(was.k)}"]`);
    if (n) { if (was.typing) n.value = was.v; n.focus({ preventScroll: true }); if (was.typing) try { n.setSelectionRange(was.s, was.e); } catch (e) { /* not a text field */ } }
  } else {
    const fresh = new Map([...tpl.querySelectorAll('[data-k]')].map(x => [x.dataset.k, x]));
    host.querySelectorAll('[data-k]').forEach(el => {
      const f = fresh.get(el.dataset.k); if (!f) return;
      if (el !== a || el === force) { if (el.value !== f.value) el.value = f.value; if (el.className !== f.className) el.className = f.className; el.title = f.title; }
      if (el.placeholder !== f.placeholder) el.placeholder = f.placeholder;
    });
    const calcs = new Map([...tpl.querySelectorAll('[data-calc]')].map(x => [x.dataset.calc, x.innerHTML]));
    host.querySelectorAll('[data-calc]').forEach(el => { const h = calcs.get(el.dataset.calc); if (h !== undefined && el.innerHTML !== h) el.innerHTML = h; });
  }
  fitAll(host);
  const due = $('#ed-due'); if (due) due.textContent = `${baht(invPaid(ED.d))} / ${baht(invTotal(ED.d))}`;
}
// the editor's own controls drawn inside the bill (never printed)
function edSecBar(inv, sec, si) {
  const cc = courseById(sec.courseId), cq = cc ? courseQual(cc) : null, cur = cc ? courseRate(cc) : null;
  const own = (Array.isArray(sec.prevClasses) && !sec._prevAuto) || hasV(sec.prevPaid);
  const live = sec.courseId ? balanceBefore(sec.courseId, inv.month) : 0, drift = sec.courseId && !fromTimetable(inv) && !own && Math.abs(live - (+sec.carry || 0)) > 0.5;
  const hint = sec._new ? `<span class="tag">วิชาใหม่</span>${sec._new.qualId || sec.rate ? '' : ' <span class="warn-t">เลือก Qualification หรือใส่ราคาต่อชั่วโมง</span>'}`
    : fromTimetable(inv) ? `<span>ราคาและเครดิตจากตารางเรียน${inv.srcFile ? ' · ' + esc(inv.srcFile) : ''}</span>`
    : !cq ? '<span class="warn-t">วิชานี้ยังไม่ได้เลือก Qualification</span>'
    : inv.status !== 'draft' && Math.abs(cur - (+sec.rate || 0)) > 0.01 ? `<span class="warn-t">ราคาตอนออกบิล · ${esc(cq.name)} ตอนนี้ ${fmt(cur)}</span> <button class="ed-add" data-act="rate-refresh" data-i="${si}">ใช้ราคาปัจจุบัน</button>` : '';
  return `<div class="ed-only ed-bar"><span>${hint}${drift ? ` <span class="warn-t">ยอดยกมาตอนนี้ ${baht(live)}</span> <button class="ed-add" data-act="carry-refresh" data-i="${si}">ใช้ยอดล่าสุด</button>` : ''}</span><button class="ed-add del" data-act="sec-del" data-i="${si}">เอาวิชานี้ออกจากบิล</button></div>`;
}
function edPrevTools(inv, sec, si, st) {
  const undated = st.rows.some(r => r.ci === undefined);
  return `<div class="ed-only ed-tools"><button class="ed-add" data-act="pcls-row" data-i="${si}">+ เพิ่มคลาส</button>${sec._prevAuto ? '' : `<button class="ed-add" data-act="pcls-reset" data-i="${si}">ใช้ตามตารางเรียน</button>`}${undated ? '<span>ยอดรวมจากตารางเรียน (ไม่มีวันที่) · เพิ่มคลาสทีละวันแทนได้</span>' : ''}</div>`;
}
function edPlanTools(inv, sec, si, rest) {
  const k = `s.${si}`, rowsH = bookedRowHours(sec), u = sec.courseId ? usageOf(sec.courseId, inv.month) : null, h = u ? usageHours(u) : 0;
  const over = (sec.classes || []).length && rest < -0.01 ? `<span class="warn-t">วันที่ที่ลงไว้รวม ${fmt(rowsH)} ชม. มากกว่าชั่วโมงที่จอง ${fmt(sec.plannedHours)} ชม.</span> <button class="ed-add" data-act="use-class-hours" data-i="${si}">คิดตามวันที่ (${fmt(rowsH)} ชม.)</button>` : '';
  const fromU = u && !fromTimetable(inv) && Math.abs(h - (+sec.plannedHours || 0)) > 0.01 ? `<span>ตารางเรียนจอง ${fmt(h)} ชม.</span> <button class="ed-add" data-act="hours-from-usage" data-i="${si}">ใช้ ${fmt(h)} ชม. ตามตาราง</button>` : '';
  return `<div class="ed-only ed-tools"><button class="ed-add" data-act="cls-row" data-i="${si}">+ เพิ่มวันเรียน</button>
    <span class="wk">เพิ่มทุก<select id="wk-${si}" aria-label="วันในสัปดาห์">${WEEKDAYS.map((w, i) => opt(i, w, i === 3)).join('')}</select><select id="wks-${si}" aria-label="เวลาเริ่ม"><option value="">เริ่ม</option>${DAY_TIMES.map(t => opt(t, t)).join('')}</select>–<select id="wke-${si}" aria-label="เวลาเลิก"><option value="">เลิก</option>${DAY_TIMES.map(t => opt(t, t)).join('')}</select><button class="ed-add" data-act="cls-weekly" data-i="${si}">ทั้งเดือน</button></span>
    ${rowsH && rest <= 0.001 ? `<button class="ed-add" data-act="rest-add" data-i="${si}">+ ชั่วโมงที่ยังไม่ลงวัน</button>` : ''}${calc(k + '.warn', over)}${fromU}</div>`;
}
function edAddSubject(inv) {
  const s = studentById(inv.studentId); if (!s && !ED.newStu) return '';
  const others = s ? coursesOf(s.id).filter(c => !inv.sections.some(x => x.courseId === c.id)) : [];
  return `<div class="ed-only ed-addsec">${others.length ? `<div class="toolbar"><select class="input" id="add-course" style="width:auto">${others.map(c => opt(c.id, `${c.subject} · ${tName(c.teacherId)}`)).join('')}</select><button class="btn sm" data-act="sec-add">${I.plus}เพิ่มวิชาที่เรียนอยู่</button></div>` : ''}
    ${newSubjectHTML()}${s ? `<div><button class="btn ghost sm" data-act="student-edit" data-id="${esc(s.id)}">จัดการวิชาของนักเรียน</button></div>` : ''}</div>`;
}
function invoiceHTML() {
  const d = ED.d, s = studentById(d.studentId); edInit(d);
  const stuOpts = [...S.students].filter(x => x.active !== false).sort((a, b) => a.name.localeCompare(b.name)).map(x => `<option value="${esc(stuPick(x))}"></option>`).join('');
  const total = invTotal(d), paid = invPaid(d);
  const who = s ? `<div class="muted small">${esc([s.name, yearEn(s.year), BOARDS[stuBoard(s)], s.school].filter(Boolean).join(' · '))}${s.parentName ? ' · ผู้ปกครอง ' + esc(s.parentName) : ''}</div>` : '';
  return `${modalHead(ED.id ? `แก้ไขบิล ${esc(d.number)} · ${esc(thMonthLong(d.month))}` : `บิลใหม่ · ${esc(thMonthLong(d.month))}`, d.source ? esc(d.source) : '')}
  <div class="modal-b">
    ${ED.id ? who : `<div class="sect"><div class="grid4">
      <label class="f" style="grid-column:span 2">นักเรียน<input class="input" list="stu-dl" data-f="stuText" value="${esc(ED.stuText || '')}" placeholder="พิมพ์ชื่อ หรือเลือกจากรายชื่อ" autocomplete="off"><datalist id="stu-dl">${stuOpts}</datalist></label>
      <label class="f">บิลของเดือน<input class="input" type="month" data-f="month" value="${esc(d.month)}"></label></div>
      ${s ? who : ED.newStu ? newStudentHTML() : `<div class="muted small">${ED.stuAmb ? `<span class="warn-t">มีนักเรียนชื่อ ${esc(ED.stuAmb)} หลายคน เลือกจากรายชื่อ</span> · ` : ''}เลือกนักเรียนแล้วระบบจะดึงวิชาที่เรียนอยู่ พร้อมเครดิตหรือยอดค้างจากเดือนก่อนมาให้ · ชื่อที่ไม่มีในรายชื่อ (เช่น มาทดลองเรียน) พิมพ์ได้เลย</div>`}</div>`}
    <div class="ed-tip"><b>กดแก้ในบิลได้ทุกช่อง</b> แล้วพิมพ์ทับ · <span class="z g">สีเขียว</span> คลาสของเดือนก่อน (เลือก Status ได้) · <span class="z b">สีน้ำเงิน</span> วันที่จองของเดือนนี้ จากตารางเรียนที่อัปโหลด · <span class="z p">ตัวเลขสีเทา</span> ระบบคำนวณให้ พิมพ์ทับได้ ลบออกเพื่อกลับไปใช้ค่าคำนวณ · วันที่พิมพ์แบบ <b>5 Nov (15:00-17:00)</b></div>
    <datalist id="subj-dl">${subjectChoices().map(x => `<option value="${esc(x)}"></option>`).join('')}</datalist>
    <div class="ed-wrap"><div id="ed-paper">${invoiceDoc(d, true)}</div></div>
    <div class="sect"><h3><span>สถานะบิล</span></h3><div class="seg">${[['draft', 'ร่าง'], ['sent', 'ส่งบิลแล้ว']].map(([k, l]) => `<button class="${d.status === k ? 'on' : ''}" data-act="inv-st" data-v="${k}">${l}</button>`).join('')}</div></div>
    <div class="sect"><h3><span>การชำระเงิน (ไม่แสดงในบิล) · รับแล้ว <span id="ed-due">${baht(paid)} / ${baht(total)}</span></span><button class="btn ghost sm" data-act="payrow-add">${I.plus}เพิ่มการชำระ</button></h3>
      ${(d.payments || []).length ? `<div class="tbl-wrap"><table class="lines"><thead><tr><th>วันที่โอน</th><th>เวลา</th><th>โอนจาก</th><th>เข้าบัญชี</th><th>ยอด</th><th></th></tr></thead><tbody>${d.payments.map((p, i) => `<tr>
        <td><input class="input" type="date" data-p="${i}.date" value="${esc(p.date || '')}" aria-label="วันที่"></td><td style="width:96px"><input class="input" data-p="${i}.time" value="${esc(p.time || '')}" placeholder="14:30" aria-label="เวลา"></td>
        <td><select class="input" data-p="${i}.fromBank" aria-label="โอนจากธนาคาร">${bankOpts(p.fromBank)}</select><input class="input" data-p="${i}.fromAccount" value="${esc(p.fromAccount || '')}" placeholder="ชื่อ / เลขบัญชีผู้โอน" aria-label="โอนจากบัญชี" style="margin-top:4px"></td>
        <td><select class="input" data-p="${i}.toAccountId" aria-label="เข้าบัญชี">${S.accounts.map(a => opt(a.id, accShort(a), a.id === p.toAccountId)).join('')}</select></td>
        <td style="width:120px"><input class="input num" type="number" data-p="${i}.amount" value="${esc(p.amount)}" aria-label="ยอด"></td><td style="white-space:nowrap">${p.slipId ? `<button class="btn ghost sm" data-act="slip-view" data-v="${esc(p.slipId)}">สลิป</button>` : ''}<button class="btn ghost sm" data-act="payrow-del" data-i="${i}">ลบ</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="muted small">ยังไม่มีการชำระ</div>'}
      <div class="toolbar"><span class="muted small">เช็คยอดแล้วโดย</span>${checkedBy(d).map(c => `<span class="chk-by${c.id === ME.id ? ' me' : ''}">${esc(personName(c.id))}<small>${c.at ? esc(thDate(c.at.slice(0, 10))) : ''}</small></span>`).join('') || '<span class="muted small">ยังไม่มีใครเช็ค</span>'}${legacyChecks(d).length ? `<span class="muted small">· ชีตเดิม: ${legacyChecks(d).map(k => k === 'admin' ? 'Admin' : esc(tName(k).replace(/^Kru\s*/i, ''))).join(', ')}</span>` : ''}
        <button class="btn ghost sm" data-act="chk-ed" ${ME.id ? '' : `disabled title="ต้องเข้าสู่ระบบ${MP_CLOUD ? '' : ' claude.ai'} ก่อน"`}>${ME.id && checkedBy(d).some(c => c.id === ME.id) ? 'ยกเลิกการเช็คของฉัน' : '✓ ฉันเช็คแล้ว'}</button></div>
    </div>
  </div>
  <div class="modal-f">${ED.id ? '<button class="btn danger" data-act="inv-del">ลบบิล</button>' : '<span></span>'}<div class="r"><button class="btn" data-act="close">ยกเลิก</button><button class="btn primary" data-act="inv-save">บันทึก</button></div></div>`;
}
function setNewQual(sec, qid) { const q = qualById(qid); sec._new.qualId = q ? q.id : ''; sec.rate = q ? +q.price || 0 : 0; sec.qual = q ? q.name : ''; }
// the student field: a name from the list is that student; a name not in the list is someone new (e.g. a trial class)
function pickStudent(v) {
  const d = ED.d, txt = String(v || '').trim(), key = x => String(x || '').toLowerCase().replace(/\s+/g, ' ').trim();
  ED.stuText = txt; ED.stuAmb = '';
  const exact = S.students.find(x => stuPick(x) === txt), byName = S.students.filter(x => key(x.name) === key(txt));
  const hit = exact || (byName.length === 1 ? byName[0] : null);
  if (hit) { ED.newStu = null; ED.add = null; d.studentId = hit.id; ED.stuText = stuPick(hit); fillSections(); }
  else if (txt && byName.length > 1) { ED.stuAmb = txt; ED.newStu = null; d.studentId = ''; d.sections = []; }
  else if (txt) {
    if (!ED.newStu) { ED.newStu = { board: 'UK', year: DEFAULT_YEAR.UK, qualId: '', parentName: '' }; ED.newStu.qualId = inferQualId(ED.newStu); ED.add = null; }
    ED.newStu.name = txt; d.studentId = ''; d.sections = d.sections.filter(x => x._new);
  } else { ED.newStu = null; ED.add = null; d.studentId = ''; d.sections = []; }
  rerenderInvoice();
}
function rerenderInvoice(focusKey) {
  const m = $('#modal-root .modal'); if (!m) return; const st = m.parentElement.scrollTop;
  keepScroll(m, () => { m.innerHTML = invoiceHTML(); bindInvoice(); fitAll(m); }); m.parentElement.scrollTop = st;
  const n = focusKey && m.querySelector(`[data-k="${CSS.escape(focusKey)}"]`); if (n) n.focus({ preventScroll: true });
}
function bindInvoice() {
  const m = $('#modal-root .modal');
  m.oninput = e => { const t = e.target; if (t.dataset.k) edField(t, 'input'); };
  m.onchange = e => {
    const t = e.target, d = ED.d;
    if (t.dataset.k) return edField(t, 'change');
    if (t.dataset.f === 'stuText') return pickStudent(t.value);
    if (t.dataset.ns) { // the new student's board, year, qualification
      const n = ED.newStu, k = t.dataset.ns, was = n.qualId;
      n[k] = t.value;
      if (k === 'parentName') return;
      if (k === 'board') n.year = DEFAULT_YEAR[n.board] || '';
      if (k !== 'qualId') n.qualId = inferQualId(n);
      if (n.qualId !== was) { // subjects that followed the student's level follow it again
        d.sections.forEach(x => { if (x._new && (!x._new.qualId || x._new.qualId === was)) setNewQual(x, n.qualId); });
        if (ED.add && (!ED.add.qualId || ED.add.qualId === was)) ED.add.qualId = n.qualId;
      }
      return rerenderInvoice();
    }
    if (t.dataset.add) {
      const k = t.dataset.add; ED.add[k] = t.value;
      if (k === 'subject' && t.value) { const tt = teachersSorted().find(x => sameSubj(x.subject, t.value)); if (tt && !ED.add.teacherId) ED.add.teacherId = tt.id; }
      return rerenderInvoice();
    }
    if (t.dataset.nq) { setNewQual(d.sections[+t.dataset.nq], t.value); return rerenderInvoice(); }
    if (t.dataset.f === 'month') { // a new bill moved to another month: its classes and balances are read again
      if (!t.value) return; d.month = t.value; d.issueDate = `${t.value}-${pad(S.settings.issueDay || 1)}`; d.dueDate = `${t.value}-${pad(S.settings.dueDay || 3)}`;
      d.sections.forEach(s => { s.carry = s.courseId ? balanceBefore(s.courseId, d.month) : 0; if (s._clsAuto) { s.classes = []; delete s._clsAuto; } if (s._prevAuto) { delete s.prevClasses; delete s._prevAuto; } delete s._edInit; });
      return rerenderInvoice();
    }
    if (t.dataset.p) { const [i, k] = t.dataset.p.split('.'); d.payments[+i][k] = k === 'amount' ? (+t.value || 0) : t.value; return rerenderInvoice(); }
  };
}
// a new booked class (or a month of them) takes its hours from the hours still without a date
function addPlanned(si, list) {
  const sec = ED.d.sections[si];
  editPlan(sec, keep => { list.forEach(x => sec.classes.push({ status: 'scheduled', planned: true, note: '', ...x, _fresh: true })); return keep - sum(list, x => +x.hours || 0); });
}
function addWeekly(si) {
  const d = ED.d, sec = d.sections[si], wd = +$('#wk-' + si).value, a = $('#wks-' + si).value, b = $('#wke-' + si).value;
  if (!a || !b) return toast('เลือกเวลาเริ่มและเวลาเลิก');
  const r = { start: a, end: b, hours: spanHours(a, b) }, n = monthDays(d.month), add = [];
  for (let day = 1; day <= n; day++) { const iso = `${d.month}-${pad(day)}`; if (toDate(iso).getDay() === wd && !(sec.classes || []).some(c => c.date === iso && c.start === r.start)) add.push({ date: iso, ...r }); }
  addPlanned(si, add); rerenderInvoice(); toast(`เพิ่ม ${add.length} คลาส`);
}
async function saveInvoice() {
  const d = ED.d;
  if (!d.studentId && !ED.newStu) return toast('เลือกหรือพิมพ์ชื่อนักเรียนก่อน');
  if (!d.sections.length) return toast('บิลต้องมีอย่างน้อย 1 วิชา');
  const fresh = d.sections.filter(x => x._new), noQ = fresh.find(x => !x._new.qualId);
  if (noQ) return toast(`เลือก Qualification ให้วิชา ${noQ.subject} ก่อนบันทึก`);
  if (ED.id && !ED.conflictOk) { const cur = S.invoices.find(i => i.id === ED.id); if (changedSince(cur, ED.baseAt)) { ED.conflictOk = true; return toast(conflictText(cur), 10000); } }
  if (!ED.id && S.invoices.some(i => i.studentId === d.studentId && i.month === d.month)) return toast('นักเรียนคนนี้มีบิลเดือนนี้แล้ว เปิดบิลเดิมเพื่อแก้ไข');
  d.payments = (d.payments || []).filter(p => +p.amount);
  if (d.number && S.invoices.some(i => i.id !== ED.id && i.number === d.number)) return toast(`เลขที่บิล ${d.number} ซ้ำกับบิลอื่น`);
  if (!d.number) d.number = nextNo(S.settings.invoicePrefix || 'INV', d.month, S.invoices.map(i => i.number));
  if (d.payments.length && !d.receiptNo) d.receiptNo = nextNo(S.settings.receiptPrefix || 'RC', d.month, S.invoices.map(i => i.receiptNo));
  if (d.payments.length && d.status === 'draft') d.status = 'sent';
  d.total = invTotal(d);
  const id = ED.id || store.newId('invoices'); const btn = $('[data-act="inv-save"]'); if (btn) btn.disabled = true;
  try {
    if (ED.newStu) { // someone new: added to the students
      const n = ED.newStu; let sid = `S_${slug(n.name)}_${slug(n.year || 'na')}`, k = 2;
      while (studentById(sid)) sid = sid.replace(/_\d+$/, '') + '_' + k++;
      await store.set('students', sid, clean({ name: n.name, board: n.board, year: n.year, school: '', family: '', parentName: n.parentName || '', phone: '', note: 'ทดลองเรียน · เพิ่มจากบิลใหม่', active: true }));
      d.studentId = sid; ED.newStu = null;
    }
    for (const x of fresh) { // a new subject becomes a course of the student
      let cid = newCourseId(d.studentId, x.teacherId); const taken = courseById(cid);
      if (taken && !sameSubj(taken.subject, x.subject)) cid += '_' + slug(x.subject);
      if (!courseById(cid)) await store.set('courses', cid, clean({ studentId: d.studentId, teacherId: x.teacherId, subject: x.subject, qualId: x._new.qualId, rateCustom: false, rate: x.rate, accountId: '', active: true, adjustments: [] }));
      x.courseId = cid; delete x._new;
    }
    const subj = fresh.length ? settingsWithSubjects(fresh.map(x => x.subject)) : null;
    if (subj) await store.set('settings', 'main', subj);
    if (!d.payToAccountId) d.payToAccountId = defaultPayTo(d.sections) || S.settings.defaultAccountId || '';
    for (const x of d.sections) { // left as the timetable had them: not stored (the invoice reads the timetable)
      if (x._clsAuto) x.classes = []; if (x._prevAuto) delete x.prevClasses;
      delete x._clsAuto; delete x._prevAuto; delete x._edInit; (x.classes || []).forEach(c => { delete c._fresh; });
    }
    d.total = invTotal(d);
    await store.set('invoices', id, clean(d)); closeModal(); toast(`บันทึก ${d.number} แล้ว`);
  } catch (e) { if (btn) btn.disabled = false; }
}

/* ================= quick payment ================= */
function paymentModal(invId) {
  const inv = S.invoices.find(i => i.id === invId); if (!inv) return;
  const s = studentById(inv.studentId), rest = Math.max(0, invTotal(inv) - invPaid(inv));
  openModal(`${modalHead(`รับเงิน ${esc(inv.number)}`, `${esc(stuLabel(s))} · ${esc(thMonthLong(inv.month))} · ค้าง ${baht(rest)}`)}
  <div class="modal-b"><div class="grid2">
    <label class="f">วันที่โอน<input class="input" type="date" id="pm-date" value="${todayISO()}"></label>
    <label class="f">เวลา<input class="input" id="pm-time" placeholder="14:30"></label>
    <label class="f">โอนจากธนาคาร<select class="input" id="pm-from">${bankOpts('')}</select></label>
    <label class="f">โอนจากบัญชี<input class="input" id="pm-acct" placeholder="ชื่อ / เลขบัญชีผู้โอน" autocomplete="off"></label>
    <label class="f">เข้าบัญชี<select class="input" id="pm-to">${S.accounts.map(a => opt(a.id, accLabel(a), a.id === inv.payToAccountId)).join('')}</select></label>
    <label class="f">ยอดที่ได้รับ<input class="input num" type="number" id="pm-amt" value="${esc(rest)}"></label>
    <label class="f">หมายเหตุ<input class="input" id="pm-note"></label></div>
    <label class="check"><input type="checkbox" id="pm-chk" ${ME.id ? '' : 'disabled'}> ฉันเช็คยอดนี้แล้ว${ME.id ? ` (บันทึกชื่อ ${esc(personName(ME.id))})` : ' · ต้องเข้าสู่ระบบก่อน'}</label></div>
  <div class="modal-f"><span></span><div class="r"><button class="btn" data-act="close">ยกเลิก</button><button class="btn primary" id="pm-save">บันทึกรับเงิน</button></div></div>`, 'narrow');
  $('#pm-save').onclick = async () => {
    const amt = +$('#pm-amt').value; if (!amt) return toast('ใส่ยอดที่ได้รับ');
    const d = JSON.parse(JSON.stringify(inv));
    d.payments = (d.payments || []).concat([{ date: $('#pm-date').value || null, time: $('#pm-time').value.trim() || null, fromBank: $('#pm-from').value, fromAccount: $('#pm-acct').value.trim() || undefined, toAccountId: $('#pm-to').value, amount: amt, note: $('#pm-note').value.trim() }]);
    if ($('#pm-chk')?.checked && ME.id && !checkedBy(d).some(c => c.id === ME.id)) d.checkedBy = checkedBy(d).concat([{ id: ME.id, at: new Date().toISOString() }]);
    if (!d.receiptNo) d.receiptNo = nextNo(S.settings.receiptPrefix || 'RC', d.month, S.invoices.map(i => i.receiptNo));
    if (d.status === 'draft') d.status = 'sent';
    $('#pm-save').disabled = true;
    try { await store.set('invoices', inv.id, clean(d)); closeModal(); toast(`รับเงินแล้ว · ใบเสร็จ ${d.receiptNo}`); } catch (e) { $('#pm-save').disabled = false; }
  };
}

// "จ่ายแล้ว": records the amount still due as received today (into the bill's account), gives a receipt number and
// turns a draft into sent; the payment can be changed or removed in the bill editor like any other
function markPaid(ids, fromSelection, onCancel) {
  const list = ids.map(id => S.invoices.find(i => i.id === id)).filter(i => i && invDue(i) > 0.005);
  if (!list.length) return toast('บิลที่เลือกจ่ายครบแล้ว');
  const total = sum(list, invDue), today = todayISO();
  const lines = list.slice(0, 8).map(i => `${esc(i.number)} · ${esc(stuLabel(studentById(i.studentId)))} · ${esc(baht(invDue(i)))}`).join('<br>') + (list.length > 8 ? `<br>… อีก ${list.length - 8} ใบ` : '');
  confirmBox(`บันทึกว่า${list.length > 1 ? `บิล ${list.length} ใบ` : ''}จ่ายครบแล้ว รวม <b>${esc(baht(total))}</b> วันที่รับเงิน ${esc(thDate(today))}
    <span class="muted small" style="display:block;margin-top:8px">${lines}</span>
    <span class="muted small" style="display:block;margin-top:8px">ระบบบันทึกรายการรับเงินเท่ายอดที่ค้าง ออกเลขใบเสร็จ และเปลี่ยนบิลร่างเป็นส่งแล้ว แก้หรือลบรายการได้ที่ปุ่มแก้ไขของบิล</span>`, 'บันทึกว่าจ่ายแล้ว', async () => {
    const used = S.invoices.map(i => i.receiptNo); let ok = 0;
    for (const inv of list) {
      const x = JSON.parse(JSON.stringify(inv)), amount = invDue(inv);
      x.payments = (x.payments || []).concat([{ date: today, time: null, fromBank: '', toAccountId: x.payToAccountId || S.settings.defaultAccountId || '', amount, note: 'กดว่าจ่ายแล้ว', by: ME.id || null }]);
      if (!x.receiptNo) { x.receiptNo = nextNo(S.settings.receiptPrefix || 'RC', x.month, used); used.push(x.receiptNo); }
      if (x.status === 'draft') x.status = 'sent';
      try { await saveWithRetry('invoices', inv.id, clean(x)); ok++; INV_SEL.delete(inv.id); } catch (e) { break; }
    }
    if (fromSelection && ok === list.length) INV_SEL.clear();
    closeModal(); render();
    toast(ok === list.length ? `บันทึกว่าจ่ายแล้ว ${ok} ใบ รวม ${baht(total)}` : `บันทึกได้ ${ok} จาก ${list.length} ใบ กดอีกครั้งสำหรับที่เหลือ`, 5000);
  }, onCancel);
}
// the ticks of the monthly bills page; "รับเงิน" goes through markPaid (and back through unmarkPaid)
async function setTick(id, key, on) {
  const inv = S.invoices.find(i => i.id === id); if (!inv) return;
  const back = () => { closeModal(); render(); };
  if (!S.canWrite) { toast(writeErrorText({ code: 'permission_denied' })); return render(); }
  if (key === 'paid') return on ? markPaid([id], false, back) : unmarkPaid(inv);
  const d = JSON.parse(JSON.stringify(inv)), mark = { at: new Date().toISOString(), by: ME.id || null };
  if (key.startsWith('rv:')) { const k = key.slice(3); d.review = { ...(d.review || {}) }; if (on) d.review[k] = mark; else delete d.review[k]; if (!Object.keys(d.review).length) delete d.review; }
  else if (key === 'ready') {
    if (on) { d.ready = mark; const left = reviewers().filter(r => !reviewOf(d, r.k)).map(r => r.name); if (left.length) toast(`พร้อมส่งแล้ว · ${left.join(', ')} ยังไม่ได้ตรวจ`, 5000); }
    else { delete d.ready; delete d.reviewed; }
  }
  else if (key === 'sent') {
    if (on) { d.status = 'sent'; d.invoiceSent = mark; }
    else if ((d.payments || []).length) { toast('บิลนี้รับเงินแล้ว ยกเลิกการส่งไม่ได้ (ยกเลิกการรับเงินก่อน)', 5000); return render(); }
    else { d.status = 'draft'; delete d.invoiceSent; }
  } else if (key === 'receipt') { if (on) d.receiptSent = mark; else delete d.receiptSent; }
  try { await saveWithRetry('invoices', id, clean(d)); } catch (e) { render(); }
}
function unmarkPaid(inv) {
  const mine = (inv.payments || []).filter(p => p.note === 'กดว่าจ่ายแล้ว');
  if (!mine.length) { toast('การรับเงินของบิลนี้บันทึกจากสลิปหรือหน้ารับเงิน แก้หรือลบได้ที่ปุ่มแก้ไขของบิล', 6000); return render(); }
  confirmBox(`ยกเลิกการรับเงิน <b>${esc(baht(sum(mine, p => +p.amount || 0)))}</b> ของ ${esc(inv.number)}?<span class="muted small" style="display:block;margin-top:8px">ลบรายการรับเงินที่บันทึกจากการติ๊ก ${mine.length} รายการ เลขใบเสร็จยังเก็บไว้</span>`, 'ยกเลิกการรับเงิน', async () => {
    const d = JSON.parse(JSON.stringify(inv)); d.payments = d.payments.filter(p => p.note !== 'กดว่าจ่ายแล้ว'); delete d.receiptSent;
    await saveWithRetry('invoices', inv.id, clean(d)); closeModal(); render(); toast(`ยกเลิกการรับเงินของ ${inv.number} แล้ว`);
  }, () => { closeModal(); render(); });
}
async function tickSelected(key) {
  const rv = key.startsWith('rv:') ? key.slice(3) : null;
  const list = invSelected(S.ui.month).filter(i => rv ? !reviewOf(i, rv) : key === 'ready' ? !readyMark(i) : key === 'sent' ? i.status === 'draft' : payState(i) === 'paid' && i.status !== 'draft' && !i.receiptSent);
  if (!list.length) return;
  const mark = { at: new Date().toISOString(), by: ME.id || null }; let n = 0;
  for (const inv of list) {
    const d = JSON.parse(JSON.stringify(inv));
    if (rv) d.review = { ...(d.review || {}), [rv]: mark }; else if (key === 'ready') d.ready = mark; else if (key === 'sent') { d.status = 'sent'; d.invoiceSent = mark; } else d.receiptSent = mark;
    try { await saveWithRetry('invoices', inv.id, clean(d)); n++; } catch (e) { break; }
  }
  toast(`${rv ? `${reviewers().find(r => r.k === rv)?.name || ''} ตรวจแล้ว` : { ready: 'พร้อมส่ง', sent: 'ส่งบิลแล้ว', receipt: 'ส่งใบเสร็จแล้ว' }[key]} ${n} ใบ`); render();
}

/* ================= batch: bills for a whole month ================= */
function batchModal(month) {
  const m = month || nextBillingMonth();
  const have = S.invoices.filter(i => i.month === m);
  const groups = {};
  for (const c of S.courses.filter(c => c.active !== false)) {
    if (have.some(i => i.studentId === c.studentId && (i.sections || []).some(s => s.courseId === c.id))) continue;
    (groups[c.studentId] ||= []).push(c);
  }
  const sids = Object.keys(groups).sort((a, b) => (studentById(a)?.name || '').localeCompare(studentById(b)?.name || ''));
  ED = { kind: 'batch', month: m, groups, hours: {} };
  sids.forEach(sid => groups[sid].forEach(c => { const u = usageOf(c.id, m); ED.hours[c.id] = u ? usageHours(u) : lastPlannedHours(c.id, m); }));
  const prevM = shiftMonth(m, -1), active = new Set(S.invoices.filter(i => i.month === prevM || i.month === m).map(i => i.studentId).concat([m, prevM].flatMap(x => Object.keys(usageDoc(x)?.rows || {})).map(cid => courseById(cid)?.studentId).filter(Boolean)));
  const row = sid => { const s = studentById(sid); const ex = have.find(i => i.studentId === sid); return `<tr><td><label class="check"><input type="checkbox" data-bsel="${esc(sid)}" ${(ex && ex.status !== 'draft') || !active.has(sid) ? '' : 'checked'}> <b>${esc(stuLabel(s))}</b> <span class="muted small">${esc(s?.year || '')}</span></label>${ex ? `<div class="muted small">มีบิล ${esc(ex.number)} แล้ว${ex.status === 'draft' ? ' (จะเพิ่มวิชาเข้าไป)' : ' (ส่งแล้ว ข้าม)'}</div>` : ''}</td>
    <td>${groups[sid].map(c => { const carry = balanceBefore(c.id, m); return `<div class="brow"><span>${esc(c.subject)} · ${esc(tName(c.teacherId).replace(/^Kru\s*/, ''))}</span><input class="input num" type="number" min="0" step="0.5" data-bh="${esc(c.id)}" value="${esc(ED.hours[c.id])}" aria-label="ชั่วโมง"><span class="muted small">ชม. × ${fmt(courseRate(c))}</span>${Math.abs(carry) > 0.5 ? `<span class="${carry > 0 ? 'good-t' : 'neg'} small">${carry > 0 ? 'เครดิต' : 'ค้าง'} ${fmt(Math.abs(carry))}</span>` : ''}</div>`; }).join('')}</td></tr>`; };
  openModal(`${modalHead(`สร้างบิลเดือน${esc(thMonthLong(m))}`, 'สร้างเป็นร่างก่อน แล้วค่อยเปิดแต่ละใบเพื่อลงวันเรียนและกดส่ง')}
  <div class="modal-b"><div class="grid3"><label class="f">บิลของเดือน<input class="input" type="month" id="b-month" value="${esc(m)}"></label>
    <label class="f">Submitted on<input class="input" type="date" id="b-issue" value="${m}-${pad(S.settings.issueDay || 1)}"></label><label class="f">Due date<input class="input" type="date" id="b-due" value="${m}-${pad(S.settings.dueDay || 3)}"></label></div>
    ${sids.length ? `<div class="muted small">ติ๊กไว้ให้เฉพาะนักเรียนที่มีบิลเดือน${esc(thMonthLong(prevM))} ชั่วโมงตั้งต้นเท่ากับที่จองเดือนก่อน เครดิตหรือยอดค้างของแต่ละวิชาจะถูกใส่ในบิลให้อัตโนมัติ</div><div class="tbl-wrap" style="max-height:52vh;overflow-y:auto"><table class="t"><tbody>${sids.map(row).join('')}</tbody></table></div>` : '<div class="empty">ทุกวิชาที่เรียนอยู่มีบิลเดือนนี้ครบแล้ว</div>'}
  </div><div class="modal-f"><span class="muted small" id="b-count"></span><div class="r"><button class="btn" data-act="close">ยกเลิก</button><button class="btn primary" id="b-run" ${sids.length ? '' : 'disabled'}>สร้างร่างบิล</button></div></div>`, 'wide');
  const count = () => { const n = $$('[data-bsel]').filter(x => x.checked).length; $('#b-count').textContent = `เลือก ${n} คน`; };
  count();
  $('#modal-root').onchange = e => { if (e.target.dataset.bsel) count(); if (e.target.dataset.bh) ED.hours[e.target.dataset.bh] = +e.target.value || 0; if (e.target.id === 'b-month' && e.target.value) batchModal(e.target.value); };
  $('#b-run').onclick = runBatch;
}
async function runBatch() {
  const { month, groups, hours } = ED, issue = $('#b-issue').value, due = $('#b-due').value;
  const sel = $$('[data-bsel]').filter(x => x.checked).map(x => x.dataset.bsel);
  const btn = $('#b-run'); btn.disabled = true; let n = 0;
  const nums = S.invoices.map(i => i.number);
  try {
    for (const sid of sel) {
      const ex = S.invoices.find(i => i.studentId === sid && i.month === month);
      if (ex && ex.status !== 'draft') continue;
      const secs = groups[sid].map(c => ({ ...newSection(c, month), plannedHours: hours[c.id] ?? lastPlannedHours(c.id, month) })).filter(s => s.plannedHours > 0);
      if (!secs.length) continue;
      let doc, id;
      if (ex) { doc = JSON.parse(JSON.stringify(ex)); doc.sections = doc.sections.concat(secs); id = ex.id; }
      else { const number = nextNo(S.settings.invoicePrefix || 'INV', month, nums); nums.push(number); doc = { number, studentId: sid, month, issueDate: issue, dueDate: due, sections: secs, extras: [], payToAccountId: defaultPayTo(secs), status: 'draft', payments: [], checks: { admin: false }, note: '' }; id = store.newId('invoices'); }
      doc.total = invTotal(doc);
      await saveWithRetry('invoices', id, clean(doc)); n++; btn.textContent = `สร้างแล้ว ${n}/${sel.length}`;
    }
    closeModal(); S.ui.month = month; S.ui.invStatus = 'draft'; location.hash = '#invoices'; render(); toast(`สร้างร่างบิล ${n} ใบ`);
  } catch (e) { btn.textContent = `หยุดที่ ${n} ใบ ลองกดใหม่ (ใบที่สร้างแล้วจะไม่ซ้ำ)`; btn.disabled = false; }
}

/* ================= class add / edit (from the classes page) ================= */
function classModal(month, key) {
  let inv, si, ci, c;
  if (key) { const [iid, a, b] = key.split('|'); inv = S.invoices.find(i => i.id === iid); si = +a; ci = +b; c = inv.sections[si].classes[ci]; }
  const secs = S.invoices.filter(i => i.month === month).flatMap(i => (i.sections || []).map((s, k) => ({ i, s, k })));
  c = c || { date: todayISO().slice(0, 7) === month ? todayISO() : `${month}-01`, start: '', end: '', hours: 1, status: 'added', planned: false, note: '' };
  openModal(`${modalHead(key ? 'แก้ไขคลาส' : 'เพิ่มคลาส', key ? '' : 'คลาสที่เพิ่มนอกแผนจะคิดเงินจากเครดิต และยกยอดไปเดือนถัดไป')}
  <div class="modal-b"><div class="grid2">
    <label class="f" style="grid-column:1/-1">นักเรียน · วิชา<select class="input" id="cm-sec" ${key ? 'disabled' : ''}>${secs.map(x => opt(`${x.i.id}|${x.k}`, `${stuLabel(studentById(x.i.studentId))} · ${secLabel(x.s)}`, key && x.i.id === inv.id && x.k === si)).join('')}</select></label>
    <label class="f">วันที่<input class="input" type="date" id="cm-date" value="${esc(c.date)}"></label>
    <label class="f">เวลา<input class="input" id="cm-range" value="${esc(c.start ? `${c.start}-${c.end}` : '')}" placeholder="17:00-18:00"></label>
    <label class="f">ชั่วโมง<input class="input num" type="number" step="0.25" min="0" id="cm-hours" value="${esc(c.hours)}"></label>
    <label class="f">สถานะ<select class="input" id="cm-status">${Object.entries(CLASS_STATUS).map(([k, v]) => opt(k, v.th, k === c.status)).join('')}</select></label>
    <label class="f" style="grid-column:1/-1">หมายเหตุ (พิมพ์บนบิลเดือนถัดไป)<input class="input" id="cm-note" value="${esc(c.note || '')}"></label></div>
    ${secs.length ? '' : '<div class="banner">ยังไม่มีบิลในเดือนนี้ สร้างบิลก่อนแล้วจึงเพิ่มคลาส</div>'}</div>
  <div class="modal-f">${key ? '<button class="btn danger" id="cm-del">ลบคลาส</button>' : '<span></span>'}<div class="r"><button class="btn" data-act="close">ยกเลิก</button><button class="btn primary" id="cm-save" ${secs.length ? '' : 'disabled'}>บันทึก</button></div></div>`, 'narrow');
  $('#cm-range').onchange = e => { const r = parseRange(e.target.value); if (r) $('#cm-hours').value = r.hours; };
  $('#cm-save').onclick = async () => {
    const [iid, k] = (key ? `${inv.id}|${si}` : $('#cm-sec').value).split('|'); const target = S.invoices.find(i => i.id === iid);
    const r = parseRange($('#cm-range').value) || { start: '', end: '' };
    const item = { ...(key ? c : { planned: false }), date: $('#cm-date').value, start: r.start, end: r.end, hours: +$('#cm-hours').value || 0, status: $('#cm-status').value, note: $('#cm-note').value.trim() };
    if (!item.date || !item.hours) return toast('ใส่วันที่และจำนวนชั่วโมง');
    const d = JSON.parse(JSON.stringify(target)); const sec = d.sections[+k]; sec.classes ||= [];
    if (key) sec.classes[ci] = item; else sec.classes.push(item);
    sec.classes.sort((a, b) => a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || ''));
    $('#cm-save').disabled = true;
    try { await store.set('invoices', iid, clean(d)); closeModal(); toast('บันทึกคลาสแล้ว'); } catch (e) { $('#cm-save').disabled = false; }
  };
  if (key) $('#cm-del').onclick = () => confirmBox('ลบคลาสนี้?', 'ลบ', async () => { const d = JSON.parse(JSON.stringify(inv)); d.sections[si].classes.splice(ci, 1); await store.set('invoices', inv.id, clean(d)); closeModal(); toast('ลบคลาสแล้ว'); });
}

/* ================= master editors ================= */
function formModal(title, fields, values, onSave, onDelete) {
  const f = x => {
    const v = values[x.k] ?? '';
    if (x.type === 'select') return `<label class="f">${x.l}<select class="input" id="fm-${x.k}">${x.options.map(o => opt(o[0], o[1], String(o[0]) === String(v))).join('')}</select></label>`;
    if (x.type === 'checkbox') return `<label class="check"><input type="checkbox" id="fm-${x.k}" ${v ? 'checked' : ''}> ${x.l}</label>`;
    return `<label class="f">${x.l}<input class="input ${x.type === 'number' ? 'num' : ''}" id="fm-${x.k}" type="${x.type || 'text'}" value="${esc(v)}" ${x.attrs || ''}></label>`;
  };
  openModal(`${modalHead(title)}<div class="modal-b"><div class="grid2">${fields.map(f).join('')}</div></div>
    <div class="modal-f">${onDelete ? '<button class="btn danger" id="fm-del">ลบ</button>' : '<span></span>'}<div class="r"><button class="btn" data-act="close">ยกเลิก</button><button class="btn primary" id="fm-save">บันทึก</button></div></div>`);
  $('#fm-save').onclick = async () => {
    const out = {}; fields.forEach(x => { const el = $('#fm-' + x.k); out[x.k] = x.type === 'checkbox' ? el.checked : x.type === 'number' ? (+el.value || 0) : el.value.trim(); });
    $('#fm-save').disabled = true;
    try { if (await onSave(out) !== false) closeModal(); else $('#fm-save').disabled = false; } catch (e) { $('#fm-save').disabled = false; }
  };
  if (onDelete) $('#fm-del').onclick = () => confirmBox('ลบรายการนี้ถาวร?', 'ลบ', async () => { await onDelete(); closeModal(); toast('ลบแล้ว'); });
}
function teacherEditor(id) {
  let ack = false; const baseAt = (id && teacherById(id)?.editedAt) || '';
  const t = id ? teacherById(id) : { name: 'Kru ', subject: S.settings.subjects[0] || '', accountId: '', active: true, order: S.teachers.length + 1 };
  formModal(id ? `แก้ไข ${esc(t.name)}` : 'เพิ่มครู', [
    { k: 'name', l: 'ชื่อครู' }, { k: 'subject', l: 'วิชาหลัก', type: 'select', options: uniq(S.settings.subjects.concat(t.subject ? [t.subject] : [])).map(s => [s, s]) },
    { k: 'accountId', l: 'บัญชีรับเงินเมื่อบิลมีเฉพาะวิชาของครูคนนี้', type: 'select', options: [['', '–']].concat(S.accounts.map(a => [a.id, accLabel(a)])) },
    { k: 'order', l: 'ลำดับการแสดง', type: 'number' }, { k: 'active', l: 'ยังสอนอยู่', type: 'checkbox' },
  ], t, async v => { if (!v.name.trim() || v.name.trim() === 'Kru') { toast('ใส่ชื่อครู'); return false; } if (id && !ack && changedSince(teacherById(id), baseAt)) { ack = true; toast(conflictText(teacherById(id)), 10000); return false; } await store.set('teachers', id || ('T_' + (v.name.replace(/^kru\s*/i, '').toUpperCase().replace(/[^A-Z0-9]/g, '') || hashStr(v.name))), v); toast('บันทึกแล้ว'); });
}
function accountEditor(id) {
  let ack = false; const baseAt = (id && accountById(id)?.editedAt) || '';
  const a = id ? accountById(id) : { bank: 'KBANK', accountNo: '', accountName: '', note: '' };
  formModal(id ? 'แก้ไขบัญชี' : 'เพิ่มบัญชีรับเงิน', [
    { k: 'bank', l: 'ธนาคาร', type: 'select', options: uniq(BANKS.concat([a.bank])).map(b => [b, BANK_LABEL[b] || b]) }, { k: 'accountNo', l: 'เลขบัญชี' },
    { k: 'accountName', l: 'ชื่อบัญชี (Payable to)' }, { k: 'note', l: 'หมายเหตุ' },
  ], a, async v => { if (!v.accountNo) { toast('ใส่เลขบัญชี'); return false; } if (id && !ack && changedSince(accountById(id), baseAt)) { ack = true; toast(conflictText(accountById(id)), 10000); return false; } await store.set('accounts', id || `ACC_${v.bank}_${v.accountNo.replace(/\D/g, '').slice(-4)}`, v); toast('บันทึกแล้ว'); });
}
function studentEditor(id) {
  const s = id ? JSON.parse(JSON.stringify(studentById(id))) : { name: '', board: 'UK', year: 'Yr10', school: '', family: '', parentName: '', phone: '', note: '', active: true };
  s.board = stuBoard(s);
  // make each course's qualification and pricing explicit while editing (older records only carry `rate`)
  const courses = id ? JSON.parse(JSON.stringify(coursesOf(id))).map(c => ({ ...c, qualId: courseQualId(c), rateCustom: false, rate: courseRate(c) })) : [];
  ED = { kind: 'student', id, s, courses, prevED: ED && ED.kind === 'invoice' ? ED : null, baseAt: (id && studentById(id)?.editedAt) || '' };
  renderStudent();
}
const DEFAULT_YEAR = { UK: 'Yr10', US: 'G10', UNI: 'Uni' };
function applyQual(c, qid) { // the hourly price is always the qualification's price
  const q = qualById(qid); c.qualId = q ? q.id : ''; c.rate = q ? +q.price || 0 : 0; c.rateCustom = false;
}
function restudent(oldInferred) { // year or board changed: courses that followed the old automatic pick move to the new one
  const nowInferred = inferQualId(ED.s), quals = pricing()[ED.s.board] || [];
  ED.courses.forEach(c => { if (c._new || !c.qualId || c.qualId === oldInferred || !quals.some(q => q.id === c.qualId)) applyQual(c, nowInferred); });
}
function renderStudent() {
  const { s, courses } = ED, board = s.board, quals = pricing()[board] || [];
  const f = (k, l, extra = '') => `<label class="f">${l}<input class="input" data-sf="${k}" value="${esc(s[k] ?? '')}" ${extra}></label>`;
  const years = uniq((BOARD_YEARS[board] || []).concat(s.year ? [s.year] : []));
  const rateCell = c => { if (fileRate(c)) return `<b>${fmt(fileRate(c))}</b><div class="muted small" title="${esc(c.fileRate.file || '')}">จากไฟล์ ${esc(thMonthLong(c.fileRate.month || ''))}</div>`; const q = qualById(c.qualId); return q ? `<b>${fmt(q.price)}</b>` : '<span class="warn-t small">เลือก Qualification</span>'; };
  openModal(`${modalHead(ED.id ? `แก้ไข ${esc(s.name)}` : 'เพิ่มนักเรียน')}
  <div class="modal-b"><div class="grid3">${f('name', 'ชื่อนักเรียน')}
    <label class="f">Exam board<select class="input" data-sf="board">${Object.entries(BOARDS).map(([k, l]) => opt(k, l, k === board)).join('')}</select></label>
    <label class="f">ชั้นปี<select class="input" data-sf="year">${years.map(y => opt(y, yearEn(y), y === s.year)).join('')}</select></label>
    ${f('school', 'โรงเรียน')}${f('parentName', 'ชื่อผู้ปกครอง')}${f('phone', 'เบอร์โทร / LINE')}${f('family', 'กลุ่มพี่น้อง (สัญลักษณ์เดียวกัน)')}${f('note', 'หมายเหตุ')}<label class="check"><input type="checkbox" data-sf="active" ${s.active !== false ? 'checked' : ''}> ยังเรียนอยู่</label></div>
    <div class="sect"><h3><span>วิชาที่เรียน</span><button class="btn ghost sm" data-act="course-add">${I.plus}เพิ่มวิชา</button></h3>
      ${courses.length ? `<div class="tbl-wrap"><table class="lines"><thead><tr><th>วิชา</th><th>ครู</th><th>Qualification</th><th>บาท/ชม.</th><th>รับเงินเข้าบัญชี</th><th>เรียนอยู่</th><th class="n">ยอดคงเหลือ</th></tr></thead><tbody>
      ${courses.map((c, i) => `<tr><td><select class="input" data-cf="${i}.subject" aria-label="วิชา">${uniq(S.settings.subjects.concat([c.subject])).map(x => opt(x, x, x === c.subject)).join('')}</select></td>
        <td><select class="input" data-cf="${i}.teacherId" ${c._new ? '' : 'disabled'} aria-label="ครู">${teachersSorted().map(t => opt(t.id, t.name, t.id === c.teacherId)).join('')}</select></td>
        <td style="min-width:250px"><select class="input" data-cf="${i}.qualId" aria-label="Qualification">${quals.map(q => opt(q.id, `${q.name} · ${fmt(q.price)}`, q.id === c.qualId)).join('')}${c.qualId && !quals.some(q => q.id === c.qualId) && qualById(c.qualId) ? opt(c.qualId, `${qualById(c.qualId).name} (${BOARDS[qualById(c.qualId).board]})`, true) : ''}${qualById(c.qualId) ? '' : '<option value="" selected disabled>— เลือก Qualification —</option>'}</select></td>
        <td class="n" style="width:90px">${rateCell(c)}</td>
        <td><select class="input" data-cf="${i}.accountId" aria-label="บัญชีรับเงิน"><option value="">ตามครู</option>${S.accounts.map(a => opt(a.id, accShort(a), a.id === c.accountId)).join('')}</select></td>
        <td><input type="checkbox" data-cf="${i}.active" ${c.active !== false ? 'checked' : ''} aria-label="เรียนอยู่"></td>
        <td class="n">${c._new ? '' : `${fmt(balanceNow(c.id))}<div><button class="btn ghost sm" data-act="adj-add" data-i="${i}">ปรับยอด</button></div>`}</td></tr>
        ${(c.adjustments || []).length ? `<tr><td colspan="7" class="muted small">ปรับยอด: ${c.adjustments.map(a => `${esc(thMonth(a.month))} ${a.amount > 0 ? '+' : ''}${fmt(a.amount)} (${esc(a.note || '')})`).join(' · ')}</td></tr>` : ''}`).join('')}
      </tbody></table></div><div class="muted small">ราคาต่อชั่วโมงตาม Qualification ที่เลือก แก้ราคาได้ที่ ข้อมูลหลัก › ราคาค่าเรียน (บิลร่างเปลี่ยนตามให้เอง)</div>` : '<div class="muted small">ยังไม่มีวิชา</div>'}</div></div>
  <div class="modal-f">${ED.id && !S.invoices.some(i => i.studentId === ED.id) ? '<button class="btn danger" data-act="student-del">ลบนักเรียน</button>' : '<span></span>'}<div class="r"><button class="btn" data-act="close">ยกเลิก</button><button class="btn primary" data-act="student-save">บันทึก</button></div></div>`, 'wide');
  $('#modal-root').onchange = e => {
    const t = e.target;
    if (t.dataset.sf) {
      const k = t.dataset.sf, before = inferQualId(ED.s);
      ED.s[k] = t.type === 'checkbox' ? t.checked : t.value;
      if (k === 'board' && !(BOARD_YEARS[ED.s.board] || []).includes(ED.s.year)) ED.s.year = DEFAULT_YEAR[ED.s.board];
      if (k === 'board' || k === 'year') { restudent(before); renderStudent(); }
      return;
    }
    if (t.dataset.cf) {
      const [i, k] = t.dataset.cf.split('.'); const c = ED.courses[+i];
      if (k === 'qualId') { applyQual(c, t.value); return renderStudent(); }
      c[k] = t.type === 'checkbox' ? t.checked : t.value;
      if (k === 'subject' && c._new) { const tt = teachersSorted().find(x => x.subject === c.subject); if (tt) c.teacherId = tt.id; renderStudent(); }
    }
  };
}
async function saveStudent() {
  const { s, courses } = ED; if (!s.name.trim()) return toast('ใส่ชื่อนักเรียน');
  if (ED.id && !ED.conflictOk) { const cur = studentById(ED.id); if (changedSince(cur, ED.baseAt)) { ED.conflictOk = true; return toast(conflictText(cur), 10000); } }
  const noQ = courses.find(c => c.active !== false && !qualById(c.qualId));
  if (noQ) return toast(`เลือก Qualification ให้วิชา ${noQ.subject} ก่อนบันทึก`);
  const sid = ED.id || ('S_' + slug(s.name) + '_' + slug(s.year));
  if (!ED.id && studentById(sid)) return toast('มีนักเรียนชื่อและชั้นปีนี้แล้ว');
  const btn = $('[data-act="student-save"]'); btn.disabled = true;
  try {
    await store.set('students', sid, clean(s));
    const saved = {};
    for (const c of courses) {
      const cid = c.id || `C_${sid.slice(2)}_${String(c.teacherId).slice(2).toLowerCase()}`;
      const prev = courseById(cid), q = qualById(c.qualId);
      const data = clean({ ...c, studentId: sid, qualId: q ? q.id : '', rateCustom: false, rate: q ? +q.price || 0 : 0 });
      saved[cid] = q;
      if (!prev || JSON.stringify(clean(prev)) !== JSON.stringify(data)) await store.set('courses', cid, data);
    }
    const back = ED.prevED; closeModal(); toast('บันทึกนักเรียนแล้ว');
    if (back) { ED = back; if (ED.d.status === 'draft') ED.d.sections.forEach(x => { const q = saved[x.courseId]; if (q) { x.rate = +q.price || 0; x.qual = q.name; } }); openModal(invoiceHTML(), 'wide'); bindInvoice(); fitAll($('#ed-paper')); }
  } catch (e) { btn.disabled = false; }
}
const SCHOOL_KEYS = ['schoolName', 'phone', 'lineId', 'address', 'invoicePrefix', 'receiptPrefix', 'issueDay', 'dueDay', 'defaultAccountId', 'subjects', 'reviewers'];
const schoolPart = s => JSON.stringify(SCHOOL_KEYS.map(k => s[k] ?? ''));
async function saveSchool() {
  const g = k => $('#set-' + k).value.trim();
  if (FD.school && !FD.school.ack && schoolPart(S.settings) !== FD.school.base && S.settings.editedBy !== ME.id) { FD.school.ack = true; return toast(conflictText(S.settings), 10000); }
  const s = { ...S.settings, schoolName: g('schoolName'), phone: g('phone'), lineId: g('lineId'), address: g('address'), invoicePrefix: g('invoicePrefix') || 'INV', receiptPrefix: g('receiptPrefix') || 'RC', issueDay: +g('issueDay') || 1, dueDay: +g('dueDay') || 3, defaultAccountId: g('defaultAccountId'), subjects: g('subjects').split(',').map(x => x.trim()).filter(Boolean), reviewers: uniq(g('reviewers').split(',').map(x => x.trim()).filter(Boolean)) };
  if (!s.reviewers.length) delete s.reviewers; // empty: Mo, Oil
  await store.set('settings', 'main', clean(s)); FD.school = null; toast('บันทึกแล้ว'); render();
}
// "Yr1-Yr8, G10" -> ['Yr1', ..., 'Yr8', 'G10']
function normYearTok(t) {
  t = String(t).trim(); if (/^uni/i.test(t)) return 'Uni';
  const m = t.match(/^(yr|year|y|g|grade)\s*\.?\s*(\d{1,2})$/i);
  return m ? (/^g/i.test(m[1]) ? 'G' : 'Yr') + +m[2] : t;
}
function expandYears(txt) {
  return uniq(String(txt || '').split(/[,;/]+/).map(x => x.trim()).filter(Boolean).flatMap(tok => {
    const m = tok.match(/^([A-Za-z]+)\s*\.?\s*(\d{1,2})\s*[-–]\s*(?:[A-Za-z]+)?\s*\.?\s*(\d{1,2})$/);
    if (m) { const out = []; for (let i = +m[2]; i <= +m[3]; i++) out.push(normYearTok(m[1] + i)); return out; }
    return [normYearTok(tok)];
  }));
}
function compactYears(ys) {
  const groups = {}, rest = [];
  for (const y of ys || []) { const m = String(y).match(/^([A-Za-z]+)(\d+)$/); if (m) (groups[m[1]] ||= []).push(+m[2]); else rest.push(y); }
  const out = [];
  for (const [p, ns] of Object.entries(groups)) {
    const n = uniq(ns).sort((a, b) => a - b); let i = 0;
    while (i < n.length) { let j = i; while (j + 1 < n.length && n[j + 1] === n[j] + 1) j++; out.push(j > i ? `${p}${n[i]}-${p}${n[j]}` : `${p}${n[i]}`); i = j + 1; }
  }
  return out.concat(rest).join(', ');
}
function pricingFromForm() {
  const p = {};
  for (const b of Object.keys(BOARDS)) p[b] = $$(`tbody[data-board="${b}"] tr[data-qid]`).map(tr => ({ id: tr.dataset.qid, name: $('[data-pq="name"]', tr).value.trim(), years: expandYears($('[data-pq="years"]', tr).value), price: r2(+$('[data-pq="price"]', tr).value || 0) }));
  return p;
}
async function savePricing() {
  const oldP = pricing(), newP = pricingFromForm(), fd = FD.pricing || (FD.pricing = pricingDraftStart());
  const bad = allQuals(newP).find(q => !q.name || !(q.price > 0));
  if (bad) return toast('ใส่ชื่อและราคาต่อชั่วโมงให้ครบทุกแถว');
  if (!fd.ack && JSON.stringify(oldP) !== fd.base && S.settings.editedBy !== ME.id) { fd.ack = true; renderPricingBar(); return toast(conflictText(S.settings), 10000); }
  const low = allQuals(newP).filter(q => q.price < 300), lowKey = low.map(q => q.id + q.price).join();
  if (low.length && fd.lowAck !== lowKey) { fd.lowAck = lowKey; renderPricingBar(); return toast(`ราคา ${low.map(q => `${q.name} ${fmt(q.price)}`).join(', ')} บาท/ชม. ต่ำผิดปกติ (ราคาเป็นบาทต่อชั่วโมง เช่น 1300) ถ้าถูกต้องจริง กดบันทึกอีกครั้ง`, 10000); }
  const taken = {}; for (const q of allQuals(newP)) for (const y of q.years) { if (taken[q.board + y]) return toast(`ชั้นปี ${y} อยู่ในสองระดับของ ${BOARDS[q.board]} เลือกไว้ที่เดียว`); taken[q.board + y] = 1; }
  // Prices live in the table, so a price change needs no course writes. A course is written only to pin its
  // qualification: older courses that only infer it, and courses that followed their year when that year moves.
  const writes = [];
  for (const c of S.courses) {
    const stu = studentById(c.studentId), cur = courseQualId(c, oldP), oldAuto = inferQualId(stu, oldP), newAuto = inferQualId(stu, newP);
    let want = cur;
    if (newAuto && (cur === oldAuto || !qualById(cur, newP))) want = newAuto; // was the automatic pick for the year: follow the year
    if (!qualById(want, newP)) continue;
    const q = qualById(want, newP);
    if (c.qualId !== want || c.rateCustom) writes.push({ id: c.id, data: clean({ ...c, qualId: want, rateCustom: false, rate: +q.price }) });
  }
  const btn = $('[data-act="save-pricing"]'); if (btn) btn.disabled = true;
  try {
    await store.set('settings', 'main', clean({ ...S.settings, pricing: newP }));
    for (let i = 0; i < writes.length; i++) { if (writes.length > 5 && i % 10 === 0) toast(`กำลังอัปเดตวิชา ${i}/${writes.length}`, 1500); await saveWithRetry('courses', writes[i].id, writes[i].data); }
    try { await store.set('settings', 'pricingHistory', { items: [{ at: new Date().toISOString(), by: ME.id || null, before: oldP, after: newP }].concat(S.pricingHistory || []).slice(0, 30) }); } catch (e) { /* the prices are saved; only the history line is missing */ }
    FD.pricing = null; render();
    toast('บันทึกราคาแล้ว วิชาและบิลร่างใช้ราคาใหม่ บิลที่ส่งไปแล้วไม่เปลี่ยน', 5000);
  } finally { if (btn) btn.disabled = false; }
}

/* ================= event delegation ================= */
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#modal-root').innerHTML) closeModal(); });
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, id = el.dataset.id, v = el.dataset.v;
  const writes = ['inv-new', 'inv-edit', 'pay-new', 'inv-paid', 'inv-paid-sel', 'tick-sel', 'wipe-bills', 'batch-open', 'cls-add', 'cls-edit', 'save-school', 'save-pricing', 'teacher-edit', 'account-edit', 'student-edit', 'imp-run'];
  if (writes.includes(act) && !S.canWrite) return toast('บัญชีนี้ดูได้อย่างเดียว');
  const d = ED && ED.d;
  switch (act) {
    case 'close': if (ED && ED.kind === 'student' && ED.prevED) { const b = ED.prevED; closeModal(); ED = b; openModal(invoiceHTML(), 'wide'); bindInvoice(); fitAll($('#ed-paper')); } else closeModal(); break;
    case 'dash-month': S.ui.month = v; render(); break;
    case 'inv-status': S.ui.invStatus = v; render(); break;
    case 'cls-filter': S.ui.clsFilter = v; render(); break;
    case 'pay-filter': S.ui.payFilter = v; render(); break;
    case 'go-filter': if (el.dataset.r === 'invoices') S.ui.invStatus = v; if (el.dataset.r === 'classes') S.ui.clsFilter = v; if (el.dataset.r === 'payments') S.ui.payFilter = v; break;
    case 'goto-import': S.ui.masterTab = 'import'; if (route() === 'master') render(); break;
    case 'master-tab': S.ui.masterTab = v; if (route() === 'master') render(); break;
    case 'inv-new': invoiceEditor(null, v); break;
    case 'inv-edit': invoiceEditor(id); break;
    case 'inv-st': d.status = v; if (v === 'draft') applyDraftPrices(d); rerenderInvoice(); break;
    case 'inv-save': saveInvoice(); break;
    case 'inv-del': { const iid = ED.id, back = ED; deleteBills([iid], () => { ED = back; openModal(invoiceHTML(), 'wide'); bindInvoice(); fitAll($('#ed-paper')); }); break; }
    case 'sec-add': { const c = courseById($('#add-course').value); if (c) { d.sections.push(newSection(c, d.month)); rerenderInvoice(); } break; }
    case 'sec-new': {
      const a = ED.add || {}; if (!a.subject) { toast('เลือกวิชาก่อน'); break; } if (!a.teacherId) { toast('เลือกครูก่อน'); break; }
      const subj = appSubject(a.subject), own = d.studentId ? coursesOf(d.studentId).find(c => c.teacherId === a.teacherId && sameSubj(c.subject, subj)) : null;
      if (own || d.sections.some(x => x.teacherId === a.teacherId && sameSubj(x.subject, subj))) {
        if (d.sections.some(x => x.courseId && own && x.courseId === own.id) || !own) { toast('วิชานี้อยู่ในบิลแล้ว'); break; }
        d.sections.push(newSection(own, d.month)); ED.add = null; rerenderInvoice(); break; // the student already learns it: use that course
      }
      const sec = { courseId: '', _new: { qualId: '' }, subject: subj, teacherId: a.teacherId, rate: 0, qual: '', plannedHours: 0, classes: [], carry: 0 };
      setNewQual(sec, a.qualId); d.sections.push(sec);
      if (!d.payToAccountId) d.payToAccountId = defaultPayTo(d.sections.filter(x => x.courseId)) || S.settings.defaultAccountId || '';
      ED.add = null; rerenderInvoice(); break;
    }
    case 'sec-del': d.sections.splice(+el.dataset.i, 1); rerenderInvoice(); break;
    case 'carry-refresh': { const sec = d.sections[+el.dataset.i]; sec.carry = balanceBefore(sec.courseId, d.month); rerenderInvoice(); break; }
    case 'use-class-hours': { const sec = d.sections[+el.dataset.i]; sec.plannedHours = bookedRowHours(sec); rerenderInvoice(); break; }
    case 'rest-del': { const sec = d.sections[+el.dataset.i]; sec.plannedHours = bookedRowHours(sec); rerenderInvoice(); break; }
    case 'rest-add': { const sec = d.sections[+el.dataset.i]; sec.plannedHours = r2(bookedRowHours(sec) + 1); rerenderInvoice(`s.${el.dataset.i}.rest`); break; }
    case 'cls-row': { const si = +el.dataset.i, sec = d.sections[si], last = (sec.classes || []).slice().sort(byTime).pop(); addPlanned(si, [{ date: '', start: '', end: '', hours: last?.hours || 1 }]); rerenderInvoice(`c.${si}.${sec.classes.length - 1}.desc`); break; }
    case 'pcls-row': { const si = +el.dataset.i, sec = d.sections[si]; sec.prevClasses ||= []; const last = sec.prevClasses.slice().sort(byTime).pop(); sec.prevClasses.push({ date: '', start: '', end: '', hours: last?.hours || 1, status: 'completed', note: '' }); sec._prevAuto = false; carryFromPrev(sec); rerenderInvoice(`pc.${si}.${sec.prevClasses.length - 1}.desc`); break; }
    case 'pcls-del': { const [si, ci] = el.dataset.i.split('.'); const sec = d.sections[+si]; sec.prevClasses.splice(+ci, 1); sec._prevAuto = false; carryFromPrev(sec); rerenderInvoice(); break; }
    case 'pcls-reset': { const sec = d.sections[+el.dataset.i]; sec.prevClasses = prevSourceClasses(d, sec); sec._prevAuto = true; carryFromPrev(sec); rerenderInvoice(); break; }
    case 'cls-del': { const [si, ci] = el.dataset.i.split('.'), sec = d.sections[+si]; editPlan(sec, () => { sec.classes.splice(+ci, 1); }); rerenderInvoice(); break; }
    case 'cls-weekly': addWeekly(+el.dataset.i); break;
    case 'dt-pick': dtPick(el); break;
    case 'dt-ok': dtApply(el.dataset.for); break;
    case 'dt-cancel': closeDtPick(); break;
    case 'extra-add': (d.extras ||= []).push({ label: '', amount: 0 }); rerenderInvoice(`x.${d.extras.length - 1}.label`); break;
    case 'extra-del': d.extras.splice(+el.dataset.i, 1); rerenderInvoice(); break;
    case 'payrow-add': (d.payments ||= []).push({ date: todayISO(), time: '', fromBank: '', toAccountId: d.payToAccountId, amount: Math.max(0, r2(invTotal(d) - invPaid(d))), note: '' }); rerenderInvoice(); break;
    case 'payrow-del': d.payments.splice(+el.dataset.i, 1); rerenderInvoice(); break;
    case 'pay-new': paymentModal(id); break;
    case 'inv-paid': markPaid([id]); break;
    case 'inv-paid-sel': markPaid(invSelected(v).map(i => i.id), true); break;
    case 'tick-sel': tickSelected(v); break;
    case 'inv-sel-clear': INV_SEL.clear(); $$('.inv-sel').forEach(c => { c.checked = false; c.closest('tr').classList.remove('picked'); }); updateInvBulk(); break;
    case 'batch-open': batchModal(v); break;
    case 'cls-add': classModal(v); break;
    case 'cls-edit': classModal(S.ui.month, v); break;
    case 'teacher-edit': teacherEditor(id); break;
    case 'account-edit': accountEditor(id); break;
    case 'student-edit': studentEditor(id); break;
    case 'student-save': saveStudent(); break;
    case 'student-del': { const sid = ED.id; confirmBox('ลบนักเรียนคนนี้และวิชาของเขา?', 'ลบ', async () => { for (const c of coursesOf(sid)) await store.del('courses', c.id); await store.del('students', sid); closeModal(); toast('ลบแล้ว'); }); break; }
    case 'course-add': { const t = teachersSorted().find(x => x.active !== false) || teachersSorted()[0]; ED.courses.push({ _new: true, subject: t?.subject || S.settings.subjects[0], teacherId: t?.id || '', accountId: '', active: true, adjustments: [] }); applyQual(ED.courses[ED.courses.length - 1], inferQualId(ED.s)); renderStudent(); break; }
    case 'hours-from-usage': { const sec = d.sections[+el.dataset.i], u = usageOf(sec.courseId, d.month); if (u) sec.plannedHours = usageHours(u); rerenderInvoice(); break; }
    case 'usage-del': confirmBox(`ลบชั่วโมงจากตารางเรียนของ${esc(thMonthLong(v))}? เดือนนี้จะกลับไปคิดตามคลาสที่ลงในบิล (บิลร่างเดือนถัดไปกด “ใช้ยอดล่าสุด” อีกครั้ง)`, 'ลบ', async () => { await store.del('usage', v); S.usage = S.usage.filter(x => (x.month || x.id) !== v); invalidate(); closeModal(); toast('ลบแล้ว'); render(); }); break;
    case 'chk-toggle': toggleCheck(el.dataset.id); break;
    case 'mig-close': MIG.results = []; MIG.error = ''; render(); break;
    case 'carry-refresh-all': el.disabled = true; refreshDraftCarries(v); break;
    case 'slip-up': pickSlip(el.dataset.id); break;
    case 'slip-view': viewSlip(v); break;
    case 'chk-ed': { if (!ME.id) break; const by = checkedBy(d); d.checkedBy = by.some(c => c.id === ME.id) ? by.filter(c => c.id !== ME.id) : by.concat([{ id: ME.id, at: new Date().toISOString() }]); rerenderInvoice(); break; }
    case 'rate-refresh': { const sec = d.sections[+el.dataset.i], c = courseById(sec.courseId); if (c) { sec.rate = courseRate(c); sec.qual = qualName(c); } rerenderInvoice(); break; }
    case 'adj-add': { const c = ED.courses[+el.dataset.i], back = ED;
      formModal(`ปรับยอดยกมา ${esc(c.subject)}`, [{ k: 'month', l: 'มีผลตั้งแต่บิลเดือน', type: 'month' }, { k: 'amount', l: 'จำนวนเงิน (+ เครดิต / − ค้างจ่าย)', type: 'number' }, { k: 'note', l: 'เหตุผล' }],
        { month: nextBillingMonth(), amount: 0, note: '' }, async v2 => { if (!v2.amount) { toast('ใส่จำนวนเงิน'); return false; } const cc = JSON.parse(JSON.stringify(courseById(c.id))); (cc.adjustments ||= []).push(v2); await store.set('courses', c.id, clean(cc)); c.adjustments = cc.adjustments; toast('บันทึกการปรับยอดแล้ว'); setTimeout(() => { ED = back; renderStudent(); }, 0); }); break; }
    case 'save-school': saveSchool(); break;
    case 'save-pricing': savePricing(); break;
    case 'price-add': { const tb = $(`tbody[data-board="${v}"]`); tb.insertAdjacentHTML('beforeend', priceRow(v, { id: `${v}_${Date.now().toString(36)}`, name: '', years: [], price: 0 })); pricingDraftUpdate(); $('tr:last-child [data-pq="name"]', tb).focus(); break; }
    case 'price-del': el.closest('tr').remove(); pricingDraftUpdate(); break;
    case 'pricing-discard': FD.pricing = null; render(); break;
    case 'school-discard': FD.school = null; render(); break;
    case 'pricing-use': { const h = (S.pricingHistory || [])[+v]; if (h) { FD.pricing = { ...pricingDraftStart(), rows: pricingRowsOf(h[el.dataset.w] || h.after) }; render(); toast('ใส่ราคาชุดนี้ในตารางแล้ว ตรวจแล้วกด "บันทึกราคา"', 5000); } break; }
    case 'doc-invoice': openDoc('invoice', id); break;
    case 'doc-receipt': openDoc('receipt', id); break;
    case 'doc-png': exportDoc('png'); break;
    case 'doc-pdf': exportDoc('pdf'); break;
    case 'doc-copy': copyDocText(v); break;
    case 'export-xlsx': exportXlsx(v); break;
    case 'imp-run': runImport(); break;
  }
});
