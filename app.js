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
// Photo textures: Poly Haven (CC0). grass_ground, concrete_floor_worn_001, lilienstein.
// Embedded as small WebP files so the static site has no extra network dependencies.
const PHOTO = {
  grass: 'data:image/webp;base64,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',
  concrete: 'data:image/webp;base64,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',
  sky: 'data:image/webp;base64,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',
};
const DAY_SUN = new THREE.Vector3(-110, 164, -400);
const sunlightOn = { value: 0 };
// Static roof projection in world space. Evaluated on the pitch and bowl only.
// It costs no shadow-map render pass, and stays put as you orbit or take a seat.
function roofSunlight(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDayRoof = sunlightOn;
    shader.vertexShader = `varying vec3 vRoofPosition;
` + shader.vertexShader.replace(
      '#include <project_vertex>', `vRoofPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
#include <project_vertex>`);
    shader.fragmentShader = `uniform float uDayRoof;
varying vec3 vRoofPosition;
` + shader.fragmentShader.replace(
      '#include <lights_fragment_end>', `#include <lights_fragment_end>
      if (uDayRoof > .5 && vRoofPosition.y < 30.0) {
        float innerY = max(0.0, 27.0 - vRoofPosition.y);
        float outerY = max(0.0, 31.7 - vRoofPosition.y);
        vec2 a = vRoofPosition.xz - innerY * vec2(.671, 2.439);
        vec2 b = vRoofPosition.xz - outerY * vec2(.671, 2.439);
        float inner = length(a / vec2(105.0, 78.7));
        float outer = length(b / vec2(122.4, 93.2));
        float roof = smoothstep(.989, 1.011, inner) * (1.0 - smoothstep(.988, 1.018, outer));
        // The outer wall blocks sunlight behind the roof along the bowl floor.
        roof = max(roof, smoothstep(.989, 1.011, inner) * smoothstep(4.0, 7.0, vRoofPosition.z) * (1.0-smoothstep(8.0, 16.0, vRoofPosition.y)));
        reflectedLight.directDiffuse *= mix(vec3(1.0), vec3(.14,.17,.23), roof);
        reflectedLight.directSpecular *= 1.0 - .85 * roof;
      }`);
  };
  material.customProgramCacheKey = () => 'roof-sunlight';
}
function loadPhotoSurfaces() {
  const loader = new THREE.TextureLoader();
  loader.load(PHOTO.grass, (detail) => {
    const tex = pitchTexture(detail.image);
    const m = NIGHT.mats.pitch, previous = m.map;
    m.map = m.emissiveMap = tex;
    previous.dispose(); detail.dispose();
    NIGHT.photos = (NIGHT.photos || 0) + 1;
  });
  loader.load(PHOTO.concrete, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = isSmallScreen() ? 1 : 4;
    tex.repeat.set(8, 6);
    const m = NIGHT.mats.bowl;
    m.map = tex;
    if (!isSmallScreen()) { m.bumpMap = tex; m.bumpScale = .045; }
    m.needsUpdate = true;
    NIGHT.photos = (NIGHT.photos || 0) + 1;
  });
  loader.load(PHOTO.sky, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    NIGHT.skyMat.day.map.dispose();
    NIGHT.skyMat.day.map = tex;
    NIGHT.photos = (NIGHT.photos || 0) + 1;
  });
}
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
function pitchTexture(photo) {
  const M = isSmallScreen() ? 10 : 16, W = 105 * M, H = 68 * M;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#629445');
  grad.addColorStop(0.5, '#548a38');
  grad.addColorStop(1, '#497c32');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  if (photo) {
    const detail = document.createElement('canvas');
    detail.width = detail.height = 176;
    const d = detail.getContext('2d');
    d.filter = 'grayscale(1) brightness(1.40)';
    d.drawImage(photo, 0, 0, 176, 176);
    g.globalCompositeOperation = 'soft-light';
    g.globalAlpha = .62;
    g.fillStyle = g.createPattern(detail, 'repeat'); g.fillRect(0, 0, W, H);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  const bands = 16;
  for (let i = 0; i < bands; i++) {
    g.fillStyle = i % 2 ? 'rgba(221,232,141,.14)' : 'rgba(12,39,21,.12)';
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
  roofSunlight(pitch.material);
  scene.add(pitch);

  /* حافة إعلانية مضيئة حول الملعب */
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x1b1b26, emissive: 0xf7d060, emissiveIntensity: .55, roughness: .6 });
  const led = ellipseRing(83.6, 60.9, 84.6, 61.7, ledMat, 0.9);
  scene.add(led);

  /* جسم المدرجات */
  const bowlMat = new THREE.MeshStandardMaterial({ color: 0x707786, emissive: 0x232b3a, emissiveIntensity: .55, roughness: .95, metalness: .03, side: THREE.DoubleSide });
  NIGHT.mats.bowl = bowlMat;
  roofSunlight(bowlMat);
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
    const aerial = state.mode === 'day' && !portrait;
    const dir = (aerial ? new THREE.Vector3(.17,.89,.43) : new THREE.Vector3(.46,.33,.82)).normalize();
    return { pos: dir.multiplyScalar(aerial ? d * .96 : d), tgt: new THREE.Vector3(0, portrait ? 6 : aerial ? 12 : 34, 0) };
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
let dolly = null;
function setView(v, instant) {
  cam.wPos.copy(v.pos);
  cam.wTgt.copy(v.tgt);
  if (instant || reduceMotion) {
    dolly = null; cam.pos.copy(v.pos); cam.tgt.copy(v.tgt);
  } else {
    const length = cam.pos.distanceTo(v.pos);
    dolly = {pos:cam.pos.clone(), tgt:cam.tgt.clone(), t:0, seconds:clamp(.52 + length * .0026,.53,1.15),
      lift:state.viewMode === 'seat' || length < 30 ? 0 : Math.min(12,length * .038)};
  }
}
function orbit(dx, dy) {
  dolly = null;
  const off = cam.wPos.clone().sub(cam.wTgt);
  const sph = new THREE.Spherical().setFromVector3(off);
  sph.theta -= dx * 0.0055;
  sph.phi = clamp(sph.phi + dy * 0.0042, 0.1, Math.PI * 0.49);
  sph.radius = clamp(sph.radius, 40, 320);
  cam.wPos.copy(cam.wTgt).add(new THREE.Vector3().setFromSpherical(sph));
}
function zoom(factor) {
  dolly = null;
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
  flashes: null, flashVel: [], flags: [], lastMinute: -1, parts: null,
  traffic: null, trafficData: []
};

/* فخذ اللاعب (لون الجلد) */
function playerSockGeo() {
  const sock = new THREE.CylinderGeometry(0.070, 0.056, 0.50, 8).translate(0, -0.49, 0);
  const boot = new THREE.BoxGeometry(0.112, 0.082, 0.245).translate(0, -0.78, 0.062);
  const geos = [sock, boot];
  const cols = [[1, 1, 1], [0.07, 0.07, 0.08]];
  const pos = [], nor = [], col = [], idx = [];
  let off = 0;
  geos.forEach((g, gi) => {
    const pa = g.attributes.position.array, na = g.attributes.normal.array, ia = g.index.array;
    for (let k = 0; k < pa.length; k += 3) {
      pos.push(pa[k], pa[k + 1], pa[k + 2]);
      nor.push(na[k], na[k + 1], na[k + 2]);
      col.push(cols[gi][0], cols[gi][1], cols[gi][2]);
    }
    for (let k = 0; k < ia.length; k++) idx.push(ia[k] + off);
    off += pa.length / 3;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo;
}

function playerThighGeo() {
  const thigh = new THREE.CylinderGeometry(0.086, 0.072, 0.26, 8).translate(0, -0.13, 0);
  const geos = [thigh];
  const cols = [[0.91, 0.71, 0.56]];
  const pos = [], nor = [], col = [], idx = [];
  let off = 0;
  geos.forEach((g, gi) => {
    const pa = g.attributes.position.array, na = g.attributes.normal.array, ia = g.index.array;
    for (let k = 0; k < pa.length; k += 3) {
      pos.push(pa[k], pa[k + 1], pa[k + 2]);
      nor.push(na[k], na[k + 1], na[k + 2]);
      col.push(cols[gi][0], cols[gi][1], cols[gi][2]);
    }
    for (let k = 0; k < ia.length; k++) idx.push(ia[k] + off);
    off += pa.length / 3;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo;
}

function buildMatch() {
  const n = 23;
  const partMat = () => new THREE.MeshStandardMaterial({ roughness: .78, metalness: .02 });
  const P = {
    torso: new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.175, 0.205, 0.56, 10).translate(0, 0.28, 0), partMat(), n),
    shorts: new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.20, 0.165, 0.24, 10).translate(0, -0.02, 0), partMat(), n),
    head: new THREE.InstancedMesh(new THREE.SphereGeometry(0.112, 10, 8).translate(0, 0.06, 0), partMat(), n),
    hair: new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.118, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)
        .translate(0, 0.085, -0.012), partMat(), n),
    sleeveL: new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.075, 0.062, 0.19, 8).translate(0, -0.095, 0), partMat(), n),
    sleeveR: new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.075, 0.062, 0.19, 8).translate(0, -0.095, 0), partMat(), n),
    armL: new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.045, 0.038, 0.44, 7).translate(0, -0.32, 0), partMat(), n),
    armR: new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.045, 0.038, 0.44, 7).translate(0, -0.32, 0), partMat(), n),
    legL: new THREE.InstancedMesh(playerThighGeo(), partMat(), n),
    legR: new THREE.InstancedMesh(playerThighGeo(), partMat(), n),
    sockL: new THREE.InstancedMesh(playerSockGeo(), partMat(), n),
    sockR: new THREE.InstancedMesh(playerSockGeo(), partMat(), n),
    shadow: new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.42, 12).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .34, depthWrite: false }), n)
  };
  Object.keys(P).forEach((k) => { P[k].frustumCulled = false; });
  P.legL.material.vertexColors = true;
  P.legR.material.vertexColors = true;
  P.sockL.material.vertexColors = true;
  P.sockR.material.vertexColors = true;
  sim.parts = P;
  sim.bodyMesh = P.torso;
  sim.headMesh = P.head;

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

  const SKIN = ['#e8b58f', '#d9a887', '#c08b60', '#8a5c3c', '#6d4426', '#f0c6a2'];
  sim.players.forEach((p, i) => {
    const kit = p.team === 2 ? { body: '#15161c', shorts: '#15161c', head: '#e8b58f' } : KITS[p.team];
    const skin = new THREE.Color(SKIN[Math.floor(hash('sk' + i) * SKIN.length) % SKIN.length]);
    p.skin = skin;
    P.torso.setColorAt(i, new THREE.Color(kit.body));
    P.shorts.setColorAt(i, new THREE.Color(kit.shorts || '#ffffff'));
    P.head.setColorAt(i, skin);
    P.sleeveL.setColorAt(i, new THREE.Color(kit.body));
    P.sleeveR.setColorAt(i, new THREE.Color(kit.body));
    P.armL.setColorAt(i, skin);
    P.armR.setColorAt(i, skin);
    P.hair.setColorAt(i, new THREE.Color().setRGB(.07, .055, .045));
    const sockCol = p.team === 0 ? new THREE.Color('#c31f2b') : (p.team === 1 ? new THREE.Color('#e9e9ee') : new THREE.Color('#15161c'));
    P.sockL.setColorAt(i, sockCol);
    P.sockR.setColorAt(i, sockCol);
    P.shadow.setColorAt(i, new THREE.Color(0x000000));
  });
  Object.keys(P).forEach((k) => { if (P[k].instanceColor) P[k].instanceColor.needsUpdate = true; });
  scene.add(P.torso, P.shorts, P.head, P.hair, P.sleeveL, P.sleeveR, P.armL, P.armR, P.legL, P.legR, P.sockL, P.sockR, P.shadow);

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
  const P = sim.parts;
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
    const moving = dist > 0.4;
    p.bob += dt * (moving ? 13.5 : 3.2);
    const yaw = Math.atan2(p.facing.x, p.facing.y);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const amp = moving ? 0.62 : 0.09;
    const sw = Math.sin(p.bob) * amp;
    const bobY = Math.abs(Math.sin(p.bob)) * (moving ? 0.035 : 0.008);
    const hip = 0.86 + bobY;
    const rot = (lx, lz) => [p.pos.x + lx * cy + lz * sy, p.pos.z - lx * sy + lz * cy];
    const lean = moving ? 0.13 : 0.02;
    /* الجسم */
    dummy.position.set(p.pos.x, hip, p.pos.z);
    dummy.rotation.set(lean, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    P.torso.setMatrixAt(i, dummy.matrix);
    P.shorts.setMatrixAt(i, dummy.matrix);
    /* الرأس والشعر */
    const hy = hip + 0.60;
    const hf = rot(0, Math.sin(lean) * 0.16);
    dummy.position.set(hf[0], hy, hf[1]);
    dummy.rotation.set(lean * .6, yaw, 0);
    dummy.updateMatrix();
    P.head.setMatrixAt(i, dummy.matrix);
    dummy.position.set(hf[0], hy + 0.005, hf[1]);
    dummy.updateMatrix();
    P.hair.setMatrixAt(i, dummy.matrix);
    /* الأذرع */
    const shY = hip + 0.50;
    const aL = rot(0.215, 0), aR = rot(-0.215, 0);
    dummy.position.set(aL[0], shY, aL[1]);
    dummy.rotation.set(sw * 1.15, yaw, 0.10);
    dummy.updateMatrix();
    P.armL.setMatrixAt(i, dummy.matrix);
    P.sleeveL.setMatrixAt(i, dummy.matrix);
    dummy.position.set(aR[0], shY, aR[1]);
    dummy.rotation.set(-sw * 1.15, yaw, -0.10);
    dummy.updateMatrix();
    P.armR.setMatrixAt(i, dummy.matrix);
    P.sleeveR.setMatrixAt(i, dummy.matrix);
    /* الأرجل */
    const lL = rot(0.105, 0), lR = rot(-0.105, 0);
    dummy.position.set(lL[0], hip - 0.02, lL[1]);
    dummy.rotation.set(-sw, yaw, 0);
    dummy.updateMatrix();
    P.legL.setMatrixAt(i, dummy.matrix);
    P.sockL.setMatrixAt(i, dummy.matrix);
    dummy.position.set(lR[0], hip - 0.02, lR[1]);
    dummy.rotation.set(sw, yaw, 0);
    dummy.updateMatrix();
    P.legR.setMatrixAt(i, dummy.matrix);
    P.sockR.setMatrixAt(i, dummy.matrix);
    /* الظل */
    dummy.position.set(p.pos.x, 0.08, p.pos.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    P.shadow.setMatrixAt(i, dummy.matrix);
  });
  Object.keys(P).forEach((k) => { P[k].instanceMatrix.needsUpdate = true; });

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
  if (dolly) {
    dolly.t = Math.min(1, dolly.t + dt / dolly.seconds);
    const t = dolly.t, ease = t*t*(3-2*t);
    cam.pos.lerpVectors(dolly.pos, cam.wPos, ease);
    cam.pos.y += Math.sin(Math.PI * t) * dolly.lift;
    cam.tgt.lerpVectors(dolly.tgt, cam.wTgt, ease);
    if (t === 1) dolly = null;
  } else {
    cam.pos.lerp(cam.wPos, k);
    cam.tgt.lerp(cam.wTgt, k);
  }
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
  sunlightOn.value = day ? 1 : 0;
  if (skyMesh && NIGHT.skyMat) skyMesh.material = day ? NIGHT.skyMat.day : NIGHT.skyMat.night;
  if (scene.fog) {
    scene.fog.color.set(day ? 0xb7c9d7 : 0x0a0a12);
    scene.fog.near = day ? 240 : 420;
    scene.fog.far = day ? 1300 : 900;
  }
  const L = NIGHT.lights;
  if (L.amb) { L.amb.color.set(day ? 0xeef3f9 : 0x6b5c6a); L.amb.intensity = day ? .48 : 1.15; }
  if (L.hemi) {
    L.hemi.color.set(day ? 0xe6f1ff : 0x9a6a5c);
    L.hemi.groundColor.set(day ? 0x8f8b7e : 0x0a0a12);
    L.hemi.intensity = day ? 1.25 : 1.05;
  }
  if (L.dir) {
    L.dir.color.set(day ? 0xfffdf6 : 0xffc79a);
    L.dir.intensity = day ? 3.8 : 2.15;
    if (day) L.dir.position.copy(DAY_SUN);
    else L.dir.position.set(-170, 95, 215);
  }
  if (L.fill) { L.fill.color.set(day ? 0x9fc0f0 : 0x8aa6e0); L.fill.intensity = day ? .32 : .7; }
  if (L.rim) { L.rim.color.set(day ? 0xfff0d8 : 0xffb178); L.rim.intensity = day ? .15 : 1.5; }
  NIGHT.flood.forEach((pl) => { pl.intensity = day ? 70 : 1100; });
  NIGHT.sprites.forEach((sp) => { sp.material.opacity = day ? .1 : .85; });
  const M = NIGHT.mats;
  if (M.lamp) M.lamp.emissiveIntensity = day ? .3 : 1.5;
  if (M.fins) M.fins.color.set(day ? 0x9aa1ad : 0x30343f);
  if (M.apron) M.apron.color.set(day ? 0xb9bdc3 : 0x14141d);
  if (M.bowl) { M.bowl.color.set(day ? 0xc3c2bd : 0x858c9b); M.bowl.emissiveIntensity = day ? .1 : .55; }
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
  if (M.pitch) M.pitch.emissiveIntensity = day ? .065 : .58;
  if (M.ground) { M.ground.emissiveIntensity = day ? .06 : .34; M.ground.color.set(day ? 0xffffff : 0x2b303c); }
  renderer.toneMappingExposure = day ? 1.09 : 1.32;
  document.body.classList.toggle('mode-day', day);
  if (state.step === 'stand' && state.viewMode === 'map' && !pointers.size) setView(VIEW.overview());
  const ic = document.getElementById('modeIcon'), tx = document.getElementById('modeText');
  if (ic) ic.textContent = day ? '\u263D' : '\u2600';
  if (tx) tx.textContent = day ? 'ليلي' : 'نهاري';
}

buildStadium();
buildSurroundings();
loadPhotoSurfaces();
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
