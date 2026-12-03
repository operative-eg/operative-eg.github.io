/* =====================================================================
   Operative System — طباعة البوالص
   يُحمَّل من app.js عند أول طباعة، ويستخدم أدوات الواجهة من window.OP.
   نفس ترتيب بوليصة QP وباركودها: Code128 لرقم السيريال لوحده (زي bwip-js في موقع QP)،
   ومكتوب تحته QP + السيريال. البيانات من waybill_data (migration-026) = اللي اتبعت لـ QP بالظبط.
   المقاس: ستيكر حراري 10×15 (الافتراضي) أو A5. اللوجو: Operative (قرار المالك).
   ===================================================================== */
(() => {
'use strict';
const OP = window.OP;
if (!OP || window.OperativeWaybill) return;
const { sb, L, esc, toast, fail, modal, printHtml } = OP;

const COMPANY = 'Operative - أوبريتيف';   // اسم الحساب عند QP (زي ما بيطلع في بوليصتهم)
const COMPANY_PHONE = '01006610732';

// ---------------- Code 128 ----------------
// عرض الخطوط والمسافات لكل قيمة (0..105) + Stop (106)
const C128 = ['212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', '221312', '231212',
  '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131', '311222',
  '321122', '321221', '312212', '322112', '322211', '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113',
  '132311', '211313', '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331', '231131',
  '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224',
  '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114', '122411', '142112', '142211', '241211', '221114',
  '413111', '241112', '134111', '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141', '114131', '311141', '411131',
  '211412', '211214', '211232', '2331112'];
const START_B = 104, START_C = 105, TO_B = 100, TO_C = 99, STOP = 106;

// القيم: الأرقام الزوجية بـ Code C (زي ما bwip-js بيعمل للسيريال)، وغير كده Code B
function c128Values(text) {
  const s = String(text);
  if (/^\d+$/.test(s) && s.length >= 2) {
    const v = [START_C];
    const even = s.length - (s.length % 2);
    for (let i = 0; i < even; i += 2) v.push(+s.slice(i, i + 2));
    if (even < s.length) v.push(TO_B, s.charCodeAt(even) - 32);
    return v;
  }
  const v = [START_B];
  for (const ch of s) {
    const c = ch.charCodeAt(0);
    if (c < 32 || c > 126) throw new Error('Code128: حرف غير مدعوم في رقم التتبع');
    v.push(c - 32);
  }
  return v;
}
function c128Modules(text) {
  const v = c128Values(text);
  const check = v.reduce((a, x, i) => a + (i ? x * i : x), 0) % 103;
  const seq = [...v, check, STOP].map(x => C128[x]).join('');
  return { widths: seq.split('').map(Number), values: [...v, check] };
}
// SVG: كل module = m مم، و quiet zone عشر modules على كل ناحية
// عرض الـ module تلقائي: 0.5 مم للسيريال العادي (8 أرقام ≈ 50 مم)، وبيصغر لحد 0.25 مم لو رقم التتبع أطول
function barcodeSvg(text, m, h = 18) {
  const { widths } = c128Modules(text);
  const total = widths.reduce((a, b) => a + b, 0) + 20;
  if (!m) m = Math.max(0.25, Math.min(0.5, 50 / total));
  let x = 10, bars = '';
  widths.forEach((w, i) => { if (i % 2 === 0) bars += `<rect x="${x}" y="0" width="${w}" height="${h / m}"/>`; x += w; });
  return `<svg class="wb-bars" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${h / m}" width="${total * m}mm" height="${h}mm" preserveAspectRatio="none" shape-rendering="crispEdges" fill="#000">${bars}</svg>`;
}

// ---------------- البوليصة ----------------
const LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 632.4 71.2"><g><path fill="#000" d="M37.1 0Q54.9 0 64.6 9.1Q74.3 18.2 74.3 35.6L74.3 35.6Q74.3 53 64.6 62.1Q54.9 71.2 37.1 71.2L37.1 71.2Q19.3 71.2 9.7 62.1Q0 53.1 0 35.6L0 35.6Q0 18.1 9.7 9Q19.3 0 37.1 0L37.1 0ZM37.1 16.5Q30 16.5 26.3 20.8Q22.6 25.1 22.6 32.4L22.6 32.4L22.6 38.8Q22.6 46.1 26.3 50.4Q30 54.7 37.1 54.7L37.1 54.7Q44.2 54.7 48 50.4Q51.7 46.1 51.7 38.8L51.7 38.8L51.7 32.4Q51.7 25.1 48 20.8Q44.2 16.5 37.1 16.5L37.1 16.5ZM125.3 1.2Q131.7 1.2 136.7 4.1Q141.7 7.1 144.5 12.2Q147.3 17.4 147.3 23.8L147.3 23.8L147.3 25.1Q147.3 31.5 144.5 36.7Q141.7 41.9 136.7 44.8Q131.7 47.8 125.3 47.8L125.3 47.8L108.8 47.8L108.8 70L86.7 70L86.7 1.2L125.3 1.2ZM108.8 17.5L108.8 31.7L117.9 31.7Q121.4 31.7 123.2 29.9Q124.9 28.1 124.9 25L124.9 25L124.9 24.2Q124.9 21 123.2 19.2Q121.4 17.5 117.9 17.5L117.9 17.5L108.8 17.5ZM159.4 70L159.4 1.2L218.9 1.2L218.9 17.7L181.5 17.7L181.5 27.2L213.5 27.2L213.5 43L181.5 43L181.5 53.5L219.6 53.5L219.6 70L159.4 70ZM297.4 22.3Q297.4 28.6 294 33.7Q290.6 38.8 284.1 41.2L284.1 41.2L299.4 70L274.6 70L262.4 44.9L254.2 44.9L254.2 70L232.1 70L232.1 1.2L274.2 1.2Q281.6 1.2 286.9 4Q292.1 6.9 294.7 11.7Q297.4 16.6 297.4 22.3L297.4 22.3ZM274.9 23.2Q274.9 20.5 273.1 18.7Q271.3 16.9 268.7 16.9L268.7 16.9L254.2 16.9L254.2 29.6L268.7 29.6Q271.3 29.6 273.1 27.7Q274.9 25.9 274.9 23.2L274.9 23.2ZM379.9 70L356.5 70L353.6 60.3L329.5 60.3L326.6 70L304 70L329.1 1.2L354.8 1.2L379.9 70ZM341.4 20.4L334.1 44.9L349 44.9L341.8 20.4L341.4 20.4ZM443.9 18.8L421.4 18.8L421.4 70L399.3 70L399.3 18.8L376.7 18.8L376.7 1.2L443.9 1.2L443.9 18.8ZM477.6 70L455.5 70L455.5 1.2L477.6 1.2L477.6 70ZM572.2 70L572.2 1.2L631.7 1.2L631.7 17.7L594.3 17.7L594.3 27.2L626.3 27.2L626.3 43L594.3 43L594.3 53.5L632.4 53.5L632.4 70L572.2 70ZM488.2 1.2L511.8 1.2L521.19 32.5L499.3 32.5Z"/><path fill="#000" d="M501.38 38.35L512.6 70L538.2 70L562.5 1.2L539.9 1.2L526 47.2L525.6 47.2L522.95 38.35Z"/></g></svg>';
const serialOf = s => String(s || '').trim().replace(/^QP/i, '').replace(/\s+/g, '');
const amount = n => Number(n || 0).toFixed(2);
const val = t => `<bdi>${esc(t ?? '')}</bdi>`;

function labelHtml(w) {
  const serial = serialOf(w.serial);
  return `<div class="wb" dir="ltr">
    <div class="wb-head"><div class="wb-logo">${LOGO}</div>
      <div class="wb-bc">${barcodeSvg(serial)}<div class="wb-bct">QP${esc(serial)}</div></div></div>
    <div class="wb-meta">
      <div><span>Bill No:</span><b>${esc(serial)}</b></div>
      <div><span>Date:</span><b>${esc(w.date || '')}</b></div>
      <div><span>Company Name :</span><b>${val(COMPANY)}</b></div>
      <div><span>Company Phone :</span><b>${esc(COMPANY_PHONE)}</b></div>
    </div>
    <div class="wb-body">
    <div class="wb-row">Name : ${val(w.name)}</div>
    <div class="wb-row">Shipment content : ${val(w.contents)}</div>
    <div class="wb-row">Address : ${val(w.address)}</div>
    <div class="wb-row">Phone Number : ${val(w.phone)}</div>
    <div class="wb-row wb-notes">Notes : ${val(w.notes)}</div>
    </div>
    <div class="wb-total">Total Amount : ${amount(w.total)}</div>
  </div>`;
}

const CSS = `
@page{size:var(--wb-w) var(--wb-h);margin:0}
body.printing #printArea{padding:0 !important}
@media print{html,body.printing{background:#fff !important}}
body.wb-measure #printArea{display:block !important;position:absolute;left:-10000px;top:0}
.wb{box-sizing:border-box;width:100mm;height:149mm;padding:5mm 5mm 4mm;overflow:hidden;color:#000;background:#fff;
  font-size:3.9mm;line-height:1.45;display:flex;flex-direction:column;page-break-after:always;break-after:page}
.wb:last-child{page-break-after:auto;break-after:auto}
.wb bdi{unicode-bidi:isolate}
.wb-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:3mm;flex:none}
.wb-meta,.wb-total{flex:none}
.wb-body{flex:1 1 auto;min-height:0;overflow:hidden}
.wb-logo{width:36mm;padding-top:3mm}.wb-logo svg{width:100%;height:auto;display:block}
.wb-bc{text-align:center}.wb-bars{display:block}
.wb-bct{font-family:'IBM Plex Mono',Consolas,'Courier New',monospace;font-size:5mm;font-weight:700;letter-spacing:.6mm;line-height:1.1;margin-top:.6mm}
.wb-meta{display:grid;grid-template-columns:auto auto 1fr auto;gap:2.5mm;margin:4mm 0 3mm;font-size:3.3mm}
.wb-meta span{display:block}.wb-meta b{font-weight:600;white-space:nowrap}.wb-meta div:nth-child(3) b{white-space:normal}
.wb-row{margin-top:.72em;word-break:break-word}
.wb-notes{white-space:pre-line}
.wb-total{margin-top:1.5mm;text-align:right;font-weight:700;font-size:4.6mm}
.wb-a5 .wb{zoom:1.4}
.wb-sheet{box-sizing:border-box;display:grid;overflow:hidden;page-break-after:always;break-after:page}
.wb-sheet:last-child{page-break-after:auto;break-after:auto}
.wb-cell{box-sizing:border-box;display:flex;align-items:center;justify-content:center;overflow:hidden;min-width:0;min-height:0}
.wb-cut .wb-cell{outline:.2mm dashed #999;outline-offset:-.1mm}
.wb-sheet .wb{page-break-after:auto;break-after:auto}
`;

// ورقة A4: كام بوليصة في الورقة → اتجاه الورقة، الشبكة، وتكبير/تصغير البوليصة (100×149 مم) عشان تملا الخانة
const A4 = {
  1: { w: 210, h: 297, cols: 1, rows: 1, zoom: 1.9 },
  2: { w: 297, h: 210, cols: 2, rows: 1, zoom: 1.4 },    // عرضي: كل نص = A5
  4: { w: 210, h: 297, cols: 2, rows: 2, zoom: 0.99 },   // كل ربع ≈ 10×15
};

function printLabels(rows, size, per) {
  const a5 = size === 'a5', a4 = size === 'a4' ? A4[per] || A4[4] : null;
  const st = document.createElement('style');
  st.id = 'wbStyle';
  st.textContent = CSS.replace('var(--wb-w) var(--wb-h)', a4 ? `${a4.w}mm ${a4.h}mm` : a5 ? '148mm 210mm' : '100mm 150mm');
  document.getElementById('wbStyle')?.remove();
  document.head.appendChild(st);
  const done = () => { window.removeEventListener('afterprint', done); st.remove(); };
  window.addEventListener('afterprint', done);
  setTimeout(done, 60000);
  let html;
  if (a4) {
    const n = a4.cols * a4.rows, sheets = [];
    // نص مليمتر أقل من الورقة عشان ما تطلعش صفحة فاضية بعد كل ورقة
    const sheetCss = `width:${a4.w}mm;height:${a4.h - 0.5}mm;grid-template-columns:repeat(${a4.cols},1fr);grid-template-rows:repeat(${a4.rows},1fr)`;
    for (let i = 0; i < rows.length; i += n) {
      sheets.push(`<div class="wb-sheet" style="${sheetCss}">${rows.slice(i, i + n)
        .map(r => `<div class="wb-cell"><div style="zoom:${a4.zoom}">${labelHtml(r)}</div></div>`).join('')}</div>`);
    }
    html = `<div class="${n > 1 ? 'wb-cut' : ''}">${sheets.join('')}</div>`;
  } else html = `<div class="${a5 ? 'wb-a5' : ''}">${rows.map(labelHtml).join('')}</div>`;
  printHtml(html, fitLabels);
}
// بيانات طويلة (عنوان/ملاحظات): الخط بيصغر لحد ما الكلام يدخل، و Total Amount دايمًا ظاهر تحت
// المسافة بين السطور بالـ em فبتصغر مع الخط؛ أصغر خط 2.4 مم (≈ 7pt)
const fitBodies = root => root.querySelectorAll('.wb-body').forEach(b => {
  for (let fs = 3.9; b.scrollHeight > b.clientHeight + 1 && fs > 2.4; fs -= 0.15) b.style.fontSize = Math.max(fs - 0.15, 2.4).toFixed(2) + 'mm';
});
function fitLabels(area) {
  const wasPrinting = document.body.classList.contains('printing');
  document.body.classList.add('printing', 'wb-measure');   // #printArea ظاهر عشان القياس
  fitBodies(area);
  document.body.classList.remove('wb-measure');
  if (!wasPrinting) document.body.classList.remove('printing');
}

// ---------------- تنزيل PDF (كل بوليصة في صفحة) ----------------
// البوليصة بتتعمل صورة (نفس اللي بيتطبع بالظبط: SVG فيه الـ HTML → canvas) وتتحط في PDF بـ jsPDF.
const JSPDF_URL = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js';
let jspdfReady = null;
const loadJsPDF = () => window.jspdf ? Promise.resolve() : jspdfReady || (jspdfReady = new Promise((res, rej) => {
  const sc = document.createElement('script'); sc.src = JSPDF_URL; sc.onload = () => res();
  sc.onerror = () => { jspdfReady = null; rej(new Error(L('تعذّر تحميل مكتبة PDF، تحقق من الاتصال بالإنترنت', 'Could not load the PDF library, check your connection'))); };
  document.head.appendChild(sc);
}));

// خط IBM Plex Sans Arabic جوه الصورة: الصورة ما بتحمّلش خطوط من برّه، فبنضمّنه (عربي + لاتيني، 400/600/700)
let fontCss = null;
async function embeddedFonts() {
  if (fontCss !== null) return fontCss;
  try {
    const link = [...document.querySelectorAll('link[rel=stylesheet]')].find(l => /fonts\.googleapis\.com/.test(l.href));
    const css = link ? await (await fetch(link.href)).text() : '';
    const blocks = css.split(/(?=\/\*)/).filter(b => /^\/\*\s*(arabic|latin)\s*\*\//.test(b) && /font-weight:\s*(400|600|700)\b/.test(b));
    const out = await Promise.all(blocks.map(async b => {
      const u = (b.match(/url\(([^)]+)\)/) || [])[1]; if (!u) return '';
      const blob = await (await fetch(u.replace(/['"]/g, ''))).blob();
      const data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob); });
      return b.replace(u, `"${data}"`);
    }));
    fontCss = out.join('\n');
  } catch (e) { fontCss = ''; }   // من غير الخط المضمّن بيتكتب بخط الجهاز
  return fontCss;
}

const PX_MM = 10;                            // دقة الصورة: 10 بكسل لكل مم (≈ 254 dpi)
const MM_PX = 96 / 25.4;                     // مم → بكسل CSS
const PDF_PAGE = { '10x15': [100, 150, 1], a5: [148, 210, 1.4], a4: [210, 297, 1.9] };   // عرض، طول، تكبير البوليصة

function svgImage(xml, w, h) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error(L('تعذّر تجهيز صورة البوليصة', 'Could not render the waybill image')));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w * PX_MM}" height="${h * PX_MM}" viewBox="0 0 ${w * MM_PX} ${h * MM_PX}">` +
      `<foreignObject x="0" y="0" width="100%" height="100%">${xml}</foreignObject></svg>`);
  });
}

async function downloadPdf(rows, size, progress) {
  await loadJsPDF();
  const fonts = await embeddedFonts();
  const css = CSS.replace(/@page\{[^}]*\}/, '') + fonts +
    '.wb{font-family:"IBM Plex Sans Arabic",system-ui,"Segoe UI",Tahoma,sans-serif;margin:0;page-break-after:auto}';
  // 1) البوالص في الصفحة (برّه الشاشة) بنفس الـ CSS، والكلام الطويل بيصغر زي الطباعة بالظبط
  const st = document.createElement('style'); st.textContent = CSS.replace(/@page\{[^}]*\}/, '');
  const host = document.createElement('div'); host.dir = 'rtl';
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:100mm';
  host.innerHTML = rows.map(labelHtml).join('');
  document.head.appendChild(st); document.body.appendChild(host);
  let xmls;
  try {
    fitBodies(host);
    const ser = new XMLSerializer();
    xmls = [...host.querySelectorAll('.wb')].map(el =>
      `<div xmlns="http://www.w3.org/1999/xhtml"><style>${css}</style>${ser.serializeToString(el)}</div>`);
  } finally { host.remove(); st.remove(); }
  // 2) كل بوليصة → صورة → صفحة في الـ PDF
  const [pw, ph, zoom] = PDF_PAGE[size] || PDF_PAGE['10x15'];
  const W = 100, H = 149, iw = W * zoom, ih = H * zoom;
  const doc = new window.jspdf.jsPDF({ unit: 'mm', format: [pw, ph], orientation: 'portrait', compress: true });
  const cv = document.createElement('canvas'); cv.width = W * PX_MM; cv.height = H * PX_MM;
  const ctx = cv.getContext('2d');
  for (let i = 0; i < xmls.length; i++) {
    if (progress) progress(i + 1, xmls.length);
    const img = await svgImage(xmls[i], W, H);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    if (i) doc.addPage([pw, ph], 'portrait');
    doc.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', (pw - iw) / 2, (ph - ih) / 2, iw, ih, undefined, 'FAST');
  }
  // اسم الملف: اوبريتيف <تاريخ النهارده> العدد (<عدد البوالص>)
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }).split('-').map(Number).join('-');
  doc.save(`اوبريتيف ${day} العدد (${xmls.length}).pdf`);
}

async function fetchRows(ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await sb.rpc('waybill_data', { p_ids: ids.slice(i, i + 100) });
    if (error) throw error;
    out.push(...(data || []));
  }
  return out.sort((a, b) => a.order_no - b.order_no);
}

// نافذة الطباعة: العدد، اللي اتخطّى (من غير رقم تتبع)، والمقاس
async function print(ids) {
  ids = [...new Set(ids)];
  let rows;
  try { rows = await fetchRows(ids); } catch (e) {
    if (/waybill_data/.test(e.message || '')) return toast(L('طباعة البوالص محتاجة تحديث قاعدة البيانات (migration-026)', 'Waybill printing needs the database update (migration-026)'), 'err');
    return fail(e);
  }
  const skip = ids.length - rows.length;
  if (!rows.length) return toast(L('مفيش طلب ليه رقم تتبع من QP — البوليصة بتطلع بعد الإرسال لشركة الشحن', 'No order has a QP tracking number — the waybill is available after sending to the courier'), 'err');
  const last = localStorage.getItem('op-wb-size') || '10x15';
  const lastPer = +localStorage.getItem('op-wb-per') || 4;
  const approx = rows.filter(r => !r.exact).length;
  const m = modal({ title: L('طباعة البوالص', 'Print waybills'),
    body: `<p>${L(`هتتطبع <b>${rows.length}</b> بوليصة`, `<b>${rows.length}</b> waybill(s) will be printed`)}${skip ? `<br><span class="muted small">${L(`واتخطّى ${skip} طلب لسه ملوش رقم تتبع`, `${skip} order(s) without a tracking number skipped`)}</span>` : ''}</p>
      <label class="f"><span>${L('المقاس', 'Size')}</span><select id="wbSize">
        <option value="10x15" ${last === '10x15' ? 'selected' : ''}>${L('ستيكر حراري 10×15 سم', 'Thermal sticker 10×15 cm')}</option>
        <option value="a5" ${last === 'a5' ? 'selected' : ''}>A5</option>
        <option value="a4" ${last === 'a4' ? 'selected' : ''}>${L('ورق A4', 'A4 paper')}</option></select></label>
      <label class="f" id="wbPerF"${last === 'a4' ? '' : ' style="display:none"'}><span>${L('عدد البوالص في الورقة', 'Waybills per sheet')}</span><select id="wbPer">
        ${[1, 2, 4].map(n => `<option value="${n}" ${n === lastPer ? 'selected' : ''}>${n === 1 ? L('بوليصة واحدة (كبيرة)', '1 (large)')
          : n === 2 ? L('2 في الورقة (الورقة بالعرض)', '2 per sheet (landscape)') : L('4 في الورقة (كل واحدة 10×15 تقريبًا)', '4 per sheet (≈10×15 each)')}</option>`).join('')}
      </select></label>
      ${approx ? `<p class="hint">${L(`${approx} منهم اتبعتوا لـ QP قبل التحديث ده، فبياناتهم من الطلب نفسه بنفس الشكل اللي بيتبعت لـ QP (لو حد عدّل الطلب بعد الإرسال ممكن تختلف عن بوليصة QP).`, `${approx} of them were sent before this update, so their data comes from the order in the same format sent to QP (it may differ if the order was edited after sending).`)}</p>` : ''}`,
    footer: `<button class="btn" id="wbPdf">${L('تنزيل PDF', 'Download PDF')}</button><button class="btn primary" id="wbGo">${L('طباعة', 'Print')}</button>` });
  const sizeSel = m.el.querySelector('#wbSize');
  sizeSel.onchange = () => { m.el.querySelector('#wbPerF').style.display = sizeSel.value === 'a4' ? '' : 'none'; };
  m.el.querySelector('#wbGo').onclick = () => {
    const size = sizeSel.value, per = +m.el.querySelector('#wbPer').value;
    localStorage.setItem('op-wb-size', size);
    localStorage.setItem('op-wb-per', per);
    m.close();
    printLabels(rows, size, per);
  };
  // PDF: كل بوليصة في صفحة بمقاس الورق المختار (في A4 بوليصة واحدة كبيرة في الصفحة)
  m.el.querySelector('#wbPdf').onclick = async e => {
    const btn = e.currentTarget, t = btn.innerHTML, size = sizeSel.value;
    localStorage.setItem('op-wb-size', size);
    m.el.querySelectorAll('button').forEach(b => b.disabled = true);
    try {
      await downloadPdf(rows, size, (i, n) => { btn.textContent = L(`جارٍ التجهيز ${i} من ${n}`, `Preparing ${i} of ${n}`); });
      m.close();
    } catch (err) { fail(err); }
    finally { m.el.querySelectorAll('button').forEach(b => b.disabled = false); btn.innerHTML = t; }
  };
}

window.OperativeWaybill = { print, downloadPdf, barcodeSvg, c128Modules, labelHtml };
})();
