/* ================= icons ================= */
const I = {
  upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>',
  clip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5l-8.6 8.6a5 5 0 0 1-7.1-7.1l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9"/></svg>',
  dash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V10M10 19V5M16 19v-6M22 19H2"/></svg>',
  bill: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2h9l5 5v15l-3-2-3 2-3-2-3 2-2-2V2z"/><path d="M9 9h6M9 13h6M9 17h3"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2"/></svg>',
  cash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9v.01M18 15v.01"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  dl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/></svg>',
};

/* ================= shell ================= */
function shell() {
  document.body.insertAdjacentHTML('afterbegin', `
  <div class="app">
    <aside class="side">
      <div class="brand"><div class="brand-mark" id="brand-mark">M</div><div><b id="brand-name">Morpheus Academy</b><span>ระบบรายรับค่าเรียน</span></div></div>
      <nav class="nav" aria-label="เมนูหลัก">
        <a href="#dashboard" data-r="dashboard">${I.dash}ภาพรวมรายรับ</a>
        <a href="#invoices" data-r="invoices">${I.bill}บิลรายเดือน<span class="count" id="cnt-inv" hidden></span></a>
        <a href="#classes" data-r="classes">${I.cal}คลาส &amp; เครดิต<span class="count" id="cnt-cls" hidden></span></a>
        <a href="#payments" data-r="payments">${I.cash}รับเงิน</a>
        <a href="#master" data-r="master">${I.gear}ข้อมูลหลัก</a>
      </nav>
      <div class="side-foot"><div id="conn"></div><div id="stamp"></div><div id="acct"></div></div>
    </aside>
    <main id="main"></main>
  </div>
  <div class="made-by" aria-hidden="true">Created by NWL</div>
  <div id="modal-root"></div><div class="tip" id="tip"></div><div id="render-stage" aria-hidden="true"></div>`);
}
function staleClasses() {
  const t = todayISO(), out = [];
  for (const inv of S.invoices) for (const sec of inv.sections || []) for (const c of sec.classes || []) if (c.status === 'scheduled' && c.date < t) out.push({ inv, sec, c });
  return out;
}
let lastRoute = ''; // the page drawn last; a redraw of the same page keeps its scroll
function render() {
  invalidate();
  syncDraftRates();
  runMigrations();
  const r = route();
  $$('.nav a').forEach(a => a.classList.toggle('on', a.dataset.r === r));
  const pend = S.invoices.filter(i => ['sent', 'overdue', 'partial', 'draft'].includes(payState(i))).length;
  const c1 = $('#cnt-inv'); c1.hidden = !pend; c1.textContent = pend;
  const st = staleClasses().length; const c2 = $('#cnt-cls'); c2.hidden = !st; c2.textContent = st;
  $('#brand-name').textContent = S.settings.schoolName || 'Morpheus Academy';
  $('#brand-mark').textContent = (S.settings.schoolName || 'M').trim().charAt(0).toUpperCase();
  const conn = { connecting: ['', 'กำลังเชื่อมต่อ…'], db: ['ok', 'บันทึกออนไลน์อัตโนมัติ'], slow: ['warn', 'เชื่อมต่อช้า'], local: ['warn', 'โหมดทดลอง (ไม่บันทึก)'], error: ['bad', 'เชื่อมต่อไม่สำเร็จ'] }[S.mode];
  $('#conn').innerHTML = `<span class="dot ${conn[0]}"></span>${conn[1]}`;
  $('#stamp').textContent = `${S.students.length} นักเรียน · ${S.courses.length} วิชา`;
  $('#acct').innerHTML = acctHTML();
  const fk = focusKey(document.activeElement), ae = document.activeElement, sel = fk && 'selectionStart' in ae ? [ae.selectionStart, ae.selectionEnd] : null;
  const draw = () => { $('#main').innerHTML = banners() + (VIEWS[r] || VIEWS.dashboard)(); AFTER[r] && AFTER[r](); };
  if (r === lastRoute) keepScroll($('#main'), draw); else draw(); // another page starts at its top
  lastRoute = r;
  if (fk) { const el = $(fk); if (el && el !== document.activeElement) { el.focus({ preventScroll: true }); try { if (sel) el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* number inputs have no caret */ } } }
}
// a CSS selector that finds the same field again after #main is redrawn
function focusKey(el) {
  if (!el || !el.closest || !el.closest('#main') || !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return '';
  if (el.id) return '#' + CSS.escape(el.id);
  const tr = el.closest('tr[data-qid]'); if (tr && el.dataset.pq) return `tr[data-qid="${CSS.escape(tr.dataset.qid)}"] [data-pq="${el.dataset.pq}"]`;
  return '';
}
function banners() {
  const out = [];
  if (S.mode === 'connecting') out.push('<div class="banner info">กำลังโหลดข้อมูล…</div>');
  if (S.mode === 'slow') out.push('<div class="banner">ยังเชื่อมต่อฐานข้อมูลไม่ได้ ตัวเลขที่เห็นอาจยังไม่ล่าสุด ระบบจะลองต่อให้เอง</div>');
  if (S.mode === 'error') out.push('<div class="banner">เชื่อมต่อฐานข้อมูลไม่สำเร็จ ลองเปิดหน้านี้ใหม่อีกครั้ง</div>');
  if (S.mode === 'local') out.push('<div class="banner">โหมดทดลอง: หน้านี้ยังไม่ได้ต่อฐานข้อมูล ข้อมูลที่กรอกจะหายเมื่อปิดหน้า เปิดจากลิงก์ใน claude.ai (เข้าสู่ระบบ) เพื่อบันทึกถาวร</div>');
  if (!S.canWrite) out.push('<div class="banner">บัญชีนี้ดูได้อย่างเดียว ขอสิทธิ์ Contributor หรือ Editor จากเจ้าของหน้าเพื่อแก้ไข</div>');
  out.push(migBanner());
  const nq = ['db', 'local'].includes(S.mode) ? noQualCourses() : [];
  if (nq.length) out.push(`<div class="banner">มี ${nq.length} วิชาที่ยังไม่ได้เลือก Qualification จึงยังไม่มีราคาต่อชั่วโมง: ${nq.slice(0, 6).map(c => esc(`${studentById(c.studentId)?.name || c.studentId} ${c.subject}`)).join(', ')}${nq.length > 6 ? ' …' : ''} <a class="btn sm" href="#master" data-act="master-tab" data-v="students">เลือกที่หน้านักเรียน</a></div>`);
  if (['db', 'local'].includes(S.mode) && !S.invoices.length && !['master', 'invoices'].includes(route()))
    out.push(`<div class="card card-b" style="display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap"><div><h2>ยังไม่มีบิล</h2><div class="muted">ไปที่ บิลรายเดือน แล้วกด “สร้างบิลจากตารางเรียน” เลือกไฟล์ student-bills-YYYY-MM-summary.csv ของเดือนนั้น</div></div><div class="toolbar"><a class="btn" href="#invoices">ไปที่บิลรายเดือน</a></div></div>`);
  return out.join('');
}
function monthChips(act, sel, months, extraAll) {
  return `<div class="chips" role="group" aria-label="เลือกเดือน">${[...months].reverse().map(m => `<button class="chip ${sel === m ? 'on' : ''}" data-act="${act}" data-v="${m}">${esc(thMonthLong(m))}</button>`).join('')}${extraAll ? `<button class="chip ${sel === 'all' ? 'on' : ''}" data-act="${act}" data-v="all">ทั้งหมด</button>` : ''}</div>`;
}
function pickMonth(key, fallbackLatest = true) {
  const ms = invMonths(); let sel = S.ui[key];
  if (!sel || (sel !== 'all' && !ms.includes(sel) && sel !== nextBillingMonth())) sel = fallbackLatest && ms.length ? (ms.includes(todayISO().slice(0, 7)) ? todayISO().slice(0, 7) : ms[ms.length - 1]) : nextBillingMonth();
  if (ms.length) S.ui[key] = sel; // remember only once data has loaded
  return sel;
}

/* ================= charts ================= */
function niceStep(v) { const p = 10 ** Math.floor(Math.log10(v || 1)); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; }
function barPath(x, y, w, h, r = 4) { if (h <= 0) return ''; r = Math.min(r, h, w / 2); return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`; }
function monthBars(data) { // data: [{ym, a, b}] a=billed b=received
  const W = 640, H = 240, pl = 52, pr = 8, pt = 14, pb = 26;
  const vmax = Math.max(1, ...data.flatMap(d => [d.a, d.b])), step = niceStep(vmax / 4), max = step * Math.ceil(vmax / step);
  const y = v => pt + (H - pt - pb) * (1 - v / max), band = (W - pl - pr) / Math.max(1, data.length), bw = Math.min(28, band * 0.3);
  let g = '';
  for (let v = 0; v <= max + 1e-6; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text x="${pl - 8}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  data.forEach((d, i) => {
    const cx = pl + band * i + band / 2;
    g += `<path d="${barPath(cx - bw - 1, y(d.a), bw, y(0) - y(d.a))}" fill="var(--s1)"/><path d="${barPath(cx + 1, y(d.b), bw, y(0) - y(d.b))}" fill="var(--s3)"/>`;
    g += `<text x="${cx}" y="${H - 8}" text-anchor="middle">${esc(thMonth(d.ym))}</text>`;
    const tip = `<b>${esc(thMonthLong(d.ym))}</b><div><span>เรียกเก็บ</span><span>${baht(d.a)}</span></div><div><span>รับแล้ว</span><span>${baht(d.b)}</span></div><div><span>ค้างรับ</span><span>${baht(d.a - d.b)}</span></div>`;
    g += `<rect class="hit" x="${pl + band * i}" y="${pt}" width="${band}" height="${H - pt - pb}" data-tip="${esc(tip)}"/>`;
  });
  g += `<line class="base" x1="${pl}" x2="${W - pr}" y1="${y(0)}" y2="${y(0)}"/>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="ยอดเรียกเก็บและยอดรับรายเดือน">${g}</svg>`;
}
function bindTips() {
  const tip = $('#tip');
  $$('[data-tip]').forEach(el => {
    el.addEventListener('mousemove', e => { tip.innerHTML = el.dataset.tip; tip.style.display = 'block'; tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = (e.clientY + 14) + 'px'; });
    el.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
  });
}

/* ================= dashboard ================= */
function viewDashboard() {
  const months = invMonths(); const sel = pickMonth('month');
  // the month's bills as the bills page counts them: all of them, drafts too
  const inM = S.invoices.filter(i => i.month === sel);
  const billed = sum(inM, invTotal), recv = sum(inM, invPaid), hrs = sum(inM, invHours), tuition = sum(inM, invSub), ex = sum(inM, invExtras);
  const carried = sum(inM, invCarry), credIn = sum(inM, i => sum(i.sections || [], s => Math.max(0, +s.carry || 0))), owedIn = sum(inM, i => sum(i.sections || [], s => Math.max(0, -(+s.carry || 0))));
  const open = inM.filter(i => ['sent', 'overdue', 'partial'].includes(payState(i)));
  const drafts = S.invoices.filter(i => i.month === sel && i.status === 'draft');
  const unverified = inM.filter(i => (i.payments || []).length && !verified(i));
  const nodate = inM.filter(i => (i.payments || []).some(p => !p.date));
  const stale = staleClasses();
  const series = uniq(months.concat([sel])).sort().slice(-8).map(ym => { const l = S.invoices.filter(i => i.month === ym); return { ym, a: sum(l, invTotal), b: sum(l, invPaid) }; });
  // by teacher, and by the account each bill is payable to, in the bills page's money columns
  const items = inM.flatMap(inv => (inv.sections || []).map(sec => ({ inv, sec })));
  const tIds = uniq(items.map(x => x.sec.teacherId || '')), tOrder = teachersSorted().map(t => t.id).filter(id => tIds.includes(id)).concat(tIds.filter(id => !teacherById(id)));
  const accOf = inv => inv.payToAccountId || '_none', aIds = uniq(inM.map(accOf));
  const aOrder = S.accounts.map(a => a.id).filter(id => aIds.includes(id)).concat(aIds.filter(a => !accountById(a)));
  // money that landed in another account than the bill's
  const astray = inM.flatMap(inv => (inv.payments || []).filter(p => p.toAccountId && inv.payToAccountId && p.toAccountId !== inv.payToAccountId));
  // wallet balances
  const bal = S.courses.map(c => ({ c, b: balanceNow(c.id) })).filter(x => Math.abs(x.b) > 0.5);
  const credit = bal.filter(x => x.b > 0), debt = bal.filter(x => x.b < 0);
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  const follow = (label, n, amt, act, v) => `<tr><td>${act ? `<a href="#${act}" data-act="go-filter" data-r="${act}" data-v="${v || ''}">${label}</a>` : label}</td><td class="n">${n}</td><td class="n">${amt == null ? '' : baht(amt)}</td></tr>`;
  return `
  <div class="page-head"><div><h1>ภาพรวมรายรับ</h1><p>บิลค่าเรียนเดือน${esc(thMonthLong(sel))} (เก็บล่วงหน้าก่อนเรียน)</p></div>${monthChips('dash-month', sel, uniq(months.concat([nextBillingMonth()])).sort())}</div>
  <div class="kpis">
    <div class="card kpi"><div class="k">ค่าเรียน</div><div class="v">${baht(tuition)}</div><div class="s">${inM.length} บิล · ${fmt(hrs)} ชม. ที่จอง</div></div>
    <div class="card kpi"><div class="k">ยอดยกมา</div><div class="v">${carryFmt(carried - ex)}</div><div class="s">${[credIn > 0.5 ? `เครดิต −${fmt(Math.round(credIn))}` : '', owedIn > 0.5 ? `ค้าง +${fmt(Math.round(owedIn))}` : '', ex ? `ปรับยอด ${signed(Math.round(ex))}` : ''].filter(Boolean).join(' · ') || 'ไม่มียอดยกมา'}</div></div>
    <div class="card kpi hl"><div class="k">ยอดชำระ</div><div class="v">${baht(billed)}</div><div class="s">${drafts.length ? `ร่าง ${drafts.length} ใบ · ` : ''}ส่งแล้ว ${inM.length - drafts.length} ใบ</div></div>
    <div class="card kpi"><div class="k">รับแล้ว</div><div class="v">${baht(recv)}</div><div class="s">${pct(recv, billed)}% · ค้างรับ <span class="${billed - recv > 0.5 ? 'neg' : ''}">${baht(billed - recv)}</span></div></div>
  </div>
  <p class="muted small dash-note">ตัวเลขเดียวกับแถวรวมในหน้าบิลรายเดือน (นับทุกบิลของเดือน รวมบิลร่าง)</p>
  <div class="row c2">
    <div class="card"><div class="card-h"><h2>ยอดชำระ vs รับแล้ว รายเดือน</h2><div class="legend"><span><i style="background:var(--s1)"></i>ยอดชำระ</span><span><i style="background:var(--s3)"></i>รับแล้ว</span></div></div><div class="card-b">${monthBars(series)}</div></div>
    <div class="card"><div class="card-h"><h2>ต้องติดตาม</h2></div><div class="card-b tbl-wrap"><table class="t"><thead><tr><th>รายการ</th><th class="n">จำนวน</th><th class="n">ยอดเงิน</th></tr></thead><tbody>
      ${follow('บิลยังไม่ชำระ / จ่ายไม่ครบ', open.length, sum(open, i => invTotal(i) - invPaid(i)), 'invoices', 'open')}
      ${follow('บิลร่าง ยังไม่ส่ง', drafts.length, sum(drafts, invTotal), 'invoices', 'draft')}
      ${follow('โอนแล้ว รอเช็คยอด', unverified.length, sum(unverified, invPaid), 'payments', 'unverified')}
      ${follow('รับเงินแล้วแต่ไม่มีวันที่โอน', nodate.length, sum(nodate, invPaid), 'payments', 'nodate')}
      ${follow('คลาสที่ผ่านไปแล้ว ยังไม่อัปเดตสถานะ', stale.length, null, 'classes', 'todo')}
    </tbody></table></div></div>
  </div>
  <div class="card"><div class="card-h"><h2>แยกตามครู</h2><span class="muted small">${esc(thMonthLong(sel))} · คอลัมน์เดียวกับหน้าบิลรายเดือน</span></div><div class="card-b tbl-wrap">
    ${items.length ? `<table class="t money"><thead>${MONEY_HEAD('ครู')}</thead><tbody>
    ${tOrder.map(id => moneyRow(`<b>${esc(tName(id) || 'ไม่ระบุครู')}</b>`, moneyAgg(items.filter(x => (x.sec.teacherId || '') === id)))).join('')}
    ${ex ? moneyExRow(ex) : ''}
    </tbody><tfoot>${moneyFoot(inM)}</tfoot></table>` : '<div class="empty">ยังไม่มีบิลในเดือนนี้</div>'}</div></div>
  <div class="card"><div class="card-h"><h2>แยกตามบัญชีรับเงินและครู</h2><span class="muted small">ตามบัญชี Payable to ของแต่ละบิล</span></div><div class="card-b tbl-wrap">
    ${items.length ? `<table class="t money"><thead>${MONEY_HEAD('บัญชี / ครู')}</thead><tbody>
    ${aOrder.map(a => { const bills = inM.filter(i => accOf(i) === a), its = items.filter(x => accOf(x.inv) === a), aex = sum(bills, invExtras), acc = accountById(a);
      return `<tr class="grp acc">${moneyCells(`<b>${a === '_none' ? 'ไม่ระบุบัญชี' : esc(accShort(acc))}</b>${acc?.accountName ? `<span class="muted small"> · ${esc(acc.accountName)}</span>` : ''}<span class="muted small"> · ${bills.length} บิล</span>`, moneyAgg(its), aex, sum(bills, invTotal), sum(bills, invPaid))}</tr>
        ${uniq(its.map(x => x.sec.teacherId || '')).sort((p, q) => tOrder.indexOf(p) - tOrder.indexOf(q)).map(t => moneyRow(`<span class="sub-in">${esc(tName(t) || 'ไม่ระบุครู')}</span>`, moneyAgg(its.filter(x => (x.sec.teacherId || '') === t)))).join('')}
        ${aex ? moneyExRow(aex, true) : ''}`; }).join('')}
    </tbody><tfoot>${moneyFoot(inM)}</tfoot></table>
    ${astray.length ? `<p class="muted small" style="margin-top:8px">เงิน ${baht(sum(astray, p => +p.amount || 0))} (${astray.length} รายการ) โอนเข้าบัญชีอื่นที่ไม่ใช่บัญชีในบิล · <a href="#payments">ดูหน้ารับเงิน</a></p>` : ''}` : '<div class="empty">ยังไม่มีบิลในเดือนนี้</div>'}</div></div>
  <div class="card"><div class="card-h"><h2>เครดิตและยอดค้างรายวิชา</h2><span class="muted small">ยอดคงเหลือล่าสุด จะถูกหักหรือบวกในบิลเดือนถัดไปอัตโนมัติ</span></div><div class="card-b tbl-wrap">
    ${bal.length ? `<table class="t"><thead><tr><th>นักเรียน</th><th>วิชา</th><th class="n">ชม.</th><th class="n">ยอดคงเหลือ</th></tr></thead><tbody>${bal.sort((a, b) => a.b - b.b).map(x => { const s = studentById(x.c.studentId); return `<tr><td class="who"><b>${esc(stuLabel(s))}</b><span>${esc(s?.year || '')}</span></td><td>${esc(x.c.subject)} · ${esc(tName(x.c.teacherId))}</td><td class="n">${fmt(x.b / (courseRate(x.c) || 1))}</td><td class="n ${x.b < 0 ? 'neg' : ''}"><b>${x.b > 0 ? 'เครดิต ' : 'ค้าง '}${baht(Math.abs(x.b))}</b></td></tr>`; }).join('')}</tbody></table>` : '<div class="empty">ไม่มีเครดิตหรือยอดค้าง ทุกวิชาเรียนตามที่จองไว้</div>'}
  </div></div>`;
}

// the bills page's money columns (subject · hours, tuition, carried, to pay, received), summed for the overview
const carryFmt = c => Math.abs(c) < 0.5 ? '<span class="muted">–</span>' : `<span class="${c > 0 ? 'good-t' : 'neg'}">${c > 0 ? '−' : '+'}${fmt(Math.round(Math.abs(c)))}</span>`; // c > 0: credit
const MONEY_HEAD = first => `<tr><th>${first}</th><th>วิชา · ชม.</th><th class="n">ค่าเรียน</th><th class="n">ยอดยกมา</th><th class="n">ยอดชำระ</th><th class="n">รับแล้ว</th></tr>`;
function moneyAgg(items) { // items: [{ inv, sec }] — one bill subject each
  const g = { hours: {}, students: new Set(), sub: 0, carry: 0, due: 0, recv: 0 };
  for (const { inv, sec } of items) {
    g.hours[sec.subject] = (g.hours[sec.subject] || 0) + (+sec.plannedHours || 0); g.students.add(inv.studentId);
    g.sub += secSub(sec); g.carry += +sec.carry || 0; g.due += secSub(sec) - (+sec.carry || 0); g.recv += secShare(inv, sec).paidShare;
  }
  return g;
}
const subjTags = h => Object.entries(h).sort((a, b) => b[1] - a[1]).map(([s, n]) => `<span class="tag">${esc(s)} ${fmt(n)}ชม.</span>`).join('');
// a heading row (an account) shows its bills' totals, adjustments included; a teacher row shows its subjects' money
const moneyCells = (who, g, ex = 0, total, paid) => `<td>${who}</td><td>${subjTags(g.hours)}</td><td class="n">${fmt(Math.round(g.sub))}</td><td class="n">${carryFmt(g.carry - ex)}</td><td class="n"><b>${fmt(Math.round(total ?? g.due))}</b></td><td class="n">${fmt(Math.round(paid ?? g.recv))}</td>`;
const moneyRow = (who, g) => `<tr><td class="who">${who}<span>${g.students.size} นักเรียน</span></td>${moneyCells('', g).replace(/^<td><\/td>/, '')}</tr>`;
const moneyExRow = (ex, sub) => `<tr><td colspan="3">${sub ? '<span class="sub-in">' : ''}<span class="muted">ปรับยอด (ส่วนลด ฯลฯ)</span>${sub ? '</span>' : ''}</td><td class="n">${carryFmt(-ex)}</td><td class="n">${signed(Math.round(ex))}</td><td></td></tr>`;
const moneyFoot = bills => `<tr><td>รวม ${bills.length} บิล</td><td>${fmt(sum(bills, invHours))} ชม.</td><td class="n">${fmt(sum(bills, invSub))}</td><td class="n">${carryFmt(sum(bills, i => invCarry(i) - invExtras(i)))}</td><td class="n">${fmt(sum(bills, invTotal))}</td><td class="n">${fmt(sum(bills, invPaid))}</td></tr>`;

/* ================= invoices (monthly bills) ================= */
// the steps of a month: check the bill, send it, receive the money, send the receipt
function invInStep(i, step) {
  const st = payState(i);
  switch (step) {
    case 'all': return true;
    case 'unreviewed': return !allReviewed(i) && !readyMark(i);
    case 'ready': return !!readyMark(i) && i.status === 'draft';
    case 'draft': return i.status === 'draft';
    case 'open': return ['sent', 'overdue', 'partial'].includes(st);
    case 'noreceipt': return st === 'paid' && !i.receiptSent;
    default: return st === step;
  }
}
// the level dropdown: 'all', a board ('UK', 'US', 'UNI') or one level ('UK:13', 'US:12')
const invLevel = i => stuLevel(studentById(i.studentId));
const levelOk = (i, f = S.ui.invLevel || 'all') => { if (f === 'all') return true; const l = invLevel(i); return l.k === f || l.board === f; };
function invFiltered(month) {
  const u = S.ui, q = u.invQ.trim().toLowerCase();
  return S.invoices.filter(i => i.month === month).filter(i => {
    if (!levelOk(i)) return false;
    if (!invInStep(i, u.invStatus)) return false;
    if (q) { const s = studentById(i.studentId); if (!`${s?.name} ${s?.family} ${i.number} ${i.receiptNo || ''} ${s?.parentName}`.toLowerCase().includes(q)) return false; }
    return true;
  }).map(i => ({ i, l: invLevel(i), n: stuLabel(studentById(i.studentId)).toLowerCase() }))
    .sort((a, b) => a.l.rank - b.l.rank || a.n.localeCompare(b.n) || String(a.i.number).localeCompare(String(b.i.number))).map(x => x.i);
}
// the level dropdown: the levels that have bills this month, in the page's order, with how many
function levelPick(all) {
  const f = S.ui.invLevel || 'all', ls = new Map();
  for (const i of all) { const l = invLevel(i), x = ls.get(l.k) || { ...l, n: 0 }; x.n++; ls.set(l.k, x); }
  const lv = [...ls.values()].sort((a, b) => a.rank - b.rank), o = (v, t, n) => opt(v, `${t} (${n})`, v === f);
  const groups = ['UNI', 'UK', 'US', ''].map(b => {
    const xs = lv.filter(l => l.board === b); if (!xs.length) return '';
    if (b === 'UNI' || !b) return xs.map(l => o(l.k, l.label, l.n)).join('');
    return `<optgroup label="${b}">${o(b, `${b} ทุกชั้น`, sum(xs, l => l.n))}${xs.map(l => o(l.k, `${b} · ${l.short}`, l.n)).join('')}</optgroup>`;
  }).join('');
  const lost = f !== 'all' && !lv.some(l => l.k === f || l.board === f) ? opt(f, `${f.replace('UK:', 'UK · Year ').replace('US:', 'US · Grade ').replace('UNI', 'University')} (0)`, true) : '';
  return `<label class="lvl-pick">ระดับชั้น<select class="input" id="inv-level" aria-label="ระดับชั้น">${o('all', 'ทุกระดับชั้น', all.length)}${groups}${lost}</select></label>`;
}
function viewInvoices() {
  const sel = pickMonth('month');
  const all = S.invoices.filter(i => i.month === sel);
  const cnt = st => all.filter(i => levelOk(i) && invInStep(i, st)).length; // within the level picked
  const chip = (v, l) => `<button class="chip ${S.ui.invStatus === v ? 'on' : ''}" data-act="inv-status" data-v="${v}">${l}<b>${cnt(v)}</b></button>`;
  const missing = S.courses.filter(c => c.active !== false && !all.some(i => (i.sections || []).some(s => s.courseId === c.id)));
  const stale = staleDrafts(sel);
  if (INV_SEL_MONTH !== sel) { INV_SEL.clear(); INV_SEL_MONTH = sel; }
  return `
  <div class="page-head"><div><h1>บิลค่าเรียนรายเดือน</h1><p>ผู้ปกครองจ่ายค่าเรียนล่วงหน้าของเดือนถัดไป เครดิตจากคลาสที่ยกเลิกในเดือนก่อนจะถูกหักเป็นส่วนลดให้อัตโนมัติ</p></div>
    <div class="toolbar"><label class="btn primary ${S.canWrite ? '' : 'disabled'}" title="ไฟล์สรุป student-bills-YYYY-MM-summary.csv: สร้างบิลตามชั่วโมงที่จอง · ไฟล์รายคลาส student-bills-YYYY-MM-lines.csv: วันที่เรียนของเดือนนั้น (แสดงในบิลเดือนถัดไป)">${I.upload}สร้างบิลจากตารางเรียน<input type="file" id="bl-file" accept=".csv,.tsv,.txt,.xlsx,.xls,text/csv" hidden ${S.canWrite ? '' : 'disabled'}></label><button class="btn" data-act="inv-new" data-v="${sel}">${I.plus}บิลใหม่</button>${wipeBtnHTML()}</div></div>
  <div id="bl-box">${blHTML()}</div>
  ${monthChips('dash-month', sel, uniq(invMonths().concat([nextBillingMonth()])).sort())}
  <div class="card card-b" style="display:flex;flex-direction:column;gap:10px">
    <div class="chips">${chip('all', 'ทั้งหมด')}${chip('unreviewed', 'ยังไม่ตรวจ')}${chip('ready', 'พร้อมส่ง')}${chip('draft', 'ยังไม่ส่งบิล')}${chip('open', 'รอรับเงิน')}${chip('overdue', 'เกินกำหนด')}${chip('noreceipt', 'ยังไม่ส่งใบเสร็จ')}${chip('paid', 'รับเงินแล้ว')}</div>
    <div class="toolbar"><label class="search">${I.search}<input class="input" id="inv-q" type="search" placeholder="ค้นหาชื่อ / เลขที่บิล" value="${esc(S.ui.invQ)}" aria-label="ค้นหา"></label>${levelPick(all)}</div>
  </div>
  ${stale.length ? `<div class="banner toolbar" style="justify-content:space-between"><span>ยอดยกมาในบิลร่าง <b>${stale.length}</b> ใบ ไม่ตรงกับยอดล่าสุด (ชั่วโมงหรือการชำระของเดือนก่อนเปลี่ยนไป เช่น หลังนำเข้าตารางเรียน)</span><button class="btn primary sm" data-act="carry-refresh-all" data-v="${sel}">อัปเดตยอดยกมาทั้งหมด</button></div>` : ''}
  <div class="card"><div id="inv-bulk">${invBulkHTML(sel)}</div><div class="tbl-wrap" id="inv-table">${invTable(sel)}</div></div>`;
}
function invTable(month) {
  const list = invFiltered(month);
  if (!list.length && S.invoices.some(i => i.month === month)) return '<div class="empty">ไม่มีบิลที่ตรงกับตัวกรอง (ระดับชั้น / ขั้นตอน / คำค้น)</div>';
  if (!list.length) return `<div class="empty">ยังไม่มีบิลเดือน${esc(thMonthLong(month))} กด “สร้างบิลทั้งเดือน” เพื่อสร้างร่างให้ทุกวิชาที่เรียนอยู่</div>`;
  return `<table class="t"><thead><tr><th class="sel"><input type="checkbox" id="inv-sel-all" aria-label="เลือกทั้งหมด" title="เลือกทั้งหมด"></th><th>เลขที่</th><th class="stu">นักเรียน</th><th>วิชา · ชม.</th><th class="n">ค่าเรียน</th><th class="n">ยอดยกมา</th><th class="n">ยอดชำระ</th><th class="n">รับแล้ว</th><th>สถานะ</th><th class="tick rv">ตรวจบิล<div class="rv-h">${reviewers().map(r => `<span>${esc(r.name)}</span>`).join('')}</div></th><th class="tick">พร้อมส่ง<div class="rv-h"><span>Admin</span></div></th><th class="tick">ส่งบิล</th><th class="tick">รับเงิน</th><th class="tick">ส่งใบเสร็จ</th><th></th></tr></thead><tbody>
  ${list.map((i, n) => { const s = studentById(i.studentId), st = payState(i), L = invLines(i), lv = invLevel(i);
    const grp = n && invLevel(list[n - 1]).k === lv.k ? '' : levelRow(lv, list.filter(x => invLevel(x).k === lv.k));
    return `${grp}<tr class="${INV_SEL.has(i.id) ? 'picked' : ''}">
    <td class="sel"><input type="checkbox" class="inv-sel" data-id="${esc(i.id)}" ${INV_SEL.has(i.id) ? 'checked' : ''} aria-label="เลือก ${esc(i.number)}"></td>
    <td class="inv-no"><button class="linkbtn doc-link" data-act="doc-invoice" data-id="${esc(i.id)}" title="เปิดใบแจ้งหนี้ ตรวจ / ดาวน์โหลด / พิมพ์"><b>${esc(i.number)}</b></button>${i.receiptNo && (i.payments || []).length ? `<div><button class="linkbtn doc-link small" data-act="doc-receipt" data-id="${esc(i.id)}" title="เปิดใบเสร็จรับเงิน">${esc(i.receiptNo)}</button></div>` : i.receiptNo ? `<div class="muted small">${esc(i.receiptNo)}</div>` : ''}</td>
    <td class="who stu"><b>${esc(stuLabel(s))}</b><span>${esc(s?.year || '')}</span>${slipLinks(i, st)}</td>
    <td>${L('subj')}</td><td class="n">${L('sub')}</td><td class="n">${L('carry')}</td><td class="n">${L('due')}</td>
    <td class="n">${invPaid(i) ? fmt(invPaid(i)) : '<span class="muted">–</span>'}</td>
    <td>${statePill(st)}${['sent', 'overdue'].includes(st) && i.dueDate ? `<div class="muted small">ครบ ${thDate(i.dueDate)}</div>` : ''}</td>
    ${tickCells(i, st)}
    <td class="n" style="white-space:nowrap">${st !== 'paid' && st !== 'draft' && invPaid(i) > 0.005 ? `<button class="btn ghost sm" data-act="pay-new" data-id="${esc(i.id)}" title="บันทึกเงินที่รับเพิ่ม (จ่ายบางส่วน)">รับเงิน</button>` : ''}<button class="btn ghost sm" data-act="inv-edit" data-id="${esc(i.id)}">แก้ไข</button>${S.canWrite ? `<button class="btn ghost sm del-btn" data-act="inv-del-row" data-id="${esc(i.id)}" title="ลบบิล ${esc(i.number)}" aria-label="ลบบิล ${esc(i.number)}">ลบ</button>` : ''}</td></tr>`; }).join('')}
  </tbody><tfoot><tr><td colspan="3">${list.length} บิล</td><td>${fmt(sum(list, invHours))} ชม.</td><td class="n">${fmt(sum(list, invSub))}</td><td class="n">${fmt(sum(list, i => invExtras(i) - invCarry(i)))}</td><td class="n">${fmt(sum(list, invTotal))}</td><td class="n">${fmt(sum(list, invPaid))}</td><td></td><td class="tick rv"><div class="rv-box">${reviewers().map(r => `<span>${list.filter(i => reviewOf(i, r.k)).length}</span>`).join('')}</div></td><td class="tick">${list.filter(readyMark).length}</td><td class="tick">${list.filter(i => i.status !== 'draft').length}</td><td class="tick">${list.filter(i => payState(i) === 'paid' && i.status !== 'draft').length}</td><td class="tick">${list.filter(i => i.receiptSent).length}</td><td></td></tr></tfoot></table>`;
}
/* The money of a bill, one line per subject in each column (subject · tuition · carried · to pay), lined up across the
   row; then the bill's adjustments and the total when there is more than one line. Carried: − credit (green), + owed. */
function invLines(i) {
  const secs = i.sections || [], ex = Math.round(invExtras(i)), many = secs.length > 1;
  const carryTxt = carryFmt;
  const cell = {
    subj: s => `<span class="tag">${esc(s.subject)} ${fmt(s.plannedHours)}ชม.</span>`,
    sub: s => fmt(secSub(s)),
    carry: s => `${secCreditHours(s) ? `<small class="muted">เครดิต ${fmt(secCreditHours(s))} ชม.</small>` : ''}${carryTxt(Math.round(+s.carry || 0))}`,
    due: s => { const v = fmt(Math.round(secSub(s) - (+s.carry || 0))); return many || ex ? v : `<b>${v}</b>`; }, // one line: it is the bill's total
  };
  const exLine = { subj: '<span class="muted small">ปรับยอด</span>', sub: '', carry: carryTxt(-ex), due: signed(ex) };
  const total = { subj: `<span class="muted small">รวม ${fmt(invHours(i))} ชม.</span>`, sub: fmt(invSub(i)), carry: carryTxt(invCarry(i) - ex), due: `<b>${fmt(invTotal(i))}</b>` };
  return col => `<div class="sl-box">${secs.map(s => `<div class="sl">${cell[col](s)}</div>`).join('')}${ex ? `<div class="sl">${exLine[col]}</div>` : ''}${many || ex || !secs.length ? `<div class="sl tot">${total[col]}</div>` : ''}</div>`;
}
// a level's heading row in the bills table; its box selects that level's bills
function levelRow(l, bills) {
  const n = bills.filter(i => INV_SEL.has(i.id)).length;
  return `<tr class="grp"><td class="sel"><input type="checkbox" class="inv-grp" data-lv="${esc(l.k)}" ${n && n === bills.length ? 'checked' : ''} aria-label="เลือกบิล ${esc(l.label)} ทั้งหมด" title="เลือกบิล ${esc(l.label)} ทั้งหมด"></td>
    <td colspan="14"><span class="grp-l"><b>${esc(l.label)}</b><span class="muted small"> · ${bills.length} บิล · ยอดชำระ ${fmt(sum(bills, invTotal))}</span></span></td></tr>`;
}
// ตรวจบิล (one box per reviewer) · พร้อมส่ง (admin) · ส่งบิล · รับเงิน · ส่งใบเสร็จ: who ticked and when is kept on the bill
const tickWhen = x => x && x.at ? thDate(String(x.at).slice(0, 10)) : '';
function tickCells(i, st) {
  const dis = S.canWrite ? '' : 'disabled', paid = st === 'paid' && i.status !== 'draft', id = esc(i.id);
  const lastPay = (i.payments || []).slice(-1)[0];
  const cell = (key, on, when, title, off) => `<td class="tick"><label title="${esc(title)}"><input type="checkbox" data-tick="${key}" data-id="${id}" ${on ? 'checked' : ''} ${dis || off ? 'disabled' : ''}>${on && when ? `<span>${esc(when)}</span>` : ''}</label></td>`;
  const by = x => `${tickWhen(x)}${x.by ? ` · กดโดย ${personName(x.by)}` : ''}`;
  const rv = `<td class="tick rv"><div class="rv-box">${reviewers().map(r => { const x = reviewOf(i, r.k);
    return `<label title="${esc(x ? `${r.name} ตรวจแล้ว ${by(x)}` : `ติ๊กเมื่อ ${r.name} ตรวจใบแจ้งหนี้แล้วว่าถูกต้อง`)}"><input type="checkbox" data-tick="rv:${esc(r.k)}" data-id="${id}" ${x ? 'checked' : ''} ${dis} aria-label="${esc(r.name)} ตรวจบิล ${esc(i.number)}"></label>`; }).join('')}</div></td>`;
  const ready = readyMark(i), left = reviewers().filter(r => !reviewOf(i, r.k)).map(r => r.name);
  return rv + cell('ready', !!ready, tickWhen(ready), ready ? `Admin: พร้อมส่ง ${by(ready)}` : left.length ? `Admin ติ๊กเมื่อบิลพร้อมส่ง (${left.join(', ')} ยังไม่ได้ตรวจ)` : 'Admin ติ๊กเมื่อบิลพร้อมส่ง')
    + cell('sent', i.status !== 'draft', tickWhen(i.invoiceSent) || (i.status !== 'draft' ? '✓' : ''), i.status !== 'draft' ? 'ส่งใบแจ้งหนี้ให้ผู้ปกครองแล้ว' : 'ติ๊กเมื่อส่งใบแจ้งหนี้ให้ผู้ปกครองแล้ว')
    + cell('paid', paid, paid && lastPay && lastPay.date ? thDate(lastPay.date) : '', paid ? `รับเงินแล้ว ${baht(invPaid(i))}` : `ติ๊กเมื่อได้รับเงินครบ ${baht(invDue(i))}`)
    + cell('receipt', !!i.receiptSent, tickWhen(i.receiptSent), i.receiptSent ? 'ส่งใบเสร็จแล้ว' : paid ? 'ติ๊กเมื่อส่งใบเสร็จให้ผู้ปกครองแล้ว' : 'ส่งใบเสร็จได้เมื่อรับเงินแล้ว', !paid && !i.receiptSent);
}
// Under the student's name: open each stored slip, and upload a new one while something is still due
function slipLinks(inv, st) {
  const ids = (inv.payments || []).filter(p => p.slipId).map(p => p.slipId);
  const up = st !== 'paid' ? `<button type="button" class="slip-up" data-act="slip-up" data-id="${esc(inv.id)}" title="อัปโหลดสลิป ระบบอ่านยอดแล้วบันทึกชำระให้ถ้ายอดตรง">${I.upload}อัปโหลดสลิป</button>` : '';
  const view = ids.map((id, k) => `<button type="button" class="slip-up view" data-act="slip-view" data-v="${esc(id)}" title="ดูสลิป">${I.clip}สลิป${ids.length > 1 ? ' ' + (k + 1) : ''}</button>`).join('');
  return up || view ? `<div class="slip-links">${view}${up}</div>` : '';
}
// "ตรวจ": who pressed the check, by their claude.ai name; press again to take your own check back
function checkCell(inv) {
  const by = checkedBy(inv); wantPeople(by.map(c => c.id));
  const mine = !!ME.id && by.some(c => c.id === ME.id);
  const chip = c => { const p = PEOPLE[c.id] || {}, me = c.id === ME.id, when = c.at ? new Date(c.at).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : '';
    return `<${me ? `button type="button" data-act="chk-toggle" data-id="${esc(inv.id)}"` : 'span'} class="chk-by${me ? ' me' : ''}" title="เช็คโดย ${esc(personName(c.id))}${when ? ' · ' + esc(when) : ''}${me ? ' · คลิกเพื่อยกเลิกการเช็คของคุณ' : ''}">${p.avatarUrl ? `<img src="${esc(p.avatarUrl)}" alt="">` : '<i>✓</i>'}${esc(personName(c.id))}<small>${c.at ? esc(thDate(c.at.slice(0, 10))) : ''}</small></${me ? 'button' : 'span'}>`; };
  const legacy = !by.length && legacyChecks(inv).length ? `<span class="muted small" title="ติ๊กในชีตเดิมโดย ${legacyChecks(inv).map(k => k === 'admin' ? 'Admin' : esc(tName(k))).join(', ')}">✓ ชีตเดิม</span>` : '';
  const btn = mine ? '' : `<button type="button" class="btn sm chk-btn" data-act="chk-toggle" data-id="${esc(inv.id)}" ${ME.id ? 'title="เช็คว่าตรวจยอดแล้ว ระบบจะบันทึกชื่อคุณ"' : `disabled title="${ME.ready ? 'ต้องเข้าสู่ระบบ claude.ai ก่อนจึงจะเช็คได้' : 'กำลังตรวจสอบการเข้าสู่ระบบ'}"`}>${I.check || '✓'} เช็ค</button>`;
  return `<div class="chk-cell">${by.map(chip).join('')}${legacy}${btn}</div>`;
}
function afterInvoices() {
  const q = $('#inv-q'); if (q) q.addEventListener('input', e => { S.ui.invQ = e.target.value; $('#inv-table').innerHTML = invTable(S.ui.month); updateInvBulk(); });
  const f = $('#bl-file'); if (f) f.addEventListener('change', e => { const x = e.target.files[0]; e.target.value = ''; if (x) blStart(x); });
  const box = $('#main'); if (!box) return;
  if (!box.dataset.invSel) box.dataset.invSel = '1', box.addEventListener('change', e => { // #main stays; bind once
    if (route() !== 'invoices') return;
    const t = e.target;
    if (t.matches('[data-tick]')) return void setTick(t.dataset.id, t.dataset.tick, t.checked);
    if (t.matches('#inv-level')) { S.ui.invLevel = t.value; return render(); }
    if (t.matches('.inv-sel')) { t.checked ? INV_SEL.add(t.dataset.id) : INV_SEL.delete(t.dataset.id); t.closest('tr').classList.toggle('picked', t.checked); }
    else if (t.matches('.inv-grp')) { // one level's bills
      for (const i of invFiltered(S.ui.month)) if (invLevel(i).k === t.dataset.lv) t.checked ? INV_SEL.add(i.id) : INV_SEL.delete(i.id);
      $$('.inv-sel').forEach(c => { c.checked = INV_SEL.has(c.dataset.id); c.closest('tr').classList.toggle('picked', c.checked); });
    }
    else if (t.matches('#inv-sel-all, #inv-sel-all2')) {
      for (const i of invFiltered(S.ui.month)) t.checked ? INV_SEL.add(i.id) : INV_SEL.delete(i.id);
      $$('.inv-sel').forEach(c => { c.checked = INV_SEL.has(c.dataset.id); c.closest('tr').classList.toggle('picked', c.checked); });
    } else return;
    updateInvBulk();
  });
  updateInvBulk();
}

/* ---------- monthly bills: select (all) and mark paid ---------- */
const INV_SEL = new Set(); let INV_SEL_MONTH = '';
const invSelected = month => S.invoices.filter(i => i.month === month && INV_SEL.has(i.id));
function invBulkHTML(month) {
  const shown = invFiltered(month), n = shown.filter(i => INV_SEL.has(i.id)).length;
  const allBox = `<label class="check"><input type="checkbox" id="inv-sel-all2" ${shown.length && n === shown.length ? 'checked' : ''} ${shown.length ? '' : 'disabled'}> เลือกทั้งหมด${shown.length ? ` (${shown.length} ใบที่แสดง)` : ''}</label>`;
  const sel = invSelected(month);
  if (!sel.length) return `<div class="bulk-bar idle">${allBox}<span class="muted small">เลือกบิลแล้วกด ตรวจบิล / พร้อมส่ง / ส่งบิล / รับเงิน / ส่งใบเสร็จ ได้ทีเดียวหลายใบ</span></div>`;
  const due = sel.filter(i => invDue(i) > 0.005);
  return `<div class="bulk-bar">${allBox}<span>เลือก <b>${sel.length}</b> ใบ${due.length ? ` · ยังค้าง ${due.length} ใบ รวม <b>${baht(sum(due, invDue))}</b>` : ' · จ่ายครบทุกใบแล้ว'}</span>
    <div class="r">${[...reviewers().map(r => [`rv:${r.k}`, `${r.name} ตรวจแล้ว`, sel.filter(i => !reviewOf(i, r.k)).length]), ['ready', 'พร้อมส่ง', sel.filter(i => !readyMark(i)).length], ['sent', 'ส่งบิลแล้ว', sel.filter(i => i.status === 'draft').length], ['receipt', 'ส่งใบเสร็จแล้ว', sel.filter(i => payState(i) === 'paid' && i.status !== 'draft' && !i.receiptSent).length]]
      .filter(x => x[2]).map(([k, l, n]) => `<button class="btn sm" data-act="tick-sel" data-v="${k}">${I.check}${l} (${n})</button>`).join('')}${due.length ? `<button class="btn primary sm" data-act="inv-paid-sel" data-v="${esc(month)}">${I.check}รับเงินแล้ว (${due.length} ใบ)</button>` : ''}${S.canWrite ? `<button class="btn danger sm" data-act="inv-del-sel">ลบ ${sel.length} ใบ</button>` : ''}<button class="btn ghost sm" data-act="inv-sel-clear">ล้างที่เลือก</button></div></div>`;
}
function updateInvBulk() {
  const m = S.ui.month, b = $('#inv-bulk'); if (b) b.innerHTML = invBulkHTML(m);
  const all = $('#inv-sel-all'); if (!all) return;
  const ids = invFiltered(m).map(i => i.id), n = ids.filter(id => INV_SEL.has(id)).length;
  all.checked = ids.length > 0 && n === ids.length; all.indeterminate = n > 0 && n < ids.length;
  $$('.inv-grp').forEach(g => { const xs = invFiltered(m).filter(i => invLevel(i).k === g.dataset.lv), k = xs.filter(i => INV_SEL.has(i.id)).length; g.checked = xs.length > 0 && k === xs.length; g.indeterminate = k > 0 && k < xs.length; });
}

/* ================= classes & credits ================= */
function viewClasses() {
  const sel = pickMonth('month');
  const tf = S.ui.clsTeacher, f = S.ui.clsFilter, t = todayISO();
  const rows = [];
  for (const inv of S.invoices.filter(i => i.month === sel)) (inv.sections || []).forEach((sec, si) => {
    if (tf !== 'all' && sec.teacherId !== tf) return;
    (sec.classes || []).forEach((c, ci) => rows.push({ inv, sec, si, c, ci }));
  });
  const shown = rows.filter(r => f === 'all' || (f === 'todo' ? r.c.status === 'scheduled' && r.c.date < t : f === 'cancel' ? ['cancelled', 'late_cancel', 'tutor_cancel'].includes(r.c.status) : true))
    .sort((a, b) => a.c.date.localeCompare(b.c.date) || (a.c.start || '').localeCompare(b.c.start || ''));
  const secs = S.invoices.filter(i => i.month === sel && i.status !== 'draft').flatMap(inv => (inv.sections || []).map(sec => ({ inv, sec }))).filter(x => tf === 'all' || x.sec.teacherId === tf);
  const nodates = secs.filter(x => !(x.sec.classes || []).length);
  const todo = rows.filter(r => r.c.status === 'scheduled' && r.c.date < t).length;
  return `
  <div class="page-head"><div><h1>คลาสและเครดิต</h1><p>อัปเดตสถานะคลาสระหว่างเดือน ระบบจะคิดเครดิตคงเหลือแล้วยกไปหักในบิลเดือนถัดไปให้เอง</p></div>
    <button class="btn primary" data-act="cls-add" data-v="${sel}">${I.plus}เพิ่มคลาส</button></div>
  ${monthChips('dash-month', sel, invMonths())}
  <div class="card card-b toolbar">
    <div class="chips">${[['todo', `ต้องอัปเดต (${todo})`], ['all', 'ทุกคลาส'], ['cancel', 'ยกเลิก']].map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="cls-filter" data-v="${k}">${l}</button>`).join('')}</div>
    <select class="input" id="cls-teacher" style="width:auto" aria-label="ครู"><option value="all">ครูทุกคน</option>${teachersSorted().map(x => `<option value="${esc(x.id)}" ${tf === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
  </div>
  <div class="card"><div class="card-h"><h2>ตารางคลาส ${esc(thMonthLong(sel))}</h2><span class="muted small">${rows.length} คลาสที่มีวันเวลา · ${nodates.length} วิชาจองเป็นจำนวนชั่วโมง ยังไม่ลงวัน</span></div><div class="card-b tbl-wrap">
    ${shown.length ? `<table class="t"><thead><tr><th>วันที่</th><th>เวลา</th><th>นักเรียน</th><th>วิชา</th><th class="n">ชม.</th><th>สถานะ</th><th>หมายเหตุ</th><th></th></tr></thead><tbody>
    ${shown.map(r => { const s = studentById(r.inv.studentId), late = r.c.status === 'scheduled' && r.c.date < t; return `<tr${late ? ' class="row-warn"' : ''}><td>${esc(thDate(r.c.date))}</td><td>${esc(r.c.start || '')}${r.c.end ? '–' + esc(r.c.end) : ''}</td><td class="who"><b>${esc(stuLabel(s))}</b><span>${esc(s?.year || '')}</span></td><td>${esc(secLabel(r.sec))}</td><td class="n">${fmt(r.c.hours)}</td>
      <td><select class="input sm st-${r.c.status}" data-cls="${esc(r.inv.id)}|${r.si}|${r.ci}" aria-label="สถานะ">${Object.entries(CLASS_STATUS).map(([k, v]) => `<option value="${k}" ${k === r.c.status ? 'selected' : ''}>${v.th}</option>`).join('')}</select></td>
      <td class="small">${esc(r.c.note || '')}</td><td class="n"><button class="btn ghost sm" data-act="cls-edit" data-v="${esc(r.inv.id)}|${r.si}|${r.ci}">แก้ไข</button></td></tr>`; }).join('')}
    </tbody></table>` : `<div class="empty">${f === 'todo' ? 'ไม่มีคลาสที่ค้างอัปเดต' : 'ยังไม่มีคลาสที่ลงวันเวลาไว้ในเดือนนี้'}</div>`}
  </div></div>
  <div class="card"><div class="card-h"><h2>สรุปเครดิตรายวิชา ${esc(thMonthLong(sel))}</h2><span class="muted small">ยอดยกมา + ค่าเรียนที่จ่าย − คลาสที่คิดเงิน = ยอดยกไปเดือนถัดไป</span></div><div class="card-b tbl-wrap">
    ${secs.length ? `<table class="t"><thead><tr><th>นักเรียน</th><th>วิชา</th><th class="n">ชม.ที่จอง</th><th class="n">ชม.ที่คิดเงิน</th><th class="n">ยกมา</th><th class="n">จ่ายเดือนนี้</th><th class="n">คิดเงิน</th><th class="n">ยกไป</th></tr></thead><tbody>
    ${secs.sort((a, b) => (studentById(a.inv.studentId)?.name || '').localeCompare(studentById(b.inv.studentId)?.name || '')).map(({ inv, sec }) => { const L = ledgerRow(sec.courseId, sel) || {}; const s = studentById(inv.studentId); return `<tr><td class="who"><b>${esc(stuLabel(s))}</b><span>${esc(s?.year || '')}</span></td><td>${esc(secLabel(sec))}</td><td class="n">${fmt(sec.plannedHours)}</td><td class="n">${fmt(chargedHours(sec))}</td><td class="n">${fmt((L.opening || 0) + (L.adj || 0))}</td><td class="n">${fmt(L.paid)}</td><td class="n">${fmt(L.charged)}</td><td class="n ${L.closing < 0 ? 'neg' : L.closing > 0 ? 'good-t' : ''}"><b>${fmt(L.closing)}</b></td></tr>`; }).join('')}
    </tbody></table>` : '<div class="empty">ยังไม่มีบิลที่ส่งแล้วในเดือนนี้</div>'}
  </div></div>`;
}
function afterClasses() {
  const t = $('#cls-teacher'); if (t) t.addEventListener('change', e => { S.ui.clsTeacher = e.target.value; render(); });
  $$('[data-cls]').forEach(el => el.addEventListener('change', async e => {
    const [iid, si, ci] = el.dataset.cls.split('|'); const inv = S.invoices.find(i => i.id === iid); if (!inv) return;
    const d = JSON.parse(JSON.stringify(inv)); d.sections[+si].classes[+ci].status = e.target.value;
    el.disabled = true;
    try { await store.set('invoices', iid, clean(d)); toast('อัปเดตสถานะแล้ว เครดิตคำนวณใหม่ให้อัตโนมัติ'); } catch (err) { el.disabled = false; }
  }));
  bindTips();
}

/* ================= payments ledger ================= */
function viewPayments() {
  const sel = pickMonth('month');
  const f = S.ui.payFilter || 'all';
  const rows = [];
  for (const inv of S.invoices.filter(i => i.month === sel)) (inv.payments || []).forEach((p, pi) => rows.push({ inv, p, pi }));
  const shown = rows.filter(r => f === 'all' || (f === 'unverified' ? !verified(r.inv) : f === 'nodate' ? !r.p.date : true))
    .sort((a, b) => (a.p.date || '9').localeCompare(b.p.date || '9') || (a.p.time || '').localeCompare(b.p.time || ''));
  const tIds = teachersSorted().map(t => t.id);
  const byAcc = {}; rows.forEach(r => { const a = r.p.toAccountId || '_none'; byAcc[a] = (byAcc[a] || 0) + (+r.p.amount || 0); });
  return `
  <div class="page-head"><div><h1>รับเงินค่าเรียน</h1><p>สมุดรับเงินของบิลเดือน${esc(thMonthLong(sel))} แทนชีต Invoice MP เดิม</p></div>
    <div class="toolbar"><button class="btn" data-act="export-xlsx" data-v="${sel}">${I.dl}ส่งออก Excel</button></div></div>
  ${monthChips('dash-month', sel, invMonths())}
  <div class="kpis">${Object.entries(byAcc).map(([a, v]) => `<div class="card kpi"><div class="k">${esc(a === '_none' ? 'ไม่ระบุบัญชี' : accShort(accountById(a)))}</div><div class="v">${baht(v)}</div><div class="s">${esc(accountById(a)?.accountName || '')}</div></div>`).join('')}</div>
  <div class="card"><div class="card-h"><h2>รายการโอน ${rows.length} รายการ</h2><div class="chips">${[['all', 'ทั้งหมด'], ['unverified', 'รอตรวจยอด'], ['nodate', 'ไม่มีวันที่']].map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="pay-filter" data-v="${k}">${l}</button>`).join('')}</div></div><div class="card-b tbl-wrap">
    ${shown.length ? `<table class="t"><thead><tr><th>วันที่</th><th>เวลา</th><th class="stu">นักเรียน</th><th>บิล</th><th>ใบเสร็จ</th>${tIds.map(t => `<th class="n">${esc(tName(t).replace(/^Kru\s*/, ''))}</th>`).join('')}<th class="n">ยอดโอน</th><th>โอนจาก</th><th>เข้าบัญชี</th><th>ตรวจเช็ค · วันเวลาที่รับเงิน</th></tr></thead><tbody>
    ${shown.map(({ inv, p, pi }) => { const s = studentById(inv.studentId), share = invPaid(inv) ? (+p.amount || 0) / invPaid(inv) : 0; return `<tr><td>${p.date ? esc(thDate(p.date)) : '<span class="neg small">ไม่มีวันที่</span>'}</td><td>${esc(p.time || '')}</td><td class="who stu"><b>${esc(stuLabel(s))}</b><span>${esc(s?.year || '')}</span></td><td><button class="btn ghost sm" data-act="doc-invoice" data-id="${esc(inv.id)}" title="เปิดใบแจ้งหนี้">${esc(inv.number)}</button></td>
      <td>${inv.receiptNo ? `<button class="btn ghost sm" data-act="doc-receipt" data-id="${esc(inv.id)}" title="เปิดใบเสร็จ">${esc(inv.receiptNo)}</button>` : '<span class="muted small" title="ออกเลขใบเสร็จเมื่อติ๊กรับเงินหรือบันทึกการชำระ">ยังไม่ออก</span>'}</td>
      ${tIds.map(t => { const v = sum((inv.sections || []).filter(x => x.teacherId === t), x => secShare(inv, x).paidShare) * share; return `<td class="n">${v ? fmt(v) : '<span class="muted">–</span>'}</td>`; }).join('')}
      <td class="n" style="white-space:nowrap"><b>${fmt(p.amount)}</b>${p.slipId ? ` <button type="button" class="slip-up view" data-act="slip-view" data-v="${esc(p.slipId)}" title="ดูสลิป">${I.clip}</button>` : ''}</td><td>${fromPick(inv, p, pi)}</td><td>${esc(accShort(accountById(p.toAccountId)))}</td><td><div class="recv-cell">${recvPick(inv, p, pi)}${checkCell(inv)}</div></td></tr>`; }).join('')}
    </tbody><tfoot><tr><td colspan="5">รวม</td>${tIds.map(t => `<td class="n">${fmt(sum(shown, ({ inv, p }) => sum((inv.sections || []).filter(x => x.teacherId === t), x => secShare(inv, x).paidShare) * (invPaid(inv) ? (+p.amount || 0) / invPaid(inv) : 0)))}</td>`).join('')}<td class="n">${fmt(sum(shown, r => r.p.amount))}</td><td colspan="3"></td></tr></tfoot></table>` : '<div class="empty">ยังไม่มีรายการรับเงินในเดือนนี้</div>'}
  </div></div>`;
}

// the bank and account a payment came from, typed or picked on the payments page
function fromPick(inv, p, pi) {
  const k = `${esc(inv.id)}|${pi}`, dis = S.canWrite ? '' : 'disabled';
  return `<div class="from-pick"><select class="input sm" data-recv="bank" data-pay="${k}" ${dis} aria-label="โอนจากธนาคาร">${bankOpts(p.fromBank)}</select>
    <input class="input sm" data-recv="acct" data-pay="${k}" value="${esc(p.fromAccount || '')}" placeholder="ชื่อ / เลขบัญชีผู้โอน" ${dis} aria-label="โอนจากบัญชี" autocomplete="off"></div>`;
}
// the date and time the money came in, set by the admin when checking the payment (the receipt's dates follow it)
function recvPick(inv, p, pi) {
  const [h, m] = String(p.time || '').split(':'), k = `${esc(inv.id)}|${pi}`, dis = S.canWrite ? '' : 'disabled';
  const sel = (part, n, cur, label) => `<select class="input sm" data-recv="${part}" data-pay="${k}" ${dis} aria-label="${label}"><option value="">--</option>${Array.from({ length: n }, (_, x) => opt(pad(x), pad(x), pad(x) === cur)).join('')}</select>`;
  return `<div class="recv-dt${p.date && p.time ? '' : ' todo'}" title="วันที่และเวลาที่รับเงินจริง (ใบเสร็จใช้วันที่นี้)"><input class="input sm" type="date" data-recv="date" data-pay="${k}" value="${esc(p.date || '')}" ${dis} aria-label="วันที่รับเงิน">
    <span class="hm">${sel('h', 24, h, 'ชั่วโมงที่รับเงิน')}<b>:</b>${sel('m', 60, m, 'นาทีที่รับเงิน')}</span></div>`;
}
function afterPayments() {
  $('#main').onchange = async e => { // property, not a listener: render() calls this every time
    const t = e.target; if (!t.dataset.recv) return;
    if (!S.canWrite) return toast('บัญชีนี้ดูได้อย่างเดียว');
    const [id, pi] = t.dataset.pay.split('|'), inv = S.invoices.find(i => i.id === id); if (!inv || !inv.payments?.[+pi]) return;
    const d = JSON.parse(JSON.stringify(inv)), p = d.payments[+pi]; let said;
    if (t.dataset.recv === 'bank') { p.fromBank = t.value; said = `โอนจาก ${BANK_TH[t.value] || t.value || '–'}`; }
    else if (t.dataset.recv === 'acct') { p.fromAccount = t.value.trim(); if (!p.fromAccount) delete p.fromAccount; said = `บัญชีผู้โอน ${p.fromAccount || '–'}`; }
    else {
      const row = t.closest('.recv-dt'), v = x => row.querySelector(`[data-recv="${x}"]`).value, h = v('h'), m = v('m');
      p.date = v('date') || null;
      p.time = h ? `${h}:${m || '00'}` : '';
      if (h && !m) row.querySelector('[data-recv="m"]').value = '00';
      p.recvSet = { at: new Date().toISOString(), by: ME.id || null };
      said = `วันเวลารับเงิน ${p.date ? thDate(p.date) : '–'}${p.time ? ' ' + p.time : ''}`;
    }
    try { await saveWithRetry('invoices', id, clean(d)); toast(`บันทึก${said} · ${inv.number}`); } catch (err) { render(); }
  };
  bindTips();
}

/* ================= master data ================= */
function viewMaster() {
  const tab = S.ui.masterTab;
  const tabs = [['school', 'ข้อมูลโรงเรียน'], ['students', 'นักเรียน & วิชาที่เรียน'], ['teachers', 'ครู'], ['accounts', 'บัญชีรับเงิน'], ['pricing', 'ราคาค่าเรียน'], ['import', 'นำเข้าข้อมูล'], ...moveTabs()];
  if (!MASTER[tab] || !tabs.some(t => t[0] === tab)) S.ui.masterTab = 'school';
  return `<div class="page-head"><div><h1>ข้อมูลหลัก</h1><p>ข้อมูลที่ใช้ออกบิลและคำนวณยอดอัตโนมัติ</p></div></div>
  <div class="seg" role="tablist">${tabs.map(([k, l]) => `<button role="tab" class="${S.ui.masterTab === k ? 'on' : ''}" data-act="master-tab" data-v="${k}">${l}</button>`).join('')}</div>${MASTER[S.ui.masterTab]()}`;
}
const MASTER = {
  school() {
    const dv = k => FD.school && k in FD.school.values ? FD.school.values[k] : null;
    const s = { ...S.settings, subjects: (S.settings.subjects || []).join(', '), reviewers: reviewers().map(r => r.name).join(', ') }; SCHOOL_KEYS.forEach(k => { if (dv(k) !== null) s[k] = dv(k); });
    const f = (k, l, extra = '') => `<label class="f">${l}<input class="input" id="set-${k}" value="${esc(s[k] ?? '')}" ${extra}></label>`;
    return `<div id="school-bar">${schoolBarHTML()}</div><div class="card card-b" id="school-form" style="display:flex;flex-direction:column;gap:14px">
      <div class="grid3">${f('schoolName', 'ชื่อโรงเรียน (หัวบิล)')}${f('phone', 'Call')}${f('lineId', 'Line')}</div>
      <label class="f">ที่อยู่ (ถ้ามี)<textarea class="input" id="set-address" rows="2">${esc(s.address || '')}</textarea></label>
      <div class="grid4">${f('invoicePrefix', 'คำนำหน้าเลขบิล')}${f('receiptPrefix', 'คำนำหน้าเลขใบเสร็จ')}${f('issueDay', 'วันที่ออกบิล (วันที่ของเดือน)', 'type="number" min="1" max="28"')}${f('dueDay', 'วันครบกำหนดชำระ', 'type="number" min="1" max="28"')}</div>
      <div class="grid2"><label class="f">บัญชีรับเงินกลาง (ใช้เมื่อบิลมีหลายครู)<select class="input" id="set-defaultAccountId"><option value="">–</option>${S.accounts.map(a => `<option value="${esc(a.id)}" ${s.defaultAccountId === a.id ? 'selected' : ''}>${esc(accLabel(a))}</option>`).join('')}</select></label>
      <label class="f">วิชาที่เปิดสอน (คั่นด้วยจุลภาค)<input class="input" id="set-subjects" value="${esc(s.subjects || '')}"></label></div>
      <div class="grid2"><label class="f">ผู้ตรวจบิล (ช่องติ๊ก “ตรวจบิล” ในหน้าบิลรายเดือน คั่นด้วยจุลภาค)<input class="input" id="set-reviewers" value="${esc(s.reviewers || '')}" placeholder="Mo, Oil"></label></div>
      <div><button class="btn primary" data-act="save-school">บันทึก</button></div></div>`;
  },
  students() {
    return `<div class="card"><div class="card-h"><h2>นักเรียน ${S.students.length} คน</h2><div class="toolbar"><label class="search">${I.search}<input class="input" id="stu-q" type="search" placeholder="ค้นหา" value="${esc(S.ui.stuQ)}" aria-label="ค้นหานักเรียน"></label><label class="btn sm" title="ไฟล์ตารางเรียน student-bills-….csv หรือไฟล์รายชื่อ (Student, Year, School, Parent, Phone, Subject, Tutor)">${I.upload}นำเข้าจากไฟล์<input type="file" id="stu-file" accept=".csv,.tsv,.txt,.xlsx,.xls,text/csv,text/plain,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></label><button class="btn primary sm" data-act="student-edit">${I.plus}เพิ่มนักเรียน</button></div></div>
      <div class="card-b" id="stu-import" style="padding-bottom:0"></div>
      <div class="card-b tbl-wrap" id="stu-table">${studentTable()}</div></div>`;
  },
  teachers() {
    return `<div class="card"><div class="card-h"><h2>ครูผู้สอน</h2><div class="toolbar"><label class="btn sm" title="ไฟล์รายชื่อครู (Tutor / Teacher / ครู หรือ Name, Subject, Account) หรือไฟล์ตารางเรียน student-bills-….csv ครูที่ยังไม่มีในระบบจะถูกเพิ่มให้ทันที">${I.upload}นำเข้าจากไฟล์<input type="file" id="tch-file" accept=".csv,.tsv,.txt,.xlsx,.xls,text/csv,text/plain,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></label><button class="btn primary sm" data-act="teacher-edit">${I.plus}เพิ่มครู</button></div></div><div class="card-b" id="tch-import" style="padding-bottom:0"></div><div class="card-b tbl-wrap">
      <table class="t"><thead><tr><th>ชื่อ</th><th>วิชา</th><th>บัญชีรับเงิน (บิลวิชาเดียว)</th><th class="n">นักเรียน</th><th></th></tr></thead><tbody>
      ${teachersSorted().map(t => `<tr><td><b>${esc(t.name)}</b></td><td>${esc(t.subject || '')}</td><td>${esc(accLabel(accountById(t.accountId)))}</td><td class="n">${S.courses.filter(c => c.teacherId === t.id && c.active !== false).length}</td><td class="n"><button class="btn ghost sm" data-act="teacher-edit" data-id="${esc(t.id)}">แก้ไข</button></td></tr>`).join('')}
      </tbody></table></div></div>`;
  },
  accounts() {
    return `<div class="card"><div class="card-h"><h2>บัญชีรับเงินค่าเรียน</h2><button class="btn primary sm" data-act="account-edit">${I.plus}เพิ่มบัญชี</button></div><div class="card-b tbl-wrap">
      <table class="t"><thead><tr><th>ธนาคาร</th><th>เลขบัญชี</th><th>ชื่อบัญชี (Payable to)</th><th></th></tr></thead><tbody>
      ${S.accounts.map(a => `<tr><td><b>${esc(BANK_LABEL[a.bank] || a.bank)}</b></td><td>${esc(a.accountNo)}</td><td>${esc(a.accountName)}</td><td class="n"><button class="btn ghost sm" data-act="account-edit" data-id="${esc(a.id)}">แก้ไข</button></td></tr>`).join('')}
      </tbody></table></div></div>`;
  },
  pricing() {
    const p = pricing(), rows = FD.pricing && FD.pricing.rows;
    const used = {}; for (const c of S.courses) if (c.active !== false && !fileRate(c)) { const q = courseQualId(c); if (q) used[q] = (used[q] || 0) + 1; }
    const nq = noQualCourses().length, nf = S.courses.filter(c => c.active !== false && fileRate(c)).length;
    return `<div id="pricing-bar">${pricingBarHTML()}</div><div class="card card-b" style="display:flex;flex-direction:column;gap:6px"><div class="banner info" style="margin:0"><b>ราคาในบิลมาจากไฟล์ตารางเรียน</b> (คอลัมน์ Price per hour) ทุกครั้งที่สร้างบิลจากไฟล์ ราคาของวิชานั้นเปลี่ยนตามไฟล์ล่าสุดเอง${nf ? ` · ตอนนี้ ${nf} วิชาใช้ราคาจากไฟล์` : ''} · ตารางด้านล่างใช้เฉพาะวิชาที่ยังไม่เคยมีราคาในไฟล์ (และบอกระดับ LEVEL ในใบแจ้งหนี้)</div><div class="muted">ชั้นปีในตารางใช้เลือก Qualification ให้อัตโนมัติ (เขียนเป็นช่วงได้ เช่น Yr1-Yr8)</div>
      <div class="muted small">แก้ราคาแล้วกดบันทึก: วิชาที่ใช้ Qualification นั้นและบิลร่างทุกใบเปลี่ยนตามทันที บิลที่ส่งไปแล้วไม่เปลี่ยน · ย้ายชั้นปีไป Qualification อื่น: วิชาที่ระบบเลือกให้ตามชั้นปีย้ายตามด้วย${nq ? ` · <span class="warn-t">มี ${nq} วิชาที่ยังไม่ได้เลือก Qualification</span>` : ''}</div></div>
      <div id="pricing-form" style="display:flex;flex-direction:column;gap:14px">${Object.entries(BOARDS).map(([b, label]) => `<div class="card"><div class="card-h"><h2>${esc(label)}</h2><button class="btn ghost sm" data-act="price-add" data-v="${b}">${I.plus}เพิ่ม Qualification</button></div><div class="card-b tbl-wrap">
        <table class="t"><thead><tr><th>Qualification</th><th>ชั้นปีที่เลือกให้อัตโนมัติ</th><th class="n">บาท / ชม.</th><th class="n">วิชาที่ใช้</th><th></th></tr></thead>
        <tbody data-board="${b}">${(rows ? rows[b] || [] : p[b] || []).map(q => priceRow(b, q, used[q.id] || 0)).join('')}</tbody></table></div></div>`).join('')}
      <div class="toolbar"><button class="btn primary" data-act="save-pricing">บันทึกราคา</button><span class="muted small">${editedLine(S.settings)}</span></div>
      ${pricingHistoryHTML()}</div>`;
  },
  import() {
    const iss = S.importIssues, us = [...S.usage].sort((a, b) => (b.month || b.id).localeCompare(a.month || a.id));
    return `<div class="card card-b" style="display:flex;flex-direction:column;gap:12px">
      <h2>นำเข้าชั่วโมงเรียนจากตารางเรียน</h2>
      <div class="muted">เลือกไฟล์ที่ export จากระบบจัดตารางสอน (student-bills-ปี-เดือน-….csv หรือ .xlsx) แล้วระบบนำเข้าให้ทันที: จับคู่นักเรียนและวิชาเอง เพิ่มนักเรียน/วิชาใหม่ให้ และอัปเดตยอดยกมาในบิลร่างเดือนถัดไป แถวที่ระบบไม่แน่ใจ (ชื่อซ้ำหรือชื่อคล้ายคนเดิม) จะรอให้เลือกแล้วนำเข้าอีกครั้ง ใช้เฉพาะชั่วโมงจากไฟล์ ราคาและยอดจ่ายใช้จากระบบนี้ นำเข้าเดือนเดิมซ้ำได้ ข้อมูลใหม่จะแทนที่ของเดิม</div>
      <div class="toolbar"><input type="file" id="pl-file" accept=".csv,.tsv,.txt,.xlsx,.xls,text/csv,text/plain,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" class="input" style="max-width:380px" aria-label="เลือกไฟล์ตารางเรียน"></div>
      <div id="pl-preview"></div>
      ${us.length ? `<div><b>เดือนที่บันทึกแล้ว (${us.length})</b> <span class="muted small">แต่ละเดือนเก็บแยกกัน นำเข้าเดือนใหม่ไม่ลบเดือนอื่น · ไฟล์เดือนเดิมนำเข้าซ้ำ = แทนที่เดือนนั้น · ไฟล์เดียวมีหลายเดือนก็ได้</span></div><table class="t"><thead><tr><th>เดือน</th><th>ไฟล์</th><th>นำเข้าเมื่อ</th><th class="n">วิชา</th><th></th></tr></thead><tbody>${us.map(u => `<tr><td>${esc(thMonthLong(u.month || u.id))}</td><td class="small">${esc(u.file || '')}</td><td class="nw small">${u.importedAt ? esc(thDate(u.importedAt.slice(0, 10))) + ' ' + esc(u.importedAt.slice(11, 16)) : '–'}</td><td class="n">${Object.keys(u.rows || {}).length} <span class="muted small">· ${sum(Object.values(u.rows || {}), x => +x.classes || 0)} คลาส</span></td><td class="n"><button class="btn ghost sm" data-act="usage-del" data-v="${esc(u.month || u.id)}">ลบข้อมูลเดือนนี้</button></td></tr>`).join('')}</tbody></table>` : ''}
    </div>
    <div class="card card-b" style="display:flex;flex-direction:column;gap:12px">
      <h2>นำเข้าสมุดรับเงินจาก Excel</h2>
      <div class="muted">อ่านทุกชีตที่ชื่อขึ้นต้นด้วย “Invoice MP” แล้วตามด้วยชื่อเดือน (เช่น Invoice MP Dec) แต่ละแถวจะกลายเป็นบิลของเดือนนั้นพร้อมการรับเงิน นักเรียนหรือวิชาที่ยังไม่มีจะถูกสร้างให้ บิลที่มีอยู่แล้วจะถูกข้าม</div>
      <div class="toolbar"><input type="file" id="imp-file" accept=".xlsx" class="input" style="max-width:380px" aria-label="เลือกไฟล์ Excel"></div>
      <div id="imp-preview"></div></div>
      ${iss && iss.items && iss.items.length ? `<div class="card card-b"><h2>ข้อสังเกตจากไฟล์ที่นำเข้า</h2><p class="muted small">${esc(iss.source || '')}</p><ul class="notes small">${iss.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}`;
  },
};
function priceRow(board, q, n = 0) {
  return `<tr data-qid="${esc(q.id)}"><td><input class="input" data-pq="name" value="${esc(q.name)}" placeholder="เช่น IGCSE" aria-label="ชื่อ Qualification"></td>
    <td><input class="input" data-pq="years" value="${esc(q.yearsText ?? compactYears(q.years || []))}" placeholder="${board === 'US' ? 'G6-G7' : board === 'UK' ? 'Yr9-Yr11' : 'Uni'}" aria-label="ชั้นปี"></td>
    <td class="n" style="width:140px"><input class="input num" type="number" min="0" step="50" data-pq="price" value="${esc(q.priceText ?? (q.price || ''))}" aria-label="ราคาต่อชั่วโมง"></td>
    <td class="n">${n || '<span class="muted">–</span>'}</td>
    <td class="n">${n ? `<span class="muted small" title="ย้ายวิชาที่ใช้อยู่ไประดับอื่นก่อนจึงจะลบได้">ใช้อยู่</span>` : '<button class="btn ghost sm" data-act="price-del">ลบ</button>'}</td></tr>`;
}
function studentTable() {
  const q = (S.ui.stuQ || '').toLowerCase();
  const list = S.students.filter(s => !q || `${s.name} ${s.parentName} ${s.year} ${s.family} ${s.school}`.toLowerCase().includes(q)).sort((a, b) => yearNum(b.year) - yearNum(a.year) || a.name.localeCompare(b.name));
  if (!list.length) return '<div class="empty">ไม่พบนักเรียน</div>';
  return `<table class="t"><thead><tr><th>ชื่อ</th><th>ชั้นปี</th><th>Board / โรงเรียน</th><th>วิชาที่เรียน</th><th class="n">ยอดคงเหลือ</th><th></th></tr></thead><tbody>
  ${list.map(s => { const cs = coursesOf(s.id); const b = sum(cs, c => balanceNow(c.id)); return `<tr><td><b>${esc(stuLabel(s))}</b>${s.parentName ? `<div class="muted small">${esc(s.parentName)}</div>` : ''}</td><td>${esc(s.year)}</td><td class="small">${esc([BOARDS[stuBoard(s)], s.school].filter(Boolean).join(' · '))}</td>
    <td>${cs.map(c => `<span class="tag" ${c.active === false ? 'style="opacity:.5"' : ''}>${esc(c.subject)} · ${esc(tName(c.teacherId).replace(/^Kru\s*/, ''))}${fileRate(c) ? `${qualName(c) ? ' · ' + esc(qualName(c)) : ''} ${fmt(fileRate(c))} <span class="muted">(ไฟล์)</span>` : qualName(c) ? ' · ' + esc(qualName(c)) + ' ' + fmt(courseRate(c)) : ' · <span class="warn-t">ยังไม่เลือก Qualification</span>'}</span>`).join('')}</td>
    <td class="n ${b < 0 ? 'neg' : ''}">${Math.abs(b) > 0.5 ? fmt(b) : '<span class="muted">–</span>'}</td><td class="n"><button class="btn ghost sm" data-act="student-edit" data-id="${esc(s.id)}">แก้ไข</button></td></tr>`; }).join('')}
  </tbody></table>`;
}
function afterMaster() {
  const q = $('#stu-q'); if (q) q.addEventListener('input', e => { S.ui.stuQ = e.target.value; $('#stu-table').innerHTML = studentTable(); });
  const f = $('#imp-file'); if (f) f.addEventListener('change', e => e.target.files[0] && previewImport(e.target.files[0]));
  const pf = $('#pl-file'); if (pf) { pf.addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) previewPlanner(f); }); if (PL) renderPlanner(); } // cleared so the same file name can be picked again
  const sf = $('#stu-file'); if (sf) { sf.addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importStudents(f); }); if (SI) renderStudentImport(); }
  const tf = $('#tch-file'); if (tf) tf.addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importTeachers(f); });
  if (TI) renderTeacherImport();
  const pfm = $('#pricing-form'); if (pfm) pfm.addEventListener('input', pricingDraftUpdate);
  const sfm = $('#school-form'); if (sfm) { sfm.addEventListener('input', schoolDraftUpdate); sfm.addEventListener('change', schoolDraftUpdate); }
}

const VIEWS = { dashboard: viewDashboard, invoices: viewInvoices, classes: viewClasses, payments: viewPayments, master: viewMaster };
const AFTER = { dashboard: bindTips, invoices: afterInvoices, classes: afterClasses, payments: afterPayments, master: afterMaster };

/* --- page forms that keep what was typed until it is saved --- */
const pricingDraftStart = () => ({ base: JSON.stringify(pricing()), rows: null, ack: false, lowAck: '' });
const pricingRowsOf = p => Object.fromEntries(Object.keys(BOARDS).map(b => [b, (p[b] || []).map(q => ({ id: q.id, name: q.name, yearsText: compactYears(q.years || []), priceText: String(q.price ?? '') }))]));
function pricingDraftUpdate() {
  const fd = FD.pricing || (FD.pricing = pricingDraftStart());
  fd.rows = Object.fromEntries(Object.keys(BOARDS).map(b => [b, $$(`tbody[data-board="${b}"] tr[data-qid]`).map(tr => ({ id: tr.dataset.qid, name: $('[data-pq="name"]', tr).value, yearsText: $('[data-pq="years"]', tr).value, priceText: $('[data-pq="price"]', tr).value }))]));
  renderPricingBar();
}
function pricingBarHTML() {
  const fd = FD.pricing; if (!fd) return '';
  const moved = JSON.stringify(pricing()) !== fd.base && S.settings.editedBy !== ME.id;
  return `<div class="banner toolbar" style="justify-content:space-between"><span><b>ราคาที่แก้ยังไม่ได้บันทึก</b> ค่าที่พิมพ์ไว้ยังอยู่แม้หน้าโหลดข้อมูลใหม่ กด “บันทึกราคา” เพื่อใช้${moved ? ` · <span class="warn-t">ระหว่างนี้ ${esc(editedLine(S.settings))} บันทึกแล้วจะใช้ค่าของคุณแทน</span>` : ''}</span><span class="toolbar"><button class="btn primary sm" data-act="save-pricing">บันทึกราคา</button><button class="btn ghost sm" data-act="pricing-discard">ยกเลิกที่แก้</button></span></div>`;
}
// redraw a bar only when its content changes: replacing the buttons while the mouse is down on one (the field being
// left fires 'change' on mousedown) swallowed the click, so the first press of บันทึก did nothing
function setBar(el, html) { if (el && el._h !== html) { el._h = html; el.innerHTML = html; } }
const renderPricingBar = () => setBar($('#pricing-bar'), pricingBarHTML());
function pricingHistoryHTML() {
  const h = S.pricingHistory || []; if (!h.length) return '<p class="muted small">ประวัติการแก้ราคาจะแสดงที่นี่ (เก็บ 30 ครั้งล่าสุด: ใคร เมื่อไร ราคาก่อนและหลัง)</p>';
  wantPeople(h.map(x => x.by));
  const sum = p => Object.keys(BOARDS).map(b => (p[b] || []).length ? `${b} ${(p[b] || []).map(q => fmt(q.price)).join(' / ')}` : '').filter(Boolean).join(' · ');
  return `<details class="card card-b"><summary><b>ประวัติการแก้ราคา</b> <span class="muted small">${h.length} ครั้ง</span></summary><table class="t"><thead><tr><th>เมื่อ</th><th>โดย</th><th>ก่อน</th><th>หลัง</th><th></th></tr></thead><tbody>${h.map((x, i) => `<tr><td class="nw small">${esc(whenText(x.at))}</td><td class="small">${esc(x.by ? personName(x.by) : '–')}</td><td class="small">${esc(sum(x.before || {}))}</td><td class="small"><b>${esc(sum(x.after || {}))}</b></td><td class="n nw"><button class="btn ghost sm" data-act="pricing-use" data-v="${i}" data-w="before">ใช้ราคาก่อนแก้</button></td></tr>`).join('')}</tbody></table></details>`;
}
function schoolBarHTML() {
  const fd = FD.school; if (!fd) return '';
  const moved = schoolPart(S.settings) !== fd.base && S.settings.editedBy !== ME.id;
  return `<div class="banner toolbar" style="justify-content:space-between"><span><b>ข้อมูลโรงเรียนที่แก้ยังไม่ได้บันทึก</b>${moved ? ` · <span class="warn-t">ระหว่างนี้ ${esc(editedLine(S.settings))}</span>` : ''}</span><span class="toolbar"><button class="btn primary sm" data-act="save-school">บันทึก</button><button class="btn ghost sm" data-act="school-discard">ยกเลิกที่แก้</button></span></div>`;
}
function schoolDraftUpdate(e) {
  const el = e.target; if (!el.id || !el.id.startsWith('set-')) return;
  const fd = FD.school || (FD.school = { base: schoolPart(S.settings), values: {}, ack: false });
  fd.values[el.id.slice(4)] = el.value;
  setBar($('#school-bar'), schoolBarHTML());
}
