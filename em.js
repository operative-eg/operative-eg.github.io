/* =====================================================================
   Operative System — ربط EasyMate (MemoRice)
   يُحمَّل من app.js عند أول فتح للصفحة، ويستخدم أدوات الواجهة من window.OP.
   موظف البراند بيحط الأوردرات في EasyMate على حالة «Sent to Delivery»، وبعدين من هنا:
   «سحب الطلبات» ← مراجعة ← تأكيد العدد ← الطلبات بتتسجّل وبتتبعت لشركة الشحن أوتوماتيك (migration-029).
   الاتصال بـ EasyMate كله من قاعدة البيانات؛ الصفحة عمرها ما بتشوف رابط الموصّل.
   ===================================================================== */
(() => {
'use strict';
const OP = window.OP;
if (!OP || window.OperativeEM) return;
const { sb, S, L, $, $$, money, dtt, opt, toast, fail, modal, busy, normPhone, matchGov, govOptions, badge, printWaybills, courierText } = OP;
// البراند ما بيشوفش اسم شركة الشحن (زي باقي الواجهة)
const esc = v => OP.esc(typeof v === 'string' ? courierText(v) : v);

const E = { links: [], client: null, rows: [], pulledAt: null, pullStatus: '' };
async function rpc(name, args) {
  const { data, error } = await sb.rpc(name, args || {});
  if (error) throw error;
  return data;
}
// الموظف بيبعت العميل، وحساب البراند بيتحدد من قاعدة البيانات
const P = extra => Object.assign(S.isAdmin ? { p_client: E.client } : {}, extra || {});
const link = () => E.links.find(l => l.client_id === E.client) || {};
const clientName = id => (S.clients.find(c => c.id === id) || {}).name || '';

// ---------------- مطابقة المحافظة ----------------
// قايمة EasyMate هي نفس الـ 27 محافظة بتوعنا، بس الأوردرات اللي جاية من المتاجر ممكن يكون فيها
// المحافظة بكتابة تانية أو بالإنجليزي أو اسم مدينة. بندوّر بالترتيب: خانة المحافظة ← المدينة ← العنوان.
const GOV_WORDS = {
  'القاهرة': ['قاهره', 'cairo', 'new cairo', 'القاهره الجديده', 'التجمع', 'التجمع الخامس', 'التجمع الاول', 'التجمع الثالث', 'مدينه نصر',
    'مصر الجديده', 'المعادي', 'حلوان', 'شبرا مصر', 'المقطم', 'الشروق', 'مدينه الشروق', '15 مايو', 'عين شمس', 'المرج', 'الزيتون', 'مدينتي',
    'الرحاب', 'وسط البلد', 'العباسيه', 'الماظه', 'النزهه', 'المطريه', 'حدائق القبه', 'الزمالك', 'جاردن سيتي', 'دار السلام', 'البساتين',
    'القطاميه', 'العاصمه الاداريه', 'المنيل', 'السيده زينب', 'الزاويه الحمراء', 'الشرابيه', 'روض الفرج', 'عزبه النخل', 'التبين', 'المعصره',
    'nasr city', 'maadi', 'heliopolis', 'new capital', 'rehab', 'madinaty', 'shorouk', 'tagamoa', 'fifth settlement', 'mokattam', 'zamalek', 'helwan'],
  'الجيزة': ['جيزه', 'giza', 'guiza', 'اكتوبر', '6 اكتوبر', 'السادس من اكتوبر', 'حدائق اكتوبر', 'الشيخ زايد', 'الهرم', 'فيصل', 'الدقي',
    'المهندسين', 'العجوزه', 'امبابه', 'بولاق الدكرور', 'الوراق', 'البدرشين', 'العياط', 'اطفيح', 'الحوامديه', 'ابو النمرس', 'كرداسه', 'اوسيم',
    'الواحات البحريه', 'حدائق الاهرام', 'المنيب', 'ارض اللواء', 'october', '6th of october', '6 october', 'sheikh zayed', 'haram',
    'faisal', 'dokki', 'mohandessin', 'mohandeseen', 'agouza', 'imbaba'],
  'الإسكندرية': ['اسكندريه', 'alexandria', 'alex', 'alexandira', 'برج العرب', 'العامريه', 'سموحه', 'ميامي', 'المنتزه', 'العجمي', 'سيدي بشر',
    'محرم بك', 'العصافره', 'المندره', 'الابراهيميه', 'كليوباترا', 'سيدي جابر', 'الهانوفيل', 'البيطاش', 'المعموره', 'abu qir', 'smouha'],
  'القليوبية': ['قليوبيه', 'qalyubia', 'qaliubiya', 'qalubia', 'kalyoubia', 'kalioubia', 'el kalioubia', 'qalyoubia', 'بنها', 'شبرا الخيمه', 'قليوب',
    'العبور', 'مدينه العبور', 'الخانكه', 'القناطر الخيريه', 'طوخ', 'كفر شكر', 'شبين القناطر', 'الخصوص', 'قها', 'banha', 'benha', 'shubra el kheima', 'obour'],
  'الشرقية': ['شرقيه', 'sharqia', 'sharkia', 'sharqiya', 'الزقازيق', 'العاشر من رمضان', 'بلبيس', 'منيا القمح', 'ابو حماد', 'فاقوس', 'ههيا',
    'ابو كبير', 'ديرب نجم', 'كفر صقر', 'الصالحيه', 'مشتول السوق', 'zagazig', '10th of ramadan', '10th of ramadan city', 'belbeis'],
  'الدقهلية': ['دقهليه', 'dakahlia', 'daqahlia', 'dakahleya', 'dakahliya', 'المنصوره', 'ميت غمر', 'طلخا', 'السنبلاوين', 'دكرنس', 'بلقاس', 'اجا',
    'شربين', 'المنزله', 'منيه النصر', 'تمي الامديد', 'mansoura', 'mit ghamr', 'talkha'],
  'الغربية': ['غربيه', 'gharbia', 'gharbiya', 'gharbeya', 'طنطا', 'المحله الكبرى', 'المحله', 'كفر الزيات', 'زفتى', 'السنطه', 'سمنود', 'بسيون', 'قطور',
    'tanta', 'mahalla', 'el mahalla', 'kafr el zayat'],
  'المنوفية': ['منوفيه', 'monufia', 'menoufia', 'menofia', 'minufiya', 'monufiya', 'شبين الكوم', 'منوف', 'مدينه السادات', 'اشمون', 'قويسنا', 'بركه السبع',
    'الباجور', 'سرس الليان', 'shibin el kom', 'shebin el kom', 'menouf', 'sadat city', 'quesna'],
  'البحيرة': ['بحيره', 'beheira', 'behira', 'buhayrah', 'el beheira', 'دمنهور', 'كفر الدوار', 'ادكو', 'ابو حمص', 'ايتاي البارود', 'كوم حماده',
    'حوش عيسى', 'وادي النطرون', 'ابو المطامير', 'الدلنجات', 'شبراخيت', 'المحموديه', 'damanhour', 'kafr el dawar', 'wadi el natrun'],
  'كفر الشيخ': ['kafr el sheikh', 'kafr elsheikh', 'kafr alsheikh', 'kafrelsheikh', 'kafr el-sheikh', 'kafr el shaikh', 'دسوق', 'بيلا', 'فوه', 'مطوبس',
    'سيدي سالم', 'الحامول', 'قلين', 'بلطيم', 'الرياض كفر الشيخ', 'desouk'],
  'دمياط': ['damietta', 'damiette', 'domyat', 'دمياط الجديده', 'راس البر', 'فارسكور', 'كفر سعد', 'الزرقا', 'new damietta', 'ras el bar'],
  'بورسعيد': ['بور سعيد', 'port said', 'portsaid', 'port-said', 'بور فؤاد', 'بورفؤاد', 'port fouad'],
  'الإسماعيلية': ['اسماعيليه', 'ismailia', 'ismailiya', 'ismailiyah', 'فايد', 'القنطره', 'القنطره شرق', 'القنطره غرب', 'التل الكبير', 'ابو صوير', 'fayed'],
  'السويس': ['suez', 'el suez', 'العين السخنه', 'ain sokhna', 'el sokhna', 'السخنه'],
  'الفيوم': ['فيوم', 'fayoum', 'faiyum', 'fayum', 'el fayoum', 'طاميه', 'سنورس', 'اطسا', 'ابشواي', 'يوسف الصديق'],
  'بني سويف': ['beni suef', 'bani suif', 'beni sweif', 'beni-suef', 'bani sweif', 'benisuef', 'الواسطى', 'الفشن', 'اهناسيا', 'سمسطا', 'بني سويف الجديده'],
  'المنيا': ['منيا', 'minya', 'menya', 'el minya', 'al minya', 'minia', 'ملوي', 'مغاغه', 'بني مزار', 'سمالوط', 'مطاي', 'ابو قرقاص', 'دير مواس', 'العدوه',
    'المنيا الجديده', 'mallawi', 'samalut'],
  'أسيوط': ['اسيوط', 'assiut', 'asyut', 'assuit', 'asiut', 'assiout', 'ديروط', 'منفلوط', 'القوصيه', 'ابنوب', 'ابو تيج', 'صدفا', 'الغنايم', 'ساحل سليم',
    'اسيوط الجديده', 'dayrout', 'manfalut'],
  'سوهاج': ['sohag', 'suhag', 'sohaj', 'اخميم', 'طهطا', 'جرجا', 'البلينا', 'المراغه', 'طما', 'جهينه', 'ساقلته', 'سوهاج الجديده', 'akhmim', 'girga', 'tahta'],
  'قنا': ['qena', 'qina', 'kena', 'نجع حمادي', 'قوص', 'دشنا', 'قفط', 'ابو تشت', 'فرشوط', 'نقاده', 'nag hammadi', 'qus'],
  'الأقصر': ['اقصر', 'luxor', 'el luxor', 'اسنا', 'ارمنت', 'البياضيه', 'الطود', 'esna', 'armant'],
  'أسوان': ['اسوان', 'aswan', 'aswan city', 'كوم امبو', 'ادفو', 'دراو', 'نصر النوبه', 'ابو سمبل', 'kom ombo', 'edfu'],
  'البحر الأحمر': ['بحر احمر', 'البحر الاحمر', 'red sea', 'redsea', 'الغردقه', 'hurghada', 'سفاجا', 'safaga', 'القصير', 'quseir', 'مرسى علم', 'marsa alam',
    'راس غارب', 'ras ghareb', 'الجونه', 'el gouna', 'gouna'],
  'الوادي الجديد': ['وادي جديد', 'new valley', 'el wadi el gedid', 'الخارجه', 'الداخله', 'الفرافره', 'kharga', 'dakhla', 'farafra'],
  'مطروح': ['مرسى مطروح', 'مرسي مطروح', 'matrouh', 'matruh', 'marsa matrouh', 'marsa matruh', 'mersa matruh', 'العلمين', 'العلمين الجديده', 'الضبعه',
    'السلوم', 'سيوه', 'الساحل الشمالي', 'north coast', 'sahel', 'siwa', 'el alamein', 'alamein'],
  'شمال سيناء': ['north sinai', 'العريش', 'arish', 'el arish', 'الشيخ زويد', 'رفح', 'بئر العبد', 'بير العبد'],
  'جنوب سيناء': ['south sinai', 'شرم الشيخ', 'شرم', 'sharm', 'sharm el sheikh', 'sharm elsheikh', 'دهب', 'dahab', 'نويبع', 'nuweiba', 'طابا', 'taba',
    'الطور', 'el tor', 'سانت كاترين', 'راس سدر', 'ras sudr'],
};
// كلمة ← كلمات مطبّعة (من غير «ال» في أولها)؛ الكلمات اللي ملهاش معنى في المطابقة بتتشال من خانة المحافظة بس
const govTok = v => OP.normAr(String(v || '')).replace(/[,،\/\\|+;؛#]/g, ' ').split(' ').filter(Boolean)
  .map(w => w.length > 3 && /^(ال|وال)/.test(w) ? w.replace(/^(وال|ال)/, '') : w);
const GOV_STOP = new Set(['محافظه', 'محافظة', 'governorate', 'gov', 'governate', 'مدينه', 'city', 'مركز', 'egypt', 'eg', 'ج', 'م', 'ع']);
const GOV_EXACT = {}, GOV_SCAN = [];
Object.entries(GOV_WORDS).forEach(([g, words]) => [g, ...words].forEach(w => {
  const t = govTok(w); if (!t.length) return;
  GOV_EXACT[t.join('')] = g;
  GOV_SCAN.push({ t, g });
}));
OP.GOVS.forEach(g => { GOV_EXACT[govTok(g).join('')] = g; });
GOV_SCAN.sort((a, b) => b.t.length - a.t.length || b.t.join('').length - a.t.join('').length);
const hasSeq = (words, t) => { for (let i = 0; i + t.length <= words.length; i++) if (t.every((w, j) => words[i + j] === w)) return true; return false; };
// كل المحافظات اللي اتذكرت في النص (الأطول الأول، والكلمات اللي اتطابقت ما بتتحسبش تاني)
function govsIn(text) {
  let words = govTok(text); const found = [];
  for (const a of GOV_SCAN) {
    if (!hasSeq(words, a.t)) continue;
    if (!found.includes(a.g)) found.push(a.g);
    const s = a.t.join(' '); words = (' ' + words.join(' ') + ' ').replace(' ' + s + ' ', ' | ').trim().split(' ');
  }
  return found;
}
// ← { gov, from: 'gov' | 'city' | 'address' | null }
function emGov(gov, city, address) {
  const k = govTok(gov).filter(w => !GOV_STOP.has(w)).join('');
  if (k && GOV_EXACT[k]) return { gov: GOV_EXACT[k], from: 'gov' };
  const m = matchGov(gov || ''); if (m) return { gov: m, from: 'gov' };
  let first = null;
  for (const [v, from] of [[gov, 'gov'], [city, 'city'], [address, 'address']]) {
    const f = govsIn(v);
    if (f.length === 1) return { gov: f[0], from };
    if (f.length > 1 && !first) first = { gov: f[0], from };   // زي «أطراف القاهرة والجيزة»: نشوف المدينة والعنوان الأول
  }
  return first || { gov: null, from: null };
}

// ---------------- تحويل أوردر EasyMate لطلب ----------------
// المحتوى: اسم المنتج × الكمية (والاختيارات زي الاسم المكتوب على حبة الرز واللون)
function itemsOf(d) {
  const items = (d && d.cart_items) || [];
  const text = items.map(it => {
    const props = ((it.variant && it.variant.variation_props) || []).map(p => p && p.variation_prop).filter(Boolean);
    const q = +it.quantity || 1;
    return `${(it.product && it.product.name) || L('منتج', 'Item')}${q > 1 ? ` ×${q}` : ''}${props.length ? ` (${props.join(' - ')})` : ''}`;
  }).join(' + ');
  const pieces = items.reduce((s, it) => s + (+it.quantity || 1), 0) || 1;
  return { text, pieces };
}
function buildRow(r) {
  const d = r.data || {}, x = r.details || {};
  const it = itemsOf(x.cart_items ? x : d);
  const total = +(x.total_cost ?? d.total_cost) || 0;
  // نفس «Amount to Collect» في EasyMate: مدفوع ← 0، عربون ← الإجمالي − العربون، غير كده ← الإجمالي
  const paid = x.payment_status === 'paid';
  const deposit = x.payment_status === 'deposit' ? Math.max(+x.deposit_amount || 0, 0) : 0;
  const phone = normPhone(d.phone || x.phone || '');
  const phone2 = normPhone(x.extra_phone || '');
  const g = emGov(d.government, d.city || x.city, d.address || x.address);
  const o = {
    ext_id: r.ext_id, short: String(r.ext_id).slice(0, 8), created: d.created_at,
    customer_name: String(d.full_name || '').trim(), customer_phone: phone,
    customer_phone2: phone2 && phone2 !== phone ? phone2 : null,
    govRaw: String(d.government || '').trim(), governorate: g.gov, govFrom: g.from, city: null,
    address: String(d.address || '').replace(/\s+/g, ' ').trim(),
    items: it.text.slice(0, 500), pieces: it.pieces,
    total, deposit, paid, cod_amount: paid ? 0 : Math.max(total - deposit, 0),
    notes: String(x.notes || '').trim() || null, allow_open: true,
    hasDetails: !!r.details, order_id: r.order_id || null, order_no: r.order_no || null,
  };
  o.sel = !o.order_id;
  validate(o);
  return o;
}
function validate(o) {
  const e = [];
  if (!o.customer_name) e.push(L('الاسم ناقص', 'Name missing'));
  if (!/^0\d{9,10}$/.test(o.customer_phone)) e.push(L('رقم الهاتف غير صحيح', 'Invalid phone'));
  if (!o.address) e.push(L('العنوان ناقص', 'Address missing'));
  if (!o.governorate) e.push(o.govRaw ? L('اختر المحافظة', 'Choose governorate') : L('المحافظة ناقصة', 'Governorate missing'));
  if (!(o.cod_amount >= 0)) e.push(L('المبلغ غير صحيح', 'Invalid amount'));
  if (!o.hasDetails) e.push(L('تفاصيل الأوردر ما اتقرتش — اسحب تاني', 'Order details not loaded — pull again'));
  o.errors = e;
  if (e.length) o.sel = false;
}

// ---------------- الصفحة ----------------
async function view() {
  if (!E.links.length || S.isAdmin) {
    const { data, error } = await sb.from('em_links').select('*');
    if (error) throw error;
    E.links = data || [];
  }
  if (!E.links.length) { $('#view').innerHTML = `<div class="empty">${L('مفيش حساب مربوط بـ EasyMate.', 'No account is linked to EasyMate.')}</div>`; return; }
  if (!E.client || !E.links.some(l => l.client_id === E.client)) E.client = E.links[0].client_id;
  E.rows = [];
  const l = link();
  $('#view').innerHTML = `
    <div class="alert info">${L(`حط الأوردرات في EasyMate على حالة «${esc(l.pull_status)}»، وبعدين اضغط «سحب الطلبات». راجع الطلبات والعدد واضغط «تأكيد ونقل»: الطلبات بتتسجّل هنا${l.auto_send_qp ? ' وبتتبعت لشركة الشحن على طول، وتقدر تطبع البوالص بعدها' : ''}.`,
      `Put the orders in EasyMate on status "${esc(l.pull_status)}", then press "Pull orders". Review the orders and the count and press "Confirm & transfer": the orders are created here${l.auto_send_qp ? ' and sent to the courier right away, then you can print the waybills' : ''}.`)}</div>
    <div class="toolbar">
      ${S.isAdmin && E.links.length > 1 ? `<select id="emClient">${E.links.map(x => opt(x.client_id, clientName(x.client_id), E.client)).join('')}</select>` : ''}
      ${S.isAdmin ? `<b>${esc(clientName(E.client))}</b>` : ''}
      <button class="btn primary" id="emPull">${L('سحب الطلبات من EasyMate', 'Pull orders from EasyMate')}</button>
      <span class="muted small" id="emPullInfo">${l.last_pull_at ? L(`آخر سحب: ${dtt(l.last_pull_at)}`, `Last pull: ${dtt(l.last_pull_at)}`) : ''}</span>
    </div>
    <div id="emPullBody"></div>
    <h3 style="margin:22px 0 10px">${L('الطلبات اللي اتنقلت', 'Transferred orders')}</h3>
    <div id="emRecent"><div class="empty">${L('جارٍ التحميل...', 'Loading...')}</div></div>
    ${S.isOwner ? '<div id="emSettings" style="margin-top:22px"></div>' : ''}`;
  if ($('#emClient')) $('#emClient').onchange = e => { E.client = e.target.value; view().catch(fail); };
  $('#emPull').onclick = e => busy(e.currentTarget, pull);
  loadRecent().catch(fail);
}

async function pull() {
  const body = $('#emPullBody');
  body.innerHTML = `<div class="empty">${L('جارٍ السحب من EasyMate...', 'Pulling from EasyMate...')}</div>`;
  let res;
  try { res = await rpc('em_pull', P()); } catch (err) { body.innerHTML = ''; return fail(err); }
  E.pullStatus = res.pull_status; E.pulledAt = new Date();
  $('#emPullInfo').textContent = L(`آخر سحب: ${dtt(E.pulledAt)}`, `Last pull: ${dtt(E.pulledAt)}`);
  const list = res.orders || [];
  if (!list.length) {
    body.innerHTML = `<div class="alert">${L(`مفيش أوردرات في EasyMate على حالة «${esc(res.pull_status)}» دلوقتي.`, `No orders in EasyMate on status "${esc(res.pull_status)}" right now.`)}</div>`;
    E.rows = []; return;
  }
  // التفاصيل (الهاتف التاني والملاحظات والعربون) — 8 في المرة، للأوردرات اللي لسه ما اتنقلتش بس
  const need = list.filter(r => !r.order_id && !r.details).map(r => r.ext_id);
  let done = 0;
  const prog = () => { body.innerHTML = `<div class="empty">${L(`جارٍ قراءة تفاصيل الأوردرات... ${done}/${need.length}`, `Reading order details... ${done}/${need.length}`)}</div>`; };
  prog();
  const byId = Object.fromEntries(list.map(r => [r.ext_id, r]));
  for (let i = 0; i < need.length; i += 8) {
    try {
      const out = await rpc('em_details', P({ p_ids: need.slice(i, i + 8) }));
      (out || []).forEach(x => { if (x.details && byId[x.ext_id]) byId[x.ext_id].details = x.details; });
    } catch (err) { fail(err); }
    done = Math.min(i + 8, need.length); prog();
  }
  E.rows = list.map(buildRow);
  renderPull(res.truncated);
}

function renderPull(truncated) {
  const body = $('#emPullBody');
  const rows = E.rows, fresh = rows.filter(r => !r.order_id);
  const sel = rows.filter(r => r.sel && !r.order_id && !r.errors.length);
  const bad = fresh.filter(r => r.errors.length).length, old = rows.length - fresh.length;
  const sum = sel.reduce((s, r) => s + (+r.cod_amount || 0), 0);
  body.innerHTML = `
    ${truncated ? `<div class="alert">${L('رجع 500 أوردر — ممكن يكون فيه أكتر. انقل دول وبعدين اسحب تاني.', '500 orders returned — there may be more. Transfer these, then pull again.')}</div>` : ''}
    <div class="alert ${bad ? '' : 'ok'}">${L(`اتسحب ${rows.length} أوردر`, `${rows.length} order(s) pulled`)}${old ? L(` — منهم ${old} اتنقل قبل كده`, ` — ${old} already transferred`) : ''}${bad ? L(` — ${bad} محتاج تصحيح (باللون الأحمر)`, ` — ${bad} need fixing (in red)`) : ''}</div>
    <div class="panel"><div class="table-wrap" style="max-height:60vh;overflow:auto"><table class="t"><thead><tr>
      <th><input type="checkbox" id="emAll" ${sel.length && sel.length === fresh.filter(r => !r.errors.length).length ? 'checked' : ''}></th>
      <th>${L('أوردر EasyMate', 'EasyMate order')}</th><th>${L('المستلم', 'Recipient')}</th><th>${L('المحافظة', 'Governorate')}</th>
      <th class="hide-sm">${L('العنوان', 'Address')}</th><th class="hide-sm">${L('المحتوى', 'Contents')}</th>
      <th>${L('التحصيل', 'COD')}</th><th>${L('الحالة', 'Status')}</th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr class="${!r.order_id && r.errors.length ? 'row-err' : ''}">
        <td>${r.order_id ? '' : `<input type="checkbox" class="emSel" data-i="${i}" ${r.sel ? 'checked' : ''} ${r.errors.length ? 'disabled' : ''}>`}</td>
        <td class="small"><span class="ltr num">${esc(r.short)}</span><div class="muted">${esc(dtt(r.created))}</div></td>
        <td>${esc(r.customer_name)}<div class="small"><span class="ltr">${esc(r.customer_phone)}</span>${r.customer_phone2 ? ` · <span class="ltr">${esc(r.customer_phone2)}</span>` : ''}</div></td>
        <td>${r.order_id || (r.governorate && r.govFrom === 'gov' && !r.govFixed) ? esc(r.governorate || r.govRaw)
          : `<select class="emGov" data-i="${i}" style="min-width:120px">${govOptions(r.governorate)}</select>${r.govRaw ? `<div class="muted small">${L('في EasyMate', 'In EasyMate')}: ${esc(r.govRaw)}</div>` : ''}${
            r.governorate && !r.govFixed && r.govFrom !== 'gov' ? `<div class="muted small">${r.govFrom === 'city' ? L('اتحددت من المدينة', 'Taken from the city') : L('اتحددت من العنوان', 'Taken from the address')}</div>` : ''}`}</td>
        <td class="hide-sm small">${esc(r.address.slice(0, 80))}</td>
        <td class="hide-sm small">${esc(r.items.slice(0, 90))}${r.pieces > 1 ? ` <span class="muted">(${r.pieces})</span>` : ''}${r.notes ? `<div class="muted">${esc(r.notes.slice(0, 80))}</div>` : ''}</td>
        <td class="num">${r.order_id ? money(r.cod_amount) : `<input type="number" class="emCod" data-i="${i}" min="0" step="1" value="${r.cod_amount}" style="width:90px">`}
          <div class="muted small">${r.paid ? L('مدفوع', 'Paid') : r.deposit ? L(`عربون ${money(r.deposit)}`, `Deposit ${money(r.deposit)}`) : ''}${r.total && r.total !== r.cod_amount ? ` ${L('الإجمالي', 'Total')} ${money(r.total)}` : ''}</div></td>
        <td>${r.order_id ? `<span class="badge b-gray">${L(`اتنقل #${r.order_no}`, `Transferred #${r.order_no}`)}</span>`
          : r.errors.length ? `<span class="neg small">${esc(r.errors.join('، '))}</span>` : '<span class="pos">✓</span>'}</td></tr>`).join('')}
      </tbody></table></div></div>
    <div class="bulkbar" style="margin-top:12px"><b>${L(`المحدد: ${sel.length} طلب — التحصيل ${money(sum)} ج`, `Selected: ${sel.length} order(s) — COD ${money(sum)} EGP`)}</b>
      <span class="spacer"></span>
      <button class="btn primary" id="emGo" ${sel.length ? '' : 'disabled'}>${L(`تأكيد ونقل ${sel.length} طلب`, `Confirm & transfer ${sel.length} order(s)`)}</button></div>`;
  $$('.emSel', body).forEach(cb => cb.onchange = () => { E.rows[+cb.dataset.i].sel = cb.checked; renderPull(truncated); });
  const all = $('#emAll', body);
  if (all) all.onchange = () => { E.rows.forEach(r => { if (!r.order_id && !r.errors.length) r.sel = all.checked; }); renderPull(truncated); };
  $$('.emGov', body).forEach(s => s.onchange = () => {
    const r = E.rows[+s.dataset.i]; r.governorate = s.value || null; r.govFixed = true; validate(r); if (!r.errors.length) r.sel = true; renderPull(truncated);
  });
  $$('.emCod', body).forEach(inp => inp.onchange = () => {
    const r = E.rows[+inp.dataset.i]; const v = parseFloat(inp.value);
    r.cod_amount = isNaN(v) ? null : v; validate(r); renderPull(truncated);
  });
  $('#emGo', body).onclick = () => confirmTransfer(sel);
}

// تأكيد العدد: لازم يكتب عدد الطلبات بإيده
function confirmTransfer(sel) {
  const n = sel.length, sum = sel.reduce((s, r) => s + (+r.cod_amount || 0), 0);
  const auto = link().auto_send_qp;
  const m = modal({ title: L('تأكيد نقل الطلبات', 'Confirm transfer'), body: `
    <p style="margin-top:0">${L(`هيتنقل <b>${n}</b> طلب لـ Operative بإجمالي تحصيل <b>${money(sum)}</b> ج${auto ? '، ويتبعتوا لشركة الشحن على طول' : ''}.`,
      `<b>${n}</b> order(s) will be transferred to Operative with total COD <b>${money(sum)}</b> EGP${auto ? ', and sent to the courier right away' : ''}.`)}</p>
    <label class="f"><span>${L('اكتب عدد الطلبات للتأكيد', 'Type the number of orders to confirm')}</span>
      <input id="emN" type="number" inputmode="numeric" dir="ltr" autocomplete="off"></label>
    <div class="err small" id="emNErr" style="margin-top:6px"></div>`,
    footer: `<button class="btn primary" id="emOk">${L('تأكيد', 'Confirm')}</button><button class="btn" id="emNo">${L('رجوع', 'Back')}</button>` });
  $('#emNo', m.el).onclick = m.close;
  $('#emOk', m.el).onclick = e => {
    if (+$('#emN', m.el).value !== n) { $('#emNErr', m.el).textContent = L(`العدد مش مطابق — المحدد ${n} طلب`, `Count does not match — ${n} selected`); return; }
    busy(e.currentTarget, async () => { m.close(); await transfer(sel); });
  };
}

async function transfer(sel) {
  const res = [];
  const box = modal({ title: L('نقل الطلبات', 'Transferring orders'), wide: true, body: '<div id="emProg" class="empty"></div><div id="emRes"></div>',
    footer: `<button class="btn primary" id="emPrint" disabled>${L('طباعة البوالص', 'Print waybills')}</button><span class="spacer"></span><span class="muted small" id="emResN"></span>` });
  const prog = t => { $('#emProg', box.el).innerHTML = t; };
  for (let i = 0; i < sel.length; i += 20) {
    prog(L(`جارٍ النقل... ${i}/${sel.length}`, `Transferring... ${i}/${sel.length}`));
    const chunk = sel.slice(i, i + 20).map(r => ({ ext_id: r.ext_id, customer_name: r.customer_name, customer_phone: r.customer_phone,
      customer_phone2: r.customer_phone2, governorate: r.governorate, city: r.city, address: r.address, items: r.items,
      pieces: r.pieces, cod_amount: r.cod_amount, notes: r.notes, allow_open: r.allow_open }));
    try { res.push(...(await rpc('em_confirm', P({ p_rows: chunk })) || [])); }
    catch (err) { fail(err); break; }
  }
  const byExt = Object.fromEntries(sel.map(r => [r.ext_id, r]));
  const okIds = res.filter(x => x.ok).map(x => x.order_id);
  let st = {};
  const render = () => {
    const pending = okIds.filter(id => !st[id] || st[id].pending).length;
    prog(okIds.length && link().auto_send_qp && pending ? L(`جارٍ الإرسال لشركة الشحن... فاضل ${pending}`, `Sending to the courier... ${pending} left`) : '');
    if (!$('#emProg', box.el).innerHTML) $('#emProg', box.el).style.display = 'none';
    const serials = okIds.filter(id => st[id] && st[id].ok);
    $('#emResN', box.el).textContent = L(`اتنقل ${okIds.length} من ${sel.length}${link().auto_send_qp ? ` — خد سيريال ${serials.length}` : ''}`,
      `${okIds.length} of ${sel.length} transferred${link().auto_send_qp ? ` — ${serials.length} got a serial` : ''}`);
    $('#emPrint', box.el).disabled = !serials.length;
    $('#emRes', box.el).innerHTML = `<div class="table-wrap" style="max-height:55vh;overflow:auto"><table class="t"><thead><tr>
      <th>${L('الطلب', 'Order')}</th><th>${L('المستلم', 'Recipient')}</th><th>${L('النتيجة', 'Result')}</th></tr></thead><tbody>
      ${res.map(x => { const r = byExt[x.ext_id] || {}, s = st[x.order_id];
        return `<tr><td class="num">${x.order_no ? '#' + x.order_no : `<span class="ltr">${esc(String(x.ext_id).slice(0, 8))}</span>`}</td>
          <td>${esc(r.customer_name || '')}</td>
          <td>${!x.ok ? `<span class="neg small">${esc(x.msg || '')}</span>`
            : s && s.ok ? `<span class="pos">✓</span> <span class="ltr num">${esc(s.serial)}</span>`
            : x.qp_queued === false ? `<span class="neg small">${esc(x.qp_msg || L('ما اتبعتش لشركة الشحن', 'Not sent to the courier'))}</span>`
            : s && !s.pending ? `<span class="neg small">${esc(s.msg || L('ما اتبعتش لشركة الشحن', 'Not sent to the courier'))}</span>`
            : link().auto_send_qp ? `<span class="muted small">${L('جارٍ الإرسال...', 'Sending...')}</span>` : `<span class="pos">✓</span>`}</td></tr>`; }).join('')}
      </tbody></table></div>`;
  };
  render();
  $('#emPrint', box.el).onclick = e => busy(e.currentTarget, () => printWaybills(okIds.filter(id => st[id] && st[id].ok)));
  // نتيجة الإرسال لشركة الشحن: كل 3 ثواني لحد دقيقتين
  if (okIds.length && link().auto_send_qp) {
    for (let k = 0; k < 40; k++) {
      try { (await rpc('em_send_results', P({ p_ids: okIds })) || []).forEach(x => { st[x.id] = x; }); } catch (err) { fail(err); break; }
      render();
      if (!okIds.some(id => st[id] && st[id].pending) || !document.body.contains(box.el)) break;
      await new Promise(r => setTimeout(r, 3000));
    }
  }
  if (okIds.length) toast(L(`اتنقل ${okIds.length} طلب`, `${okIds.length} order(s) transferred`), 'ok');
  // نعلّم اللي اتنقل في الجدول ونحدّث القايمة اللي تحت
  res.filter(x => x.ok || x.dup).forEach(x => { const r = byExt[x.ext_id]; if (r) { r.order_id = x.order_id; r.order_no = x.order_no || r.order_no; r.sel = false; } });
  if ($('#emPullBody')) renderPull();
  loadRecent().catch(fail);
}

// ---------------- الطلبات اللي اتنقلت ----------------
const EM_ST = { 'out_for_delivery': L('مع المندوب', 'Out for delivery'), 'postponed': L('مؤجل', 'Postponed'), 'delivered': L('تم التسليم', 'Delivered'),
  'returned': L('مرتجع', 'Returned'), 'cancelled': L('ملغي', 'Cancelled') };
async function loadRecent() {
  const el = $('#emRecent'); if (!el) return;
  const d = await rpc('em_recent', P({ p_limit: 100 }));
  if (d.link) { const i = E.links.findIndex(x => x.client_id === E.client); if (i >= 0) E.links[i] = Object.assign({}, E.links[i], d.link); }
  const rows = d.orders || [], l = link();
  el.innerHTML = `${rows.length ? `<div class="panel"><div class="table-wrap"><table class="t"><thead><tr>
      <th>${L('الطلب', 'Order')}</th><th>${L('المستلم', 'Recipient')}</th><th>${L('اتنقل', 'Transferred')}</th><th>${L('الحالة', 'Status')}</th>
      <th>${L('رقم التتبع', 'Tracking no.')}</th><th>${L('في EasyMate', 'In EasyMate')}</th>${S.isOwner ? '<th></th>' : ''}</tr></thead><tbody>
      ${rows.map(r => `<tr><td class="num">${r.order_no ? '#' + r.order_no : `<span class="muted">${L('اتمسح', 'Deleted')}</span>`}</td>
        <td>${esc((r.data && r.data.full_name) || '')}</td>
        <td class="small">${esc(dtt(r.imported_at))}${r.imported_by_name ? `<div class="muted">${esc(r.imported_by_name)}</div>` : ''}</td>
        <td>${r.status ? badge(r.status) : ''}</td>
        <td><span class="ltr num">${esc(r.qp_tracking || '')}</span>${!r.qp_tracking && r.qp_status ? `<div class="muted small">${esc(r.qp_status)}</div>` : ''}</td>
        <td class="small">${r.pushed_status ? esc(EM_ST[r.pushed_status] || r.pushed_status) : `<span class="muted">${L('لسه', 'Not yet')}</span>`}
          ${r.push_error ? `<div class="neg">${esc(r.push_error)}</div>` : ''}</td>
        ${S.isOwner ? `<td>${r.order_id ? `<button class="btn sm ghost emPush" data-x="${esc(r.ext_id)}" title="${L('تحديث حالته في EasyMate دلوقتي', 'Update its status in EasyMate now')}">${L('تحديث في EasyMate', 'Update in EasyMate')}</button>` : ''}</td>` : ''}</tr>`).join('')}
      </tbody></table></div></div>` : `<div class="empty">${L('لسه مفيش طلبات اتنقلت.', 'No orders transferred yet.')}</div>`}
    <p class="muted small" style="margin-top:8px">${l.push_enabled
      ? L(`حالة الطلب بتتحدّث في EasyMate كل ساعة${l.last_push_at ? ` — آخر تحديث ${dtt(l.last_push_at)}${l.last_push_msg ? ` (${esc(l.last_push_msg)})` : ''}` : ''}.`,
          `Order status is updated in EasyMate every hour${l.last_push_at ? ` — last update ${dtt(l.last_push_at)}${l.last_push_msg ? ` (${esc(l.last_push_msg)})` : ''}` : ''}.`)
      : L('تحديث الحالات في EasyMate لسه مقفول.', 'Status updates to EasyMate are off for now.')}</p>`;
  $$('.emPush', el).forEach(b => b.onclick = e => busy(e.currentTarget, async () => {
    try {
      const r = await rpc('em_push_now', { p_client: E.client, p_ext_id: b.dataset.x });
      toast(r.failed ? L('فشل التحديث في EasyMate', 'Update in EasyMate failed') : r.done ? L('اتحدّث في EasyMate', 'Updated in EasyMate') : L('مفيش جديد يتحدّث', 'Nothing new to update'), r.failed ? 'err' : 'ok');
    } catch (err) { fail(err); }
    await loadRecent();
  }));
  if (S.isOwner) renderSettings(d.log || []);
}

// ---------------- إعدادات (لمدير النظام) ----------------
function renderSettings(log) {
  const el = $('#emSettings'); if (!el) return;
  const l = link();
  el.innerHTML = `<div class="panel"><div class="panel-h">${L('إعدادات الربط (لمدير النظام)', 'Link settings (admin)')}</div><div class="panel-b">
    <div class="grid g3">
      <label class="f"><span>${L('الحالة في EasyMate اللي بتتسحب', 'EasyMate status to pull')}</span><input id="emSt" dir="ltr" value="${esc(l.pull_status || '')}"></label>
      <label class="inl"><input type="checkbox" id="emAuto" ${l.auto_send_qp ? 'checked' : ''}> ${L('الإرسال لشركة الشحن مع التأكيد', 'Send to the courier on confirm')}</label>
      <label class="inl"><input type="checkbox" id="emPushOn" ${l.push_enabled ? 'checked' : ''}> ${L('تحديث الحالات في EasyMate كل ساعة', 'Update statuses in EasyMate hourly')}</label>
    </div>
    <div class="toolbar" style="margin-top:12px"><button class="btn primary" id="emSave">${L('حفظ', 'Save')}</button>
      <button class="btn" id="emPushAll">${L('تحديث كل الحالات في EasyMate دلوقتي', 'Update all statuses in EasyMate now')}</button></div>
    ${log.length ? `<div class="small" style="margin-top:8px">${log.map(g => `<div class="${g.ok ? '' : 'neg'}"><span class="muted">${esc(dtt(g.at))}</span> — ${esc(g.msg || g.kind)}${g.actor_name ? ` <span class="muted">(${esc(g.actor_name)})</span>` : ''}</div>`).join('')}</div>` : ''}
  </div></div>`;
  $('#emSave', el).onclick = e => busy(e.currentTarget, async () => {
    try {
      await rpc('em_settings_save', { p_client: E.client, p_pull_status: $('#emSt', el).value, p_push_enabled: $('#emPushOn', el).checked, p_auto_send_qp: $('#emAuto', el).checked });
      toast(L('اتحفظ', 'Saved'), 'ok'); await view();
    } catch (err) { fail(err); }
  });
  $('#emPushAll', el).onclick = e => busy(e.currentTarget, async () => {
    try {
      const r = await rpc('em_push_now', { p_client: E.client, p_ext_id: null });
      toast(L(`اتحدّث ${r.done}${r.failed ? ` — فشل ${r.failed}` : ''}`, `${r.done} updated${r.failed ? ` — ${r.failed} failed` : ''}`), r.failed ? 'err' : 'ok');
    } catch (err) { fail(err); }
    await loadRecent();
  });
}

window.OperativeEM = { view };
})();
