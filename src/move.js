/* ================= moving to the website, and who may open it =================
   claude.ai build: ข้อมูลหลัก › ย้ายไปเว็บไซต์ downloads every document as stored, the names behind the account ids
                    in the data, and the slip images, as one .json file.
   website build:   ข้อมูลหลัก › นำเข้าจาก claude.ai (owner) writes that file into Firestore, keeping every id;
                    ข้อมูลหลัก › ผู้ใช้งาน (owner) adds and removes the Google accounts that may open the app. */
const MV = { busy: '', progress: '', result: null, error: '', file: null, fileName: '', access: null, accessErr: '', email: '', role: 'editor' };
const MV_LABEL = { settings: 'ตั้งค่า (ข้อมูลโรงเรียน ราคา การจับคู่)', teachers: 'ครู', accounts: 'บัญชีรับเงิน', students: 'นักเรียน', courses: 'วิชาของนักเรียน', invoices: 'บิล', usage: 'ตารางเรียน (เดือน)', people: 'ชื่อผู้ใช้ (ผู้เช็ค/ผู้แก้)', slips: 'รูปสลิป' };
function isOwnerAccount() { return MP_CLOUD ? MP_CLOUD.role === 'owner' : ME.id === OWNER_ID; }
function moveTabs() {
  if (!MP_CLOUD) return S.mode === 'db' ? [['move', 'สำรอง / ล้างข้อมูล']] : [];
  return MP_CLOUD.role === 'owner' ? [['users', 'ผู้ใช้งาน'], ['move', 'นำเข้าจาก claude.ai']] : [];
}
function acctHTML() {
  if (!MP_CLOUD || !MP_CLOUD.email) return '';
  return `<div class="acct-mail" title="${esc(MP_CLOUD.email)}">${esc(MP_CLOUD.email)}</div><div>${esc(MP_CLOUD.ROLE_NAME[MP_CLOUD.role] || '')} · <button type="button" class="linkbtn" data-act="mv-signout">ออกจากระบบ</button></div>`;
}
const mvStatus = () => `${MV.busy ? `<div class="banner info">${esc(MV.busy)}${MV.progress ? ' ' + esc(MV.progress) : ''}</div>` : ''}${MV.error ? `<div class="banner" role="alert">${esc(MV.error)}</div>` : ''}`;

// any image -> JPEG data URL, longest side <= maxSide, at most maxBytes (slip images: Firestore keeps 1 MB per document)
async function shrinkImage(file, maxSide, maxBytes) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(Object.assign(new Error('image'), { code: 'image_rejected' })); i.src = url; });
    let side = maxSide, q = 0.85, out = '';
    for (let k = 0; k < 8; k++) {
      const sc = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.max(1, Math.round(img.naturalWidth * sc)), h = Math.max(1, Math.round(img.naturalHeight * sc));
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
      out = c.toDataURL('image/jpeg', q);
      if (out.length * 0.75 <= maxBytes) return out;
      if (q > 0.6) q -= 0.15; else side = Math.round(side * 0.75);
    }
    return out;
  } finally { URL.revokeObjectURL(url); }
}

/* ---------- claude.ai: download everything ---------- */
async function exportAll() {
  if (!DB || S.mode !== 'db') return toast('เปิดแอปจากลิงก์ claude.ai ที่ต่อฐานข้อมูลแล้วก่อน');
  MV.error = ''; MV.result = null; MV.busy = 'กำลังรวบรวมข้อมูล…'; MV.progress = ''; render();
  try {
    const out = { format: 'mp-billing-backup', version: 1, exportedAt: new Date().toISOString(), exportedBy: ME.id || null, from: 'claude.ai', docs: {}, people: {}, slips: {}, counts: {} };
    for (const c of COLLS) {
      // the live listener holds the whole collection; a one-off read is only the fallback
      const snap = RAW[c] || await DB.collection(c).get();
      out.docs[c] = {}; for (const d of snap.docs) out.docs[c][d.id] = JSON.parse(JSON.stringify(d.data()));
      if (Object.keys(out.docs[c]).length !== S[c].length) throw new Error(`จำนวน${MV_LABEL[c]}ไม่ตรงกับที่แสดงในแอป ลองเปิดหน้าใหม่แล้วดาวน์โหลดอีกครั้ง`);
    }
    const set = await DB.collection('settings').get();
    out.docs.settings = {}; for (const d of set.docs) out.docs.settings[d.id] = JSON.parse(JSON.stringify(d.data()));
    if (!out.docs.settings.main) throw new Error('ไม่พบข้อมูลตั้งค่าหลัก (settings/main) ลองอีกครั้ง');

    // names behind the account ids in the data (who checked, who edited, who recorded a payment)
    const ids = new Set(ME.id ? [ME.id] : []);
    const addId = x => { if (typeof x === 'string' && x) ids.add(x); };
    for (const c of COLLS) for (const d of Object.values(out.docs[c])) { addId(d.editedBy); (d.checkedBy || []).forEach(x => addId(x && x.id)); (d.payments || []).forEach(p => addId(p && p.by)); }
    for (const d of Object.values(out.docs.settings)) { addId(d.editedBy); (d.items || []).forEach(x => addId(x && x.by)); Object.values(d.done || {}).forEach(x => addId(x && x.by)); }
    const list = [...ids];
    for (let i = 0; i < list.length; i += 50) {
      const ps = USER ? await USER.profiles(list.slice(i, i + 50)).catch(() => ({})) : {};
      for (const [id, p] of Object.entries(ps || {})) out.people[id] = { name: (p && p.name) || '', avatarUrl: (p && p.avatarUrl) || '' };
    }
    for (const id of list) if (!out.people[id] && PEOPLE[id]) out.people[id] = { name: PEOPLE[id].name || '', avatarUrl: PEOPLE[id].avatarUrl || '' };

    // slip images
    const slipIds = [...new Set(Object.values(out.docs.invoices).flatMap(i => (i.payments || []).map(p => p && p.slipId).filter(Boolean)))];
    const missing = [];
    for (let k = 0; k < slipIds.length; k++) {
      MV.progress = `รูปสลิป ${k + 1}/${slipIds.length}`; render();
      try {
        const r = await fetch(slipSrc(slipIds[k])); if (!r.ok) throw new Error(r.status);
        out.slips[slipIds[k]] = { data: await shrinkImage(await r.blob(), 1568, 650000), type: 'image/jpeg' };
      } catch (e) { missing.push(slipIds[k]); }
    }
    for (const c of [...COLLS, 'settings']) out.counts[c] = Object.keys(out.docs[c]).length;
    out.counts.people = Object.keys(out.people).length; out.counts.slips = Object.keys(out.slips).length;
    const name = `MP-backup-${todayISO()}.json`;
    if (await saveFile(name, new Blob([JSON.stringify(out)], { type: 'application/json' })) === false) throw new Error('ดาวน์โหลดไม่ได้ในหน้าจอนี้ ลองเปิดแอปจากลิงก์ claude.ai ในเบราว์เซอร์');
    MV.result = { kind: 'export', name, counts: out.counts, missing };
  } catch (e) { MV.error = 'ดาวน์โหลดไม่สำเร็จ: ' + (e.message || e); }
  MV.busy = ''; MV.progress = ''; render();
}

/* ---------- website: bring the file in ---------- */
async function pickBackup(file) {
  MV.error = ''; MV.result = null; MV.file = null; MV.fileName = file.name;
  try {
    const b = JSON.parse(await file.text());
    if (!b || b.format !== 'mp-billing-backup' || !b.docs) throw new Error('bad');
    MV.file = b;
  } catch (e) { MV.error = `ไฟล์ ${file.name} ไม่ใช่ไฟล์จาก "ดาวน์โหลดข้อมูลทั้งหมด" ของแอปเดิม`; }
  render();
}
async function runImport() {
  const b = MV.file; if (!b || MV.busy) return;
  MV.error = ''; MV.result = null; MV.busy = 'กำลังนำเข้า…'; MV.progress = ''; render();
  try {
    const r = await MP_CLOUD.importBackup(b, (n, t) => { MV.progress = `${n}/${t}`; const el = $('#mv-progress'); if (el) el.textContent = MV.progress; });
    MV.result = { kind: 'import', ...r, invoices: Object.keys(b.docs.invoices || {}).length };
    if (!r.bad.length) toast(`นำเข้าแล้ว ${r.written} รายการ`);
  } catch (e) { MV.error = 'นำเข้าไม่สำเร็จ: ' + (e.code === 'permission_denied' ? 'บัญชีนี้ไม่ใช่เจ้าของ' : e.message || e); }
  MV.busy = ''; MV.progress = ''; render();
}

/* ---------- pages ---------- */
MASTER.move = function () {
  if (!MP_CLOUD) {
    const r = MV.result && MV.result.kind === 'export' ? MV.result : null;
    return `<div class="card card-b mv">
      <h2>ย้ายข้อมูลไปแอปบนเว็บไซต์</h2>
      <p>ดาวน์โหลดข้อมูลทั้งหมดเป็นไฟล์เดียว: นักเรียน ครู วิชา บิล การชำระเงิน ตารางเรียน ราคา ชื่อผู้เช็ค/ผู้แก้ และรูปสลิป แล้วนำไฟล์ไปที่ ข้อมูลหลัก › นำเข้าจาก claude.ai ในแอปบนเว็บไซต์ (บัญชีเจ้าของ)</p>
      <div class="banner">ไฟล์นี้มีข้อมูลนักเรียนและการเงินทั้งหมด เก็บไว้ในเครื่อง อย่าส่งต่อหรืออัปโหลดขึ้น GitHub</div>
      <div><button class="btn primary" data-act="mv-export" ${MV.busy ? 'disabled' : ''}>ดาวน์โหลดข้อมูลทั้งหมด (.json)</button></div>
      ${mvStatus()}
      ${r ? `<div class="banner info">ดาวน์โหลด ${esc(r.name)} แล้ว: ${Object.entries(r.counts).map(([k, n]) => `${esc(MV_LABEL[k] || k)} ${n}`).join(' · ')}${r.missing.length ? `<br>เปิดรูปสลิปไม่ได้ ${r.missing.length} รูป (บิลยังมีรายการชำระครบ แต่จะไม่มีรูป)` : ''}</div>` : ''}
    </div>${wipeCardHTML()}`;
  }
  const b = MV.file, r = MV.result && MV.result.kind === 'import' ? MV.result : null;
  const fileN = c => c === 'people' ? Object.keys(b.people || {}).length : c === 'slips' ? Object.keys(b.slips || {}).length : Object.keys(b.docs[c] || {}).length;
  const nowN = c => COLLS.includes(c) ? S[c].length : '–';
  const total = b ? Object.keys(MV_LABEL).reduce((t, c) => t + fileN(c), 0) : 0;
  return `<div class="card card-b mv">
    <h2>นำเข้าข้อมูลจากแอปเดิมบน claude.ai</h2>
    <ol class="mv-steps"><li>เปิดแอปเดิมบน claude.ai › ข้อมูลหลัก › ย้ายไปเว็บไซต์ › กด "ดาวน์โหลดข้อมูลทั้งหมด"</li><li>เลือกไฟล์ที่ได้ ตรวจจำนวน แล้วกด "นำเข้า"</li><li>หลังย้ายแล้ว ใช้แอปนี้ที่เดียว (ถ้าแก้ในแอปเดิมอีก ต้องดาวน์โหลดและนำเข้าใหม่)</li></ol>
    <div><label class="btn">เลือกไฟล์ (.json)<input type="file" id="mv-file" accept=".json,application/json" hidden></label> ${MV.fileName ? `<span class="muted">${esc(MV.fileName)}</span>` : ''}</div>
    ${b ? `<div class="muted small">ดาวน์โหลดจาก claude.ai เมื่อ ${esc(whenText(b.exportedAt))}</div>
      <table class="t"><thead><tr><th>ข้อมูล</th><th class="n">ในไฟล์</th><th class="n">ในระบบตอนนี้</th></tr></thead><tbody>
      ${Object.keys(MV_LABEL).map(c => `<tr><td>${esc(MV_LABEL[c])}</td><td class="n">${fileN(c)}</td><td class="n">${nowN(c)}</td></tr>`).join('')}</tbody></table>
      ${S.invoices.length ? `<div class="banner">ระบบนี้มีบิลอยู่แล้ว ${S.invoices.length} ใบ: เอกสารที่ id ตรงกับในไฟล์จะถูกแทนด้วยค่าในไฟล์ (ที่แก้ในระบบนี้หลังจากนั้นจะหายไป) ส่วนที่มีเฉพาะในระบบนี้ยังอยู่</div>` : ''}
      <div><button class="btn primary" data-act="mv-import" ${MV.busy ? 'disabled' : ''}>นำเข้า ${total} รายการ</button></div>` : ''}
    ${MV.busy ? `<div class="banner info">${esc(MV.busy)} <span id="mv-progress">${esc(MV.progress)}</span></div>` : ''}${MV.error ? `<div class="banner" role="alert">${esc(MV.error)}</div>` : ''}
    ${r ? `<div class="banner ${r.bad.length ? '' : 'info'}">นำเข้าแล้ว ${r.written}/${r.total} รายการ · บิลในระบบตอนนี้ ${S.invoices.length} ใบ (ในไฟล์ ${r.invoices})${r.bad.length ? `<br>ไม่สำเร็จ ${r.bad.length} รายการ: ${r.bad.slice(0, 8).map(esc).join(' · ')}${r.bad.length > 8 ? ' …' : ''} กด "นำเข้า" อีกครั้งได้` : ''}</div>` : ''}
  </div>`;
};
MASTER.users = function () {
  const list = MV.access, roleSel = (v, attrs) => `<select class="input" style="width:auto" ${attrs}>${['editor', 'viewer'].map(k => `<option value="${k}" ${v === k ? 'selected' : ''}>${MP_CLOUD.ROLE_NAME[k]}</option>`).join('')}</select>`;
  return `<div class="card"><div class="card-h"><h2>ผู้ใช้งาน</h2></div><div class="card-b mv">
    <p class="muted" style="margin:0">เปิดแอปได้เฉพาะบัญชี Google ในรายการนี้ · แก้ไขได้ = ออกบิล รับเงิน แก้ข้อมูล · ดูอย่างเดียว = เปิดดูและดาวน์โหลดเอกสาร</p>
    <div class="toolbar" id="acc-form"><input class="input" id="acc-email" type="email" placeholder="อีเมล Gmail" value="${esc(MV.email)}" aria-label="อีเมล" style="max-width:280px">${roleSel(MV.role, 'id="acc-role" aria-label="สิทธิ์"')}<button class="btn primary" data-act="acc-add">เพิ่ม</button></div>
    ${MV.accessErr ? `<div class="banner" role="alert">${esc(MV.accessErr)}</div>` : ''}
    ${list ? `<div class="tbl-wrap"><table class="t"><thead><tr><th>อีเมล</th><th>สิทธิ์</th><th>เพิ่มโดย</th><th></th></tr></thead><tbody>
      ${list.map(a => `<tr data-email="${esc(a.email)}"><td><b>${esc(a.email)}</b>${a.email === MP_CLOUD.email ? ' <span class="muted small">(คุณ)</span>' : ''}</td>
        <td>${a.role === 'owner' ? MP_CLOUD.ROLE_NAME.owner : roleSel(a.role, `data-acc-role aria-label="สิทธิ์ของ ${esc(a.email)}"`)}</td>
        <td class="muted small">${esc(a.addedBy || '')}${a.addedAt ? ' · ' + esc(whenText(a.addedAt)) : ''}</td>
        <td class="n">${a.role === 'owner' ? '' : `<button class="btn ghost sm" data-act="acc-del" data-v="${esc(a.email)}">ลบ</button>`}</td></tr>`).join('')}
    </tbody></table></div>` : '<div class="muted">กำลังโหลด…</div>'}
    <p class="muted small" style="margin:0">เปลี่ยนหรือเพิ่มเจ้าของได้ที่ Firebase console › Firestore Database › access เท่านั้น</p>
  </div></div>`;
};
{
  const base = AFTER.master;
  AFTER.master = () => {
    base();
    const f = $('#mv-file'); if (f) f.addEventListener('change', e => { const x = e.target.files[0]; e.target.value = ''; if (x) pickBackup(x); });
    const form = $('#acc-form'); if (form) form.addEventListener('input', () => { MV.email = $('#acc-email').value; MV.role = $('#acc-role').value; });
    $$('[data-acc-role]').forEach(sel => sel.addEventListener('change', async () => {
      const email = sel.closest('tr').dataset.email;
      try { await MP_CLOUD.setAccess(email, sel.value); toast(`${email}: ${MP_CLOUD.ROLE_NAME[sel.value]}`); } catch (e) { toast('เปลี่ยนสิทธิ์ไม่สำเร็จ: ' + writeErrorText(e)); render(); }
    }));
  };
}
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, v = el.dataset.v;
  if (act === 'mv-export') exportAll();
  else if (act === 'mv-import') runImport();
  else if (act === 'mv-signout') MP_CLOUD && MP_CLOUD.signOut();
  else if (act === 'acc-add') {
    const email = String(MV.email || '').trim().toLowerCase(), role = MV.role;
    if (!/^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/.test(email)) return toast('ใส่อีเมลให้ถูกต้อง');
    if ((MV.access || []).some(a => a.email === email)) return toast('อีเมลนี้อยู่ในรายการแล้ว เปลี่ยนสิทธิ์ได้ในตาราง');
    el.disabled = true;
    try { await MP_CLOUD.setAccess(email, role); MV.email = ''; toast(`เพิ่ม ${email} แล้ว`); render(); }
    catch (err) { el.disabled = false; toast('เพิ่มไม่สำเร็จ: ' + writeErrorText(err)); }
  } else if (act === 'acc-del') {
    confirmBox(`เอา ${esc(v)} ออกจากผู้ใช้งาน? บัญชีนี้จะเปิดแอปไม่ได้อีก`, 'เอาออก', async () => { try { await MP_CLOUD.removeAccess(v); closeModal(); toast(`เอา ${v} ออกแล้ว`); } catch (err) { toast('เอาออกไม่สำเร็จ: ' + writeErrorText(err)); throw err; } });
  }
});
if (MP_CLOUD) MP_CLOUD.ready.then(() => {
  if (MP_CLOUD.role === 'viewer') S.canWrite = false;
  if (MP_CLOUD.role === 'owner') MP_CLOUD.watchAccess((list, err) => { MV.access = list || MV.access; MV.accessErr = err ? 'โหลดรายชื่อผู้ใช้งานไม่สำเร็จ: ' + writeErrorText(err) : ''; if (route() === 'master') scheduleRender(); });
  scheduleRender();
});
