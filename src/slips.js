/* ================= payment slips: upload, read the amount with Claude, mark paid when it matches =================
   The slip image is read in the browser (sample + images); the file is stored as an artifact asset only when a
   payment is saved, and the payment keeps the asset id in `slipId`. A clean match (amount = what is still due,
   receiving account is ours or unreadable, slip not used before) is recorded straight away and can be undone. */
let SLIP = null, ASSETS, SAMPLE;
async function capAssets() { if (ASSETS === undefined) { try { ASSETS = window.claude && window.claude.use ? await window.claude.use('assets') : null; } catch (e) { ASSETS = null; } } return ASSETS; }
async function capSample() { if (SAMPLE === undefined) { try { SAMPLE = window.claude && window.claude.use ? await window.claude.use('sample') : null; } catch (e) { SAMPLE = null; } } return SAMPLE; }
const slipSrc = id => '/_blob/' + id;
const invDue = inv => r2(Math.max(0, invTotal(inv) - invPaid(inv)));
const SLIP_BANKS = ['KBANK', 'SCB', 'BBL', 'KTB', 'TTB', 'KRUNGSRI', 'UOB', 'GSB', 'CIMB', 'LH', 'PromptPay', 'Other'];
const SLIP_PROMPT = `You are reading a Thai bank transfer slip (an e-slip from a mobile banking app, or a PromptPay transfer).
Reply with ONLY one JSON object, no other text:
{"isSlip": true, "amount": 1500.00, "date": "2026-11-20", "time": "14:32", "fromBank": "KBANK", "fromName": "...", "toBank": "TTB", "toAccount": "xxx-x-x5895-x", "toName": "...", "reference": "...", "confidence": "high"}
Rules:
- amount: the transferred amount in THB as a number (no fee, no balance).
- date: Gregorian YYYY-MM-DD. Thai slips often show Buddhist-era years (2569, or short "69"): subtract 543 (2569 -> 2026, "69" -> 2026). Thai months: ม.ค.=01 ก.พ.=02 มี.ค.=03 เม.ย.=04 พ.ค.=05 มิ.ย.=06 ก.ค.=07 ส.ค.=08 ก.ย.=09 ต.ค.=10 พ.ย.=11 ธ.ค.=12.
- time: 24-hour HH:MM.
- fromBank / toBank: one of ${SLIP_BANKS.join(', ')} (กสิกรไทย/K PLUS=KBANK, ไทยพาณิชย์/SCB EASY=SCB, กรุงเทพ/Bualuang=BBL, กรุงไทย/Krungthai NEXT=KTB, ทหารไทยธนชาต/ttb=TTB, กรุงศรี/KMA=KRUNGSRI, ออมสิน=GSB).
- toAccount: the receiving account number exactly as printed, keeping masks like x or *. toName: receiving account name as printed.
- reference: the transaction reference / เลขที่รายการ / รหัสอ้างอิง.
- confidence: "high", "medium" or "low" for how sure you are of the amount.
Use null for anything you cannot read. If the image is not a money transfer slip, reply {"isSlip": false}.`;

function normSlip(d) {
  d = d && typeof d === 'object' ? d : {};
  const amount = typeof d.amount === 'number' ? d.amount : parseFloat(String(d.amount ?? '').replace(/[^\d.]/g, ''));
  let date = '';
  const m = String(d.date || '').match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) { let y = +m[1]; if (y > 2400) y -= 543; else if (y >= 2050 && y <= 2099) y = 2500 + (y - 2000) - 543; date = `${y}-${pad(+m[2])}-${pad(+m[3])}`; }
  const t = String(d.time || '').match(/(\d{1,2})[:.](\d{2})/);
  const bank = b => { const x = String(b || '').toUpperCase().replace(/[^A-Z]/g, ''); return SLIP_BANKS.find(k => k.toUpperCase() === x) || (x ? 'Other' : ''); };
  return { isSlip: d.isSlip !== false, amount: isFinite(amount) && amount > 0 ? r2(amount) : 0, date, time: t ? `${pad(+t[1])}:${t[2]}` : '', fromBank: bank(d.fromBank), fromName: String(d.fromName || '').trim(), toBank: bank(d.toBank), toAccount: String(d.toAccount || '').trim(), toName: String(d.toName || '').trim(), reference: String(d.reference || '').trim(), confidence: ['high', 'medium', 'low'].includes(d.confidence) ? d.confidence : '' };
}
// Is the receiving account one of ours? Compare the digits that are not masked; fall back to the account name.
function slipAccount(d) {
  const dg = String(d.toAccount || '').replace(/[^\dxX*]/g, '');
  const runs = dg.split(/[xX*]+/).filter(r => r.length >= 3);
  if (runs.length) {
    const hit = S.accounts.find(a => { const ad = String(a.accountNo || '').replace(/\D/g, ''); return runs.every(r => ad.includes(r)); });
    return hit ? { id: hit.id, how: 'number' } : { id: '', how: 'mismatch' };
  }
  const nm = String(d.toName || '').toLowerCase().replace(/^(mr|mrs|ms|miss|นาย|นางสาว|นาง|น\.ส\.)\.?\s*/, '');
  const first = nm.split(/\s+/)[0];
  const hit = first && first.length >= 3 && S.accounts.find(a => String(a.accountName || '').toLowerCase().includes(first));
  return hit ? { id: hit.id, how: 'name' } : { id: '', how: 'unknown' };
}
function slipDuplicate(d, exceptSlip) {
  for (const inv of S.invoices) for (const p of inv.payments || []) {
    if (exceptSlip && p.slipId === exceptSlip) continue;
    if (d.reference && p.ref && p.ref === d.reference) return inv;
    if (p.slipId && d.date && p.date === d.date && d.time && p.time === d.time && Math.abs((+p.amount || 0) - d.amount) < 0.5) return inv;
  }
  return null;
}
// One transfer for brothers and sisters: the amount equals what this family still owes this month.
function slipFamily(inv, amount) {
  const s = studentById(inv.studentId); if (!s || !s.family || !(amount > 0)) return null;
  const sibs = S.students.filter(x => x.family === s.family).map(x => x.id);
  const invs = S.invoices.filter(i => i.month === inv.month && sibs.includes(i.studentId) && invDue(i) > 0.5);
  if (invs.length < 2 || !invs.some(i => i.id === inv.id)) return null;
  return Math.abs(sum(invs, invDue) - amount) <= 0.5 ? invs : null;
}
function slipVerdict() {
  const inv = S.invoices.find(i => i.id === SLIP.invId), d = SLIP.data || {};
  const due = invDue(inv), amt = +d.amount || 0, acc = SLIP.data ? slipAccount(d) : { id: '', how: 'unknown' };
  const dup = SLIP.data ? slipDuplicate(d, SLIP.savedSlip) : null, family = Math.abs(amt - due) > 0.5 ? slipFamily(inv, amt) : null;
  return { inv, due, amt, acc, dup, family, equal: amt > 0 && Math.abs(amt - due) <= 0.5, notSlip: SLIP.data && d.isSlip === false };
}

// --- flow ---
function pickSlip(invId) {
  const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/jpeg,image/png,image/webp,image/gif';
  f.onchange = () => f.files[0] && openSlip(invId, f.files[0]);
  f.click();
}
async function openSlip(invId, file) {
  const inv = S.invoices.find(i => i.id === invId); if (!inv) return;
  if (SLIP?.url) URL.revokeObjectURL(SLIP.url);
  SLIP = { invId, file, url: URL.createObjectURL(file), state: 'reading', data: null, note: '', saved: null, key: 'sl_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) };
  renderSlip();
  const sample = await capSample();
  let why = '';
  if (sample) {
    try {
      const lim = await sample.limits().catch(() => null);
      if (!lim || !lim.images) throw { code: 'images_unavailable' };
      SLIP.data = normSlip(await sample.json(SLIP_PROMPT, { images: [file], modelTier: 'default' }));
    } catch (e) { why = ({ not_granted: MP_CLOUD ? 'บัญชีนี้ใช้การอ่านสลิปไม่ได้ (ต้องเป็นผู้แก้ไข) หรือต้องเข้าสู่ระบบใหม่' : 'ไม่ได้อนุญาตให้ Claude อ่านรูป', unavailable: 'ระบบอ่านสลิปไม่ตอบ ลองใหม่สักครู่', images_unavailable: MP_CLOUD ? 'ยังไม่ได้ตั้งค่าการอ่านสลิป (ANTHROPIC_API_KEY ใน Vercel)' : 'หน้านี้ส่งรูปให้ Claude อ่านไม่ได้', image_rejected: 'รูปนี้อ่านไม่ได้ ลองไฟล์อื่น', rate_limited: 'ใช้งานถี่เกินไป ลองใหม่สักครู่', invalid_json: 'อ่านสลิปไม่ออก', refused: 'อ่านสลิปไม่ได้' })[e && e.code] || 'อ่านสลิปไม่สำเร็จ'; }
  } else why = 'อ่านสลิปอัตโนมัติไม่ได้ในหน้านี้';
  if (!SLIP || SLIP.file !== file) return; // closed or replaced meanwhile
  if (!SLIP.data) { SLIP.state = 'manual'; SLIP.note = why + ' · กรอกยอดจากสลิปเอง'; SLIP.data = normSlip({ amount: invDue(inv), date: todayISO() }); SLIP.guess = true; return renderSlip(); }
  const v = slipVerdict();
  if (!v.notSlip && v.equal && v.acc.how !== 'mismatch' && !v.dup) { SLIP.state = 'saving'; renderSlip(); await saveSlip([{ inv: v.inv, amount: v.amt }], v.acc.id, 'อ่านจากสลิป ยอดตรงกับใบแจ้งหนี้'); return; }
  SLIP.state = 'review'; renderSlip();
}
async function saveSlip(targets, accId, note) {
  const d = SLIP.data, file = SLIP.file;
  let slipId = null;
  const assets = await capAssets();
  if (assets) { try { slipId = (await assets.upload(file)).id; } catch (e) { toast('เก็บรูปสลิปไม่สำเร็จ บันทึกยอดไว้ก่อน'); } }
  const done = [], used = S.invoices.map(i => i.receiptNo);
  try {
    for (const { inv, amount } of targets) {
      const x = JSON.parse(JSON.stringify(inv)), newRc = !x.receiptNo;
      x.payments = (x.payments || []).concat([{ date: d.date || null, time: d.time || null, fromBank: d.fromBank || '', toAccountId: accId || x.payToAccountId || S.settings.defaultAccountId || '', amount: r2(amount), note: note + (targets.length > 1 ? ' · โอนรวมกับพี่น้อง' : ''), slipId, slipKey: SLIP.key, ref: d.reference || '', by: ME.id || null }]);
      if (newRc) { x.receiptNo = nextNo(S.settings.receiptPrefix || 'RC', x.month, used); used.push(x.receiptNo); }
      if (x.status === 'draft') x.status = 'sent';
      await saveWithRetry('invoices', inv.id, clean(x));
      done.push({ id: inv.id, newRc, receiptNo: x.receiptNo, number: x.number });
    }
  } catch (e) { toast('บันทึกไม่สำเร็จ ลองอีกครั้ง'); }
  if (!SLIP || SLIP.file !== file) return;
  SLIP.saved = { slipId, done, amount: sum(targets, t => t.amount) }; SLIP.savedSlip = slipId; SLIP.state = 'saved';
  renderSlip(); render();
}
async function undoSlip() {
  const sv = SLIP && SLIP.saved; if (!sv) return;
  for (const t of sv.done) {
    const inv = S.invoices.find(i => i.id === t.id); if (!inv) continue;
    const x = JSON.parse(JSON.stringify(inv));
    x.payments = (x.payments || []).filter(p => p.slipKey !== SLIP.key);
    if (t.newRc && !x.payments.length) delete x.receiptNo;
    await saveWithRetry('invoices', t.id, clean(x));
  }
  if (sv.slipId) { const a = await capAssets(); try { await a?.delete(sv.slipId); } catch (e) { /* the payment rows no longer point at it */ } }
  toast('ยกเลิกรายการจากสลิปนี้แล้ว'); closeSlip(); render();
}
function closeSlip() { if (SLIP?.url) URL.revokeObjectURL(SLIP.url); SLIP = null; closeModal(); }

// --- modal ---
function renderSlip() {
  if (!SLIP) return;
  const inv = S.invoices.find(i => i.id === SLIP.invId), s = studentById(inv.studentId), d = SLIP.data || {};
  const v = SLIP.data ? slipVerdict() : null, ro = ['saving', 'saved'].includes(SLIP.state);
  const field = (id, label, val, type = 'text', extra = '') => `<label class="f">${label}<input class="input${type === 'number' ? ' num' : ''}" id="${id}" type="${type}" value="${esc(val ?? '')}" ${ro ? 'disabled' : ''} ${extra}></label>`;
  let box = '';
  if (SLIP.state === 'reading') box = `<div class="slip-v wait"><b>กำลังอ่านสลิป…</b><span>ครั้งแรกจะมีหน้าต่างขออนุญาตให้ Claude อ่านรูป กดอนุญาตก่อนนะคะ</span></div>`;
  else if (SLIP.state === 'saving') box = `<div class="slip-v wait"><b>ยอดตรง กำลังบันทึกชำระ…</b></div>`;
  else if (SLIP.state === 'saved') {
    const sv = SLIP.saved;
    box = `<div class="slip-v ok"><b>✓ ชำระแล้ว ${baht(sv.amount)}</b><span>${sv.done.map(t => `${esc(t.number)} → ใบเสร็จ ${esc(t.receiptNo)}`).join('<br>')}</span>${sv.slipId ? '' : '<span class="small">เก็บรูปสลิปไม่ได้ (ต้องเป็นผู้แก้ไข artifact) แต่บันทึกยอดแล้ว</span>'}</div>`;
  } else if (v) {
    const diff = r2(v.amt - v.due), lines = [];
    if (SLIP.note) lines.push(`<div class="slip-v warn"><b>${esc(SLIP.note)}</b></div>`);
    if (v.notSlip) lines.push('<div class="slip-v bad"><b>รูปนี้ไม่ใช่สลิปโอนเงิน</b><span>เลือกรูปสลิปอีกครั้ง หรือกรอกยอดเองแล้วบันทึก</span></div>');
    if (v.dup) lines.push(`<div class="slip-v bad"><b>สลิปนี้เคยบันทึกแล้ว</b><span>อยู่ในบิล ${esc(v.dup.number)} (${esc(stuLabel(studentById(v.dup.studentId)))}) ตรวจก่อนบันทึกซ้ำ</span></div>`);
    if (v.acc.how === 'mismatch') lines.push(`<div class="slip-v bad"><b>บัญชีปลายทางไม่ตรงกับบัญชีของโรงเรียน</b><span>ในสลิป: ${esc(d.toAccount || '–')} ${esc(d.toName || '')}</span></div>`);
    if (!v.notSlip && !SLIP.guess) {
      if (v.equal) lines.push(`<div class="slip-v ok"><b>ยอดตรงกับใบแจ้งหนี้ ${baht(v.due)}</b>${v.dup || v.acc.how === 'mismatch' ? '<span>แต่มีเรื่องที่ต้องตรวจด้านบน</span>' : ''}</div>`);
      else if (v.family) lines.push(`<div class="slip-v ok"><b>ยอด ${baht(v.amt)} เท่ากับบิลของพี่น้องรวมกัน</b><span>${v.family.map(i => `${esc(stuLabel(studentById(i.studentId)))} ${baht(invDue(i))}`).join(' + ')}</span></div>`);
      else lines.push(`<div class="slip-v warn"><b>ยอดในสลิป ${baht(v.amt)} ไม่ตรงกับยอดที่ต้องชำระ ${baht(v.due)}</b><span>${diff < 0 ? `ขาดอีก ${baht(-diff)}` : `เกินมา ${baht(diff)}`}</span></div>`);
    }
    box = lines.join('');
  }
  const acts = SLIP.state === 'saved' ? `<button class="btn danger" id="slip-undo">ยกเลิกรายการนี้</button><div class="r"><button class="btn" id="slip-receipt">ดูใบเสร็จ</button><button class="btn primary" id="slip-close">เสร็จ</button></div>`
    : ['reading', 'saving'].includes(SLIP.state) ? `<span></span><div class="r"><button class="btn" id="slip-close">ยกเลิก</button></div>`
    : (() => { const amt = +d.amount || 0, family = v && v.family;
      return `<button class="btn" id="slip-other">เลือกรูปใหม่</button><div class="r"><button class="btn" id="slip-close">ยกเลิก</button>
        ${family ? `<button class="btn primary" id="slip-family">บันทึกให้พี่น้อง ${family.length} บิล</button>` : ''}
        <button class="btn ${family ? '' : 'primary'}" id="slip-save" ${amt > 0 ? '' : 'disabled'}>${v && v.equal ? 'บันทึกว่าชำระแล้ว' : amt > 0 && v && amt < v.due ? `บันทึกชำระบางส่วน ${baht(amt)}` : 'บันทึกการชำระ'}</button></div>`; })();
  openModal(`${modalHead(`สลิปโอนเงิน · ${esc(inv.number)}`, `${esc(stuLabel(s))} · ${esc(thMonthLong(inv.month))} · ต้องชำระ ${baht(invDue(inv))}`)}
  <div class="modal-b"><div class="slip-grid">
    <a class="slip-img" href="${esc(SLIP.url)}" target="_blank" rel="noopener"><img src="${esc(SLIP.url)}" alt="สลิปที่อัปโหลด"></a>
    <div class="slip-side">${box}
      ${SLIP.data ? `<div class="grid2">${field('slip-amt', 'ยอดโอน (บาท)', d.amount || '', 'number', 'step="0.01" min="0"')}${field('slip-date', 'วันที่โอน', d.date, 'date')}${field('slip-time', 'เวลา', d.time, 'text', 'placeholder="14:30"')}
        <label class="f">โอนจาก<select class="input" id="slip-from" ${ro ? 'disabled' : ''}><option value="">–</option>${uniq(BANKS.concat(d.fromBank ? [d.fromBank] : [])).map(b => opt(b, b, b === d.fromBank)).join('')}</select></label>
        <label class="f">เข้าบัญชี<select class="input" id="slip-to" ${ro ? 'disabled' : ''}>${S.accounts.map(a => opt(a.id, accShort(a), a.id === (SLIP.acc || (v && v.acc.id) || inv.payToAccountId))).join('')}</select></label>
        ${field('slip-ref', 'เลขที่รายการ', d.reference)}</div>
        ${d.fromName || d.toName ? `<div class="muted small">จาก ${esc(d.fromName || '–')} → ${esc(d.toName || '–')} ${esc(d.toAccount || '')}${d.confidence === 'low' ? ' · <span class="warn-t">อ่านยอดได้ไม่ชัด ตรวจตัวเลขอีกครั้ง</span>' : ''}</div>` : ''}` : ''}
    </div></div></div>
  <div class="modal-f">${acts}</div>`, 'wide');
  const on = (id, fn) => { const el = $('#' + id); if (el) el.onclick = fn; };
  on('slip-close', () => closeSlip());
  on('slip-other', () => pickSlip(SLIP.invId));
  on('slip-undo', () => undoSlip());
  on('slip-receipt', () => { const id = SLIP.saved.done[0]?.id; closeSlip(); if (id) openDoc('receipt', id); });
  const read = () => { const g = id => $('#' + id); Object.assign(SLIP.data, { amount: r2(+g('slip-amt').value || 0), date: g('slip-date').value, time: g('slip-time').value.trim(), fromBank: g('slip-from').value, reference: g('slip-ref').value.trim() }); SLIP.acc = g('slip-to').value; SLIP.guess = false; };
  const box2 = $('.slip-side'); if (box2 && !ro) box2.onchange = () => { read(); renderSlip(); };
  on('slip-save', async () => { read(); const vv = slipVerdict(); if (!(vv.amt > 0)) return; SLIP.state = 'saving'; const acc = SLIP.acc; renderSlip(); await saveSlip([{ inv: vv.inv, amount: vv.amt }], acc, vv.equal ? 'บันทึกจากสลิป' : 'บันทึกจากสลิป (ยอดไม่ตรงกับใบแจ้งหนี้)'); });
  on('slip-family', async () => { read(); const vv = slipVerdict(); if (!vv.family) return; SLIP.state = 'saving'; const acc = SLIP.acc; renderSlip(); await saveSlip(vv.family.map(i => ({ inv: i, amount: invDue(i) })), acc, 'บันทึกจากสลิป'); });
}
function viewSlip(id) {
  openModal(`${modalHead('สลิปโอนเงิน')}<div class="modal-b"><div id="slip-big"><div class="empty">กำลังเปิดรูป…</div></div></div><div class="modal-f"><span></span><div class="r"><button class="btn" data-act="close">ปิด</button></div></div>`, 'narrow');
  const fail = () => { const b = $('#slip-big'); if (b) b.innerHTML = '<div class="empty">เปิดรูปสลิปนี้ไม่ได้</div>'; };
  slipUrl(id).then(u => {
    const b = $('#slip-big'); if (!b) return;
    b.innerHTML = `<a href="${esc(u)}" target="_blank" rel="noopener" class="slip-img big"><img src="${esc(u)}" alt="สลิป"></a>`;
    b.querySelector('img').onerror = fail;
  }, fail);
}
// claude.ai serves an asset at /_blob/<id>; the website keeps slip images in Firestore and hands back a blob: URL
async function slipUrl(id) { const a = await capAssets(); return a && a.url ? a.url(id) : slipSrc(id); }
