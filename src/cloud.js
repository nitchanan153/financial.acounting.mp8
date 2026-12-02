/* ================= website build (Vercel + Firebase) =================
   On claude.ai the page gets its database, the signed-in person, downloads, slip images and Claude from window.claude.
   The website has no window.claude, so this file provides the same claude.use(name) on Firebase:
   Google sign-in, Firestore for the data and the slip images, and /api/read-slip (Claude API, server side) for slips.
   Who may open the app is kept in access/{email} = { role: owner | editor | viewer }; firestore.rules enforces it.
   build.py puts this file (and MP_FIREBASE from firebase-config.json) only into the website build. */
const MP_CLOUD = (() => {
  if (window.claude || typeof MP_FIREBASE === 'undefined' || !MP_FIREBASE) return null;
  const SDK = '13.4.0';
  const SDK_SRC = n => [`https://www.gstatic.com/firebasejs/${SDK}/firebase-${n}-compat.js`, `https://cdn.jsdelivr.net/npm/firebase@${SDK}/firebase-${n}-compat.js`];
  const ROLE_NAME = { owner: 'เจ้าของ', editor: 'แก้ไขได้', viewer: 'ดูอย่างเดียว' };
  const st = { auth: null, fs: null, user: null, role: '', email: '', name: '' };
  let release; const ready = new Promise(r => (release = r));
  const memo = {};
  const CAPS = { db: () => (memo.db ||= dbCap()), user: () => (memo.user ||= userCap()), downloads: () => (memo.dl ||= dlCap()), assets: () => (memo.assets ||= assetCap()), sample: () => (memo.sample ||= sampleCap()) };
  window.claude = { use: name => ready.then(() => (CAPS[name] ? CAPS[name]() : null)) };

  // Firestore says 'permission-denied', the app (written for claude.ai) checks 'permission_denied'
  const codeOf = e => String((e && e.code) || '').replace(/^(auth|firestore)\//, '').replace(/-/g, '_');
  const mapErr = e => Object.assign(new Error((e && e.message) || 'error'), { code: codeOf(e) || 'unknown' });
  const call = fn => { try { return Promise.resolve(fn()).catch(e => { throw mapErr(e); }); } catch (e) { return Promise.reject(mapErr(e)); } };
  const normEmail = s => String(s || '').trim().toLowerCase();
  const nowISO = () => new Date().toISOString();

  /* ---------- loading the Firebase SDK (gstatic, jsdelivr if that fails) ---------- */
  const loadScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { s.remove(); rej(new Error('load ' + src)); }; document.head.appendChild(s); });
  async function loadSdk() {
    for (const n of ['app', 'auth', 'firestore']) {
      let ok = false;
      for (const src of SDK_SRC(n)) { try { await loadScript(src); ok = true; break; } catch (e) { /* try the next copy */ } }
      if (!ok) throw new Error('sdk');
    }
  }

  /* ---------- the screen in front of the app until someone with access is signed in ---------- */
  function gate(kind, info) {
    let el = document.getElementById('gate');
    if (!kind) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'gate'; el.className = 'gate'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.appendChild(el); }
    const body = {
      loading: () => '<p class="muted">กำลังเปิด…</p>',
      signin: () => `<p>เข้าสู่ระบบด้วยบัญชี Google ที่เจ้าของเพิ่มไว้</p><button class="btn primary gate-btn" id="gate-google">เข้าสู่ระบบด้วย Google</button>${info ? `<p class="gate-err" role="alert">${esc(info)}</p>` : ''}`,
      denied: () => `<p>บัญชี <b>${esc(info)}</b> ยังไม่มีสิทธิ์เปิดแอปนี้</p><p class="muted">ให้เจ้าของเพิ่มอีเมลนี้ที่ ข้อมูลหลัก › ผู้ใช้งาน แล้วกด "ลองอีกครั้ง"</p><div class="gate-row"><button class="btn primary" id="gate-retry">ลองอีกครั้ง</button><button class="btn" id="gate-out">ใช้บัญชีอื่น</button></div>`,
      error: () => `<p class="gate-err" role="alert">${esc(info)}</p><div class="gate-row"><button class="btn" id="gate-reload">เปิดหน้าใหม่</button>${st.auth && st.auth.currentUser ? '<button class="btn" id="gate-out">ออกจากระบบ</button>' : ''}</div>`,
    }[kind]();
    el.innerHTML = `<div class="gate-card"><img class="gate-logo" src="${LOGO_SRC}" alt="Morpheus Academy"><h1>ระบบรายรับค่าเรียน</h1>${body}</div>`;
    const on = (id, fn) => { const b = el.querySelector('#' + id); if (b) b.onclick = fn; };
    on('gate-google', signIn); on('gate-out', signOut); on('gate-reload', () => location.reload());
    on('gate-retry', () => { gate('loading'); checkAccess(st.auth.currentUser); });
    const first = el.querySelector('button'); if (first) first.focus();
  }

  const AUTH_TEXT = {
    'unauthorized_domain': 'โดเมนของหน้านี้ยังไม่ได้เพิ่มใน Firebase (Authentication › Settings › Authorized domains)',
    'operation_not_allowed': 'ยังไม่ได้เปิดการเข้าสู่ระบบด้วย Google ใน Firebase (Authentication › Sign-in method)',
    'network_request_failed': 'เชื่อมต่ออินเทอร์เน็ตไม่ได้ ลองอีกครั้ง',
    'too_many_requests': 'ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่',
    'user_disabled': 'บัญชีนี้ถูกปิดใน Firebase',
    'internal_error': 'เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้ง',
  };
  async function signIn() {
    const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
    try { await st.auth.signInWithPopup(p); }
    catch (e) {
      const c = codeOf(e);
      if (c === 'popup_blocked' || c === 'operation_not_supported_in_this_environment') { try { await st.auth.signInWithRedirect(p); } catch (e2) { gate('signin', AUTH_TEXT[codeOf(e2)] || 'เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้ง'); } return; }
      if (c === 'popup_closed_by_user' || c === 'cancelled_popup_request' || c === 'user_cancelled') return;
      gate('signin', AUTH_TEXT[c] || `เข้าสู่ระบบไม่สำเร็จ (${c || 'ไม่ทราบสาเหตุ'})`);
    }
  }
  async function signOut() {
    try { if (st.auth) await st.auth.signOut(); } catch (e) { /* reload anyway */ }
    try { if (st.fs) { await st.fs.terminate(); await st.fs.clearPersistence(); } } catch (e) { /* another tab still open */ }
    location.reload();
  }

  async function checkAccess(u) {
    const email = normEmail(u.email);
    if (!email || u.emailVerified === false) return gate('denied', email || 'ไม่มีอีเมล');
    let role = '';
    try { const s = await st.fs.doc('access/' + email).get(); role = s.exists ? String(s.data().role || '') : ''; }
    catch (e) {
      const c = codeOf(e);
      if (c !== 'permission_denied') return gate('error', c === 'unavailable' ? 'เชื่อมต่อฐานข้อมูลไม่ได้ ตรวจอินเทอร์เน็ตแล้วเปิดหน้าใหม่' : `เปิดฐานข้อมูลไม่สำเร็จ (${c || 'ไม่ทราบสาเหตุ'}) ตรวจว่าได้สร้าง Firestore Database และใส่ firestore.rules แล้ว`);
    }
    if (!ROLE_NAME[role]) return gate('denied', email);
    if (st.user) return gate(null); // signed in already (retry after the owner added this account)
    st.user = u; st.role = role; st.email = email; st.name = u.displayName || email;
    // the person's own name and photo, so checks and edits show who did them
    st.fs.doc('people/' + u.uid).set({ name: st.name, email, avatarUrl: u.photoURL || '', at: nowISO() }, { merge: true }).catch(() => {});
    gate(null); release();
    if (typeof scheduleRender === 'function') scheduleRender();
  }

  async function start() {
    gate('loading');
    if (!MP_FIREBASE.projectId || !MP_FIREBASE.apiKey) return gate('error', 'ยังไม่ได้ตั้งค่า Firebase ใส่ค่า firebaseConfig ใน firebase-config.json แล้ว build ใหม่');
    try { await loadSdk(); } catch (e) { return gate('error', 'โหลดระบบเข้าสู่ระบบไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วเปิดหน้าใหม่'); }
    const { emulators, ...cfg } = MP_FIREBASE;
    firebase.initializeApp(cfg);
    st.auth = firebase.auth(); st.fs = firebase.firestore();
    st.fs.settings({ ignoreUndefinedProperties: true });
    if (emulators) { // tests only
      if (emulators.auth) st.auth.useEmulator(emulators.auth);
      if (emulators.firestore) st.fs.useEmulator(emulators.firestore[0], emulators.firestore[1]);
    }
    // keep a copy in the browser: opening the app again then reads only what changed, which keeps the free
    // Firestore quota (50,000 reads a day) far away; the copy is wiped on sign-out
    await st.fs.enablePersistence({ synchronizeTabs: true }).catch(() => { /* private window or old browser: works without */ });
    st.auth.getRedirectResult().catch(e => gate('signin', AUTH_TEXT[codeOf(e)] || 'เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้ง'));
    st.auth.onAuthStateChanged(u => {
      if (!u) { if (st.user) return location.reload(); return gate('signin'); }
      if (st.user && st.user.uid !== u.uid) return location.reload(); // another account: start clean
      if (!st.user) { gate('loading'); checkAccess(u); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else setTimeout(start);

  /* ---------- capabilities, shaped like claude.ai's ---------- */
  function dbCap() {
    const fs = st.fs;
    const ref = r => ({ id: r.id, path: r.path,
      get: () => call(() => r.get()), set: (d, o) => call(() => (o ? r.set(d, o) : r.set(d))), update: d => call(() => r.update(d)), delete: () => call(() => r.delete()),
      onSnapshot: (cb, err) => r.onSnapshot(cb, e => err && err(mapErr(e))) });
    const coll = c => { const q = fs.collection(c); return { id: q.id, path: q.path, doc: id => ref(id ? q.doc(id) : q.doc()), get: () => call(() => q.get()), onSnapshot: (cb, err) => q.onSnapshot(cb, e => err && err(mapErr(e))) }; };
    return { collection: coll, doc: p => ref(fs.doc(p)) };
  }
  function userCap() {
    const cache = new Map(); // id -> { p: profile | null, at }
    const u = st.user;
    cache.set(u.uid, { p: { name: st.name, avatarUrl: u.photoURL || '' }, at: Infinity });
    return {
      id: async () => u.uid,
      me: async () => ({ id: u.uid, name: st.name, avatarUrl: u.photoURL || '', email: st.email }),
      profiles: async ids => {
        const now = Date.now();
        const want = [...new Set(ids)].filter(id => typeof id === 'string' && id && !id.includes('/') && !(cache.has(id) && (cache.get(id).p || now - cache.get(id).at < 60000)));
        await Promise.all(want.map(id => st.fs.doc('people/' + id).get().then(s => cache.set(id, { p: s.exists ? { name: s.data().name || '', avatarUrl: s.data().avatarUrl || '' } : null, at: now }), () => cache.set(id, { p: null, at: now }))));
        const out = {}; for (const id of ids) { const c = cache.get(id); if (c && c.p) out[id] = c.p; }
        return out;
      },
    };
  }
  function dlCap() {
    return { save: async ({ filename, data }) => {
      const blob = data instanceof Blob ? data : new Blob([data]), url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    } };
  }
  // slip images live in Firestore (slips/{id}.data = JPEG data URL), kept under Firestore's 1 MB per document
  function assetCap() {
    const urls = new Map();
    return {
      upload: async file => { const data = await shrinkImage(file, 1568, 650000); const r = st.fs.collection('slips').doc(); await call(() => r.set({ data, type: 'image/jpeg', name: String(file.name || ''), at: nowISO(), by: st.user.uid })); return { id: r.id }; },
      delete: async id => call(() => st.fs.doc('slips/' + id).delete()),
      url: async id => {
        if (urls.has(id)) return urls.get(id);
        const s = await call(() => st.fs.doc('slips/' + id).get()); if (!s.exists) throw Object.assign(new Error('not found'), { code: 'not_found' });
        const u = URL.createObjectURL(await (await fetch(s.data().data)).blob()); urls.set(id, u); return u;
      },
    };
  }
  // reading a slip: /api/read-slip calls the Claude API with the school's key (set in Vercel); without a key the
  // slip is typed in by hand, as on claude.ai when reading is not available
  function sampleCap() {
    let on;
    const auth = async () => 'Bearer ' + await st.user.getIdToken();
    return {
      limits: async () => {
        if (on === undefined) { try { const r = await fetch('/api/read-slip', { headers: { Authorization: await auth() } }); on = r.ok && (await r.json()).enabled === true; } catch (e) { on = false; } }
        return { images: on, text: on };
      },
      json: async (prompt, opts) => {
        const img = opts && opts.images && opts.images[0]; if (!img) throw Object.assign(new Error('no image'), { code: 'invalid_argument' });
        const dataUrl = await shrinkImage(img, 1568, 1500000);
        let r, j = {};
        try { r = await fetch('/api/read-slip', { method: 'POST', headers: { 'content-type': 'application/json', Authorization: await auth() }, body: JSON.stringify({ prompt, image: { mediaType: 'image/jpeg', data: dataUrl.slice(dataUrl.indexOf(',') + 1) } }) }); j = await r.json().catch(() => ({})); }
        catch (e) { throw Object.assign(new Error('network'), { code: 'unavailable' }); }
        if (!r.ok) throw Object.assign(new Error(j.error || 'read failed'), { code: j.code || (r.status === 429 ? 'rate_limited' : r.status === 401 || r.status === 403 ? 'not_granted' : 'unavailable') });
        return j.json;
      },
    };
  }
  // shrinkImage() is in move.js (also used by the claude.ai export)

  /* ---------- for the app: who is signed in, the access list, moving data in from claude.ai ---------- */
  const IMPORT_COLLS = ['settings', 'teachers', 'accounts', 'students', 'courses', 'invoices', 'usage'];
  return {
    get role() { return st.role; }, get email() { return st.email; }, get name() { return st.name; },
    ROLE_NAME, ready, signOut,
    watchAccess(cb) { return st.fs.collection('access').onSnapshot(s => cb(s.docs.map(d => ({ email: d.id, ...d.data() })).sort((a, b) => a.email.localeCompare(b.email))), e => cb(null, mapErr(e))); },
    async setAccess(email, role) {
      email = normEmail(email);
      if (!/^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/.test(email)) throw Object.assign(new Error('email'), { code: 'bad_email' });
      if (!['editor', 'viewer'].includes(role)) throw Object.assign(new Error('role'), { code: 'bad_role' });
      return call(() => st.fs.doc('access/' + email).set({ role, addedBy: st.email, addedAt: nowISO() }));
    },
    removeAccess: email => call(() => st.fs.doc('access/' + normEmail(email)).delete()),
    // a file from "ดาวน์โหลดข้อมูลทั้งหมด" in the claude.ai app: every document keeps its id, so importing again
    // overwrites the same documents and adds nothing twice
    async importBackup(b, progress) {
      if (st.role !== 'owner') throw Object.assign(new Error('owner only'), { code: 'permission_denied' });
      if (!b || b.format !== 'mp-billing-backup' || !b.docs) throw Object.assign(new Error('not a backup'), { code: 'bad_file' });
      const ops = [];
      for (const c of IMPORT_COLLS) for (const [id, d] of Object.entries(b.docs[c] || {})) ops.push([c, id, d]);
      for (const [id, p] of Object.entries(b.people || {})) ops.push(['people', id, { name: String((p && p.name) || ''), avatarUrl: String((p && p.avatarUrl) || ''), from: 'claude.ai' }]);
      for (const [id, s] of Object.entries(b.slips || {})) if (s && s.data) ops.push(['slips', id, { data: s.data, type: s.type || 'image/jpeg', at: s.at || b.exportedAt || nowISO(), from: 'claude.ai' }]);
      // one write per document, a few at a time (a batch would hit the rules' limit on access checks per request)
      const bad = []; let done = 0, next = 0;
      const worker = async () => {
        while (next < ops.length) {
          const [c, id, d] = ops[next++];
          if (new Blob([JSON.stringify(d)]).size > 1000000) { bad.push(`${c}/${id}: ใหญ่เกิน 1 MB`); continue; }
          try { await call(() => st.fs.collection(c).doc(id).set(d)); done++; } catch (e) { bad.push(`${c}/${id}: ${e.code || e.message}`); }
          if (progress) progress(done + bad.length, ops.length);
        }
      };
      await Promise.all(Array.from({ length: 8 }, worker));
      return { written: done, total: ops.length, bad };
    },
  };
})();
