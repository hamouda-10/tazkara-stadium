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

const G = { RX0: 84, RZ0: 61, RX_STEP: 1.05, RZ_STEP: 0.86, RISE: 0.82, UP_RX: 14, UP_RZ: 10.4, UP_Y: 10.6 };

const STAND_DEFS = [
  { id: 'w',   name: 'المقصورة الرئيسية', sub: 'المدرج الغربي · مسقوف', price: 1200, prefix: 'غ', gate: 'A', tier: 'lower', blocks: 8, a0: 136, a1: 224, color: '#f7d060' },
  { id: 'e',   name: 'المدرج الشرقي',     sub: 'الدرجة الأولى · في الشمس', price: 700,  prefix: 'ش', gate: 'B', tier: 'lower', blocks: 8, a0: -44, a1: 44,  color: '#7fb2f7' },
  { id: 's',   name: 'المدرج الجنوبي',    sub: 'الدرجة الثانية',        price: 450,  prefix: 'ج', gate: 'D', tier: 'lower', blocks: 8, a0: 48,  a1: 132, color: '#8de0b6' },
  { id: 'n',   name: 'المدرج الشمالي',    sub: 'الدرجة الثانية',        price: 450,  prefix: 'ب', gate: 'C', tier: 'lower', blocks: 8, a0: 228, a1: 316, color: '#f2a3a3' },
  { id: 'nu',  name: 'الدرجة الثالثة شمال', sub: 'الدور العلوي · شمال',   price: 175,  prefix: 'ع.ب', gate: 'E', tier: 'upper', blocks: 8, a0: 236, a1: 308, color: '#c9a8f2' },
  { id: 'su',  name: 'الدرجة الثالثة جنوب', sub: 'الدور العلوي · جنوب',   price: 175,  prefix: 'ع.ج', gate: 'F', tier: 'upper', blocks: 8, a0: 52,  a1: 124, color: '#f2cf9a' }
];

const D2R = Math.PI / 180;

const STANDS = STAND_DEFS.map((def) => {
  const span = (def.a1 - def.a0) * D2R;
  const gap = 0.028;
  const bw = (span - gap * (def.blocks - 1)) / def.blocks;
  const blocks = [];
  for (let b = 0; b < def.blocks; b++) {
    const a0 = def.a0 * D2R + b * (bw + gap);
    const a1 = a0 + bw;
    const seats = [];
    let avail = 0;
    for (let r = 1; r <= ROWS; r++) {
      for (let s = 1; s <= SEATS_PER_ROW; s++) {
        const id = `${def.id}-${b + 1}-${r}-${s}`;
        const sold = hash(id) < 0.22;
        if (!sold) avail++;
        seats.push({ id, row: r, num: s, sold, standId: def.id, blockId: `${def.id}-${b + 1}` });
      }
    }
    blocks.push({ id: `${def.id}-${b + 1}`, idx: b, name: `${def.prefix}${toAr(b + 1)}`, a0, a1, seats, avail });
  }
  return { ...def, a0: def.a0 * D2R, a1: def.a1 * D2R, blocks, total: blocks.reduce((acc, bl) => acc + bl.avail, 0) };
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
   الواجهة (اللوحة الجانبية)
   ============================================================ */
const ui = {
  steps: $('#steps'),
  title: $('#panelTitle'),
  sub: $('#panelSub'),
  back: $('#backBtn'),
  body: $('#panelBody'),
  foot: $('#panelFoot'),
  count: $('#sumCount'),
  total: $('#sumTotal'),
  cta: $('#ctaBtn'),
  hint: $('#hint'),
  toast: $('#toast'),
  labels: $('#labels'),
  hold: $('#hold'),
  holdTime: $('#holdTime'),
  seatTip: $('#seatTip')
};

let toastTimer = 0;
function toast(msg) {
  ui.toast.textContent = msg;
  ui.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 2600);
}

function renderMatch() {
  $('#comp').textContent = MATCH.comp;
  $('#nameHome').textContent = MATCH.home.name;
  $('#nameAway').textContent = MATCH.away.name;
  $('#crestHome').textContent = MATCH.home.short;
  $('#crestAway').textContent = MATCH.away.short;
  $('#when').textContent = `${MATCH.date} · ${MATCH.time} · ${MATCH.venue}`;
}

function renderSteps() {
  const order = ['stand', 'block', 'seat', 'pay'];
  const at = order.indexOf(state.step === 'pay' ? 'pay' : state.step);
  [...ui.steps.children].forEach((li, i) => {
    li.classList.toggle('active', i === at);
    li.classList.toggle('done', i < at);
  });
}

function crumb() {
  const st = getStand(state.standId);
  const bl = st && state.blockId ? getBlock(state.standId, state.blockId) : null;
  const parts = [];
  parts.push(st ? `<b>${st.name}</b>` : 'المدرج');
  if (bl) parts.push(`<b>${bl.name}</b>`);
  return `<div class="crumb">${parts.join(' <i>›</i> ')}</div>`;
}

function renderFoot() {
  const list = selectedList();
  const show = list.length > 0;
  ui.foot.hidden = !show;
  if (!show) return;
  ui.count.textContent = `${num(list.length)} من ${num(MAX_SEATS)}`;
  ui.total.textContent = money(totalPrice());
  ui.cta.disabled = false;
  ui.cta.textContent = 'اشتري التذكرة';
}

function renderStands() {
  ui.title.textContent = 'اختار المدرج';
  ui.sub.textContent = 'أسعار المدرجات للفرد الواحد، وتقدر تحجز لحد ٤ كراسي في الحجز الواحد.';
  ui.back.hidden = true;
  const wrap = el('div', 'stands');
  STANDS.forEach((st) => {
    const b = el('button', 'stand');
    b.type = 'button';
    b.dataset.stand = st.id;
    if (state.standId === st.id) b.classList.add('on');
    b.innerHTML = `
      <span class="nm"><i class="dot" style="background:${st.color}"></i>${st.name}</span>
      <span class="sub">${st.sub} · متاح ${num(st.total)} كرسي</span>
      <span class="pr"><b>${num(st.price)}</b><span>جنيه / كرسي</span></span>`;
    b.addEventListener('click', () => selectStand(st.id));
    b.addEventListener('mouseenter', () => setHotStand(st.id));
    b.addEventListener('mouseleave', () => setHotStand(null));
    wrap.appendChild(b);
  });
  ui.body.replaceChildren(wrap);
}

function renderBlocks() {
  const st = getStand(state.standId);
  if (!st) return renderStands();
  ui.title.textContent = st.name;
  ui.sub.textContent = `اختار البلوك · ${num(st.price)} جنيه للكرسي · بوابة ${st.gate}`;
  ui.back.hidden = false;
  const wrap = el('div');
  wrap.innerHTML = crumb();
  const grid = el('div', 'blocks');
  st.blocks.forEach((bl) => {
    const b = el('button', 'block');
    b.type = 'button';
    b.dataset.block = bl.id;
    if (state.blockId === bl.id) b.classList.add('on');
    if (bl.avail === 0) b.classList.add('full');
    b.innerHTML = `<b>${bl.name}</b><span>${num(bl.avail)} متاح</span>`;
    b.disabled = bl.avail === 0;
    b.addEventListener('click', () => selectBlock(bl.id));
    b.addEventListener('mouseenter', () => setHotBlock(bl.id));
    b.addEventListener('mouseleave', () => setHotBlock(null));
    grid.appendChild(b);
  });
  wrap.appendChild(grid);

  const priceTable = el('div', 'prices');
  priceTable.innerHTML = '<h3>أسعار المدرجات</h3>';
  STANDS.forEach((s2) => {
    const row = el('div', 'prow' + (s2.id === st.id ? ' on' : ''));
    row.innerHTML = `<span class="pn"><i class="dot" style="background:${s2.color}"></i>${s2.name}</span>
      <span class="pp">${num(s2.price)} <small>جنيه</small></span>`;
    row.addEventListener('click', () => selectStand(s2.id));
    priceTable.appendChild(row);
  });
  wrap.appendChild(priceTable);
  wrap.appendChild(el('p', 'note', 'الأسعار شاملة ضريبة القيمة المضافة، ورسوم الخدمة <b>٢٠ جنيه</b> لكل تذكرة · البوابة مكتوبة على التذكرة.'));
  ui.body.replaceChildren(wrap);
}

function renderSeats() {
  const st = getStand(state.standId);
  const bl = getBlock(state.standId, state.blockId);
  if (!st || !bl) return renderBlocks();
  ui.title.textContent = `${st.name} · ${bl.name}`;
  ui.sub.textContent = 'اضغط على الكرسي في الخريطة أو على الشبكة تحت · الحد الأقصى ٤ كراسي';
  ui.back.hidden = false;

  const wrap = el('div');
  wrap.innerHTML = crumb();

  const mapWrap = el('div', 'seatmap-wrap');
  const map = el('div', 'seatmap');
  map.appendChild(el('div', 'screen-bar', 'ناحية الملعب'));
  for (let r = 1; r <= ROWS; r++) {
    const row = el('div', 'srow');
    row.appendChild(el('span', 'rn', `ص${toAr(r)}`));
    for (let s = 1; s <= SEATS_PER_ROW; s++) {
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
        b.addEventListener('click', () => { toggleSeat(seat); if (state.selected.has(seat.id)) enterSeatView(seat); });
        b.addEventListener('mouseenter', () => hoverSeat(seat.id));
        b.addEventListener('mouseleave', () => hoverSeat(null));
      }
      if (state.selected.has(seat.id)) b.classList.add('sel');
      row.appendChild(b);
    }
    map.appendChild(row);
  }
  mapWrap.appendChild(map);
  wrap.appendChild(mapWrap);

  const legend = el('div', 'seat-legend');
  legend.innerHTML = `
    <span><i style="background:#1b1b26;border:1px solid #2b2b3d"></i>متاح</span>
    <span><i style="background:#f7d060"></i>مختار</span>
    <span><i style="background:#141420;border:1px solid #1d1d29"></i>محجوز</span>`;
  wrap.appendChild(legend);

  const facts = el('div', 'facts');
  facts.innerHTML = `
    <div class="fact"><span>البوابة</span><b>${st.gate}</b></div>
    <div class="fact"><span>الصفوف</span><b>${num(ROWS)}</b></div>
    <div class="fact"><span>متاح في البلوك</span><b>${num(bl.avail)}</b></div>
    <div class="fact"><span>سعر الكرسي</span><b>${num(st.price)}</b></div>`;
  wrap.appendChild(facts);

  const list = selectedList();
  if (list.length) {
    const chips = el('div', 'chips');
    list.forEach((it) => {
      const c = el('span', 'chip', `ص${toAr(it.seat.row)} · ك${toAr(it.seat.num)}`);
      const x = el('button', '', '×');
      x.type = 'button';
      x.setAttribute('aria-label', 'إلغاء الكرسي');
      x.addEventListener('click', () => toggleSeat(it.seat));
      c.appendChild(x);
      chips.appendChild(c);
    });
    wrap.appendChild(chips);
  }
  wrap.appendChild(el('p', 'note', 'الكرسي المختار بيتلون بالذهبي في الخريطة. الحجز الواحد من بلوك واحد، وتقدر تشيل أي كرسي من الشرائح فوق.'));
  ui.body.replaceChildren(wrap);
}

function renderPanel() {
  renderSteps();
  if (state.step === 'stand') renderStands();
  else if (state.step === 'block') renderBlocks();
  else renderSeats();
  renderFoot();
}

/* ============================================================
   المشهد ثلاثي الأبعاد
   ============================================================ */
const holder = $('#canvasHolder');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.32;
holder.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x0a0a12, 420, 900);
const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 900);

const SEAT_COLORS = {
  avail: new THREE.Color('#3f4a6b'),
  dim: new THREE.Color('#232734'),
  sold: new THREE.Color('#1b1e29'),
  sel: new THREE.Color('#f7d060'),
  hover: new THREE.Color('#6b7aa6')
};

function rowRadii(stand, row) {
  const up = stand.tier === 'upper';
  return {
    rx: G.RX0 + (up ? G.UP_RX : 0) + (row - 1) * G.RX_STEP,
    rz: G.RZ0 + (up ? G.UP_RZ : 0) + (row - 1) * G.RZ_STEP,
    y: (up ? G.UP_Y : 0.9) + (row - 1) * G.RISE
  };
}

/* --- أرضية الملعب --- */
function pitchTexture() {
  const M = 16, W = 105 * M, H = 68 * M;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#2e9c57');
  grad.addColorStop(0.5, '#27894b');
  grad.addColorStop(1, '#227a44');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  const bands = 16;
  for (let i = 0; i < bands; i += 2) {
    g.fillStyle = 'rgba(255,255,255,.05)';
    g.fillRect(i * W / bands, 0, W / bands, H);
  }
  g.strokeStyle = 'rgba(255,255,255,.86)';
  g.lineWidth = 0.13 * M;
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
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function standProfile(stand) {
  const up = stand.tier === 'upper';
  const pts = [];
  if (up) {
    pts.push([9.2, 7.6, 6.6]);
    pts.push([G.UP_RX * 0.99, G.UP_RZ * 0.99, 6.6]);
    pts.push([G.UP_RX * 0.99, G.UP_RZ * 0.99, G.UP_Y - 0.2]);
  } else {
    pts.push([0, 0, 0]);
    pts.push([0, 0, 0.85]);
  }
  for (let r = 1; r <= ROWS; r++) {
    const rr = rowRadii(stand, r);
    const drx = rr.rx - G.RX0, drz = rr.rz - G.RZ0;
    const y = rr.y - 0.24;
    pts.push([drx - G.RX_STEP * 0.52, drz - G.RZ_STEP * 0.52, y]);
    pts.push([drx + G.RX_STEP * 0.52, drz + G.RZ_STEP * 0.52, y]);
    pts.push([drx + G.RX_STEP * 0.52, drz + G.RZ_STEP * 0.52, y + G.RISE]);
  }
  const last = rowRadii(stand, ROWS);
  pts.push([last.rx - G.RX0 + 1.6, last.rz - G.RZ0 + 1.4, last.y + G.RISE + 1.9]);
  return pts;
}

let seatMesh = null;
const seatList = [];   // instanceIndex -> seat
const seatIndexById = new Map();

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
  const apron = ellipseRing(G.RX0 - 6, G.RZ0 - 5, G.RX0 + 30, G.RZ0 + 26,
    new THREE.MeshStandardMaterial({ color: 0x14141d, roughness: 1 }), 0.02);
  scene.add(apron);

  /* مضمار الجري */
  const track = ellipseRing(70, 48, 82, 59.4,
    new THREE.MeshStandardMaterial({ color: 0x7a3a30, roughness: .95 }), 0.03);
  scene.add(track);

  /* الملعب */
  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(105, 68).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: pitchTexture(), roughness: .92, metalness: 0 })
  );
  pitch.position.y = 0.06;
  scene.add(pitch);

  /* حافة إعلانية مضيئة حول الملعب */
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x1b1b26, emissive: 0xf7d060, emissiveIntensity: .55, roughness: .6 });
  const led = ellipseRing(83.6, 60.9, 84.6, 61.7, ledMat, 0.9);
  scene.add(led);

  /* جسم المدرجات */
  const bowlMat = new THREE.MeshStandardMaterial({ color: 0x363a52, roughness: .92, metalness: .05, side: THREE.DoubleSide });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x2a2e3f, emissive: 0xf7d060, emissiveIntensity: .5, roughness: .6, side: THREE.DoubleSide });
  STANDS.forEach((stand) => {
    const shell = ellipseSurface(standProfile(stand), stand.a0, stand.a1, 26, bowlMat);
    scene.add(shell);
    const last = rowRadii(stand, ROWS);
    const drx = last.rx - G.RX0 + 1.6, drz = last.rz - G.RZ0 + 1.4;
    const yTop = last.y + G.RISE + 1.9;
    const edge = ellipseSurface([
      [drx - 0.2, drz - 0.2, yTop],
      [drx + 0.9, drz + 0.8, yTop]
    ], stand.a0, stand.a1, 22, edgeMat);
    scene.add(edge);
  });

  /* الكراسي */
  const total = STANDS.reduce((acc, s) => acc + s.blocks.length * ROWS * SEATS_PER_ROW, 0);
  const seatGeo = new THREE.BoxGeometry(1, 0.32, 0.74);
  const seatMat = new THREE.MeshStandardMaterial({ roughness: .72, metalness: .06 });
  seatMesh = new THREE.InstancedMesh(seatGeo, seatMat, total);
  seatMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  const dummy = new THREE.Object3D();
  let i = 0;
  STANDS.forEach((stand) => {
    stand.blocks.forEach((bl) => {
      const dA = (bl.a1 - bl.a0) / SEATS_PER_ROW;
      for (let r = 1; r <= ROWS; r++) {
        const rr = rowRadii(stand, r);
        for (let s = 1; s <= SEATS_PER_ROW; s++) {
          const seat = bl.seats[(r - 1) * SEATS_PER_ROW + (s - 1)];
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

  /* أبراج الكشافات */
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x2a2a38, roughness: .7, metalness: .5 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xffe9a8, emissiveIntensity: 1.5, roughness: .4 });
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
    const px = sx * (G.RX0 + 26), pz = sz * (G.RZ0 + 24);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 44, 8), mastMat);
    mast.position.set(px, 22, pz);
    scene.add(mast);
    const head = new THREE.Mesh(new THREE.BoxGeometry(11, 4.2, 1.2), lampMat);
    head.position.set(px, 44, pz);
    head.lookAt(0, 4, 0);
    scene.add(head);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .85 }));
    glow.scale.set(34, 34, 1);
    glow.position.set(px, 44.5, pz);
    scene.add(glow);
    if (k < 2) {
      const pl = new THREE.PointLight(0xfff0c8, 900, 420, 2);
      pl.position.set(px * 0.75, 52, pz * 0.75);
      scene.add(pl);
    }
  });

  /* إضاءة عامة */
  scene.add(new THREE.AmbientLight(0x556088, 1.5));
  const hemi = new THREE.HemisphereLight(0x40507a, 0x0b0b12, 1.35);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xfff6e2, 2.6);
  dir.position.set(60, 150, 70);
  scene.add(dir);
  const fill = new THREE.DirectionalLight(0x9dbcff, 1.1);
  fill.position.set(-90, 80, -80);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffd98a, 1.2);
  rim.position.set(-40, 30, 120);
  scene.add(rim);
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
    else col = SEAT_COLORS.avail;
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
    const dV = 232 / (2 * Math.tan(fov / 2));
    const dH = 248 / (2 * Math.tan(fov / 2) * aspect);
    const d = Math.max(dV, dH) * 1.02;
    const el = 33 * Math.PI / 180;
    return { pos: new THREE.Vector3(0, Math.sin(el) * d, Math.cos(el) * d), tgt: new THREE.Vector3(0, 2, 0) };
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
  document.body.classList.add('seatmode');
  const v = seatCamera(seat);
  setView(v);
  renderSeatHud(seat);
  renderLabels();
  ui.hint.hidden = true;
  ui.seatTip.hidden = true;
}
function exitSeatView() {
  if (state.viewMode !== 'seat') return;
  state.viewMode = 'map';
  state.focusSeatId = null;
  state.fovTarget = 42;
  document.body.classList.remove('seatmode');
  $('#seatHud').hidden = true;
  ui.hint.hidden = false;
  const stand = getStand(state.standId);
  const bl = state.blockId ? getBlock(state.standId, state.blockId) : null;
  if (stand && bl) setView(VIEW.block(stand, bl));
  else if (stand) setView(VIEW.stand(stand));
  else setView(VIEW.overview());
  renderLabels();
}
function renderSeatHud(seat) {
  const st = getStand(seat.standId);
  const bl = getBlock(seat.standId, seat.blockId);
  $('#svStand').textContent = `${st.name} · ${bl.name} · بوابة ${st.gate}`;
  $('#svSeat').textContent = `صف ${toAr(seat.row)} · كرسي ${toAr(seat.num)}`;
  $('#svPrice').textContent = money(st.price + FEE);
  const hud = $('#seatHud');
  hud.hidden = false;
  hud.dataset.seat = seat.id;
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
  labelNodes.forEach((l) => {
    v.copy(l.pos).project(camera);
    const x = (v.x * 0.5 + 0.5) * w;
    const y = (-v.y * 0.5 + 0.5) * h;
    const visible = v.z < 1 && x > -60 && x < w + 60 && y > -40 && y < h + 40;
    l.node.style.display = visible ? '' : 'none';
    if (visible) { l.node.style.left = x + 'px'; l.node.style.top = y + 'px'; }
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
  ui.hold.hidden = false;
  clearInterval(holdTimer);
  holdTimer = setInterval(tickHold, 1000);
  tickHold();
}
function stopHold() {
  state.holdEnds = 0;
  ui.hold.hidden = true;
  clearInterval(holdTimer);
}
function updateHoldLabel() {
  if (!state.holdEnds) return;
  const left = Math.max(0, state.holdEnds - Date.now());
  const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
  ui.holdTime.textContent = `${toAr(String(m).padStart(2, '0'))}:${toAr(String(s).padStart(2, '0'))}`;
}
function tickHold() {
  if (!state.holdEnds) return;
  updateHoldLabel();
  if (Date.now() >= state.holdEnds) {
    stopHold();
    state.selected.clear();
    if (state.step === 'seat') renderPanel(); else renderPanel();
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
  renderPanel();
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
  renderPanel();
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
  renderPanel();
  renderLabels();
  paintSeats();
}

function updateChips() {
  let box = $('.chips', ui.body);
  const list = selectedList();
  if (!list.length) { if (box) box.remove(); return; }
  if (!box) {
    box = el('div', 'chips');
    const note = ui.body.querySelector('.note');
    if (note && note.parentElement) note.parentElement.insertBefore(box, note);
    else ui.body.appendChild(box);
  }
  box.replaceChildren(...list.map((it) => {
    const c = el('span', 'chip', `ص${toAr(it.seat.row)} · ك${toAr(it.seat.num)}`);
    const x = el('button', '', '×');
    x.type = 'button';
    x.setAttribute('aria-label', 'إلغاء الكرسي');
    x.addEventListener('click', () => toggleSeat(it.seat));
    c.appendChild(x);
    return c;
  }));
}

function toggleSeat(seat) {
  if (!seat) return;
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
  const btn = ui.body.querySelector(`[data-seat="${seat.id}"]`);
  if (btn) btn.classList.toggle('sel', state.selected.has(seat.id));
  updateChips();
  renderFoot();
  paintSeats();
}

function resetAll() {
  state.viewMode = 'map';
  state.focusSeatId = null;
  state.fovTarget = 42;
  document.body.classList.remove('seatmode');
  $('#seatHud').hidden = true;
  ui.hint.hidden = false;
  state.step = 'stand';
  state.standId = null;
  state.blockId = null;
  state.selected.clear();
  state.hoverSeatId = null;
  stopHold();
  closeModal('checkoutModal');
  closeModal('ticketModal');
  setView(VIEW.overview());
  ui.hint.textContent = 'اسحب لتدوير الاستاد · اضغط على المدرج اللي عايزه';
  renderPanel();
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
$('#resetView').addEventListener('click', () => {
  if (state.step === 'seat') setView(VIEW.block(getStand(state.standId), getBlock(state.standId, state.blockId)));
  else if (state.step === 'block') setView(VIEW.stand(getStand(state.standId)));
  else setView(VIEW.overview());
});
$('#backBtn').addEventListener('click', goBack);
$('#resetBtn').addEventListener('click', resetAll);
ui.cta.addEventListener('click', openCheckout);
$('#svBuy').addEventListener('click', () => openCheckout());
$('#svChange').addEventListener('click', () => { exitSeatView(); });
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.viewMode === 'seat') { exitSeatView(); }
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
    if (m && m.id === 'checkoutModal') { state.step = state.blockId ? 'seat' : 'stand'; renderSteps(); }
  });
});
document.querySelectorAll('.modal').forEach((m) => {
  m.addEventListener('click', (e) => {
    if (e.target !== m) return;
    closeAnyModal(m.id);
    if (m.id === 'checkoutModal') { state.step = state.blockId ? 'seat' : 'stand'; renderSteps(); }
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
    renderSteps();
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
  renderSteps();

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
  cam.pos.lerp(cam.wPos, k);
  cam.tgt.lerp(cam.wTgt, k);
  camera.position.copy(cam.pos);
  camera.lookAt(cam.tgt);
  renderer.render(scene, camera);
  updateLabels();
  requestAnimationFrame(frame);
}

buildStadium();
paintSeats();
renderMatch();
renderPanel();
renderLabels();
onResize();
setView(VIEW.overview(), true);
requestAnimationFrame(frame);
setTimeout(() => $('#loading').classList.add('hide'), 380);

/* hook للتشخيص (مش بيأثر على الاستخدام) */
window.__tazkara = { THREE, scene, camera, cam, VIEW, setView, state, renderer, paintSeats, renderPanel, renderLabels, STANDS, seatList };
