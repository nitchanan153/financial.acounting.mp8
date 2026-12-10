/* ================= bills for a month from the timetable file =================
   On the monthly bills page, "สร้างบิลจากตารางเรียน" reads the class planner's monthly summary
   (student-bills-YYYY-MM-summary.csv; the per-class file works too) and makes one draft bill per student: every subject
   at the hours booked (taught or not does not matter) and the file's price per hour, less the file's credit from the
   previous month, so a bill's total is the file's "Amount paid". Bills made this way keep the file's prices and
   credits (fromTimetable in core.js). Students and subjects are matched as in the timetable import (planner.js); what
   the app cannot decide waits for a choice, and that student's bill waits with it. A bill already sent or paid is
   never changed; a draft without payments is replaced. */
let BL = null;
const blNeedsStu = r => r.booked > 0 && !r.stu;
const blNeedsCrs = r => r.booked > 0 && !!r.stu && r.stu !== '__skip' && !r.crs;
const blNeeds = r => blNeedsStu(r) || blNeedsCrs(r);
const blReady = r => r.booked > 0 && !!r.stu && r.stu !== '__skip' && !!r.crs && r.crs !== 'skip';
const blStuKey = r => r.stu && r.stu !== '__new' ? r.stu : 'new:' + plKey(r.name) + '|' + r.year;

function blCourseAuto(r) {
  if (!(r.booked > 0) || !r.stu || r.stu === '__skip') return r.booked > 0 ? '' : 'skip';
  const c = plCourseAuto(r);
  return c === 'split' || c === 'skip' ? '' : c; // a bill needs one teacher per subject: a person chooses
}

async function blPick(file) {
  BL = { fileName: file.name, state: 'reading' }; blRender();
  let res;
  try { res = parsePlanner(await readPlannerFile(file)); }
  catch (e) { if (!e.plMsg) console.error(e); BL = { fileName: file.name, error: e.plMsg || `อ่านไฟล์ ${file.name} ไม่ได้ ใช้ไฟล์ .csv หรือ .xlsx จากตารางเรียน` }; return blRender(); }
  if (res.error) { BL = { fileName: file.name, error: res.error }; return blRender(); }
  const rows = res.rows.map((r, i) => ({ ...r, i, booked: r4(+r.booked || 0) }));
  for (const r of rows) {
    r.used = r.booked; // what a bill charges: the hours booked
    const a = plStudentAuto(r); r.stu = a.id; r.how = a.how; r.cands = a.cands || [];
    if (!r.stu && a.how === 'none') { const sim = plSimilar(r); if (sim.length) { r.how = 'similar'; r.cands = sim; } else if (r.booked > 0) { r.stu = '__new'; r.how = 'new'; } }
    r.crs = blCourseAuto(r); r.ask = blNeeds(r); r.askStu = blNeedsStu(r); // rows a person answers stay listed until their bill is made
  }
  BL = { fileName: file.name, rows, months: uniq(rows.map(r => r.month)).sort(), kind: res.kind || 'summary', state: 'review' };
  S.ui.month = BL.months[0]; S.ui.invStatus = 'all';
  if (!rows.some(blNeeds)) await blRun(); else render();
}

async function blRun() {
  if (!BL || BL.state === 'saving') return;
  BL.state = 'saving'; blRender();
  const map = plMap(); map.students = { ...map.students }; map.courses = { ...map.courses };
  const newStu = {}, newCrs = {}, newTch = {}, jobs = [], priced = {};
  const waiting = new Set(BL.rows.filter(blNeeds).map(blStuKey));
  const ready = BL.rows.filter(r => blReady(r) && !r.billed && !waiting.has(blStuKey(r)));
  for (const r of BL.rows) if (r.stu === '__skip') map.students[r.sid] = '__skip';
  // the year most rows give a student becomes that student's year (as the timetable import does)
  const votes = {}, courseNow = {}, yearNotes = [];
  for (const r of ready) if (r.year && !r.stu.startsWith('__')) { const v = (votes[r.stu] ||= {}); v[r.year] = (v[r.year] || 0) + (r.classes || 1); }
  for (const [sid, v] of Object.entries(votes)) {
    const st = studentById(sid), y = Object.entries(v).sort((a, b) => b[1] - a[1])[0][0], ch = st && st.year !== y ? yearChange(st, y) : null;
    if (!ch) continue;
    yearNotes.push(ch.note);
    const d = { ...st }; delete d.id; d.year = y; jobs.push(['students', sid, clean(d)]);
    ch.courses.forEach(c => { jobs.push(['courses', c.id, c.data]); courseNow[c.id] = { id: c.id, ...c.data }; });
  }
  const bills = {}, usageDocs = {};
  for (const r of ready) {
    let sid = r.stu;
    if (sid === '__new') {
      const ex = S.students.find(s => plKey(s.name) === plKey(r.name) && (!r.year || s.year === r.year));
      if (ex) sid = ex.id;
      else {
        const key = plKey(r.name) + '|' + r.year;
        if (!newStu[key]) { let id = 'S_' + slug(plName(r.name)) + '_' + slug(r.year || 'na'), n = 2; while (studentById(id) || Object.values(newStu).some(x => x.id === id)) id = id.replace(/_\d+$/, '') + '_' + n++; newStu[key] = { id, data: newStudentDraft(r) }; }
        sid = newStu[key].id;
      }
    }
    map.students[r.sid] = sid;
    const stu = studentById(sid) || Object.values(newStu).find(x => x.id === sid)?.data;
    let cid = r.crs, tid = null;
    if (cid.startsWith('newT:')) { const t = teacherByName(cid.slice(5)); tid = t ? t.id : newTeacherFor(cid.slice(5), r.subject, newTch).id; cid = null; }
    else if (cid.startsWith('new:')) { tid = cid.slice(4); cid = null; }
    if (!cid) {
      cid = newCourseId(sid, tid);
      const taken = courseById(cid) || newCrs[cid];
      if (taken && !sameSubj(taken.subject, r.subject)) cid += '_' + slug(r.subject);
      if (!courseById(cid) && !newCrs[cid]) { const q = qualById(inferQualId(stu)); newCrs[cid] = { studentId: sid, teacherId: tid, subject: r.subject, qualId: q ? q.id : '', rateCustom: false, rate: q ? +q.price : 0, accountId: '', active: true, adjustments: [] }; }
    }
    map.courses[plCourseKey(r)] = cid; r._sid = sid; r._cid = cid;
    let course = courseNow[cid] || courseById(cid) || { id: cid, ...newCrs[cid] };
    const rate = r.price > 0 ? r.price : courseRate(course);
    if (r.price > 0) { // the file's price becomes the course's price (unless a later month's file already set one)
      const fr = course.fileRate, mark = { rate: r.price, month: r.month, file: BL.fileName };
      if (!fr || (fr.month || '') < r.month || ((fr.month || '') === r.month && +fr.rate !== r.price)) {
        if (newCrs[cid]) newCrs[cid].fileRate = mark;
        else { const d = { ...course, fileRate: mark }; delete d.id; course = courseNow[cid] = { id: cid, ...d }; priced[cid] = d; }
      }
    }
    const creditH = Math.min(+r.creditH || 0, r.booked); // credit beyond this month's hours stays with the timetable
    const sec = { courseId: cid, subject: course.subject || r.subject, teacherId: course.teacherId, qual: qualName(course), rate, plannedHours: r.booked, carry: Math.round(creditH * rate), creditHours: creditH,
      classes: (r.list || []).map(c => ({ date: c.date, start: c.start, end: c.end, hours: c.hours, status: c.status, note: c.note || '', planned: true })) };
    if (!(r.list || []).length && (r.timeText || r.dateText)) sec.classText = r.timeText || r.dateText; // the file's words when they could not be read as dates
    /* The month's classes as the file has them, kept as that month's timetable (usage), which next month's bills read for
       "Actual Classes Conducted". Uploading the same month's file again at the month's end brings the classes' final
       statuses there; bills already sent are left as they are. Other courses already kept for the month stay. */
    const ud = (usageDocs[r.month] ||= (() => { const ex = S.usage.find(u => (u.month || u.id) === r.month); return { month: r.month, file: BL.fileName, importedAt: new Date().toISOString(), rows: ex ? JSON.parse(JSON.stringify(ex.rows || {})) : {} }; })());
    ud.rows[cid] = { taught: r.taught || 0, late: r.late || 0, cancelled: r.cancelled || 0, pending: r.pending || 0, booked: r.booked, classes: r.classes || (r.list || []).length, from: [`${r.name}${r.year ? ' ' + r.year : ''} · ${r.subject}`],
      ...((r.list || []).length ? { list: r.list.map(c => ({ date: c.date, start: c.start, end: c.end, hours: c.hours, status: c.status, note: c.note || '' })) } : {}) };
    const b = (bills[sid + '|' + r.month] ||= { sid, month: r.month, secs: [], fileAmount: 0, name: r.name });
    b.secs.push(sec); b.fileAmount = r2(b.fileAmount + (r.amount !== null && r.amount !== undefined ? r.amount : sec.plannedHours * rate - sec.carry));
  }
  Object.values(newTch).forEach(x => jobs.unshift(['teachers', x.id, x.data]));
  Object.values(newStu).forEach(x => jobs.push(['students', x.id, x.data]));
  Object.entries(newCrs).forEach(([id, c]) => jobs.push(['courses', id, c]));
  Object.entries(priced).forEach(([id, c]) => jobs.push(['courses', id, clean(c)]));
  Object.values(usageDocs).forEach(d => jobs.push(['usage', d.month, clean(d)]));
  const subjSet = settingsWithSubjects(Object.values(newCrs).map(c => c.subject));
  if (subjSet) jobs.push(['settings', 'main', subjSet]);
  jobs.push(['settings', 'plannerMap', map]);
  const nums = S.invoices.map(i => i.number), made = [], replaced = [], kept = [], off = []; let billTotal = 0, fileTotal = 0;
  for (const b of Object.values(bills).sort((x, y) => x.name.localeCompare(y.name))) {
    const ex = S.invoices.filter(i => i.studentId === b.sid && i.month === b.month);
    const open = ex.find(i => i.status === 'draft' && !(i.payments || []).length);
    if (ex.length && !open) { kept.push(ex[0].number); continue; } // already sent or paid: left as it is
    let doc, id;
    if (open) { doc = JSON.parse(JSON.stringify(open)); delete doc.id; if (JSON.stringify(open.sections) !== JSON.stringify(b.secs)) { delete doc.reviewed; delete doc.review; delete doc.ready; } doc.sections = b.secs; /* changed bills need checking again */ doc.payToAccountId ||= defaultPayTo(b.secs); id = open.id; replaced.push(open.number); }
    else {
      const number = nextNo(S.settings.invoicePrefix || 'INV', b.month, nums); nums.push(number);
      doc = { number, studentId: b.sid, month: b.month, issueDate: `${b.month}-${pad(S.settings.issueDay || 1)}`, dueDate: `${b.month}-${pad(S.settings.dueDay || 3)}`, sections: b.secs, extras: [], payToAccountId: defaultPayTo(b.secs), status: 'draft', payments: [], checks: {}, checkedBy: [], note: '' };
      id = store.newId('invoices'); made.push(number);
    }
    doc.src = 'timetable'; doc.srcFile = BL.fileName; doc.total = invTotal(doc);
    if (Math.abs(doc.total - b.fileAmount) > 1) off.push(`${doc.number} ${b.name}: บิล ${fmt(doc.total)} · ไฟล์ ${fmt(b.fileAmount)}`);
    billTotal = r2(billTotal + doc.total); fileTotal = r2(fileTotal + b.fileAmount);
    jobs.push(['invoices', id, clean(doc)]);
  }
  let done = 0;
  try { for (const [c, id, data] of jobs) { await saveWithRetry(c, id, data); done++; blProgress(`กำลังสร้างบิล ${done}/${jobs.length}`); } }
  catch (e) { BL.state = 'review'; BL.saveError = writeErrorText(e); render(); toast('ยังไม่ได้บันทึก: ' + BL.saveError, 8000); return; }
  addTeachersLocally(newTch);
  for (const r of BL.rows) { if (r.stu === '__new' && r._sid) r.stu = r._sid; if (r.crs && r.crs.startsWith('new') && r._cid) r.crs = r._cid; }
  BL.saveError = ''; ready.forEach(r => { r.billed = true; });
  BL.result = { made, replaced, kept, off, years: yearNotes, total: billTotal, fileTotal, newStu: Object.values(newStu).map(x => `${x.data.name} ${yearEn(x.data.year)}`),
    newCrs: Object.entries(newCrs).map(([, c]) => `${(studentById(c.studentId) || Object.values(newStu).find(x => x.id === c.studentId)?.data || {}).name || ''} · ${c.subject} · ${tName(c.teacherId)}`),
    priced: Object.keys(priced).length + Object.values(newCrs).filter(c => c.fileRate).length, newTch: Object.values(newTch).map(x => x.data.name), skipped: BL.rows.filter(r => !(r.booked > 0)).length,
    usage: Object.values(usageDocs).map(d => `${thMonthLong(d.month)} ${ready.filter(r => r.month === d.month).length} วิชา`) };
  BL.state = 'done';
  toast(`สร้างบิล ${made.length} ใบ${replaced.length ? ` · แทนที่ร่างเดิม ${replaced.length} ใบ` : ''}${kept.length ? ` · ไม่แก้บิลที่ส่งแล้ว ${kept.length} ใบ` : ''}`, 5000);
  render();
}
function blProgress(t) { const el = $('#bl-progress'); if (el) el.textContent = t; }

function blStuSelect(r) {
  const first = (r.cands || []).map(studentById).filter(Boolean), rest = [...S.students].filter(x => !first.includes(x)).sort((a, b) => a.name.localeCompare(b.name));
  const o = x => opt(x.id, `${x.name} · ${yearEn(x.year)}`, x.id === r.stu);
  return `<select class="input" data-bl-stu="${r.i}" aria-label="นักเรียนในระบบ"><option value="">— เลือกนักเรียน —</option>${opt('__new', `+ เพิ่มนักเรียนใหม่ ${plName(r.name)} ${yearEn(r.year)}`, r.stu === '__new')}
    ${first.length ? `<optgroup label="ชื่อใกล้เคียง">${first.map(o).join('')}</optgroup>` : ''}<optgroup label="นักเรียนทั้งหมด">${rest.map(o).join('')}</optgroup>${opt('__skip', 'ไม่ทำบิลแถวนี้', r.stu === '__skip')}</select>`;
}
function blCrsSelect(r) {
  const cs = r.stu === '__new' ? [] : subjCourses(r.stu, r.subject), has = new Set(cs.map(c => c.teacherId));
  const ts = subjTeachers(r.subject).concat(teachersSorted().filter(t => !sameSubj(t.subject, r.subject))).filter(t => !has.has(t.id));
  return `<select class="input" data-bl-crs="${r.i}" aria-label="วิชาในระบบ"><option value="" ${r.crs ? '' : 'selected'}>— เลือกครู —</option>
    ${cs.map(c => opt(c.id, `${c.subject} · ${tName(c.teacherId)}${c.active === false ? ' (หยุดเรียน)' : ''}`, r.crs === c.id)).join('')}
    ${ts.length ? `<optgroup label="เพิ่มวิชาใหม่กับ">${ts.map(t => opt('new:' + t.id, `+ ${r.subject} · ${t.name}`, r.crs === 'new:' + t.id)).join('')}</optgroup>` : ''}${opt('skip', 'ไม่ทำบิลแถวนี้', r.crs === 'skip')}</select>`;
}
function blHTML() {
  if (!BL) return '';
  const close = '<button class="btn ghost sm" data-act="bl-close">ปิด</button>';
  if (BL.error) return `<div class="card card-b bl"><div class="banner"><b>ยังไม่ได้สร้างบิล: ${esc(BL.fileName)}</b><div>${esc(BL.error)}</div></div><div>${close}</div></div>`;
  if (BL.state === 'reading') return `<div class="card card-b bl muted">กำลังอ่าน ${esc(BL.fileName)}…</div>`;
  if (BL.state === 'saving') return `<div class="card card-b bl"><span class="muted" id="bl-progress">กำลังสร้างบิล…</span></div>`;
  const ask = BL.rows.filter(r => r.ask && !r.billed && r.stu !== '__skip' && r.crs !== 'skip'), left = ask.filter(blNeeds).length, R = BL.result;
  const wait = ask;
  const waitHTML = wait.length ? `<div class="banner">${left ? `<b>รอเลือก ${left} แถว</b> บิลของนักเรียนเหล่านี้จะสร้างเมื่อเลือกครบ (ไฟล์สรุปไม่มีชื่อครู)` : '<b>เลือกครบแล้ว</b> กดสร้างบิล'}</div>
    <div class="tbl-wrap"><table class="t"><thead><tr><th>ในไฟล์</th><th class="n">ชม.ที่จอง</th><th>นักเรียนในระบบ</th><th>วิชา · ครู</th></tr></thead><tbody>
    ${wait.map(r => `<tr><td><b>${esc(r.name)}</b> <span class="muted small">${esc(yearEn(r.year))}</span><div class="small">${esc(r.subject)}</div></td><td class="n">${fmt(r.booked)}</td><td style="min-width:200px">${r.askStu ? blStuSelect(r) : esc(r.stu === '__new' ? '+ นักเรียนใหม่' : stuLabel(studentById(r.stu)))}</td><td style="min-width:200px">${r.stu && r.stu !== '__skip' ? blCrsSelect(r) : '<span class="muted">–</span>'}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="toolbar"><button class="btn primary" data-act="bl-run">${left ? `สร้างบิล ${blReadyCount()} คนที่พร้อม (ที่เหลือรอเลือก)` : R ? 'สร้างบิลที่เหลือ' : 'สร้างบิล'}</button>${close}</div>` : '';
  if (!R) return `<div class="card card-b bl"><h3 style="margin:0">สร้างบิลจาก ${esc(BL.fileName)}</h3>${BL.saveError ? `<div class="banner"><b>ยังไม่ได้บันทึก</b> ${esc(BL.saveError)}</div>` : ''}${waitHTML}</div>`;
  return `<div class="card card-b bl">
    <h3 style="margin:0">สร้างบิลจาก ${esc(BL.fileName)} แล้ว</h3>
    <dl class="kv"><dt>เดือน</dt><dd>${BL.months.map(m => esc(thMonthLong(m))).join(', ')}</dd>
      <dt>บิลใหม่</dt><dd><b>${R.made.length}</b> ใบ${R.replaced.length ? ` · แทนที่ร่างเดิม ${R.replaced.length} ใบ` : ''}</dd>
      ${R.kept.length ? `<dt>ไม่ได้แก้</dt><dd class="warn-t">บิลที่ส่งแล้ว/รับเงินแล้ว ${R.kept.length} ใบ: ${esc(R.kept.join(', '))} (แก้เองที่ปุ่มแก้ไข)</dd>` : ''}
      <dt>ยอดรวม</dt><dd><b>${esc(baht(R.total))}</b> ${R.off.length ? `<span class="warn-t">ต่างจากไฟล์ ${R.off.length} ใบ</span>` : '<span class="good-t">ตรงกับไฟล์</span>'}</dd>
      <dt>คิดจาก</dt><dd class="muted small">ชม.ที่จอง × ราคาต่อชม.ในไฟล์ − เครดิตจากเดือนก่อน (ชม.ในไฟล์) · ไม่ดูว่าเรียนแล้วหรือยัง</dd>
      ${R.priced ? `<dt>ราคาวิชา</dt><dd>อัปเดตตามไฟล์ ${R.priced} วิชา</dd>` : ''}
      ${(R.usage || []).length ? `<dt>คลาสของเดือน</dt><dd>เก็บวันเรียนและสถานะ ${esc(R.usage.join(' · '))} ไว้แสดงในบิลเดือนถัดไป <span class="muted small">(อัปโหลดไฟล์เดือนเดิมอีกครั้งตอนสิ้นเดือน เพื่ออัปเดตสถานะคลาสจริง)</span></dd>` : ''}
      ${R.newStu.length ? `<dt>นักเรียนใหม่</dt><dd>${esc(R.newStu.join(', '))}</dd>` : ''}
      ${R.newCrs.length ? `<dt>วิชาใหม่</dt><dd>${esc(R.newCrs.join(', '))}</dd>` : ''}
      ${R.years.length ? `<dt>ชั้นปีตามไฟล์</dt><dd>${esc(R.years.join(' · '))}</dd>` : ''}</dl>
    ${R.off.length ? `<ul class="notes small">${R.off.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${blNoClassesHTML()}${waitHTML || `<div class="muted small">ต่อไป: เปิดใบแจ้งหนี้ตรวจทีละใบ ติ๊ก “ตรวจบิล” แล้วส่งให้ผู้ปกครอง ติ๊ก “ส่งบิล”</div><div>${close}</div>`}
  </div>`;
}
function blReadyCount() { const w = new Set(BL.rows.filter(blNeeds).map(blStuKey)); return uniq(BL.rows.filter(r => blReady(r) && !r.billed && !w.has(blStuKey(r))).map(blStuKey)).length; }
function blNoClassesHTML() {
  const pm = shiftMonth(BL.months[0], -1);
  return S.usage.some(u => (u.month || u.id) === pm) ? '' : `<div class="banner info">ยังไม่มีวันที่เรียนของ${esc(thMonthLong(pm))} บิลจึงแสดงแค่ชั่วโมงที่เหลือ · เลือกไฟล์รายคลาสของเดือนนั้น (student-bills-${pm}-lines.csv) ที่ปุ่ม “สร้างบิลจากตารางเรียน” เดิม แล้วบิลจะแสดงวันที่เรียนเอง</div>`;
}
function blRender() { const box = $('#bl-box'); if (box) box.innerHTML = blHTML(); }
document.addEventListener('change', e => {
  const t = e.target; if (!BL || !BL.rows) return;
  if (t.dataset.blStu !== undefined) {
    const r = BL.rows[+t.dataset.blStu], before = r.stu;
    for (const x of BL.rows) if (x === r || (x.sid === r.sid && x.stu === before)) { x.stu = t.value; x.how = 'picked'; x.crs = blCourseAuto(x); }
    blRender();
  } else if (t.dataset.blCrs !== undefined) {
    const r = BL.rows[+t.dataset.blCrs]; r.crs = t.value;
    // the same teacher for the other rows of this subject that have none yet (each can still be changed)
    const tid = t.value.startsWith('new:') ? t.value.slice(4) : (courseById(t.value) || {}).teacherId;
    if (tid) for (const x of BL.rows) if (x !== r && x.ask && !x.billed && !x.crs && x.stu && x.stu !== '__skip' && sameSubj(x.subject, r.subject)) {
      const c = x.stu === '__new' ? null : subjCourses(x.stu, x.subject).find(c => c.teacherId === tid); x.crs = c ? c.id : 'new:' + tid;
    }
    blRender();
  }
});
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  if (el.dataset.act === 'bl-run') blRun();
  else if (el.dataset.act === 'bl-close') { BL = null; blRender(); }
});

/* ================= clear the bills page before a new start from the timetable =================
   บิลรายเดือน › "ล้างบิลทั้งหมด", or offered when a file is chosen while older bills remain (owner, claude.ai).
   Also ข้อมูลหลัก › สำรอง / ล้างข้อมูล. Bills, payments and receipts in them, imported timetable hours, balance
   adjustments on courses and the notes from the first import are moved into the "archive" collection (so they can
   be brought back), then removed. Students, teachers, subjects, accounts, prices and school details stay. */
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function delWithRetry(coll, id) {
  for (let a = 0; a < 4; a++) {
    try { await DB.collection(coll).doc(id).delete(); return; }
    catch (e) { if (e && ['resource_exhausted', 'unavailable'].includes(e.code) && a < 3) { await sleep(1500 * (a + 1)); continue; } throw e; }
  }
}
function wipeCounts() {
  const pays = S.invoices.flatMap(i => i.payments || []);
  return { invoices: S.invoices.length, months: uniq(S.invoices.map(i => i.month)).sort(), payments: pays.length, paid: sum(pays, p => +p.amount || 0), usage: S.usage.length, adj: sum(S.courses, c => (c.adjustments || []).length) };
}
const canWipe = () => !MP_CLOUD && S.mode === 'db' && !!DB && S.canWrite && isOwnerAccount();
const wipeWhat = n => `ลบบิล <b>${n.invoices}</b> ใบ${n.months.length ? ` (${esc(n.months.map(thMonthLong).join(', '))})` : ''} · การชำระเงิน ${n.payments} รายการ รวม ${esc(baht(n.paid))} · ยอดปรับในวิชา ${n.adj} รายการ`;
const wipeNote = `<span class="muted small" style="display:block;margin-top:8px">เก็บสำรองไว้ในแอปก่อนลบ (กู้คืนได้) · นักเรียน ครู วิชา บัญชี ราคา ข้อมูลโรงเรียน และวันที่เรียนจากตารางเรียนยังอยู่ · <button class="linkbtn" data-act="bw-export">ดาวน์โหลดสำรองเป็นไฟล์ด้วย</button> (ไม่บังคับ)</span>`;
function wipeBtnHTML() { return canWipe() && S.invoices.length ? `<button class="btn danger" data-act="wipe-bills" title="ล้างบิลทุกเดือนก่อนเริ่มสร้างจากไฟล์ตารางเรียน">ล้างบิลทั้งหมด…</button>` : ''; }
function wipeCardHTML() {
  if (!canWipe()) return '';
  const n = wipeCounts();
  return `<div class="card card-b mv">
    <h2>เริ่มใหม่จากตารางเรียน: ล้างบิลและการเงิน</h2>
    <p>ลบบิลทั้งหมด${n.months.length ? ` (${esc(n.months.map(thMonthLong).join(', '))})` : ''} พร้อมการชำระเงิน ใบเสร็จ และยอดปรับในวิชา แล้วสร้างบิลใหม่จากไฟล์ตารางเรียนที่หน้า บิลรายเดือน</p>
    <p class="muted small">ยังเก็บไว้: นักเรียน ครู วิชา บัญชีรับเงิน ราคาค่าเรียน ข้อมูลโรงเรียน การจับคู่ชื่อจากตารางเรียน · ข้อมูลที่ลบถูกเก็บสำรองไว้ในแอปด้วย (กู้คืนได้)</p>
    <div><button class="btn danger" data-act="wipe-bills" ${n.invoices || n.adj ? '' : 'disabled'}>ล้างบิล ${n.invoices} ใบ…</button></div>
  </div>`;
}
function wipeConfirm() {
  if (!canWipe()) return;
  confirmBox(wipeWhat(wipeCounts()) + wipeNote, 'ล้างบิลทั้งหมด', () => wipeRun());
}
// a file chosen while bills from before remain: clear them first (the usual way to start a month), or keep them
async function blStart(file) {
  let res = null; try { res = parsePlanner(await readPlannerFile(file)); } catch (e) { /* blPick says what is wrong */ }
  if (res && !res.error && res.kind === 'class') return blClassFile(file, res);
  const old = S.invoices.filter(i => !fromTimetable(i));
  if (!canWipe() || !old.length) return blPick(file);
  openModal(`${modalHead('ล้างบิลเดิมก่อนสร้างจากไฟล์?', esc(file.name))}<div class="modal-b"><p style="margin:0">หน้าบิลรายเดือนยังมีบิลเดิมที่ไม่ได้สร้างจากไฟล์ตารางเรียน ${old.length} ใบ</p><p style="margin:10px 0 0">${wipeWhat(wipeCounts())}</p>${wipeNote}</div>
    <div class="modal-f"><div class="r"><button class="btn" id="bw-keep">สร้างบิลโดยไม่ล้าง</button><button class="btn danger" id="bw-wipe">ล้างบิลเดิมทั้งหมด แล้วสร้างจากไฟล์</button></div></div>`);
  $('#bw-keep').onclick = () => { closeModal(); blPick(file); };
  $('#bw-wipe').onclick = async () => { $('#bw-wipe').disabled = $('#bw-keep').disabled = true; if (await wipeRun('#bw-wipe')) blPick(file); };
}
// the class-by-class file (student-bills-YYYY-MM-lines.csv): imported as the classes of its month on the import page;
// next month's bills list those dates and the hours left
function blClassFile(file, res) {
  const months = uniq(res.rows.map(r => r.month)).sort();
  toast(`${file.name} เป็นไฟล์รายคลาส: นำเข้าเป็นวันที่เรียนของ${months.map(thMonthLong).join(', ')} บิลเดือนถัดไปจะแสดงวันที่เหล่านี้`, 7000);
  S.ui.masterTab = 'import'; location.hash = '#master';
  setTimeout(() => { render(); if ($('#pl-preview')) previewPlanner(file); }, 250);
}
async function wipeRun(btnSel = '#cf-ok') {
  const at = new Date().toISOString(), tag = at.slice(0, 19).replace(/[-:T]/g, '');
  const take = (c, list) => list.map(d => ({ c, id: d.id, d: d.data ? d.data() : (() => { const x = { ...d }; delete x.id; return x; })() }));
  const items = take('invoices', RAW.invoices ? RAW.invoices.docs : S.invoices); // classes imported from the timetable (usage) stay: bills show them as last month's classes
  const adj = S.courses.filter(c => (c.adjustments || []).length);
  if (adj.length) items.push({ c: 'courseAdjustments', id: 'all', d: { items: Object.fromEntries(adj.map(c => [c.id, c.adjustments])) } });
  try { const s = await DB.doc('settings/importIssues').get(); if (s.exists) items.push({ c: 'settings', id: 'importIssues', d: s.data() }); } catch (e) { /* nothing to keep */ }
  const box = $(btnSel), say = t => { if (box) box.textContent = t; };
  // 1. archive, in parts of about 200 KB; nothing is removed unless all of it is stored
  const parts = []; let cur = [], size = 0;
  for (const it of items) { const s = JSON.stringify(it).length; if (cur.length && size + s > 200000) { parts.push(cur); cur = []; size = 0; } cur.push(it); size += s; }
  if (cur.length) parts.push(cur);
  try {
    for (let k = 0; k < parts.length; k++) {
      say(`เก็บสำรอง ${k + 1}/${parts.length}…`);
      await saveWithRetry('archive', `wipe-${tag}-${k + 1}`, { at, by: ME.id || null, reason: 'ล้างบิลและการเงิน ก่อนสร้างบิลจากตารางเรียน', part: k + 1, parts: parts.length, items: parts[k] });
    }
  } catch (e) { toast('เก็บสำรองไม่สำเร็จ ยังไม่ได้ลบอะไร: ' + writeErrorText(e), 8000); closeModal(); render(); return false; }
  // 2. remove (drafts must not be written back meanwhile)
  WIPING = true; DIRTY_DRAFTS.clear(); let n = 0; const total = items.length;
  try {
    for (const it of items) {
      if (it.c === 'invoices' || it.c === 'usage' || (it.c === 'settings' && it.id === 'importIssues')) await delWithRetry(it.c, it.id);
      n++; if (n % 5 === 0) say(`ลบแล้ว ${n}/${total}…`);
    }
    for (const c of adj) { const d = JSON.parse(JSON.stringify(c)); delete d.id; d.adjustments = []; await saveWithRetry('courses', c.id, clean(d)); }
  } catch (e) { WIPING = false; handleWriteError(e); toast(`ลบได้ ${n} จาก ${total} รายการ กดล้างอีกครั้งเพื่อลบที่เหลือ (ข้อมูลเก็บสำรองไว้แล้ว)`, 8000); closeModal(); render(); return false; }
  // wait until the app's own copy no longer has them, so bills made next do not meet the old ones
  const gone = new Set(items.filter(it => it.c === 'invoices').map(it => it.id));
  for (let k = 0; k < 40 && S.invoices.some(i => gone.has(i.id)); k++) await sleep(250);
  S.invoices = S.invoices.filter(i => !gone.has(i.id));
  WIPING = false; INV_SEL.clear(); closeModal();
  toast(`ล้างบิลทั้งหมดแล้ว (${n} รายการ เก็บสำรองไว้ในแอป)`, 5000);
  render();
  return true;
}
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act="wipe-bills"], [data-act="bw-export"]'); if (!el) return;
  if (el.dataset.act === 'wipe-bills') return wipeConfirm();
  el.disabled = true; el.textContent = 'กำลังเตรียมไฟล์…';
  await exportAll();
  el.disabled = false; el.textContent = 'ดาวน์โหลดสำรองเป็นไฟล์ด้วย';
  toast(MV.result ? `ดาวน์โหลด ${MV.result.name} แล้ว` : MV.error ? 'ดาวน์โหลดไม่สำเร็จ: ' + MV.error : 'ยังไม่ได้ดาวน์โหลด', 5000);
});

/* ================= delete bills: one (row, bill editor) or the selected ones =================
   On claude.ai the deleted bills are kept in "archive" first (del-<time>), as the clear-all does. */
function deleteBills(ids, back) {
  if (!S.canWrite) return toast(writeErrorText({ code: 'permission_denied' }));
  const list = ids.map(id => S.invoices.find(i => i.id === id)).filter(Boolean); if (!list.length) return;
  const paid = list.filter(i => (i.payments || []).length), many = list.length > 1;
  const rows = list.slice(0, 8).map(i => `<li>${esc(i.number)} · ${esc(stuLabel(studentById(i.studentId)) || '')} · ${esc(thMonthLong(i.month))} · ${esc(baht(invTotal(i)))}</li>`).join('');
  confirmBox(`ลบบิล <b>${list.length}</b> ใบ?<ul class="small" style="margin:8px 0 0;padding-left:18px">${rows}${list.length > 8 ? `<li>และอีก ${list.length - 8} ใบ</li>` : ''}</ul>
    ${paid.length ? `<span class="warn-t" style="display:block;margin-top:8px">${many ? `${paid.length} ใบมี` : 'บิลนี้มี'}การรับเงินแล้ว รวม ${esc(baht(sum(paid, invPaid)))} การรับเงินและเลขใบเสร็จในบิลจะถูกลบไปด้วย</span>` : ''}
    <span class="muted small" style="display:block;margin-top:8px">${MP_CLOUD ? '' : 'เก็บสำรองไว้ในแอปก่อนลบ (กู้คืนได้) · '}เครดิต/ยอดยกมาของเดือนถัดไปคำนวณใหม่ตามบิลที่เหลือ</span>`,
    many ? `ลบ ${list.length} ใบ` : 'ลบบิล', () => deleteBillsRun(list), back);
}
async function deleteBillsRun(list) {
  const at = new Date().toISOString(), tag = at.slice(0, 19).replace(/[-:T]/g, ''), box = $('#cf-ok');
  if (!MP_CLOUD && DB) {
    const items = list.map(i => { const raw = RAW.invoices && RAW.invoices.docs.find(d => d.id === i.id); const d = raw ? raw.data() : (() => { const x = JSON.parse(JSON.stringify(i)); delete x.id; return x; })(); return { c: 'invoices', id: i.id, d }; });
    try { for (let k = 0; k * 150 < items.length; k++) await saveWithRetry('archive', `del-${tag}-${k + 1}`, { at, by: ME.id || null, reason: 'ลบบิล', items: items.slice(k * 150, k * 150 + 150) }); }
    catch (e) { toast('เก็บสำรองไม่สำเร็จ ยังไม่ได้ลบ: ' + writeErrorText(e), 8000); closeModal(); render(); return; }
  }
  const gone = new Set(list.map(i => i.id)); let n = 0;
  WIPING = true; gone.forEach(id => DIRTY_DRAFTS.delete(id));
  try { for (const i of list) { await (DB ? delWithRetry('invoices', i.id) : store.del('invoices', i.id)); n++; if (box && list.length > 5) box.textContent = `ลบแล้ว ${n}/${list.length}…`; } }
  catch (e) { WIPING = false; handleWriteError(e); toast(`ลบได้ ${n} จาก ${list.length} ใบ ลองอีกครั้ง`, 8000); closeModal(); render(); return; }
  for (let k = 0; k < 40 && S.invoices.some(i => gone.has(i.id)); k++) await sleep(250);
  S.invoices = S.invoices.filter(i => !gone.has(i.id));
  WIPING = false; gone.forEach(id => INV_SEL.delete(id)); closeModal();
  toast(n === 1 ? `ลบบิล ${list[0].number} แล้ว` : `ลบบิล ${n} ใบแล้ว`); render();
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act="inv-del-row"], [data-act="inv-del-sel"]'); if (!el) return;
  if (el.dataset.act === 'inv-del-row') deleteBills([el.dataset.id]);
  else deleteBills(invSelected(S.ui.month).map(i => i.id));
});
