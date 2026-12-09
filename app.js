// ============================================================
//  बाईबल क्विज — Revival Harvest Church
//  Developer: Gobinda Sunar (+9779809860090)
// ============================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.4.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where,
  onSnapshot, serverTimestamp, Timestamp, writeBatch
} from "https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js";
import { firebaseConfig, CHURCH, DEVELOPER } from "./config.js";

const fb = initializeApp(firebaseConfig);
const auth = getAuth(fb);
const db = getFirestore(fb);

/* ===================== सहायक (helpers) ===================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $("#app");
const NPD = "०१२३४५६७८९";
const np = v => String(v).replace(/[0-9]/g, d => NPD[d]);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const LET = ["क", "ख", "ग", "घ"];
const pad = n => String(n).padStart(2, "0");
const ms = t => (t && typeof t.toMillis === "function") ? t.toMillis() : (t instanceof Date ? t.getTime() : Number(t || 0));
const fmtDate = t => { if (!t) return "—"; const d = new Date(ms(t)); return np(`${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`); };
const fmtLeft = x => { x = Math.max(0, Math.floor(x / 1000)); const h = Math.floor(x / 3600), m = Math.floor(x % 3600 / 60), s = x % 60; return np(h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`); };
const fmtDur = x => { x = Math.max(0, Math.round(x / 1000)); const m = Math.floor(x / 60), s = x % 60; return np(m ? `${m} मि ${s} से` : `${s} से`); };
const toLocalInput = t => { const d = new Date(ms(t)); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const initials = n => (n || "?").trim().split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase();

function toast(msg, type = "info") {
  const el = document.createElement("div");
  el.className = "toast " + type; el.textContent = msg;
  $("#toast").appendChild(el);
  setTimeout(() => el.classList.add("out"), 3400);
  setTimeout(() => el.remove(), 3900);
}
function busy(on, text = "कृपया पर्खनुहोस्…") { $("#busyText").textContent = text; $("#busy").classList.toggle("hidden", !on); }

function modal(html) { const m = $("#modal"); m.innerHTML = `<div class="modal-box">${html}</div>`; m.classList.remove("hidden"); return m; }
function closeModal() { const m = $("#modal"); m.classList.add("hidden"); m.innerHTML = ""; if (cfmResolve) { const r = cfmResolve; cfmResolve = null; r(false); } }
let cfmResolve = null;
function confirmBox(title, text, okLabel = "हो", danger = false) {
  return new Promise(res => {
    if (cfmResolve) cfmResolve(false);
    cfmResolve = res;
    modal(`<h3>${esc(title)}</h3><p class="muted">${esc(text)}</p>
      <div class="row end"><button class="btn ghost" data-act="cfm" data-v="0">रद्द गर्नुहोस्</button>
      <button class="btn ${danger ? "danger" : "primary"}" data-act="cfm" data-v="1">${esc(okLabel)}</button></div>`);
  });
}

const ERR = {
  "auth/invalid-email": "इमेल ठेगाना सही छैन।",
  "auth/email-already-in-use": "यो इमेल पहिले नै दर्ता भइसकेको छ। लगइन गर्नुहोस्।",
  "auth/weak-password": "पासवर्ड कम्तीमा ६ अक्षरको हुनुपर्छ।",
  "auth/invalid-credential": "इमेल वा पासवर्ड मिलेन।",
  "auth/wrong-password": "पासवर्ड मिलेन।",
  "auth/user-not-found": "यो इमेलको खाता भेटिएन।",
  "auth/missing-password": "पासवर्ड लेख्नुहोस्।",
  "auth/too-many-requests": "धेरै पटक प्रयास भयो। केही समयपछि फेरि प्रयास गर्नुहोस्।",
  "auth/network-request-failed": "इन्टरनेट जडान जाँच गर्नुहोस्।",
  "permission-denied": "अनुमति छैन, वा समय सकिइसकेको छ।",
  "unavailable": "इन्टरनेट जडान छैन। जडान भएपछि फेरि प्रयास गर्नुहोस्।"
};
const errMsg = e => ERR[e?.code] || "केही समस्या आयो। फेरि प्रयास गर्नुहोस्।";
const onErr = e => { console.error(e); toast(errMsg(e), "err"); };

function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function seededShuffle(a, seed) {
  let s = seed || 7;
  const r = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function score(answers, key) {
  let c = 0, w = 0, s = 0;
  key.forEach((k, i) => { const a = answers?.[i]; if (a === undefined || a === null || a < 0) s++; else if (a === k) c++; else w++; });
  const n = key.length || 1;
  return { c, w, s, n: key.length, pct: Math.round(c * 100 / n) };
}
const pctClass = p => p >= 80 ? "good" : p >= 50 ? "mid" : "low";

/* ===================== बाईबल पुस्तकहरू ===================== */
const BOOKS = [
  ["उत्पत्ति", 50], ["प्रस्थान", 40], ["लेवी", 27], ["गन्ती", 36], ["व्यवस्था", 34], ["यहोशू", 24], ["न्यायकर्ता", 21], ["रूथ", 4],
  ["१ शमूएल", 31], ["२ शमूएल", 24], ["१ राजा", 22], ["२ राजा", 25], ["१ इतिहास", 29], ["२ इतिहास", 36], ["एज्रा", 10], ["नहेम्याह", 13],
  ["एस्तर", 10], ["अय्यूब", 42], ["भजनसंग्रह", 150], ["हितोपदेश", 31], ["उपदेशक", 12], ["श्रेष्ठगीत", 8], ["यशैया", 66], ["यर्मिया", 52],
  ["विलाप", 5], ["इजकिएल", 48], ["दानिएल", 12], ["होशे", 14], ["योएल", 3], ["आमोस", 9], ["ओबदिया", 1], ["योना", 4], ["मीका", 7],
  ["नहूम", 3], ["हबकूक", 3], ["सपन्याह", 3], ["हाग्गै", 2], ["जकरिया", 14], ["मलाकी", 4],
  ["मत्ती", 28], ["मर्कूस", 16], ["लूका", 24], ["यूहन्ना", 21], ["प्रेरित", 28], ["रोमी", 16], ["१ कोरिन्थी", 16], ["२ कोरिन्थी", 13],
  ["गलाती", 6], ["एफिसी", 6], ["फिलिप्पी", 4], ["कलस्सी", 4], ["१ थिस्सलोनिकी", 5], ["२ थिस्सलोनिकी", 3], ["१ तिमोथी", 6], ["२ तिमोथी", 4],
  ["तीतस", 3], ["फिलेमोन", 1], ["हिब्रू", 13], ["याकूब", 5], ["१ पत्रुस", 5], ["२ पत्रुस", 3], ["१ यूहन्ना", 5], ["२ यूहन्ना", 1],
  ["३ यूहन्ना", 1], ["यहूदा", 1], ["प्रकाश", 22]
];
const bookLabel = q => `${q.book || "बाइबल"}${q.chapter ? " — अध्याय " + q.chapter : ""}`;

/* ===================== अवस्था (state) ===================== */
const me = { uid: null, email: null, p: null };
const isAdmin = () => me.p?.role === "admin";
let subs = [], timers = [], selfUnsub = null, registering = false;
function clearAll() {
  subs.forEach(u => { try { u(); } catch { } }); subs = [];
  timers.forEach(clearInterval); timers = [];
  window.onbeforeunload = null; document.onvisibilitychange = null;
  const m = $("#modal"); if (!m.classList.contains("hidden")) closeModal();
}

/* ===================== Event delegation ===================== */
const A = {};
document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]");
  if (el) { const fn = A[el.dataset.act]; if (fn) { e.preventDefault(); fn(el, e); } return; }
  if (e.target.id === "modal") closeModal();
});
document.addEventListener("error", e => { if (e.target.tagName === "IMG") e.target.classList.add("img-err"); }, true);
A.cfm = el => { const r = cfmResolve; cfmResolve = null; $("#modal").classList.add("hidden"); $("#modal").innerHTML = ""; r && r(el.dataset.v === "1"); };
A.close = () => closeModal();
A.logout = async () => { if (await confirmBox("बाहिर निस्कने?", "तपाईं यो खाताबाट बाहिर निस्कनुहुनेछ।", "बाहिर निस्कनुहोस्")) signOut(auth); };
A["go-home"] = () => renderHome();
A["go-admin"] = () => renderAdmin("dash");

/* ===================== साझा भागहरू ===================== */
function header(sub, right = "") {
  return `<header class="top"><div class="brand"><img class="logo" src="${esc(CHURCH.logo)}" alt="">
    <div style="min-width:0"><div class="b1">${esc(CHURCH.name)}</div><div class="b2">${esc(sub)}</div></div></div>
    <div class="top-r">${right}</div></header>`;
}
function devCard() {
  return `<section class="dev"><div class="dev-photo"><span class="dev-ini">GS</span><img src="${esc(DEVELOPER.photo)}" alt="${esc(DEVELOPER.name)}"></div>
    <div><div class="dev-lbl">Developer</div><div class="dev-name">${esc(DEVELOPER.name)}</div>
    <a class="dev-ph" href="tel:${esc(DEVELOPER.phone)}">📞 Contact: ${esc(DEVELOPER.phone)}</a></div></section>`;
}
function watchSelf() {
  if (selfUnsub || !me.uid) return;
  selfUnsub = onSnapshot(doc(db, "users", me.uid), s => {
    const d = s.data();
    if (!d || d.blocked) { toast("तपाईंको खाता एडमिनले रोक्नुभएको छ।", "err"); signOut(auth); return; }
    me.p = d;
  }, () => { });
}

/* ===================== Auth / प्रवेश ===================== */
onAuthStateChanged(auth, user => { if (!registering) boot(user); });

async function boot(user) {
  clearAll();
  if (selfUnsub) { selfUnsub(); selfUnsub = null; }
  if (!user) { me.uid = me.p = null; return renderAuth("login"); }
  me.uid = user.uid; me.email = user.email;
  try {
    const s = await getDoc(doc(db, "users", user.uid));
    if (!s.exists()) return renderProfileSetup();
    me.p = s.data();
    if (me.p.blocked) return renderBlocked();
    isAdmin() ? renderAdmin("dash") : renderHome();
  } catch (e) {
    console.error(e);
    app.innerHTML = `${header("बाईबल क्विज", `<button class="btn sm ghost-l" data-act="logout">बाहिर</button>`)}
      <main class="wrap"><div class="empty">⚠️ ${esc(errMsg(e))}<br><br><button class="btn primary" data-act="reload">फेरि लोड गर्नुहोस्</button></div></main>`;
  }
}
A.reload = () => location.reload();

function renderAuth(mode) {
  clearAll();
  const reg = mode === "register";
  app.innerHTML = `
  <div class="auth-wrap">
    <section class="auth-hero">
      <div><img class="logo-lg" src="${esc(CHURCH.logo)}" alt="">
      <h1>बाईबल <span>क्विज</span></h1>
      <p><b>${esc(CHURCH.name)}</b><br><small>${esc(CHURCH.address)}</small></p>
      <div class="slogan">✝ ${esc(CHURCH.slogan)}</div></div>
    </section>
    <section class="auth-card">
      <div class="seg"><button class="${reg ? "" : "on"}" data-act="auth-tab" data-m="login">लगइन</button>
        <button class="${reg ? "on" : ""}" data-act="auth-tab" data-m="register">नयाँ दर्ता</button></div>
      <form id="authForm" novalidate autocomplete="on">
        ${reg ? `
        <div class="field"><label>पूरा नाम *</label><input name="name" maxlength="60" required placeholder="जस्तै: गाेविन्द सुनार" autocomplete="name"></div>
        <div class="field"><label>ठेगाना *</label><input name="address" maxlength="100" required placeholder="जस्तै: गढवा-४, सुतैया" autocomplete="street-address"></div>
        <div class="field"><label>मोबाइल नम्बर</label><input name="phone" maxlength="15" inputmode="tel" placeholder="९८XXXXXXXX" autocomplete="tel"></div>` : ""}
        <div class="field"><label>इमेल (Gmail) *</label><input name="email" type="email" required placeholder="you@gmail.com" autocomplete="email"></div>
        <div class="field"><label>पासवर्ड *</label><input name="password" type="password" required minlength="6" placeholder="कम्तीमा ६ अक्षर" autocomplete="${reg ? "new-password" : "current-password"}"></div>
        <button class="btn primary block" type="submit">${reg ? "दर्ता गर्नुहोस्" : "लगइन गर्नुहोस्"}</button>
        ${reg ? "" : `<div style="text-align:center;margin-top:8px"><button class="link-btn" type="button" data-act="forgot">पासवर्ड बिर्सनुभयो?</button></div>`}
      </form>
      ${devCard()}
    </section>
  </div>`;
  $("#authForm").addEventListener("submit", e => { e.preventDefault(); reg ? doRegister(e.target) : doLogin(e.target); });
}
A["auth-tab"] = el => renderAuth(el.dataset.m);
A.forgot = async () => {
  const email = $("#authForm")?.email.value.trim();
  if (!email) return toast("पहिले इमेल लेख्नुहोस्।", "warn");
  try { await sendPasswordResetEmail(auth, email); toast("पासवर्ड रिसेट लिङ्क इमेलमा पठाइयो।", "ok"); } catch (e) { onErr(e); }
};

async function doLogin(f) {
  const email = f.email.value.trim(), pw = f.password.value;
  if (!email || !pw) return toast("इमेल र पासवर्ड लेख्नुहोस्।", "warn");
  busy(true, "लगइन हुँदैछ…");
  try { await signInWithEmailAndPassword(auth, email, pw); } catch (e) { onErr(e); } finally { busy(false); }
}
function readProfile(f) {
  const name = f.name.value.trim().replace(/\s+/g, " "), address = f.address.value.trim(), phone = (f.phone.value || "").trim();
  if (name.length < 2) { toast("पूरा नाम लेख्नुहोस्।", "warn"); return null; }
  if (address.length < 2) { toast("ठेगाना लेख्नुहोस्।", "warn"); return null; }
  if (phone && !/^[+0-9०-९ -]{7,15}$/.test(phone)) { toast("मोबाइल नम्बर मिलेन।", "warn"); return null; }
  return { name, address, phone };
}
async function doRegister(f) {
  const p = readProfile(f); if (!p) return;
  const email = f.email.value.trim(), pw = f.password.value;
  if (!/^\S+@\S+\.\S+$/.test(email)) return toast("सही इमेल लेख्नुहोस्।", "warn");
  if (pw.length < 6) return toast("पासवर्ड कम्तीमा ६ अक्षरको हुनुपर्छ।", "warn");
  registering = true; busy(true, "खाता बन्दैछ…");
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, pw);
    await setDoc(doc(db, "users", cred.user.uid), { ...p, email: cred.user.email, role: "user", blocked: false, createdAt: serverTimestamp() });
    toast("दर्ता सफल भयो! स्वागत छ जयमसिंह 🙏", "ok");
    registering = false; busy(false); boot(cred.user);
  } catch (e) { registering = false; busy(false); onErr(e); if (auth.currentUser) boot(auth.currentUser); }
}
function renderProfileSetup() {
  clearAll();
  app.innerHTML = `${header("प्रोफाइल", `<button class="btn sm ghost-l" data-act="logout">बाहिर</button>`)}
  <main class="wrap" style="max-width:480px"><div class="card"><h2 style="margin-top:0;color:var(--navy)">आफ्नो विवरण भर्नुहोस्</h2>
  <form id="pf"><div class="field"><label>पूरा नाम *</label><input name="name" maxlength="60" required></div>
  <div class="field"><label>ठेगाना *</label><input name="address" maxlength="100" required></div>
  <div class="field"><label>मोबाइल नम्बर</label><input name="phone" maxlength="15" inputmode="tel"></div>
  <button class="btn primary block">सुरक्षित गर्नुहोस्</button></form></div>${devCard()}</main>`;
  $("#pf").addEventListener("submit", async e => {
    e.preventDefault(); const p = readProfile(e.target); if (!p) return;
    busy(true);
    try { await setDoc(doc(db, "users", me.uid), { ...p, email: me.email, role: "user", blocked: false, createdAt: serverTimestamp() }); boot(auth.currentUser); }
    catch (er) { onErr(er); } finally { busy(false); }
  });
}
function renderBlocked() {
  app.innerHTML = `${header("बाईबल क्विज", `<button class="btn sm ghost-l" data-act="logout">बाहिर</button>`)}
  <main class="wrap"><div class="empty">⛔ तपाईंको खाता अस्थायी रूपमा रोकिएको छ।<br>थप जानकारीका लागि चर्च एडमिनलाई सम्पर्क गर्नुहोस्।</div>${devCard()}</main>`;
}

/* ===================== प्रयोगकर्ता ड्यासबोर्ड ===================== */
const H = { quizzes: [], subs: {}, atts: {}, keys: {}, keyPending: {} };

function renderHome() {
  clearAll(); watchSelf();
  Object.assign(H, { quizzes: null, subs: {}, atts: {} });
  app.innerHTML = `${header("बाईबल क्विज", `${isAdmin() ? `<button class="btn sm gold" data-act="go-admin">एडमिन</button>` : ""}<button class="btn sm ghost-l" data-act="logout">बाहिर</button>`)}
  <main class="wrap">
    <section class="welcome"><div><div class="hi">जयमसिंह, ${esc(me.p.name)} 🙏</div><div class="muted">📍 ${esc(me.p.address)}</div></div>
    <div class="stat-mini" id="myStat"></div></section>
    <h2 class="sec-t">क्विजहरू</h2><div id="quizList" class="grid"><div class="skeleton"></div><div class="skeleton"></div></div>
    <h2 class="sec-t">मेरो नतिजा</h2><div id="myResults" class="list"></div>
    ${devCard()}
  </main>`;
  subs.push(onSnapshot(query(collection(db, "quizzes"), where("status", "in", ["live", "closed"])), s => {
    H.quizzes = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => ms(b.startAt) - ms(a.startAt)); drawHome();
  }, onErr));
  subs.push(onSnapshot(query(collection(db, "submissions"), where("uid", "==", me.uid)), s => {
    H.subs = Object.fromEntries(s.docs.map(d => [d.data().quizId, d.data()])); drawHome();
  }, onErr));
  subs.push(onSnapshot(query(collection(db, "attempts"), where("uid", "==", me.uid)), s => {
    H.atts = Object.fromEntries(s.docs.map(d => [d.data().quizId, d.data()])); drawHome();
  }, onErr));
  timers.push(setInterval(drawHome, 1000));
}
function quizState(q) {
  const now = Date.now();
  if (H.subs[q.id]) return "done";
  if (q.status === "closed" || now > ms(q.endAt)) return "ended";
  if (now < ms(q.startAt)) return "upcoming";
  return H.atts[q.id] ? "resume" : "open";
}
const STATE_LBL = { open: "अहिले खुला", resume: "जारी छ", upcoming: "आउँदै", done: "पूरा भयो", ended: "समाप्त" };

async function loadKey(qid) {
  if (H.keys[qid] || H.keyPending[qid]) return;
  H.keyPending[qid] = true;
  try { const k = await getDoc(doc(db, "keys", qid)); H.keys[qid] = k.exists() ? k.data().answers : "na"; }
  catch { H.keys[qid] = "wait"; setTimeout(() => { delete H.keys[qid]; }, 60000); }
  finally { H.keyPending[qid] = false; }
}

function drawHome() {
  const list = $("#quizList"); if (!list || H.quizzes === null) return;
  const qs = H.quizzes;
  list.innerHTML = qs.length ? qs.map(q => {
    const st = quizState(q), now = Date.now();
    let foot = "";
    if (st === "upcoming") foot = `<span class="countdown">⏳ सुरु हुन: ${fmtLeft(ms(q.startAt) - now)}</span>`;
    else if (st === "open") foot = `<span class="countdown" style="color:var(--green)">बाँकी: ${fmtLeft(ms(q.endAt) - now)}</span><button class="btn primary" data-act="play" data-id="${q.id}">▶ सुरु गर्नुहोस्</button>`;
    else if (st === "resume") foot = `<span class="countdown">जारी छ</span><button class="btn gold" data-act="play" data-id="${q.id}">↻ जारी राख्नुहोस्</button>`;
    else if (st === "done") foot = `<span class="muted">✅ पेश भइसकेको</span><button class="btn ghost" data-act="result" data-id="${q.id}">नतिजा हेर्नुहोस्</button>`;
    else foot = `<span class="muted">समय सकियो</span>`;
    return `<article class="qcard st-${st}">
      <div class="qc-top"><span class="badge b-${st}">${STATE_LBL[st]}</span><span class="qc-book">📖 ${esc(bookLabel(q))}</span></div>
      <h3>${esc(q.title)}</h3>${q.desc ? `<p class="muted">${esc(q.desc)}</p>` : ""}
      <div class="qc-meta"><span>❓ ${np(q.count)} प्रश्न</span><span>⏱ ${np(q.durationMin)} मिनेट</span></div>
      <div class="qc-time">🗓 ${fmtDate(q.startAt)} देखि ${fmtDate(q.endAt)} सम्म</div>
      <div class="qc-foot">${foot}</div></article>`;
  }).join("") : `<div class="empty" style="grid-column:1/-1">📖 अहिले कुनै क्विज छैन। एडमिनले क्विज राखेपछि यहाँ देखिनेछ।</div>`;

  const done = Object.values(H.subs).sort((a, b) => ms(b.submittedAt) - ms(a.submittedAt));
  let total = 0, cnt = 0;
  $("#myResults").innerHTML = done.length ? done.map(s => {
    const q = qs.find(x => x.id === s.quizId);
    const key = H.keys[s.quizId]; if (!key) loadKey(s.quizId);
    let sc = `<div class="sc na">…</div>`, line = "नतिजा तयार हुँदैछ";
    if (Array.isArray(key)) { const r = score(s.answers, key); total += r.pct; cnt++; sc = `<div class="sc ${pctClass(r.pct)}">${np(r.pct)}%</div>`; line = `${np(r.c)} / ${np(r.n)} सही`; }
    else if (key === "wait") line = "नतिजा क्विज सकिएपछि देखिनेछ";
    return `<div class="res-item">${sc}<div class="grow"><div class="t">${esc(q?.title || "क्विज")}</div><div class="muted" style="font-size:14px">${line} · ${fmtDate(s.submittedAt)}</div></div>
      <button class="btn sm ghost" data-act="result" data-id="${s.quizId}">हेर्नुहोस्</button></div>`;
  }).join("") : `<div class="empty">तपाईंले अहिलेसम्म कुनै क्विज खेल्नुभएको छैन।</div>`;
  $("#myStat").innerHTML = `<div><b>${np(done.length)}</b><small>खेलिएको</small></div><div><b>${cnt ? np(Math.round(total / cnt)) + "%" : "—"}</b><small>औसत</small></div>`;
}
A.play = el => openPlay(el.dataset.id);
A.result = el => showResult(el.dataset.id);

/* ===================== क्विज खेल ===================== */
async function openPlay(qid) {
  busy(true, "क्विज खुल्दैछ…");
  try {
    const qs = await getDoc(doc(db, "quizzes", qid));
    if (!qs.exists()) throw { code: "not-found" };
    const q = { id: qid, ...qs.data() };
    const aid = `${qid}_${me.uid}`, aref = doc(db, "attempts", aid);
    let a = await getDoc(aref), skew = null;
    if (!a.exists()) {
      busy(false);
      const ok = await confirmBox("क्विज सुरु गर्ने?",
        `${np(q.count)} प्रश्न, समय ${np(q.durationMin)} मिनेट। सुरु गरेपछि घडी रोकिँदैन र उत्तर एक पटक मात्र पेश गर्न मिल्छ। अर्को एप/ट्याब खोल्दा एडमिनलाई जानकारी जान्छ।`, "सुरु गरौं");
      if (!ok) return;
      busy(true, "क्विज सुरु हुँदैछ…");
      const t0 = Date.now();
      await setDoc(aref, { uid: me.uid, quizId: qid, name: me.p.name, startedAt: serverTimestamp() });
      a = await getDoc(aref);
      skew = ms(a.data().startedAt) - Math.round((t0 + Date.now()) / 2);
    }
    const paper = await getDoc(doc(db, "papers", qid));
    if (!paper.exists()) throw { code: "not-found" };
    busy(false);
    runPlay(q, a.data(), paper.data().questions, skew);
  } catch (e) { busy(false); console.error(e); toast(e.code === "not-found" ? "क्विज भेटिएन।" : errMsg(e), "err"); }
}

function runPlay(q, att, questions, skewIn) {
  clearAll(); watchSelf();
  const aid = `${q.id}_${me.uid}`, LS = "bq_" + aid, n = questions.length;
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(LS) || "{}"); } catch { }
  const st = {
    cur: Math.min(saved.cur || 0, n - 1),
    ans: Array.isArray(saved.ans) && saved.ans.length === n ? saved.ans : Array(n).fill(-1),
    tabs: saved.tabs || 0, skew: skewIn ?? saved.skew ?? 0, done: false, busy: false, autoTried: false
  };
  const order = q.shuffle ? seededShuffle([...Array(n).keys()], hash(me.uid + q.id)) : [...Array(n).keys()];
  const deadline = Math.min(ms(q.endAt), ms(att.startedAt) + q.durationMin * 60000);
  const now = () => Date.now() + st.skew;
  const save = () => { try { localStorage.setItem(LS, JSON.stringify({ cur: st.cur, ans: st.ans, tabs: st.tabs, skew: st.skew })); } catch { } };
  save();

  if (now() > deadline + 100000) {
    app.innerHTML = `${header("बाईबल क्विज", `<button class="btn sm ghost-l" data-act="go-home">गृहपृष्ठ</button>`)}
      <main class="wrap"><div class="empty">⌛ यो क्विजको समय सकिइसकेको छ।</div></main>`;
    return;
  }

  app.innerHTML = `
  <div class="play-top"><button class="icon-btn" data-act="p-exit" aria-label="पछाडि">←</button>
    <div class="pt-title"><div>${esc(q.title)}</div><small>📖 ${esc(bookLabel(q))}</small></div>
    <div class="timer" id="timer">--:--</div></div>
  <div class="progress"><div id="pbar"></div></div>
  <main class="wrap play-main"><div id="qbox"></div>
    <div class="play-nav"><button class="btn ghost" data-act="p-prev">← अघिल्लो</button>
    <button class="btn ghost" data-act="p-pal">☷ <span id="ansCount"></span></button>
    <button class="btn primary" id="nextBtn" data-act="p-next">अर्को →</button></div>
    <div style="text-align:center;margin-top:18px"><button class="btn gold" data-act="p-submit">✔ उत्तर पेश गर्नुहोस्</button></div>
  </main>`;

  const answered = () => st.ans.filter(x => x >= 0).length;
  function drawQ() {
    const qi = order[st.cur], Q = questions[qi];
    $("#qbox").innerHTML = `<div class="qnum">प्रश्न ${np(st.cur + 1)} / ${np(n)}</div>
      <div class="qtext">${esc(Q.q)}</div>
      <div class="opts">${Q.options.map((o, i) => `<button class="opt ${st.ans[qi] === i ? "sel" : ""}" data-act="p-pick" data-i="${i}"><span class="ol">${LET[i]}</span><span>${esc(o)}</span></button>`).join("")}</div>`;
    $("#pbar").style.width = (answered() * 100 / n) + "%";
    $("#ansCount").textContent = `${np(answered())}/${np(n)}`;
    const last = st.cur === n - 1, nb = $("#nextBtn");
    nb.textContent = last ? "पेश गर्नुहोस् ✔" : "अर्को →"; nb.dataset.act = last ? "p-submit" : "p-next";
  }
  A["p-pick"] = el => { st.ans[order[st.cur]] = +el.dataset.i; save(); drawQ(); };
  A["p-prev"] = () => { if (st.cur > 0) { st.cur--; save(); drawQ(); window.scrollTo(0, 0); } };
  A["p-next"] = () => { if (st.cur < n - 1) { st.cur++; save(); drawQ(); window.scrollTo(0, 0); } };
  A["p-go"] = el => { st.cur = +el.dataset.i; save(); closeModal(); drawQ(); window.scrollTo(0, 0); };
  A["p-pal"] = () => modal(`<h3>प्रश्न सूची</h3><div class="legend"><span><i></i>उत्तर दिएको</span><span><i class="n"></i>बाँकी</span></div>
    <div class="pal-grid">${order.map((qi, pos) => `<button class="${st.ans[qi] >= 0 ? "ans" : ""} ${pos === st.cur ? "cur" : ""}" data-act="p-go" data-i="${pos}">${np(pos + 1)}</button>`).join("")}</div>
    <div class="row end"><button class="btn ghost" data-act="close">बन्द गर्नुहोस्</button></div>`);
  A["p-exit"] = async () => {
    if (await confirmBox("बाहिर जाने?", "तपाईंको उत्तर यही फोनमा सुरक्षित रहन्छ, तर घडी चलिरहन्छ। समय सकिनुअघि फर्केर पेश गर्नुहोस्।", "बाहिर जानुहोस्")) renderHome();
  };
  A["p-submit"] = () => submit(false);

  async function submit(auto) {
    if (st.done || st.busy) return;
    if (!auto) {
      const left = n - answered();
      const ok = await confirmBox("उत्तर पेश गर्ने?", (left ? `${np(left)} प्रश्नको उत्तर बाँकी छ। ` : "सबै प्रश्नको उत्तर दिनुभयो। ") + "पेश गरेपछि परिवर्तन गर्न मिल्दैन।", "पेश गर्नुहोस्");
      if (!ok || st.done) return;
    } else if (!$("#modal").classList.contains("hidden")) closeModal();
    st.busy = true; busy(true, auto ? "समय सकियो — उत्तर पेश हुँदैछ…" : "उत्तर पेश हुँदैछ…");
    try {
      await setDoc(doc(db, "submissions", aid), {
        uid: me.uid, quizId: q.id, name: me.p.name, address: me.p.address || "",
        answers: st.ans, tabSwitches: st.tabs, auto: !!auto, submittedAt: serverTimestamp()
      });
      st.done = true; try { localStorage.removeItem(LS); } catch { }
      busy(false); toast(auto ? "समय सकियो — उत्तर स्वतः पेश भयो।" : "उत्तर सफलतापूर्वक पेश भयो! 🙏", "ok");
      showResult(q.id);
    } catch (e) {
      st.busy = false; busy(false); console.error(e);
      try { const ex = await getDoc(doc(db, "submissions", aid)); if (ex.exists()) { st.done = true; return showResult(q.id); } } catch { }
      modal(`<h3>पेश हुन सकेन</h3><p class="muted">${esc(errMsg(e))} तपाईंको उत्तर यही फोनमा सुरक्षित छ।</p>
        <div class="row end"><button class="btn primary" data-act="p-retry">फेरि प्रयास गर्नुहोस्</button></div>`);
      A["p-retry"] = () => { closeModal(); submit(true); };
    }
  }

  function tick() {
    const left = deadline - now(), t = $("#timer"); if (!t) return;
    t.textContent = fmtLeft(left); t.classList.toggle("warn", left < 60000);
    if (left <= 0 && !st.autoTried && !st.done) { st.autoTried = true; submit(true); }
  }
  document.onvisibilitychange = () => {
    if (st.done) return;
    if (document.hidden) { st.tabs++; save(); }
    else toast(`⚠️ तपाईंले ${np(st.tabs)} पटक क्विज छोडेर अर्को ठाउँ जानुभयो। यो एडमिनलाई देखिन्छ।`, "warn");
  };
  window.onbeforeunload = e => { if (!st.done) { e.preventDefault(); e.returnValue = ""; } };
  drawQ(); tick(); timers.push(setInterval(tick, 500));
}

/* ===================== नतिजा ===================== */
function reviewHTML(questions, key, answers) {
  return questions.map((Q, i) => {
    const a = answers?.[i] ?? -1, k = key[i], cls = a < 0 ? "s" : (a === k ? "" : "w");
    return `<div class="rv ${cls}"><div class="rv-h"><span class="rv-n">${np(i + 1)}</span><span class="rv-q">${esc(Q.q)}</span>
      <span class="rv-i">${a < 0 ? "○" : (a === k ? "✓" : "✗")}</span></div>
      <div class="rv-opts">${Q.options.map((o, j) => {
      const c = j === k ? "c" : (j === a ? "x" : "");
      const tag = j === k ? (j === a ? "✓ तपाईंको सही उत्तर" : "✓ सही उत्तर") : (j === a ? "✗ तपाईंको उत्तर" : "");
      return `<div class="rv-o ${c}"><b>${LET[j]})</b> <span>${esc(o)}</span>${tag ? `<small>${tag}</small>` : ""}</div>`;
    }).join("")}${a < 0 ? `<div class="rv-o" style="color:var(--muted)">उत्तर दिइएन</div>` : ""}</div></div>`;
  }).join("");
}
const cheer = p => p >= 90 ? "उत्कृष्ट! परमेश्वरले तपाईंलाई आशिष् दिनुहोस् 🌟" : p >= 70 ? "धेरै राम्रो! वचन पढ्दै जानुहोस् 📖" : p >= 50 ? "राम्रो प्रयास! अझ अभ्यास गरौं 🙏" : "निराश नहुनुहोस्, फेरि वचन पढेर प्रयास गरौं 💪";

async function showResult(qid) {
  clearAll(); watchSelf(); busy(true, "नतिजा तयार हुँदैछ…");
  try {
    const [qs, ss] = await Promise.all([getDoc(doc(db, "quizzes", qid)), getDoc(doc(db, "submissions", `${qid}_${me.uid}`))]);
    if (!ss.exists()) { busy(false); return renderHome(); }
    const q = { id: qid, ...qs.data() }, sub = ss.data();
    let key = null;
    try { const k = await getDoc(doc(db, "keys", qid)); key = k.exists() ? k.data().answers : null; } catch { key = null; }
    const back = `<button class="btn sm ghost-l" data-act="go-home">← गृहपृष्ठ</button>`;
    if (!key) {
      busy(false);
      app.innerHTML = `${header("नतिजा", back)}<main class="wrap"><div class="res-hero"><div><div style="font-size:52px">✅</div>
        <h2>${esc(q.title)}</h2><p class="muted">तपाईंको उत्तर पेश भइसकेको छ। नतिजा क्विज समाप्त भएपछि (${fmtDate(q.endAt)}) यहाँ देखिनेछ।</p></div></div>${devCard()}</main>`;
      return;
    }
    const paper = await getDoc(doc(db, "papers", qid));
    const questions = paper.data().questions, r = score(sub.answers, key);
    const color = r.pct >= 80 ? "var(--green)" : r.pct >= 50 ? "var(--gold)" : "var(--red)";
    busy(false);
    app.innerHTML = `${header("नतिजा", back)}<main class="wrap">
      <section class="res-hero"><div class="ring" style="--p:${r.pct};--c:${color}"><span>${np(r.pct)}%</span></div>
      <div><h2>${esc(q.title)}</h2><div class="muted">📖 ${esc(bookLabel(q))}</div>
      <div class="big">${np(r.c)} / ${np(r.n)}</div>
      <div class="res-stats"><span class="ok">✓ सही ${np(r.c)}</span><span class="bad">✗ गलत ${np(r.w)}</span><span class="skip">○ छुटेको ${np(r.s)}</span></div>
      <div class="msg">${cheer(r.pct)}</div></div></section>
      <h2 class="sec-t">उत्तर समीक्षा</h2><div class="list">${reviewHTML(questions, key, sub.answers)}</div>
      <div style="text-align:center;margin-top:20px"><button class="btn primary" data-act="go-home">गृहपृष्ठमा फर्कनुहोस्</button></div>
      ${devCard()}</main>`;
    window.scrollTo(0, 0);
  } catch (e) { busy(false); onErr(e); renderHome(); }
}

/* ===================== एडमिन प्यानल ===================== */
const ADM = { tab: "dash", resultsQuiz: null };
function renderAdmin(tab = "dash") {
  if (!isAdmin()) return renderHome();
  clearAll(); watchSelf(); ADM.tab = tab;
  const tabs = [["dash", "📊 ड्यासबोर्ड"], ["quizzes", "📝 क्विज"], ["results", "🏆 नतिजा"], ["users", "👥 प्रयोगकर्ता"]];
  app.innerHTML = `${header("एडमिन प्यानल", `<button class="btn sm ghost-l" data-act="go-home">प्रयोगकर्ता दृश्य</button><button class="btn sm ghost-l" data-act="logout">बाहिर</button>`)}
    <nav class="tabs">${tabs.map(([k, l]) => `<button class="tab ${k === tab ? "on" : ""}" data-act="atab" data-t="${k}">${l}</button>`).join("")}</nav>
    <main class="wrap" id="ap"></main>`;
  ({ dash: adminDash, quizzes: adminQuizzes, results: adminResults, users: adminUsers })[tab]();
}
A.atab = el => renderAdmin(el.dataset.t);

function quizStatusAdmin(q) {
  if (q.status === "draft") return ["draft", "ड्राफ्ट"];
  if (q.status === "closed") return ["closed", "बन्द"];
  const n = Date.now();
  if (n < ms(q.startAt)) return ["upcoming", "तालिकामा"];
  if (n > ms(q.endAt)) return ["ended", "समाप्त"];
  return ["live", "लाइभ"];
}

/* ---- ड्यासबोर्ड ---- */
function adminDash() {
  const D = { users: [], quizzes: [], subs: [], atts: [] };
  $("#ap").innerHTML = `<div class="stats" id="dStats"></div>
    <div class="toolbar" style="margin-top:18px"><h2 class="sec-t" style="margin:0">लाइभ निगरानी</h2><button class="btn gold" data-act="q-new">＋ नयाँ क्विज</button></div>
    <div id="dLive" class="list"></div><h2 class="sec-t">हालैका पेशहरू</h2><div id="dRecent" class="list"></div>`;
  const draw = () => {
    const live = D.quizzes.filter(q => quizStatusAdmin(q)[0] === "live");
    $("#dStats").innerHTML = `<div class="stat n"><b>${np(D.users.length)}</b><span>दर्ता भएका प्रयोगकर्ता</span></div>
      <div class="stat g"><b>${np(D.quizzes.length)}</b><span>जम्मा क्विज</span></div>
      <div class="stat gr"><b>${np(live.length)}</b><span>अहिले लाइभ</span></div>
      <div class="stat r"><b>${np(D.subs.length)}</b><span>जम्मा पेश</span></div>`;
    $("#dLive").innerHTML = live.length ? live.map(q => {
      const started = D.atts.filter(a => a.quizId === q.id).length, done = D.subs.filter(s => s.quizId === q.id).length;
      return `<div class="aq"><div class="row" style="justify-content:space-between"><h3>${esc(q.title)}</h3><span class="badge b-live">लाइभ</span></div>
        <div class="row muted"><span>▶ सुरु गरेका: <b>${np(started)}</b></span><span>✅ पेश गरेका: <b>${np(done)}</b></span><span>⏳ खेल्दै: <b>${np(Math.max(0, started - done))}</b></span><span>⌛ बाँकी: <b>${fmtLeft(ms(q.endAt) - Date.now())}</b></span></div>
        <div class="row"><button class="btn sm primary" data-act="res-open" data-id="${q.id}">नतिजा हेर्नुहोस्</button></div></div>`;
    }).join("") : `<div class="empty">अहिले कुनै क्विज लाइभ छैन।</div>`;
    const recent = [...D.subs].sort((a, b) => ms(b.submittedAt) - ms(a.submittedAt)).slice(0, 8);
    $("#dRecent").innerHTML = recent.length ? recent.map(s => `<div class="urow"><div class="avatar">${esc(initials(s.name))}</div>
      <div class="grow"><b>${esc(s.name)}</b><div class="muted" style="font-size:14px">${esc(D.quizzes.find(q => q.id === s.quizId)?.title || "")} · ${fmtDate(s.submittedAt)}</div></div>
      ${s.tabSwitches ? `<span class="badge b-blocked">⚠ ${np(s.tabSwitches)}</span>` : ""}</div>`).join("") : `<div class="empty">अहिलेसम्म कुनै पेश छैन।</div>`;
  };
  const snap = (col, key) => subs.push(onSnapshot(collection(db, col), s => { D[key] = s.docs.map(d => ({ id: d.id, ...d.data() })); draw(); }, onErr));
  snap("users", "users"); snap("quizzes", "quizzes"); snap("submissions", "subs"); snap("attempts", "atts");
  timers.push(setInterval(draw, 1000));
}
A["res-open"] = el => { ADM.resultsQuiz = el.dataset.id; renderAdmin("results"); };

/* ---- क्विज सूची ---- */
function adminQuizzes() {
  $("#ap").innerHTML = `<div class="toolbar"><h2 class="sec-t" style="margin:0">सबै क्विज</h2><button class="btn gold" data-act="q-new">＋ नयाँ क्विज</button></div><div id="qList" class="list"><div class="skeleton"></div></div>`;
  subs.push(onSnapshot(collection(db, "quizzes"), s => {
    const qs = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => ms(b.startAt) - ms(a.startAt));
    $("#qList").innerHTML = qs.length ? qs.map(q => {
      const [c, l] = quizStatusAdmin(q);
      return `<div class="aq"><div class="row" style="justify-content:space-between"><h3>${esc(q.title)}</h3><span class="badge b-${c}">${l}</span></div>
        <div class="row muted" style="font-size:14px"><span>📖 ${esc(bookLabel(q))}</span><span>❓ ${np(q.count)}</span><span>⏱ ${np(q.durationMin)} मिनेट</span></div>
        <div class="muted" style="font-size:14px">🗓 ${fmtDate(q.startAt)} → ${fmtDate(q.endAt)}</div>
        <div class="row">
          <button class="btn sm primary" data-act="q-edit" data-id="${q.id}">✎ सम्पादन</button>
          ${q.status !== "live" ? `<button class="btn sm success" data-act="q-status" data-id="${q.id}" data-s="live">▶ प्रकाशित</button>` : ""}
          ${q.status === "live" ? `<button class="btn sm ghost" data-act="q-status" data-id="${q.id}" data-s="closed">■ बन्द</button>` : ""}
          ${q.status !== "draft" ? `<button class="btn sm ghost" data-act="q-status" data-id="${q.id}" data-s="draft">ड्राफ्ट</button>` : ""}
          <button class="btn sm ghost" data-act="res-open" data-id="${q.id}">🏆 नतिजा</button>
          <button class="btn sm danger" data-act="q-del" data-id="${q.id}">🗑</button></div></div>`;
    }).join("") : `<div class="empty">अहिलेसम्म कुनै क्विज बनाइएको छैन। "नयाँ क्विज" थिच्नुहोस्।</div>`;
  }, onErr));
}
A["q-status"] = async el => {
  const lbl = { live: "प्रकाशित (लाइभ)", closed: "बन्द", draft: "ड्राफ्ट" }[el.dataset.s];
  if (!await confirmBox("स्थिति परिवर्तन", `यो क्विजलाई "${lbl}" बनाउने?`, "हो, गर्नुहोस्")) return;
  try { await updateDoc(doc(db, "quizzes", el.dataset.id), { status: el.dataset.s, updatedAt: serverTimestamp() }); toast("स्थिति परिवर्तन भयो।", "ok"); } catch (e) { onErr(e); }
};
A["q-del"] = async el => {
  if (!await confirmBox("क्विज मेटाउने?", "यो क्विज, यसका प्रश्न र उत्तर कुञ्जी स्थायी रूपमा मेटिनेछ। (पेश भएका नतिजा भने रहन्छन्)", "मेटाउनुहोस्", true)) return;
  try { const b = writeBatch(db); ["quizzes", "papers", "keys"].forEach(c => b.delete(doc(db, c, el.dataset.id))); await b.commit(); toast("क्विज मेटाइयो।", "ok"); } catch (e) { onErr(e); }
};
A["q-new"] = () => quizEditor(null);
A["q-edit"] = el => quizEditor(el.dataset.id);

/* ---- क्विज सम्पादक ---- */
const blankQ = () => ({ q: "", options: ["", "", "", ""], a: -1 });
async function quizEditor(qid) {
  clearAll(); watchSelf();
  let q = { title: "", book: "उत्पत्ति", chapter: "", desc: "", durationMin: 20, shuffle: true, reveal: "instant", status: "draft" };
  let Qs = Array.from({ length: 25 }, blankQ);
  const now = new Date(); now.setMinutes(0, 0, 0); now.setHours(now.getHours() + 1);
  let start = now, end = new Date(now.getTime() + 2 * 3600000);
  if (qid) {
    busy(true, "क्विज लोड हुँदैछ…");
    try {
      const [a, b, c] = await Promise.all([getDoc(doc(db, "quizzes", qid)), getDoc(doc(db, "papers", qid)), getDoc(doc(db, "keys", qid))]);
      q = a.data(); start = new Date(ms(q.startAt)); end = new Date(ms(q.endAt));
      const key = c.data()?.answers || [];
      Qs = (b.data()?.questions || []).map((x, i) => ({ q: x.q, options: [...x.options], a: key[i] ?? -1 }));
    } catch (e) { busy(false); onErr(e); return renderAdmin("quizzes"); }
    busy(false);
  }
  app.innerHTML = `${header(qid ? "क्विज सम्पादन" : "नयाँ क्विज", `<button class="btn sm ghost-l" data-act="ed-back">← फर्कनुहोस्</button>`)}
  <main class="wrap" style="max-width:820px"><form id="ed" novalidate>
    ${qid ? `<div class="note">⚠️ कसैले खेलिसकेपछि प्रश्न वा सही उत्तर बदल्दा उनीहरूको नतिजा पनि बदलिन्छ।</div>` : ""}
    <div class="card"><h2 style="margin:0 0 12px;color:var(--navy)">क्विज विवरण</h2>
      <div class="field"><label>शीर्षक *</label><input name="title" maxlength="100" value="${esc(q.title)}" placeholder="जस्तै: उत्पत्ति अध्याय १–५ क्विज"></div>
      <div class="grid2"><div class="field"><label>बाइबल पुस्तक *</label><select name="book">
        <option value="सम्पूर्ण बाइबल">सम्पूर्ण बाइबल (विविध)</option>
        <optgroup label="पुरानो करार">${BOOKS.slice(0, 39).map(([b, c]) => `<option value="${b}" data-ch="${c}" ${q.book === b ? "selected" : ""}>${b}</option>`).join("")}</optgroup>
        <optgroup label="नयाँ करार">${BOOKS.slice(39).map(([b, c]) => `<option value="${b}" data-ch="${c}" ${q.book === b ? "selected" : ""}>${b}</option>`).join("")}</optgroup></select></div>
      <div class="field"><label>अध्याय</label><input name="chapter" maxlength="30" value="${esc(q.chapter)}" placeholder="जस्तै: ३ वा १-५"><div class="hint" id="chHint"></div></div></div>
      <div class="field"><label>छोटो विवरण</label><input name="desc" maxlength="160" value="${esc(q.desc || "")}" placeholder="जस्तै: युवा संगतिको लागि"></div>
      <div class="grid2"><div class="field"><label>सुरु मिति/समय *</label><input name="start" type="datetime-local" value="${toLocalInput(start)}"></div>
      <div class="field"><label>अन्त्य मिति/समय *</label><input name="end" type="datetime-local" value="${toLocalInput(end)}"></div></div>
      <div class="grid2"><div class="field"><label>प्रत्येक व्यक्तिको समय सीमा (मिनेट) *</label><input name="duration" type="number" min="1" max="600" value="${q.durationMin}"></div>
      <div class="field"><label>सही उत्तर कहिले देखाउने?</label><select name="reveal">
        <option value="instant" ${q.reveal !== "after_end" ? "selected" : ""}>पेश गर्नेबित्तिकै</option>
        <option value="after_end" ${q.reveal === "after_end" ? "selected" : ""}>क्विज समाप्त भएपछि मात्र</option></select></div></div>
      <div class="grid2"><div class="field"><label>स्थिति</label><select name="status">
        <option value="draft" ${q.status === "draft" ? "selected" : ""}>ड्राफ्ट (लुकेको)</option>
        <option value="live" ${q.status === "live" ? "selected" : ""}>प्रकाशित (तालिका अनुसार खुल्ने)</option>
        <option value="closed" ${q.status === "closed" ? "selected" : ""}>बन्द</option></select></div>
      <div class="field" style="display:flex;align-items:flex-end"><label class="check"><input type="checkbox" name="shuffle" ${q.shuffle ? "checked" : ""}> प्रत्येकलाई प्रश्नको क्रम फरक</label></div></div>
    </div>
    <div class="card" style="border:2px solid #c9a227;background:linear-gradient(180deg,#fffaf0,#fff)">
      <h2 style="margin:0 0 4px;color:var(--navy)">✨ स्वतः प्रश्न बनाउनुहोस्</h2>
      <p class="muted" style="margin:0 0 12px;font-size:14px">माथि <b>बाइबल पुस्तक</b> र <b>अध्याय</b> छान्नुहोस्, अनि बटन थिच्नुहोस् — प्रश्न, ४ विकल्प र सही उत्तर आफैं तयार हुन्छन्।</p>
      <div class="grid2"><div class="field"><label>पद (ऐच्छिक)</label><input id="aiVerse" maxlength="30" placeholder="जस्तै: १-२० (खाली = पूरै अध्याय)"></div>
      <div class="field"><label>कठिनाइ</label><select id="aiLevel">
        <option value="mixed">मिश्रित (सजिलो + मध्यम + कठिन)</option><option value="easy">सजिलो (बालबालिका / नयाँ विश्वासी)</option>
        <option value="medium">मध्यम</option><option value="hard">कठिन (गहिरो अध्ययन)</option></select></div></div>
      <div class="grid2"><div class="field"><label>प्रश्न संख्या</label><input id="aiN" type="number" min="5" max="50" value="25"></div>
      <div class="field"><label>पहिलेका प्रश्न</label><select id="aiMode"><option value="replace">सबै बदल्ने</option><option value="add">पछाडि थप्ने</option></select></div></div>
      <details style="margin-bottom:10px"><summary style="cursor:pointer;font-size:14px">📖 अध्यायको नेपाली पाठ टाँस्नुहोस् (ऐच्छिक — झन् सही प्रश्नका लागि)</summary>
        <div class="field" style="margin-top:8px"><textarea id="aiText" rows="6" maxlength="60000" placeholder="बाइबलबाट अध्यायका पदहरू यहाँ टाँस्नुभयो भने प्रश्न ठीक यही पाठबाट मात्र बन्छन्।"></textarea></div></details>
      <button type="button" class="btn primary" data-act="ai-gen" style="width:100%">✨ <span id="aiBtnN">२५</span> प्रश्न स्वतः बनाउनुहोस्</button>
      <p class="muted" style="margin:8px 0 0;font-size:13px">⚠️ बनेका प्रश्न सुरक्षित गर्नुअघि एकपटक पढेर जाँच्नुहोस् — चाहेमा तल सम्पादन गर्न सकिन्छ।</p>
    </div>
    <h2 class="sec-t">प्रश्नहरू (<span id="qCount"></span>)</h2>
    <details class="bulk"><summary>📋 धेरै प्रश्न एकैपटक टाँस्नुहोस् (Bulk import)</summary>
      <p class="muted" style="font-size:14px">प्रत्येक प्रश्नबीच एउटा खाली लाइन छोड्नुहोस्। ढाँचा:</p>
      <pre>१. परमेश्वरले संसार कति दिनमा सृष्टि गर्नुभयो?
क) ४ दिन
ख) ६ दिन
ग) ७ दिन
घ) १० दिन
उत्तर: ख</pre>
      <div class="field"><textarea id="bulkTxt" rows="8" placeholder="यहाँ प्रश्नहरू टाँस्नुहोस्…"></textarea></div>
      <div class="row"><button type="button" class="btn sm primary" data-act="bulk-add">थप्नुहोस्</button><button type="button" class="btn sm ghost" data-act="bulk-replace">सबै बदल्नुहोस्</button></div>
    </details>
    <div id="qEd"></div>
    <div class="row"><button type="button" class="btn ghost" data-act="qe-add">＋ प्रश्न थप्नुहोस्</button>
      <span class="muted">संख्या मिलाउनुहोस्:</span><input id="qN" type="number" min="1" max="200" value="${Qs.length}" style="width:80px;padding:8px;border-radius:10px;border:1.5px solid var(--line)">
      <button type="button" class="btn sm ghost" data-act="qe-setn">मिलाउनुहोस्</button></div>
    <div class="sticky-save"><button type="button" class="btn ghost" data-act="ed-back">रद्द</button><button type="submit" class="btn primary">💾 सुरक्षित गर्नुहोस्</button></div>
  </form></main>`;
  const f = $("#ed");
  const chHint = () => { const o = f.book.selectedOptions[0]; $("#chHint").textContent = o?.dataset.ch ? `यस पुस्तकमा ${np(o.dataset.ch)} अध्याय छन्` : ""; };
  f.book.addEventListener("change", chHint); chHint();

  function drawQs() {
    $("#qCount").textContent = np(Qs.length); $("#qN").value = Qs.length;
    $("#qEd").innerHTML = Qs.map((x, i) => `<div class="qe" id="qe${i}"><div class="qe-h"><span>प्रश्न ${np(i + 1)}</span>
      <button type="button" class="btn sm ghost" data-act="qe-del" data-i="${i}">✕</button></div>
      <textarea data-qi="${i}" data-f="q" placeholder="प्रश्न लेख्नुहोस्…">${esc(x.q)}</textarea>
      ${x.options.map((o, j) => `<label class="qe-o ${x.a === j ? "right" : ""}"><input type="radio" name="a${i}" value="${j}" data-qi="${i}" ${x.a === j ? "checked" : ""} title="सही उत्तर">
        <span class="ol">${LET[j]}</span><input type="text" data-qi="${i}" data-f="o${j}" value="${esc(o)}" placeholder="विकल्प ${LET[j]}"></label>`).join("")}
      <div class="hint muted" style="font-size:13px;margin-top:6px">● सही उत्तरको गोलो छान्नुहोस्</div></div>`).join("");
  }
  $("#qEd").addEventListener("input", e => {
    const t = e.target, i = +t.dataset.qi; if (isNaN(i) || !Qs[i]) return;
    if (t.type === "radio") { Qs[i].a = +t.value; $$(".qe-o", $(`#qe${i}`)).forEach((l, j) => l.classList.toggle("right", j === Qs[i].a)); $(`#qe${i}`).classList.remove("bad"); return; }
    const fld = t.dataset.f; if (fld === "q") Qs[i].q = t.value; else if (fld?.startsWith("o")) Qs[i].options[+fld[1]] = t.value;
  });
  $("#qEd").addEventListener("change", e => { const t = e.target; if (t.type === "radio") { Qs[+t.dataset.qi].a = +t.value; } });
  A["qe-del"] = el => { if (Qs.length <= 1) return toast("कम्तीमा एउटा प्रश्न चाहिन्छ।", "warn"); Qs.splice(+el.dataset.i, 1); drawQs(); };
  A["qe-add"] = () => { Qs.push(blankQ()); drawQs(); $(`#qe${Qs.length - 1}`)?.scrollIntoView({ behavior: "smooth", block: "center" }); };
  A["qe-setn"] = () => { const n = Math.max(1, Math.min(200, parseInt($("#qN").value) || 25)); while (Qs.length < n) Qs.push(blankQ()); Qs.length = n; drawQs(); };
  const doBulk = replace => {
    const { out, errs } = parseBulk($("#bulkTxt").value);
    if (!out.length) return toast("कुनै प्रश्न पढ्न सकिएन। ढाँचा जाँच गर्नुहोस्।", "err");
    const filled = Qs.filter(x => x.q.trim() || x.options.some(o => o.trim()));
    Qs = replace ? out : [...filled, ...out];
    drawQs(); $("#bulkTxt").value = "";
    toast(`${np(out.length)} प्रश्न थपियो।${errs.length ? ` (${np(errs.length)} वटा ढाँचा मिलेन)` : ""}`, errs.length ? "warn" : "ok");
  };
  A["bulk-add"] = () => doBulk(false);
  A["bulk-replace"] = async () => { if (await confirmBox("सबै बदल्ने?", "अहिलेका सबै प्रश्न हटेर टाँसिएका प्रश्न मात्र रहनेछन्।", "बदल्नुहोस्", true)) doBulk(true); };
  A["ed-back"] = async () => { if (await confirmBox("फर्कने?", "सुरक्षित नगरेका परिवर्तन हराउनेछन्।", "फर्कनुहोस्")) renderAdmin("quizzes"); };

  /* ---- ✨ स्वतः प्रश्न ---- */
  $("#aiN").addEventListener("input", () => { $("#aiBtnN").textContent = np(clampN($("#aiN").value)); });
  A["ai-gen"] = async () => {
    const book = f.book.value, chapter = f.chapter.value.trim(), verse = $("#aiVerse").value.trim();
    const n = clampN($("#aiN").value), level = $("#aiLevel").value, mode = $("#aiMode").value, text = $("#aiText").value.trim();
    if (book !== "सम्पूर्ण बाइबल" && !chapter && !text) { f.chapter.focus(); return toast("कृपया अध्याय लेख्नुहोस् (जस्तै: ३ वा १-५)।", "warn"); }
    const maxCh = +(f.book.selectedOptions[0]?.dataset.ch || 0);
    const nums = toAscii(chapter).match(/\d+/g)?.map(Number) || [];
    if (maxCh && nums.some(c => c < 1 || c > maxCh)) return toast(`${book} मा ${np(maxCh)} अध्याय मात्र छन्।`, "warn");
    const filled = Qs.filter(x => x.q.trim() || x.options.some(o => o.trim()));
    if (mode === "replace" && filled.length && !(await confirmBox("प्रश्न बदल्ने?", `अहिलेका ${np(filled.length)} प्रश्न हटेर नयाँ ${np(n)} प्रश्न आउनेछन्।`, "बदल्नुहोस्", true))) return;
    busy(true, `✨ ${book} ${chapter ? "अध्याय " + chapter : ""} बाट ${np(n)} प्रश्न तयार हुँदैछ… (३०–६० सेकेन्ड)`);
    try {
      const out = await aiQuestions({ book, chapter, verse, level, text, n });
      Qs = mode === "replace" ? out : [...filled, ...out];
      drawQs();
      if (!f.title.value.trim()) f.title.value = `${book}${chapter ? " अध्याय " + chapter : ""}${verse ? ":" + verse : ""} क्विज`.slice(0, 100);
      busy(false);
      toast(out.length < n ? `${np(out.length)} प्रश्न मात्र बन्यो — बाँकी हातैले थप्नुहोस् वा फेरि थिच्नुहोस्।` : `${np(out.length)} प्रश्न तयार भयो! जाँचेर सुरक्षित गर्नुहोस्। ✅`, out.length < n ? "warn" : "ok");
      $("#qEd").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) {
      busy(false); console.error(e);
      const detail = String(e?.message || e?.code || e).replace(/\s+/g, " ").slice(0, 300);
      modal(`<h3>⚠️ स्वतः प्रश्न बन्न सकेन</h3><p>${esc(aiErrMsg(e))}</p>
        <p class="muted" style="font-size:13px">प्राविधिक विवरण (डेभलपरलाई पठाउनुहोस्):</p>
        <pre style="white-space:pre-wrap;word-break:break-word;font-size:12px;background:#f4f6fb;padding:10px;border-radius:10px;max-height:180px;overflow:auto">${esc(detail)}</pre>
        <div class="row end"><button class="btn primary" data-act="close">ठीक छ</button></div>`);
    }
  };
  drawQs();

  f.addEventListener("submit", async e => {
    e.preventDefault();
    const title = f.title.value.trim(), dur = parseInt(f.duration.value, 10);
    const sd = new Date(f.start.value), ed = new Date(f.end.value);
    if (title.length < 3) return toast("क्विजको शीर्षक लेख्नुहोस्।", "warn");
    if (isNaN(sd) || isNaN(ed)) return toast("सुरु र अन्त्य समय छान्नुहोस्।", "warn");
    if (ed <= sd) return toast("अन्त्य समय सुरु समयभन्दा पछि हुनुपर्छ।", "warn");
    if (!(dur >= 1 && dur <= 600)) return toast("समय सीमा १ देखि ६०० मिनेटसम्म हुनुपर्छ।", "warn");
    $$(".qe.bad").forEach(x => x.classList.remove("bad"));
    const bad = Qs.findIndex(x => !x.q.trim() || x.options.some(o => !o.trim()) || x.a < 0 || x.a > 3);
    if (bad >= 0) { const el = $(`#qe${bad}`); el.classList.add("bad"); el.scrollIntoView({ behavior: "smooth", block: "center" }); return toast(`प्रश्न ${np(bad + 1)} अपूर्ण छ (प्रश्न, ४ विकल्प र सही उत्तर चाहिन्छ)।`, "warn"); }
    busy(true, "क्विज सुरक्षित हुँदैछ…");
    try {
      const ref = qid ? doc(db, "quizzes", qid) : doc(collection(db, "quizzes"));
      const b = writeBatch(db);
      const meta = {
        title, book: f.book.value, chapter: f.chapter.value.trim(), desc: f.desc.value.trim(),
        startAt: Timestamp.fromDate(sd), endAt: Timestamp.fromDate(ed), durationMin: dur, count: Qs.length,
        shuffle: f.shuffle.checked, reveal: f.reveal.value, status: f.status.value, updatedAt: serverTimestamp()
      };
      if (!qid) Object.assign(meta, { createdAt: serverTimestamp(), createdBy: me.uid });
      b.set(ref, meta, { merge: true });
      b.set(doc(db, "papers", ref.id), { questions: Qs.map(x => ({ q: x.q.trim(), options: x.options.map(o => o.trim()) })) });
      b.set(doc(db, "keys", ref.id), { answers: Qs.map(x => x.a) });
      await b.commit();
      busy(false); toast("क्विज सुरक्षित भयो! ✅", "ok"); renderAdmin("quizzes");
    } catch (er) { busy(false); onErr(er); }
  });
}

/* ===================== ✨ AI प्रश्न निर्माण (Firebase AI Logic + Gemini) ===================== */
const AI_MODEL = "gemini-3.5-flash-lite";
const clampN = v => Math.max(5, Math.min(50, parseInt(toAscii(String(v))) || 25));
const toAscii = s => String(s).replace(/[०-९]/g, d => NPD.indexOf(d));
let aiModel = null;
async function getAiModel() {
  if (aiModel) return aiModel;
  const { getAI, getGenerativeModel, GoogleAIBackend } = await import("https://www.gstatic.com/firebasejs/12.4.0/firebase-ai.js");
  const ai = getAI(fb, { backend: new GoogleAIBackend() });
  aiModel = getGenerativeModel(ai, {
    model: AI_MODEL,
    generationConfig: { responseMimeType: "application/json", temperature: 0.7 },
    systemInstruction: "You are a careful Nepali Bible teacher who writes Bible quiz questions for a Nepali church. You only ask about facts that are clearly stated in the given Bible passage. You write everything in correct, natural Nepali (Devanagari) using names and terms as they appear in the Nepali Bible (पवित्र बाइबल)."
  });
  return aiModel;
}
const LEVEL_TXT = { mixed: "a mix: about 40% easy, 40% medium, 20% hard", easy: "easy (for children and new believers)", medium: "medium", hard: "hard (detailed study questions)" };
function aiPrompt({ book, chapter, verse, level, text, n, avoid }) {
  const scope = book === "सम्पूर्ण बाईबल" ? "the whole Bible (mix Old and New Testament)" : `the book "${book}"${chapter ? `, chapter(s) ${chapter}` : ""}${verse ? `, verse(s) ${verse}` : ""}`;
  return `Create exactly ${n} multiple-choice quiz questions from ${scope} of the Nepali Bible.
${text ? `Use ONLY this passage text as the source:\n"""\n${text.slice(0, 60000)}\n"""\n` : ""}
Rules:
- Everything (question, options, reference) must be in Nepali Devanagari script; use Nepali digits (०-९).
- Each question has exactly 4 options. Exactly ONE is correct according to the passage.
- The 3 wrong options must be similar and believable (same type: names vs names, numbers vs numbers, places vs places), taken from the same book where possible.
- Do NOT use "माथिका सबै", "कुनै पनि होइन", or trick wording. Keep options short.
- Cover the passage from beginning to end; no two questions about the same fact.
- Difficulty: ${LEVEL_TXT[level] || LEVEL_TXT.mixed}.
- "ref" is the verse reference, e.g. "उत्पत्ति १:३".
${avoid?.length ? `- Do NOT repeat these questions:\n${avoid.map(x => "  * " + x).join("\n")}` : ""}
Return ONLY JSON: {"questions":[{"q":"...","options":["...","...","...","..."],"answer":0,"ref":"..."}]} where "answer" is the 0-based index of the correct option.`;
}
function aiClean(raw, seen) {
  let data; try { data = JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch { return []; }
  const list = Array.isArray(data) ? data : data?.questions || [];
  const out = [];
  for (const x of list) {
    const q = String(x?.q || "").trim(), ref = String(x?.ref || "").trim();
    const opts = Array.isArray(x?.options) ? x.options.map(o => String(o ?? "").trim().replace(/^[(\[]?\s*([कखगघ]|[a-dA-D])\s*[)\].।:\-]\s*/, "")) : [];
    const a = Number(x?.answer);
    if (!q || opts.length !== 4 || opts.some(o => !o) || new Set(opts).size !== 4 || !(a >= 0 && a <= 3)) continue;
    const k = q.replace(/\s+/g, ""); if (seen.has(k)) continue; seen.add(k);
    // सही उत्तरको स्थान अनियमित बनाउने (सधैं "क" नपरोस्)
    const order = seededShuffle([0, 1, 2, 3], (Math.random() * 4294967296) >>> 0);
    out.push({ q: (ref && !q.includes(ref) ? `${q} (${ref})` : q).slice(0, 500), options: order.map(i => opts[i].slice(0, 200)), a: order.indexOf(a) });
  }
  return out;
}
async function aiQuestions(opt) {
  const model = await getAiModel();
  const seen = new Set(), out = [];
  for (let tries = 0; tries < 3 && out.length < opt.n; tries++) {
    const need = opt.n - out.length;
    const res = await model.generateContent(aiPrompt({ ...opt, n: need, avoid: out.map(x => x.q).slice(-40) }));
    out.push(...aiClean(res.response.text(), seen).slice(0, need));
  }
  if (!out.length) throw new Error("empty");
  return out;
}
function aiErrMsg(e) {
  const m = String(e?.message || e?.code || e);
  if (/api-not-enabled|not been used|SERVICE_DISABLED|firebasevertexai|firebaseml|PERMISSION_DENIED|403/i.test(m)) return "Firebase Console मा \"AI Logic\" (Gemini Developer API) सक्रिय गर्नुहोस्, अनि फेरि प्रयास गर्नुहोस्।";
  if (/429|quota|RESOURCE_EXHAUSTED/i.test(m)) return "AI को दैनिक/मिनेट सीमा पुग्यो। एक-दुई मिनेटपछि फेरि प्रयास गर्नुहोस्।";
  if (/network|fetch|Failed to fetch|unavailable/i.test(m)) return "इन्टरनेट जडान जाँच गर्नुहोस्।";
  if (/empty/.test(m)) return "प्रश्न बन्न सकेन। अध्याय जाँचेर फेरि प्रयास गर्नुहोस्।";
  return "स्वतः प्रश्न बनाउन समस्या आयो। फेरि प्रयास गर्नुहोस्।";
}

function parseBulk(txt) {
  const MAP = { "क": 0, "ख": 1, "ग": 2, "घ": 3, a: 0, b: 1, c: 2, d: 3, "1": 0, "2": 1, "3": 2, "4": 3, "१": 0, "२": 1, "३": 2, "४": 3 };
  const blocks = txt.replace(/\r/g, "").split(/\n\s*\n/).map(b => b.split("\n").map(l => l.trim()).filter(Boolean)).filter(b => b.length);
  const out = [], errs = [];
  blocks.forEach((b, bi) => {
    if (b.length < 5) { errs.push(bi + 1); return; }
    const q = b[0].replace(/^प्रश्न\s*[0-9०-९]*\s*[:：.।)\-]?\s*/, "").replace(/^[0-9०-९]+\s*[.)।:\-]\s*/, "").trim();
    const opts = b.slice(1, 5).map(l => l.replace(/^[(\[]?\s*([कखगघ]|[a-dA-D]|[1-4१-४])\s*[)\].।:\-]\s*/, "").trim());
    const al = b.slice(5).find(l => /^(उत्तर|सही|answer|ans)/i.test(l));
    let a = -1;
    if (al) { const m = al.replace(/^(सही\s*उत्तर|उत्तर|सही|answer|ans)\s*[:：\-=]?\s*[(\[]?\s*/i, ""); const ch = m.charAt(0).toLowerCase(); if (ch in MAP) a = MAP[ch]; }
    if (!q || opts.some(o => !o)) errs.push(bi + 1); else out.push({ q, options: opts, a });
  });
  return { out, errs };
}

/* ---- नतिजा (एडमिन) ---- */
function adminResults() {
  const R = { quizzes: [], quiz: null, key: null, paper: null, subs: [], atts: {}, users: {} };
  $("#ap").innerHTML = `<div class="toolbar"><div class="field"><label>क्विज छान्नुहोस्</label><select id="rq"><option value="">— लोड हुँदैछ —</option></select></div></div><div id="rBody"></div>`;
  let innerSubs = [];
  const stopInner = () => { innerSubs.forEach(u => u()); innerSubs = []; };
  subs.push(() => stopInner());
  subs.push(onSnapshot(collection(db, "quizzes"), s => {
    R.quizzes = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => ms(b.startAt) - ms(a.startAt));
    const sel = $("#rq"), cur = ADM.resultsQuiz || sel.value;
    sel.innerHTML = `<option value="">— क्विज छान्नुहोस् —</option>` + R.quizzes.map(q => `<option value="${q.id}" ${q.id === cur ? "selected" : ""}>${esc(q.title)} (${fmtDate(q.startAt)})</option>`).join("");
    if (cur && R.quiz?.id !== cur) load(cur);
    if (!cur) $("#rBody").innerHTML = `<div class="empty">माथिबाट क्विज छान्नुहोस्।</div>`;
  }, onErr));
  $("#rq").addEventListener("change", e => { ADM.resultsQuiz = e.target.value; e.target.value ? load(e.target.value) : ($("#rBody").innerHTML = ""); });

  async function load(qid) {
    stopInner(); ADM.resultsQuiz = qid;
    R.quiz = R.quizzes.find(q => q.id === qid) || { id: qid }; R.subs = []; R.atts = {};
    $("#rBody").innerHTML = `<div class="skeleton"></div>`;
    try {
      const [k, p] = await Promise.all([getDoc(doc(db, "keys", qid)), getDoc(doc(db, "papers", qid))]);
      R.key = k.data()?.answers || []; R.paper = p.data()?.questions || [];
    } catch (e) { return onErr(e); }
    innerSubs.push(onSnapshot(query(collection(db, "submissions"), where("quizId", "==", qid)), s => { R.subs = s.docs.map(d => ({ id: d.id, ...d.data() })); draw(); }, onErr));
    innerSubs.push(onSnapshot(query(collection(db, "attempts"), where("quizId", "==", qid)), s => { R.atts = Object.fromEntries(s.docs.map(d => [d.data().uid, d.data()])); draw(); }, onErr));
  }
  function rows() {
    return R.subs.map(s => {
      const r = score(s.answers, R.key), a = R.atts[s.uid];
      return { ...s, ...r, taken: a ? ms(s.submittedAt) - ms(a.startedAt) : null };
    }).sort((x, y) => y.c - x.c || (x.taken ?? 9e15) - (y.taken ?? 9e15));
  }
  function draw() {
    const q = R.quiz, rs = rows(), started = Object.keys(R.atts).length;
    const avg = rs.length ? Math.round(rs.reduce((t, r) => t + r.pct, 0) / rs.length) : 0;
    const top = rs[0]?.pct ?? 0;
    $("#rBody").innerHTML = `
      <div class="stats"><div class="stat n"><b>${np(started)}</b><span>सुरु गरेका</span></div><div class="stat gr"><b>${np(rs.length)}</b><span>पेश गरेका</span></div>
      <div class="stat g"><b>${np(avg)}%</b><span>औसत अंक</span></div><div class="stat r"><b>${np(top)}%</b><span>उच्चतम</span></div></div>
      <div class="toolbar" style="margin-top:16px"><div class="muted">📖 ${esc(bookLabel(q))} · ❓ ${np(R.key.length)} प्रश्न · 🗓 ${fmtDate(q.startAt)} → ${fmtDate(q.endAt)}</div>
      <button class="btn gold" data-act="pdf-all" ${rs.length ? "" : "disabled"}>📄 PDF रिपोर्ट</button></div>
      ${rs.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>क्रम</th><th>नाम</th><th>ठेगाना</th><th>सही</th><th>प्रतिशत</th><th>लागेको समय</th><th>ट्याब छोडेको</th><th>कार्य</th></tr></thead><tbody>
      ${rs.map((r, i) => `<tr><td><span class="rank ${i < 3 ? "r" + (i + 1) : ""}">${np(i + 1)}</span></td><td><b>${esc(r.name)}</b>${r.auto ? `<div class="muted" style="font-size:12px">स्वतः पेश</div>` : ""}</td>
        <td>${esc(r.address)}</td><td><b>${np(r.c)}</b>/${np(r.n)}</td><td><b>${np(r.pct)}%</b><div class="pct-bar"><div style="width:${r.pct}%;background:var(--${r.pct >= 80 ? "green" : r.pct >= 50 ? "gold" : "red"})"></div></div></td>
        <td>${r.taken != null ? fmtDur(r.taken) : "—"}</td><td>${r.tabSwitches ? `<span class="badge b-blocked">⚠ ${np(r.tabSwitches)}</span>` : "—"}</td>
        <td><div class="row" style="flex-wrap:nowrap"><button class="btn sm primary" data-act="r-view" data-uid="${r.uid}">हेर्नुहोस्</button>
        <button class="btn sm ghost" data-act="r-retake" data-uid="${r.uid}" title="फेरि खेल्न दिने">↻</button></div></td></tr>`).join("")}
      </tbody></table></div>` : `<div class="empty">अहिलेसम्म कसैले पेश गरेका छैनन्।</div>`}
      ${started > rs.length ? `<h2 class="sec-t">अहिले खेल्दै (पेश नगरेका)</h2><div class="list">${Object.values(R.atts).filter(a => !R.subs.find(s => s.uid === a.uid)).map(a => `<div class="urow"><div class="avatar">${esc(initials(a.name))}</div><div class="grow"><b>${esc(a.name)}</b><div class="muted" style="font-size:14px">सुरु: ${fmtDate(a.startedAt)}</div></div>
        <button class="btn sm ghost" data-act="r-reset" data-uid="${a.uid}">↻ रिसेट</button></div>`).join("")}</div>` : ""}`;
  }
  A["r-view"] = el => {
    const r = rows().find(x => x.uid === el.dataset.uid); if (!r) return;
    modal(`<div class="row" style="justify-content:space-between"><h3>${esc(r.name)}</h3><span class="badge b-${pctClass(r.pct) === "good" ? "live" : pctClass(r.pct) === "mid" ? "upcoming" : "blocked"}">${np(r.c)}/${np(r.n)} · ${np(r.pct)}%</span></div>
      <p class="muted" style="margin-top:0">📍 ${esc(r.address)} · पेश: ${fmtDate(r.submittedAt)}${r.tabSwitches ? ` · ⚠ ट्याब छोडेको ${np(r.tabSwitches)} पटक` : ""}</p>
      <div class="list">${reviewHTML(R.paper, R.key, r.answers)}</div>
      <div class="row end" style="margin-top:14px"><button class="btn ghost" data-act="close">बन्द</button><button class="btn gold" data-act="pdf-one" data-uid="${r.uid}">📄 PDF</button></div>`);
  };
  const resetUser = async (uid, msg) => {
    if (!await confirmBox("फेरि खेल्न दिने?", msg, "हो, रिसेट गर्नुहोस्", true)) return;
    try { const b = writeBatch(db); b.delete(doc(db, "submissions", `${R.quiz.id}_${uid}`)); b.delete(doc(db, "attempts", `${R.quiz.id}_${uid}`)); await b.commit(); toast("रिसेट भयो। अब उहाँले फेरि खेल्न सक्नुहुन्छ।", "ok"); } catch (e) { onErr(e); }
  };
  A["r-retake"] = el => resetUser(el.dataset.uid, "यो व्यक्तिको पेश गरेको नतिजा मेटिनेछ र क्विज खुला भएसम्म फेरि खेल्न सक्नुहुनेछ।");
  A["r-reset"] = el => resetUser(el.dataset.uid, "यो व्यक्तिको सुरु भएको क्विज रिसेट हुनेछ (समय फेरि सुरुबाट)।");
  A["pdf-all"] = () => {
    const q = R.quiz, rs = rows(), avg = rs.length ? Math.round(rs.reduce((t, r) => t + r.pct, 0) / rs.length) : 0;
    makePdf(`${pdfHead("बाइबल क्विज नतिजा प्रतिवेदन")}
      <div class="pdf-meta"><div><b>क्विज:</b> ${esc(q.title)}</div><div><b>पुस्तक:</b> ${esc(bookLabel(q))}</div>
      <div><b>मिति:</b> ${fmtDate(q.startAt)} → ${fmtDate(q.endAt)}</div><div><b>प्रश्न संख्या:</b> ${np(R.key.length)}</div></div>
      <div class="pdf-sum"><div><b>${np(rs.length)}</b>सहभागी</div><div><b>${np(avg)}%</b>औसत</div><div><b>${np(rs[0]?.pct ?? 0)}%</b>उच्चतम</div><div><b>${np(rs.filter(r => r.pct >= 50).length)}</b>५०% भन्दा माथि</div></div>
      <table><thead><tr><th>क्रम</th><th>नाम</th><th>ठेगाना</th><th>सही</th><th>गलत</th><th>छुटेको</th><th>प्रतिशत</th><th>समय</th></tr></thead><tbody>
      ${rs.map((r, i) => `<tr><td>${np(i + 1)}</td><td><b>${esc(r.name)}</b></td><td>${esc(r.address)}</td><td>${np(r.c)}</td><td>${np(r.w)}</td><td>${np(r.s)}</td><td><b>${np(r.pct)}%</b></td><td>${r.taken != null ? fmtDur(r.taken) : "—"}</td></tr>`).join("")}
      </tbody></table>${pdfFoot()}`, `Bible-Quiz-Report-${safeName(q.title)}.pdf`);
  };
  A["pdf-one"] = el => {
    const r = rows().find(x => x.uid === el.dataset.uid), q = R.quiz; if (!r) return;
    makePdf(`${pdfHead("व्यक्तिगत नतिजा")}
      <div class="pdf-meta"><div><b>नाम:</b> ${esc(r.name)}</div><div><b>ठेगाना:</b> ${esc(r.address)}</div>
      <div><b>क्विज:</b> ${esc(q.title)}</div><div><b>पुस्तक:</b> ${esc(bookLabel(q))}</div></div>
      <div class="pdf-sum"><div><b>${np(r.c)}/${np(r.n)}</b>सही</div><div><b>${np(r.w)}</b>गलत</div><div><b>${np(r.s)}</b>छुटेको</div><div><b>${np(r.pct)}%</b>प्रतिशत</div></div>
      ${reviewHTML(R.paper, R.key, r.answers)}${pdfFoot()}`, `Result-${safeName(r.name)}.pdf`);
  };
}
const safeName = s => String(s || "report").replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 40);
const pdfHead = t => `<div class="pdf-head"><img src="${esc(CHURCH.logo)}" alt=""><div><div class="n">${esc(CHURCH.name)}</div><div>${esc(CHURCH.nameEn)}</div><div class="a">${esc(CHURCH.address)}</div></div></div><div class="pdf-title">${esc(t)}</div>`;
const pdfFoot = () => `<div class="pdf-foot"><span>तयार मिति: ${fmtDate(new Date())}</span><span>Developed by ${esc(DEVELOPER.name)} · ${esc(DEVELOPER.phone)}</span></div>`;
async function makePdf(html, filename) {
  if (!window.html2pdf) return toast("PDF लाइब्रेरी लोड भएन। इन्टरनेट जाँच गर्नुहोस्।", "err");
  const el = document.createElement("div"); el.className = "pdf-page"; el.innerHTML = html;
  busy(true, "PDF बन्दैछ…");
  try {
    await window.html2pdf().set({
      margin: [8, 10, 10, 10], filename, image: { type: "jpeg", quality: 0.96 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
      jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
      pagebreak: { mode: ["css", "legacy"], avoid: ["tr", ".rv", ".pdf-sum"] }
    }).from(el).save();
    toast("PDF डाउनलोड भयो।", "ok");
  } catch (e) { console.error(e); toast("PDF बनाउन सकिएन।", "err"); } finally { busy(false); }
}

/* ---- प्रयोगकर्ता व्यवस्थापन ---- */
function adminUsers() {
  let users = [];
  $("#ap").innerHTML = `<div class="toolbar"><div class="field"><label>खोज्नुहोस्</label><input id="uSearch" placeholder="नाम, ठेगाना, फोन वा इमेल…"></div>
    <div class="muted" id="uCount"></div></div><div id="uList" class="list"><div class="skeleton"></div></div>`;
  const draw = () => {
    const t = ($("#uSearch").value || "").toLowerCase().trim();
    const list = users.filter(u => !t || [u.name, u.address, u.phone, u.email].some(v => String(v || "").toLowerCase().includes(t)));
    $("#uCount").textContent = `जम्मा ${np(users.length)} जना · एडमिन ${np(users.filter(u => u.role === "admin").length)} · रोकिएका ${np(users.filter(u => u.blocked).length)}`;
    $("#uList").innerHTML = list.length ? list.map(u => {
      const self = u.id === me.uid;
      return `<div class="urow"><div class="avatar">${esc(initials(u.name))}</div><div class="grow"><b>${esc(u.name)}</b>
        ${u.role === "admin" ? ` <span class="badge b-admin">एडमिन</span>` : ""}${u.blocked ? ` <span class="badge b-blocked">रोकिएको</span>` : ""}${self ? ` <span class="badge">तपाईं</span>` : ""}
        <div class="muted" style="font-size:14px">📍 ${esc(u.address)}${u.phone ? ` · 📞 ${esc(u.phone)}` : ""}<br>✉ ${esc(u.email)} · दर्ता: ${fmtDate(u.createdAt)}</div></div>
        ${self ? "" : `<div class="row">
          <button class="btn sm ${u.blocked ? "success" : "ghost"}" data-act="u-block" data-id="${u.id}" data-v="${u.blocked ? 0 : 1}">${u.blocked ? "✔ खोल्नुहोस्" : "⛔ रोक्नुहोस्"}</button>
          <button class="btn sm ghost" data-act="u-role" data-id="${u.id}" data-v="${u.role === "admin" ? "user" : "admin"}">${u.role === "admin" ? "एडमिन हटाउनुहोस्" : "★ एडमिन बनाउनुहोस्"}</button>
          <button class="btn sm danger" data-act="u-del" data-id="${u.id}">🗑</button></div>`}</div>`;
    }).join("") : `<div class="empty">कोही भेटिएन।</div>`;
  };
  $("#uSearch").addEventListener("input", draw);
  subs.push(onSnapshot(collection(db, "users"), s => { users = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => ms(b.createdAt) - ms(a.createdAt)); draw(); }, onErr));
}
A["u-block"] = async el => {
  const block = el.dataset.v === "1";
  if (!await confirmBox(block ? "प्रयोगकर्ता रोक्ने?" : "प्रयोगकर्ता खोल्ने?", block ? "उहाँ तुरुन्तै बाहिर निस्कनुहुनेछ र क्विज खेल्न पाउनुहुने छैन।" : "उहाँ फेरि लगइन गरेर क्विज खेल्न सक्नुहुनेछ।", block ? "रोक्नुहोस्" : "खोल्नुहोस्", block)) return;
  try { await updateDoc(doc(db, "users", el.dataset.id), { blocked: block }); toast("परिवर्तन भयो।", "ok"); } catch (e) { onErr(e); }
};
A["u-role"] = async el => {
  const mk = el.dataset.v === "admin";
  if (!await confirmBox(mk ? "एडमिन बनाउने?" : "एडमिन हटाउने?", mk ? "उहाँले सबै क्विज, नतिजा र प्रयोगकर्ता नियन्त्रण गर्न सक्नुहुनेछ।" : "उहाँ साधारण प्रयोगकर्ता बन्नुहुनेछ।", "हो")) return;
  try { await updateDoc(doc(db, "users", el.dataset.id), { role: el.dataset.v }); toast("परिवर्तन भयो।", "ok"); } catch (e) { onErr(e); }
};
A["u-del"] = async el => {
  if (!await confirmBox("प्रोफाइल मेटाउने?", "यो व्यक्तिको प्रोफाइल मेटिनेछ। (पूर्ण रूपमा रोक्न \"रोक्नुहोस्\" प्रयोग गर्नु राम्रो हुन्छ।)", "मेटाउनुहोस्", true)) return;
  try { await deleteDoc(doc(db, "users", el.dataset.id)); toast("प्रोफाइल मेटाइयो।", "ok"); } catch (e) { onErr(e); }
};
