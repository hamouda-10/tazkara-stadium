import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

/* ============================================================
   تذكرة — ديمو حجز تذاكر استاد القاهرة الدولي
   واجهة عربية RTL + خريطة استاد ثلاثية الأبعاد
   ============================================================ */

/* ---------------- أدوات ---------------- */
const AR = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
const toAr = (v) => String(v).replace(/[0-9]/g, (d) => AR[+d]);
const num = (n) => toAr(Number(n).toLocaleString('en-US'));
const money = (n) => num(n) + ' جنيه';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, cls, html) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
};
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967295;
}

/* ---------------- بيانات المباراة والاستاد ---------------- */
const MATCH = {
  comp: 'الدوري المصري الممتاز · الجولة 12',
  home: { name: 'الأهلي', short: 'أ' },
  away: { name: 'الزمالك', short: 'ز' },
  date: 'الجمعة 18 ديسمبر 2026',
  time: '8:00 مساءً',
  venue: 'استاد القاهرة الدولي',
  city: 'المدينة الرياضية · القاهرة'
};

const ROWS = 9;
const SEATS_PER_ROW = 12;
const MAX_SEATS = 4;
const FEE = 20; // رسوم خدمة لكل تذكرة

const G = { RX0: 84, RZ0: 61, RX_STEP: 1.05, RZ_STEP: 0.86, RISE: 0.82 };

/* ثلاثة أدوار متراكبة + صناديق ضيافة بين الأرضي والثاني */
const DECKS = {
  lower: { rx: 0,   rz: 0,   y: 0.9,  rows: 9, spc: 12, label: 'الدور الأرضي' },
  vip:   { rx: 8.6, rz: 7.0, y: 8.9,  rows: 4, spc: 10, label: 'صناديق الضيافة' },
  mid:   { rx: 13.6,rz: 11.0,y: 11.4, rows: 9, spc: 12, label: 'الدور الثاني' },
  upper: { rx: 28.0,rz: 22.8,y: 22.6, rows: 9, spc: 12, label: 'الدور الثالث' }
};

const STAND_DEFS = [
  /* الدور الأرضي */
  { id: 'w',   code: 101, name: 'المقصورة الرئيسية', sub: 'الدور الأرضي · مسقوف', price: 1200, prefix: 'غ', gate: 'A', tier: 'lower', blocks: 8, a0: 136, a1: 224, color: '#f7d060' },
  { id: 'e',   code: 102, name: 'المدرج الشرقي',     sub: 'الدور الأرضي · في الشمس', price: 700, prefix: 'ش', gate: 'B', tier: 'lower', blocks: 8, a0: -44, a1: 44,  color: '#7fb2f7' },
  { id: 's',   code: 103, name: 'المدرج الجنوبي',    sub: 'الدور الأرضي',           price: 450, prefix: 'ج', gate: 'D', tier: 'lower', blocks: 8, a0: 48,  a1: 132, color: '#8de0b6' },
  { id: 'n',   code: 104, name: 'المدرج الشمالي',    sub: 'الدور الأرضي',           price: 450, prefix: 'ب', gate: 'C', tier: 'lower', blocks: 8, a0: 228, a1: 316, color: '#f2a3a3' },
  /* صناديق الضيافة */
  { id: 'vip', code: 301, name: 'صناديق الضيافة',    sub: 'بين الأرضي والثاني · خلف زجاج', price: 3500, prefix: 'ض', gate: 'V', tier: 'vip', blocks: 6, a0: 143, a1: 217, color: '#ffd88a' },
  /* الدور الثاني */
  { id: 'w2',  code: 111, name: 'المدرج الغربي',     sub: 'الدور الثاني · مسقوف',   price: 900, prefix: 'غ٢', gate: 'A', tier: 'mid', blocks: 8, a0: 136, a1: 224, color: '#e7c06a' },
  { id: 'e2',  code: 112, name: 'المدرج الشرقي',     sub: 'الدور الثاني',           price: 550, prefix: 'ش٢', gate: 'B', tier: 'mid', blocks: 8, a0: -44, a1: 44,  color: '#6f9fe0' },
  { id: 's2',  code: 113, name: 'المدرج الجنوبي',    sub: 'الدور الثاني',           price: 350, prefix: 'ج٢', gate: 'D', tier: 'mid', blocks: 8, a0: 48,  a1: 132, color: '#79c9a2' },
  { id: 'n2',  code: 114, name: 'المدرج الشمالي',    sub: 'الدور الثاني',           price: 350, prefix: 'ب٢', gate: 'C', tier: 'mid', blocks: 8, a0: 228, a1: 316, color: '#dd9090' },
  /* الدور الثالث */
  { id: 'w3',  code: 121, name: 'الدرجة الثالثة غرب', sub: 'الدور الثالث · أعلى المدرج', price: 400, prefix: 'ع.غ', gate: 'A', tier: 'upper', blocks: 8, a0: 136, a1: 224, color: '#c9a8f2' },
  { id: 'e3',  code: 122, name: 'الدرجة الثالثة شرق', sub: 'الدور الثالث',           price: 300, prefix: 'ع.ش', gate: 'B', tier: 'upper', blocks: 8, a0: -44, a1: 44,  color: '#a8c4f2' },
  { id: 's3',  code: 123, name: 'الدرجة الثالثة جنوب', sub: 'الدور الثالث',          price: 175, prefix: 'ع.ج', gate: 'F', tier: 'upper', blocks: 8, a0: 52,  a1: 128, color: '#f2cf9a' },
  { id: 'n3',  code: 124, name: 'الدرجة الثالثة شمال', sub: 'الدور الثالث',          price: 175, prefix: 'ع.ب', gate: 'E', tier: 'upper', blocks: 8, a0: 232, a1: 308, color: '#e9b0c8' }
];

const D2R = Math.PI / 180;

const STANDS = STAND_DEFS.map((def) => {
  const deck = DECKS[def.tier] || DECKS.lower;
  const rows = deck.rows, spc = deck.spc;
  const span = (def.a1 - def.a0) * D2R;
  const gap = 0.028;
  const bw = (span - gap * (def.blocks - 1)) / def.blocks;
  const blocks = [];
  for (let b = 0; b < def.blocks; b++) {
    const a0 = def.a0 * D2R + b * (bw + gap);
    const a1 = a0 + bw;
    const seats = [];
    let avail = 0;
    for (let r = 1; r <= rows; r++) {
      for (let s = 1; s <= spc; s++) {
        const id = `${def.id}-${b + 1}-${r}-${s}`;
        const sold = hash(id) < 0.22;
        if (!sold) avail++;
        seats.push({ id, row: r, num: s, sold, standId: def.id, blockId: `${def.id}-${b + 1}` });
      }
    }
    blocks.push({ id: `${def.id}-${b + 1}`, idx: b, name: `${def.prefix}${toAr(b + 1)}`, a0, a1, seats, avail });
  }
  return { ...def, rows, spc, deck, a0: def.a0 * D2R, a1: def.a1 * D2R, blocks, total: blocks.reduce((acc, bl) => acc + bl.avail, 0) };
});

const STAND_BY_ID = Object.fromEntries(STANDS.map((s) => [s.id, s]));

/* ---------------- الحالة ---------------- */
const state = {
  step: 'stand',          // stand | block | seat | pay
  standId: null,
  blockId: null,
  selected: new Map(),    // seatId -> { seat, stand, block }
  holdEnds: 0,
  hoverSeatId: null,
  viewMode: 'map',      // map | seat
  focusSeatId: null,
  lookYaw: 0,
  lookPitch: 0,
  fovTarget: 42
};

const getStand = (id) => STAND_BY_ID[id] || null;
const getBlock = (standId, blockId) => {
  const st = getStand(standId);
  return st ? st.blocks.find((b) => b.id === blockId) || null : null;
};
const selectedList = () => [...state.selected.values()];
const totalPrice = () => selectedList().reduce((acc, it) => acc + it.stand.price + FEE, 0);

/* ============================================================
   الواجهة السينمائية: شريط علوي هادي وشريط سفلي فيه السعر والشراء
   ============================================================ */
const ui = {
  labels: $('#labels'),
  toast: $('#toast'),
  hint: $('#hint'),
  seatTip: $('#seatTip'),
  secNum: $('#secNum'),
  secRow: $('#secRow'),
  secName: $('#secName'),
  viewLine: $('#viewLine'),
  buy: $('#buyBtn'),
  buyPrice: $('#buyPrice'),
  pick: $('#pickBtn'),
  grid: $('#gridBtn')
};

let toastTimer = 0;
function toast(msg) {
  ui.toast.textContent = msg;
  ui.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 2600);
}

function currentSeat() {
  if (!state.focusSeatId) return null;
  const idx = seatIndexById.get(state.focusSeatId);
  return idx == null ? null : seatList[idx];
}

function renderChrome() {
  const st = getStand(state.standId);
  const bl = state.blockId ? getBlock(state.standId, state.blockId) : null;
  const seat = currentSeat();
  const sel = selectedList();

  ui.secNum.textContent = st ? String(st.code) : '—';
  if (seat) ui.secRow.textContent = `صف ${toAr(seat.row)} · كرسي ${toAr(seat.num)}`;
  else if (st && bl) ui.secRow.textContent = 'اختار كرسي';
  else if (st) ui.secRow.textContent = 'اختار بلوك';
  else ui.secRow.textContent = 'اختار مدرجك';

  ui.secName.textContent = st ? (bl ? `${st.name} · بلوك ${bl.name}` : st.name) : 'استاد القاهرة الدولي';
  const isVip = st && st.tier === 'vip';
  ui.viewLine.textContent = seat
    ? (isVip
      ? `منظر من الصندوق خلف الزجاج · بوفيه وشاشة ومدخل خاص وجرسون`
      : `منظر من الصف ${toAr(seat.row)}، كرسي ${toAr(seat.num)}`)
    : 'اضغط على كرسي تشوف المنظر منه';

  ui.buy.disabled = sel.length === 0;
  ui.buyPrice.textContent = sel.length ? money(totalPrice()) : '—';
  ui.pick.hidden = state.step === 'stand' && state.viewMode === 'map';
  ui.grid.hidden = !(bl && state.viewMode === 'map');
  ui.hint.hidden = state.viewMode === 'seat' || state.step !== 'stand';
}

/* شبكة الكراسي في شيت سفلي (اختيار دقيق للموبايل) */
function renderSeatSheet() {
  const st = getStand(state.standId);
  const bl = getBlock(state.standId, state.blockId);
  const body = $('#bsBody');
  if (!st || !bl) { body.replaceChildren(); return; }
  $('#bsTitle').textContent = `${st.name} · بلوك ${bl.name}`;

  const mapWrap = el('div', 'seatmap-wrap');
  const map = el('div', 'seatmap');
  map.appendChild(el('div', 'screen-bar', 'ناحية الملعب'));
  for (let r = 1; r <= st.rows; r++) {
    const row = el('div', 'srow');
    row.appendChild(el('span', 'rn', `ص${toAr(r)}`));
    for (let s = 1; s <= st.spc; s++) {
      const seat = bl.seats.find((x) => x.row === r && x.num === s);
      const b = el('button', 'seat');
      b.type = 'button';
      b.dataset.seat = seat.id;
      b.textContent = toAr(s);
      if (seat.sold) {
        b.classList.add('sold');
        b.disabled = true;
        b.setAttribute('aria-label', `صف ${toAr(r)} كرسي ${toAr(s)}، محجوز`);
      } else {
        b.setAttribute('aria-label', `صف ${toAr(r)} كرسي ${toAr(s)}، ${num(st.price)} جنيه`);
        b.addEventListener('click', () => { toggleSeat(seat); renderSeatSheet(); });
      }
      if (state.selected.has(seat.id)) b.classList.add('sel');
      row.appendChild(b);
    }
    map.appendChild(row);
  }
  mapWrap.appendChild(map);

  const legend = el('div', 'seat-legend');
  legend.innerHTML = `
    <span><i style="background:#1b1b26;border:1px solid #2b2b3d"></i>متاح</span>
    <span><i style="background:#f7d060"></i>مختار</span>
    <span><i style="background:#141420;border:1px solid #1d1d29"></i>محجوز</span>`;

  body.replaceChildren(mapWrap, legend,
    el('p', 'note', `سعر الكرسي ${num(st.price)} جنيه + ${num(FEE)} جنيه رسوم خدمة · الحد الأقصى ${num(MAX_SEATS)} كراسي · بوابة ${st.gate}`));
}

/* ============================================================
   المشهد ثلاثي الأبعاد
   ============================================================ */
const holder = $('#canvasHolder');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,
  window.matchMedia('(max-width: 760px)').matches ? 1.5 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.32;
holder.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x0a0a12, 420, 900);
const NIGHT = { lights:{}, mats:{}, pts:{}, sprites:[], flood:[], sky:{} };
const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 2200);

const SEAT_COLORS = {
  avail: new THREE.Color('#3f4a6b'),
  dim: new THREE.Color('#232734'),
  sold: new THREE.Color('#1b1e29'),
  sel: new THREE.Color('#f7d060'),
  hover: new THREE.Color('#6b7aa6')
};
/* ألوان المدرجات زي الاستادات الحقيقية: بلوكات أحمر وأزرق وأبيض */
const SEAT_PALETTE = {
  red: new THREE.Color('#b8352a'),
  red2: new THREE.Color('#9a2f27'),
  blue: new THREE.Color('#2b4a8f'),
  blue2: new THREE.Color('#27406f'),
  white: new THREE.Color('#cdd2d8'),
  gold: new THREE.Color('#d9b263')
};
const CLOTH_TONES = [
  [.09, .11, .17], [.15, .16, .19], [.21, .14, .12], [.11, .15, .13], [.29, .30, .33],
  [.35, .19, .19], [.13, .19, .29], [.41, .39, .35], [.24, .09, .09], [.08, .09, .10],
  [.33, .26, .16], [.18, .22, .28]
];
const HAIR_TONES = [
  [.06, .05, .04], [.11, .08, .05], [.19, .13, .08], [.29, .21, .12],
  [.05, .05, .06], [.37, .31, .23], [.14, .10, .07]
];
const STAND_SEAT_TONE = {
  w: 'red', e: 'blue', s: 'red2', n: 'white',
  vip: 'gold',
  w2: 'red2', e2: 'blue2', s2: 'white', n2: 'red',
  w3: 'blue', e3: 'white', s3: 'blue2', n3: 'red2'
};

function rowRadii(stand, row) {
  const d = (stand && stand.deck) || DECKS.lower;
  return {
    rx: G.RX0 + d.rx + (row - 1) * G.RX_STEP,
    rz: G.RZ0 + d.rz + (row - 1) * G.RZ_STEP,
    y: d.y + (row - 1) * G.RISE
  };
}

/* --- أرضية الملعب --- */
function pitchTexture() {
  const M = 16, W = 105 * M, H = 68 * M;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#43b46b');
  grad.addColorStop(0.5, '#38a45c');
  grad.addColorStop(1, '#2f9250');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  const bands = 22;
  for (let i = 0; i < bands; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,.095)' : 'rgba(0,0,0,.085)';
    g.fillRect(i * W / bands, 0, W / bands, H);
  }
  /* قصّة ناعمة عبر عرض الملعب */
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,.022)' : 'rgba(0,0,0,.022)';
    g.fillRect(0, i * H / 8, W, H / 8);
  }
  g.strokeStyle = 'rgba(255,255,255,.86)';
  g.lineWidth = 0.17 * M;
  const m = 0.7 * M;
  const rect = (x, y, w, h) => { g.strokeRect(m + x * M, m + y * M, w * M, h * M); };
  const circle = (x, y, r, a0 = 0, a1 = Math.PI * 2) => {
    g.beginPath(); g.arc(m + x * M, m + y * M, r * M, a0, a1); g.stroke();
  };
  rect(0, 0, 103.6, 66.6);
  g.beginPath(); g.moveTo(m + 51.8 * M, m); g.lineTo(m + 51.8 * M, m + 66.6 * M); g.stroke();
  circle(51.8, 33.3, 9.15);
  g.fillStyle = 'rgba(255,255,255,.9)';
  g.beginPath(); g.arc(m + 51.8 * M, m + 33.3 * M, 0.32 * M, 0, Math.PI * 2); g.fill();
  rect(0, 12.98, 16.5, 40.32);
  rect(0, 24.14, 5.5, 18.32);
  rect(87.1, 12.98, 16.5, 40.32);
  rect(98.1, 24.14, 5.5, 18.32);
  g.beginPath(); g.arc(m + 11 * M, m + 33.3 * M, 0.28 * M, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(m + 92.6 * M, m + 33.3 * M, 0.28 * M, 0, Math.PI * 2); g.fill();
  circle(11, 33.3, 9.15, -Math.PI * 0.34, Math.PI * 0.34);
  circle(92.6, 33.3, 9.15, Math.PI * 0.66, Math.PI * 1.34);
  circle(0, 0, 1, 0, Math.PI / 2);
  circle(103.6, 0, 1, Math.PI / 2, Math.PI);
  circle(0, 66.6, 1, -Math.PI / 2, 0);
  circle(103.6, 66.6, 1, Math.PI, Math.PI * 1.5);
  const vig = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,.28)');
  g.fillStyle = vig; g.fillRect(0, 0, W, H);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

function ellipseRing(rxIn, rzIn, rxOut, rzOut, mat, y) {
  const shape = new THREE.Shape();
  shape.absellipse(0, 0, rxOut, rzOut, 0, Math.PI * 2, false, 0);
  const hole = new THREE.Path();
  hole.absellipse(0, 0, rxIn, rzIn, 0, Math.PI * 2, true, 0);
  shape.holes.push(hole);
  const geo = new THREE.ShapeGeometry(shape, 128);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = y || 0;
  return mesh;
}

function ellipseSurface(profile, a0, a1, segs, mat) {
  const pos = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const a = a0 + (a1 - a0) * i / segs;
    const c = Math.cos(a), s = Math.sin(a);
    for (const p of profile) pos.push((G.RX0 + p[0]) * c, p[2], (G.RZ0 + p[1]) * s);
  }
  const P = profile.length;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < P - 1; j++) {
      const a = i * P + j, b = a + 1, c2 = (i + 1) * P + j, d = c2 + 1;
      idx.push(a, c2, b, b, c2, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const uv = [];
  for (let i = 0; i <= segs; i++) {
    for (let j = 0; j < P; j++) uv.push(i / segs, j / (P - 1));
  }
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function standProfile(stand) {
  const d = stand.deck || DECKS.lower;
  const pts = [];
  if (stand.tier === 'lower') {
    pts.push([0, 0, 0]);
    pts.push([0, 0, 0.85]);
  } else {
    pts.push([d.rx - 1.3, d.rz - 1.1, d.y - 3.6]);
    pts.push([d.rx - 1.3, d.rz - 1.1, d.y - 0.1]);
  }
  for (let r = 1; r <= stand.rows; r++) {
    const rr = rowRadii(stand, r);
    const drx = rr.rx - G.RX0, drz = rr.rz - G.RZ0;
    const y = rr.y - 0.24;
    pts.push([drx - G.RX_STEP * 0.52, drz - G.RZ_STEP * 0.52, y]);
    pts.push([drx + G.RX_STEP * 0.52, drz + G.RZ_STEP * 0.52, y]);
    pts.push([drx + G.RX_STEP * 0.52, drz + G.RZ_STEP * 0.52, y + G.RISE]);
  }
  const last = rowRadii(stand, stand.rows);
  pts.push([last.rx - G.RX0 + 1.6, last.rz - G.RZ0 + 1.4, last.y + G.RISE + 1.9]);
  return pts;
}

let seatMesh = null;
const seatList = [];   // instanceIndex -> seat
const seatIndexById = new Map();

/* ============================================================
   الصوت: همهمة جمهور حية مربوطة بحركة الكاميرا
   ============================================================ */
const SND = {
  ctx: null, master: null, crowd: null, started: false, motion: 0,
  on: (localStorage.getItem('tazkara-sound') !== 'off')
};

function noiseBuffer(ctx, secs) {
  const n = Math.floor(ctx.sampleRate * secs);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return buf;
}

function sndStart() {
  if (SND.started || !SND.on) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  let ctx;
  try { ctx = new AC(); } catch (e) { return; }
  SND.ctx = ctx;
  SND.master = ctx.createGain();
  SND.master.gain.value = 0;
  SND.master.connect(ctx.destination);
  const buf = noiseBuffer(ctx, 3);
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 560; bp.Q.value = .5;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
  const g = ctx.createGain(); g.gain.value = .55;
  src.connect(bp); bp.connect(lp); lp.connect(g); g.connect(SND.master);
  const src2 = ctx.createBufferSource(); src2.buffer = buf; src2.loop = true;
  src2.playbackRate.value = 1.83;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2400;
  const g2 = ctx.createGain(); g2.gain.value = .1;
  src2.connect(hp); hp.connect(g2); g2.connect(SND.master);
  const lfo = ctx.createOscillator(); lfo.frequency.value = .055;
  const lfoG = ctx.createGain(); lfoG.gain.value = .16;
  lfo.connect(lfoG); lfoG.connect(g.gain); lfo.start();
  src.start(); src2.start();
  SND.crowd = g;
  SND.started = true;
  SND.master.gain.setTargetAtTime(SND.on ? .4 : 0, ctx.currentTime, .6);
  if (ctx.state === 'suspended') ctx.resume();
}

let sndWhooshAt = 0;
function sndWhoosh(strength) {
  if (!SND.started || !SND.on || !SND.ctx) return;
  const ctx = SND.ctx, now = ctx.currentTime;
  if (now - sndWhooshAt < .22) return;
  sndWhooshAt = now;
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx, .35);
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.1;
  bp.frequency.setValueAtTime(320, now);
  bp.frequency.exponentialRampToValueAtTime(1500, now + .3);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(Math.min(.22, .05 + strength * .2), now + .07);
  g.gain.exponentialRampToValueAtTime(0.0001, now + .34);
  src.connect(bp); bp.connect(g); g.connect(SND.master);
  src.start(now); src.stop(now + .36);
}

function sndCheer() {
  if (!SND.started || !SND.on || !SND.ctx) return;
  const ctx = SND.ctx, now = ctx.currentTime;
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx, 1.4);
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = .8;
  bp.frequency.setValueAtTime(420, now);
  bp.frequency.linearRampToValueAtTime(1250, now + .5);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(.26, now + .18);
  g.gain.linearRampToValueAtTime(.15, now + .7);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
  src.connect(bp); bp.connect(g); g.connect(SND.master);
  src.start(now); src.stop(now + 1.35);
}

function sndSetOn(on) {
  SND.on = on;
  try { localStorage.setItem('tazkara-sound', on ? 'on' : 'off'); } catch (e) {}
  const b = document.getElementById('soundBtn');
  if (b) {
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.classList.toggle('off', !on);
    const ic = b.querySelector('span');
    if (ic) ic.textContent = on ? '\u266A' : '\u2715';
  }
  if (on) {
    sndStart();
    if (SND.ctx && SND.master) {
      if (SND.ctx.state === 'suspended') SND.ctx.resume();
      SND.master.gain.setTargetAtTime(.4, SND.ctx.currentTime, .5);
    }
  } else if (SND.ctx && SND.master) {
    SND.master.gain.setTargetAtTime(0, SND.ctx.currentTime, .25);
  }
}

/* مستوى الصوت بيطلع مع حركة الكاميرا */
function sndUpdate(speed) {
  if (!SND.started || !SND.ctx) return;
  const m = clamp(speed / 55, 0, 1);
  SND.motion = m;
  const target = SND.on ? (.12 + m * .62) : 0;
  SND.master.gain.setTargetAtTime(target, SND.ctx.currentTime, .3);
}

function buildStadium() {
  /* أرضية خلفية */
  const groundTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(256, 256, 40, 256, 256, 256);
    rg.addColorStop(0, 'rgba(30,32,46,1)');
    rg.addColorStop(.55, 'rgba(17,18,27,.92)');
    rg.addColorStop(1, 'rgba(10,10,16,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 512, 512);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(300, 64).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: groundTex, transparent: true, roughness: 1, metalness: 0, depthWrite: false })
  );
  ground.position.y = -0.06;
  scene.add(ground);

  /* مدرج خرساني خارجي */
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x14141d, roughness: 1 });
  NIGHT.mats.apron = apronMat;
  const apron = ellipseRing(G.RX0 - 6, G.RZ0 - 5, G.RX0 + 44, G.RZ0 + 38, apronMat, 0.02);
  scene.add(apron);

  /* مضمار الجري */
  const track = ellipseRing(70, 48, 82, 59.4,
    new THREE.MeshStandardMaterial({ color: 0x7a3a30, roughness: .95 }), 0.03);
  scene.add(track);

  /* الملعب */
  const pitchTex = pitchTexture();
  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(105, 68).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      map: pitchTex, emissiveMap: pitchTex, emissive: 0xffffff, emissiveIntensity: .42,
      color: 0xd8d8d8, roughness: .92, metalness: 0
    })
  );
  pitch.position.y = 0.06;
  NIGHT.mats.pitch = pitch.material;
  scene.add(pitch);

  /* حافة إعلانية مضيئة حول الملعب */
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x1b1b26, emissive: 0xf7d060, emissiveIntensity: .55, roughness: .6 });
  const led = ellipseRing(83.6, 60.9, 84.6, 61.7, ledMat, 0.9);
  scene.add(led);

  /* جسم المدرجات */
  const bowlMat = new THREE.MeshStandardMaterial({ color: 0x707786, emissive: 0x232b3a, emissiveIntensity: .55, roughness: .95, metalness: .03, side: THREE.DoubleSide });
  NIGHT.mats.bowl = bowlMat;
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x2a2e3f, emissive: 0xf7d060, emissiveIntensity: .5, roughness: .6, side: THREE.DoubleSide });
  STANDS.forEach((stand) => {
    const shell = ellipseSurface(standProfile(stand), stand.a0, stand.a1, 26, bowlMat);
    scene.add(shell);
    const last = rowRadii(stand, stand.rows);
    const drx = last.rx - G.RX0 + 1.6, drz = last.rz - G.RZ0 + 1.4;
    const yTop = last.y + G.RISE + 1.9;
    const edge = ellipseSurface([
      [drx - 0.2, drz - 0.2, yTop],
      [drx + 0.9, drz + 0.8, yTop]
    ], stand.a0, stand.a1, 22, edgeMat);
    scene.add(edge);
  });

  /* جدار داخلي داكن يسدّ فراغات الزوايا بين المدرجات (كان بيبان منه ضوء الواجهة) */
  const gapWall = ellipseSurface([[36.9, 30.9, 0], [36.9, 30.9, 30.2]], 0, Math.PI * 2, 160,
    new THREE.MeshStandardMaterial({ color: 0x0b0c11, roughness: .95, metalness: .05, side: THREE.DoubleSide }));
  scene.add(gapWall);

  /* الكراسي */
  const total = STANDS.reduce((acc, s) => acc + s.blocks.length * s.rows * s.spc, 0);
  const seatGeo = new THREE.BoxGeometry(1, 0.32, 0.74);
  const seatMat = new THREE.MeshStandardMaterial({ roughness: .72, metalness: .06 });
  seatMesh = new THREE.InstancedMesh(seatGeo, seatMat, total);
  seatMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  const dummy = new THREE.Object3D();
  let i = 0;
  STANDS.forEach((stand) => {
    stand.blocks.forEach((bl) => {
      const dA = (bl.a1 - bl.a0) / stand.spc;
      for (let r = 1; r <= stand.rows; r++) {
        const rr = rowRadii(stand, r);
        for (let s = 1; s <= stand.spc; s++) {
          const seat = bl.seats[(r - 1) * stand.spc + (s - 1)];
          const a = bl.a0 + dA * (s - 0.5);
          const cos = Math.cos(a), sin = Math.sin(a);
          const px = rr.rx * cos, pz = rr.rz * sin;
          const tx = -rr.rx * sin, tz = rr.rz * cos;
          const tl = Math.hypot(tx, tz) || 1;
          const ang = Math.atan2(-tz / tl, tx / tl);
          const arc = Math.hypot(rr.rx * sin, rr.rz * cos) * dA;
          dummy.position.set(px, rr.y + 0.18, pz);
          dummy.rotation.set(0, ang, 0);
          dummy.scale.set(Math.max(0.42, arc * 0.8), 1, 1);
          dummy.updateMatrix();
          seatMesh.setMatrixAt(i, dummy.matrix);
          seatMesh.setColorAt(i, SEAT_COLORS.avail);
          seat.p = { x: px, y: rr.y + 0.34, z: pz };
          seat.t = { x: px, z: pz, y: rr.y, ang, w: Math.max(0.42, arc * 0.8) };
          const tone = STAND_SEAT_TONE[stand.id] || 'blue';
          const base = SEAT_PALETTE[tone].clone();
          const j = ((hash(seat.id) - .5) * .16);
          base.offsetHSL(0, 0, j);
          seat.base = base;
          seat.inst = i;
          seatList[i] = seat;
          seatIndexById.set(seat.id, i);
          i++;
        }
      }
    });
  });
  seatMesh.instanceMatrix.needsUpdate = true;
  if (seatMesh.instanceColor) seatMesh.instanceColor.needsUpdate = true;
  scene.add(seatMesh);

  /* صناديق الضيافة: زجاج + إطار ذهبي + فواصل + إضاءة دافئة */
  const vipStand = STAND_BY_ID['vip'];
  if (vipStand) {
    const dv = DECKS.vip;
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xcfe2ff, transparent: true, opacity: .17, roughness: .04, metalness: .1,
      side: THREE.DoubleSide, depthWrite: false
    });
    const front = ellipseSurface([
      [dv.rx - 1.15, dv.rz - 0.95, dv.y - 0.3],
      [dv.rx - 1.15, dv.rz - 0.95, dv.y + 3.7]
    ], vipStand.a0, vipStand.a1, 44, glassMat);
    scene.add(front);
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0x2a2418, emissive: 0xffd88a, emissiveIntensity: .95, roughness: .45, metalness: .7, side: THREE.DoubleSide
    });
    const rail = ellipseSurface([
      [dv.rx - 1.55, dv.rz - 1.3, dv.y + 3.6],
      [dv.rx - 1.12, dv.rz - 0.92, dv.y + 3.85]
    ], vipStand.a0, vipStand.a1, 44, goldMat);
    scene.add(rail);
    const sill = ellipseSurface([
      [dv.rx - 1.5, dv.rz - 1.25, dv.y - 0.5],
      [dv.rx - 1.1, dv.rz - 0.9, dv.y - 0.28]
    ], vipStand.a0, vipStand.a1, 44, goldMat);
    scene.add(sill);
    const mullGeo = new THREE.BoxGeometry(0.34, 4.1, 0.3);
    const mull = new THREE.InstancedMesh(mullGeo, goldMat, 26);
    const md = new THREE.Object3D();
    for (let i = 0; i < 26; i++) {
      const a = vipStand.a0 + (vipStand.a1 - vipStand.a0) * (i / 25);
      const rx = G.RX0 + dv.rx - 1.12, rz = G.RZ0 + dv.rz - 0.92;
      md.position.set(rx * Math.cos(a), dv.y + 1.75, rz * Math.sin(a));
      md.rotation.set(0, Math.atan2(-rz * Math.sin(a), rx * Math.cos(a)), 0);
      md.updateMatrix();
      mull.setMatrixAt(i, md.matrix);
    }
    scene.add(mull);
    const vipLight = new THREE.PointLight(0xffd9a0, 240, 90, 2);
    const va = (vipStand.a0 + vipStand.a1) / 2;
    vipLight.position.set((G.RX0 + dv.rx) * Math.cos(va), dv.y + 3.2, (G.RZ0 + dv.rz) * Math.sin(va));
    scene.add(vipLight);
  }

  /* أبراج الكشافات */
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x2a2a38, roughness: .7, metalness: .5 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xffe9a8, emissiveIntensity: 1.5, roughness: .4 });
  NIGHT.mats.lamp = lampMat;
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    rg.addColorStop(0, 'rgba(255,242,200,.95)');
    rg.addColorStop(.35, 'rgba(255,226,150,.35)');
    rg.addColorStop(1, 'rgba(255,220,140,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sz], k) => {
    const px = sx * (G.RX0 + 50), pz = sz * (G.RZ0 + 44);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 54, 8), mastMat);
    mast.position.set(px, 27, pz);
    scene.add(mast);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(7.4, 2.6, 1.0),
      new THREE.MeshStandardMaterial({ color: 0xd9dde3, roughness: .45, metalness: .35,
        emissive: 0xffe9b8, emissiveIntensity: .35 }));
    housing.position.set(px, 54, pz);
    housing.lookAt(0, 4, 0);
    scene.add(housing);
    const head = new THREE.Mesh(new THREE.BoxGeometry(9.0, 2.8, 0.4), lampMat);
    head.position.set(px, 54, pz);
    head.lookAt(0, 4, 0);
    head.translateZ(0.85);
    head.lookAt(0, 4, 0);
    scene.add(head);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .85 }));
    glow.scale.set(38, 38, 1);
    glow.position.set(px, 54.5, pz);
    scene.add(glow);
    NIGHT.sprites.push(glow);
    if (k < 2) {
      const pl = new THREE.PointLight(0xfff0c8, 1100, 460, 2);
      pl.position.set(px * 0.72, 60, pz * 0.72);
      scene.add(pl);
      NIGHT.flood.push(pl);
    }
  });

  /* إضاءة عامة */
  const amb = new THREE.AmbientLight(0x6b5c6a, 1.15);
  scene.add(amb);
  const hemi = new THREE.HemisphereLight(0x9a6a5c, 0x0a0a12, 1.05);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xffc79a, 2.15);
  dir.position.set(-170, 95, 215);
  scene.add(dir);
  const fill = new THREE.DirectionalLight(0x8aa6e0, .7);
  fill.position.set(-90, 80, -80);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffb178, 1.5);
  rim.position.set(-40, 30, 120);
  scene.add(rim);
  Object.assign(NIGHT.lights, { amb, hemi, dir, fill, rim });
}

/* --- تلوين الكراسي حسب الحالة --- */
function paintSeats() {
  if (!seatMesh) return;
  const step = state.step;
  for (let i = 0; i < seatList.length; i++) {
    const seat = seatList[i];
    let col;
    if (state.selected.has(seat.id)) col = SEAT_COLORS.sel;
    else if (seat.sold) col = SEAT_COLORS.sold;
    else if (step !== 'stand' && seat.standId !== state.standId) col = SEAT_COLORS.dim;
    else if (step === 'seat' && seat.blockId !== state.blockId) col = SEAT_COLORS.dim;
    else if (state.hoverSeatId === seat.id) col = SEAT_COLORS.hover;
    else col = seat.base || SEAT_COLORS.avail;
    seatMesh.setColorAt(i, col);
  }
  if (seatMesh.instanceColor) seatMesh.instanceColor.needsUpdate = true;
}

/* ============================================================
   الكاميرا والتفاعل
   ============================================================ */
const cam = {
  pos: new THREE.Vector3(0, 140, 200),
  tgt: new THREE.Vector3(0, 3, 0),
  wPos: new THREE.Vector3(0, 140, 200),
  wTgt: new THREE.Vector3(0, 3, 0)
};
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function standAnchor(stand) {
  const a = (stand.a0 + stand.a1) / 2;
  const rr = rowRadii(stand, 5);
  return new THREE.Vector3(rr.rx * Math.cos(a), rr.y + 3.4, rr.rz * Math.sin(a));
}
function blockAnchor(stand, bl) {
  const a = (bl.a0 + bl.a1) / 2;
  const rr = rowRadii(stand, 5);
  return new THREE.Vector3(rr.rx * Math.cos(a), rr.y + 2.8, rr.rz * Math.sin(a));
}
function outward(angle) {
  return new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)).normalize();
}

const VIEW = {
  overview() {
    const aspect = camera.aspect || 1.2;
    const fov = (camera.fov * Math.PI) / 180;
    const dV = 250 / (2 * Math.tan(fov / 2));
    const dH = 268 / (2 * Math.tan(fov / 2) * aspect);
    const portrait = aspect < 0.9;
    const d = Math.max(dV, dH * (portrait ? 0.88 : 1));
    const dir = new THREE.Vector3(0.46, 0.33, 0.82).normalize();
    return { pos: dir.multiplyScalar(d), tgt: new THREE.Vector3(0, portrait ? 6 : 34, 0) };
  },
  stand(stand) {
    const a = (stand.a0 + stand.a1) / 2;
    const anchor = standAnchor(stand);
    const dir = outward(a).multiplyScalar(-1);
    return {
      tgt: anchor.clone().add(new THREE.Vector3(0, 2, 0)),
      pos: anchor.clone().add(dir.multiplyScalar(74)).add(new THREE.Vector3(0, 40, 0))
    };
  },
  block(stand, bl) {
    const a = (bl.a0 + bl.a1) / 2;
    const anchor = blockAnchor(stand, bl);
    const dir = outward(a).multiplyScalar(-1);
    return {
      tgt: anchor.clone().add(new THREE.Vector3(0, 1, 0)),
      pos: anchor.clone().add(dir.multiplyScalar(33)).add(new THREE.Vector3(0, 17, 0))
    };
  }
};

const _eye = new THREE.Vector3();
function seatEye(seat) {
  const a = Math.atan2(seat.p.z / G.RZ0, seat.p.x / G.RX0);
  const inward = outward(a).multiplyScalar(-1);
  return _eye.set(seat.p.x + inward.x * 0.95, seat.p.y + 1.16, seat.p.z + inward.z * 0.95);
}
function seatCamera(seat) {
  const eye = seatEye(seat).clone();
  const dir = new THREE.Vector3(-eye.x, 0.5 - eye.y, -eye.z).normalize();
  const yaw = state.lookYaw, pitch = state.lookPitch;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const dx = dir.x * cy - dir.z * sy;
  const dz = dir.x * sy + dir.z * cy;
  const dy = clamp(dir.y + pitch, -0.5, 0.5);
  const tgt = new THREE.Vector3(eye.x + dx * 60, eye.y + dy * 60, eye.z + dz * 60);
  return { pos: eye, tgt };
}

function enterSeatView(seat) {
  if (!seat) return;
  state.viewMode = 'seat';
  state.focusSeatId = seat.id;
  state.lookYaw = 0;
  state.lookPitch = 0;
  state.fovTarget = 58;
  crowdSeatHidden(seat, true);
  document.body.classList.add('seatmode');
  const v = seatCamera(seat);
  setView(v);
  renderChrome();
  renderLabels();
  ui.hint.hidden = true;
  ui.seatTip.hidden = true;
}
function exitSeatView() {
  if (state.viewMode !== 'seat') return;
  resetAll();
}
function setView(v, instant) {
  cam.wPos.copy(v.pos);
  cam.wTgt.copy(v.tgt);
  if (instant) { cam.pos.copy(v.pos); cam.tgt.copy(v.tgt); }
}
function orbit(dx, dy) {
  const off = cam.wPos.clone().sub(cam.wTgt);
  const sph = new THREE.Spherical().setFromVector3(off);
  sph.theta -= dx * 0.0055;
  sph.phi = clamp(sph.phi + dy * 0.0042, 0.1, Math.PI * 0.49);
  sph.radius = clamp(sph.radius, 40, 320);
  cam.wPos.copy(cam.wTgt).add(new THREE.Vector3().setFromSpherical(sph));
}
function zoom(factor) {
  const off = cam.wPos.clone().sub(cam.wTgt);
  const len = clamp(off.length() * factor, 40, 320);
  cam.wPos.copy(cam.wTgt).add(off.normalize().multiplyScalar(len));
}

/* --- التسميات فوق المشهد --- */
let labelNodes = [];
function renderLabels() {
  ui.labels.replaceChildren();
  labelNodes = [];
  if (state.viewMode === 'seat') { updateLabels(); return; }
  if (state.step === 'stand') {
    STANDS.forEach((stand) => {
      const node = el('button', 'lbl');
      node.type = 'button';
      node.dataset.stand = stand.id;
      node.innerHTML = `${stand.name}<small>${num(stand.price)} ج</small>`;
      node.addEventListener('click', (e) => { e.stopPropagation(); selectStand(stand.id); });
      node.addEventListener('mouseenter', () => setHotStand(stand.id));
      node.addEventListener('mouseleave', () => setHotStand(null));
      ui.labels.appendChild(node);
      labelNodes.push({ node, pos: standAnchor(stand), kind: 'stand', id: stand.id });
    });
  } else if (state.step === 'block') {
    const stand = getStand(state.standId);
    if (stand) {
      stand.blocks.forEach((bl) => {
        const node = el('button', 'lbl');
        node.type = 'button';
        node.dataset.block = bl.id;
        node.innerHTML = `${bl.name}<small>${num(bl.avail)}</small>`;
        node.addEventListener('click', (e) => { e.stopPropagation(); selectBlock(bl.id); });
        node.addEventListener('mouseenter', () => setHotBlock(bl.id));
        node.addEventListener('mouseleave', () => setHotBlock(null));
        ui.labels.appendChild(node);
        labelNodes.push({ node, pos: blockAnchor(stand, bl), kind: 'block', id: bl.id });
      });
    }
  }
  updateLabels();
}
function updateLabels() {
  if (!labelNodes.length) return;
  const w = holder.clientWidth, h = holder.clientHeight;
  const v = new THREE.Vector3();
  const order = labelNodes
    .map((l) => {
      v.copy(l.pos).project(camera);
      return { l, x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, z: v.z };
    })
    .sort((a, b) => a.z - b.z);
  const placed = [];
  const camDist = camera.position.length();
  const farAerial = state.viewMode === 'map' && camDist > 210;
  order.forEach((it) => {
    const node = it.l.node;
    const pinned0 = node.classList.contains('hot') || node.classList.contains('picked');
    if (farAerial && !pinned0) { node.style.display = 'none'; return; }
    const onScreen = it.z < 1 && it.x > -40 && it.x < w + 40 && it.y > -30 && it.y < h + 30;
    if (!onScreen) { node.style.display = 'none'; return; }
    node.style.display = '';
    node.style.left = it.x + 'px';
    node.style.top = it.y + 'px';
    const bw = node.offsetWidth || 92, bh = node.offsetHeight || 26;
    const box = { x0: it.x - bw / 2, y0: it.y - bh / 2, x1: it.x + bw / 2, y1: it.y + bh / 2 };
    const pinned = node.classList.contains('hot') || node.classList.contains('picked');
    const clash = placed.some((b) => box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0);
    if (clash && !pinned) { node.style.display = 'none'; return; }
    placed.push(box);
  });
}
function setHotStand(id) {
  state.hotStand = id;
  labelNodes.forEach((l) => {
    if (l.kind !== 'stand') return;
    l.node.classList.toggle('hot', l.id === id);
  });
}
function setHotBlock(id) {
  state.hotBlock = id;
  labelNodes.forEach((l) => {
    if (l.kind !== 'block') return;
    l.node.classList.toggle('hot', l.id === id);
  });
}

/* --- اختيار من المشهد --- */
const raycaster = new THREE.Raycaster();
function pickSeatAt(clientX, clientY) {
  const rect = holder.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const ndc = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1
  );
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObject(seatMesh, false);
  if (!hits.length) return null;
  return seatList[hits[0].instanceId] || null;
}

function hoverSeat(id) {
  if (state.hoverSeatId === id) return;
  state.hoverSeatId = id;
  paintSeats();
  if (!id) { ui.seatTip.hidden = true; return; }
  const seat = seatList[seatIndexById.get(id)];
  if (state.step === 'seat' && seat && seat.blockId === state.blockId) {
    const st = getStand(seat.standId);
    ui.seatTip.hidden = false;
    ui.seatTip.textContent = `صف ${toAr(seat.row)} · كرسي ${toAr(seat.num)} · ${num(st.price)} جنيه`;
  } else {
    ui.seatTip.hidden = true;
  }
}

/* ============================================================
   التنقل بين الخطوات
   ============================================================ */
const HOLD_MS = 15 * 60 * 1000;
let holdTimer = 0;

function startHold() {
  state.holdEnds = Date.now() + HOLD_MS;
  clearInterval(holdTimer);
  holdTimer = setInterval(tickHold, 1000);
  tickHold();
}
function stopHold() {
  state.holdEnds = 0;
  clearInterval(holdTimer);
}
function updateHoldLabel() {
  if (!state.holdEnds) return;
  const left = Math.max(0, state.holdEnds - Date.now());
  const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
  void m; void s;
}
function tickHold() {
  if (!state.holdEnds) return;
  updateHoldLabel();
  if (Date.now() >= state.holdEnds) {
    stopHold();
    state.selected.clear();
    renderChrome(); renderSeatSheet();
    paintSeats();
    toast('انتهت مدة حجز الكراسي، اختار تاني');
  }
}

function selectStand(id) {
  const stand = getStand(id);
  if (!stand) return;
  exitSeatView();
  state.standId = id;
  state.blockId = null;
  state.step = 'block';
  setView(VIEW.stand(stand));
  renderChrome();
  renderLabels();
  paintSeats();
  ui.hint.textContent = 'اضغط على البلوك اللي عايزه';
}

function selectBlock(id) {
  const stand = getStand(state.standId);
  const bl = getBlock(state.standId, id);
  if (!stand || !bl) return;
  exitSeatView();
  state.blockId = id;
  state.step = 'seat';
  setView(VIEW.block(stand, bl));
  renderChrome();
  renderLabels();
  paintSeats();
  ui.hint.textContent = 'اضغط على الكرسي في الخريطة · اختار لحد ٤ كراسي';
}

function goBack() {
  if (state.viewMode === 'seat') { exitSeatView(); return; }
  if (state.step === 'seat') {
    state.step = 'block';
    setView(VIEW.stand(getStand(state.standId)));
    ui.hint.textContent = 'اضغط على البلوك اللي عايزه';
  } else if (state.step === 'block') {
    state.step = 'stand';
    state.standId = null;
    state.blockId = null;
    setView(VIEW.overview());
    ui.hint.textContent = 'اسحب لتدوير الاستاد · اضغط على المدرج اللي عايزه';
  }
  renderChrome();
  renderLabels();
  paintSeats();
}

function toggleSeat(seat) {
  if (!seat) return;
  sndCheer();
  if (seat.sold) { toast('الكرسي ده محجوز'); return; }
  if (state.selected.has(seat.id)) {
    state.selected.delete(seat.id);
  } else {
    if (state.selected.size >= MAX_SEATS) {
      toast(`الحد الأقصى ${num(MAX_SEATS)} كراسي في الحجز الواحد`);
      return;
    }
    const firstSel = state.selected.values().next().value;
    if (firstSel && firstSel.seat.blockId !== seat.blockId) {
      toast('الحجز الواحد من بلوك واحد · امسح كراسي البلوك التاني الأول');
      return;
    }
    state.selected.set(seat.id, {
      seat,
      stand: getStand(seat.standId),
      block: getBlock(seat.standId, seat.blockId)
    });
  }
  state.focusSeatId = state.selected.has(seat.id) ? seat.id : state.focusSeatId;
  if (state.selected.size && !state.holdEnds) startHold();
  if (!state.selected.size) stopHold();
  const btn = $('#bsBody').querySelector(`[data-seat="${seat.id}"]`);
  if (btn) btn.classList.toggle('sel', state.selected.has(seat.id));
  paintSeats();
  renderChrome();
  if (!$('#seatSheet').hidden) renderSeatSheet();
}

function resetAll() {
  const prev = state.focusSeatId ? seatList[seatIndexById.get(state.focusSeatId)] : null;
  if (prev) crowdSeatHidden(prev, false);
  state.viewMode = 'map';
  state.focusSeatId = null;
  state.fovTarget = 42;
  document.body.classList.remove('seatmode');
  ui.hint.hidden = false;
  state.step = 'stand';
  state.standId = null;
  state.blockId = null;
  state.selected.clear();
  state.hoverSeatId = null;
  stopHold();
  closeModal('checkoutModal');
  closeModal('ticketModal');
  closeModal('seatSheet');
  state.lookYaw = 0;
  state.lookPitch = 0;
  setView(VIEW.overview());
  ui.hint.textContent = 'اسحب لتدوير الاستاد · اضغط على المدرج اللي عايزه';
  renderChrome();
  renderLabels();
  paintSeats();
}

/* ============================================================
   إدخال المستخدم على الكانفس
   ============================================================ */
const canvas = renderer.domElement;
canvas.tabIndex = 0;
canvas.setAttribute('aria-label', 'خريطة الاستاد ثلاثية الأبعاد، استخدم الأسهم للدوران وعلامة + و - للتقريب');
const pointers = new Map();
let drag = null;
let pinchDist = 0;
let hoverQueued = false;
let hoverPoint = { x: 0, y: 0 };

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, moved: 0 };
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
  }
  canvas.classList.add('dragging');
});

canvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchDist > 0 && d > 0) zoom(pinchDist / d);
    pinchDist = d;
    drag = null;
    return;
  }
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    drag.x = e.clientX; drag.y = e.clientY;
    if (drag.moved > 6) {
      if (state.viewMode === 'seat') {
        state.lookYaw = clamp(state.lookYaw - dx * 0.0022, -0.85, 0.85);
        state.lookPitch = clamp(state.lookPitch + dy * 0.0016, -0.16, 0.3);
      } else {
        orbit(dx, dy);
      }
      ui.seatTip.hidden = true;
    }
    return;
  }
  hoverPoint = { x: e.clientX, y: e.clientY };
  if (!hoverQueued) {
    hoverQueued = true;
    requestAnimationFrame(() => {
      hoverQueued = false;
      const seat = pickSeatAt(hoverPoint.x, hoverPoint.y);
      if (seat && (state.step === 'seat' ? seat.blockId === state.blockId : true)) {
        hoverSeat(seat.id);
        if (state.step === 'stand') setHotStand(seat.standId);
        if (state.step === 'block') setHotBlock(seat.blockId);
      } else {
        hoverSeat(null);
      }
      const rect = holder.getBoundingClientRect();
      ui.seatTip.style.left = (hoverPoint.x - rect.left) + 'px';
      ui.seatTip.style.top = (hoverPoint.y - rect.top) + 'px';
    });
  }
});

function endPointer(e) {
  const wasDrag = drag;
  pointers.delete(e.pointerId);
  drag = null;
  pinchDist = 0;
  if (!pointers.size) canvas.classList.remove('dragging');
  if (wasDrag && wasDrag.moved <= 6) handleClick(e.clientX, e.clientY);
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); drag = null; pinchDist = 0; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(1 + clamp(e.deltaY, -120, 120) * 0.0011); }, { passive: false });
canvas.addEventListener('keydown', (e) => {
  const k = e.key;
  if (k === 'ArrowLeft') { orbit(-26, 0); e.preventDefault(); }
  else if (k === 'ArrowRight') { orbit(26, 0); e.preventDefault(); }
  else if (k === 'ArrowUp') { orbit(0, -22); e.preventDefault(); }
  else if (k === 'ArrowDown') { orbit(0, 22); e.preventDefault(); }
  else if (k === '+' || k === '=') { zoom(0.88); e.preventDefault(); }
  else if (k === '-' || k === '_') { zoom(1.14); e.preventDefault(); }
});

function handleClick(x, y) {
  const seat = pickSeatAt(x, y);
  if (!seat) return;
  if (state.step === 'stand') { selectStand(seat.standId); return; }
  if (state.step === 'block') {
    if (seat.standId === state.standId) selectBlock(seat.blockId);
    else { toast('اختار بلوك من المدرج اللي اخترته'); setHotStand(seat.standId); }
    return;
  }
  if (state.step === 'seat') {
    if (seat.standId !== state.standId) { selectStand(seat.standId); return; }
    if (seat.blockId !== state.blockId) { selectBlock(seat.blockId); return; }
    if (seat.sold) { toast('الكرسي ده محجوز، جرّب كرسي تاني'); return; }
    if (!state.selected.has(seat.id)) toggleSeat(seat);
    enterSeatView(seat);
  }
}

$('#zoomIn').addEventListener('click', () => zoom(0.85));
$('#zoomOut').addEventListener('click', () => zoom(1.18));
/* الشعار = زر الرئيسية في كل الحالات */
const brandEl = document.querySelector('.brand');
if (brandEl) {
  brandEl.setAttribute('role', 'button');
  brandEl.setAttribute('tabindex', '0');
  brandEl.setAttribute('aria-label', 'الرئيسية · رجوع لمنظر الاستاد');
  brandEl.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); resetAll(); });
  brandEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); resetAll(); }
  });
}

$('#resetView').addEventListener('click', () => {
  if (state.step === 'seat') setView(VIEW.block(getStand(state.standId), getBlock(state.standId, state.blockId)));
  else if (state.step === 'block') setView(VIEW.stand(getStand(state.standId)));
  else setView(VIEW.overview());
});
$('#resetView').addEventListener('dblclick', () => setView(VIEW.overview()));
ui.buy.addEventListener('click', () => openCheckout());
ui.pick.addEventListener('click', () => { resetAll(); });
ui.grid.addEventListener('click', () => { renderSeatSheet(); openModal('seatSheet'); });
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.viewMode === 'seat') { resetAll(); }
});

/* ============================================================
   الدفع والتذكرة
   ============================================================ */
function openModal(id) { $('#' + id).hidden = false; document.body.style.overflow = 'hidden'; }
function closeModal(id) { const m = $('#' + id); if (m) m.hidden = true; document.body.style.overflow = ''; }
function closeAnyModal(id) {
  if (id === 'ticketModal') { closeModal('ticketModal'); resetAll(); return; }
  closeModal(id);
}
document.querySelectorAll('[data-close]').forEach((b) => {
  b.addEventListener('click', () => {
    const m = b.closest('.modal');
    closeAnyModal(m ? m.id : 'checkoutModal');
    if (m && m.id === 'checkoutModal') { state.step = state.blockId ? 'seat' : 'stand'; renderChrome(); }
  });
});
document.querySelectorAll('.modal').forEach((m) => {
  m.addEventListener('click', (e) => {
    if (e.target !== m) return;
    closeAnyModal(m.id);
    if (m.id === 'checkoutModal') { state.step = state.blockId ? 'seat' : 'stand'; renderChrome(); }
  });
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const tk = $('#ticketModal');
  if (tk && !tk.hidden) { closeAnyModal('ticketModal'); return; }
  const co = $('#checkoutModal');
  if (co && !co.hidden) {
    closeModal('checkoutModal');
    state.step = state.blockId ? 'seat' : 'stand';
    renderChrome();
  }
});

function seatsByRow(list) {
  const rows = new Map();
  list.forEach((it) => {
    if (!rows.has(it.seat.row)) rows.set(it.seat.row, []);
    rows.get(it.seat.row).push(it.seat.num);
  });
  return [...rows.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([row, nums]) => `صف ${toAr(row)} · ${nums.sort((a, b) => a - b).map(toAr).join('، ')}`)
    .join(' / ');
}

function openCheckout() {
  const list = selectedList();
  if (!list.length) { toast('اختار كرسي الأول'); return; }
  const first = list[0];
  const stand = first.stand, block = first.block;
  const subtotal = list.reduce((a, it) => a + it.stand.price, 0);
  const fees = FEE * list.length;
  const total = subtotal + fees;
  state.step = 'pay';
  renderChrome();

  $('#coBody').innerHTML = `
    <div class="co-grid">
      <div class="co-summary">
        <div class="row"><span>المباراة</span><b>${MATCH.home.name} × ${MATCH.away.name}</b></div>
        <div class="row"><span>الموعد</span><b>${MATCH.date} · ${MATCH.time}</b></div>
        <div class="row"><span>المدرج</span><b>${stand.name}</b></div>
        <div class="row"><span>البلوك / البوابة</span><b>${block.name} · بوابة ${stand.gate}</b></div>
        <div class="row"><span>الكراسي</span><b>${seatsByRow(list)}</b></div>
        <div class="row"><span>${num(list.length)} × تذكرة</span><b>${money(subtotal)}</b></div>
        <div class="row"><span>رسوم الخدمة</span><b>${money(fees)}</b></div>
        <div class="row total"><span>الإجمالي</span><b>${money(total)}</b></div>
      </div>

      <div class="field person">
        <label for="payName">الاسم على الكارت</label>
        <input id="payName" autocomplete="cc-name" placeholder="مثال: عبدالرحمن حمودة">
        <span class="err" id="errName"></span>
      </div>
      <div class="field">
        <label for="payCard">رقم الكارت</label>
        <input id="payCard" inputmode="numeric" autocomplete="cc-number" placeholder="0000 0000 0000 0000" maxlength="19">
        <span class="err" id="errCard"></span>
      </div>
      <div class="two">
        <div class="field">
          <label for="payExp">تاريخ الانتهاء</label>
          <input id="payExp" inputmode="numeric" autocomplete="cc-exp" placeholder="MM/YY" maxlength="5">
          <span class="err" id="errExp"></span>
        </div>
        <div class="field">
          <label for="payCvv">CVV</label>
          <input id="payCvv" inputmode="numeric" autocomplete="cc-csc" placeholder="123" maxlength="4">
          <span class="err" id="errCvv"></span>
        </div>
      </div>
      <div class="card-brands"><span>VISA</span><span>Mastercard</span><span>ميزة</span></div>
      <div class="pay-note"><span>ⓘ</span><span>ده <b>دفع تجريبي</b> للعرض بس. مفيش أي مبلغ بيتخصم ومفيش بيانات كارت بتتخزن أو بتتبعت لأي جهة.</span></div>
      <button class="primary" id="payBtn" type="button">ادفع ${money(total)}</button>
    </div>`;

  const cardEl = $('#payCard');
  cardEl.addEventListener('input', () => {
    const digits = cardEl.value.replace(/\D/g, '').slice(0, 16);
    cardEl.value = digits.replace(/(.{4})/g, '$1 ').trim();
  });
  const expEl = $('#payExp');
  expEl.addEventListener('input', () => {
    const d = expEl.value.replace(/\D/g, '').slice(0, 4);
    expEl.value = d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
  });
  $('#payCvv').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); });

  $('#payBtn').addEventListener('click', () => submitPayment(list, stand, block, total));
  openModal('checkoutModal');
  setTimeout(() => $('#payName').focus(), 120);
}

function luhn(numStr) {
  let sum = 0, alt = false;
  for (let i = numStr.length - 1; i >= 0; i--) {
    let d = +numStr[i];
    if (alt) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
    alt = !alt;
  }
  return sum % 10 === 0;
}

function setErr(inputId, errId, msg) {
  const inp = $('#' + inputId), err = $('#' + errId);
  if (!inp || !err) return !msg;
  err.textContent = msg || '';
  inp.setAttribute('aria-invalid', msg ? 'true' : 'false');
  return !msg;
}

function submitPayment(list, stand, block, total) {
  const name = $('#payName').value.trim();
  const card = $('#payCard').value.replace(/\s/g, '');
  const exp = $('#payExp').value.trim();
  const cvv = $('#payCvv').value.trim();
  let ok = true;
  ok = setErr('payName', 'errName', name.length < 3 ? 'اكتب الاسم زي ما هو على الكارت' : '') && ok;
  let cardMsg = '';
  if (card.length < 16 || !/^\d{16}$/.test(card)) cardMsg = 'رقم الكارت لازم يكون ١٦ رقم';
  else if (!luhn(card)) cardMsg = 'رقم الكارت مش صحيح، راجعه تاني';
  ok = setErr('payCard', 'errCard', cardMsg) && ok;
  let expMsg = '';
  if (!/^\d{2}\/\d{2}$/.test(exp)) expMsg = 'اكتب التاريخ بصيغة MM/YY';
  else {
    const mm = +exp.slice(0, 2), yy = +exp.slice(3);
    if (mm < 1 || mm > 12) expMsg = 'الشهر غلط';
    else if (2000 + yy < 2026 || (2000 + yy === 2026 && mm < 12)) expMsg = 'الكارت منتهي';
  }
  ok = setErr('payExp', 'errExp', expMsg) && ok;
  ok = setErr('payCvv', 'errCvv', cvv.length < 3 ? 'CVV ناقص' : '') && ok;
  if (!ok) { toast('راجع البيانات اللي فيها خطأ'); return; }

  const btn = $('#payBtn');
  btn.classList.add('loading');
  btn.textContent = 'جاري تأكيد الدفع…';
  setTimeout(() => {
    closeModal('checkoutModal');
    showTicket(list, stand, block, total, name);
  }, 1100);
}

function makeRef() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = new Uint8Array(6);
  (window.crypto || {}).getRandomValues ? crypto.getRandomValues(buf) : buf.forEach((_, i) => buf[i] = Math.random() * 255);
  return 'CAI-' + [...buf].map((b) => chars[b % chars.length]).join('');
}

function showTicket(list, stand, block, total, name) {
  const ref = makeRef();
  const qrText = `${ref} | ${MATCH.home.name} × ${MATCH.away.name} | ${MATCH.date} ${MATCH.time} | ${stand.name} ${block.name} | ${seatsByRow(list)} | ${list.length} تذكرة`;
  let svg = '';
  try {
    const qr = qrcode(0, 'M');
    qr.addData(qrText);
    qr.make();
    svg = qr.createSvgTag({ cellSize: 3, margin: 0, scalable: true });
  } catch (err) {
    svg = '<div style="color:#333;font-size:9px;text-align:center">QR</div>';
  }
  $('#tkBody').innerHTML = `
    <div class="ok-badge"><i>✓</i> تم تأكيد الحجز وإصدار التذكرة</div>
    <div class="ticket">
      <div class="ticket-top">
        <div>
          <div class="tk-comp">${MATCH.comp}</div>
          <div class="tk-teams">${MATCH.home.name} × ${MATCH.away.name}</div>
          <div class="when" style="font-size:11.5px;color:var(--muted)">${MATCH.date} · ${MATCH.time}</div>
        </div>
        <div class="tk-ref">رقم الحجز<b>${ref}</b></div>
      </div>
      <div class="ticket-mid">
        <div class="tk-grid">
          <div><div class="k">الملعب</div><div class="v">${MATCH.venue}</div></div>
          <div><div class="k">المدرج</div><div class="v">${stand.name}</div></div>
          <div><div class="k">البلوك / البوابة</div><div class="v">${block.name} · ${stand.gate}</div></div>
          <div><div class="k">الكراسي</div><div class="v">${seatsByRow(list)}</div></div>
          <div><div class="k">عدد التذاكر</div><div class="v">${num(list.length)}</div></div>
          <div><div class="k">الإجمالي المدفوع</div><div class="v">${money(total)}</div></div>
        </div>
        <div class="tk-qr">${svg}</div>
      </div>
      <div class="ticket-bot">
        <span>امسح الكود عند البوابة · ${MATCH.city}</span>
        <span class="demo">ديمو تجريبي · مفيش دفع حقيقي</span>
      </div>
    </div>
    <div class="ticket-actions">
      <button class="primary" id="printBtn" type="button">طباعة / حفظ PDF</button>
      <button class="secondary" id="newBtn" type="button">حجز جديد</button>
    </div>`;
  $('#printBtn').addEventListener('click', () => window.print());
  $('#newBtn').addEventListener('click', resetAll);
  openModal('ticketModal');
  stopHold();
  toast('التذكرة جاهزة، بالتوفيق في الماتش');
}


/* ============================================================
   محيط الاستاد: سما، طرق، جراجات، مباني، شجر، واجهة مضيئة
   ============================================================ */
const isSmallScreen = () => window.matchMedia('(max-width: 760px)').matches;

function skyTexture(mode) {
  const day = mode === 'day';
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  /* الكرة بتقلب محور الصورة: نهار بنرسمه من تحت لفوق عشان السما تطلع فوق */
  const grad = day ? g.createLinearGradient(0, H, 0, 0) : g.createLinearGradient(0, 0, 0, H);
  if (day) {
    grad.addColorStop(0.00, '#0a4599');
    grad.addColorStop(0.18, '#1256b2');
    grad.addColorStop(0.34, '#1e69c4');
    grad.addColorStop(0.50, '#2c7dd2');
    grad.addColorStop(0.66, '#3f8fdc');
    grad.addColorStop(0.82, '#5ba3e6');
    grad.addColorStop(1.00, '#7fb8ec');
  } else {
    grad.addColorStop(0.00, '#040a1e');
    grad.addColorStop(0.14, '#071129');
    grad.addColorStop(0.30, '#16264c');
    grad.addColorStop(0.38, '#3a4468');
    grad.addColorStop(0.44, '#7c5a6e');
    grad.addColorStop(0.475, '#c96f5c');
    grad.addColorStop(0.50, '#f28a53');
    grad.addColorStop(0.515, '#f0a273');
    grad.addColorStop(0.55, '#c9705c');
    grad.addColorStop(0.60, '#3a2630');
    grad.addColorStop(1.00, '#140f16');
  }
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  const layer = (yTop, yBot, col, alpha, n, wMin, wMax, hMax) => {
    g.globalAlpha = alpha;
    g.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const x = Math.random() * W;
      const y = yTop + Math.random() * (yBot - yTop);
      const w = wMin + Math.random() * (wMax - wMin);
      const h = 3 + Math.random() * hMax;
      g.beginPath();
      g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  };
  if (day) {
    layer(H * 0.18, H * 0.30, '#ffffff', .26, 14, 90, 280, 12);
    layer(H * 0.24, H * 0.36, '#ffffff', .38, 18, 80, 240, 13);
    layer(H * 0.30, H * 0.40, '#f4f8fc', .46, 20, 70, 220, 12);
    layer(H * 0.36, H * 0.44, '#e8f1f9', .50, 18, 60, 190, 9);
    layer(H * 0.42, H * 0.47, '#ffffff', .42, 14, 40, 150, 6);
    const sun = g.createRadialGradient(W * 0.34, H * 0.20, 6, W * 0.34, H * 0.20, H * 0.24);
    sun.addColorStop(0, 'rgba(255,255,246,.95)');
    sun.addColorStop(.12, 'rgba(255,250,226,.55)');
    sun.addColorStop(.45, 'rgba(255,246,214,.16)');
    sun.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = sun; g.fillRect(0, 0, W, H);
  } else {
    layer(H * 0.20, H * 0.34, '#2a3358', .30, 22, 80, 260, 10);
    layer(H * 0.33, H * 0.42, '#6a5570', .34, 26, 70, 240, 9);
    layer(H * 0.40, H * 0.46, '#b06a72', .40, 28, 60, 220, 8);
    layer(H * 0.435, H * 0.48, '#ff9a6e', .44, 30, 50, 200, 7);
    layer(H * 0.455, H * 0.49, '#ffd0a0', .40, 26, 40, 160, 5);
    layer(H * 0.47, H * 0.50, '#fff0d0', .30, 18, 30, 120, 3);
    const sun = g.createRadialGradient(W * 0.34, H * 0.495, 4, W * 0.34, H * 0.495, H * 0.26);
    sun.addColorStop(0, 'rgba(255,196,132,.6)');
    sun.addColorStop(.4, 'rgba(255,150,90,.30)');
    sun.addColorStop(1, 'rgba(255,120,80,0)');
    g.fillStyle = sun; g.fillRect(0, 0, W, H);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function cityGroundTexture() {
  const S = 2048, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const px = (v) => (v / 1400 + 0.5) * S; // world units -> px
  const rect = (x0, z0, x1, z1, col) => { g.fillStyle = col; g.fillRect(px(x0), px(z0), px(x1) - px(x0), px(z1) - px(z0)); };

  /* أرضية المدينة: خرسانة وأسفلت */
  g.fillStyle = '#8a9096'; g.fillRect(0, 0, S, S);

  /* بلوكات المدينة: مبانٍ ومواقف وحدائق وأرصفة */
  const step = 88, n = 7;
  for (let ix = -n; ix < n; ix++) {
    for (let iz = -n; iz < n; iz++) {
      const x0 = ix * step, z0 = iz * step, x1 = x0 + step, z1 = z0 + step;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      if (Math.hypot(cx, cz) < 310) continue;
      const kind = Math.random();
      let col = '#8f9398';
      if (kind < 0.15) col = '#5d8059';
      else if (kind < 0.33) col = '#9ba1a7';
      else if (kind < 0.48) col = '#83878c';
      rect(x0 + 8, z0 + 8, x1 - 8, z1 - 8, col);
      g.strokeStyle = '#b6babe'; g.lineWidth = 1.6;
      g.strokeRect(px(x0 + 8), px(z0 + 8), px(x1 - 8) - px(x0 + 8), px(z1 - 8) - px(z0 + 8));
      if (col === '#5d8059') {
        g.fillStyle = '#31553a';
        for (let k = 0; k < 30; k++) {
          const ax = x0 + 13 + Math.random() * (step - 26), az = z0 + 13 + Math.random() * (step - 26);
          g.beginPath(); g.arc(px(ax), px(az), 2.3, 0, Math.PI * 2); g.fill();
        }
      } else if (Math.random() < 0.5) {
        rect(x0 + 15, z0 + 15, x1 - 15, z1 - 15, '#4d5055');
        g.strokeStyle = 'rgba(236,236,228,.55)'; g.lineWidth = 1.1;
        for (let x = x0 + 19; x < x1 - 17; x += 6) {
          g.beginPath(); g.moveTo(px(x), px(z0 + 17)); g.lineTo(px(x), px(z1 - 17)); g.stroke();
        }
      }
    }
  }

  /* شوارع رئيسية: أرصفة ثم أسفلت */
  const road = (x0, z0, x1, z1, w) => {
    g.strokeStyle = '#a9adb2'; g.lineWidth = w + 6;
    g.beginPath(); g.moveTo(px(x0), px(z0)); g.lineTo(px(x1), px(z1)); g.stroke();
    g.strokeStyle = '#2f3237'; g.lineWidth = w;
    g.beginPath(); g.moveTo(px(x0), px(z0)); g.lineTo(px(x1), px(z1)); g.stroke();
  };
  for (let i = -n; i <= n; i++) {
    const off = i * step;
    road(off, -700, off, 700, 15);
    road(-700, off, 700, off, 15);
  }
  g.setLineDash([9, 10]); g.lineWidth = 1.3; g.strokeStyle = 'rgba(242,240,228,.85)';
  for (let i = -n; i <= n; i++) {
    const off = i * step;
    g.beginPath(); g.moveTo(px(off), px(-700)); g.lineTo(px(off), px(700)); g.stroke();
    g.beginPath(); g.moveTo(px(-700), px(off)); g.lineTo(px(700), px(off)); g.stroke();
  }
  g.setLineDash([]);

  /* ساحة مبلطة حول الاستاد */
  g.save();
  g.fillStyle = '#adb1b6';
  g.beginPath(); g.ellipse(S / 2, S / 2, px(148), px(122), 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(122,126,132,.55)'; g.lineWidth = 1.1;
  for (let r = 24; r < 148; r += 9) {
    g.beginPath(); g.ellipse(S / 2, S / 2, px(r), px(r * 0.825), 0, 0, Math.PI * 2); g.stroke();
  }
  g.restore();

  /* حزام أخضر ثم الطريق الدائري */
  const band = (r1, r2, col, alpha) => {
    g.strokeStyle = col; g.globalAlpha = alpha; g.lineWidth = px(r2) - px(r1);
    g.beginPath(); g.ellipse(S / 2, S / 2, px((r1 + r2) / 2), px((r1 + r2) / 2 * 0.83), 0, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 1;
  };
  band(150, 176, '#4e7551', 1);
  band(180, 204, '#2f3237', 1);
  band(184, 200, 'rgba(242,240,228,.8)', 1);
  g.strokeStyle = '#a9adb2'; g.lineWidth = 2.4;
  g.beginPath(); g.ellipse(S / 2, S / 2, px(178), px(178 * 0.83), 0, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.ellipse(S / 2, S / 2, px(206), px(206 * 0.83), 0, 0, Math.PI * 2); g.stroke();
  /* شجر على الحزام الأخضر */
  g.fillStyle = '#2e5236';
  for (let i = 0; i < 220; i++) {
    const a = (i / 220) * Math.PI * 2, r = 156 + Math.random() * 18;
    g.beginPath(); g.arc(px(Math.cos(a) * r), px(Math.sin(a) * r * 0.83), 2.2, 0, Math.PI * 2); g.fill();
  }

  /* مواقف سيارات بعلامات */
  const lot = (cx, cz, w, h) => {
    g.save();
    g.translate(px(cx), px(cz));
    g.fillStyle = '#3c3f44';
    g.fillRect(-px(w) / 2, -px(h) / 2, px(w), px(h));
    g.strokeStyle = 'rgba(240,240,232,.7)'; g.lineWidth = 1.3;
    for (let x = -w / 2; x <= w / 2; x += 5.4) {
      g.beginPath(); g.moveTo(px(x), -px(h) / 2); g.lineTo(px(x), px(h) / 2); g.stroke();
    }
    g.strokeStyle = 'rgba(240,240,232,.35)';
    g.beginPath(); g.moveTo(-px(w) / 2, 0); g.lineTo(px(w) / 2, 0); g.stroke();
    g.restore();
  };
  lot(0, -232, 170, 46);
  lot(0, 232, 170, 46);
  lot(-232, 0, 46, 160);
  lot(232, 0, 46, 160);

  /* طريق سريع عريض */
  g.save();
  g.strokeStyle = '#a9adb2'; g.lineWidth = px(17);
  g.beginPath(); g.moveTo(px(-700), px(-300)); g.lineTo(px(-150), px(-270)); g.lineTo(px(150), px(-292)); g.lineTo(px(700), px(-320)); g.stroke();
  g.strokeStyle = '#2f3237'; g.lineWidth = px(13);
  g.beginPath(); g.moveTo(px(-700), px(-300)); g.lineTo(px(-150), px(-270)); g.lineTo(px(150), px(-292)); g.lineTo(px(700), px(-320)); g.stroke();
  g.strokeStyle = 'rgba(242,240,228,.8)'; g.lineWidth = 1.6; g.setLineDash([10, 12]);
  g.beginPath(); g.moveTo(px(-700), px(-300)); g.lineTo(px(-150), px(-270)); g.lineTo(px(150), px(-292)); g.lineTo(px(700), px(-320)); g.stroke();
  g.setLineDash([]);
  g.restore();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}


function cityGlowTexture() {
  const S = 1024, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const px = (v) => (v / 1400 + 0.5) * S;
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  const glowAt = (x, z, r, a) => {
    const rg = g.createRadialGradient(px(x), px(z), 2, px(x), px(z), px(r));
    rg.addColorStop(0, 'rgba(255,196,132,' + a + ')');
    rg.addColorStop(1, 'rgba(255,196,132,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, S, S);
  };
  glowAt(0, 0, 250, .10);
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2;
    glowAt(Math.cos(a) * 190, Math.sin(a) * 158, 44, .09);
  }
  /* شوارع مضاءة بالليل */
  g.strokeStyle = 'rgba(255,196,140,.55)'; g.lineWidth = 2.4;
  for (let i = -7; i <= 7; i++) {
    const off = i * 88;
    g.beginPath(); g.moveTo(px(off), px(-700)); g.lineTo(px(off), px(700)); g.stroke();
    g.beginPath(); g.moveTo(px(-700), px(off)); g.lineTo(px(700), px(off)); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function roofPanelTexture() {
  const W = 256, H = 64;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#aeb4bd'; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 8) {
    g.fillStyle = (x / 8) % 2 ? '#a3a9b3' : '#b4bac3';
    g.fillRect(x, 0, 8, H);
    g.fillStyle = 'rgba(70,76,86,.55)';
    g.fillRect(x, 0, 1.4, H);
  }
  for (let y = 0; y < H; y += 16) {
    g.fillStyle = 'rgba(70,76,86,.32)';
    g.fillRect(0, y, W, 1.2);
  }
  g.fillStyle = 'rgba(255,255,255,.10)';
  g.fillRect(0, 0, W, 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 1);
  return t;
}

function dayFacadeTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  /* خرسانة فاتحة + شبابيك زجاج أزرق + بلاطات أدوار */
  g.fillStyle = '#d3d7dc'; g.fillRect(0, 0, 256, 512);
  for (let y = 0; y < 512; y += 16) {
    g.fillStyle = 'rgba(232,235,240,.9)'; g.fillRect(0, y, 256, 4);
    for (let x = 0; x < 256; x += 16) {
      const shade = 0.55 + Math.random() * 0.35;
      const glass = Math.random() < 0.12 ? '#7f93a6' : `rgba(${Math.round(52 * shade + 26)},${Math.round(66 * shade + 32)},${Math.round(88 * shade + 40)},1)`;
      g.fillStyle = glass;
      g.fillRect(x + 3, y + 5, 10, 8);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function windowsTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 256);
  for (let y = 3; y < 252; y += 7) {
    for (let x = 3; x < 124; x += 7) {
      if (Math.random() < 0.55) {
        g.fillStyle = Math.random() < 0.78 ? 'rgba(255,228,180,.95)' : 'rgba(160,196,255,.85)';
        g.fillRect(x, y, 4, 4);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let skyMesh = null;
function buildSurroundings() {
  /* سما */
  NIGHT.sky.night = skyTexture('night');
  NIGHT.sky.day = skyTexture('day');
  NIGHT.skyMat = {
    night: new THREE.MeshBasicMaterial({ map: NIGHT.sky.night, side: THREE.BackSide, fog: false, depthWrite: false }),
    day: new THREE.MeshBasicMaterial({ map: NIGHT.sky.day, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false })
  };
  skyMesh = new THREE.Mesh(
    new THREE.SphereGeometry(760, 32, 20),
    NIGHT.skyMat.night
  );
  scene.add(skyMesh);

  /* أرض المدينة */
  const groundTex = cityGroundTexture();
  const city = new THREE.Mesh(
    new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      map: groundTex, emissiveMap: cityGlowTexture(), emissive: 0xffffff, emissiveIntensity: .5,
      color: 0x2b303c, roughness: 1, metalness: 0
    })
  );
  city.position.y = -0.12;
  NIGHT.mats.ground = city.material;
  scene.add(city);

  /* واجهة الاستاد الخارجية + أضلاع مضيئة */
  const skinTex = skinTexture();
  const facadeMat = new THREE.MeshStandardMaterial({
    map: skinTex, emissiveMap: skinTex, emissive: 0xffffff, emissiveIntensity: .95,
    color: 0x8c8f9a, roughness: .42, metalness: .55, side: THREE.DoubleSide
  });
  NIGHT.mats.facade = facadeMat;
  const facade = ellipseSurface([[37, 31, 0], [37, 31, 31.5]], 0, Math.PI * 2, 160, facadeMat);
  scene.add(facade);
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x1d1f2b, emissive: 0xf7d060, emissiveIntensity: .35, roughness: .6, side: THREE.DoubleSide });
  const ring = ellipseSurface([[34, 28.6, 31.9], [40.5, 33.6, 31.9]], 0, Math.PI * 2, 96, ringMat);
  scene.add(ring);

  /* سقف حول الحافة: كابولي منحدر بطبقات وألواح */
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofPanelTexture(), emissiveMap: roofPanelTexture(), emissive: 0xffffff, emissiveIntensity: .16,
    color: 0x9aa0aa, roughness: .55, metalness: .45, side: THREE.DoubleSide
  });
  NIGHT.mats.roof = roofMat;
  const roof = ellipseSurface(
    [[21, 17.7, 27.0], [26, 21.8, 28.6], [31.5, 26.3, 30.1], [35, 29.3, 31.0], [38.4, 32.2, 31.7]],
    0, Math.PI * 2, 128, roofMat);
  scene.add(roof);
  /* حافة السقف الداخلية: سماكة ظاهرة تحت الكابولي */
  const soffitMat = new THREE.MeshStandardMaterial({ color: 0x2b2e38, roughness: .7, metalness: .3, side: THREE.DoubleSide });
  const soffit = ellipseSurface([[21, 17.7, 27.0], [20.3, 17.05, 24.2]], 0, Math.PI * 2, 128, soffitMat);
  scene.add(soffit);
  NIGHT.mats.soffit = soffitMat;
  /* عروق السقف: خطوط إشعاعية فوق السطح */
  const nPur = isSmallScreen() ? 56 : 112;
  const purMat = new THREE.MeshStandardMaterial({ color: 0xc2c7cf, roughness: .5, metalness: .55 });
  const purlins = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), purMat, nPur);
  const pd = new THREE.Object3D();
  for (let i = 0; i < nPur; i++) {
    const a = (i / nPur) * Math.PI * 2;
    const rx0 = G.RX0 + 21.5, rz0 = G.RZ0 + 18.1, y0 = 27.2;
    const rx1 = G.RX0 + 37.8, rz1 = G.RZ0 + 31.7, y1 = 31.6;
    const x0 = Math.cos(a) * rx0, z0 = Math.sin(a) * rz0;
    const x1 = Math.cos(a) * rx1, z1 = Math.sin(a) * rz1;
    const dx = x1 - x0, dz = z1 - z0, dy = y1 - y0;
    const horiz = Math.hypot(dx, dz);
    pd.position.set((x0 + x1) / 2, (y0 + y1) / 2 + 0.35, (z0 + z1) / 2);
    pd.rotation.set(-Math.atan2(dy, horiz), Math.atan2(-dz, dx), 0, 'YXZ');
    pd.rotation.set(0, Math.atan2(-dz, dx), 0);
    pd.rotateX(-Math.atan2(dy, horiz));
    pd.scale.set(0.9, 0.55, Math.hypot(horiz, dy));
    pd.updateMatrix();
    purlins.setMatrixAt(i, pd.matrix);
  }
  scene.add(purlins);
  NIGHT.mats.purlins = purMat;

  /* خط LED رفيع متصل على حافة السقف، أبيض بشرائح حمراء قصيرة */
  const ledLine = ellipseSurface([[37.05, 31.05, 31.35], [38.35, 32.35, 31.5]], 0, Math.PI * 2, 200,
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
  NIGHT.mats.led = ledLine.material;
  scene.add(ledLine);
  const segN = 96;
  const segGeo = new THREE.BoxGeometry(1, 0.62, 0.8);
  const segMat = new THREE.MeshBasicMaterial({ color: 0xff2a35, toneMapped: false });
  NIGHT.mats.seg = segMat;
  const redSegs = new THREE.InstancedMesh(segGeo, segMat, segN);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < segN; i++) {
    if (i % 3 !== 0) { dummy.scale.set(0.0001, 0.0001, 0.0001); dummy.position.set(0, -999, 0); dummy.updateMatrix(); redSegs.setMatrixAt(i, dummy.matrix); continue; }
    const a = (i / segN) * Math.PI * 2;
    const rx = G.RX0 + 37.7, rz = G.RZ0 + 31.6;
    const arc = (Math.PI * 2 * (rx + rz) / 2) / segN;
    dummy.position.set(Math.cos(a) * rx, 31.95, Math.sin(a) * rz);
    dummy.rotation.set(0, Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz), 0);
    dummy.scale.set(arc * 0.55, 1, 1);
    dummy.updateMatrix();
    redSegs.setMatrixAt(i, dummy.matrix);
  }
  scene.add(redSegs);

  /* الحلقة الدافئة الثانية: خط رفيع أسفل الواجهة */
  const warmLine = ellipseSurface([[37.6, 31.6, 14.7], [38.5, 32.5, 15.1]], 0, Math.PI * 2, 180,
    new THREE.MeshBasicMaterial({ color: 0xffc078, toneMapped: false }));
  NIGHT.mats.warm = warmLine.material;
  scene.add(warmLine);

  /* غسيل أحمر يزيد على الجنب المواجه للكاميرا */
  const nearA = Math.atan2(300, 240);
  /* الجنب المواجه للكاميرا: نفس الكسوة لكن أشد إضاءة (سطح صلب، مش شفاف) */
  const glowSkinMat = new THREE.MeshStandardMaterial({
    map: skinTex, emissiveMap: skinTex, emissive: 0xffffff, emissiveIntensity: 1.75,
    color: 0x9a9aa4, roughness: .4, metalness: .5, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
  });
  NIGHT.mats.glowSkin = glowSkinMat;
  const glowSkin = ellipseSurface([[37.03, 31.03, 0.4], [37.03, 31.03, 31.2]], nearA - 1.0, nearA + 1.0, 64, glowSkinMat);
  scene.add(glowSkin);
  /* أضلاع رأسية على الواجهة الخارجية: عمق حقيقي من بره */
  const nFin = isSmallScreen() ? 110 : 220;
  const finMat = new THREE.MeshStandardMaterial({ color: 0x30343f, roughness: .45, metalness: .65 });
  const fins = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), finMat, nFin);
  const fd = new THREE.Object3D();
  for (let i = 0; i < nFin; i++) {
    const a = (i / nFin) * Math.PI * 2;
    const frx = 84 + 37.5, frz = 61 + 31.5;
    fd.position.set(Math.cos(a) * frx, 15.6, Math.sin(a) * frz);
    fd.rotation.set(0, Math.atan2(-Math.sin(a) * frx, Math.cos(a) * frz), 0);
    fd.scale.set(1.6, 25.5, 2.2);
    fd.updateMatrix();
    fins.setMatrixAt(i, fd.matrix);
  }
  scene.add(fins);
  NIGHT.mats.fins = finMat;
  const redWash = new THREE.PointLight(0xff2a33, 1500, 420, 2);
  redWash.position.set(150, 30, 190);
  scene.add(redWash);

  /* مباني المدينة */
  const winTex = windowsTexture();
  const bMat = new THREE.MeshStandardMaterial({
    color: 0x191b24, roughness: .95, metalness: .05,
    emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: .5
  });
  NIGHT.mats.bMat = bMat;
  NIGHT.dayFacade = dayFacadeTexture();
  const nB = isSmallScreen() ? 120 : 230;
  const buildings = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), bMat, nB);
  for (let i = 0; i < nB; i++) {
    const far = i >= nB - Math.floor(nB * 0.22);
    const a = Math.random() * Math.PI * 2;
    const r = far ? 700 + Math.random() * 320 : 400 + Math.random() * 330;
    const w = far ? 14 + Math.random() * 16 : 18 + Math.random() * 34;
    const h = far ? 46 + Math.random() * 74 : 18 + Math.pow(Math.random(), 1.7) * 82;
    const d = far ? 14 + Math.random() * 18 : 20 + Math.random() * 34;
    dummy.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
    dummy.rotation.set(0, Math.random() * Math.PI, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    buildings.setMatrixAt(i, dummy.matrix);
    const haze = 1 - Math.min(0.62, Math.max(0, (r - 400) / 640));
    const tones = [[1, 1, 1], [.93, .91, .87], [.82, .86, .93], [.74, .75, .78], [.97, .95, .90], [.86, .88, .92]];
    const tn = tones[i % tones.length];
    buildings.setColorAt(i, new THREE.Color().setRGB(haze * tn[0], haze * tn[1], haze * tn[2]));
  }
  if (buildings.instanceColor) buildings.instanceColor.needsUpdate = true;
  scene.add(buildings);

  /* شجر */
  const nT = isSmallScreen() ? 150 : 360;
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: 1 });
  const leafMatA = new THREE.MeshStandardMaterial({ color: 0x2b5334, roughness: 1, flatShading: true });
  const leafMatB = new THREE.MeshStandardMaterial({ color: 0x38653c, roughness: 1, flatShading: true });
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.42, 0.75, 5.4, 6), trunkMat, nT);
  const leaves = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.9, 1), leafMatA, nT);
  const leaves2 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.0, 1), leafMatB, nT);
  const leafTones = [[1, 1, 1], [.86, .96, .84], [1.05, 1.02, .88], [.78, .92, .86], [1.08, .96, .82]];
  for (let i = 0; i < nT; i++) {
    const a = Math.random() * Math.PI * 2;
    const band = i % 3;
    const r = band === 0 ? 128 + Math.random() * 40 : band === 1 ? 176 + Math.random() * 60 : 240 + Math.random() * 190;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const scl = 0.82 + Math.random() * 0.5;
    dummy.position.set(x, 2.7 * scl, z); dummy.rotation.set(0, Math.random() * 3, 0); dummy.scale.set(scl, scl, scl);
    dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
    const tn = leafTones[i % leafTones.length];
    dummy.position.set(x + (Math.random() - .5) * .6, 6.0 * scl, z + (Math.random() - .5) * .6);
    dummy.rotation.set(Math.random() * .4, Math.random() * 3, Math.random() * .4);
    dummy.scale.set(scl * (0.95 + Math.random() * .3), scl * (0.85 + Math.random() * .3), scl * (0.95 + Math.random() * .3));
    dummy.updateMatrix(); leaves.setMatrixAt(i, dummy.matrix);
    leaves.setColorAt(i, new THREE.Color().setRGB(tn[0], tn[1], tn[2]));
    dummy.position.set(x + (Math.random() - .5) * 1.8, 7.9 * scl, z + (Math.random() - .5) * 1.8);
    dummy.scale.set(scl * (0.8 + Math.random() * .35), scl * (0.7 + Math.random() * .3), scl * (0.8 + Math.random() * .35));
    dummy.updateMatrix(); leaves2.setMatrixAt(i, dummy.matrix);
    leaves2.setColorAt(i, new THREE.Color().setRGB(tn[0] * 1.05, tn[1] * 1.04, tn[2] * .95));
  }
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  if (leaves2.instanceColor) leaves2.instanceColor.needsUpdate = true;
  scene.add(trunks, leaves, leaves2);
  NIGHT.mats.leafA = leafMatA; NIGHT.mats.leafB = leafMatB;

  /* جمهور على الساحة وطوابير على البوابات */
  const nP = isSmallScreen() ? 260 : 700;
  const people = new THREE.InstancedMesh(
    new THREE.CapsuleGeometry(0.34, 0.95, 3, 6),
    new THREE.MeshStandardMaterial({ roughness: .98, metalness: 0 }), nP);
  const pTones = [[.17, .11, .12], [.10, .13, .21], [.14, .15, .17], [.21, .18, .15], [.15, .21, .17], [.24, .21, .23], [.18, .15, .12], [.11, .18, .24]];
  let pi = 0;
  const placePerson = (x, z) => {
    if (pi >= nP) return;
    dummy.position.set(x, 0.82, z);
    dummy.rotation.set(0, Math.random() * 6.28, 0);
    dummy.scale.set(1, 0.9 + Math.random() * .3, 1);
    dummy.updateMatrix();
    people.setMatrixAt(pi, dummy.matrix);
    const c = pTones[pi % pTones.length];
    people.setColorAt(pi, new THREE.Color().setRGB(c[0], c[1], c[2]));
    pi++;
  };
  /* على الساحة حول الاستاد */
  for (let i = 0; i < nP * 0.55; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 130 + Math.random() * 26;
    placePerson(Math.cos(a) * r, Math.sin(a) * r * 0.9);
  }
  /* طوابير على أربع بوابات */
  for (let gI = 0; gI < 4; gI++) {
    const ga = (gI / 4) * Math.PI * 2 + 0.4;
    for (let i = 0; i < nP * 0.11; i++) {
      const rr = 132 + (i % 9) * 1.5;
      const spread = ((i / 9) | 0) * 0.9 - 3.6;
      const a = ga + spread / rr;
      placePerson(Math.cos(a) * rr, Math.sin(a) * rr * 0.9);
    }
  }
  people.count = pi;
  if (people.instanceColor) people.instanceColor.needsUpdate = true;
  scene.add(people);

  /* أكشاك ومطاعم وبانرات على المداخل */
  const nK = isSmallScreen() ? 8 : 14;
  const kioskBody = new THREE.InstancedMesh(new THREE.BoxGeometry(6.0, 2.8, 4.0),
    new THREE.MeshStandardMaterial({ color: 0x6f6b63, roughness: .95 }), nK);
  const kioskTop = new THREE.InstancedMesh(new THREE.BoxGeometry(6.4, 0.42, 4.2),
    new THREE.MeshStandardMaterial({ color: 0x8b8577, emissive: 0xffcf87, emissiveIntensity: .12, roughness: .85 }), nK);
  NIGHT.mats.kioskTop = kioskTop.material;
  for (let i = 0; i < nK; i++) {
    const a = (i / nK) * Math.PI * 2 + 0.22;
    const r = 150 + Math.random() * 8;
    const x = Math.cos(a) * r, z = Math.sin(a) * r * 0.9;
    dummy.rotation.set(0, -a, 0);
    dummy.position.set(x, 1.5, z); dummy.scale.set(1, 1, 1);
    dummy.updateMatrix(); kioskBody.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 3.25, z);
    dummy.updateMatrix(); kioskTop.setMatrixAt(i, dummy.matrix);
  }
  scene.add(kioskBody, kioskTop);

  /* عربيات في الجراجات */
  const nC = isSmallScreen() ? 130 : 260;
  const cars = new THREE.InstancedMesh(new THREE.BoxGeometry(2.0, 1.35, 4.3),
    new THREE.MeshStandardMaterial({ roughness: .45, metalness: .35 }), nC);
  const carCols = ['#9aa0ae', '#6e7382', '#242833', '#5f1a1f', '#1b3049', '#b9bcc6'];
  let ci = 0;
  for (let lot = 0; lot < 4 && ci < nC; lot++) {
    for (let r = 0; r < 5 && ci < nC; r++) {
      for (let k = 0; k < 16 && ci < nC; k++) {
        if (Math.random() < 0.12) continue;
        const along = (k - 7.5) * 8.6;
        const depth = (r - 1) * 13;
        let x, z, rot;
        if (lot === 0) { x = along; z = -190 + depth; rot = 0; }
        else if (lot === 1) { x = along; z = 190 - depth; rot = 0; }
        else if (lot === 2) { x = -190 - depth; z = along; rot = Math.PI / 2; }
        else { x = 190 + depth; z = along; rot = Math.PI / 2; }
        dummy.position.set(x, 0.68, z);
        dummy.rotation.set(0, rot + (Math.random() - .5) * .04, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        cars.setMatrixAt(ci, dummy.matrix);
        cars.setColorAt(ci, new THREE.Color(carCols[ci % carCols.length]));
        ci++;
      }
    }
  }
  cars.count = ci;
  if (cars.instanceColor) cars.instanceColor.needsUpdate = true;
  scene.add(cars);

  /* وهج المدينة */
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    rg.addColorStop(0, 'rgba(255,190,120,.5)');
    rg.addColorStop(1, 'rgba(255,170,90,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .5 }));
    sp.scale.set(260, 120, 1);
    sp.position.set(Math.cos(a) * 430, 26, Math.sin(a) * 430);
    scene.add(sp);
  }
}


/* ============================================================
   مباراة حية: ٢٢ لاعب وحكم وكرة وجمهور وأعلام وكاميرات
   ============================================================ */
const PITCH = { hx: 52.5, hz: 34 };
const FORMATION = [
  [-0.94, 0],
  [-0.66, -0.55], [-0.66, -0.18], [-0.66, 0.18], [-0.66, 0.55],
  [-0.30, -0.62], [-0.30, -0.20], [-0.30, 0.20], [-0.30, 0.62],
  [0.06, -0.30], [0.06, 0.30]
];
const KITS = [
  { name: 'الأهلي', body: '#c31f2b', head: '#e8b58f', shorts: '#ffffff' },
  { name: 'الزمالك', body: '#f0f0f4', head: '#d9a887', shorts: '#f0f0f4' }
];

const sim = {
  t: 0, minute: 0, acc: 0, score: [0, 0], owner: -1, passTimer: 1.4,
  players: [], bodyMesh: null, headMesh: null, ball: null, vel: new THREE.Vector3(),
  crowd: null, crowdBody: null, crowdHead: null, crowdBase: [], crowdPhase: [], crowdSc: [], crowdRot: [], crowdCursor: 0,
  flashes: null, flashVel: [], flags: [], lastMinute: -1,
  traffic: null, trafficData: []
};

function buildMatch() {
  const bodyGeo = new THREE.CylinderGeometry(0.24, 0.30, 1.05, 6);
  const headGeo = new THREE.SphereGeometry(0.16, 8, 6);
  const n = 23;
  sim.bodyMesh = new THREE.InstancedMesh(bodyGeo, new THREE.MeshStandardMaterial({ roughness: .82 }), n);
  sim.headMesh = new THREE.InstancedMesh(headGeo, new THREE.MeshStandardMaterial({ roughness: .8 }), n);

  const mk = (team, slot, idx) => {
    const side = team === 0 ? 1 : -1;
    const bx = slot[0] * PITCH.hx * 0.92 * side;
    const bz = slot[1] * PITCH.hz * 0.78 * side;
    return {
      team, idx,
      base: new THREE.Vector3(bx, 0, bz),
      pos: new THREE.Vector3(bx, 0, bz),
      facing: new THREE.Vector2(side, 0),
      bob: Math.random() * 6.28
    };
  };
  for (let t = 0; t < 2; t++) FORMATION.forEach((slot, i) => sim.players.push(mk(t, slot, t * 11 + i)));
  sim.players.push({ team: 2, idx: 22, base: new THREE.Vector3(0, 0, 10), pos: new THREE.Vector3(0, 0, 10), facing: new THREE.Vector2(1, 0), bob: 0 });

  sim.players.forEach((p, i) => {
    const kit = p.team === 2 ? { body: '#15161c', head: '#e8b58f' } : KITS[p.team];
    sim.bodyMesh.setColorAt(i, new THREE.Color(kit.body));
    sim.headMesh.setColorAt(i, new THREE.Color(kit.head));
  });
  if (sim.bodyMesh.instanceColor) sim.bodyMesh.instanceColor.needsUpdate = true;
  if (sim.headMesh.instanceColor) sim.headMesh.instanceColor.needsUpdate = true;
  scene.add(sim.bodyMesh, sim.headMesh);

  sim.ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xf7f7fa, roughness: .45, emissive: 0x333333, emissiveIntensity: .2 }));
  sim.ball.position.set(0, 0.24, 0);
  scene.add(sim.ball);

  buildCrowd();
  buildFlags();
  buildFlashes();
}

function buildCrowd() {
  const occ = isSmallScreen() ? .4 : .72;
  const picks = [];
  for (let i = 0; i < seatList.length; i++) {
    const seat = seatList[i];
    if (!seat || !seat.t || seat.standId === 'vip') continue;
    if (hash('c' + seat.id) > occ) continue;
    picks.push(seat);
  }
  if (!picks.length) return;
  sim.crowdBody = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.17, 0.235, 0.66, 7),
    new THREE.MeshStandardMaterial({ roughness: .96, metalness: 0 }), picks.length);
  sim.crowdHead = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.118, 8, 6),
    new THREE.MeshStandardMaterial({ roughness: .92, metalness: 0 }), picks.length);
  const d = new THREE.Object3D();
  picks.forEach((seat, i) => {
    const t = seat.t;
    const h1 = hash('b' + seat.id), h2 = hash('h' + seat.id), h3 = hash('s' + seat.id);
    const sc = .9 + h1 * .2;
    const rotY = t.ang + (h2 - .5) * .55;
    seat.pIdx = i;
    seat.bodyM = null; seat.headM = null;
    sim.crowdBase.push(new THREE.Vector3(t.x, t.y + .5 * sc, t.z));
    sim.crowdPhase.push(h3 * 6.28);
    sim.crowdSc.push(sc); sim.crowdRot.push(rotY);
    d.position.copy(sim.crowdBase[i]);
    d.rotation.set((h3 - .5) * .14, rotY, (h2 - .5) * .12);
    d.scale.set(sc, sc, sc);
    d.updateMatrix();
    sim.crowdBody.setMatrixAt(i, d.matrix);
    seat.bodyM = d.matrix.clone();
    const c = CLOTH_TONES[Math.floor(h2 * CLOTH_TONES.length) % CLOTH_TONES.length];
    sim.crowdBody.setColorAt(i, new THREE.Color().setRGB(c[0], c[1], c[2]));
    d.position.set(t.x, t.y + .9 * sc, t.z);
    d.rotation.set((h3 - .5) * .12, rotY, 0);
    d.scale.set(sc, sc * .94, sc);
    d.updateMatrix();
    sim.crowdHead.setMatrixAt(i, d.matrix);
    seat.headM = d.matrix.clone();
    const hr = HAIR_TONES[Math.floor(h1 * HAIR_TONES.length) % HAIR_TONES.length];
    sim.crowdHead.setColorAt(i, new THREE.Color().setRGB(hr[0], hr[1], hr[2]));
  });
  if (sim.crowdBody.instanceColor) sim.crowdBody.instanceColor.needsUpdate = true;
  if (sim.crowdHead.instanceColor) sim.crowdHead.instanceColor.needsUpdate = true;
  sim.crowd = sim.crowdBody;
  scene.add(sim.crowdBody, sim.crowdHead);
}

/* الكرسي اللي انت قاعد فيه مينفعش يكون فيه حد */
function crowdSeatHidden(seat, hide) {
  if (!seat || seat.pIdx == null || !sim.crowdBody) return;
  const k = seat.pIdx;
  const zero = new THREE.Matrix4().makeScale(0.0001, 0.0001, 0.0001);
  sim.crowdBody.setMatrixAt(k, hide ? zero : seat.bodyM);
  sim.crowdHead.setMatrixAt(k, hide ? zero : seat.headM);
  sim.crowdBody.instanceMatrix.needsUpdate = true;
  sim.crowdHead.instanceMatrix.needsUpdate = true;
}

function bannerTexture(text, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 128);
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 96, 256, 32);
  g.fillStyle = fg; g.font = 'bold 62px Cairo, Tajawal, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 60);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildFlags() {
  const mats = [
    new THREE.MeshBasicMaterial({ map: bannerTexture('الأهلي', '#c31f2b', '#ffffff'), side: THREE.DoubleSide, toneMapped: false }),
    new THREE.MeshBasicMaterial({ map: bannerTexture('الزمالك', '#f2f2f6', '#c31f2b'), side: THREE.DoubleSide, toneMapped: false })
  ];
  const frameMat2 = new THREE.MeshStandardMaterial({ color: 0x0d0f15, roughness: .8, metalness: .2 });
  const frameGeo = new THREE.BoxGeometry(7.6, 4.0, 0.35);
  const geo = new THREE.PlaneGeometry(7, 3.4);
  const spots = [[136, 0], [224, 0], [48, 1], [132, 1], [228, 1], [316, 0]];
  spots.forEach(([deg, m], i) => {
    const a = deg * D2R;
    const rx = G.RX0 + 6.5, rz = G.RZ0 + 5;
    const grp = new THREE.Group();
    const frame = new THREE.Mesh(frameGeo, frameMat2);
    grp.add(frame);
    const mesh = new THREE.Mesh(geo, mats[m]);
    mesh.position.z = 0.2;
    grp.add(mesh);
    grp.position.set(Math.cos(a) * rx, 7.4, Math.sin(a) * rz);
    grp.lookAt(0, 7.4, 0);
    grp.userData.phase = i * 1.3;
    scene.add(grp);
    sim.flags.push(grp);
  });
}

function buildFlashes() {
  const N = 220;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const st = STANDS[Math.floor(Math.random() * STANDS.length)];
    const a = st.a0 + Math.random() * (st.a1 - st.a0);
    const row = 1 + Math.floor(Math.random() * ((st && st.rows) || ROWS));
    const rr = rowRadii(st, row);
    pos[i * 3] = Math.cos(a) * rr.rx;
    pos[i * 3 + 1] = rr.y + 1.4;
    pos[i * 3 + 2] = Math.sin(a) * rr.rz;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  sim.flashes = new THREE.Points(geo, new THREE.PointsMaterial({
    size: 1.7, vertexColors: true, transparent: true, opacity: .9,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
  }));
  scene.add(sim.flashes);
}

function updateMatch(dt) {
  updateTraffic(dt);
  if (!sim.ball) return;
  sim.t += dt;

  sim.minute += dt * 1.6;
  if (sim.minute >= 90) { sim.minute = 0; sim.score = [0, 0]; }
  const mm = Math.floor(sim.minute);
  if (mm !== sim.lastMinute) { sim.lastMinute = mm; updateScoreboard(); }

  const ball = sim.ball;
  if (sim.owner >= 0) {
    const p = sim.players[sim.owner];
    ball.position.set(p.pos.x + p.facing.x * 0.5, 0.24, p.pos.z + p.facing.y * 0.5);
    sim.vel.set(0, 0, 0);
    sim.passTimer -= dt;
    if (sim.passTimer <= 0) {
      const mates = sim.players.filter((q, i) => q.team === p.team && i !== sim.owner);
      const t = mates[Math.floor(Math.random() * mates.length)];
      const dx = t.pos.x - ball.position.x, dz = t.pos.z - ball.position.z;
      const d = Math.hypot(dx, dz) || 1;
      sim.vel.set(dx / d * 20, 0, dz / d * 20);
      sim.owner = -1;
      sim.passTimer = 1.1 + Math.random() * 1.5;
    }
  } else {
    ball.position.x += sim.vel.x * dt;
    ball.position.z += sim.vel.z * dt;
    const damp = Math.pow(0.55, dt);
    sim.vel.multiplyScalar(damp);
    if (ball.position.z > PITCH.hz - 0.5) { ball.position.z = PITCH.hz - 0.5; sim.vel.z *= -0.6; }
    if (ball.position.z < -PITCH.hz + 0.5) { ball.position.z = -PITCH.hz + 0.5; sim.vel.z *= -0.6; }
    if (ball.position.x > PITCH.hx - 0.5) { ball.position.x = PITCH.hx - 0.5; sim.vel.x *= -0.6; }
    if (ball.position.x < -PITCH.hx + 0.5) { ball.position.x = -PITCH.hx + 0.5; sim.vel.x *= -0.6; }
    let best = -1, bestD = 1.6;
    sim.players.forEach((p, i) => {
      if (p.team === 2) return;
      const d = Math.hypot(p.pos.x - ball.position.x, p.pos.z - ball.position.z);
      if (d < bestD) { bestD = d; best = i; }
    });
    if (best >= 0 && sim.vel.length() < 16) {
      sim.owner = best;
      sim.passTimer = 0.8 + Math.random() * 1.6;
    }
  }
  ball.rotation.x += sim.vel.z * dt * 0.6;
  ball.rotation.z -= sim.vel.x * dt * 0.6;

  const dummy = new THREE.Object3D();
  sim.players.forEach((p, i) => {
    let tx, tz;
    if (p.team === 2) {
      tx = ball.position.x * 0.55; tz = ball.position.z * 0.55 + 6;
    } else {
      tx = p.base.x + ball.position.x * 0.42;
      tz = p.base.z + ball.position.z * 0.28;
      if (sim.owner === i || (sim.owner < 0 && i % 11 === 9)) { tx = ball.position.x; tz = ball.position.z; }
    }
    const dx = tx - p.pos.x, dz = tz - p.pos.z;
    const dist = Math.hypot(dx, dz);
    const speed = (sim.owner === i ? 5.2 : 7.4);
    if (dist > 0.4) {
      const step = Math.min(dist, speed * dt);
      p.pos.x += dx / dist * step;
      p.pos.z += dz / dist * step;
      p.facing.set(dx / dist, dz / dist);
    }
    p.bob += dt * 9;
    const bobY = Math.sin(p.bob) * 0.05;
    dummy.position.set(p.pos.x, 0.62 + bobY, p.pos.z);
    dummy.rotation.set(0, Math.atan2(p.facing.x, p.facing.y), 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    sim.bodyMesh.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p.pos.x, 1.30 + bobY, p.pos.z);
    dummy.updateMatrix();
    sim.headMesh.setMatrixAt(i, dummy.matrix);
  });
  sim.bodyMesh.instanceMatrix.needsUpdate = true;
  sim.headMesh.instanceMatrix.needsUpdate = true;

  const cb = sim.crowdBody, ch = sim.crowdHead;
  if (cb && ch) {
    const total = sim.crowdBase.length;
    const n = Math.min(200, total);
    for (let k = 0; k < n; k++) {
      const i = sim.crowdCursor++ % total;
      const b = sim.crowdBase[i];
      const ph = sim.crowdPhase[i] + sim.t * 2.4;
      const sc = sim.crowdSc[i], rotY = sim.crowdRot[i];
      const bob = Math.sin(ph) * 0.05;
      dummy.position.set(b.x, b.y + bob, b.z);
      dummy.rotation.set(0, rotY, Math.sin(ph * .7) * .05);
      dummy.scale.set(sc, sc * (1 + Math.sin(ph) * .05), sc);
      dummy.updateMatrix();
      cb.setMatrixAt(i, dummy.matrix);
      dummy.position.set(b.x, b.y + 0.40 * sc + bob, b.z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(sc, sc * .94, sc);
      dummy.updateMatrix();
      ch.setMatrixAt(i, dummy.matrix);
    }
    cb.instanceMatrix.needsUpdate = true;
    ch.instanceMatrix.needsUpdate = true;
  }

  if (sim.flashes) {
    const col = sim.flashes.geometry.attributes.color;
    for (let i = 0; i < col.count; i++) {
      const v = col.getX(i) * 0.82;
      col.setXYZ(i, v, v, v);
    }
    for (let k = 0; k < 4; k++) {
      const i = Math.floor(Math.random() * col.count);
      col.setXYZ(i, 1, 1, 0.95);
    }
    col.needsUpdate = true;
  }

  sim.flags.forEach((f, i) => {
    f.rotation.z = Math.sin(sim.t * 1.6 + f.userData.phase) * 0.06;
    f.rotation.y += Math.sin(sim.t * 0.8 + i) * 0.0006;
  });
}

function updateScoreboard() {
  const el = document.getElementById('sbScore');
  const cl = document.getElementById('sbClock');
  if (!el || !cl) return;
  el.textContent = `${toAr(sim.score[0])} - ${toAr(sim.score[1])}`;
  cl.textContent = `${toAr(Math.floor(sim.minute))}′`;
}

/* ============================================================
   التشغيل
   ============================================================ */
function onResize() {
  const w = holder.clientWidth || 1, h = holder.clientHeight || 1;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  updateLabels();
}
window.addEventListener('resize', onResize);
if (window.ResizeObserver) new ResizeObserver(onResize).observe(holder);

let prevT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - prevT) / 1000);
  prevT = now;
  const k = reduceMotion ? 1 : 1 - Math.exp(-dt * 7);
  if (state.viewMode === 'seat' && state.focusSeatId) {
    const seat = seatList[seatIndexById.get(state.focusSeatId)];
    if (seat) {
      const v = seatCamera(seat);
      cam.wPos.copy(v.pos);
      cam.wTgt.copy(v.tgt);
    }
  }
  if (Math.abs(camera.fov - state.fovTarget) > 0.05) {
    camera.fov += (state.fovTarget - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();
  }
  updateMatch(dt);
  cam.pos.lerp(cam.wPos, k);
  cam.tgt.lerp(cam.wTgt, k);
  const moved = camera.position.distanceTo(cam.pos);
  camera.position.copy(cam.pos);
  camera.lookAt(cam.tgt);
  sndUpdate(dt > 0 ? moved / dt : 0);
  if (moved > 0.6 && SND.started) sndWhoosh(clamp(moved / 6, 0, 1));
  renderer.render(scene, camera);
  updateLabels();
  requestAnimationFrame(frame);
}


/* --- الوضع النهاري / الليلي --- */
function applyMode(mode) {
  state.mode = mode;
  const day = mode === 'day';
  if (skyMesh && NIGHT.skyMat) skyMesh.material = day ? NIGHT.skyMat.day : NIGHT.skyMat.night;
  if (scene.fog) {
    scene.fog.color.set(day ? 0xa9c9e6 : 0x0a0a12);
    scene.fog.near = day ? 950 : 420;
    scene.fog.far = day ? 2400 : 900;
  }
  const L = NIGHT.lights;
  if (L.amb) { L.amb.color.set(day ? 0xeef3f9 : 0x6b5c6a); L.amb.intensity = day ? 1.5 : 1.15; }
  if (L.hemi) {
    L.hemi.color.set(day ? 0xe6f1ff : 0x9a6a5c);
    L.hemi.groundColor.set(day ? 0x8f8b7e : 0x0a0a12);
    L.hemi.intensity = day ? 1.3 : 1.05;
  }
  if (L.dir) {
    L.dir.color.set(day ? 0xfffdf6 : 0xffc79a);
    L.dir.intensity = day ? 2.55 : 2.15;
    L.dir.position.set(day ? -230 : -170, day ? 300 : 95, day ? 150 : 215);
  }
  if (L.fill) { L.fill.color.set(day ? 0x9fc0f0 : 0x8aa6e0); L.fill.intensity = day ? .55 : .7; }
  if (L.rim) { L.rim.color.set(day ? 0xfff0d8 : 0xffb178); L.rim.intensity = day ? .35 : 1.5; }
  NIGHT.flood.forEach((pl) => { pl.intensity = day ? 70 : 1100; });
  NIGHT.sprites.forEach((sp) => { sp.material.opacity = day ? .1 : .85; });
  const M = NIGHT.mats;
  if (M.lamp) M.lamp.emissiveIntensity = day ? .3 : 1.5;
  if (M.fins) M.fins.color.set(day ? 0x9aa1ad : 0x30343f);
  if (M.apron) M.apron.color.set(day ? 0xb9bdc3 : 0x14141d);
  if (M.bowl) { M.bowl.color.set(day ? 0x9aa0a7 : 0x707786); M.bowl.emissiveIntensity = day ? .1 : .55; }
  if (M.kioskTop) { M.kioskTop.emissiveIntensity = day ? .08 : 1.15; M.kioskTop.color.set(day ? 0x8b8577 : 0xfff0cc); }
  if (M.leafA) M.leafA.color.set(day ? 0x3d6b45 : 0x2b5334);
  if (M.leafB) M.leafB.color.set(day ? 0x4b7a4e : 0x38653c);
  if (M.roof) { M.roof.color.set(day ? 0xb9bfc8 : 0x6a707c); M.roof.emissiveIntensity = day ? .06 : .16; }
  if (M.soffit) M.soffit.color.set(day ? 0x4c5058 : 0x2b2e38);
  if (M.purlins) M.purlins.color.set(day ? 0xd2d7de : 0x3a3e48);
  if (M.facade) { M.facade.emissiveIntensity = day ? .1 : .95; M.facade.color.set(day ? 0xcfd4de : 0x8c8f9a); }
  if (M.glowSkin) { M.glowSkin.emissiveIntensity = day ? .12 : 1.75; M.glowSkin.color.set(day ? 0xcdd0d6 : 0x9a9aa4); }
  if (M.led) M.led.color.set(day ? 0xe6e6e6 : 0xffffff);
  if (M.warm) M.warm.color.set(day ? 0xf0dcc0 : 0xffc078);
  if (M.bMat) {
    M.bMat.emissiveIntensity = day ? .04 : .5;
    M.bMat.color.set(day ? 0xffffff : 0x191b24);
    if (NIGHT.dayFacade && M.bMat.map !== NIGHT.dayFacade) { M.bMat.map = NIGHT.dayFacade; M.bMat.needsUpdate = true; }
  }
  if (sim.flashes) sim.flashes.visible = !day;
  if (NIGHT.pts.lamps) NIGHT.pts.lamps.opacity = day ? .04 : .9;
  if (NIGHT.pts.traffic) NIGHT.pts.traffic.opacity = day ? .12 : .95;
  if (M.pitch) M.pitch.emissiveIntensity = day ? .16 : .42;
  if (M.ground) { M.ground.emissiveIntensity = day ? .06 : .34; M.ground.color.set(day ? 0xffffff : 0x2b303c); }
  renderer.toneMappingExposure = day ? 1.12 : 1.32;
  document.body.classList.toggle('mode-day', day);
  const ic = document.getElementById('modeIcon'), tx = document.getElementById('modeText');
  if (ic) ic.textContent = day ? '\u263D' : '\u2600';
  if (tx) tx.textContent = day ? 'ليلي' : 'نهاري';
}

buildStadium();
buildSurroundings();
buildCityLife();
buildGoals();
buildMatch();
updateScoreboard();
paintSeats();
renderChrome();
renderLabels();
onResize();
setView(VIEW.overview(), true);
requestAnimationFrame(frame);
setTimeout(() => $('#loading').classList.add('hide'), 380);
applyMode('night');
(() => {
  const mb = document.getElementById('modeBtn');
  if (mb) mb.addEventListener('click', () => applyMode(state.mode === 'day' ? 'night' : 'day'));
})();
(() => {
  const sb = document.getElementById('soundBtn');
  if (sb) {
    sb.setAttribute('aria-pressed', SND.on ? 'true' : 'false');
    sb.classList.toggle('off', !SND.on);
    const ic = sb.querySelector('span');
    if (ic) ic.textContent = SND.on ? '♪' : '✕';
    sb.addEventListener('click', (e) => { e.stopPropagation(); sndSetOn(!SND.on); });
  }
  const kick = () => { sndStart(); };
  window.addEventListener('pointerdown', kick, { once: true, passive: true });
  window.addEventListener('wheel', kick, { once: true, passive: true });
  window.addEventListener('keydown', kick, { once: true });
})();

/* hook للتشخيص (مش بيأثر على الاستخدام) */
window.__tazkara = { THREE, applyMode, NIGHT, scene, camera, cam, VIEW, setView, state, renderer, paintSeats, renderChrome, renderLabels, STANDS, seatList, enterSeatView, SND, sndSetOn, crowdSeatHidden, selectStand, selectBlock, toggleSeat, renderSeatSheet };

/* ============================================================
   حياة المدينة: أعمدة نور، عربيات ماشية، تبادل، محطة، تلال
   ============================================================ */
function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(255,255,255,1)');
  rg.addColorStop(.3, 'rgba(255,235,190,.85)');
  rg.addColorStop(1, 'rgba(255,210,150,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function buildCityLife() {
  const dot = dotTexture();
  const small = isSmallScreen();

  /* أعمدة النور على الطريق الدائري والشوارع */
  const lampPts = [];
  const ringN = small ? 90 : 150;
  for (let i = 0; i < ringN; i++) {
    const a = (i / ringN) * Math.PI * 2;
    lampPts.push(Math.cos(a) * (G.RX0 + 88), 7.5, Math.sin(a) * (G.RZ0 + 80));
    lampPts.push(Math.cos(a) * (G.RX0 + 112), 7.5, Math.sin(a) * (G.RZ0 + 104));
  }
  const gridN = small ? 60 : 120;
  for (let i = 0; i < gridN; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 210 + Math.random() * 430;
    lampPts.push(Math.cos(a) * r, 6.5, Math.sin(a) * r);
  }
  const lampGeo = new THREE.BufferGeometry();
  lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(lampPts, 3));
  const lamps = new THREE.Points(lampGeo, new THREE.PointsMaterial({
    map: dot, color: 0xffd9a2, size: 6, sizeAttenuation: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, opacity: .9
  }));
  NIGHT.pts.lamps = lamps.material;
  scene.add(lamps);

  /* عربيات ماشية على الطريق الدائري */
  const nT = small ? 210 : 430;
  const pos = new Float32Array(nT * 3);
  const col = new Float32Array(nT * 3);
  const data = [];
  for (let i = 0; i < nT; i++) {
    const lane = i % 2 === 0;
    data.push({
      a: Math.random() * Math.PI * 2,
      sp: (lane ? 1 : -1) * (0.055 + Math.random() * 0.05),
      rx: G.RX0 + (lane ? 86 : 92),
      rz: G.RZ0 + (lane ? 78 : 84)
    });
    const warm = lane ? 1 : 0;
    col[i * 3] = 1;
    col[i * 3 + 1] = warm ? 0.95 : 0.35;
    col[i * 3 + 2] = warm ? 0.8 : 0.25;
  }
  const tGeo = new THREE.BufferGeometry();
  tGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  tGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const traffic = new THREE.Points(tGeo, new THREE.PointsMaterial({
    map: dot, size: 9, sizeAttenuation: true, transparent: true, vertexColors: true,
    depthWrite: false, blending: THREE.AdditiveBlending, opacity: .95
  }));
  NIGHT.pts.traffic = traffic.material;
  scene.add(traffic);
  sim.traffic = traffic;
  sim.trafficData = data;

  /* تلال وحقول داكنة على الجانب البعيد */


  /* محطة مترو/قطار بسقف مضاء */
  const station = new THREE.Group();
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(112, 1.0, 32),
    new THREE.MeshStandardMaterial({
      color: 0x3c4350, roughness: .8, metalness: .2,
      emissive: 0xffd8a0, emissiveIntensity: .12
    })
  );
  canopy.position.set(0, 9.4, 2);
  station.add(canopy);
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(113, 1.6, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: .9 }));
  fascia.position.set(0, 8.9, 18.2);
  station.add(fascia);
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(120, 1.1, 2.2),
    new THREE.MeshBasicMaterial({ color: 0xffe0a8, toneMapped: false })
  );
  strip.position.set(0, 8.2, 13);
  station.add(strip);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x1d2230, roughness: .8 });
  for (let i = -2; i <= 2; i++) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(1.4, 9, 1.4), postMat);
    post.position.set(i * 24, 4.5, 14);
    station.add(post);
  }
  station.position.set(-120, 0, -300);
  station.rotation.y = 0.12;
  scene.add(station);

  /* منحدرات التبادل (حلقات) */
  const rampMat = new THREE.MeshStandardMaterial({ color: 0x262c3c, roughness: .9, metalness: .1 });
  [[-300, -60, 34], [-268, -34, 26], [-306, -8, 22]].forEach(([x, z, r]) => {
    const ramp = new THREE.Mesh(new THREE.TorusGeometry(r, 2.4, 6, 28, Math.PI * 1.5), rampMat);
    ramp.rotation.x = -Math.PI / 2;
    ramp.position.set(x, 2.2, z);
    scene.add(ramp);
    const lights = [];
    for (let k = 0; k <= 10; k++) {
      const a = (k / 10) * Math.PI * 1.55;
      lights.push(x + Math.cos(a) * r, 5.4, z + Math.sin(a) * r);
    }
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.Float32BufferAttribute(lights, 3));
    scene.add(new THREE.Points(g2, new THREE.PointsMaterial({
      map: dot, color: 0xffcf96, size: 5.5, sizeAttenuation: true, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending
    })));
  });
}

function updateTraffic(dt) {
  if (skyMesh) skyMesh.position.copy(camera.position);
  if (!sim.traffic || !sim.trafficData.length) return;
  const arr = sim.traffic.geometry.attributes.position.array;
  for (let i = 0; i < sim.trafficData.length; i++) {
    const d = sim.trafficData[i];
    d.a += d.sp * dt;
    arr[i * 3] = Math.cos(d.a) * d.rx;
    arr[i * 3 + 1] = 1.4;
    arr[i * 3 + 2] = Math.sin(d.a) * d.rz;
  }
  sim.traffic.geometry.attributes.position.needsUpdate = true;
}

function skinTexture() {
  const W = 512, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  /* الأساس: تدرّج من أسود عند القاعدة إلى أحمر في الشريط الأوسط إلى حافة باردة أعلى */
  const grad = g.createLinearGradient(0, H, 0, 0);
  grad.addColorStop(0.00, '#07080c');
  grad.addColorStop(0.10, '#0c0a10');
  grad.addColorStop(0.26, '#4a1118');
  grad.addColorStop(0.44, '#b81f2a');
  grad.addColorStop(0.56, '#e03440');
  grad.addColorStop(0.70, '#8e1a24');
  grad.addColorStop(0.86, '#2a1a22');
  grad.addColorStop(1.00, '#171b26');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  /* أضلاع رفيعة جدًا متلاصقة: خط فاتح وخط ظل كل 4 بكسل */
  for (let x = 0; x < W; x += 4) {
    g.fillStyle = 'rgba(255,255,255,.055)';
    g.fillRect(x, 0, 1.2, H);
    g.fillStyle = 'rgba(0,0,0,.42)';
    g.fillRect(x + 2.2, 0, 1.6, H);
  }
  /* لمعة أفقية ناعمة عبر الشريط الأوسط */
  const sheen = g.createLinearGradient(0, H * 0.34, 0, H * 0.72);
  sheen.addColorStop(0, 'rgba(255,120,120,0)');
  sheen.addColorStop(0.5, 'rgba(255,180,170,.16)');
  sheen.addColorStop(1, 'rgba(255,120,120,0)');
  g.fillStyle = sheen; g.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(240, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function netTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(255,255,255,.75)';
  g.lineWidth = 1.6;
  for (let i = 0; i <= 64; i += 8) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(64, i); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);

/* ============================================================
   تذكرة — ديمو حجز تذاكر استاد القاهرة الدولي
   واجهة عربية RTL + خريطة استاد ثلاثية الأبعاد
   ============================================================ */

/* ---------------- أدوات ---------------- */
const AR = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
const toAr = (v) => String(v).replace(/[0-9]/g, (d) => AR[+d]);
const num = (n) => toAr(Number(n).toLocaleString('en-US'));
const money = (n) => num(n) + ' جنيه';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, cls, html) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
};
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967295;
}

/* ---------------- بيانات المباراة والاستاد ---------------- */
const MATCH = {
  comp: 'الدوري المصري الممتاز · الجولة 12',
  home: { name: 'الأهلي', short: 'أ' },
  away: { name: 'الزمالك', short: 'ز' },
  date: 'الجمعة 18 ديسمبر 2026',
  time: '8:00 مساءً',
  venue: 'استاد القاهرة الدولي',
  city: 'المدينة الرياضية · القاهرة'
};

const ROWS = 9;
const SEATS_PER_ROW = 12;
const MAX_SEATS = 4;
const FEE = 20; // رسوم خدمة لكل تذكرة

const G = { RX0: 84, RZ0: 61, RX_STEP: 1.05, RZ_STEP: 0.86, RISE: 0.82 };

/* ثلاثة أدوار متراكبة + صناديق ضيافة بين الأرضي والثاني */
const DECKS = {
  lower: { rx: 0,   rz: 0,   y: 0.9,  rows: 9, spc: 12, label: 'الدور الأرضي' },
  vip:   { rx: 8.6, rz: 7.0, y: 8.9,  rows: 4, spc: 10, label: 'صناديق الضيافة' },
  mid:   { rx: 13.6,rz: 11.0,y: 11.4, rows: 9, spc: 12, label: 'الدور الثاني' },
  upper: { rx: 28.0,rz: 22.8,y: 22.6, rows: 9, spc: 12, label: 'الدور الثالث' }
};

const STAND_DEFS = [
  /* الدور الأرضي */
  { id: 'w',   code: 101, name: 'المقصورة الرئيسية', sub: 'الدور الأرضي · مسقوف', price: 1200, prefix: 'غ', gate: 'A', tier: 'lower', blocks: 8, a0: 136, a1: 224, color: '#f7d060' },
  { id: 'e',   code: 102, name: 'المدرج الشرقي',     sub: 'الدور الأرضي · في الشمس', price: 700, prefix: 'ش', gate: 'B', tier: 'lower', blocks: 8, a0: -44, a1: 44,  color: '#7fb2f7' },
  { id: 's',   code: 103, name: 'المدرج الجنوبي',    sub: 'الدور الأرضي',           price: 450, prefix: 'ج', gate: 'D', tier: 'lower', blocks: 8, a0: 48,  a1: 132, color: '#8de0b6' },
  { id: 'n',   code: 104, name: 'المدرج الشمالي',    sub: 'الدور الأرضي',           price: 450, prefix: 'ب', gate: 'C', tier: 'lower', blocks: 8, a0: 228, a1: 316, color: '#f2a3a3' },
  /* صناديق الضيافة */
  { id: 'vip', code: 301, name: 'صناديق الضيافة',    sub: 'بين الأرضي والثاني · خلف زجاج', price: 3500, prefix: 'ض', gate: 'V', tier: 'vip', blocks: 6, a0: 143, a1: 217, color: '#ffd88a' },
  /* الدور الثاني */
  { id: 'w2',  code: 111, name: 'المدرج الغربي',     sub: 'الدور الثاني · مسقوف',   price: 900, prefix: 'غ٢', gate: 'A', tier: 'mid', blocks: 8, a0: 136, a1: 224, color: '#e7c06a' },
  { id: 'e2',  code: 112, name: 'المدرج الشرقي',     sub: 'الدور الثاني',           price: 550, prefix: 'ش٢', gate: 'B', tier: 'mid', blocks: 8, a0: -44, a1: 44,  color: '#6f9fe0' },
  { id: 's2',  code: 113, name: 'المدرج الجنوبي',    sub: 'الدور الثاني',           price: 350, prefix: 'ج٢', gate: 'D', tier: 'mid', blocks: 8, a0: 48,  a1: 132, color: '#79c9a2' },
  { id: 'n2',  code: 114, name: 'المدرج الشمالي',    sub: 'الدور الثاني',           price: 350, prefix: 'ب٢', gate: 'C', tier: 'mid', blocks: 8, a0: 228, a1: 316, color: '#dd9090' },
  /* الدور الثالث */
  { id: 'w3',  code: 121, name: 'الدرجة الثالثة غرب', sub: 'الدور الثالث · أعلى المدرج', price: 400, prefix: 'ع.غ', gate: 'A', tier: 'upper', blocks: 8, a0: 136, a1: 224, color: '#c9a8f2' },
  { id: 'e3',  code: 122, name: 'الدرجة الثالثة شرق', sub: 'الدور الثالث',           price: 300, prefix: 'ع.ش', gate: 'B', tier: 'upper', blocks: 8, a0: -44, a1: 44,  color: '#a8c4f2' },
  { id: 's3',  code: 123, name: 'الدرجة الثالثة جنوب', sub: 'الدور الثالث',          price: 175, prefix: 'ع.ج', gate: 'F', tier: 'upper', blocks: 8, a0: 52,  a1: 128, color: '#f2cf9a' },
  { id: 'n3',  code: 124, name: 'الدرجة الثالثة شمال', sub: 'الدور الثالث',          price: 175, prefix: 'ع.ب', gate: 'E', tier: 'upper', blocks: 8, a0: 232, a1: 308, color: '#e9b0c8' }
];

const D2R = Math.PI / 180;

const STANDS = STAND_DEFS.map((def) => {
  const deck = DECKS[def.tier] || DECKS.lower;
  const rows = deck.rows, spc = deck.spc;
  const span = (def.a1 - def.a0) * D2R;
  const gap = 0.028;
  const bw = (span - gap * (def.blocks - 1)) / def.blocks;
  const blocks = [];
  for (let b = 0; b < def.blocks; b++) {
    const a0 = def.a0 * D2R + b * (bw + gap);
    const a1 = a0 + bw;
    const seats = [];
    let avail = 0;
    for (let r = 1; r <= rows; r++) {
      for (let s = 1; s <= spc; s++) {
        const id = `${def.id}-${b + 1}-${r}-${s}`;
        const sold = hash(id) < 0.22;
        if (!sold) avail++;
        seats.push({ id, row: r, num: s, sold, standId: def.id, blockId: `${def.id}-${b + 1}` });
      }
    }
    blocks.push({ id: `${def.id}-${b + 1}`, idx: b, name: `${def.prefix}${toAr(b + 1)}`, a0, a1, seats, avail });
  }
  return { ...def, rows, spc, deck, a0: def.a0 * D2R, a1: def.a1 * D2R, blocks, total: blocks.reduce((acc, bl) => acc + bl.avail, 0) };
});

const STAND_BY_ID = Object.fromEntries(STANDS.map((s) => [s.id, s]));

/* ---------------- الحالة ---------------- */
const state = {
  step: 'stand',          // stand | block | seat | pay
  standId: null,
  blockId: null,
  selected: new Map(),    // seatId -> { seat, stand, block }
  holdEnds: 0,
  hoverSeatId: null,
  viewMode: 'map',      // map | seat
  focusSeatId: null,
  lookYaw: 0,
  lookPitch: 0,
  fovTarget: 42
};

const getStand = (id) => STAND_BY_ID[id] || null;
const getBlock = (standId, blockId) => {
  const st = getStand(standId);
  return st ? st.blocks.find((b) => b.id === blockId) || null : null;
};
const selectedList = () => [...state.selected.values()];
const totalPrice = () => selectedList().reduce((acc, it) => acc + it.stand.price + FEE, 0);

/* ============================================================
   الواجهة السينمائية: شريط علوي هادي وشريط سفلي فيه السعر والشراء
   ============================================================ */
const ui = {
  labels: $('#labels'),
  toast: $('#toast'),
  hint: $('#hint'),
  seatTip: $('#seatTip'),
  secNum: $('#secNum'),
  secRow: $('#secRow'),
  secName: $('#secName'),
  viewLine: $('#viewLine'),
  buy: $('#buyBtn'),
  buyPrice: $('#buyPrice'),
  pick: $('#pickBtn'),
  grid: $('#gridBtn')
};

let toastTimer = 0;
function toast(msg) {
  ui.toast.textContent = msg;
  ui.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 2600);
}

function currentSeat() {
  if (!state.focusSeatId) return null;
  const idx = seatIndexById.get(state.focusSeatId);
  return idx == null ? null : seatList[idx];
}

function renderChrome() {
  const st = getStand(state.standId);
  const bl = state.blockId ? getBlock(state.standId, state.blockId) : null;
  const seat = currentSeat();
  const sel = selectedList();

  ui.secNum.textContent = st ? String(st.code) : '—';
  if (seat) ui.secRow.textContent = `صف ${toAr(seat.row)} · كرسي ${toAr(seat.num)}`;
  else if (st && bl) ui.secRow.textContent = 'اختار كرسي';
  else if (st) ui.secRow.textContent = 'اختار بلوك';
  else ui.secRow.textContent = 'اختار مدرجك';

  ui.secName.textContent = st ? (bl ? `${st.name} · بلوك ${bl.name}` : st.name) : 'استاد القاهرة الدولي';
  const isVip = st && st.tier === 'vip';
  ui.viewLine.textContent = seat
    ? (isVip
      ? `منظر من الصندوق خلف الزجاج · بوفيه وشاشة ومدخل خاص وجرسون`
      : `منظر من الصف ${toAr(seat.row)}، كرسي ${toAr(seat.num)}`)
    : 'اضغط على كرسي تشوف المنظر منه';

  ui.buy.disabled = sel.length === 0;
  ui.buyPrice.textContent = sel.length ? money(totalPrice()) : '—';
  ui.pick.hidden = state.step === 'stand' && state.viewMode === 'map';
  ui.grid.hidden = !(bl && state.viewMode === 'map');
  ui.hint.hidden = state.viewMode === 'seat' || state.step !== 'stand';
}

/* شبكة الكراسي في شيت سفلي (اختيار دقيق للموبايل) */
function renderSeatSheet() {
  const st = getStand(state.standId);
  const bl = getBlock(state.standId, state.blockId);
  const body = $('#bsBody');
  if (!st || !bl) { body.replaceChildren(); return; }
  $('#bsTitle').textContent = `${st.name} · بلوك ${bl.name}`;

  const mapWrap = el('div', 'seatmap-wrap');
  const map = el('div', 'seatmap');
  map.appendChild(el('div', 'screen-bar', 'ناحية الملعب'));
  for (let r = 1; r <= st.rows; r++) {
    const row = el('div', 'srow');
    row.appendChild(el('span', 'rn', `ص${toAr(r)}`));
    for (let s = 1; s <= st.spc; s++) {
      const seat = bl.seats.find((x) => x.row === r && x.num === s);
      const b = el('button', 'seat');
      b.type = 'button';
      b.dataset.seat = seat.id;
      b.textContent = toAr(s);
      if (seat.sold) {
        b.classList.add('sold');
        b.disabled = true;
        b.setAttribute('aria-label', `صف ${toAr(r)} كرسي ${toAr(s)}، محجوز`);
      } else {
        b.setAttribute('aria-label', `صف ${toAr(r)} كرسي ${toAr(s)}، ${num(st.price)} جنيه`);
        b.addEventListener('click', () => { toggleSeat(seat); renderSeatSheet(); });
      }
      if (state.selected.has(seat.id)) b.classList.add('sel');
      row.appendChild(b);
    }
    map.appendChild(row);
  }
  mapWrap.appendChild(map);

  const legend = el('div', 'seat-legend');
  legend.innerHTML = `
    <span><i style="background:#1b1b26;border:1px solid #2b2b3d"></i>متاح</span>
    <span><i style="background:#f7d060"></i>مختار</span>
    <span><i style="background:#141420;border:1px solid #1d1d29"></i>محجوز</span>`;

  body.replaceChildren(mapWrap, legend,
    el('p', 'note', `سعر الكرسي ${num(st.price)} جنيه + ${num(FEE)} جنيه رسوم خدمة · الحد الأقصى ${num(MAX_SEATS)} كراسي · بوابة ${st.gate}`));
}

/* ============================================================
   المشهد ثلاثي الأبعاد
   ============================================================ */
const holder = $('#canvasHolder');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,
  window.matchMedia('(max-width: 760px)').matches ? 1.5 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.32;
holder.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x0a0a12, 420, 900);
const NIGHT = { lights:{}, mats:{}, pts:{}, sprites:[], flood:[], sky:{} };
const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 2200);

const SEAT_COLORS = {
  avail: new THREE.Color('#3f4a6b'),
  dim: new THREE.Color('#232734'),
  sold: new THREE.Color('#1b1e29'),
  sel: new THREE.Color('#f7d060'),
  hover: new THREE.Color('#6b7aa6')
};
/* ألوان المدرجات زي الاستادات الحقيقية: بلوكات أحمر وأزرق وأبيض */
const SEAT_PALETTE = {
  red: new THREE.Color('#b8352a'),
  red2: new THREE.Color('#9a2f27'),
  blue: new THREE.Color('#2b4a8f'),
  blue2: new THREE.Color('#27406f'),
  white: new THREE.Color('#cdd2d8'),
  gold: new THREE.Color('#d9b263')
};
const CLOTH_TONES = [
  [.09, .11, .17], [.15, .16, .19], [.21, .14, .12], [.11, .15, .13], [.29, .30, .33],
  [.35, .19, .19], [.13, .19, .29], [.41, .39, .35], [.24, .09, .09], [.08, .09, .10],
  [.33, .26, .16], [.18, .22, .28]
];
const HAIR_TONES = [
  [.06, .05, .04], [.11, .08, .05], [.19, .13, .08], [.29, .21, .12],
  [.05, .05, .06], [.37, .31, .23], [.14, .10, .07]
];
const STAND_SEAT_TONE = {
  w: 'red', e: 'blue', s: 'red2', n: 'white',
  vip: 'gold',
  w2: 'red2', e2: 'blue2', s2: 'white', n2: 'red',
  w3: 'blue', e3: 'white', s3: 'blue2', n3: 'red2'
};

function rowRadii(stand, row) {
  const d = (stand && stand.deck) || DECKS.lower;
  return {
    rx: G.RX0 + d.rx + (row - 1) * G.RX_STEP,
    rz: G.RZ0 + d.rz + (row - 1) * G.RZ_STEP,
    y: d.y + (row - 1) * G.RISE
  };
}

/* --- أرضية الملعب --- */
function pitchTexture() {
  const M = 16, W = 105 * M, H = 68 * M;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#43b46b');
  grad.addColorStop(0.5, '#38a45c');
  grad.addColorStop(1, '#2f9250');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  const bands = 22;
  for (let i = 0; i < bands; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,.095)' : 'rgba(0,0,0,.085)';
    g.fillRect(i * W / bands, 0, W / bands, H);
  }
  /* قصّة ناعمة عبر عرض الملعب */
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,.022)' : 'rgba(0,0,0,.022)';
    g.fillRect(0, i * H / 8, W, H / 8);
  }
  g.strokeStyle = 'rgba(255,255,255,.86)';
  g.lineWidth = 0.17 * M;
  const m = 0.7 * M;
  const rect = (x, y, w, h) => { g.strokeRect(m + x * M, m + y * M, w * M, h * M); };
  const circle = (x, y, r, a0 = 0, a1 = Math.PI * 2) => {
    g.beginPath(); g.arc(m + x * M, m + y * M, r * M, a0, a1); g.stroke();
  };
  rect(0, 0, 103.6, 66.6);
  g.beginPath(); g.moveTo(m + 51.8 * M, m); g.lineTo(m + 51.8 * M, m + 66.6 * M); g.stroke();
  circle(51.8, 33.3, 9.15);
  g.fillStyle = 'rgba(255,255,255,.9)';
  g.beginPath(); g.arc(m + 51.8 * M, m + 33.3 * M, 0.32 * M, 0, Math.PI * 2); g.fill();
  rect(0, 12.98, 16.5, 40.32);
  rect(0, 24.14, 5.5, 18.32);
  rect(87.1, 12.98, 16.5, 40.32);
  rect(98.1, 24.14, 5.5, 18.32);
  g.beginPath(); g.arc(m + 11 * M, m + 33.3 * M, 0.28 * M, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(m + 92.6 * M, m + 33.3 * M, 0.28 * M, 0, Math.PI * 2); g.fill();
  circle(11, 33.3, 9.15, -Math.PI * 0.34, Math.PI * 0.34);
  circle(92.6, 33.3, 9.15, Math.PI * 0.66, Math.PI * 1.34);
  circle(0, 0, 1, 0, Math.PI / 2);
  circle(103.6, 0, 1, Math.PI / 2, Math.PI);
  circle(0, 66.6, 1, -Math.PI / 2, 0);
  circle(103.6, 66.6, 1, Math.PI, Math.PI * 1.5);
  const vig = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,.28)');
  g.fillStyle = vig; g.fillRect(0, 0, W, H);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

function ellipseRing(rxIn, rzIn, rxOut, rzOut, mat, y) {
  const shape = new THREE.Shape();
  shape.absellipse(0, 0, rxOut, rzOut, 0, Math.PI * 2, false, 0);
  const hole = new THREE.Path();
  hole.absellipse(0, 0, rxIn, rzIn, 0, Math.PI * 2, true, 0);
  shape.holes.push(hole);
  const geo = new THREE.ShapeGeometry(shape, 128);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = y || 0;
  return mesh;
}

function ellipseSurface(profile, a0, a1, segs, mat) {
  const pos = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const a = a0 + (a1 - a0) * i / segs;
    const c = Math.cos(a), s = Math.sin(a);
    for (const p of profile) pos.push((G.RX0 + p[0]) * c, p[2], (G.RZ0 + p[1]) * s);
  }
  const P = profile.length;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < P - 1; j++) {
      const a = i * P + j, b = a + 1, c2 = (i + 1) * P + j, d = c2 + 1;
      idx.push(a, c2, b, b, c2, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const uv = [];
  for (let i = 0; i <= segs; i++) {
    for (let j = 0; j < P; j++) uv.push(i / segs, j / (P - 1));
  }
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function standProfile(stand) {
  const d = stand.deck || DECKS.lower;
  const pts = [];
  if (stand.tier === 'lower') {
    pts.push([0, 0, 0]);
    pts.push([0, 0, 0.85]);
  } else {
    pts.push([d.rx - 1.3, d.rz - 1.1, d.y - 3.6]);
    pts.push([d.rx - 1.3, d.rz - 1.1, d.y - 0.1]);
  }
  for (let r = 1; r <= stand.rows; r++) {
    const rr = rowRadii(stand, r);
    const drx = rr.rx - G.RX0, drz = rr.rz - G.RZ0;
    const y = rr.y - 0.24;
    pts.push([drx - G.RX_STEP * 0.52, drz - G.RZ_STEP * 0.52, y]);
    pts.push([drx + G.RX_STEP * 0.52, drz + G.RZ_STEP * 0.52, y]);
    pts.push([drx + G.RX_STEP * 0.52, drz + G.RZ_STEP * 0.52, y + G.RISE]);
  }
  const last = rowRadii(stand, stand.rows);
  pts.push([last.rx - G.RX0 + 1.6, last.rz - G.RZ0 + 1.4, last.y + G.RISE + 1.9]);
  return pts;
}

let seatMesh = null;
const seatList = [];   // instanceIndex -> seat
const seatIndexById = new Map();

/* ============================================================
   الصوت: همهمة جمهور حية مربوطة بحركة الكاميرا
   ============================================================ */
const SND = {
  ctx: null, master: null, crowd: null, started: false, motion: 0,
  on: (localStorage.getItem('tazkara-sound') !== 'off')
};

function noiseBuffer(ctx, secs) {
  const n = Math.floor(ctx.sampleRate * secs);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return buf;
}

function sndStart() {
  if (SND.started || !SND.on) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  let ctx;
  try { ctx = new AC(); } catch (e) { return; }
  SND.ctx = ctx;
  SND.master = ctx.createGain();
  SND.master.gain.value = 0;
  SND.master.connect(ctx.destination);
  const buf = noiseBuffer(ctx, 3);
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 560; bp.Q.value = .5;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
  const g = ctx.createGain(); g.gain.value = .55;
  src.connect(bp); bp.connect(lp); lp.connect(g); g.connect(SND.master);
  const src2 = ctx.createBufferSource(); src2.buffer = buf; src2.loop = true;
  src2.playbackRate.value = 1.83;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2400;
  const g2 = ctx.createGain(); g2.gain.value = .1;
  src2.connect(hp); hp.connect(g2); g2.connect(SND.master);
  const lfo = ctx.createOscillator(); lfo.frequency.value = .055;
  const lfoG = ctx.createGain(); lfoG.gain.value = .16;
  lfo.connect(lfoG); lfoG.connect(g.gain); lfo.start();
  src.start(); src2.start();
  SND.crowd = g;
  SND.started = true;
  SND.master.gain.setTargetAtTime(SND.on ? .4 : 0, ctx.currentTime, .6);
  if (ctx.state === 'suspended') ctx.resume();
}

let sndWhooshAt = 0;
function sndWhoosh(strength) {
  if (!SND.started || !SND.on || !SND.ctx) return;
  const ctx = SND.ctx, now = ctx.currentTime;
  if (now - sndWhooshAt < .22) return;
  sndWhooshAt = now;
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx, .35);
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.1;
  bp.frequency.setValueAtTime(320, now);
  bp.frequency.exponentialRampToValueAtTime(1500, now + .3);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(Math.min(.22, .05 + strength * .2), now + .07);
  g.gain.exponentialRampToValueAtTime(0.0001, now + .34);
  src.connect(bp); bp.connect(g); g.connect(SND.master);
  src.start(now); src.stop(now + .36);
}

function sndCheer() {
  if (!SND.started || !SND.on || !SND.ctx) return;
  const ctx = SND.ctx, now = ctx.currentTime;
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx, 1.4);
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = .8;
  bp.frequency.setValueAtTime(420, now);
  bp.frequency.linearRampToValueAtTime(1250, now + .5);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(.26, now + .18);
  g.gain.linearRampToValueAtTime(.15, now + .7);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
  src.connect(bp); bp.connect(g); g.connect(SND.master);
  src.start(now); src.stop(now + 1.35);
}

function sndSetOn(on) {
  SND.on = on;
  try { localStorage.setItem('tazkara-sound', on ? 'on' : 'off'); } catch (e) {}
  const b = document.getElementById('soundBtn');
  if (b) {
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.classList.toggle('off', !on);
    const ic = b.querySelector('span');
    if (ic) ic.textContent = on ? '\u266A' : '\u2715';
  }
  if (on) {
    sndStart();
    if (SND.ctx && SND.master) {
      if (SND.ctx.state === 'suspended') SND.ctx.resume();
      SND.master.gain.setTargetAtTime(.4, SND.ctx.currentTime, .5);
    }
  } else if (SND.ctx && SND.master) {
    SND.master.gain.setTargetAtTime(0, SND.ctx.currentTime, .25);
  }
}

/* مستوى الصوت بيطلع مع حركة الكاميرا */
function sndUpdate(speed) {
  if (!SND.started || !SND.ctx) return;
  const m = clamp(speed / 55, 0, 1);
  SND.motion = m;
  const target = SND.on ? (.12 + m * .62) : 0;
  SND.master.gain.setTargetAtTime(target, SND.ctx.currentTime, .3);
}

function buildStadium() {
  /* أرضية خلفية */
  const groundTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(256, 256, 40, 256, 256, 256);
    rg.addColorStop(0, 'rgba(30,32,46,1)');
    rg.addColorStop(.55, 'rgba(17,18,27,.92)');
    rg.addColorStop(1, 'rgba(10,10,16,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 512, 512);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(300, 64).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: groundTex, transparent: true, roughness: 1, metalness: 0, depthWrite: false })
  );
  ground.position.y = -0.06;
  scene.add(ground);

  /* مدرج خرساني خارجي */
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x14141d, roughness: 1 });
  NIGHT.mats.apron = apronMat;
  const apron = ellipseRing(G.RX0 - 6, G.RZ0 - 5, G.RX0 + 44, G.RZ0 + 38, apronMat, 0.02);
  scene.add(apron);

  /* مضمار الجري */
  const track = ellipseRing(70, 48, 82, 59.4,
    new THREE.MeshStandardMaterial({ color: 0x7a3a30, roughness: .95 }), 0.03);
  scene.add(track);

  /* الملعب */
  const pitchTex = pitchTexture();
  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(105, 68).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      map: pitchTex, emissiveMap: pitchTex, emissive: 0xffffff, emissiveIntensity: .42,
      color: 0xd8d8d8, roughness: .92, metalness: 0
    })
  );
  pitch.position.y = 0.06;
  NIGHT.mats.pitch = pitch.material;
  scene.add(pitch);

  /* حافة إعلانية مضيئة حول الملعب */
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x1b1b26, emissive: 0xf7d060, emissiveIntensity: .55, roughness: .6 });
  const led = ellipseRing(83.6, 60.9, 84.6, 61.7, ledMat, 0.9);
  scene.add(led);

  /* جسم المدرجات */
  const bowlMat = new THREE.MeshStandardMaterial({ color: 0x707786, emissive: 0x232b3a, emissiveIntensity: .55, roughness: .95, metalness: .03, side: THREE.DoubleSide });
  NIGHT.mats.bowl = bowlMat;
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x2a2e3f, emissive: 0xf7d060, emissiveIntensity: .5, roughness: .6, side: THREE.DoubleSide });
  STANDS.forEach((stand) => {
    const shell = ellipseSurface(standProfile(stand), stand.a0, stand.a1, 26, bowlMat);
    scene.add(shell);
    const last = rowRadii(stand, stand.rows);
    const drx = last.rx - G.RX0 + 1.6, drz = last.rz - G.RZ0 + 1.4;
    const yTop = last.y + G.RISE + 1.9;
    const edge = ellipseSurface([
      [drx - 0.2, drz - 0.2, yTop],
      [drx + 0.9, drz + 0.8, yTop]
    ], stand.a0, stand.a1, 22, edgeMat);
    scene.add(edge);
  });

  /* جدار داخلي داكن يسدّ فراغات الزوايا بين المدرجات (كان بيبان منه ضوء الواجهة) */
  const gapWall = ellipseSurface([[36.9, 30.9, 0], [36.9, 30.9, 30.2]], 0, Math.PI * 2, 160,
    new THREE.MeshStandardMaterial({ color: 0x0b0c11, roughness: .95, metalness: .05, side: THREE.DoubleSide }));
  scene.add(gapWall);

  /* الكراسي */
  const total = STANDS.reduce((acc, s) => acc + s.blocks.length * s.rows * s.spc, 0);
  const seatGeo = new THREE.BoxGeometry(1, 0.32, 0.74);
  const seatMat = new THREE.MeshStandardMaterial({ roughness: .72, metalness: .06 });
  seatMesh = new THREE.InstancedMesh(seatGeo, seatMat, total);
  seatMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  const dummy = new THREE.Object3D();
  let i = 0;
  STANDS.forEach((stand) => {
    stand.blocks.forEach((bl) => {
      const dA = (bl.a1 - bl.a0) / stand.spc;
      for (let r = 1; r <= stand.rows; r++) {
        const rr = rowRadii(stand, r);
        for (let s = 1; s <= stand.spc; s++) {
          const seat = bl.seats[(r - 1) * stand.spc + (s - 1)];
          const a = bl.a0 + dA * (s - 0.5);
          const cos = Math.cos(a), sin = Math.sin(a);
          const px = rr.rx * cos, pz = rr.rz * sin;
          const tx = -rr.rx * sin, tz = rr.rz * cos;
          const tl = Math.hypot(tx, tz) || 1;
          const ang = Math.atan2(-tz / tl, tx / tl);
          const arc = Math.hypot(rr.rx * sin, rr.rz * cos) * dA;
          dummy.position.set(px, rr.y + 0.18, pz);
          dummy.rotation.set(0, ang, 0);
          dummy.scale.set(Math.max(0.42, arc * 0.8), 1, 1);
          dummy.updateMatrix();
          seatMesh.setMatrixAt(i, dummy.matrix);
          seatMesh.setColorAt(i, SEAT_COLORS.avail);
          seat.p = { x: px, y: rr.y + 0.34, z: pz };
          seat.t = { x: px, z: pz, y: rr.y, ang, w: Math.max(0.42, arc * 0.8) };
          const tone = STAND_SEAT_TONE[stand.id] || 'blue';
          const base = SEAT_PALETTE[tone].clone();
          const j = ((hash(seat.id) - .5) * .16);
          base.offsetHSL(0, 0, j);
          seat.base = base;
          seat.inst = i;
          seatList[i] = seat;
          seatIndexById.set(seat.id, i);
          i++;
        }
      }
    });
  });
  seatMesh.instanceMatrix.needsUpdate = true;
  if (seatMesh.instanceColor) seatMesh.instanceColor.needsUpdate = true;
  scene.add(seatMesh);

  /* صناديق الضيافة: زجاج + إطار ذهبي + فواصل + إضاءة دافئة */
  const vipStand = STAND_BY_ID['vip'];
  if (vipStand) {
    const dv = DECKS.vip;
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xcfe2ff, transparent: true, opacity: .17, roughness: .04, metalness: .1,
      side: THREE.DoubleSide, depthWrite: false
    });
    const front = ellipseSurface([
      [dv.rx - 1.15, dv.rz - 0.95, dv.y - 0.3],
      [dv.rx - 1.15, dv.rz - 0.95, dv.y + 3.7]
    ], vipStand.a0, vipStand.a1, 44, glassMat);
    scene.add(front);
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0x2a2418, emissive: 0xffd88a, emissiveIntensity: .95, roughness: .45, metalness: .7, side: THREE.DoubleSide
    });
    const rail = ellipseSurface([
      [dv.rx - 1.55, dv.rz - 1.3, dv.y + 3.6],
      [dv.rx - 1.12, dv.rz - 0.92, dv.y + 3.85]
    ], vipStand.a0, vipStand.a1, 44, goldMat);
    scene.add(rail);
    const sill = ellipseSurface([
      [dv.rx - 1.5, dv.rz - 1.25, dv.y - 0.5],
      [dv.rx - 1.1, dv.rz - 0.9, dv.y - 0.28]
    ], vipStand.a0, vipStand.a1, 44, goldMat);
    scene.add(sill);
    const mullGeo = new THREE.BoxGeometry(0.34, 4.1, 0.3);
    const mull = new THREE.InstancedMesh(mullGeo, goldMat, 26);
    const md = new THREE.Object3D();
    for (let i = 0; i < 26; i++) {
      const a = vipStand.a0 + (vipStand.a1 - vipStand.a0) * (i / 25);
      const rx = G.RX0 + dv.rx - 1.12, rz = G.RZ0 + dv.rz - 0.92;
      md.position.set(rx * Math.cos(a), dv.y + 1.75, rz * Math.sin(a));
      md.rotation.set(0, Math.atan2(-rz * Math.sin(a), rx * Math.cos(a)), 0);
      md.updateMatrix();
      mull.setMatrixAt(i, md.matrix);
    }
    scene.add(mull);
    const vipLight = new THREE.PointLight(0xffd9a0, 240, 90, 2);
    const va = (vipStand.a0 + vipStand.a1) / 2;
    vipLight.position.set((G.RX0 + dv.rx) * Math.cos(va), dv.y + 3.2, (G.RZ0 + dv.rz) * Math.sin(va));
    scene.add(vipLight);
  }

  /* أبراج الكشافات */
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x2a2a38, roughness: .7, metalness: .5 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xffe9a8, emissiveIntensity: 1.5, roughness: .4 });
  NIGHT.mats.lamp = lampMat;
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    rg.addColorStop(0, 'rgba(255,242,200,.95)');
    rg.addColorStop(.35, 'rgba(255,226,150,.35)');
    rg.addColorStop(1, 'rgba(255,220,140,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sz], k) => {
    const px = sx * (G.RX0 + 50), pz = sz * (G.RZ0 + 44);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 54, 8), mastMat);
    mast.position.set(px, 27, pz);
    scene.add(mast);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(7.4, 2.6, 1.0),
      new THREE.MeshStandardMaterial({ color: 0xd9dde3, roughness: .45, metalness: .35,
        emissive: 0xffe9b8, emissiveIntensity: .35 }));
    housing.position.set(px, 54, pz);
    housing.lookAt(0, 4, 0);
    scene.add(housing);
    const head = new THREE.Mesh(new THREE.BoxGeometry(9.0, 2.8, 0.4), lampMat);
    head.position.set(px, 54, pz);
    head.lookAt(0, 4, 0);
    head.translateZ(0.85);
    head.lookAt(0, 4, 0);
    scene.add(head);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .85 }));
    glow.scale.set(38, 38, 1);
    glow.position.set(px, 54.5, pz);
    scene.add(glow);
    NIGHT.sprites.push(glow);
    if (k < 2) {
      const pl = new THREE.PointLight(0xfff0c8, 1100, 460, 2);
      pl.position.set(px * 0.72, 60, pz * 0.72);
      scene.add(pl);
      NIGHT.flood.push(pl);
    }
  });

  /* إضاءة عامة */
  const amb = new THREE.AmbientLight(0x6b5c6a, 1.15);
  scene.add(amb);
  const hemi = new THREE.HemisphereLight(0x9a6a5c, 0x0a0a12, 1.05);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xffc79a, 2.15);
  dir.position.set(-170, 95, 215);
  scene.add(dir);
  const fill = new THREE.DirectionalLight(0x8aa6e0, .7);
  fill.position.set(-90, 80, -80);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffb178, 1.5);
  rim.position.set(-40, 30, 120);
  scene.add(rim);
  Object.assign(NIGHT.lights, { amb, hemi, dir, fill, rim });
}

/* --- تلوين الكراسي حسب الحالة --- */
function paintSeats() {
  if (!seatMesh) return;
  const step = state.step;
  for (let i = 0; i < seatList.length; i++) {
    const seat = seatList[i];
    let col;
    if (state.selected.has(seat.id)) col = SEAT_COLORS.sel;
    else if (seat.sold) col = SEAT_COLORS.sold;
    else if (step !== 'stand' && seat.standId !== state.standId) col = SEAT_COLORS.dim;
    else if (step === 'seat' && seat.blockId !== state.blockId) col = SEAT_COLORS.dim;
    else if (state.hoverSeatId === seat.id) col = SEAT_COLORS.hover;
    else col = seat.base || SEAT_COLORS.avail;
    seatMesh.setColorAt(i, col);
  }
  if (seatMesh.instanceColor) seatMesh.instanceColor.needsUpdate = true;
}

/* ============================================================
   الكاميرا والتفاعل
   ============================================================ */
const cam = {
  pos: new THREE.Vector3(0, 140, 200),
  tgt: new THREE.Vector3(0, 3, 0),
  wPos: new THREE.Vector3(0, 140, 200),
  wTgt: new THREE.Vector3(0, 3, 0)
};
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function standAnchor(stand) {
  const a = (stand.a0 + stand.a1) / 2;
  const rr = rowRadii(stand, 5);
  return new THREE.Vector3(rr.rx * Math.cos(a), rr.y + 3.4, rr.rz * Math.sin(a));
}
function blockAnchor(stand, bl) {
  const a = (bl.a0 + bl.a1) / 2;
  const rr = rowRadii(stand, 5);
  return new THREE.Vector3(rr.rx * Math.cos(a), rr.y + 2.8, rr.rz * Math.sin(a));
}
function outward(angle) {
  return new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)).normalize();
}

const VIEW = {
  overview() {
    const aspect = camera.aspect || 1.2;
    const fov = (camera.fov * Math.PI) / 180;
    const dV = 250 / (2 * Math.tan(fov / 2));
    const dH = 268 / (2 * Math.tan(fov / 2) * aspect);
    const portrait = aspect < 0.9;
    const d = Math.max(dV, dH * (portrait ? 0.88 : 1));
    const dir = new THREE.Vector3(0.46, 0.33, 0.82).normalize();
    return { pos: dir.multiplyScalar(d), tgt: new THREE.Vector3(0, portrait ? 6 : 34, 0) };
  },
  stand(stand) {
    const a = (stand.a0 + stand.a1) / 2;
    const anchor = standAnchor(stand);
    const dir = outward(a).multiplyScalar(-1);
    return {
      tgt: anchor.clone().add(new THREE.Vector3(0, 2, 0)),
      pos: anchor.clone().add(dir.multiplyScalar(74)).add(new THREE.Vector3(0, 40, 0))
    };
  },
  block(stand, bl) {
    const a = (bl.a0 + bl.a1) / 2;
    const anchor = blockAnchor(stand, bl);
    const dir = outward(a).multiplyScalar(-1);
    return {
      tgt: anchor.clone().add(new THREE.Vector3(0, 1, 0)),
      pos: anchor.clone().add(dir.multiplyScalar(33)).add(new THREE.Vector3(0, 17, 0))
    };
  }
};

const _eye = new THREE.Vector3();
function seatEye(seat) {
  const a = Math.atan2(seat.p.z / G.RZ0, seat.p.x / G.RX0);
  const inward = outward(a).multiplyScalar(-1);
  return _eye.set(seat.p.x + inward.x * 0.95, seat.p.y + 1.16, seat.p.z + inward.z * 0.95);
}
function seatCamera(seat) {
  const eye = seatEye(seat).clone();
  const dir = new THREE.Vector3(-eye.x, 0.5 - eye.y, -eye.z).normalize();
  const yaw = state.lookYaw, pitch = state.lookPitch;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const dx = dir.x * cy - dir.z * sy;
  const dz = dir.x * sy + dir.z * cy;
  const dy = clamp(dir.y + pitch, -0.5, 0.5);
  const tgt = new THREE.Vector3(eye.x + dx * 60, eye.y + dy * 60, eye.z + dz * 60);
  return { pos: eye, tgt };
}

function enterSeatView(seat) {
  if (!seat) return;
  state.viewMode = 'seat';
  state.focusSeatId = seat.id;
  state.lookYaw = 0;
  state.lookPitch = 0;
  state.fovTarget = 58;
  crowdSeatHidden(seat, true);
  document.body.classList.add('seatmode');
  const v = seatCamera(seat);
  setView(v);
  renderChrome();
  renderLabels();
  ui.hint.hidden = true;
  ui.seatTip.hidden = true;
}
function exitSeatView() {
  if (state.viewMode !== 'seat') return;
  resetAll();
}
function setView(v, instant) {
  cam.wPos.copy(v.pos);
  cam.wTgt.copy(v.tgt);
  if (instant) { cam.pos.copy(v.pos); cam.tgt.copy(v.tgt); }
}
function orbit(dx, dy) {
  const off = cam.wPos.clone().sub(cam.wTgt);
  const sph = new THREE.Spherical().setFromVector3(off);
  sph.theta -= dx * 0.0055;
  sph.phi = clamp(sph.phi + dy * 0.0042, 0.1, Math.PI * 0.49);
  sph.radius = clamp(sph.radius, 40, 320);
  cam.wPos.copy(cam.wTgt).add(new THREE.Vector3().setFromSpherical(sph));
}
function zoom(factor) {
  const off = cam.wPos.clone().sub(cam.wTgt);
  const len = clamp(off.length() * factor, 40, 320);
  cam.wPos.copy(cam.wTgt).add(off.normalize().multiplyScalar(len));
}

/* --- التسميات فوق المشهد --- */
let labelNodes = [];
function renderLabels() {
  ui.labels.replaceChildren();
  labelNodes = [];
  if (state.viewMode === 'seat') { updateLabels(); return; }
  if (state.step === 'stand') {
    STANDS.forEach((stand) => {
      const node = el('button', 'lbl');
      node.type = 'button';
      node.dataset.stand = stand.id;
      node.innerHTML = `${stand.name}<small>${num(stand.price)} ج</small>`;
      node.addEventListener('click', (e) => { e.stopPropagation(); selectStand(stand.id); });
      node.addEventListener('mouseenter', () => setHotStand(stand.id));
      node.addEventListener('mouseleave', () => setHotStand(null));
      ui.labels.appendChild(node);
      labelNodes.push({ node, pos: standAnchor(stand), kind: 'stand', id: stand.id });
    });
  } else if (state.step === 'block') {
    const stand = getStand(state.standId);
    if (stand) {
      stand.blocks.forEach((bl) => {
        const node = el('button', 'lbl');
        node.type = 'button';
        node.dataset.block = bl.id;
        node.innerHTML = `${bl.name}<small>${num(bl.avail)}</small>`;
        node.addEventListener('click', (e) => { e.stopPropagation(); selectBlock(bl.id); });
        node.addEventListener('mouseenter', () => setHotBlock(bl.id));
        node.addEventListener('mouseleave', () => setHotBlock(null));
        ui.labels.appendChild(node);
        labelNodes.push({ node, pos: blockAnchor(stand, bl), kind: 'block', id: bl.id });
      });
    }
  }
  updateLabels();
}
function updateLabels() {
  if (!labelNodes.length) return;
  const w = holder.clientWidth, h = holder.clientHeight;
  const v = new THREE.Vector3();
  const order = labelNodes
    .map((l) => {
      v.copy(l.pos).project(camera);
      return { l, x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, z: v.z };
    })
    .sort((a, b) => a.z - b.z);
  const placed = [];
  const camDist = camera.position.length();
  const farAerial = state.viewMode === 'map' && camDist > 210;
  order.forEach((it) => {
    const node = it.l.node;
    const pinned0 = node.classList.contains('hot') || node.classList.contains('picked');
    if (farAerial && !pinned0) { node.style.display = 'none'; return; }
    const onScreen = it.z < 1 && it.x > -40 && it.x < w + 40 && it.y > -30 && it.y < h + 30;
    if (!onScreen) { node.style.display = 'none'; return; }
    node.style.display = '';
    node.style.left = it.x + 'px';
    node.style.top = it.y + 'px';
    const bw = node.offsetWidth || 92, bh = node.offsetHeight || 26;
    const box = { x0: it.x - bw / 2, y0: it.y - bh / 2, x1: it.x + bw / 2, y1: it.y + bh / 2 };
    const pinned = node.classList.contains('hot') || node.classList.contains('picked');
    const clash = placed.some((b) => box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0);
    if (clash && !pinned) { node.style.display = 'none'; return; }
    placed.push(box);
  });
}
function setHotStand(id) {
  state.hotStand = id;
  labelNodes.forEach((l) => {
    if (l.kind !== 'stand') return;
    l.node.classList.toggle('hot', l.id === id);
  });
}
function setHotBlock(id) {
  state.hotBlock = id;
  labelNodes.forEach((l) => {
    if (l.kind !== 'block') return;
    l.node.classList.toggle('hot', l.id === id);
  });
}

/* --- اختيار من المشهد --- */
const raycaster = new THREE.Raycaster();
function pickSeatAt(clientX, clientY) {
  const rect = holder.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const ndc = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1
  );
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObject(seatMesh, false);
  if (!hits.length) return null;
  return seatList[hits[0].instanceId] || null;
}

function hoverSeat(id) {
  if (state.hoverSeatId === id) return;
  state.hoverSeatId = id;
  paintSeats();
  if (!id) { ui.seatTip.hidden = true; return; }
  const seat = seatList[seatIndexById.get(id)];
  if (state.step === 'seat' && seat && seat.blockId === state.blockId) {
    const st = getStand(seat.standId);
    ui.seatTip.hidden = false;
    ui.seatTip.textContent = `صف ${toAr(seat.row)} · كرسي ${toAr(seat.num)} · ${num(st.price)} جنيه`;
  } else {
    ui.seatTip.hidden = true;
  }
}

/* ============================================================
   التنقل بين الخطوات
   ============================================================ */
const HOLD_MS = 15 * 60 * 1000;
let holdTimer = 0;

function startHold() {
  state.holdEnds = Date.now() + HOLD_MS;
  clearInterval(holdTimer);
  holdTimer = setInterval(tickHold, 1000);
  tickHold();
}
function stopHold() {
  state.holdEnds = 0;
  clearInterval(holdTimer);
}
function updateHoldLabel() {
  if (!state.holdEnds) return;
  const left = Math.max(0, state.holdEnds - Date.now());
  const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
  void m; void s;
}
function tickHold() {
  if (!state.holdEnds) return;
  updateHoldLabel();
  if (Date.now() >= state.holdEnds) {
    stopHold();
    state.selected.clear();
    renderChrome(); renderSeatSheet();
    paintSeats();
    toast('انتهت مدة حجز الكراسي، اختار تاني');
  }
}

function selectStand(id) {
  const stand = getStand(id);
  if (!stand) return;
  exitSeatView();
  state.standId = id;
  state.blockId = null;
  state.step = 'block';
  setView(VIEW.stand(stand));
  renderChrome();
  renderLabels();
  paintSeats();
  ui.hint.textContent = 'اضغط على البلوك اللي عايزه';
}

function selectBlock(id) {
  const stand = getStand(state.standId);
  const bl = getBlock(state.standId, id);
  if (!stand || !bl) return;
  exitSeatView();
  state.blockId = id;
  state.step = 'seat';
  setView(VIEW.block(stand, bl));
  renderChrome();
  renderLabels();
  paintSeats();
  ui.hint.textContent = 'اضغط على الكرسي في الخريطة · اختار لحد ٤ كراسي';
}

function goBack() {
  if (state.viewMode === 'seat') { exitSeatView(); return; }
  if (state.step === 'seat') {
    state.step = 'block';
    setView(VIEW.stand(getStand(state.standId)));
    ui.hint.textContent = 'اضغط على البلوك اللي عايزه';
  } else if (state.step === 'block') {
    state.step = 'stand';
    state.standId = null;
    state.blockId = null;
    setView(VIEW.overview());
    ui.hint.textContent = 'اسحب لتدوير الاستاد · اضغط على المدرج اللي عايزه';
  }
  renderChrome();
  renderLabels();
  paintSeats();
}

function toggleSeat(seat) {
  if (!seat) return;
  sndCheer();
  if (seat.sold) { toast('الكرسي ده محجوز'); return; }
  if (state.selected.has(seat.id)) {
    state.selected.delete(seat.id);
  } else {
    if (state.selected.size >= MAX_SEATS) {
      toast(`الحد الأقصى ${num(MAX_SEATS)} كراسي في الحجز الواحد`);
      return;
    }
    const firstSel = state.selected.values().next().value;
    if (firstSel && firstSel.seat.blockId !== seat.blockId) {
      toast('الحجز الواحد من بلوك واحد · امسح كراسي البلوك التاني الأول');
      return;
    }
    state.selected.set(seat.id, {
      seat,
      stand: getStand(seat.standId),
      block: getBlock(seat.standId, seat.blockId)
    });
  }
  state.focusSeatId = state.selected.has(seat.id) ? seat.id : state.focusSeatId;
  if (state.selected.size && !state.holdEnds) startHold();
  if (!state.selected.size) stopHold();
  const btn = $('#bsBody').querySelector(`[data-seat="${seat.id}"]`);
  if (btn) btn.classList.toggle('sel', state.selected.has(seat.id));
  paintSeats();
  renderChrome();
  if (!$('#seatSheet').hidden) renderSeatSheet();
}

function resetAll() {
  const prev = state.focusSeatId ? seatList[seatIndexById.get(state.focusSeatId)] : null;
  if (prev) crowdSeatHidden(prev, false);
  state.viewMode = 'map';
  state.focusSeatId = null;
  state.fovTarget = 42;
  document.body.classList.remove('seatmode');
  ui.hint.hidden = false;
  state.step = 'stand';
  state.standId = null;
  state.blockId = null;
  state.selected.clear();
  state.hoverSeatId = null;
  stopHold();
  closeModal('checkoutModal');
  closeModal('ticketModal');
  closeModal('seatSheet');
  state.lookYaw = 0;
  state.lookPitch = 0;
  setView(VIEW.overview());
  ui.hint.textContent = 'اسحب لتدوير الاستاد · اضغط على المدرج اللي عايزه';
  renderChrome();
  renderLabels();
  paintSeats();
}

/* ============================================================
   إدخال المستخدم على الكانفس
   ============================================================ */
const canvas = renderer.domElement;
canvas.tabIndex = 0;
canvas.setAttribute('aria-label', 'خريطة الاستاد ثلاثية الأبعاد، استخدم الأسهم للدوران وعلامة + و - للتقريب');
const pointers = new Map();
let drag = null;
let pinchDist = 0;
let hoverQueued = false;
let hoverPoint = { x: 0, y: 0 };

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, moved: 0 };
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
  }
  canvas.classList.add('dragging');
});

canvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchDist > 0 && d > 0) zoom(pinchDist / d);
    pinchDist = d;
    drag = null;
    return;
  }
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    drag.x = e.clientX; drag.y = e.clientY;
    if (drag.moved > 6) {
      if (state.viewMode === 'seat') {
        state.lookYaw = clamp(state.lookYaw - dx * 0.0022, -0.85, 0.85);
        state.lookPitch = clamp(state.lookPitch + dy * 0.0016, -0.16, 0.3);
      } else {
        orbit(dx, dy);
      }
      ui.seatTip.hidden = true;
    }
    return;
  }
  hoverPoint = { x: e.clientX, y: e.clientY };
  if (!hoverQueued) {
    hoverQueued = true;
    requestAnimationFrame(() => {
      hoverQueued = false;
      const seat = pickSeatAt(hoverPoint.x, hoverPoint.y);
      if (seat && (state.step === 'seat' ? seat.blockId === state.blockId : true)) {
        hoverSeat(seat.id);
        if (state.step === 'stand') setHotStand(seat.standId);
        if (state.step === 'block') setHotBlock(seat.blockId);
      } else {
        hoverSeat(null);
      }
      const rect = holder.getBoundingClientRect();
      ui.seatTip.style.left = (hoverPoint.x - rect.left) + 'px';
      ui.seatTip.style.top = (hoverPoint.y - rect.top) + 'px';
    });
  }
});

function endPointer(e) {
  const wasDrag = drag;
  pointers.delete(e.pointerId);
  drag = null;
  pinchDist = 0;
  if (!pointers.size) canvas.classList.remove('dragging');
  if (wasDrag && wasDrag.moved <= 6) handleClick(e.clientX, e.clientY);
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); drag = null; pinchDist = 0; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(1 + clamp(e.deltaY, -120, 120) * 0.0011); }, { passive: false });
canvas.addEventListener('keydown', (e) => {
  const k = e.key;
  if (k === 'ArrowLeft') { orbit(-26, 0); e.preventDefault(); }
  else if (k === 'ArrowRight') { orbit(26, 0); e.preventDefault(); }
  else if (k === 'ArrowUp') { orbit(0, -22); e.preventDefault(); }
  else if (k === 'ArrowDown') { orbit(0, 22); e.preventDefault(); }
  else if (k === '+' || k === '=') { zoom(0.88); e.preventDefault(); }
  else if (k === '-' || k === '_') { zoom(1.14); e.preventDefault(); }
});

function handleClick(x, y) {
  const seat = pickSeatAt(x, y);
  if (!seat) return;
  if (state.step === 'stand') { selectStand(seat.standId); return; }
  if (state.step === 'block') {
    if (seat.standId === state.standId) selectBlock(seat.blockId);
    else { toast('اختار بلوك من المدرج اللي اخترته'); setHotStand(seat.standId); }
    return;
  }
  if (state.step === 'seat') {
    if (seat.standId !== state.standId) { selectStand(seat.standId); return; }
    if (seat.blockId !== state.blockId) { selectBlock(seat.blockId); return; }
    if (seat.sold) { toast('الكرسي ده محجوز، جرّب كرسي تاني'); return; }
    if (!state.selected.has(seat.id)) toggleSeat(seat);
    enterSeatView(seat);
  }
}

$('#zoomIn').addEventListener('click', () => zoom(0.85));
$('#zoomOut').addEventListener('click', () => zoom(1.18));
/* الشعار = زر الرئيسية في كل الحالات */
const brandEl = document.querySelector('.brand');
if (brandEl) {
  brandEl.setAttribute('role', 'button');
  brandEl.setAttribute('tabindex', '0');
  brandEl.setAttribute('aria-label', 'الرئيسية · رجوع لمنظر الاستاد');
  brandEl.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); resetAll(); });
  brandEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); resetAll(); }
  });
}

$('#resetView').addEventListener('click', () => {
  if (state.step === 'seat') setView(VIEW.block(getStand(state.standId), getBlock(state.standId, state.blockId)));
  else if (state.step === 'block') setView(VIEW.stand(getStand(state.standId)));
  else setView(VIEW.overview());
});
$('#resetView').addEventListener('dblclick', () => setView(VIEW.overview()));
ui.buy.addEventListener('click', () => openCheckout());
ui.pick.addEventListener('click', () => { resetAll(); });
ui.grid.addEventListener('click', () => { renderSeatSheet(); openModal('seatSheet'); });
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.viewMode === 'seat') { resetAll(); }
});

/* ============================================================
   الدفع والتذكرة
   ============================================================ */
function openModal(id) { $('#' + id).hidden = false; document.body.style.overflow = 'hidden'; }
function closeModal(id) { const m = $('#' + id); if (m) m.hidden = true; document.body.style.overflow = ''; }
function closeAnyModal(id) {
  if (id === 'ticketModal') { closeModal('ticketModal'); resetAll(); return; }
  closeModal(id);
}
document.querySelectorAll('[data-close]').forEach((b) => {
  b.addEventListener('click', () => {
    const m = b.closest('.modal');
    closeAnyModal(m ? m.id : 'checkoutModal');
    if (m && m.id === 'checkoutModal') { state.step = state.blockId ? 'seat' : 'stand'; renderChrome(); }
  });
});
document.querySelectorAll('.modal').forEach((m) => {
  m.addEventListener('click', (e) => {
    if (e.target !== m) return;
    closeAnyModal(m.id);
    if (m.id === 'checkoutModal') { state.step = state.blockId ? 'seat' : 'stand'; renderChrome(); }
  });
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const tk = $('#ticketModal');
  if (tk && !tk.hidden) { closeAnyModal('ticketModal'); return; }
  const co = $('#checkoutModal');
  if (co && !co.hidden) {
    closeModal('checkoutModal');
    state.step = state.blockId ? 'seat' : 'stand';
    renderChrome();
  }
});

function seatsByRow(list) {
  const rows = new Map();
  list.forEach((it) => {
    if (!rows.has(it.seat.row)) rows.set(it.seat.row, []);
    rows.get(it.seat.row).push(it.seat.num);
  });
  return [...rows.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([row, nums]) => `صف ${toAr(row)} · ${nums.sort((a, b) => a - b).map(toAr).join('، ')}`)
    .join(' / ');
}

function openCheckout() {
  const list = selectedList();
  if (!list.length) { toast('اختار كرسي الأول'); return; }
  const first = list[0];
  const stand = first.stand, block = first.block;
  const subtotal = list.reduce((a, it) => a + it.stand.price, 0);
  const fees = FEE * list.length;
  const total = subtotal + fees;
  state.step = 'pay';
  renderChrome();

  $('#coBody').innerHTML = `
    <div class="co-grid">
      <div class="co-summary">
        <div class="row"><span>المباراة</span><b>${MATCH.home.name} × ${MATCH.away.name}</b></div>
        <div class="row"><span>الموعد</span><b>${MATCH.date} · ${MATCH.time}</b></div>
        <div class="row"><span>المدرج</span><b>${stand.name}</b></div>
        <div class="row"><span>البلوك / البوابة</span><b>${block.name} · بوابة ${stand.gate}</b></div>
        <div class="row"><span>الكراسي</span><b>${seatsByRow(list)}</b></div>
        <div class="row"><span>${num(list.length)} × تذكرة</span><b>${money(subtotal)}</b></div>
        <div class="row"><span>رسوم الخدمة</span><b>${money(fees)}</b></div>
        <div class="row total"><span>الإجمالي</span><b>${money(total)}</b></div>
      </div>

      <div class="field person">
        <label for="payName">الاسم على الكارت</label>
        <input id="payName" autocomplete="cc-name" placeholder="مثال: عبدالرحمن حمودة">
        <span class="err" id="errName"></span>
      </div>
      <div class="field">
        <label for="payCard">رقم الكارت</label>
        <input id="payCard" inputmode="numeric" autocomplete="cc-number" placeholder="0000 0000 0000 0000" maxlength="19">
        <span class="err" id="errCard"></span>
      </div>
      <div class="two">
        <div class="field">
          <label for="payExp">تاريخ الانتهاء</label>
          <input id="payExp" inputmode="numeric" autocomplete="cc-exp" placeholder="MM/YY" maxlength="5">
          <span class="err" id="errExp"></span>
        </div>
        <div class="field">
          <label for="payCvv">CVV</label>
          <input id="payCvv" inputmode="numeric" autocomplete="cc-csc" placeholder="123" maxlength="4">
          <span class="err" id="errCvv"></span>
        </div>
      </div>
      <div class="card-brands"><span>VISA</span><span>Mastercard</span><span>ميزة</span></div>
      <div class="pay-note"><span>ⓘ</span><span>ده <b>دفع تجريبي</b> للعرض بس. مفيش أي مبلغ بيتخصم ومفيش بيانات كارت بتتخزن أو بتتبعت لأي جهة.</span></div>
      <button class="primary" id="payBtn" type="button">ادفع ${money(total)}</button>
    </div>`;

  const cardEl = $('#payCard');
  cardEl.addEventListener('input', () => {
    const digits = cardEl.value.replace(/\D/g, '').slice(0, 16);
    cardEl.value = digits.replace(/(.{4})/g, '$1 ').trim();
  });
  const expEl = $('#payExp');
  expEl.addEventListener('input', () => {
    const d = expEl.value.replace(/\D/g, '').slice(0, 4);
    expEl.value = d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
  });
  $('#payCvv').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); });

  $('#payBtn').addEventListener('click', () => submitPayment(list, stand, block, total));
  openModal('checkoutModal');
  setTimeout(() => $('#payName').focus(), 120);
}

function luhn(numStr) {
  let sum = 0, alt = false;
  for (let i = numStr.length - 1; i >= 0; i--) {
    let d = +numStr[i];
    if (alt) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
    alt = !alt;
  }
  return sum % 10 === 0;
}

function setErr(inputId, errId, msg) {
  const inp = $('#' + inputId), err = $('#' + errId);
  if (!inp || !err) return !msg;
  err.textContent = msg || '';
  inp.setAttribute('aria-invalid', msg ? 'true' : 'false');
  return !msg;
}

function submitPayment(list, stand, block, total) {
  const name = $('#payName').value.trim();
  const card = $('#payCard').value.replace(/\s/g, '');
  const exp = $('#payExp').value.trim();
  const cvv = $('#payCvv').value.trim();
  let ok = true;
  ok = setErr('payName', 'errName', name.length < 3 ? 'اكتب الاسم زي ما هو على الكارت' : '') && ok;
  let cardMsg = '';
  if (card.length < 16 || !/^\d{16}$/.test(card)) cardMsg = 'رقم الكارت لازم يكون ١٦ رقم';
  else if (!luhn(card)) cardMsg = 'رقم الكارت مش صحيح، راجعه تاني';
  ok = setErr('payCard', 'errCard', cardMsg) && ok;
  let expMsg = '';
  if (!/^\d{2}\/\d{2}$/.test(exp)) expMsg = 'اكتب التاريخ بصيغة MM/YY';
  else {
    const mm = +exp.slice(0, 2), yy = +exp.slice(3);
    if (mm < 1 || mm > 12) expMsg = 'الشهر غلط';
    else if (2000 + yy < 2026 || (2000 + yy === 2026 && mm < 12)) expMsg = 'الكارت منتهي';
  }
  ok = setErr('payExp', 'errExp', expMsg) && ok;
  ok = setErr('payCvv', 'errCvv', cvv.length < 3 ? 'CVV ناقص' : '') && ok;
  if (!ok) { toast('راجع البيانات اللي فيها خطأ'); return; }

  const btn = $('#payBtn');
  btn.classList.add('loading');
  btn.textContent = 'جاري تأكيد الدفع…';
  setTimeout(() => {
    closeModal('checkoutModal');
    showTicket(list, stand, block, total, name);
  }, 1100);
}

function makeRef() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = new Uint8Array(6);
  (window.crypto || {}).getRandomValues ? crypto.getRandomValues(buf) : buf.forEach((_, i) => buf[i] = Math.random() * 255);
  return 'CAI-' + [...buf].map((b) => chars[b % chars.length]).join('');
}

function showTicket(list, stand, block, total, name) {
  const ref = makeRef();
  const qrText = `${ref} | ${MATCH.home.name} × ${MATCH.away.name} | ${MATCH.date} ${MATCH.time} | ${stand.name} ${block.name} | ${seatsByRow(list)} | ${list.length} تذكرة`;
  let svg = '';
  try {
    const qr = qrcode(0, 'M');
    qr.addData(qrText);
    qr.make();
    svg = qr.createSvgTag({ cellSize: 3, margin: 0, scalable: true });
  } catch (err) {
    svg = '<div style="color:#333;font-size:9px;text-align:center">QR</div>';
  }
  $('#tkBody').innerHTML = `
    <div class="ok-badge"><i>✓</i> تم تأكيد الحجز وإصدار التذكرة</div>
    <div class="ticket">
      <div class="ticket-top">
        <div>
          <div class="tk-comp">${MATCH.comp}</div>
          <div class="tk-teams">${MATCH.home.name} × ${MATCH.away.name}</div>
          <div class="when" style="font-size:11.5px;color:var(--muted)">${MATCH.date} · ${MATCH.time}</div>
        </div>
        <div class="tk-ref">رقم الحجز<b>${ref}</b></div>
      </div>
      <div class="ticket-mid">
        <div class="tk-grid">
          <div><div class="k">الملعب</div><div class="v">${MATCH.venue}</div></div>
          <div><div class="k">المدرج</div><div class="v">${stand.name}</div></div>
          <div><div class="k">البلوك / البوابة</div><div class="v">${block.name} · ${stand.gate}</div></div>
          <div><div class="k">الكراسي</div><div class="v">${seatsByRow(list)}</div></div>
          <div><div class="k">عدد التذاكر</div><div class="v">${num(list.length)}</div></div>
          <div><div class="k">الإجمالي المدفوع</div><div class="v">${money(total)}</div></div>
        </div>
        <div class="tk-qr">${svg}</div>
      </div>
      <div class="ticket-bot">
        <span>امسح الكود عند البوابة · ${MATCH.city}</span>
        <span class="demo">ديمو تجريبي · مفيش دفع حقيقي</span>
      </div>
    </div>
    <div class="ticket-actions">
      <button class="primary" id="printBtn" type="button">طباعة / حفظ PDF</button>
      <button class="secondary" id="newBtn" type="button">حجز جديد</button>
    </div>`;
  $('#printBtn').addEventListener('click', () => window.print());
  $('#newBtn').addEventListener('click', resetAll);
  openModal('ticketModal');
  stopHold();
  toast('التذكرة جاهزة، بالتوفيق في الماتش');
}


/* ============================================================
   محيط الاستاد: سما، طرق، جراجات، مباني، شجر، واجهة مضيئة
   ============================================================ */
const isSmallScreen = () => window.matchMedia('(max-width: 760px)').matches;

function skyTexture(mode) {
  const day = mode === 'day';
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  /* الكرة بتقلب محور الصورة: نهار بنرسمه من تحت لفوق عشان السما تطلع فوق */
  const grad = day ? g.createLinearGradient(0, H, 0, 0) : g.createLinearGradient(0, 0, 0, H);
  if (day) {
    grad.addColorStop(0.00, '#0a4599');
    grad.addColorStop(0.18, '#1256b2');
    grad.addColorStop(0.34, '#1e69c4');
    grad.addColorStop(0.50, '#2c7dd2');
    grad.addColorStop(0.66, '#3f8fdc');
    grad.addColorStop(0.82, '#5ba3e6');
    grad.addColorStop(1.00, '#7fb8ec');
  } else {
    grad.addColorStop(0.00, '#040a1e');
    grad.addColorStop(0.14, '#071129');
    grad.addColorStop(0.30, '#16264c');
    grad.addColorStop(0.38, '#3a4468');
    grad.addColorStop(0.44, '#7c5a6e');
    grad.addColorStop(0.475, '#c96f5c');
    grad.addColorStop(0.50, '#f28a53');
    grad.addColorStop(0.515, '#f0a273');
    grad.addColorStop(0.55, '#c9705c');
    grad.addColorStop(0.60, '#3a2630');
    grad.addColorStop(1.00, '#140f16');
  }
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  const layer = (yTop, yBot, col, alpha, n, wMin, wMax, hMax) => {
    g.globalAlpha = alpha;
    g.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const x = Math.random() * W;
      const y = yTop + Math.random() * (yBot - yTop);
      const w = wMin + Math.random() * (wMax - wMin);
      const h = 3 + Math.random() * hMax;
      g.beginPath();
      g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  };
  if (day) {
    layer(H * 0.18, H * 0.30, '#ffffff', .26, 14, 90, 280, 12);
    layer(H * 0.24, H * 0.36, '#ffffff', .38, 18, 80, 240, 13);
    layer(H * 0.30, H * 0.40, '#f4f8fc', .46, 20, 70, 220, 12);
    layer(H * 0.36, H * 0.44, '#e8f1f9', .50, 18, 60, 190, 9);
    layer(H * 0.42, H * 0.47, '#ffffff', .42, 14, 40, 150, 6);
    const sun = g.createRadialGradient(W * 0.34, H * 0.20, 6, W * 0.34, H * 0.20, H * 0.24);
    sun.addColorStop(0, 'rgba(255,255,246,.95)');
    sun.addColorStop(.12, 'rgba(255,250,226,.55)');
    sun.addColorStop(.45, 'rgba(255,246,214,.16)');
    sun.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = sun; g.fillRect(0, 0, W, H);
  } else {
    layer(H * 0.20, H * 0.34, '#2a3358', .30, 22, 80, 260, 10);
    layer(H * 0.33, H * 0.42, '#6a5570', .34, 26, 70, 240, 9);
    layer(H * 0.40, H * 0.46, '#b06a72', .40, 28, 60, 220, 8);
    layer(H * 0.435, H * 0.48, '#ff9a6e', .44, 30, 50, 200, 7);
    layer(H * 0.455, H * 0.49, '#ffd0a0', .40, 26, 40, 160, 5);
    layer(H * 0.47, H * 0.50, '#fff0d0', .30, 18, 30, 120, 3);
    const sun = g.createRadialGradient(W * 0.34, H * 0.495, 4, W * 0.34, H * 0.495, H * 0.26);
    sun.addColorStop(0, 'rgba(255,196,132,.6)');
    sun.addColorStop(.4, 'rgba(255,150,90,.30)');
    sun.addColorStop(1, 'rgba(255,120,80,0)');
    g.fillStyle = sun; g.fillRect(0, 0, W, H);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function cityGroundTexture() {
  const S = 2048, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const px = (v) => (v / 1400 + 0.5) * S; // world units -> px
  const rect = (x0, z0, x1, z1, col) => { g.fillStyle = col; g.fillRect(px(x0), px(z0), px(x1) - px(x0), px(z1) - px(z0)); };

  /* أرضية المدينة: خرسانة وأسفلت */
  g.fillStyle = '#8a9096'; g.fillRect(0, 0, S, S);

  /* بلوكات المدينة: مبانٍ ومواقف وحدائق وأرصفة */
  const step = 88, n = 7;
  for (let ix = -n; ix < n; ix++) {
    for (let iz = -n; iz < n; iz++) {
      const x0 = ix * step, z0 = iz * step, x1 = x0 + step, z1 = z0 + step;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      if (Math.hypot(cx, cz) < 310) continue;
      const kind = Math.random();
      let col = '#8f9398';
      if (kind < 0.15) col = '#5d8059';
      else if (kind < 0.33) col = '#9ba1a7';
      else if (kind < 0.48) col = '#83878c';
      rect(x0 + 8, z0 + 8, x1 - 8, z1 - 8, col);
      g.strokeStyle = '#b6babe'; g.lineWidth = 1.6;
      g.strokeRect(px(x0 + 8), px(z0 + 8), px(x1 - 8) - px(x0 + 8), px(z1 - 8) - px(z0 + 8));
      if (col === '#5d8059') {
        g.fillStyle = '#31553a';
        for (let k = 0; k < 30; k++) {
          const ax = x0 + 13 + Math.random() * (step - 26), az = z0 + 13 + Math.random() * (step - 26);
          g.beginPath(); g.arc(px(ax), px(az), 2.3, 0, Math.PI * 2); g.fill();
        }
      } else if (Math.random() < 0.5) {
        rect(x0 + 15, z0 + 15, x1 - 15, z1 - 15, '#4d5055');
        g.strokeStyle = 'rgba(236,236,228,.55)'; g.lineWidth = 1.1;
        for (let x = x0 + 19; x < x1 - 17; x += 6) {
          g.beginPath(); g.moveTo(px(x), px(z0 + 17)); g.lineTo(px(x), px(z1 - 17)); g.stroke();
        }
      }
    }
  }

  /* شوارع رئيسية: أرصفة ثم أسفلت */
  const road = (x0, z0, x1, z1, w) => {
    g.strokeStyle = '#a9adb2'; g.lineWidth = w + 6;
    g.beginPath(); g.moveTo(px(x0), px(z0)); g.lineTo(px(x1), px(z1)); g.stroke();
    g.strokeStyle = '#2f3237'; g.lineWidth = w;
    g.beginPath(); g.moveTo(px(x0), px(z0)); g.lineTo(px(x1), px(z1)); g.stroke();
  };
  for (let i = -n; i <= n; i++) {
    const off = i * step;
    road(off, -700, off, 700, 15);
    road(-700, off, 700, off, 15);
  }
  g.setLineDash([9, 10]); g.lineWidth = 1.3; g.strokeStyle = 'rgba(242,240,228,.85)';
  for (let i = -n; i <= n; i++) {
    const off = i * step;
    g.beginPath(); g.moveTo(px(off), px(-700)); g.lineTo(px(off), px(700)); g.stroke();
    g.beginPath(); g.moveTo(px(-700), px(off)); g.lineTo(px(700), px(off)); g.stroke();
  }
  g.setLineDash([]);

  /* ساحة مبلطة حول الاستاد */
  g.save();
  g.fillStyle = '#adb1b6';
  g.beginPath(); g.ellipse(S / 2, S / 2, px(148), px(122), 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(122,126,132,.55)'; g.lineWidth = 1.1;
  for (let r = 24; r < 148; r += 9) {
    g.beginPath(); g.ellipse(S / 2, S / 2, px(r), px(r * 0.825), 0, 0, Math.PI * 2); g.stroke();
  }
  g.restore();

  /* حزام أخضر ثم الطريق الدائري */
  const band = (r1, r2, col, alpha) => {
    g.strokeStyle = col; g.globalAlpha = alpha; g.lineWidth = px(r2) - px(r1);
    g.beginPath(); g.ellipse(S / 2, S / 2, px((r1 + r2) / 2), px((r1 + r2) / 2 * 0.83), 0, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 1;
  };
  band(150, 176, '#4e7551', 1);
  band(180, 204, '#2f3237', 1);
  band(184, 200, 'rgba(242,240,228,.8)', 1);
  g.strokeStyle = '#a9adb2'; g.lineWidth = 2.4;
  g.beginPath(); g.ellipse(S / 2, S / 2, px(178), px(178 * 0.83), 0, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.ellipse(S / 2, S / 2, px(206), px(206 * 0.83), 0, 0, Math.PI * 2); g.stroke();
  /* شجر على الحزام الأخضر */
  g.fillStyle = '#2e5236';
  for (let i = 0; i < 220; i++) {
    const a = (i / 220) * Math.PI * 2, r = 156 + Math.random() * 18;
    g.beginPath(); g.arc(px(Math.cos(a) * r), px(Math.sin(a) * r * 0.83), 2.2, 0, Math.PI * 2); g.fill();
  }

  /* مواقف سيارات بعلامات */
  const lot = (cx, cz, w, h) => {
    g.save();
    g.translate(px(cx), px(cz));
    g.fillStyle = '#3c3f44';
    g.fillRect(-px(w) / 2, -px(h) / 2, px(w), px(h));
    g.strokeStyle = 'rgba(240,240,232,.7)'; g.lineWidth = 1.3;
    for (let x = -w / 2; x <= w / 2; x += 5.4) {
      g.beginPath(); g.moveTo(px(x), -px(h) / 2); g.lineTo(px(x), px(h) / 2); g.stroke();
    }
    g.strokeStyle = 'rgba(240,240,232,.35)';
    g.beginPath(); g.moveTo(-px(w) / 2, 0); g.lineTo(px(w) / 2, 0); g.stroke();
    g.restore();
  };
  lot(0, -232, 170, 46);
  lot(0, 232, 170, 46);
  lot(-232, 0, 46, 160);
  lot(232, 0, 46, 160);

  /* طريق سريع عريض */
  g.save();
  g.strokeStyle = '#a9adb2'; g.lineWidth = px(17);
  g.beginPath(); g.moveTo(px(-700), px(-300)); g.lineTo(px(-150), px(-270)); g.lineTo(px(150), px(-292)); g.lineTo(px(700), px(-320)); g.stroke();
  g.strokeStyle = '#2f3237'; g.lineWidth = px(13);
  g.beginPath(); g.moveTo(px(-700), px(-300)); g.lineTo(px(-150), px(-270)); g.lineTo(px(150), px(-292)); g.lineTo(px(700), px(-320)); g.stroke();
  g.strokeStyle = 'rgba(242,240,228,.8)'; g.lineWidth = 1.6; g.setLineDash([10, 12]);
  g.beginPath(); g.moveTo(px(-700), px(-300)); g.lineTo(px(-150), px(-270)); g.lineTo(px(150), px(-292)); g.lineTo(px(700), px(-320)); g.stroke();
  g.setLineDash([]);
  g.restore();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}


function cityGlowTexture() {
  const S = 1024, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const px = (v) => (v / 1400 + 0.5) * S;
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  const glowAt = (x, z, r, a) => {
    const rg = g.createRadialGradient(px(x), px(z), 2, px(x), px(z), px(r));
    rg.addColorStop(0, 'rgba(255,196,132,' + a + ')');
    rg.addColorStop(1, 'rgba(255,196,132,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, S, S);
  };
  glowAt(0, 0, 250, .10);
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2;
    glowAt(Math.cos(a) * 190, Math.sin(a) * 158, 44, .09);
  }
  /* شوارع مضاءة بالليل */
  g.strokeStyle = 'rgba(255,196,140,.55)'; g.lineWidth = 2.4;
  for (let i = -7; i <= 7; i++) {
    const off = i * 88;
    g.beginPath(); g.moveTo(px(off), px(-700)); g.lineTo(px(off), px(700)); g.stroke();
    g.beginPath(); g.moveTo(px(-700), px(off)); g.lineTo(px(700), px(off)); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function roofPanelTexture() {
  const W = 256, H = 64;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#aeb4bd'; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 8) {
    g.fillStyle = (x / 8) % 2 ? '#a3a9b3' : '#b4bac3';
    g.fillRect(x, 0, 8, H);
    g.fillStyle = 'rgba(70,76,86,.55)';
    g.fillRect(x, 0, 1.4, H);
  }
  for (let y = 0; y < H; y += 16) {
    g.fillStyle = 'rgba(70,76,86,.32)';
    g.fillRect(0, y, W, 1.2);
  }
  g.fillStyle = 'rgba(255,255,255,.10)';
  g.fillRect(0, 0, W, 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 1);
  return t;
}

function dayFacadeTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  /* خرسانة فاتحة + شبابيك زجاج أزرق + بلاطات أدوار */
  g.fillStyle = '#d3d7dc'; g.fillRect(0, 0, 256, 512);
  for (let y = 0; y < 512; y += 16) {
    g.fillStyle = 'rgba(232,235,240,.9)'; g.fillRect(0, y, 256, 4);
    for (let x = 0; x < 256; x += 16) {
      const shade = 0.55 + Math.random() * 0.35;
      const glass = Math.random() < 0.12 ? '#7f93a6' : `rgba(${Math.round(52 * shade + 26)},${Math.round(66 * shade + 32)},${Math.round(88 * shade + 40)},1)`;
      g.fillStyle = glass;
      g.fillRect(x + 3, y + 5, 10, 8);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function windowsTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 256);
  for (let y = 3; y < 252; y += 7) {
    for (let x = 3; x < 124; x += 7) {
      if (Math.random() < 0.55) {
        g.fillStyle = Math.random() < 0.78 ? 'rgba(255,228,180,.95)' : 'rgba(160,196,255,.85)';
        g.fillRect(x, y, 4, 4);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let skyMesh = null;
function buildSurroundings() {
  /* سما */
  NIGHT.sky.night = skyTexture('night');
  NIGHT.sky.day = skyTexture('day');
  NIGHT.skyMat = {
    night: new THREE.MeshBasicMaterial({ map: NIGHT.sky.night, side: THREE.BackSide, fog: false, depthWrite: false }),
    day: new THREE.MeshBasicMaterial({ map: NIGHT.sky.day, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false })
  };
  skyMesh = new THREE.Mesh(
    new THREE.SphereGeometry(760, 32, 20),
    NIGHT.skyMat.night
  );
  scene.add(skyMesh);

  /* أرض المدينة */
  const groundTex = cityGroundTexture();
  const city = new THREE.Mesh(
    new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      map: groundTex, emissiveMap: cityGlowTexture(), emissive: 0xffffff, emissiveIntensity: .5,
      color: 0x2b303c, roughness: 1, metalness: 0
    })
  );
  city.position.y = -0.12;
  NIGHT.mats.ground = city.material;
  scene.add(city);

  /* واجهة الاستاد الخارجية + أضلاع مضيئة */
  const skinTex = skinTexture();
  const facadeMat = new THREE.MeshStandardMaterial({
    map: skinTex, emissiveMap: skinTex, emissive: 0xffffff, emissiveIntensity: .95,
    color: 0x8c8f9a, roughness: .42, metalness: .55, side: THREE.DoubleSide
  });
  NIGHT.mats.facade = facadeMat;
  const facade = ellipseSurface([[37, 31, 0], [37, 31, 31.5]], 0, Math.PI * 2, 160, facadeMat);
  scene.add(facade);
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x1d1f2b, emissive: 0xf7d060, emissiveIntensity: .35, roughness: .6, side: THREE.DoubleSide });
  const ring = ellipseSurface([[34, 28.6, 31.9], [40.5, 33.6, 31.9]], 0, Math.PI * 2, 96, ringMat);
  scene.add(ring);

  /* سقف حول الحافة: كابولي منحدر بطبقات وألواح */
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofPanelTexture(), emissiveMap: roofPanelTexture(), emissive: 0xffffff, emissiveIntensity: .16,
    color: 0x9aa0aa, roughness: .55, metalness: .45, side: THREE.DoubleSide
  });
  NIGHT.mats.roof = roofMat;
  const roof = ellipseSurface(
    [[21, 17.7, 27.0], [26, 21.8, 28.6], [31.5, 26.3, 30.1], [35, 29.3, 31.0], [38.4, 32.2, 31.7]],
    0, Math.PI * 2, 128, roofMat);
  scene.add(roof);
  /* حافة السقف الداخلية: سماكة ظاهرة تحت الكابولي */
  const soffitMat = new THREE.MeshStandardMaterial({ color: 0x2b2e38, roughness: .7, metalness: .3, side: THREE.DoubleSide });
  const soffit = ellipseSurface([[21, 17.7, 27.0], [20.3, 17.05, 24.2]], 0, Math.PI * 2, 128, soffitMat);
  scene.add(soffit);
  NIGHT.mats.soffit = soffitMat;
  /* عروق السقف: خطوط إشعاعية فوق السطح */
  const nPur = isSmallScreen() ? 56 : 112;
  const purMat = new THREE.MeshStandardMaterial({ color: 0xc2c7cf, roughness: .5, metalness: .55 });
  const purlins = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), purMat, nPur);
  const pd = new THREE.Object3D();
  for (let i = 0; i < nPur; i++) {
    const a = (i / nPur) * Math.PI * 2;
    const rx0 = G.RX0 + 21.5, rz0 = G.RZ0 + 18.1, y0 = 27.2;
    const rx1 = G.RX0 + 37.8, rz1 = G.RZ0 + 31.7, y1 = 31.6;
    const x0 = Math.cos(a) * rx0, z0 = Math.sin(a) * rz0;
    const x1 = Math.cos(a) * rx1, z1 = Math.sin(a) * rz1;
    const dx = x1 - x0, dz = z1 - z0, dy = y1 - y0;
    const horiz = Math.hypot(dx, dz);
    pd.position.set((x0 + x1) / 2, (y0 + y1) / 2 + 0.35, (z0 + z1) / 2);
    pd.rotation.set(-Math.atan2(dy, horiz), Math.atan2(-dz, dx), 0, 'YXZ');
    pd.rotation.set(0, Math.atan2(-dz, dx), 0);
    pd.rotateX(-Math.atan2(dy, horiz));
    pd.scale.set(0.9, 0.55, Math.hypot(horiz, dy));
    pd.updateMatrix();
    purlins.setMatrixAt(i, pd.matrix);
  }
  scene.add(purlins);
  NIGHT.mats.purlins = purMat;

  /* خط LED رفيع متصل على حافة السقف، أبيض بشرائح حمراء قصيرة */
  const ledLine = ellipseSurface([[37.05, 31.05, 31.35], [38.35, 32.35, 31.5]], 0, Math.PI * 2, 200,
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
  NIGHT.mats.led = ledLine.material;
  scene.add(ledLine);
  const segN = 96;
  const segGeo = new THREE.BoxGeometry(1, 0.62, 0.8);
  const segMat = new THREE.MeshBasicMaterial({ color: 0xff2a35, toneMapped: false });
  NIGHT.mats.seg = segMat;
  const redSegs = new THREE.InstancedMesh(segGeo, segMat, segN);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < segN; i++) {
    if (i % 3 !== 0) { dummy.scale.set(0.0001, 0.0001, 0.0001); dummy.position.set(0, -999, 0); dummy.updateMatrix(); redSegs.setMatrixAt(i, dummy.matrix); continue; }
    const a = (i / segN) * Math.PI * 2;
    const rx = G.RX0 + 37.7, rz = G.RZ0 + 31.6;
    const arc = (Math.PI * 2 * (rx + rz) / 2) / segN;
    dummy.position.set(Math.cos(a) * rx, 31.95, Math.sin(a) * rz);
    dummy.rotation.set(0, Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz), 0);
    dummy.scale.set(arc * 0.55, 1, 1);
    dummy.updateMatrix();
    redSegs.setMatrixAt(i, dummy.matrix);
  }
  scene.add(redSegs);

  /* الحلقة الدافئة الثانية: خط رفيع أسفل الواجهة */
  const warmLine = ellipseSurface([[37.6, 31.6, 14.7], [38.5, 32.5, 15.1]], 0, Math.PI * 2, 180,
    new THREE.MeshBasicMaterial({ color: 0xffc078, toneMapped: false }));
  NIGHT.mats.warm = warmLine.material;
  scene.add(warmLine);

  /* غسيل أحمر يزيد على الجنب المواجه للكاميرا */
  const nearA = Math.atan2(300, 240);
  /* الجنب المواجه للكاميرا: نفس الكسوة لكن أشد إضاءة (سطح صلب، مش شفاف) */
  const glowSkinMat = new THREE.MeshStandardMaterial({
    map: skinTex, emissiveMap: skinTex, emissive: 0xffffff, emissiveIntensity: 1.75,
    color: 0x9a9aa4, roughness: .4, metalness: .5, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
  });
  NIGHT.mats.glowSkin = glowSkinMat;
  const glowSkin = ellipseSurface([[37.03, 31.03, 0.4], [37.03, 31.03, 31.2]], nearA - 1.0, nearA + 1.0, 64, glowSkinMat);
  scene.add(glowSkin);
  /* أضلاع رأسية على الواجهة الخارجية: عمق حقيقي من بره */
  const nFin = isSmallScreen() ? 110 : 220;
  const finMat = new THREE.MeshStandardMaterial({ color: 0x30343f, roughness: .45, metalness: .65 });
  const fins = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), finMat, nFin);
  const fd = new THREE.Object3D();
  for (let i = 0; i < nFin; i++) {
    const a = (i / nFin) * Math.PI * 2;
    const frx = 84 + 37.5, frz = 61 + 31.5;
    fd.position.set(Math.cos(a) * frx, 15.6, Math.sin(a) * frz);
    fd.rotation.set(0, Math.atan2(-Math.sin(a) * frx, Math.cos(a) * frz), 0);
    fd.scale.set(1.6, 25.5, 2.2);
    fd.updateMatrix();
    fins.setMatrixAt(i, fd.matrix);
  }
  scene.add(fins);
  NIGHT.mats.fins = finMat;
  const redWash = new THREE.PointLight(0xff2a33, 1500, 420, 2);
  redWash.position.set(150, 30, 190);
  scene.add(redWash);

  /* مباني المدينة */
  const winTex = windowsTexture();
  const bMat = new THREE.MeshStandardMaterial({
    color: 0x191b24, roughness: .95, metalness: .05,
    emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: .5
  });
  NIGHT.mats.bMat = bMat;
  NIGHT.dayFacade = dayFacadeTexture();
  const nB = isSmallScreen() ? 120 : 230;
  const buildings = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), bMat, nB);
  for (let i = 0; i < nB; i++) {
    const far = i >= nB - Math.floor(nB * 0.22);
    const a = Math.random() * Math.PI * 2;
    const r = far ? 700 + Math.random() * 320 : 400 + Math.random() * 330;
    const w = far ? 14 + Math.random() * 16 : 18 + Math.random() * 34;
    const h = far ? 46 + Math.random() * 74 : 18 + Math.pow(Math.random(), 1.7) * 82;
    const d = far ? 14 + Math.random() * 18 : 20 + Math.random() * 34;
    dummy.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
    dummy.rotation.set(0, Math.random() * Math.PI, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    buildings.setMatrixAt(i, dummy.matrix);
    const haze = 1 - Math.min(0.62, Math.max(0, (r - 400) / 640));
    const tones = [[1, 1, 1], [.93, .91, .87], [.82, .86, .93], [.74, .75, .78], [.97, .95, .90], [.86, .88, .92]];
    const tn = tones[i % tones.length];
    buildings.setColorAt(i, new THREE.Color().setRGB(haze * tn[0], haze * tn[1], haze * tn[2]));
  }
  if (buildings.instanceColor) buildings.instanceColor.needsUpdate = true;
  scene.add(buildings);

  /* شجر */
  const nT = isSmallScreen() ? 150 : 360;
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: 1 });
  const leafMatA = new THREE.MeshStandardMaterial({ color: 0x2b5334, roughness: 1, flatShading: true });
  const leafMatB = new THREE.MeshStandardMaterial({ color: 0x38653c, roughness: 1, flatShading: true });
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.42, 0.75, 5.4, 6), trunkMat, nT);
  const leaves = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.9, 1), leafMatA, nT);
  const leaves2 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.0, 1), leafMatB, nT);
  const leafTones = [[1, 1, 1], [.86, .96, .84], [1.05, 1.02, .88], [.78, .92, .86], [1.08, .96, .82]];
  for (let i = 0; i < nT; i++) {
    const a = Math.random() * Math.PI * 2;
    const band = i % 3;
    const r = band === 0 ? 128 + Math.random() * 40 : band === 1 ? 176 + Math.random() * 60 : 240 + Math.random() * 190;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const scl = 0.82 + Math.random() * 0.5;
    dummy.position.set(x, 2.7 * scl, z); dummy.rotation.set(0, Math.random() * 3, 0); dummy.scale.set(scl, scl, scl);
    dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
    const tn = leafTones[i % leafTones.length];
    dummy.position.set(x + (Math.random() - .5) * .6, 6.0 * scl, z + (Math.random() - .5) * .6);
    dummy.rotation.set(Math.random() * .4, Math.random() * 3, Math.random() * .4);
    dummy.scale.set(scl * (0.95 + Math.random() * .3), scl * (0.85 + Math.random() * .3), scl * (0.95 + Math.random() * .3));
    dummy.updateMatrix(); leaves.setMatrixAt(i, dummy.matrix);
    leaves.setColorAt(i, new THREE.Color().setRGB(tn[0], tn[1], tn[2]));
    dummy.position.set(x + (Math.random() - .5) * 1.8, 7.9 * scl, z + (Math.random() - .5) * 1.8);
    dummy.scale.set(scl * (0.8 + Math.random() * .35), scl * (0.7 + Math.random() * .3), scl * (0.8 + Math.random() * .35));
    dummy.updateMatrix(); leaves2.setMatrixAt(i, dummy.matrix);
    leaves2.setColorAt(i, new THREE.Color().setRGB(tn[0] * 1.05, tn[1] * 1.04, tn[2] * .95));
  }
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  if (leaves2.instanceColor) leaves2.instanceColor.needsUpdate = true;
  scene.add(trunks, leaves, leaves2);
  NIGHT.mats.leafA = leafMatA; NIGHT.mats.leafB = leafMatB;

  /* جمهور على الساحة وطوابير على البوابات */
  const nP = isSmallScreen() ? 260 : 700;
  const people = new THREE.InstancedMesh(
    new THREE.CapsuleGeometry(0.34, 0.95, 3, 6),
    new THREE.MeshStandardMaterial({ roughness: .98, metalness: 0 }), nP);
  const pTones = [[.17, .11, .12], [.10, .13, .21], [.14, .15, .17], [.21, .18, .15], [.15, .21, .17], [.24, .21, .23], [.18, .15, .12], [.11, .18, .24]];
  let pi = 0;
  const placePerson = (x, z) => {
    if (pi >= nP) return;
    dummy.position.set(x, 0.82, z);
    dummy.rotation.set(0, Math.random() * 6.28, 0);
    dummy.scale.set(1, 0.9 + Math.random() * .3, 1);
    dummy.updateMatrix();
    people.setMatrixAt(pi, dummy.matrix);
    const c = pTones[pi % pTones.length];
    people.setColorAt(pi, new THREE.Color().setRGB(c[0], c[1], c[2]));
    pi++;
  };
  /* على الساحة حول الاستاد */
  for (let i = 0; i < nP * 0.55; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 130 + Math.random() * 26;
    placePerson(Math.cos(a) * r, Math.sin(a) * r * 0.9);
  }
  /* طوابير على أربع بوابات */
  for (let gI = 0; gI < 4; gI++) {
    const ga = (gI / 4) * Math.PI * 2 + 0.4;
    for (let i = 0; i < nP * 0.11; i++) {
      const rr = 132 + (i % 9) * 1.5;
      const spread = ((i / 9) | 0) * 0.9 - 3.6;
      const a = ga + spread / rr;
      placePerson(Math.cos(a) * rr, Math.sin(a) * rr * 0.9);
    }
  }
  people.count = pi;
  if (people.instanceColor) people.instanceColor.needsUpdate = true;
  scene.add(people);

  /* أكشاك ومطاعم وبانرات على المداخل */
  const nK = isSmallScreen() ? 8 : 14;
  const kioskBody = new THREE.InstancedMesh(new THREE.BoxGeometry(6.0, 2.8, 4.0),
    new THREE.MeshStandardMaterial({ color: 0x6f6b63, roughness: .95 }), nK);
  const kioskTop = new THREE.InstancedMesh(new THREE.BoxGeometry(6.4, 0.42, 4.2),
    new THREE.MeshStandardMaterial({ color: 0x8b8577, emissive: 0xffcf87, emissiveIntensity: .12, roughness: .85 }), nK);
  NIGHT.mats.kioskTop = kioskTop.material;
  for (let i = 0; i < nK; i++) {
    const a = (i / nK) * Math.PI * 2 + 0.22;
    const r = 150 + Math.random() * 8;
    const x = Math.cos(a) * r, z = Math.sin(a) * r * 0.9;
    dummy.rotation.set(0, -a, 0);
    dummy.position.set(x, 1.5, z); dummy.scale.set(1, 1, 1);
    dummy.updateMatrix(); kioskBody.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 3.25, z);
    dummy.updateMatrix(); kioskTop.setMatrixAt(i, dummy.matrix);
  }
  scene.add(kioskBody, kioskTop);

  /* عربيات في الجراجات */
  const nC = isSmallScreen() ? 130 : 260;
  const cars = new THREE.InstancedMesh(new THREE.BoxGeometry(2.0, 1.35, 4.3),
    new THREE.MeshStandardMaterial({ roughness: .45, metalness: .35 }), nC);
  const carCols = ['#9aa0ae', '#6e7382', '#242833', '#5f1a1f', '#1b3049', '#b9bcc6'];
  let ci = 0;
  for (let lot = 0; lot < 4 && ci < nC; lot++) {
    for (let r = 0; r < 5 && ci < nC; r++) {
      for (let k = 0; k < 16 && ci < nC; k++) {
        if (Math.random() < 0.12) continue;
        const along = (k - 7.5) * 8.6;
        const depth = (r - 1) * 13;
        let x, z, rot;
        if (lot === 0) { x = along; z = -190 + depth; rot = 0; }
        else if (lot === 1) { x = along; z = 190 - depth; rot = 0; }
        else if (lot === 2) { x = -190 - depth; z = along; rot = Math.PI / 2; }
        else { x = 190 + depth; z = along; rot = Math.PI / 2; }
        dummy.position.set(x, 0.68, z);
        dummy.rotation.set(0, rot + (Math.random() - .5) * .04, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        cars.setMatrixAt(ci, dummy.matrix);
        cars.setColorAt(ci, new THREE.Color(carCols[ci % carCols.length]));
        ci++;
      }
    }
  }
  cars.count = ci;
  if (cars.instanceColor) cars.instanceColor.needsUpdate = true;
  scene.add(cars);

  /* وهج المدينة */
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    rg.addColorStop(0, 'rgba(255,190,120,.5)');
    rg.addColorStop(1, 'rgba(255,170,90,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .5 }));
    sp.scale.set(260, 120, 1);
    sp.position.set(Math.cos(a) * 430, 26, Math.sin(a) * 430);
    scene.add(sp);
  }
}


/* ============================================================
   مباراة حية: ٢٢ لاعب وحكم وكرة وجمهور وأعلام وكاميرات
   ============================================================ */
const PITCH = { hx: 52.5, hz: 34 };
const FORMATION = [
  [-0.94, 0],
  [-0.66, -0.55], [-0.66, -0.18], [-0.66, 0.18], [-0.66, 0.55],
  [-0.30, -0.62], [-0.30, -0.20], [-0.30, 0.20], [-0.30, 0.62],
  [0.06, -0.30], [0.06, 0.30]
];
const KITS = [
  { name: 'الأهلي', body: '#c31f2b', head: '#e8b58f', shorts: '#ffffff' },
  { name: 'الزمالك', body: '#f0f0f4', head: '#d9a887', shorts: '#f0f0f4' }
];

const sim = {
  t: 0, minute: 0, acc: 0, score: [0, 0], owner: -1, passTimer: 1.4,
  players: [], bodyMesh: null, headMesh: null, ball: null, vel: new THREE.Vector3(),
  crowd: null, crowdBody: null, crowdHead: null, crowdBase: [], crowdPhase: [], crowdSc: [], crowdRot: [], crowdCursor: 0,
  flashes: null, flashVel: [], flags: [], lastMinute: -1,
  traffic: null, trafficData: []
};

function buildMatch() {
  const bodyGeo = new THREE.CylinderGeometry(0.24, 0.30, 1.05, 6);
  const headGeo = new THREE.SphereGeometry(0.16, 8, 6);
  const n = 23;
  sim.bodyMesh = new THREE.InstancedMesh(bodyGeo, new THREE.MeshStandardMaterial({ roughness: .82 }), n);
  sim.headMesh = new THREE.InstancedMesh(headGeo, new THREE.MeshStandardMaterial({ roughness: .8 }), n);

  const mk = (team, slot, idx) => {
    const side = team === 0 ? 1 : -1;
    const bx = slot[0] * PITCH.hx * 0.92 * side;
    const bz = slot[1] * PITCH.hz * 0.78 * side;
    return {
      team, idx,
      base: new THREE.Vector3(bx, 0, bz),
      pos: new THREE.Vector3(bx, 0, bz),
      facing: new THREE.Vector2(side, 0),
      bob: Math.random() * 6.28
    };
  };
  for (let t = 0; t < 2; t++) FORMATION.forEach((slot, i) => sim.players.push(mk(t, slot, t * 11 + i)));
  sim.players.push({ team: 2, idx: 22, base: new THREE.Vector3(0, 0, 10), pos: new THREE.Vector3(0, 0, 10), facing: new THREE.Vector2(1, 0), bob: 0 });

  sim.players.forEach((p, i) => {
    const kit = p.team === 2 ? { body: '#15161c', head: '#e8b58f' } : KITS[p.team];
    sim.bodyMesh.setColorAt(i, new THREE.Color(kit.body));
    sim.headMesh.setColorAt(i, new THREE.Color(kit.head));
  });
  if (sim.bodyMesh.instanceColor) sim.bodyMesh.instanceColor.needsUpdate = true;
  if (sim.headMesh.instanceColor) sim.headMesh.instanceColor.needsUpdate = true;
  scene.add(sim.bodyMesh, sim.headMesh);

  sim.ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xf7f7fa, roughness: .45, emissive: 0x333333, emissiveIntensity: .2 }));
  sim.ball.position.set(0, 0.24, 0);
  scene.add(sim.ball);

  buildCrowd();
  buildFlags();
  buildFlashes();
}

function buildCrowd() {
  const occ = isSmallScreen() ? .4 : .72;
  const picks = [];
  for (let i = 0; i < seatList.length; i++) {
    const seat = seatList[i];
    if (!seat || !seat.t || seat.standId === 'vip') continue;
    if (hash('c' + seat.id) > occ) continue;
    picks.push(seat);
  }
  if (!picks.length) return;
  sim.crowdBody = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.17, 0.235, 0.66, 7),
    new THREE.MeshStandardMaterial({ roughness: .96, metalness: 0 }), picks.length);
  sim.crowdHead = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.118, 8, 6),
    new THREE.MeshStandardMaterial({ roughness: .92, metalness: 0 }), picks.length);
  const d = new THREE.Object3D();
  picks.forEach((seat, i) => {
    const t = seat.t;
    const h1 = hash('b' + seat.id), h2 = hash('h' + seat.id), h3 = hash('s' + seat.id);
    const sc = .9 + h1 * .2;
    const rotY = t.ang + (h2 - .5) * .55;
    seat.pIdx = i;
    seat.bodyM = null; seat.headM = null;
    sim.crowdBase.push(new THREE.Vector3(t.x, t.y + .5 * sc, t.z));
    sim.crowdPhase.push(h3 * 6.28);
    sim.crowdSc.push(sc); sim.crowdRot.push(rotY);
    d.position.copy(sim.crowdBase[i]);
    d.rotation.set((h3 - .5) * .14, rotY, (h2 - .5) * .12);
    d.scale.set(sc, sc, sc);
    d.updateMatrix();
    sim.crowdBody.setMatrixAt(i, d.matrix);
    seat.bodyM = d.matrix.clone();
    const c = CLOTH_TONES[Math.floor(h2 * CLOTH_TONES.length) % CLOTH_TONES.length];
    sim.crowdBody.setColorAt(i, new THREE.Color().setRGB(c[0], c[1], c[2]));
    d.position.set(t.x, t.y + .9 * sc, t.z);
    d.rotation.set((h3 - .5) * .12, rotY, 0);
    d.scale.set(sc, sc * .94, sc);
    d.updateMatrix();
    sim.crowdHead.setMatrixAt(i, d.matrix);
    seat.headM = d.matrix.clone();
    const hr = HAIR_TONES[Math.floor(h1 * HAIR_TONES.length) % HAIR_TONES.length];
    sim.crowdHead.setColorAt(i, new THREE.Color().setRGB(hr[0], hr[1], hr[2]));
  });
  if (sim.crowdBody.instanceColor) sim.crowdBody.instanceColor.needsUpdate = true;
  if (sim.crowdHead.instanceColor) sim.crowdHead.instanceColor.needsUpdate = true;
  sim.crowd = sim.crowdBody;
  scene.add(sim.crowdBody, sim.crowdHead);
}

/* الكرسي اللي انت قاعد فيه مينفعش يكون فيه حد */
function crowdSeatHidden(seat, hide) {
  if (!seat || seat.pIdx == null || !sim.crowdBody) return;
  const k = seat.pIdx;
  const zero = new THREE.Matrix4().makeScale(0.0001, 0.0001, 0.0001);
  sim.crowdBody.setMatrixAt(k, hide ? zero : seat.bodyM);
  sim.crowdHead.setMatrixAt(k, hide ? zero : seat.headM);
  sim.crowdBody.instanceMatrix.needsUpdate = true;
  sim.crowdHead.instanceMatrix.needsUpdate = true;
}

function bannerTexture(text, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 128);
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 96, 256, 32);
  g.fillStyle = fg; g.font = 'bold 62px Cairo, Tajawal, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 60);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildFlags() {
  const mats = [
    new THREE.MeshBasicMaterial({ map: bannerTexture('الأهلي', '#c31f2b', '#ffffff'), side: THREE.DoubleSide, toneMapped: false }),
    new THREE.MeshBasicMaterial({ map: bannerTexture('الزمالك', '#f2f2f6', '#c31f2b'), side: THREE.DoubleSide, toneMapped: false })
  ];
  const frameMat2 = new THREE.MeshStandardMaterial({ color: 0x0d0f15, roughness: .8, metalness: .2 });
  const frameGeo = new THREE.BoxGeometry(7.6, 4.0, 0.35);
  const geo = new THREE.PlaneGeometry(7, 3.4);
  const spots = [[136, 0], [224, 0], [48, 1], [132, 1], [228, 1], [316, 0]];
  spots.forEach(([deg, m], i) => {
    const a = deg * D2R;
    const rx = G.RX0 + 6.5, rz = G.RZ0 + 5;
    const grp = new THREE.Group();
    const frame = new THREE.Mesh(frameGeo, frameMat2);
    grp.add(frame);
    const mesh = new THREE.Mesh(geo, mats[m]);
    mesh.position.z = 0.2;
    grp.add(mesh);
    grp.position.set(Math.cos(a) * rx, 7.4, Math.sin(a) * rz);
    grp.lookAt(0, 7.4, 0);
    grp.userData.phase = i * 1.3;
    scene.add(grp);
    sim.flags.push(grp);
  });
}

function buildFlashes() {
  const N = 220;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const st = STANDS[Math.floor(Math.random() * STANDS.length)];
    const a = st.a0 + Math.random() * (st.a1 - st.a0);
    const row = 1 + Math.floor(Math.random() * ((st && st.rows) || ROWS));
    const rr = rowRadii(st, row);
    pos[i * 3] = Math.cos(a) * rr.rx;
    pos[i * 3 + 1] = rr.y + 1.4;
    pos[i * 3 + 2] = Math.sin(a) * rr.rz;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  sim.flashes = new THREE.Points(geo, new THREE.PointsMaterial({
    size: 1.7, vertexColors: true, transparent: true, opacity: .9,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
  }));
  scene.add(sim.flashes);
}

function updateMatch(dt) {
  updateTraffic(dt);
  if (!sim.ball) return;
  sim.t += dt;

  sim.minute += dt * 1.6;
  if (sim.minute >= 90) { sim.minute = 0; sim.score = [0, 0]; }
  const mm = Math.floor(sim.minute);
  if (mm !== sim.lastMinute) { sim.lastMinute = mm; updateScoreboard(); }

  const ball = sim.ball;
  if (sim.owner >= 0) {
    const p = sim.players[sim.owner];
    ball.position.set(p.pos.x + p.facing.x * 0.5, 0.24, p.pos.z + p.facing.y * 0.5);
    sim.vel.set(0, 0, 0);
    sim.passTimer -= dt;
    if (sim.passTimer <= 0) {
      const mates = sim.players.filter((q, i) => q.team === p.team && i !== sim.owner);
      const t = mates[Math.floor(Math.random() * mates.length)];
      const dx = t.pos.x - ball.position.x, dz = t.pos.z - ball.position.z;
      const d = Math.hypot(dx, dz) || 1;
      sim.vel.set(dx / d * 20, 0, dz / d * 20);
      sim.owner = -1;
      sim.passTimer = 1.1 + Math.random() * 1.5;
    }
  } else {
    ball.position.x += sim.vel.x * dt;
    ball.position.z += sim.vel.z * dt;
    const damp = Math.pow(0.55, dt);
    sim.vel.multiplyScalar(damp);
    if (ball.position.z > PITCH.hz - 0.5) { ball.position.z = PITCH.hz - 0.5; sim.vel.z *= -0.6; }
    if (ball.position.z < -PITCH.hz + 0.5) { ball.position.z = -PITCH.hz + 0.5; sim.vel.z *= -0.6; }
    if (ball.position.x > PITCH.hx - 0.5) { ball.position.x = PITCH.hx - 0.5; sim.vel.x *= -0.6; }
    if (ball.position.x < -PITCH.hx + 0.5) { ball.position.x = -PITCH.hx + 0.5; sim.vel.x *= -0.6; }
    let best = -1, bestD = 1.6;
    sim.players.forEach((p, i) => {
      if (p.team === 2) return;
      const d = Math.hypot(p.pos.x - ball.position.x, p.pos.z - ball.position.z);
      if (d < bestD) { bestD = d; best = i; }
    });
    if (best >= 0 && sim.vel.length() < 16) {
      sim.owner = best;
      sim.passTimer = 0.8 + Math.random() * 1.6;
    }
  }
  ball.rotation.x += sim.vel.z * dt * 0.6;
  ball.rotation.z -= sim.vel.x * dt * 0.6;

  const dummy = new THREE.Object3D();
  sim.players.forEach((p, i) => {
    let tx, tz;
    if (p.team === 2) {
      tx = ball.position.x * 0.55; tz = ball.position.z * 0.55 + 6;
    } else {
      tx = p.base.x + ball.position.x * 0.42;
      tz = p.base.z + ball.position.z * 0.28;
      if (sim.owner === i || (sim.owner < 0 && i % 11 === 9)) { tx = ball.position.x; tz = ball.position.z; }
    }
    const dx = tx - p.pos.x, dz = tz - p.pos.z;
    const dist = Math.hypot(dx, dz);
    const speed = (sim.owner === i ? 5.2 : 7.4);
    if (dist > 0.4) {
      const step = Math.min(dist, speed * dt);
      p.pos.x += dx / dist * step;
      p.pos.z += dz / dist * step;
      p.facing.set(dx / dist, dz / dist);
    }
    p.bob += dt * 9;
    const bobY = Math.sin(p.bob) * 0.05;
    dummy.position.set(p.pos.x, 0.62 + bobY, p.pos.z);
    dummy.rotation.set(0, Math.atan2(p.facing.x, p.facing.y), 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    sim.bodyMesh.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p.pos.x, 1.30 + bobY, p.pos.z);
    dummy.updateMatrix();
    sim.headMesh.setMatrixAt(i, dummy.matrix);
  });
  sim.bodyMesh.instanceMatrix.needsUpdate = true;
  sim.headMesh.instanceMatrix.needsUpdate = true;

  const cb = sim.crowdBody, ch = sim.crowdHead;
  if (cb && ch) {
    const total = sim.crowdBase.length;
    const n = Math.min(200, total);
    for (let k = 0; k < n; k++) {
      const i = sim.crowdCursor++ % total;
      const b = sim.crowdBase[i];
      const ph = sim.crowdPhase[i] + sim.t * 2.4;
      const sc = sim.crowdSc[i], rotY = sim.crowdRot[i];
      const bob = Math.sin(ph) * 0.05;
      dummy.position.set(b.x, b.y + bob, b.z);
      dummy.rotation.set(0, rotY, Math.sin(ph * .7) * .05);
      dummy.scale.set(sc, sc * (1 + Math.sin(ph) * .05), sc);
      dummy.updateMatrix();
      cb.setMatrixAt(i, dummy.matrix);
      dummy.position.set(b.x, b.y + 0.40 * sc + bob, b.z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(sc, sc * .94, sc);
      dummy.updateMatrix();
      ch.setMatrixAt(i, dummy.matrix);
    }
    cb.instanceMatrix.needsUpdate = true;
    ch.instanceMatrix.needsUpdate = true;
  }

  if (sim.flashes) {
    const col = sim.flashes.geometry.attributes.color;
    for (let i = 0; i < col.count; i++) {
      const v = col.getX(i) * 0.82;
      col.setXYZ(i, v, v, v);
    }
    for (let k = 0; k < 4; k++) {
      const i = Math.floor(Math.random() * col.count);
      col.setXYZ(i, 1, 1, 0.95);
    }
    col.needsUpdate = true;
  }

  sim.flags.forEach((f, i) => {
    f.rotation.z = Math.sin(sim.t * 1.6 + f.userData.phase) * 0.06;
    f.rotation.y += Math.sin(sim.t * 0.8 + i) * 0.0006;
  });
}

function updateScoreboard() {
  const el = document.getElementById('sbScore');
  const cl = document.getElementById('sbClock');
  if (!el || !cl) return;
  el.textContent = `${toAr(sim.score[0])} - ${toAr(sim.score[1])}`;
  cl.textContent = `${toAr(Math.floor(sim.minute))}′`;
}

/* ============================================================
   التشغيل
   ============================================================ */
function onResize() {
  const w = holder.clientWidth || 1, h = holder.clientHeight || 1;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  updateLabels();
}
window.addEventListener('resize', onResize);
if (window.ResizeObserver) new ResizeObserver(onResize).observe(holder);

let prevT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - prevT) / 1000);
  prevT = now;
  const k = reduceMotion ? 1 : 1 - Math.exp(-dt * 7);
  if (state.viewMode === 'seat' && state.focusSeatId) {
    const seat = seatList[seatIndexById.get(state.focusSeatId)];
    if (seat) {
      const v = seatCamera(seat);
      cam.wPos.copy(v.pos);
      cam.wTgt.copy(v.tgt);
    }
  }
  if (Math.abs(camera.fov - state.fovTarget) > 0.05) {
    camera.fov += (state.fovTarget - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();
  }
  updateMatch(dt);
  cam.pos.lerp(cam.wPos, k);
  cam.tgt.lerp(cam.wTgt, k);
  const moved = camera.position.distanceTo(cam.pos);
  camera.position.copy(cam.pos);
  camera.lookAt(cam.tgt);
  sndUpdate(dt > 0 ? moved / dt : 0);
  if (moved > 0.6 && SND.started) sndWhoosh(clamp(moved / 6, 0, 1));
  renderer.render(scene, camera);
  updateLabels();
  requestAnimationFrame(frame);
}


/* --- الوضع النهاري / الليلي --- */
function applyMode(mode) {
  state.mode = mode;
  const day = mode === 'day';
  if (skyMesh && NIGHT.skyMat) skyMesh.material = day ? NIGHT.skyMat.day : NIGHT.skyMat.night;
  if (scene.fog) {
    scene.fog.color.set(day ? 0xa9c9e6 : 0x0a0a12);
    scene.fog.near = day ? 950 : 420;
    scene.fog.far = day ? 2400 : 900;
  }
  const L = NIGHT.lights;
  if (L.amb) { L.amb.color.set(day ? 0xeef3f9 : 0x6b5c6a); L.amb.intensity = day ? 1.5 : 1.15; }
  if (L.hemi) {
    L.hemi.color.set(day ? 0xe6f1ff : 0x9a6a5c);
    L.hemi.groundColor.set(day ? 0x8f8b7e : 0x0a0a12);
    L.hemi.intensity = day ? 1.3 : 1.05;
  }
  if (L.dir) {
    L.dir.color.set(day ? 0xfffdf6 : 0xffc79a);
    L.dir.intensity = day ? 2.55 : 2.15;
    L.dir.position.set(day ? -230 : -170, day ? 300 : 95, day ? 150 : 215);
  }
  if (L.fill) { L.fill.color.set(day ? 0x9fc0f0 : 0x8aa6e0); L.fill.intensity = day ? .55 : .7; }
  if (L.rim) { L.rim.color.set(day ? 0xfff0d8 : 0xffb178); L.rim.intensity = day ? .35 : 1.5; }
  NIGHT.flood.forEach((pl) => { pl.intensity = day ? 70 : 1100; });
  NIGHT.sprites.forEach((sp) => { sp.material.opacity = day ? .1 : .85; });
  const M = NIGHT.mats;
  if (M.lamp) M.lamp.emissiveIntensity = day ? .3 : 1.5;
  if (M.fins) M.fins.color.set(day ? 0x9aa1ad : 0x30343f);
  if (M.apron) M.apron.color.set(day ? 0xb9bdc3 : 0x14141d);
  if (M.bowl) { M.bowl.color.set(day ? 0x9aa0a7 : 0x707786); M.bowl.emissiveIntensity = day ? .1 : .55; }
  if (M.kioskTop) { M.kioskTop.emissiveIntensity = day ? .08 : 1.15; M.kioskTop.color.set(day ? 0x8b8577 : 0xfff0cc); }
  if (M.leafA) M.leafA.color.set(day ? 0x3d6b45 : 0x2b5334);
  if (M.leafB) M.leafB.color.set(day ? 0x4b7a4e : 0x38653c);
  if (M.roof) { M.roof.color.set(day ? 0xb9bfc8 : 0x6a707c); M.roof.emissiveIntensity = day ? .06 : .16; }
  if (M.soffit) M.soffit.color.set(day ? 0x4c5058 : 0x2b2e38);
  if (M.purlins) M.purlins.color.set(day ? 0xd2d7de : 0x3a3e48);
  if (M.facade) { M.facade.emissiveIntensity = day ? .1 : .95; M.facade.color.set(day ? 0xcfd4de : 0x8c8f9a); }
  if (M.glowSkin) { M.glowSkin.emissiveIntensity = day ? .12 : 1.75; M.glowSkin.color.set(day ? 0xcdd0d6 : 0x9a9aa4); }
  if (M.led) M.led.color.set(day ? 0xe6e6e6 : 0xffffff);
  if (M.warm) M.warm.color.set(day ? 0xf0dcc0 : 0xffc078);
  if (M.bMat) {
    M.bMat.emissiveIntensity = day ? .04 : .5;
    M.bMat.color.set(day ? 0xffffff : 0x191b24);
    if (NIGHT.dayFacade && M.bMat.map !== NIGHT.dayFacade) { M.bMat.map = NIGHT.dayFacade; M.bMat.needsUpdate = true; }
  }
  if (sim.flashes) sim.flashes.visible = !day;
  if (NIGHT.pts.lamps) NIGHT.pts.lamps.opacity = day ? .04 : .9;
  if (NIGHT.pts.traffic) NIGHT.pts.traffic.opacity = day ? .12 : .95;
  if (M.pitch) M.pitch.emissiveIntensity = day ? .16 : .42;
  if (M.ground) { M.ground.emissiveIntensity = day ? .06 : .34; M.ground.color.set(day ? 0xffffff : 0x2b303c); }
  renderer.toneMappingExposure = day ? 1.12 : 1.32;
  document.body.classList.toggle('mode-day', day);
  const ic = document.getElementById('modeIcon'), tx = document.getElementById('modeText');
  if (ic) ic.textContent = day ? '\u263D' : '\u2600';
  if (tx) tx.textContent = day ? 'ليلي' : 'نهاري';
}

buildStadium();
buildSurroundings();
buildCityLife();
buildGoals();
buildMatch();
updateScoreboard();
paintSeats();
renderChrome();
renderLabels();
onResize();
setView(VIEW.overview(), true);
requestAnimationFrame(frame);
setTimeout(() => $('#loading').classList.add('hide'), 380);
applyMode('night');
(() => {
  const mb = document.getElementById('modeBtn');
  if (mb) mb.addEventListener('click', () => applyMode(state.mode === 'day' ? 'night' : 'day'));
})();
(() => {
  const sb = document.getElementById('soundBtn');
  if (sb) {
    sb.setAttribute('aria-pressed', SND.on ? 'true' : 'false');
    sb.classList.toggle('off', !SND.on);
    const ic = sb.querySelector('span');
    if (ic) ic.textContent = SND.on ? '♪' : '✕';
    sb.addEventListener('click', (e) => { e.stopPropagation(); sndSetOn(!SND.on); });
  }
  const kick = () => { sndStart(); };
  window.addEventListener('pointerdown', kick, { once: true, passive: true });
  window.addEventListener('wheel', kick, { once: true, passive: true });
  window.addEventListener('keydown', kick, { once: true });
})();

/* hook للتشخيص (مش بيأثر على الاستخدام) */
window.__tazkara = { THREE, applyMode, NIGHT, scene, camera, cam, VIEW, setView, state, renderer, paintSeats, renderChrome, renderLabels, STANDS, seatList, enterSeatView, SND, sndSetOn, crowdSeatHidden, selectStand, selectBlock, toggleSeat, renderSeatSheet };

/* ============================================================
   حياة المدينة: أعمدة نور، عربيات ماشية، تبادل، محطة، تلال
   ============================================================ */
function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(255,255,255,1)');
  rg.addColorStop(.3, 'rgba(255,235,190,.85)');
  rg.addColorStop(1, 'rgba(255,210,150,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function buildCityLife() {
  const dot = dotTexture();
  const small = isSmallScreen();

  /* أعمدة النور على الطريق الدائري والشوارع */
  const lampPts = [];
  const ringN = small ? 90 : 150;
  for (let i = 0; i < ringN; i++) {
    const a = (i / ringN) * Math.PI * 2;
    lampPts.push(Math.cos(a) * (G.RX0 + 88), 7.5, Math.sin(a) * (G.RZ0 + 80));
    lampPts.push(Math.cos(a) * (G.RX0 + 112), 7.5, Math.sin(a) * (G.RZ0 + 104));
  }
  const gridN = small ? 60 : 120;
  for (let i = 0; i < gridN; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 210 + Math.random() * 430;
    lampPts.push(Math.cos(a) * r, 6.5, Math.sin(a) * r);
  }
  const lampGeo = new THREE.BufferGeometry();
  lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(lampPts, 3));
  const lamps = new THREE.Points(lampGeo, new THREE.PointsMaterial({
    map: dot, color: 0xffd9a2, size: 6, sizeAttenuation: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, opacity: .9
  }));
  NIGHT.pts.lamps = lamps.material;
  scene.add(lamps);

  /* عربيات ماشية على الطريق الدائري */
  const nT = small ? 210 : 430;
  const pos = new Float32Array(nT * 3);
  const col = new Float32Array(nT * 3);
  const data = [];
  for (let i = 0; i < nT; i++) {
    const lane = i % 2 === 0;
    data.push({
      a: Math.random() * Math.PI * 2,
      sp: (lane ? 1 : -1) * (0.055 + Math.random() * 0.05),
      rx: G.RX0 + (lane ? 86 : 92),
      rz: G.RZ0 + (lane ? 78 : 84)
    });
    const warm = lane ? 1 : 0;
    col[i * 3] = 1;
    col[i * 3 + 1] = warm ? 0.95 : 0.35;
    col[i * 3 + 2] = warm ? 0.8 : 0.25;
  }
  const tGeo = new THREE.BufferGeometry();
  tGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  tGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const traffic = new THREE.Points(tGeo, new THREE.PointsMaterial({
    map: dot, size: 9, sizeAttenuation: true, transparent: true, vertexColors: true,
    depthWrite: false, blending: THREE.AdditiveBlending, opacity: .95
  }));
  NIGHT.pts.traffic = traffic.material;
  scene.add(traffic);
  sim.traffic = traffic;
  sim.trafficData = data;

  /* تلال وحقول داكنة على الجانب البعيد */


  /* محطة مترو/قطار بسقف مضاء */
  const station = new THREE.Group();
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(112, 1.0, 32),
    new THREE.MeshStandardMaterial({
      color: 0x3c4350, roughness: .8, metalness: .2,
      emissive: 0xffd8a0, emissiveIntensity: .12
    })
  );
  canopy.position.set(0, 9.4, 2);
  station.add(canopy);
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(113, 1.6, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: .9 }));
  fascia.position.set(0, 8.9, 18.2);
  station.add(fascia);
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(120, 1.1, 2.2),
    new THREE.MeshBasicMaterial({ color: 0xffe0a8, toneMapped: false })
  );
  strip.position.set(0, 8.2, 13);
  station.add(strip);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x1d2230, roughness: .8 });
  for (let i = -2; i <= 2; i++) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(1.4, 9, 1.4), postMat);
    post.position.set(i * 24, 4.5, 14);
    station.add(post);
  }
  station.position.set(-120, 0, -300);
  station.rotation.y = 0.12;
  scene.add(station);

  /* منحدرات التبادل (حلقات) */
  const rampMat = new THREE.MeshStandardMaterial({ color: 0x262c3c, roughness: .9, metalness: .1 });
  [[-300, -60, 34], [-268, -34, 26], [-306, -8, 22]].forEach(([x, z, r]) => {
    const ramp = new THREE.Mesh(new THREE.TorusGeometry(r, 2.4, 6, 28, Math.PI * 1.5), rampMat);
    ramp.rotation.x = -Math.PI / 2;
    ramp.position.set(x, 2.2, z);
    scene.add(ramp);
    const lights = [];
    for (let k = 0; k <= 10; k++) {
      const a = (k / 10) * Math.PI * 1.55;
      lights.push(x + Math.cos(a) * r, 5.4, z + Math.sin(a) * r);
    }
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.Float32BufferAttribute(lights, 3));
    scene.add(new THREE.Points(g2, new THREE.PointsMaterial({
      map: dot, color: 0xffcf96, size: 5.5, sizeAttenuation: true, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending
    })));
  });
}

function updateTraffic(dt) {
  if (skyMesh) skyMesh.position.copy(camera.position);
  if (!sim.traffic || !sim.trafficData.length) return;
  const arr = sim.traffic.geometry.attributes.position.array;
  for (let i = 0; i < sim.trafficData.length; i++) {
    const d = sim.trafficData[i];
    d.a += d.sp * dt;
    arr[i * 3] = Math.cos(d.a) * d.rx;
    arr[i * 3 + 1] = 1.4;
    arr[i * 3 + 2] = Math.sin(d.a) * d.rz;
  }
  sim.traffic.geometry.attributes.position.needsUpdate = true;
}

function skinTexture() {
  const W = 512, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  /* الأساس: تدرّج من أسود عند القاعدة إلى أحمر في الشريط الأوسط إلى حافة باردة أعلى */
  const grad = g.createLinearGradient(0, H, 0, 0);
  grad.addColorStop(0.00, '#07080c');
  grad.addColorStop(0.10, '#0c0a10');
  grad.addColorStop(0.26, '#4a1118');
  grad.addColorStop(0.44, '#b81f2a');
  grad.addColorStop(0.56, '#e03440');
  grad.addColorStop(0.70, '#8e1a24');
  grad.addColorStop(0.86, '#2a1a22');
  grad.addColorStop(1.00, '#171b26');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  /* أضلاع رفيعة جدًا متلاصقة: خط فاتح وخط ظل كل 4 بكسل */
  for (let x = 0; x < W; x += 4) {
    g.fillStyle = 'rgba(255,255,255,.055)';
    g.fillRect(x, 0, 1.2, H);
    g.fillStyle = 'rgba(0,0,0,.42)';
    g.fillRect(x + 2.2, 0, 1.6, H);
  }
  /* لمعة أفقية ناعمة عبر الشريط الأوسط */
  const sheen = g.createLinearGradient(0, H * 0.34, 0, H * 0.72);
  sheen.addColorStop(0, 'rgba(255,120,120,0)');
  sheen.addColorStop(0.5, 'rgba(255,180,170,.16)');
  sheen.addColorStop(1, 'rgba(255,120,120,0)');
  g.fillStyle = sheen; g.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(240, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function netTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(255,255,255,.75)';
  g.lineWidth = 1.6;
  for (let i = 0; i <= 64; i += 8) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(64, i); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildGoals() {
  const GW = 7.32, GH = 2.44, GD = 2.0;
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0xf7f9ff, roughness: .3, metalness: .15, emissive: 0xffffff, emissiveIntensity: .18
  });
  const netTex = netTexture();
  const mkNet = (w, h) => {
    const tex = netTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(Math.max(1, w / 1.1), Math.max(1, h / 1.1));
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
      map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: .85
    }));
  };
  [-1, 1].forEach((sx) => {
    const goal = new THREE.Group();
    const postGeo = new THREE.CylinderGeometry(0.085, 0.085, GH, 10);
    [-GW / 2, GW / 2].forEach((z) => {
      const post = new THREE.Mesh(postGeo, frameMat);
      post.position.set(0, GH / 2, z);
      goal.add(post);
    });
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, GW + 0.18, 10), frameMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(0, GH, 0);
    goal.add(bar);
    /* الشبكة: خلفية + جنبين + سقف */
    const back = mkNet(GW, GH);
    back.position.set(GD, GH / 2, 0);
    back.rotation.y = Math.PI / 2;
    goal.add(back);
    [-GW / 2, GW / 2].forEach((z) => {
      const side = mkNet(GD, GH);
      side.position.set(GD / 2, GH / 2, z);
      goal.add(side);
    });
    const top = mkNet(GD, GW);
    top.rotation.x = -Math.PI / 2;
    top.rotation.z = Math.PI / 2;
    top.position.set(GD / 2, GH, 0);
    goal.add(top);
    goal.position.set(sx * 52.5, 0.06, 0);
    if (sx < 0) goal.rotation.y = Math.PI;
    scene.add(goal);
  });
                                                   }
