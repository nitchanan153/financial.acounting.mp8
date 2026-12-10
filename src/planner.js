/* ================= class planner: monthly hours summary (CSV or Excel) =================
   One row per student × subject × month. Only the hour columns are used; prices and payments
   always come from this app. Student and subject matches are remembered in settings/plannerMap. */
let PL = null;
const PL_HEAD = {
  month: /^(month|เดือน)$/, sid: /^(student\s*(id|code|no\.?)|id|รหัส(นักเรียน)?)$/, name: /^(student(\s*name)?|name|nick\s*name|นักเรียน|ชื่อ(นักเรียน|เล่น)?)$/, year: /^(year|grade|level|year\s*\/\s*grade|ชั้น|ชั้นปี|ระดับชั้น)$/, subject: /^(subjects?|course|วิชา|รายวิชา)$/,
  teacher: /^(teacher|tutor|kru|ครู|ผู้สอน)/, classes: /^classes$/, taught: /^hours?\s*taught/, late: /^late\s*cancel/,
  cancelled: /^cancel+ed\s*(in\s*time|with\s*notice)/, pending: /^hours?\s*not\s*(yet\s*)?completed/, booked: /^hours?\s*booked/,
  // used by bills from the timetable (billsfile.js)
  price: /^(price|rate)\s*(per\s*hour|\/\s*h)|^ราคา(ต่อ)?\s*ชม/, credit: /^credit\s*from\s*(the\s*)?previous/, amount: /^amount\s*paid/, paidHours: /^hours?\s*paid\s*for/,
  // the booked days, written out: "18, 23, 25 Dec" and "Fri 18 Dec 13:00–14:00; Wed 23 Dec 15:00–16:00"
  classDates: /^(class\s*dates?|dates?\s*booked|booked\s*dates?|วันที่เรียน|วันเรียน)$/, classTimes: /^(class\s*dates?\s*(and|&)\s*times?|dates?\s*(and|&)\s*times?|วัน\s*เวลา\s*เรียน|วันและเวลาเรียน)$/,
};
const PL_MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const plSpan = (a, b) => { const m = s => +s.slice(0, 2) * 60 + +s.slice(3, 5); let x = m(b) - m(a); if (x <= 0) x += 24 * 60; return r2(x / 60); };
// the booked classes from those columns: dates with times when given; days only share the booked hours evenly
function plClassList(timesText, datesText, month, booked) {
  const [Y, M] = month.split('-').map(Number), out = [];
  const yearFor = mo => [Y - 1, Y, Y + 1].sort((a, b) => Math.abs(a * 12 + mo - Y * 12 - M) - Math.abs(b * 12 + mo - Y * 12 - M))[0];
  // a class may carry what happened to it: "Sat 2 Jan 11:00–13:00 (cancelled in time)"
  const re = /(\d{1,2})\s*([A-Za-z]{3,9})\.?,?\s*(\d{4})?[,\s]+(\d{1,2})[:.](\d{2})\s*(?:[-–—]|to)\s*(\d{1,2})[:.](\d{2})(?:\s*\(([^)]*)\))?/g;
  let m;
  while ((m = re.exec(String(timesText || '')))) {
    const mo = PL_MON[m[2].slice(0, 3).toLowerCase()]; if (!mo) continue;
    const start = `${pad(m[4])}:${m[5]}`, end = `${pad(m[6])}:${m[7]}`, tag = (m[8] || '').trim(), st = tag ? plTagStatus(tag) : null;
    out.push({ date: `${m[3] || yearFor(mo)}-${pad(mo)}-${pad(m[1])}`, start, end, hours: plSpan(start, end), status: st || 'scheduled', note: tag && !st ? tag : '' });
  }
  if (!out.length && String(datesText || '').trim()) {
    const days = [];
    for (const part of String(datesText).split(';')) {
      const w = part.match(/[A-Za-z]{3,9}/), mo = w ? PL_MON[w[0].slice(0, 3).toLowerCase()] : M;
      if (!mo) continue;
      for (const d of part.replace(/\b\d{4}\b/g, '').match(/\b\d{1,2}\b/g) || []) days.push(`${yearFor(mo)}-${pad(mo)}-${pad(d)}`);
    }
    const each = days.length ? r2((+booked || 0) / days.length) : 0;
    days.forEach(date => out.push({ date, start: '', end: '', hours: each, status: 'scheduled', note: '' }));
  }
  return out.sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));
}
const plNum = v => { const n = parseFloat(String(v ?? '').replace(/,/g, '')); return isFinite(n) ? n : 0; };
// "Alex (Al)", "Ben Y11", "Cara G10" -> the name itself
const plKey = s => String(s || '').toLowerCase().replace(/\(.*?\)/g, ' ').trim().replace(/\s+(?:y|yr|year|g|grade)\s*\.?\s*\d{1,2}$/, '').replace(/[^a-z0-9฀-๿]/g, '');
const plName = s => String(s || '').replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim().replace(/\s+(?:y|yr|year|g|grade)\s*\.?\s*\d{1,2}$/i, '');
// Month and date cells as the planner writes them, and as Excel rewrites them when a file is opened and saved again:
// 2026-11, Nov-26, November 2026, 11/2026, 1/11/2026, 11/1/2026, พ.ย.-69, พฤศจิกายน 2569, 2569-11 (Buddhist years are converted)
const MON_TH = { มค: 1, มกราคม: 1, กพ: 2, กุมภาพันธ์: 2, มีค: 3, มีนาคม: 3, เมย: 4, เมษายน: 4, พค: 5, พฤษภาคม: 5, มิย: 6, มิถุนายน: 6, กค: 7, กรกฎาคม: 7, สค: 8, สิงหาคม: 8, กย: 9, กันยายน: 9, ตค: 10, ตุลาคม: 10, พย: 11, พฤศจิกายน: 11, ธค: 12, ธันวาคม: 12 };
const plYear = y => { y = +y; if (y < 100) y = y >= 60 ? 1957 + y : 2000 + y; else if (y > 2400) y -= 543; return y; }; // 69 and 2569 are 2026
function plMonthWord(s) { // a month written as a word, English or Thai, anywhere in the cell
  const t = String(s).toLowerCase(), en = t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?/);
  if (en) return MON3[en[1]];
  const th = String(s).replace(/[.\s]/g, ''); for (const [k, n] of Object.entries(MON_TH).sort((a, b) => b[0].length - a[0].length)) if (th.includes(k)) return n;
  return 0;
}
function plMonth(v, order) {
  if (v instanceof Date && !isNaN(v)) return isoOf(v).slice(0, 7);
  if (typeof v === 'number' && v > 20000 && v < 80000) return plDate(v).slice(0, 7);
  const s = String(v ?? '').trim(); if (!s) return '';
  const ym = (y, mo) => (mo >= 1 && mo <= 12 ? `${plYear(y)}-${pad(mo)}` : '');
  let m = s.match(/^(\d{4})[-/.](\d{1,2})(?:[-/.]\d{1,2})?$/); if (m) return ym(m[1], +m[2]);
  m = s.match(/^(\d{1,2})[-/.](\d{4})$/); if (m) return ym(m[2], +m[1]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/); if (m) { // a whole date, usually the 1st of the month
    const a = +m[1], b = +m[2]; const mo = a > 12 ? b : b > 12 ? a : order === 'mdy' ? a : order === 'dmy' ? b : a === 1 && b !== 1 ? b : b === 1 && a !== 1 ? a : b;
    return ym(m[3], mo);
  }
  const mo = plMonthWord(s); if (mo) { const ys = s.match(/\d+/g) || []; const y = ys.length ? ys[ys.length - 1] : ''; return y && (y.length === 2 || y.length === 4) ? ym(y, mo) : ''; }
  return '';
}
// CSV text from any spreadsheet app: UTF-8, UTF-16 ("Unicode text" from Excel) or Thai Windows-874; comma, semicolon or tab separated
function decodeText(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(buf);
  if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(buf);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { /* not UTF-8 */ }
  try { return new TextDecoder('windows-874').decode(buf); } catch (e) { return new TextDecoder().decode(buf); }
}
function csvDelim(text) { // the separator found the same number of times on each of the first lines
  const lines = text.split(/\r?\n/).filter(l => l.trim()).slice(0, 5), count = (l, d) => l.replace(/"[^"]*"/g, '').split(d).length - 1;
  const best = [',', ';', '\t'].map(d => [d, Math.min(...lines.map(l => count(l, d)))]).sort((x, y) => y[1] - x[1])[0];
  return best && best[1] > 0 && best[1] !== Infinity ? best[0] : ',';
}
function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  text = String(text).replace(/^\ufeff/, '');
  const dl = csvDelim(text);
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
    else if (ch === '"') q = true;
    else if (ch === dl) { row.push(f); f = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += ch;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(x => String(x).trim() !== ''));
}
async function readPlannerFile(file) {
  if (/\.(numbers|gsheet|pdf|docx?|pages)$/i.test(file.name)) throw Object.assign(new Error('format'), { plMsg: `ไฟล์ ${file.name.split('.').pop()} อ่านไม่ได้ ให้ export หรือ "บันทึกเป็น" .csv (หรือ .xlsx) ก่อน` });
  if (/\.(csv|txt|tsv)$/i.test(file.name) || /csv|text\/plain|tab-separated/.test(file.type)) return parseCSV(decodeText(await file.arrayBuffer()));
  await loadLib('xlsx');
  const wb2 = window.XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false }); // dates and times stay Excel serial numbers (plDate / plTime read them)
  return window.XLSX.utils.sheet_to_json(wb2.Sheets[wb2.SheetNames[0]], { header: 1, raw: true, defval: '' });
}
const plHead = x => String(x ?? '').replace(/^\ufeff/, '').replace(/\u00a0/g, ' ').trim().replace(/^["']+|["']+$/g, '').replace(/[:：]$/, '').replace(/\s+/g, ' ').trim().toLowerCase();
const PL_NEED = 'ต้องมีอย่างน้อย: ชื่อนักเรียน (Student / Name / ชื่อ), วิชา (Subject / วิชา), วันที่ (Date / วันที่), และ Hours หรือเวลา (Start + End หรือ Time)';
function plFoundHeads(grid) { const r = grid.find(x => x.filter(c => String(c).trim()).length >= 2) || grid[0] || []; return r.map(plHead).filter(Boolean).slice(0, 20); }
function parsePlanner(grid) {
  const hi = grid.findIndex(r => { const h = r.map(plHead); return h.some(x => PL_HEAD.subject.test(x)) && h.some(x => PL_HEAD.name.test(x) || PL_HEAD.sid.test(x)); });
  if (hi < 0) return { error: `อ่านหัวคอลัมน์ไม่เจอ ${PL_NEED}`, heads: plFoundHeads(grid) };
  const head = grid[hi].map(plHead), col = {};
  for (const [k, re] of Object.entries(PL_HEAD)) { const i = head.findIndex(h => re.test(h)); if (i >= 0) col[k] = i; }
  if (col.taught === undefined && head.some(h => PL_CLASS.date.test(h))) return parsePlannerClasses(grid, hi, head, col);
  const miss = ['month', 'subject', 'taught'].filter(k => col[k] === undefined).concat(col.name === undefined && col.sid === undefined ? ['student'] : []);
  if (miss.length) return { error: `ไฟล์ไม่มีคอลัมน์วันที่ (Date / วันที่) จึงอ่านเป็นไฟล์สรุปรายเดือน แต่ยังขาดคอลัมน์: ${miss.join(', ')} · ถ้าเป็นไฟล์รายคลาส ${PL_NEED}`, heads: head.filter(Boolean) };
  const get = (r, k) => col[k] === undefined ? '' : r[col[k]];
  const rows = []; const noMonth = [];
  grid.slice(hi + 1).forEach((r, n) => {
    const month = plMonth(get(r, 'month')), subject = String(get(r, 'subject')).trim();
    if (subject && !month && String(get(r, 'month')).trim()) noMonth.push(String(get(r, 'month')).trim());
    if (!month || !subject) return;
    const x = {
      i: rows.length, line: hi + n + 2, month, sid: String(get(r, 'sid')).trim(), name: String(get(r, 'name')).trim(),
      year: String(get(r, 'year')).trim() ? normYear(get(r, 'year')) : '', subject: subjName(subject), teacher: String(get(r, 'teacher')).trim(),
      classes: plNum(get(r, 'classes')), taught: plNum(get(r, 'taught')), late: plNum(get(r, 'late')), cancelled: plNum(get(r, 'cancelled')), pending: plNum(get(r, 'pending')),
      price: plNum(get(r, 'price')), creditH: plNum(get(r, 'credit')), amount: col.amount !== undefined && String(get(r, 'amount')).trim() !== '' ? plNum(get(r, 'amount')) : null,
    };
    x.booked = col.booked !== undefined ? plNum(get(r, 'booked')) : r4(x.taught + x.late + x.pending + x.cancelled);
    x.sid ||= 'name:' + plKey(x.name) + (x.year ? '_' + x.year : '');
    x.used = r4(x.taught + x.late + x.pending);
    if (col.classTimes !== undefined || col.classDates !== undefined) {
      x.timeText = String(get(r, 'classTimes')).trim(); x.dateText = String(get(r, 'classDates')).trim();
      const list = plClassList(x.timeText, x.dateText, month, x.booked); if (list.length) x.list = list;
    }
    rows.push(x);
  });
  if (!rows.length) return { error: noMonth.length ? `อ่านเดือนในคอลัมน์ Month ไม่ได้ (เช่น “${noMonth[0]}”) ใช้รูปแบบ 2026-12, Dec 2026 หรือ ธ.ค. 2569` : 'ไม่พบแถวข้อมูลในไฟล์' };
  return { rows };
}

// --- one row per class: Date, Time (or Start/End), Hours, Student, Subject, Teacher, Status ---
const PL_CLASS = { date: /^(date|class\s*date|lesson\s*date|วันที่|วันเรียน)$/, time: /^(time|class\s*time|เวลา|เวลาเรียน)$/, start: /^(start(\s*time)?|from|begin|เริ่ม|เวลาเริ่ม)$/, end: /^(end(\s*time)?|to|until|finish|ถึง|เลิก|เวลาเลิก|เวลาจบ)$/, hours: /^(hours?|hrs?|hr\.?|duration|ชั่วโมง|ชม\.?|จำนวนชั่วโมง|จำนวน\s*ชม\.?)$/, status: /^(status|attendance|สถานะ)/, note: /^(notes?|remarks?|หมายเหตุ)$/ };
function plDate(v, order) { // order: 'dmy' or 'mdy' when the whole file shows which one it uses
  if (v instanceof Date && !isNaN(v)) return isoOf(v);
  if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5).toISOString().slice(0, 10);
  const s = String(v ?? '').trim(), ok = (y, mo, d) => { y = plYear(y); const dt = new Date(y, mo - 1, d); return dt.getMonth() === mo - 1 && dt.getDate() === d ? `${y}-${pad(mo)}-${pad(d)}` : ''; };
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/); if (m) return ok(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/); if (m) { let d = +m[1], mo = +m[2]; const y = +m[3]; if (order === 'mdy' ? d <= 12 : mo > 12 && d <= 12) [d, mo] = [mo, d]; return ok(y, mo, d); }
  { const mo = /^\d{1,2}[\s/.-]*[^\d\s]/.test(s) ? plMonthWord(s) : 0; m = s.match(/^(\d{1,2})\D+?(\d{2,4})\s*$/); if (mo && m && /[ก-๙]/.test(s)) return ok(+m[2], mo, +m[1]); } // 1 พ.ย. 2569
  m = s.match(/(\d{1,2})\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})/i); if (m && MON3[m[2].toLowerCase()]) return ok(+m[3], MON3[m[2].toLowerCase()], +m[1]);
  m = s.match(/([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/i); if (m && MON3[m[1].toLowerCase()]) return ok(+m[3], MON3[m[1].toLowerCase()], +m[2]);
  return '';
}
function plTime(v) {
  if (v instanceof Date && !isNaN(v)) return `${pad(v.getHours())}:${pad(v.getMinutes())}`;
  if (typeof v === 'number' && v >= 0) { const mins = Math.round((v % 1) * 1440); return `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}`; } // a time, or the time part of a date-time
  const m = String(v ?? '').match(/(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*([ap])?\.?\s*m?\.?/i); if (!m) return '';
  let h = +m[1]; if (m[3]) { const pm = /p/i.test(m[3]); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
  return `${pad(h)}:${m[2]}`;
}
function plRange(v) { const parts = String(v ?? '').split(/\s*[-–—]\s*|\s+to\s+|\s+ถึง\s+/i); if (parts.length < 2) return null; const a = plTime(parts[0]), b = plTime(parts[1]); return a && b ? { start: a, end: b } : null; }
const plMins = t => { const m = String(t).match(/^(\d{2}):(\d{2})$/); return m ? +m[1] * 60 + +m[2] : null; };
// the words in brackets after a class's time in the summary file: (cancelled in time), (late cancellation),
// (cancelled by tutor), (moved …), (added), (completed) …; unknown words stay as the class's note
function plTagStatus(tag) {
  const s = String(tag).toLowerCase();
  if (/cancel|ยกเลิก/.test(s) && /tutor|teacher|ครู/.test(s)) return 'tutor_cancel';
  if (/\bmoved?\b|reschedul|เลื่อน/.test(s)) return 'moved';
  return plStatus(s);
}
// Status words from the timetable; a number counts hours used (-1 = one hour used = Completed, 0 = cancelled with notice)
function plStatus(v, date) {
  const s = String(v ?? '').trim().toLowerCase();
  if (!s) return date && date > todayISO() ? 'scheduled' : 'completed';
  if (/^[-+]?\d+(\.\d+)?$/.test(s)) { const n = +s; return n < 0 ? 'completed' : n === 0 ? 'cancelled' : 'scheduled'; }
  if (/not\s*(yet\s*)?complet|ยังไม่/.test(s)) return 'scheduled';
  if (/late|กระชั้น|no.?show|absent|ขาด/.test(s)) return 'late_cancel';
  if (/cancel|ยกเลิก/.test(s)) return 'cancelled';
  if (/extra|added|เพิ่ม|make.?up|ชดเชย/.test(s)) return 'added';
  if (/complet|taught|done|attend|present|finish|เรียนแล้ว|สอนแล้ว|เสร็จ|มาเรียน/.test(s)) return 'completed';
  if (/schedul|upcoming|book|pending|plan|confirm|นัด|จอง|รอ/.test(s)) return 'scheduled';
  return null;
}
function parsePlannerClasses(grid, hi, head, col) {
  for (const [k, re] of Object.entries(PL_CLASS)) { const i = head.findIndex(h => re.test(h)); if (i >= 0) col[k] = i; }
  if (col.subject === undefined || (col.name === undefined && col.sid === undefined)) return { error: `ไฟล์ขาดคอลัมน์ชื่อนักเรียนหรือวิชา ${PL_NEED}`, heads: head.filter(Boolean) };
  if (col.hours === undefined && col.time === undefined && (col.start === undefined || col.end === undefined)) return { error: 'ไฟล์รายคลาสต้องมีคอลัมน์ Hours หรือเวลาเรียน (Start + End หรือ Time เช่น 15:00-16:00)', heads: head.filter(Boolean) };
  const get = (r, k) => col[k] === undefined ? '' : r[col[k]];
  // day/month or month/day: decided once for the whole file (13/11/2026 can only be d/m, 11/13/2026 only m/d)
  let dmy = 0, mdy = 0;
  grid.slice(hi + 1).forEach(r => { const m = String(get(r, 'date') ?? '').trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-]\d{2,4}/); if (m) { if (+m[1] > 12) dmy++; if (+m[2] > 12) mdy++; } });
  const order = mdy > dmy ? 'mdy' : dmy > mdy ? 'dmy' : '';
  const groups = new Map(), unknown = {}; let bad = 0, n = 0;
  grid.slice(hi + 1).forEach(r => {
    const subject = String(get(r, 'subject')).trim(), name = String(get(r, 'name')).trim(); let date = plDate(get(r, 'date'), order);
    const mo = col.month !== undefined ? plMonth(get(r, 'month'), order) : '';
    if (date && mo && date.slice(0, 7) !== mo) { const sw = String(get(r, 'date')).trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/); if (sw) { let y = +sw[3]; if (y < 100) y += 2000; if (y > 2400) y -= 543; const alt = `${y}-${pad(+sw[1])}-${pad(+sw[2])}`; if (alt.slice(0, 7) === mo && !isNaN(new Date(alt))) date = alt; } }
    if (!subject || (!name && !String(get(r, 'sid')).trim())) return;
    if (!date) { bad++; return; }
    let start = '', end = '';
    if (col.time !== undefined) { const t = plRange(get(r, 'time')); if (t) [start, end] = [t.start, t.end]; }
    if (!start && col.start !== undefined) { start = plTime(get(r, 'start')); end = plTime(get(r, 'end')); }
    let hours = col.hours !== undefined ? Math.abs(plNum(get(r, 'hours'))) : 0;
    if (!hours && plMins(start) != null && plMins(end) != null) hours = r4((plMins(end) - plMins(start) + 1440) % 1440 / 60);
    const raw = get(r, 'status'); let status = plStatus(raw, date);
    if (!status) { unknown[String(raw).trim()] = (unknown[String(raw).trim()] || 0) + 1; status = 'completed'; }
    const x = { sid: String(get(r, 'sid')).trim(), name, year: String(get(r, 'year')).trim() ? normYear(get(r, 'year')) : '', subject: subjName(subject), teacher: String(get(r, 'teacher')).trim(), month: date.slice(0, 7) };
    const key = [x.sid, plKey(x.name), x.year, x.subject, plKey(x.teacher), x.month].join('|');
    const g = groups.get(key) || { ...x, classes: 0, taught: 0, late: 0, cancelled: 0, pending: 0, list: [] };
    g.classes++; n++;
    if (status === 'completed' || status === 'added') g.taught = r4(g.taught + hours); else if (status === 'late_cancel') g.late = r4(g.late + hours); else if (status === 'cancelled') g.cancelled = r4(g.cancelled + hours); else g.pending = r4(g.pending + hours);
    const note = String(get(r, 'note') ?? '').trim() || (/tutor|teacher|ครู/i.test(String(raw)) && status === 'cancelled' ? 'Cancelled by tutor (not charged)' : '');
    g.list.push({ date, start, end, hours, status, note });
    groups.set(key, g);
  });
  const rows = [...groups.values()].map((g, i) => {
    g.list.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    return { ...g, i, sid: g.sid || 'name:' + plKey(g.name) + (g.year ? '_' + g.year : ''), booked: r4(g.taught + g.late + g.cancelled + g.pending), used: r4(g.taught + g.late + g.pending) };
  });
  if (!rows.length) return { error: 'ไม่พบแถวข้อมูลในไฟล์' };
  return { rows, kind: 'class', classes: n, bad, unknown };
}

// --- matching ---
const plMap = () => ({ students: {}, courses: {}, ...(S.plannerMap || {}) });
function editDist(a, b) { // Levenshtein, small strings only
  const m = a.length, n = b.length; let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[n];
}
// existing students whose name is close to a timetable name (e.g. Somchai / Somchay, Nina / Ninna): these need a person to decide
function plSimilar(r) {
  const k = plKey(r.name); if (k.length < 3) return [];
  return S.students.filter(s => { const o = plKey(s.name); if (!o || o === k) return false; const d = editDist(k, o); return d <= (Math.min(k.length, o.length) >= 7 ? 2 : 1) || (Math.min(k.length, o.length) >= 3 && (o.startsWith(k) || k.startsWith(o))); }).map(s => s.id);
}
function plStudentAuto(r) {
  const saved = plMap().students[r.sid];
  if (saved === '__skip' || (saved && studentById(saved))) return { id: saved, how: 'saved' };
  const key = plKey(r.name), cands = S.students.filter(s => plKey(s.name) === key);
  if (!cands.length) return { id: '', how: 'none' };
  if (cands.length === 1) return { id: cands[0].id, how: 'name' };
  const pick = (l, how) => l.length === 1 ? { id: l[0].id, how } : null;
  return pick(cands.filter(s => s.year === r.year), 'year')
    || pick(cands.filter(s => r.year && boardOfYear(s.year) === boardOfYear(r.year) && Math.abs(yearNum(s.year) - yearNum(r.year)) <= 1), 'year')
    || pick(cands.filter(s => coursesOf(s.id).some(c => sameSubj(c.subject, r.subject) && c.active !== false)), 'subject')
    || { id: '', how: 'ambiguous', cands: cands.map(s => s.id) };
}
// Teacher names in files: "Kru Oil", "Oil", "KruOil", "ครูออย", "Ms Jann" all point to one teacher.
const T_TITLE = /^\s*(?:kru|khru|teacher|tutor|mr|mrs|ms|miss|dr)\.?\s+|^\s*ครู\s*/i;
const tKey = s => plKey(String(s || '').replace(T_TITLE, '')).replace(/^(?:kru|khru)(?=[a-z0-9฀-๿]{2})/, '');
const tValid = s => { const k = tKey(s); return !!k && !/^(tba|tbc|tbd|na|none|null|unknown|other|ไม่ระบุ)$/.test(k); };
const teacherByName = name => { const k = tKey(name); return k ? S.teachers.find(t => tKey(t.name) === k) || null : null; };
// a name one letter off an existing teacher (Kru Oill / Kru Oil, Nok / Nook) may be a typo or another person: a person decides
const tSimilar = name => { const k = tKey(name), dup = x => x.replace(/(.)\1+/g, '$1'); if (!k || teacherByName(name)) return [];
  return S.teachers.filter(t => { const o = tKey(t.name); return o && (dup(o) === dup(k) || (Math.min(o.length, k.length) >= 3 && editDist(o, k) <= 1)); }); };
const tDisplay = name => { const n = String(name).replace(/\s+/g, ' ').trim(), bare = n.replace(T_TITLE, '').trim(); return T_TITLE.test(n) ? n : 'Kru ' + bare.charAt(0).toUpperCase() + bare.slice(1); };
// a teacher named in a file but not in the app yet: added as it is, with the subject the file gives (pending = this import's new teachers)
function newTeacherFor(name, subject, pending) {
  const k = tKey(name); if (pending[k]) return pending[k];
  const bare = String(name).replace(T_TITLE, '').trim();
  const base = 'T_' + (bare.toUpperCase().replace(/[^A-Z0-9]/g, '') || hashStr(bare)); let id = base, n = 2;
  while (teacherById(id) || Object.values(pending).some(x => x.id === id)) id = base + '_' + n++;
  return (pending[k] = { id, data: { name: tDisplay(name), subject: subject || '', accountId: '', active: true, order: S.teachers.length + Object.keys(pending).length + 1 } });
}
const addTeachersLocally = pending => Object.values(pending).forEach(x => { if (!teacherById(x.id)) S.teachers.push({ id: x.id, ...x.data }); }); // the listener catches up on its own
// The year a file gives a student is the student's year (same system only: UK Year N or US Grade N; a US Grade 11
// written as "Year 12" is the same level and stays). Courses that used the old year's qualification move to the new one.
const yearSys = y => /^Yr\d/.test(y) ? 'UK' : /^G\d/.test(y) ? 'US' : /^uni/i.test(y) ? 'UNI' : '';
function yearChange(stu, year, fromYear) {
  if (!stu || !year || !yearSys(year)) return null;
  const from = fromYear || stu.year; if (from === year && stu.year === year && !fromYear) return null;
  if (yearSys(from) !== yearSys(year)) return null;
  const before = { ...stu, year: from }, after = { ...stu, year }, oldAuto = inferQualId(before), newAuto = inferQualId(after), moves = [], courses = [];
  for (const c of coursesOf(stu.id)) {
    const cur = c.qualId || oldAuto;
    if (!newAuto || cur === newAuto || (cur !== oldAuto && qualById(cur))) continue; // picked by hand: stays
    const q = qualById(newAuto), was = qualById(cur);
    courses.push({ id: c.id, data: clean({ ...c, qualId: newAuto, rateCustom: false, rate: +q.price || 0 }) });
    if (was && was.price !== q.price) moves.push(`${was.name} ${fmt(was.price)} → ${q.name} ${fmt(q.price)} บาท/ชม.`);
  }
  if (stu.year === year && !courses.length) return null;
  return { courses, note: `${stuLabel(stu)}: ${yearEn(from)} → ${yearEn(year)}${moves.length ? ' · ' + uniq(moves).join(', ') : ''}` };
}
// the remembered course for a timetable row: per student and subject, and per tutor when the file names one
const plCourseKey = r => `${r.sid}|${r.subject}${r.teacher ? '|' + plKey(r.teacher) : ''}`;
const newCourseId = (sid, tid) => `C_${sid.slice(2)}_${String(tid).slice(2).toLowerCase()}`;
const subjCourses = (sid, subject) => S.courses.filter(c => c.studentId === sid && sameSubj(c.subject, subject));
const subjTeachers = subject => teachersSorted().filter(t => sameSubj(t.subject, subject));
function plCourseAuto(r) {
  if (!r.stu || r.stu === '__skip') return 'skip';
  const saved = plMap().courses[plCourseKey(r)];
  if (saved && (saved === 'split' || saved === 'skip' || (courseById(saved) && courseById(saved).studentId === r.stu))) return saved;
  const named = r.teacher && tValid(r.teacher), tch = named ? teacherByName(r.teacher) : null;
  if (tch) { const c = r.stu === '__new' ? null : subjCourses(r.stu, r.subject).find(c => c.teacherId === tch.id); return c ? c.id : r.used > 0 ? 'new:' + tch.id : 'skip'; }
  if (named) return !(r.used > 0) ? 'skip' : tSimilar(r.teacher).length ? '' : 'newT:' + r.teacher; // a teacher the app does not have yet: added with the import
  const cs = r.stu === '__new' ? [] : subjCourses(r.stu, r.subject), act = cs.filter(c => c.active !== false);
  if (cs.length === 1) return cs[0].id;
  if (act.length === 1) return act[0].id;
  if (cs.length > 1) return 'split';
  const ts = subjTeachers(r.subject);
  return ts.length === 1 && r.used > 0 ? 'new:' + ts[0].id : 'skip';
}
const paidHoursIn = (cid, m) => sum(S.invoices.filter(i => i.month === m && i.status !== 'draft'), i => sum((i.sections || []).filter(s => s.courseId === cid), s => +s.plannedHours || 0));
function plParts(r) { // where this row's hours go: [{ courseId | newTeacher, frac }]
  if (!r.stu || r.stu === '__skip' || !r.crs || r.crs === 'skip') return [];
  if (r.crs.startsWith('newT:')) return [{ courseId: null, newTeacherName: r.crs.slice(5), frac: 1 }];
  if (r.crs.startsWith('new:')) return [{ courseId: null, newTeacher: r.crs.slice(4), frac: 1 }];
  if (r.crs === 'split') {
    const cs = subjCourses(r.stu, r.subject); const act = cs.filter(c => c.active !== false); const l = act.length ? act : cs;
    const ph = l.map(c => paidHoursIn(c.id, r.month)), tot = sum(ph, x => x);
    return l.map((c, k) => ({ courseId: c.id, frac: tot > 0 ? ph[k] / tot : 1 / l.length }));
  }
  return [{ courseId: r.crs, frac: 1 }];
}
function newStudentDraft(r) { return { name: plName(r.name) || r.name, year: r.year || '', board: boardOfYear(r.year), school: '', family: '', parentName: '', phone: '', note: 'เพิ่มจากตารางเรียน', active: true }; }
function plMoney(r) { // hours paid in this app for the month, and the balance carried forward after these hours
  let paidH = 0, closing = 0, rateTxt = [];
  for (const p of plParts(r)) {
    if (!p.courseId || !courseById(p.courseId)) { const s = (r.stu === '__new' ? null : studentById(r.stu)) || newStudentDraft(r); /* a course created a moment ago may not be loaded yet */ const q = qualById(inferQualId(s)); const rt = q ? +q.price : 0; closing += -r.used * rt; rateTxt.push(rt); continue; }
    const c = courseById(p.courseId), lr = ledgerRow(p.courseId, r.month);
    const base = lr ? lr.opening + lr.adj + lr.paid : balanceBefore(p.courseId, r.month);
    const rt = realRate(c, lr && lr.items.length ? +(lr.items.find(x => +x.sec.rate > 0)?.sec.rate) || courseRate(c) : courseRate(c));
    paidH += paidHoursIn(p.courseId, r.month); closing += base - r.used * p.frac * rt; rateTxt.push(rt);
  }
  return { paidH: r4(paidH), closing: r2(closing), rates: uniq(rateTxt) };
}
function plFlags(r) {
  const f = [], s = r.stu && !r.stu.startsWith('__') ? studentById(r.stu) : null;
  if (!r.stu) f.push(r.how === 'none' && !(r.used > 0) ? ['info', 'ไม่พบชื่อนี้ในระบบ และไม่มีชั่วโมงที่ต้องคิดเงิน (ไม่นำเข้า)'] : ['need', r.how === 'ambiguous' ? 'ชื่อซ้ำในระบบ เลือกให้ถูกคน' : r.how === 'similar' ? `ชื่อคล้าย ${r.cands.map(id => stuLabel(studentById(id))).join(', ')} เลือกว่าเป็นคนเดิม หรือเพิ่มเป็นนักเรียนใหม่` : 'ไม่พบชื่อนี้ในระบบ']);
  if (r.stu === '__skip') f.push(['info', 'ไม่นำเข้าแถวนี้']);
  if (r.stu === '__new') f.push(['info', `จะเพิ่มนักเรียนใหม่ ${plName(r.name)} ${yearEn(r.year)}`]);
  if (s && r.year && s.year !== r.year) f.push(['info', `ชั้นปีในตาราง ${yearEn(r.year)} · ในระบบ ${yearEn(s.year)}`]);
  if (r.stu && r.stu !== '__skip') {
    if (r.crs === 'skip' && r.used > 0) f.push(['need', `ยังไม่ได้เลือกวิชา ${fmt(r.used)} ชม. นี้จะไม่ถูกคิดเงิน`]);
    if (r.crs === 'split') f.push(['warn', `วิชานี้มีครูมากกว่า 1 คน ไฟล์ไม่แยกครู จึงแบ่งชั่วโมงตามสัดส่วนที่จ่าย`]);
    if (r.crs && r.crs.startsWith('new:')) f.push(['info', `จะเพิ่มวิชา ${r.subject} กับ ${tName(r.crs.slice(4))}`]);
    if (r.crs && r.crs.startsWith('newT:')) f.push(['info', `จะเพิ่มครูใหม่ ${tDisplay(r.crs.slice(5))} และวิชา ${r.subject}`]);
    if (!r.crs && r.used > 0) { const sim = r.teacher && tValid(r.teacher) ? tSimilar(r.teacher) : [];
      f.push(['need', sim.length ? `ชื่อครู “${r.teacher}” คล้าย ${sim.map(t => t.name).join(', ')} เลือกว่าเป็นครูคนเดิม หรือเพิ่มเป็นครูใหม่` : `ยังไม่ได้เลือกวิชา ${fmt(r.used)} ชม. นี้จะไม่ถูกคิดเงิน`]); }
    if (plParts(r).length) {
      const m = plMoney(r);
      if (!m.paidH && r.used > 0) f.push(['warn', 'ไม่มีบิลเดือนนี้ ชั่วโมงที่เรียนจะเป็นยอดค้างในบิลถัดไป']);
      else if (m.closing < -0.5) f.push(['warn', 'ในตารางมีชั่วโมงมากกว่าที่จ่าย']);
      if (m.rates.some(x => !(x > 0))) f.push(['need', 'วิชานี้ยังไม่มีราคาต่อชั่วโมง']);
    }
  }
  if (Math.abs(r.booked - (r.used + r.cancelled)) > 0.01) f.push(['info', `ชั่วโมงจองในไฟล์ ${fmt(r.booked)} ไม่เท่ากับผลรวม ${fmt(r.used + r.cancelled)}`]);
  return f;
}
const plLevel = r => { const f = plFlags(r); return f.some(x => x[0] === 'need') ? 2 : f.some(x => x[0] === 'warn') ? 1 : 0; };

// --- load: a timetable file goes straight into the system; only rows the app cannot decide wait for a person ---
async function previewPlanner(file) {
  TI = null;
  const box = $('#pl-preview'); box.innerHTML = '<div class="muted">กำลังอ่านไฟล์…</div>';
  let res, grid;
  try { grid = await readPlannerFile(file); res = parsePlanner(grid); } catch (e) { if (!e.plMsg) console.error(e); box.innerHTML = `<div class="banner">${esc(e.plMsg || `อ่านไฟล์ ${file.name} ไม่ได้ ใช้ไฟล์ .csv หรือ .xlsx ที่ export จากตารางเรียน`)}</div>`; PL = null; return; }
  if (res.error && tFileOnly(grid)) { PL = null; return importTeacherGrid(grid, file.name, 'pl-preview', false); }
  if (res.error) { box.innerHTML = `<div class="banner"><b>ยังไม่ได้นำเข้า: ${esc(file.name)}</b><div>${esc(res.error)}</div>${res.heads && res.heads.length ? `<div class="small">หัวคอลัมน์ที่อ่านได้จากไฟล์: ${res.heads.map(h => `<span class="tag">${esc(h)}</span>`).join(' ')}</div>` : ''}</div>`; PL = null; return; }
  for (const r of res.rows) { const a = plStudentAuto(r); r.stu = a.id; r.how = a.how; r.cands = a.cands || []; r.crs = plCourseAuto(r); }
  PL = { fileName: file.name, rows: res.rows, months: uniq(res.rows.map(r => r.month)).sort(), filter: 'check', edit: new Set(), kind: res.kind || 'summary', classes: res.classes || 0, bad: res.bad || 0, unknown: res.unknown || {}, mode: 'review' };
  // automatic pass: a name not in the system and not close to anyone becomes a new student (when it has hours to bill)
  for (const r of PL.rows) {
    if (r.stu || r.how !== 'none') continue;
    const sim = plSimilar(r);
    if (sim.length) { r.how = 'similar'; r.cands = sim; }
    else if (r.used > 0) { r.stu = '__new'; r.how = 'new'; r.crs = plCourseAuto(r); }
  }
  if (!PL.rows.some(r => plLevel(r))) PL.filter = 'all';
  if (PL.rows.some(r => plParts(r).length)) await runPlanner(); else renderPlanner();
}
function plStudentCell(r) {
  const s = r.stu && !r.stu.startsWith('__') ? studentById(r.stu) : null;
  if (!PL.edit.has(r.i) && (s || r.stu === '__skip' || r.stu === '__new')) return `${s ? `<b>${esc(stuLabel(s))}</b> <span class="muted small">${esc(yearEn(s.year))}</span>` : r.stu === '__new' ? '<b>+ นักเรียนใหม่</b>' : '<span class="muted">ข้าม</span>'} <button class="btn ghost sm" data-act="pl-edit" data-i="${r.i}">เปลี่ยน</button>`;
  const first = r.cands.length ? r.cands.map(studentById).filter(Boolean) : [];
  const rest = [...S.students].filter(x => !first.includes(x)).sort((a, b) => a.name.localeCompare(b.name) || yearNum(a.year) - yearNum(b.year));
  const o = x => opt(x.id, `${x.name} · ${yearEn(x.year)}`, x.id === r.stu);
  return `<select class="input" data-pl-stu="${r.i}" aria-label="นักเรียนในระบบ"><option value="">— เลือกนักเรียน —</option>${opt('__new', `+ เพิ่มเป็นนักเรียนใหม่ (${plName(r.name)} ${yearEn(r.year)})`, r.stu === '__new')}${opt('__skip', 'ข้ามแถวนี้', r.stu === '__skip')}
    ${first.length ? `<optgroup label="${r.how === 'similar' ? 'ชื่อใกล้เคียง' : 'ชื่อตรงกัน'}">${first.map(o).join('')}</optgroup>` : ''}<optgroup label="นักเรียนทั้งหมด">${rest.map(o).join('')}</optgroup></select>`;
}
function plCourseCell(r) {
  if (!r.stu || r.stu === '__skip') return '<span class="muted">–</span>';
  const cs = r.stu === '__new' ? [] : subjCourses(r.stu, r.subject);
  const os = cs.map(c => opt(c.id, `${c.subject} · ${tName(c.teacherId)}${c.active === false ? ' (หยุดเรียน)' : ''}`, r.crs === c.id));
  if (cs.length > 1) os.push(opt('split', 'แบ่งตามชั่วโมงที่จ่าย', r.crs === 'split'));
  const has = new Set(cs.map(c => c.teacherId));
  const ts = subjTeachers(r.subject).concat(teachersSorted().filter(t => !sameSubj(t.subject, r.subject))).filter(t => !has.has(t.id));
  const nt = r.teacher && tValid(r.teacher) && !teacherByName(r.teacher) ? opt('newT:' + r.teacher, `+ ${r.subject} · ครูใหม่ ${tDisplay(r.teacher)}`, r.crs === 'newT:' + r.teacher) : '';
  if (ts.length || nt) os.push(`<optgroup label="เพิ่มวิชาใหม่กับ">${nt}${ts.map(t => opt('new:' + t.id, `+ ${r.subject} · ${t.name}`, r.crs === 'new:' + t.id)).join('')}</optgroup>`);
  os.push(opt('skip', 'ไม่นำเข้า', r.crs === 'skip'));
  if (!r.crs) os.unshift('<option value="" selected>— เลือก —</option>');
  return `<select class="input" data-pl-crs="${r.i}" aria-label="วิชาในระบบ">${os.join('')}</select>`;
}
function renderPlanner() {
  const box = $('#pl-preview'); if (!box || !PL) return;
  box.onchange = plChange; box.onclick = plClick;
  if (PL.mode === 'done') return void (box.innerHTML = plResultHTML());
  const rows = PL.rows, lv = rows.map(plLevel);
  const need = lv.filter(x => x === 2).length, warn = lv.filter(x => x === 1).length;
  const shown = rows.filter((r, k) => PL.filter === 'all' || lv[k] > 0).sort((a, b) => plLevel(b) - plLevel(a) || a.name.localeCompare(b.name));
  const willImport = rows.filter(r => plParts(r).length), skipped = rows.length - willImport.length;
  const hit = new Set(willImport.flatMap(r => plParts(r).map(p => p.courseId)).filter(Boolean));
  const notInFile = PL.months.flatMap(m => S.invoices.filter(i => i.month === m && i.status !== 'draft').flatMap(i => (i.sections || []).filter(s => !hit.has(s.courseId)).map(s => ({ m, s, i }))));
  const replacing = PL.months.filter(usageDoc);
  box.innerHTML = `${PL.saveError ? `<div class="banner"><b>ยังไม่ได้บันทึกลงฐานข้อมูล</b> ${esc(PL.saveError)} แก้แล้วกด “นำเข้า” ด้านล่างอีกครั้ง (ข้อมูลในไฟล์ยังอยู่ ไม่ต้องเลือกไฟล์ใหม่)</div>` : ''}<div class="sect"><h3><span>${PL.result ? 'แก้แถวที่ต้องตรวจ แล้วนำเข้าอีกครั้ง' : 'ตรวจก่อนนำเข้า'}: ${esc(PL.fileName)}</span></h3>
    <dl class="kv"><dt>เดือน</dt><dd>${PL.months.map(m => esc(thMonthLong(m))).join(', ')}${replacing.length ? ` <span class="warn-t small">· แทนที่ข้อมูลที่นำเข้าไว้ก่อนหน้า</span>` : ''}</dd>
      <dt>รูปแบบไฟล์</dt><dd>${PL.kind === 'class' ? `รายคลาส ${PL.classes} คลาส · ใบแจ้งหนี้จะแสดงวันที่และชั่วโมงของแต่ละคลาส${PL.bad ? ` · <span class="warn-t">อ่านวันที่ไม่ได้ ${PL.bad} แถว (ข้าม)</span>` : ''}${Object.keys(PL.unknown).length ? ` · <span class="warn-t">สถานะที่ไม่รู้จัก ${Object.entries(PL.unknown).map(([k, v]) => `“${esc(k)}” ${v}`).join(', ')} นับเป็นเรียนแล้ว</span>` : ''}` : 'สรุปรายเดือน (ไม่มีวันที่ ใบแจ้งหนี้จะแสดงเป็นยอดรวมชั่วโมง)'}</dd>
      <dt>${PL.kind === 'class' ? 'นักเรียน × วิชา' : 'แถวในไฟล์'}</dt><dd><b>${rows.length}</b> แถว · จับคู่แล้ว ${willImport.length} · ไม่นำเข้า ${skipped}</dd>
      <dt>ต้องเลือก</dt><dd>${need ? `<span class="warn-t"><b>${need}</b> แถว</span>` : 'ไม่มี'} · ควรตรวจ ${warn} แถว</dd>
      <dt>ที่ใช้จากไฟล์</dt><dd class="muted small">เฉพาะชั่วโมง (สอนแล้ว, ยกเลิกกระชั้น, ยังไม่ถึงวัน, ยกเลิกล่วงหน้า) ราคาและยอดจ่ายใช้จากระบบนี้</dd></dl>
    <div class="toolbar"><div class="seg">${[['check', `ต้องตรวจ (${need + warn})`], ['all', `ทั้งหมด (${rows.length})`]].map(([k, l]) => `<button class="${PL.filter === k ? 'on' : ''}" data-act="pl-filter" data-v="${k}">${l}</button>`).join('')}</div></div>
    <div class="tbl-wrap"><table class="t pl-t"><thead><tr><th>ในตารางเรียน</th><th>นักเรียนในระบบ</th><th>วิชาในระบบ</th><th class="n">จ่ายไว้ (ชม.)</th><th class="n">ใช้ไป (ชม.)</th><th class="n">ยกเลิกล่วงหน้า</th><th class="n">ยอดยกไป</th><th>หมายเหตุ</th></tr></thead><tbody>
    ${shown.map(r => { const m = plParts(r).length ? plMoney(r) : null; const f = plFlags(r);
      return `<tr class="${plLevel(r) === 2 ? 'row-warn' : ''}"><td><b>${esc(r.name)}</b> <span class="muted small">${esc(r.year ? yearEn(r.year) : 'ไม่ระบุชั้น')}</span><div class="small">${esc(r.subject)}${r.teacher ? ' · ' + esc(r.teacher) : ''} · ${esc(thMonth(r.month))}</div></td>
        <td style="min-width:190px">${plStudentCell(r)}</td><td style="min-width:170px">${plCourseCell(r)}</td>
        <td class="n">${m ? fmt(m.paidH) : '–'}</td>
        <td class="n" title="สอนแล้ว ${fmt(r.taught)} · ยกเลิกกระชั้น ${fmt(r.late)} · ยังไม่ถึงวัน ${fmt(r.pending)}"><b>${fmt(r.used)}</b><div class="muted small">${fmt(r.taught)} + ${fmt(r.late)} + ${fmt(r.pending)}</div></td>
        <td class="n">${r.cancelled ? fmt(r.cancelled) : '<span class="muted">0</span>'}</td>
        <td class="n">${m ? `<span class="${m.closing > 0.5 ? 'pos' : m.closing < -0.5 ? 'neg' : ''}">${m.closing > 0.5 ? '+' : ''}${fmt(m.closing)}</span>` : '–'}</td>
        <td class="small" style="min-width:190px">${f.map(([k, t]) => `<div class="${k === 'need' ? 'warn-t' : k === 'warn' ? 'warn-t' : 'muted'}">${esc(t)}</div>`).join('') || '<span class="muted">ตรงกัน</span>'}</td></tr>`; }).join('') || '<tr><td colspan="8" class="muted">ทุกแถวตรงกัน</td></tr>'}
    </tbody></table></div>
    <div class="muted small">ใช้ไป = สอนแล้ว + ยกเลิกกระชั้น + ยังไม่ถึงวัน (นัดไว้แล้วนับเป็นใช้ จนกว่าจะยกเลิกล่วงหน้า) · ยอดยกไป = ยอดยกมา + เงินที่จ่ายเดือนนี้ − ใช้ไป × ราคา บวกคือเครดิตเหลือ ลบคือค้าง</div>
    ${notInFile.length ? `<details><summary>มีบิลเดือนนี้แต่ไม่มีในไฟล์ ${notInFile.length} วิชา (ยังคิดตามบิลเดิม)</summary><ul class="notes small">${notInFile.map(({ s, i }) => `<li>${esc(stuLabel(studentById(i.studentId)))} · ${esc(secLabel(s))} · จ่ายไว้ ${fmt(s.plannedHours)} ชม.</li>`).join('')}</ul></details>` : ''}
    <div class="toolbar"><button class="btn primary" data-act="pl-run" ${willImport.length ? '' : 'disabled'}>${PL.result ? 'นำเข้าอีกครั้ง' : 'นำเข้าชั่วโมง'} ${willImport.length} แถว</button>${PL.result ? '<button class="btn ghost" data-act="pl-done">ปิด</button>' : ''}${need ? `<span class="warn-t small">ยังมี ${need} แถวที่ต้องเลือก ถ้านำเข้าตอนนี้แถวเหล่านั้นจะถูกข้าม</span>` : ''}</div></div>`;
}
function plChange(e) {
  const t = e.target;
  if (t.dataset.plStu !== undefined) {
    const r = PL.rows[+t.dataset.plStu], before = r.stu;
    for (const x of PL.rows) if (x === r || (x.sid === r.sid && x.stu === before)) { x.stu = t.value; x.how = 'picked'; x.crs = plCourseAuto(x); }
    PL.edit.delete(r.i); renderPlanner();
  } else if (t.dataset.plCrs !== undefined) { PL.rows[+t.dataset.plCrs].crs = t.value; renderPlanner(); }
}
function plClick(e) {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act;
  if (act === 'pl-edit') { PL.edit.add(+el.dataset.i); renderPlanner(); }
  else if (act === 'pl-filter') { PL.filter = el.dataset.v; renderPlanner(); }
  else if (act === 'pl-run') runPlanner();
  else if (act === 'pl-review') { PL.mode = 'review'; PL.filter = 'check'; renderPlanner(); }
  else if (act === 'pl-done') { PL = null; $('#pl-preview').innerHTML = ''; }
  else return;
  e.stopPropagation();
}

// --- import ---
async function runPlanner() {
  if (!PL) return;
  const btn = $('[data-act="pl-run"]'); if (btn) btn.disabled = true;
  const box = $('#pl-preview'), progress = t => { if (btn) btn.textContent = t; else if (box) box.innerHTML = `<div class="muted">${t}</div>`; };
  progress('กำลังนำเข้า…');
  const newStu = {}, newCrs = {}, newTch = {}, docs = {}, map = plMap();
  map.students = { ...map.students }; map.courses = { ...map.courses };
  // the year most rows give each existing student becomes that student's year
  const votes = {};
  for (const r of PL.rows) if (r.year && r.stu && !r.stu.startsWith('__') && plParts(r).length) { const v = (votes[r.stu] ||= {}); v[r.year] = (v[r.year] || 0) + (r.classes || 1); }
  const yearTo = {}, yearJobs = [], yearNotes = [];
  for (const [sid, v] of Object.entries(votes)) {
    const st = studentById(sid), y = Object.entries(v).sort((a, b) => b[1] - a[1])[0][0], ch = st && st.year !== y ? yearChange(st, y) : null;
    if (!ch) continue;
    yearTo[sid] = y; yearNotes.push(ch.note);
    const d = { ...st }; delete d.id; d.year = y; yearJobs.push(['students', sid, clean(d)]);
    ch.courses.forEach(c => yearJobs.push(['courses', c.id, c.data]));
  }
  for (const r of PL.rows) {
    if (r.stu === '__skip') { map.students[r.sid] = '__skip'; continue; }
    const parts = plParts(r); if (!parts.length) continue;
    let sid = r.stu;
    if (sid === '__new') { // a run that stopped half-way may already have saved this student: use it, never a second copy
      const ex = S.students.find(s => plKey(s.name) === plKey(r.name) && (!r.year || s.year === r.year)); if (ex) sid = r.stu = ex.id;
    }
    if (sid === '__new') {
      const key = plKey(r.name) + '|' + r.year;
      if (!newStu[key]) { let id = 'S_' + slug(plName(r.name)) + '_' + slug(r.year || 'na'), n = 2; while (studentById(id) || Object.values(newStu).some(x => x.id === id)) id = id.replace(/_\d+$/, '') + '_' + n++; newStu[key] = { id, data: newStudentDraft(r) }; }
      sid = newStu[key].id;
    }
    map.students[r.sid] = sid;
    const stu0 = studentById(sid), stu = stu0 ? { ...stu0, year: yearTo[sid] || stu0.year } : Object.values(newStu).find(x => x.id === sid)?.data;
    for (const p of parts) {
      let cid = p.courseId;
      if (p.newTeacherName) { const t = teacherByName(p.newTeacherName); p.newTeacher = t ? t.id : newTeacherFor(p.newTeacherName, r.subject, newTch).id; }
      if (!cid) {
        cid = newCourseId(sid, p.newTeacher);
        const taken = courseById(cid) || newCrs[cid];
        if (taken && !sameSubj(taken.subject, r.subject)) cid += '_' + slug(r.subject);
        if (!courseById(cid) && !newCrs[cid]) { const q = qualById(inferQualId(stu)); newCrs[cid] = { studentId: sid, teacherId: p.newTeacher, subject: r.subject, qualId: q ? q.id : '', rateCustom: false, rate: q ? +q.price : 0, accountId: '', active: true, adjustments: [] }; }
      }
      const doc = (docs[r.month] ||= { month: r.month, file: PL.fileName, importedAt: new Date().toISOString(), rows: {} });
      const u = (doc.rows[cid] ||= { taught: 0, late: 0, cancelled: 0, pending: 0, booked: 0, classes: 0, from: [] });
      for (const k of ['taught', 'late', 'cancelled', 'pending', 'booked', 'classes']) u[k] = r4(u[k] + (+r[k] || 0) * p.frac);
      r._cid = cid;
      u.from.push(`${r.name}${r.year ? ' ' + r.year : ''} · ${r.subject}`); if (p.frac < 0.9999) u.split = r4(p.frac);
      if (r.list && p.frac >= 0.9999) u.list = (u.list || []).concat(r.list).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    }
    map.courses[plCourseKey(r)] = r.crs.startsWith('new') ? r._cid : r.crs;
  }
  const jobs = [];
  Object.values(newTch).forEach(x => jobs.push(['teachers', x.id, x.data]));
  Object.values(newStu).forEach(x => jobs.push(['students', x.id, x.data]));
  Object.entries(newCrs).forEach(([id, c]) => jobs.push(['courses', id, c]));
  yearJobs.forEach(j => jobs.push(j));
  Object.values(docs).forEach(d => jobs.push(['usage', d.month, d]));
  const subjSet = settingsWithSubjects(Object.values(newCrs).map(c => c.subject).concat(Object.values(newTch).map(x => x.data.subject)));
  if (subjSet) jobs.push(['settings', 'main', subjSet]);
  jobs.push(['settings', 'plannerMap', map]);
  let done = 0;
  try { for (const [c, id, data] of jobs) { await saveWithRetry(c, id, data); done++; progress(`กำลังนำเข้า ${done}/${jobs.length}`); } }
  catch (e) { PL.mode = 'review'; PL.saveError = writeErrorText(e); renderPlanner(); toast('ยังไม่ได้บันทึก: ' + PL.saveError, 8000); return; }
  PL.saveError = '';
  // reflect the new hours right away (the database listener catches up on its own)
  addTeachersLocally(newTch);
  for (const d of Object.values(docs)) { const k = S.usage.findIndex(x => (x.month || x.id) === d.month); const doc = { ...JSON.parse(JSON.stringify(d)), id: d.month }; if (k >= 0) S.usage[k] = doc; else S.usage.push(doc); }
  invalidate();
  // draft bills of the following month carry the new balance
  let fixed = 0;
  for (const m of Object.keys(docs)) {
    for (const inv of S.invoices.filter(i => i.status === 'draft' && i.month === shiftMonth(m, 1))) {
      const d = JSON.parse(JSON.stringify(inv)); let ch = false;
      for (const sec of d.sections || []) { const nb = balanceBefore(sec.courseId, d.month); if (Math.abs(nb - (+sec.carry || 0)) > 0.5) { sec.carry = nb; ch = true; } }
      if (ch) { await saveWithRetry('invoices', inv.id, clean(d)); fixed++; }
    }
  }
  const n = sum(Object.values(docs), d => Object.keys(d.rows).length);
  // rows that created a student or a course now point at it, so importing again never makes a second one
  for (const r of PL.rows) { if (r.stu === '__new') r.stu = map.students[r.sid] || r.stu; if (r.crs && r.crs.startsWith('new') && r._cid) r.crs = r._cid; }
  PL.result = { years: yearNotes, newTch: Object.values(newTch).map(x => x.data.name), n, classes: sum(Object.values(docs), d => sum(Object.values(d.rows), u => +u.classes || 0)), months: Object.keys(docs).sort(),
    newStu: Object.values(newStu).map(x => `${x.data.name} ${yearEn(x.data.year)}`), newCrs: Object.entries(newCrs).map(([id, c]) => `${(studentById(c.studentId) || Object.values(newStu).find(x => x.id === c.studentId)?.data || {}).name || ''} · ${c.subject} · ${tName(c.teacherId)}`), fixed, at: new Date().toISOString() };
  PL.mode = 'done'; PL.edit = new Set();
  toast(`นำเข้าตารางเรียนแล้ว ${n} วิชา${Object.keys(newTch).length ? ` · ครูใหม่ ${Object.keys(newTch).length}` : ''}${Object.keys(newStu).length ? ` · นักเรียนใหม่ ${Object.keys(newStu).length}` : ''}${Object.keys(newCrs).length ? ` · วิชาใหม่ ${Object.keys(newCrs).length}` : ''}${fixed ? ` · อัปเดตยอดยกมาในบิลร่าง ${fixed} ใบ` : ''}`, 6000);
  render();
}

// what the import did, and what still waits for a person
function plResultHTML() {
  const R = PL.result, rows = PL.rows, open = rows.filter(r => plLevel(r) === 2), warn = rows.filter(r => plLevel(r) === 1);
  const li = r => `<li><b>${esc(r.name)}</b> ${esc(r.year ? yearEn(r.year) : '')} · ${esc(r.subject)}${r.teacher ? ' · ' + esc(r.teacher) : ''} · ${fmt(r.used)} ชม. — ${plFlags(r).filter(f => f[0] !== 'info').map(f => esc(f[1])).join(' · ')}</li>`;
  return `<div class="sect pl-done"><h3><span>นำเข้าแล้ว: ${esc(PL.fileName)}</span></h3>
    ${PL.kind === 'class' ? '' : `<div class="banner"><b>ไฟล์นี้เป็นไฟล์สรุป ไม่มีวันที่เรียน</b> บิลเดือนถัดไปจึงแสดงแค่ยอดรวม (Classes taught) แทนวันที่ · ถ้าต้องการให้บิลแสดงวันที่และเวลาเรียน ให้เลือกไฟล์รายคลาส (student-bills-${esc(R.months[0] || 'YYYY-MM')}-lines.csv) แทน</div>`}
    <dl class="kv"><dt>เดือน</dt><dd>${R.months.map(m => esc(thMonthLong(m))).join(', ')}</dd>
      <dt>นำเข้า</dt><dd><b>${R.n}</b> วิชา${PL.kind === 'class' ? ` · ${fmt(R.classes)} คลาส` : ''}</dd>
      <dt>นักเรียนใหม่</dt><dd>${R.newStu.length ? esc(R.newStu.join(', ')) : 'ไม่มี'}</dd>
      <dt>ครูใหม่</dt><dd>${R.newTch && R.newTch.length ? esc(R.newTch.join(', ')) + ' <span class="muted small">(ตั้งบัญชีรับเงินได้ที่แท็บ ครู)</span>' : 'ไม่มี'}</dd>
      <dt>วิชาใหม่</dt><dd>${R.newCrs.length ? esc(R.newCrs.join(', ')) : 'ไม่มี'}</dd>
      <dt>ชั้นปีตามไฟล์</dt><dd>${R.years && R.years.length ? esc(R.years.join(' · ')) : 'ตรงกับในระบบ'}</dd>
      <dt>บิลร่างเดือนถัดไป</dt><dd>${R.fixed ? `อัปเดตยอดยกมาแล้ว ${R.fixed} ใบ` : 'ยอดยกมาตรงอยู่แล้ว'}</dd></dl>
    ${open.length ? `<div class="banner"><b>ยังไม่ได้นำเข้า ${open.length} แถว</b> ระบบไม่แน่ใจว่าเป็นใคร/วิชาไหน<ul class="notes small">${open.map(li).join('')}</ul></div>` : ''}
    ${warn.length ? `<details><summary>ควรดู ${warn.length} แถว (นำเข้าแล้ว)</summary><ul class="notes small">${warn.map(li).join('')}</ul></details>` : ''}
    <div class="toolbar">${open.length ? `<button class="btn primary" data-act="pl-review">เลือกแถวที่เหลือ แล้วนำเข้าอีกครั้ง</button>` : ''}<button class="btn ghost" data-act="pl-review">ดูทุกแถว / แก้การจับคู่</button><button class="btn ghost" data-act="pl-done">ปิด</button></div></div>`;
}

/* ================= students & subjects from a file =================
   The timetable file (student-bills-….csv) or a student list (Student, Year, School, Parent, Phone, Subject, Tutor …).
   Adds students and subjects the app doesn't have yet and fills in details that are still empty; never overwrites
   what was typed in the app, and never touches hours or money. */
let SI = null;
const SI_HEAD = {
  sid: PL_HEAD.sid, name: PL_HEAD.name, year: PL_HEAD.year, subject: PL_HEAD.subject, teacher: PL_HEAD.teacher,
  board: /^(exam\s*board|board|หลักสูตร)$/, school: /^(school|โรงเรียน)$/, parentName: /^(parent(\s*name)?|guardian|ผู้ปกครอง|ชื่อผู้ปกครอง)$/,
  phone: /^(phone|tel|telephone|mobile|contact|line(\s*id)?|เบอร์(โทร(ศัพท์)?)?|โทร(ศัพท์)?|ไลน์|เบอร์โทร\s*\/\s*line)$/, family: /^(family|siblings?|พี่น้อง|ครอบครัว|กลุ่มพี่น้อง)$/,
  note: /^(notes?|remarks?|หมายเหตุ)$/, date: PL_CLASS.date,
};
const siBoard = v => { const x = String(v || '').trim().toLowerCase(); return !x ? '' : /^(uk|british|igcse|gcse|a-?level|as)/.test(x) ? 'UK' : /^(us|american|ib|ap)/.test(x) ? 'US' : /^(uni|university|มหา)/.test(x) ? 'UNI' : ''; };
async function importStudents(file) {
  TI = null;
  const box = $('#stu-import'); box.innerHTML = '<div class="muted">กำลังอ่านไฟล์…</div>';
  let grid;
  try { grid = await readPlannerFile(file); } catch (e) { box.innerHTML = `<div class="banner">${esc(e.plMsg || `อ่านไฟล์ ${file.name} ไม่ได้ ใช้ .csv หรือ .xlsx`)}</div>`; return; }
  const hi = grid.findIndex(r => r.map(plHead).some(h => SI_HEAD.name.test(h)));
  if (hi < 0 && tFileOnly(grid)) { SI = null; return importTeacherGrid(grid, file.name, 'stu-import', false); } // a teacher list
  if (hi < 0) { box.innerHTML = `<div class="banner"><b>ยังไม่ได้นำเข้า: ${esc(file.name)}</b><div>ไม่พบคอลัมน์ชื่อนักเรียน (Student / Name / ชื่อ)</div><div class="small">หัวคอลัมน์ที่อ่านได้: ${plFoundHeads(grid).map(h => `<span class="tag">${esc(h)}</span>`).join(' ')}</div></div>`; return; }
  const head = grid[hi].map(plHead), col = {};
  for (const [k, re] of Object.entries(SI_HEAD)) { const i = head.findIndex(h => re.test(h)); if (i >= 0) col[k] = i; }
  const timetable = col.date !== undefined, get = (r, k) => col[k] === undefined ? '' : String(r[col[k]] ?? '').trim();
  const groups = new Map();
  for (const r of grid.slice(hi + 1)) {
    const name = get(r, 'name'); if (!name) continue;
    const year = get(r, 'year') ? normYear(get(r, 'year')) : '', sid = get(r, 'sid') || 'name:' + plKey(name) + (year ? '_' + year : ''), key = sid; // no id column: remember the choice by name + year
    const g = groups.get(key) || { sid, name: plName(name) || name, year, fields: {}, subjects: [] };
    for (const k of ['school', 'parentName', 'phone', 'family'].concat(timetable ? [] : ['note'])) if (!g.fields[k] && get(r, k)) g.fields[k] = get(r, k);
    if (!g.fields.board && siBoard(get(r, 'board'))) g.fields.board = siBoard(get(r, 'board'));
    const subject = get(r, 'subject') ? subjName(get(r, 'subject')) : '', teacher = get(r, 'teacher');
    if (subject && !g.subjects.some(x => x.subject === subject && plKey(x.teacher) === plKey(teacher))) g.subjects.push({ subject, teacher });
    groups.set(key, g);
  }
  const list = [...groups.values()];
  if (!list.length) { box.innerHTML = `<div class="banner">ไม่พบรายชื่อนักเรียนในไฟล์ ${esc(file.name)}</div>`; return; }
  for (const g of list) { // same matching as the timetable import: remembered id, then name / year / subject; a close name waits for a person
    const a = plStudentAuto({ sid: g.sid, name: g.name, year: g.year, subject: g.subjects[0]?.subject || '' });
    g.stu = a.id; g.how = a.how; g.cands = a.cands || [];
    if (!g.stu && a.how === 'none') { const sim = plSimilar(g); if (sim.length) { g.how = 'similar'; g.cands = sim; } else g.stu = '__new'; }
    if (g.stu === '__skip') g.stu = '';
  }
  SI = { fileName: file.name, groups: list, result: null };
  await runStudentImport();
}
async function runStudentImport() {
  if (!SI) return;
  const box = $('#stu-import'); box.innerHTML = '<div class="muted">กำลังนำเข้า…</div>';
  const map = plMap(); map.students = { ...map.students }; map.courses = { ...map.courses };
  const newStu = [], updStu = [], newCrs = {}, newTch = {}, issues = [], yearDiff = [], yearCrs = [], taken = id => studentById(id) || newStu.some(x => x.id === id);
  for (const g of SI.groups) {
    if (!g.stu || g.done) continue;
    let sid = g.stu, stuObj;
    if (sid === '__new') {
      sid = 'S_' + slug(g.name) + '_' + slug(g.year || 'na'); let n = 2; while (taken(sid)) sid = sid.replace(/_\d+$/, '') + '_' + n++;
      stuObj = { ...newStudentDraft({ name: g.name, year: g.year }), ...g.fields, note: g.fields.note || 'เพิ่มจากไฟล์รายชื่อ' };
      if (!g.fields.board) stuObj.board = boardOfYear(g.year);
      newStu.push({ id: sid, data: stuObj });
    } else {
      const cur = studentById(sid); if (!cur) continue;
      const d = JSON.parse(JSON.stringify(cur)); let ch = false;
      for (const k of ['school', 'parentName', 'phone', 'family', 'note']) if (g.fields[k] && !String(d[k] || '').trim()) { d[k] = g.fields[k]; ch = true; }
      g.existing = true;
      const yc = g.year && cur.year !== g.year ? yearChange(cur, g.year) : null;
      if (yc) { d.year = g.year; yearDiff.push(yc.note); yc.courses.forEach(c => yearCrs.push(c)); }
      if (ch || yc) updStu.push({ id: sid, data: clean(d), name: cur.name, filled: ch });
      stuObj = yc ? { ...cur, year: g.year } : cur;
    }
    if (g.sid) map.students[g.sid] = sid;
    for (const x of g.subjects) {
      const named = x.teacher && tValid(x.teacher);
      let tch = named ? teacherByName(x.teacher) : null;
      if (named && !tch) {
        const sim = tSimilar(x.teacher);
        if (sim.length) { issues.push(`${g.name} · ${x.subject}: ชื่อครู “${x.teacher}” คล้าย ${sim.map(t => t.name).join(', ')} (ถ้าเป็นคนเดิม แก้ชื่อในไฟล์ให้ตรง ถ้าเป็นคนใหม่ เพิ่มที่แท็บ ครู แล้วนำเข้าอีกครั้ง)`); continue; }
        tch = { id: newTeacherFor(x.teacher, x.subject, newTch).id }; // not in the app yet: added with this import
      }
      const have = subjCourses(sid, x.subject).concat(Object.entries(newCrs).filter(([, c]) => c.studentId === sid && sameSubj(c.subject, x.subject)).map(([id, c]) => ({ ...c, id })));
      let c = tch ? have.find(c => c.teacherId === tch.id) : have[0];
      if (!c) {
        if (!tch) { const ts = subjTeachers(x.subject); if (ts.length === 1) tch = ts[0]; else { issues.push(`${g.name} · ${x.subject}: ไม่ได้ระบุครู และวิชานี้มีครูมากกว่า 1 คน`); continue; } }
        let cid = newCourseId(sid, tch.id); const t = courseById(cid) || newCrs[cid];
        if (t && !sameSubj(t.subject, x.subject)) cid += '_' + slug(x.subject);
        if (!courseById(cid) && !newCrs[cid]) { const q = qualById(inferQualId(stuObj)); newCrs[cid] = { studentId: sid, teacherId: tch.id, subject: x.subject, qualId: q ? q.id : '', rateCustom: false, rate: q ? +q.price : 0, accountId: '', active: true, adjustments: [] }; }
        c = { id: cid };
      }
      if (g.sid) map.courses[`${g.sid}|${x.subject}${x.teacher ? '|' + plKey(x.teacher) : ''}`] = c.id;
    }
    g.stu = sid; g.done = true;
  }
  const jobs = [];
  Object.values(newTch).forEach(x => jobs.push(['teachers', x.id, x.data]));
  newStu.forEach(x => jobs.push(['students', x.id, x.data]));
  updStu.forEach(x => jobs.push(['students', x.id, x.data]));
  Object.entries(newCrs).forEach(([id, c]) => jobs.push(['courses', id, c]));
  yearCrs.forEach(c => jobs.push(['courses', c.id, c.data]));
  const subjSet = settingsWithSubjects(Object.values(newCrs).map(c => c.subject).concat(Object.values(newTch).map(x => x.data.subject)));
  if (subjSet) jobs.push(['settings', 'main', subjSet]);
  if (JSON.stringify(map) !== JSON.stringify(plMap())) jobs.push(['settings', 'plannerMap', map]);
  let done = 0;
  try { for (const [c, id, data] of jobs) { await saveWithRetry(c, id, data); done++; box.innerHTML = `<div class="muted">กำลังนำเข้า ${done}/${jobs.length}</div>`; } }
  catch (e) { box.innerHTML = '<div class="banner">นำเข้าไม่สำเร็จ ลองเลือกไฟล์อีกครั้ง</div>'; return; }
  addTeachersLocally(newTch);
  const prev = SI.result || { newStu: [], updStu: [], newCrs: [], issues: [], yearDiff: [] };
  SI.result = { newTch: (prev.newTch || []).concat(Object.values(newTch).map(x => x.data.name)), newStu: prev.newStu.concat(newStu.map(x => `${x.data.name} ${yearEn(x.data.year)}`)), updStu: prev.updStu.concat(updStu.filter(x => x.filled).map(x => x.name)),
    newCrs: prev.newCrs.concat(Object.values(newCrs).map(c => `${(studentById(c.studentId) || newStu.find(x => x.id === c.studentId)?.data || {}).name || ''} · ${c.subject} · ${tName(c.teacherId)}`)),
    issues: uniq(prev.issues.concat(issues)), yearDiff: uniq(prev.yearDiff.concat(yearDiff)) };
  toast(`นำเข้ารายชื่อแล้ว${Object.keys(newTch).length ? ` · ครูใหม่ ${Object.keys(newTch).length}` : ''}${yearDiff.length ? ` · เปลี่ยนชั้นปี ${yearDiff.length}` : ''}${newStu.length ? ` · นักเรียนใหม่ ${newStu.length}` : ''}${Object.keys(newCrs).length ? ` · วิชาใหม่ ${Object.keys(newCrs).length}` : ''}${updStu.filter(x => x.filled).length ? ` · เติมข้อมูล ${updStu.filter(x => x.filled).length} คน` : ''}`, 6000);
  render();
}
function renderStudentImport() {
  const box = $('#stu-import'); if (!box || !SI || !SI.result) return;
  box.onclick = siClick; box.onchange = siChange;
  const R = SI.result, open = SI.groups.filter(g => !g.done), all = SI.groups.length;
  const opts = g => { const first = g.cands.map(studentById).filter(Boolean), rest = [...S.students].filter(x => !first.includes(x)).sort((a, b) => a.name.localeCompare(b.name));
    return `<select class="input" data-si="${SI.groups.indexOf(g)}" aria-label="นักเรียนในระบบ"><option value="">— เลือก —</option>${opt('__new', `+ เพิ่มเป็นนักเรียนใหม่ (${g.name} ${yearEn(g.year)})`, g.stu === '__new')}${first.length ? `<optgroup label="${g.how === 'similar' ? 'ชื่อใกล้เคียง' : 'ชื่อตรงกัน'}">${first.map(x => opt(x.id, `${x.name} · ${yearEn(x.year)}`, x.id === g.stu)).join('')}</optgroup>` : ''}<optgroup label="นักเรียนทั้งหมด">${rest.map(x => opt(x.id, `${x.name} · ${yearEn(x.year)}`, x.id === g.stu)).join('')}</optgroup></select>`; };
  box.innerHTML = `<div class="sect pl-done"><h3><span>นำเข้ารายชื่อแล้ว: ${esc(SI.fileName)}</span></h3>
    <dl class="kv"><dt>นักเรียนในไฟล์</dt><dd><b>${all}</b> คน · ตรงกับคนในระบบ ${SI.groups.filter(g => g.existing).length} คน</dd>
      <dt>นักเรียนใหม่</dt><dd>${R.newStu.length ? esc(R.newStu.join(', ')) : 'ไม่มี'}</dd>
      <dt>ครูใหม่</dt><dd>${R.newTch && R.newTch.length ? esc(R.newTch.join(', ')) + ' <span class="muted small">(ตั้งบัญชีรับเงินได้ที่แท็บ ครู)</span>' : 'ไม่มี'}</dd>
      <dt>วิชาใหม่</dt><dd>${R.newCrs.length ? esc(R.newCrs.join(', ')) : 'ไม่มี'}</dd>
      <dt>เติมข้อมูลที่ว่าง</dt><dd>${R.updStu.length ? esc(R.updStu.join(', ')) : 'ไม่มี'} <span class="muted small">(โรงเรียน ผู้ปกครอง เบอร์โทร กลุ่มพี่น้อง ที่ยังว่างอยู่เท่านั้น)</span></dd></dl>
    ${open.length ? `<div class="banner"><b>ยังไม่ได้นำเข้า ${open.length} คน</b> ชื่อซ้ำหรือคล้ายคนในระบบ เลือกว่าเป็นใคร แล้วกดนำเข้า
      <table class="t" style="margin-top:8px"><tbody>${open.map(g => `<tr><td><b>${esc(g.name)}</b> <span class="muted small">${esc(g.year ? yearEn(g.year) : '')}</span><div class="small">${esc(g.subjects.map(x => x.subject + (x.teacher ? ' · ' + x.teacher : '')).join(', '))}</div></td><td style="min-width:260px">${opts(g)}</td></tr>`).join('')}</tbody></table>
      <div class="toolbar"><button class="btn primary" data-act="si-run" ${open.some(g => g.stu) ? '' : 'disabled'}>นำเข้าคนที่เลือกแล้ว</button></div></div>` : ''}
    ${R.issues.length ? `<details open><summary>วิชาที่ยังไม่ได้เพิ่ม ${R.issues.length} รายการ</summary><ul class="notes small">${R.issues.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
    ${R.yearDiff.length ? `<details open><summary>เปลี่ยนชั้นปีตามไฟล์ ${R.yearDiff.length} คน (Qualification และราคาเปลี่ยนตาม)</summary><ul class="notes small">${R.yearDiff.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
    <div class="toolbar"><button class="btn ghost" data-act="si-done">ปิด</button></div></div>`;
}
function siChange(e) { const i = e.target.dataset.si; if (i === undefined) return; SI.groups[+i].stu = e.target.value; renderStudentImport(); }
function siClick(e) {
  const el = e.target.closest('[data-act]'); if (!el) return;
  if (el.dataset.act === 'si-run') runStudentImport();
  else if (el.dataset.act === 'si-done') { SI = null; $('#stu-import').innerHTML = ''; }
  else return;
  e.stopPropagation();
}

/* ================= boot ================= */


/* ================= teachers from a file (ข้อมูลหลัก › ครู › นำเข้าจากไฟล์) ================= */
// A teacher list (Tutor / Teacher / ครู, or Name on the teachers tab; Subject; Account) or a timetable export.
// Teachers not in the app are added right away; existing ones only get empty fields filled.
let TI = null;
const T_ACC = /^(account(\s*no\.?|\s*number)?|bank\s*account|เลขบัญชี|บัญชี)/;
const T_HEAD = /^(teacher|tutor|kru|ครู|ครูผู้สอน|ผู้สอน|ชื่อครู)(\s*name)?$/; // a header cell, not a value like "Kru Mo"
const tFileOnly = grid => grid.slice(0, 30).some(r => { const h = r.map(plHead); return h.some(x => T_HEAD.test(x)) && !h.some(x => SI_HEAD.name.test(x) || PL_HEAD.sid.test(x)); });
async function importTeachers(file) {
  TI = null;
  const box = $('#tch-import'); if (box) box.innerHTML = '<div class="muted">กำลังอ่านไฟล์…</div>';
  let grid;
  try { grid = await readPlannerFile(file); } catch (e) { if (box) box.innerHTML = `<div class="banner">${esc(e.plMsg || `อ่านไฟล์ ${file.name} ไม่ได้ ใช้ .csv หรือ .xlsx`)}</div>`; return; }
  return importTeacherGrid(grid, file.name, 'tch-import', true);
}
async function importTeacherGrid(grid, fileName, boxId, nameIsTeacher) {
  const box = $('#' + boxId);
  const isT = h => T_HEAD.test(h), isN = h => nameIsTeacher && /^(name|ชื่อ)$/.test(h);
  const hi = grid.findIndex(r => r.map(plHead).some(h => isT(h) || isN(h)));
  if (hi < 0) { if (box) box.innerHTML = `<div class="banner"><b>ยังไม่ได้นำเข้า: ${esc(fileName)}</b><div>ไม่พบคอลัมน์ชื่อครู (Tutor / Teacher / ครู${nameIsTeacher ? ' / Name' : ''})</div><div class="small">หัวคอลัมน์ที่อ่านได้: ${plFoundHeads(grid).map(h => `<span class="tag">${esc(h)}</span>`).join(' ')}</div></div>`; return; }
  const head = grid[hi].map(plHead); let tc = head.findIndex(isT); if (tc < 0) tc = head.findIndex(isN);
  const sc = head.findIndex(h => PL_HEAD.subject.test(h)), ac = head.findIndex(h => T_ACC.test(h));
  const seen = new Map(); // one entry per teacher: the subject they teach most in the file
  for (const r of grid.slice(hi + 1)) {
    const name = String(r[tc] ?? '').trim(); if (!tValid(name)) continue;
    const k = tKey(name), e = seen.get(k) || { name, subj: {}, acc: '' };
    const sub = sc >= 0 ? subjName(String(r[sc] ?? '').trim()) : ''; if (sub) e.subj[sub] = (e.subj[sub] || 0) + 1;
    if (!e.acc && ac >= 0) e.acc = String(r[ac] ?? '').trim();
    seen.set(k, e);
  }
  if (!seen.size) { if (box) box.innerHTML = `<div class="banner">ไม่พบชื่อครูในไฟล์ ${esc(fileName)}</div>`; return; }
  const digits = v => String(v || '').replace(/\D/g, '');
  const accFor = v => { const d = digits(v); return d.length >= 4 ? (S.accounts.find(a => digits(a.accountNo) === d) || S.accounts.find(a => digits(a.accountNo).endsWith(d)))?.id || '' : (S.accounts.find(a => a.id === v)?.id || ''); };
  const pending = {}, filled = [], known = [], similar = [], jobs = [];
  for (const e of seen.values()) {
    const top = Object.entries(e.subj).sort((a, b) => b[1] - a[1])[0]?.[0] || '', acc = accFor(e.acc), t = teacherByName(e.name);
    if (!t) {
      const sim = tSimilar(e.name); if (sim.length) { similar.push(`${e.name} (คล้าย ${sim.map(x => x.name).join(', ')})`); continue; }
      const nt = newTeacherFor(e.name, top, pending); if (acc) nt.data.accountId = acc; continue;
    }
    known.push(t.name);
    const d = { ...t }; delete d.id; let ch = false;
    if (!d.subject && top) { d.subject = top; ch = true; }
    if (!d.accountId && acc) { d.accountId = acc; ch = true; }
    if (ch) { jobs.push(['teachers', t.id, clean(d)]); filled.push(t.name); }
  }
  Object.values(pending).forEach(x => jobs.push(['teachers', x.id, x.data]));
  const subjSet = settingsWithSubjects(Object.values(pending).map(x => x.data.subject).concat(jobs.map(j => j[2].subject)));
  if (subjSet) jobs.push(['settings', 'main', subjSet]);
  let done = 0;
  try { for (const [c, id, data] of jobs) { await saveWithRetry(c, id, data); done++; if (box) box.innerHTML = `<div class="muted">กำลังนำเข้า ${done}/${jobs.length}</div>`; } }
  catch (e) { if (box) box.innerHTML = '<div class="banner">นำเข้าไม่สำเร็จ ลองเลือกไฟล์อีกครั้ง</div>'; return; }
  addTeachersLocally(pending);
  TI = { boxId, fileName, total: seen.size, added: Object.values(pending).map(x => `${x.data.name}${x.data.subject ? ' · ' + x.data.subject : ''}`), filled, known, similar };
  toast(TI.added.length ? `เพิ่มครูใหม่ ${TI.added.length} คน` : 'ครูในไฟล์มีในระบบครบแล้ว', 5000);
  render();
}
function renderTeacherImport() {
  const box = TI && $('#' + TI.boxId); if (!box) return;
  box.innerHTML = `<div class="sect pl-done"><h3><span>นำเข้าครูแล้ว: ${esc(TI.fileName)}</span></h3>
    <dl class="kv"><dt>ครูในไฟล์</dt><dd><b>${TI.total}</b> คน</dd>
      <dt>ครูใหม่</dt><dd>${TI.added.length ? esc(TI.added.join(', ')) + ' <span class="muted small">(ตั้งบัญชีรับเงินได้ที่ปุ่มแก้ไข)</span>' : 'ไม่มี'}</dd>
      <dt>มีอยู่แล้ว</dt><dd>${TI.known.length ? esc(TI.known.join(', ')) : 'ไม่มี'}</dd>
      ${TI.filled.length ? `<dt>เติมข้อมูลที่ว่าง</dt><dd>${esc(TI.filled.join(', '))}</dd>` : ''}</dl>
    ${TI.similar.length ? `<div class="banner"><b>ยังไม่ได้เพิ่ม ${TI.similar.length} ชื่อ</b> ชื่อคล้ายครูในระบบ ถ้าเป็นคนเดิม แก้ชื่อในไฟล์ให้ตรง ถ้าเป็นคนใหม่ กด “เพิ่มครู”<ul class="notes small">${TI.similar.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    <div class="toolbar"><button class="btn ghost" data-ti-done="1">ปิด</button></div></div>`;
  box.onclick = e => { if (e.target.closest('[data-ti-done]')) { TI = null; box.innerHTML = ''; } };
}

/* ================= changes the owner asked for, run once ================= */
// They run in the page because a public artifact's data can only be changed from its own page. Only the owner's
// account runs them, once each; what each one did is kept in settings/migrations and shown in a banner.
const OWNER_ID = 'u_bpfeEipJW_VSpbGKONHc9g';
const MIG = { started: false, results: [], error: '' };
// One-time changes the owner asked for go here as { id, run, text }; each runs once and is recorded in settings/migrations.
// Done so far (2 Dec 2026): 2026-12-02-years (years as in the November timetable), 2026-12-02-paid-oct-nov (October and
// November bills paid in full). Both have run; their code was removed afterwards.
const MIGRATIONS = [];
async function runMigrations() {
  if (MIG.started || S.mode !== 'db' || !DB || !ME.ready || !isOwnerAccount()) return;
  MIG.started = true;
  try {
    const ref = DB.doc('settings/migrations'), snap = await ref.get(), done = { ...((snap.exists && snap.data().done) || {}) };
    for (const m of MIGRATIONS) {
      if (done[m.id]) continue;
      const r = await m.run();
      done[m.id] = { at: new Date().toISOString(), by: ME.id, result: JSON.parse(JSON.stringify(r)), text: m.text(r) };
      await ref.set({ done });
      MIG.results.push(m.text(r));
    }
  } catch (e) { MIG.error = writeErrorText(e); }
  scheduleRender();
}
const migBanner = () => MIG.results.length || MIG.error ? `<div class="banner"><b>${MIG.error ? 'ทำรายการที่ขอไว้ไม่สำเร็จ: ' + esc(MIG.error) : 'ทำรายการที่ขอไว้แล้ว'}</b>${MIG.results.length ? `<ul class="notes small">${MIG.results.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}<button class="btn ghost sm" data-act="mig-close">ปิด</button></div>` : '';
