/* =====================================================================
   Operative System — قسم متابعة الشحن
   يُحمَّل من app.js عند أول فتح للقسم، ويستخدم أدوات الواجهة من window.OP.
   الإفادات بتتسحب من QP أوتوماتيك (migration-024)، والصلاحيات والأرقام كلها في قاعدة البيانات.
   ===================================================================== */
(() => {
'use strict';
const OP = window.OP;
if (!OP || window.OperativeShip) return;
const { sb, S, L, $, $$, esc, money, dt, dtt, opt, toast, fail, modal, confirmBox, busy, fcard, isoDay, monthStart, dateInput,
  printHtml, reportHead } = OP;

// ---------------- الحالة والأدوات ----------------
const C = { me: {}, cfg: {}, staff: [], counts: {}, unsent: 0, at: 0 };
async function rpc(name, args) {
  const { data, error } = await sb.rpc(name, args || {});
  if (error) throw error;
  return data;
}
async function boot(force) {
  if (!force && C.at && Date.now() - C.at < 30000) return;
  Object.assign(C, await rpc('ship_bootstrap'), { at: Date.now() });
}

const REASON = {
  no_answer: [L('لا يرد', 'No answer'), 'red'], postponed: [L('تأجيل', 'Postponed'), 'amber'],
  phone_closed: [L('مغلق / مبيجمعش', 'Phone off'), 'red'], customer_cancels: [L('بيكنسل / بيتهرب', 'Avoiding'), 'orange'],
  unclear_address: [L('عنوان غير واضح', 'Unclear address'), 'orange'], cancelled: [L('لاغي', 'Cancelled'), 'red'],
  refused: [L('رفض الاستلام', 'Refused'), 'red'], address_change: [L('تحويل عنوان', 'Address change'), 'blue'],
  redispatched: [L('تسليمات مرة أخرى', 'Re-dispatched'), 'indigo'], coordinated: [L('تم التنسيق', 'Coordinated'), 'indigo'],
  stale: [L('طوّل مع المندوب', 'Stuck with courier'), 'gray'], manual: [L('فتح يدوي', 'Opened manually'), 'gray'],
  other: [L('أخرى', 'Other'), 'gray'], status_change: [L('تغيير حالة', 'Status change'), 'gray'],
  delivered: [L('تم التسليم', 'Delivered'), 'green'], out_for_delivery: [L('مع المندوب', 'Out for delivery'), 'blue'],
  pending: [L('قيد المراجعة', 'Pending'), 'gray'],
};
const reasonBadge = r => { const x = REASON[r] || [r || '—', 'gray']; return `<span class="badge b-${x[1]}">${esc(x[0])}</span>`; };
const SOURCE = { qp_event: L('إفادة QP', 'QP update'), stale: L('طوّل مع المندوب', 'Stuck with courier'), manual: L('يدوي', 'Manual') };
const OUTCOME = { open: [L('مفتوحة', 'Open'), 'blue'], delivered: [L('اتسلم', 'Delivered'), 'green'], returned: [L('مرتجع', 'Returned'), 'red'],
  refused: [L('رفض', 'Refused'), 'red'], cancelled: [L('اتلغى', 'Cancelled'), 'gray'] };
const outcomeBadge = o => { const x = OUTCOME[o] || [o, 'gray']; return `<span class="badge b-${x[1]}">${x[0]}</span>`; };
const QP_CODE = { 1: L('قيد المراجعة', 'Pending'), 2: L('مع المندوب', 'Out for delivery'), 3: L('تم التسليم', 'Delivered'),
  4: L('مؤجل', 'On hold'), 5: L('لم يتم التسليم', 'Undelivered') };
const DAYS = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
const hrs = h => h == null ? '—' : (+h < 1 ? `${Math.round(+h * 60)} ${L('د', 'm')}` : `${(+h).toFixed(1).replace(/\.0$/, '')} ${L('س', 'h')}`);
const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return isoDay(d); };
const dayDiff = s => { const a = new Date(isoDay() + 'T00:00:00'), b = new Date(s + 'T00:00:00'); return Math.round((b - a) / 864e5); };
const postponeText = s => {
  const n = dayDiff(s);
  if (n === 1) return 'تاجيل بكرة';
  const d = new Date(s + 'T00:00:00');
  return n > 1 && n < 7 ? `تاجيل ليوم ${DAYS[d.getDay()]}` : `تاجيل ليوم ${DAYS[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
};
const phoneLinks = p => {
  if (!p) return '<span class="muted">—</span>';
  const intl = '2' + String(p).replace(/\D/g, '').replace(/^2?0?/, '0');
  return `<span class="ltr num">${esc(p)}</span> <a class="btn sm ghost" href="tel:${esc(p)}">📞</a>
    <a class="btn sm ghost" target="_blank" rel="noopener" href="https://wa.me/${esc(intl)}">💬</a>`;
};

// التصرفات = نفس جمل جروب الواتساب
const ACTIONS = [
  { k: 'wants_eta', l: L('عايز يعرف المندوب هيروحله امتى', 'Wants to know when the courier comes'), qp: () => 'العميل عايز المندوب يكلمه يعرفه هيروحله امتي' },
  { k: 'answered_wants', l: L('رد وعايز يستلم', 'Answered — wants it'), qp: () => 'رد وعايز يستلم' },
  { k: 'not_cancelled_wants', l: L('ملغاش وعايز يستلم', 'Did not cancel — wants it'), qp: () => 'ملغاش وعايز يستلم' },
  { k: 'postpone', l: L('تأجيل لتاريخ', 'Postpone to a date'), date: true, qp: f => postponeText(f.date) },
  { k: 'deliver_at_time', l: L('عايز يستلم في ميعاد', 'Wants a specific time'), text: L('الميعاد (مثلاً: الساعة 6 / قبل 4)', 'Time (e.g. at 6 / before 4)'),
    qp: f => `عايز يستلم ${f.text}` },
  { k: 'address_change', l: L('تغيير العنوان', 'Change address'), text: L('العنوان الجديد بالتفصيل', 'New full address'), area: true,
    qp: f => `تغيير العنوان: ${f.text}` },
  { k: 'contact_whatsapp', l: L('المندوب يكلمه واتس', 'Courier to WhatsApp'), qp: () => 'المندوب يكلم العميل واتس لو مردش' },
  { k: 'return_request', l: L('استرجاع', 'Return'), ship: true,
    qp: f => `استرجاع للاوردر دا والمندوب مش هيدفعله حاجة والشحن ${f.ship === 'customer' ? 'علي العميل' : 'علينا'}` },
  { k: 'price_edit', l: L('تعديل السعر', 'Change price'), amount: true, qp: f => `تعديل السعر ل ${f.amount} بالشحن` },
  { k: 'courier_query', l: L('مع مندوب؟', 'With a courier?'), qp: () => 'مع مندوب ؟' },
  { k: 'cancel_confirmed', l: L('العميل لاغي فعلاً (قفل الحالة)', 'Customer really cancelled (close)'), danger: true,
    qp: () => 'العميل لاغي — يرجع مرتجع' },
  { k: 'other', l: L('حاجة تانية', 'Something else'), text: L('اكتب الطلب', 'Write the request'), area: true, qp: f => f.text || '' },
];
const actLabel = k => (ACTIONS.find(a => a.k === k) || { l: k }).l;
// مراجعة رفض/إلغاء: نتأكد من العميل — رفض/لغى فعلاً ولا الإفادة فيك؟
const isReview = r => r.state === 'needs_action' && ['refused', 'cancelled'].includes(r.last_reason);
const reviewActions = r => {
  const ref = r.last_reason === 'refused';
  return [
    { k: 'not_cancelled_wants', l: ref ? L('فيك — العميل مرفضش وعايز يستلم', 'Fake — customer did not refuse') : L('فيك — العميل ملغاش وعايز يستلم', 'Fake — customer did not cancel'),
      primary: true, qp: () => ref ? 'العميل مرفضش وعايز يستلم — ينزل تسليم تاني' : 'العميل ملغاش وعايز يستلم — ينزل تسليم تاني' },
    { k: 'cancel_confirmed', l: ref ? L('العميل رفض فعلاً (قفل الحالة)', 'Customer really refused (close)') : L('العميل لاغي فعلاً (قفل الحالة)', 'Customer really cancelled (close)'),
      danger: true, qp: () => '' },
    ...ACTIONS.filter(a => !['not_cancelled_wants', 'cancel_confirmed'].includes(a.k)),
  ];
};

// ---------------- الهيكل ----------------
const TABS = () => [
  ['queue', L('الطابور', 'Queue'), C.counts.needs_action],
  ['review', L('مراجعة رفض/إلغاء', 'Refused/cancelled review'), C.counts.review],
  ['chase', L('مع المندوب؟', 'Chase'), C.counts.chase],
  ['waiting', L('مستني QP', 'Waiting on QP'), C.counts.waiting_qp],
  ['closed', L('اتقفلت (7 أيام)', 'Closed (7 days)')],
  ['performance', L('الأداء', 'Performance')],
  ...(C.me.admin ? [['settings', L('الإعدادات', 'Settings')]] : []),
];
const STATE_OF = { queue: 'needs_action', review: 'review', chase: 'chase', waiting: 'waiting_qp', closed: 'closed' };

async function view() {
  OP.setTitle(L('متابعة الشحن', 'Shipping follow-up'));
  await boot(true);
  const tabs = TABS();
  let tab = (location.hash.match(/^#\/shipping\/(\w+)/) || [])[1] || 'queue';
  if (!tabs.some(t => t[0] === tab)) tab = 'queue';
  const hq = OP.hashParam && OP.hashParam('q');   // جاي من إشعار: نفلتر على السيريال
  if (hq) { LF.q = hq; LF.who = ''; LF.reason = ''; LF.link = true; }
  else if (LF.link) { LF.q = ''; LF.link = false; }   // فلتر الإشعار ما يفضلش لازق في باقي التبويبات
  $('#pageActions').innerHTML = `<button class="btn" id="shOpen">+ ${L('فتح حالة بالسيريال', 'Open by serial')}</button>
    <button class="btn primary" id="shOut">${L('نسخ رسائل QP', 'Copy QP messages')}${C.unsent ? ` <span class="pill">${C.unsent}</span>` : ''}</button>`;
  $('#shOpen').onclick = () => openManual();
  $('#shOut').onclick = () => openOutbox();
  $('#view').innerHTML = `<div class="tabs">${tabs.map(([k, l, n]) => `<a href="#/shipping/${k}" class="${k === tab ? 'active' : ''}">${l}${n ? ` <span class="num muted">(${n})</span>` : ''}</a>`).join('')}</div>
    <div id="shBody"><div class="empty">${L('جارٍ التحميل...', 'Loading...')}</div></div>`;
  if (STATE_OF[tab]) await tabList(STATE_OF[tab]);
  else await ({ performance: tabPerformance, settings: tabSettings })[tab]();
}
const body = () => $('#shBody');

// ---------------- القوائم ----------------
const LF = { who: '', reason: '', q: '' };
async function tabList(state) {
  const B = body();
  const reasons = Object.keys(REASON).filter(k => !['delivered', 'out_for_delivery', 'pending', 'status_change'].includes(k));
  B.innerHTML = `<div class="toolbar">
      ${state !== 'closed' ? `<select id="lfWho">${opt('', L('الكل', 'All'), LF.who)}${opt('free', L('غير مستلمة', 'Unclaimed'), LF.who)}${opt('mine', L('بتاعتي', 'Mine'), LF.who)}${opt('late', L('متأخرة عن المهلة', 'Past the deadline'), LF.who)}</select>` : ''}
      <select id="lfReason">${opt('', L('كل الأسباب', 'All reasons'), LF.reason)}${reasons.map(k => opt(k, REASON[k][0], LF.reason)).join('')}</select>
      <input id="lfQ" placeholder="${L('سيريال / اسم / رقم الطلب', 'Serial / name / order no.')}" value="${esc(LF.q)}" style="max-width:220px">
      <span class="spacer"></span><span class="muted small">${C.last_fetch ? L('آخر سحب من QP', 'Last QP fetch') + ': ' + dtt(C.last_fetch) : ''}</span></div>
    ${state === 'review' ? `<div class="alert small">${L('دي أوردرات QP قفلها «لم يتم التسليم» برفض الاستلام أو لاغي. كلّم العميل واتأكد: لو رفض/لغى فعلاً دوس «قفل الحالة»، ولو الإفادة فيك دوس «فيك» والسيستم يكتب لـ QP ينزّل تسليم تاني.', 'QP closed these as undelivered (refused / cancelled). Call the customer: if true, close the case; if fake, press “Fake” and QP gets a re-delivery message.')}</div>` : ''}
    <div class="panel"><div class="table-wrap" id="lfTable"><div class="empty">${L('جارٍ التحميل...', 'Loading...')}</div></div></div>`;
  let rows = [];
  const draw = () => {
    LF.who = $('#lfWho')?.value || ''; LF.reason = $('#lfReason').value; LF.q = $('#lfQ').value.trim();
    const q = LF.q.toLowerCase();
    const list = rows.filter(r => (!LF.who || (LF.who === 'free' ? !r.claimed_by : LF.who === 'mine' ? r.mine : r.late))
      && (!LF.reason || r.last_reason === LF.reason)
      && (!q || [r.serial, r.customer_name, String(r.order_no)].some(v => String(v || '').toLowerCase().includes(q))));
    $('#lfTable').innerHTML = `<table class="t ship-list"><thead><tr><th>${L('الطلب', 'Order')}</th><th>${L('العميل', 'Customer')}</th>
        <th class="hide-sm">${L('البراند', 'Brand')}</th><th>${L('آخر إفادة', 'Last update')}</th><th class="hide-sm">${L('محاولات', 'Attempts')}</th>
        <th>${state === 'closed' ? L('النتيجة', 'Outcome') : state === 'waiting_qp' ? L('مستني لحد', 'Waiting until') : L('مستنية من', 'Waiting for')}</th>
        <th>${L('المسؤول', 'Owner')}</th><th></th></tr></thead><tbody>
      ${list.map(r => `<tr class="click ${r.late ? 'ship-late' : ''}" data-id="${r.id}">
        <td><b class="ltr num">${esc(r.serial || '')}</b><div class="small muted num">#${r.order_no}</div></td>
        <td><b class="notr">${esc(r.customer_name)}</b><div class="small muted notr">${esc([r.governorate, r.city].filter(Boolean).join(' — '))}</div>
          ${r.phone ? `<div class="small ltr num">${esc(r.phone)}</div>` : ''}</td>
        <td class="hide-sm notr">${esc(r.brand || r.client_name || '')}</td>
        <td>${reasonBadge(r.last_reason)} <span class="small muted">${SOURCE[r.source] || ''}</span>
          ${r.last_delta ? `<div class="small notr ship-delta">${esc(r.last_delta)}</div>` : ''}
          ${r.promised_date ? `<div class="small">${L('موعد التأجيل', 'Postponed to')}: <b class="num">${dt(r.promised_date)}</b></div>` : ''}
          ${r.last_action ? `<div class="small muted">↩ ${esc(actLabel(r.last_action.kind))} — ${esc(r.last_action.by || '')}${r.last_action.reply ? ` · QP: ${esc(r.last_action.reply)}` : ''}</div>` : ''}</td>
        <td class="num hide-sm">${r.attempts}</td>
        <td>${state === 'closed' ? `${outcomeBadge(r.outcome)}<div class="small muted num">${dtt(r.closed_at)}</div>`
          : state === 'waiting_qp' ? `<span class="num small">${dtt(r.wait_until)}</span>`
          : `<span class="num ${r.late ? 'crm-late' : ''}">${hrs(r.age_hours)}</span><div class="small muted">${L('ساعات عمل', 'work hours')}</div>`}</td>
        <td class="notr">${r.claimed_name ? esc(r.claimed_name) : `<span class="muted">${L('—', '—')}</span>`}</td>
        <td class="w1">${state === 'closed' ? '' : !r.claimed_by ? `<button class="btn sm primary" data-claim="${r.id}">${L('استلام', 'Claim')}</button>`
          : r.mine ? `<button class="btn sm primary" data-claim="${r.id}">${L('تصرّف', 'Act')}</button>` : ''}</td></tr>`).join('')
      || `<tr><td colspan="8" class="empty">${state === 'needs_action' ? L('مفيش حالات مستنية تصرف 👌', 'Nothing waiting 👌') : state === 'review' ? L('مفيش رفض أو إلغاء مستني مراجعة 👌', 'Nothing to review 👌') : L('مفيش حالات', 'No cases')}</td></tr>`}</tbody></table>`;
    $$('tr[data-id]', B).forEach(tr => tr.onclick = () => openCase(rows.find(r => r.id === +tr.dataset.id), load));
  };
  const load = async () => {
    try { rows = await rpc('ship_list', { p_state: state }) || []; } catch (e) { return fail(e); }
    draw();
  };
  ['lfWho', 'lfReason'].forEach(id => { const el = $('#' + id); if (el) el.onchange = draw; });
  $('#lfQ').oninput = draw;
  await load();
  if (OP.liveOn) OP.liveOn(['ship_cases', 'ship_actions'], load, { area: '#lfTable', gap: 4000 });
}

// ---------------- نافذة الحالة ----------------
async function openCase(r, onDone) {
  if (!r) return;
  let contact = r.phone ? { phone: r.phone, phone2: r.phone2, address: r.address } : null;
  const canAct = r.state !== 'closed' && (!r.claimed_by || r.mine || C.me.manager);
  const review = isReview(r), acts = review ? reviewActions(r) : ACTIONS;
  if (canAct && !r.mine && !r.claimed_by && !C.me.manager) {
    try { contact = await rpc('ship_claim', { p_case: r.id }); r.claimed_by = C.me.uid; r.mine = true; r.claimed_name = C.me.name; }
    catch (e) { return fail(e); }
  }
  const m = modal({ wide: true, title: `${L('متابعة', 'Follow-up')} <span class="ltr num">${esc(r.serial || '#' + r.order_no)}</span> — <span class="notr">${esc(r.customer_name)}</span>`,
    body: `<div class="ship-case">
      <div>
        <dl class="kv small">
          <dt>${L('التليفون', 'Phone')}</dt><dd>${contact ? phoneLinks(contact.phone) + (contact.phone2 ? '<br>' + phoneLinks(contact.phone2) : '') : `<span class="muted">${L('بيظهر بعد الاستلام', 'Shown after claiming')}</span>`}</dd>
          <dt>${L('العنوان', 'Address')}</dt><dd class="notr">${esc([r.governorate, r.city].filter(Boolean).join(' — '))}${contact?.address ? '<br>' + esc(contact.address) : ''}</dd>
          <dt>${L('المحتوى', 'Contents')}</dt><dd class="notr">${esc(r.items || '')}${r.pieces > 1 ? ` (${r.pieces})` : ''}</dd>
          <dt>${L('المطلوب تحصيله', 'COD')}</dt><dd class="num">${money(r.cod_amount)}</dd>
          <dt>${L('البراند', 'Brand')}</dt><dd class="notr">${esc(r.brand || r.client_name || '')}</dd>
          <dt>${L('الحالة', 'Case')}</dt><dd>${reasonBadge(r.last_reason)} · ${L('محاولات', 'attempts')} <b class="num">${r.attempts}</b>
            ${r.claimed_name ? ` · ${L('مع', 'with')} <b class="notr">${esc(r.claimed_name)}</b>` : ''}</dd>
        </dl>
        <div class="section-title">${L('سجل QP والتصرفات', 'QP history & actions')}</div>
        <ul class="timeline ship-tl" id="scTl"><li class="muted">...</li></ul>
      </div>
      <div>${canAct ? `<div class="section-title" style="margin-top:0">${L('التصرف', 'Action')}</div>
        ${review ? `<div class="alert small">${r.last_reason === 'refused' ? L('QP كاتب إن العميل رفض الاستلام.', 'QP says the customer refused.') : L('QP كاتب إن العميل لاغي.', 'QP says the customer cancelled.')}
          ${L('كلّم العميل واتأكد قبل ما المرتجع يرجع.', 'Call the customer to confirm before the return comes back.')}</div>` : ''}
        <div class="ship-acts">${acts.map((a, i) => `<button type="button" class="btn sm ${a.danger ? 'danger' : ''} ${a.primary ? 'ship-act-main' : ''}" data-act="${i}">${a.l}</button>`).join('')}</div>
        <form id="scForm" class="ship-form" style="display:none">
          <div id="scExtra"></div>
          <label class="f"><span>${L('رسالة QP (هتتنسخ للجروب)', 'QP message (copied to the group)')}</span><textarea name="qp" rows="2"></textarea></label>
          <label class="f"><span>${L('ملاحظة داخلية (اختياري)', 'Internal note (optional)')}</span><input name="note"></label>
          <div class="ship-row"><button class="btn primary" id="scSave">${L('حفظ', 'Save')}</button></div>
        </form>` : `<div class="alert small">${r.state === 'closed' ? L('الحالة مقفولة.', 'This case is closed.') : L(`الحالة مستلمة مع ${esc(r.claimed_name || '')}.`, `Claimed by ${esc(r.claimed_name || '')}.`)}</div>`}
        ${r.claimed_by && (r.mine || C.me.manager) && r.state !== 'closed' ? `<p><button class="btn sm ghost" id="scRelease">${L('رجّعها للطابور', 'Release to queue')}</button></p>` : ''}
      </div></div>` });
  // السجل
  rpc('ship_case_detail', { p_order: r.order_id }).then(d => { const el = $('#scTl', m.el); if (el) el.innerHTML = timelineHtml(d); }).catch(() => {});
  if ($('#scRelease', m.el)) $('#scRelease', m.el).onclick = e => busy(e.currentTarget, async () => {
    try { await rpc('ship_release', { p_case: r.id }); m.close(); onDone && onDone(); } catch (er) { fail(er); } });
  if (!canAct) return;
  let cur = null;
  const form = $('#scForm', m.el);
  const preview = () => {
    if (!cur) return;
    const f = { date: $('[name=date]', form)?.value, text: $('[name=text]', form)?.value.trim(), amount: $('[name=amount]', form)?.value, ship: $('[name=ship]', form)?.value };
    $('[name=qp]', form).value = cur.qp(f);
  };
  $$('[data-act]', m.el).forEach(b => b.onclick = () => {
    cur = acts[+b.dataset.act];
    $$('[data-act]', m.el).forEach(x => x.classList.toggle('primary', x === b));
    $('#scExtra', m.el).innerHTML = (cur.date ? `<label class="f"><span>${L('التاريخ', 'Date')}</span><input type="date" name="date" value="${tomorrow()}" min="${isoDay()}"></label>` : '')
      + (cur.text ? `<label class="f"><span>${cur.text}</span>${cur.area ? '<textarea name="text" rows="2"></textarea>' : '<input name="text">'}</label>` : '')
      + (cur.amount ? `<label class="f"><span>${L('السعر الجديد (بالشحن)', 'New price (incl. shipping)')}</span><input type="number" step="0.01" name="amount" value="${esc(r.cod_amount)}"></label>` : '')
      + (cur.ship ? `<label class="f"><span>${L('الشحن على', 'Shipping paid by')}</span><select name="ship">${opt('us', L('علينا', 'Us'))}${opt('customer', L('العميل', 'Customer'))}</select></label>` : '');
    form.style.display = '';
    $$('input,select,textarea', $('#scExtra', m.el)).forEach(i => { i.oninput = preview; i.onchange = preview; });
    preview();
    const first = $('#scExtra input, #scExtra textarea', m.el); if (first) first.focus();
  });
  form.onsubmit = ev => {
    ev.preventDefault();
    if (!cur) return;
    const date = $('[name=date]', form)?.value || null, text = $('[name=text]', form)?.value.trim() || null;
    const amount = $('[name=amount]', form)?.value || null;
    if (cur.date && !date) return toast(L('اختار التاريخ', 'Pick a date'), 'err');
    if (cur.text && cur.k !== 'deliver_at_time' && !text && cur.k !== 'other') return toast(L('اكتب التفاصيل', 'Fill in the details'), 'err');
    if ((cur.k === 'other' || cur.k === 'deliver_at_time') && !text) return toast(L('اكتب التفاصيل', 'Fill in the details'), 'err');
    if (cur.amount && !(+amount >= 0)) return toast(L('اكتب السعر', 'Enter the price'), 'err');
    const go = async () => busy($('#scSave', m.el), async () => {
      try {
        await rpc('ship_action_save', { p_case: r.id, p_kind: cur.k, p_target_date: date, p_text: text || ($('[name=ship]', form)?.value ?? null),
          p_amount: amount ? +amount : null, p_note: $('[name=note]', form).value, p_qp_text: $('[name=qp]', form).value });
        toast($('[name=qp]', form).value.trim() ? L('اتسجّل — الرسالة في «نسخ رسائل QP»', 'Saved — message added to “Copy QP messages”') : L('اتسجّل', 'Saved'), 'ok');
        m.close(); C.at = 0; await boot(true); refreshOutBtn(); onDone && onDone();
      } catch (e) { fail(e); }
    });
    if (cur.k === 'cancel_confirmed') confirmBox(r.last_reason === 'refused' ? L('الحالة هتتقفل على إن العميل رفض فعلاً. متأكد؟', 'The case will close as refused. Sure?')
      : L('الحالة هتتقفل على إن العميل لاغي فعلاً. متأكد؟', 'The case will close as cancelled. Sure?'), L('قفل الحالة', 'Close case'), true).then(ok => ok && go());
    else go();
  };
}

function timelineHtml(d) {
  const items = [
    ...(d.events || []).map(e => ({ at: e.at, html: `<b>${esc(QP_CODE[e.code] || e.code)}</b> ${e.failure || e.reason === 'redispatched' ? reasonBadge(e.reason) : ''}
        ${e.delta ? `<span class="notr">${esc(e.delta)}</span>` : ''}${e.postpone ? ` <span class="small">(${dt(e.postpone)})</span>` : ''}
        <span class="ev-who bot">QP${e.user ? ' · ' + esc(e.user) : ''}</span>`, cls: e.failure ? 'ship-ev-fail' : '' })),
    ...(d.actions || []).map(a => ({ at: a.at, html: `<b>${esc(actLabel(a.kind))}</b>${a.qp_text ? ` — <span class="notr">${esc(a.qp_text)}</span>` : ''}
        <span class="ev-who">${esc(a.by || '')}</span>${a.response_hours != null ? ` <span class="small muted">${L('رد بعد', 'replied after')} ${hrs(a.response_hours)}</span>` : ''}
        ${a.sent ? ` <span class="small muted">✓ ${L('اتبعت', 'sent')}</span>` : a.qp_text ? ` <span class="small crm-late">${L('لسه ما اتبعتش', 'not sent yet')}</span>` : ''}
        ${a.reply ? `<div class="small">QP: ${esc(a.reply)}</div>` : ''}${a.note ? `<div class="small muted">${esc(a.note)}</div>` : ''}`, cls: 'ship-ev-act' })),
    ...(d.log || []).filter(l => ['auto_release', 'release', 'close', 'chase'].includes(l.kind)).map(l => ({ at: l.at, cls: 'muted',
      html: `<span class="small">${{ auto_release: L('فك استلام تلقائي', 'Auto-released'), release: L('رجعت للطابور', 'Released'),
        close: L('اتقفلت', 'Closed'), chase: L('عدّى الميعاد — مع مندوب؟', 'Deadline passed — chase') }[l.kind]}${l.kind === 'close' ? ' — ' + outcomeBadge(l.note) : ''}
        ${l.by ? ' · ' + esc(l.by) : ''}</span>` })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at));
  return items.map(x => `<li class="ev ${x.cls}"><div class="ev-h">${x.html} <span class="muted num small">${dtt(x.at)}</span></div></li>`).join('')
    || `<li class="muted">${L('لسه مفيش سجل من QP', 'No QP history yet')}</li>`;
}

// ---------------- فتح يدوي ----------------
function openManual() {
  const m = modal({ title: L('فتح حالة متابعة', 'Open a follow-up case'),
    body: `<form id="mnF" class="grid"><label class="f"><span>${L('سيريال QP أو رقم الطلب', 'QP serial or order no.')}</span><input name="ref" class="ltr" required></label>
      <label class="f"><span>${L('السبب', 'Reason')}</span><input name="note" placeholder="${L('تعديل سعر / استرجاع / مرتجع ماوصلش / شحنة غلط …', 'Price change / return / missing return / wrong shipment …')}"></label></form>`,
    footer: `<button class="btn primary" id="mnGo">${L('فتح', 'Open')}</button>` });
  const go = () => busy($('#mnGo', m.el), async () => {
    const ref = $('[name=ref]', m.el).value.trim(); if (!ref) return;
    try {
      const r = await rpc('ship_case_open_manual', { p_ref: ref, p_note: $('[name=note]', m.el).value });
      m.close(); toast(r.existing ? L('فيه حالة مفتوحة للطلب ده بالفعل', 'This order already has an open case') : L('اتفتحت واستلمتها', 'Opened and claimed'), 'ok');
      location.hash = '#/shipping/queue'; C.at = 0; view();
    } catch (e) { fail(e); }
  });
  $('#mnGo', m.el).onclick = go;
  $('#mnF', m.el).onsubmit = ev => { ev.preventDefault(); go(); };
}

// ---------------- رسائل QP ----------------
function refreshOutBtn() {
  const b = $('#shOut'); if (!b) return;
  b.innerHTML = `${L('نسخ رسائل QP', 'Copy QP messages')}${C.unsent ? ` <span class="pill">${C.unsent}</span>` : ''}`;
}
async function openOutbox() {
  let all = false, rows = [];
  const m = modal({ wide: true, title: L('رسائل QP اللي لسه ما اتبعتتش', 'QP messages not sent yet'),
    body: `${C.me.manager ? `<label class="chk"><input type="checkbox" id="obAll"> ${L('رسائل كل الموظفين', 'All staff messages')}</label>` : ''}
      <p class="hint">${L('انسخ الرسائل والصقها في جروب QP على الواتساب، وبعدين دوس «اتبعتت».', 'Copy, paste into the QP WhatsApp group, then press “Sent”.')}</p>
      <textarea id="obTxt" rows="12" readonly class="ship-out"></textarea>`,
    footer: `<button class="btn primary" id="obCopy">${L('نسخ', 'Copy')}</button><button class="btn" id="obSent">${L('اتبعتت', 'Sent')}</button><span class="spacer"></span><span class="muted small" id="obN"></span>` });
  const load = async () => {
    try { rows = await rpc('ship_outbox', { p_all: all }) || []; } catch (e) { return fail(e); }
    $('#obTxt', m.el).value = rows.map(r => r.line).join('\n');
    $('#obN', m.el).textContent = L(`${rows.length} رسالة`, `${rows.length} messages`);
  };
  if ($('#obAll', m.el)) $('#obAll', m.el).onchange = e => { all = e.target.checked; load(); };
  $('#obCopy', m.el).onclick = async () => {
    const t = $('#obTxt', m.el).value; if (!t) return;
    try { await navigator.clipboard.writeText(t); toast(L('اتنسخت', 'Copied'), 'ok'); }
    catch (e) { $('#obTxt', m.el).select(); document.execCommand('copy'); toast(L('اتنسخت', 'Copied'), 'ok'); }
  };
  $('#obSent', m.el).onclick = e => busy(e.currentTarget, async () => {
    if (!rows.length) return;
    try { await rpc('ship_mark_sent', { p_ids: rows.map(r => r.id) }); toast(L('تمام', 'Done'), 'ok'); m.close(); await boot(true); refreshOutBtn(); }
    catch (er) { fail(er); }
  });
  await load();
}

// ---------------- الأداء ----------------
const PF = { from: null, to: null };
const rate = (a, b) => b > 0 ? Math.round(a * 100 / b) + '%' : '—';
async function tabPerformance() {
  const B = body();
  PF.from = PF.from || monthStart(); PF.to = PF.to || isoDay();
  B.innerHTML = `<div class="toolbar">${dateInput('pfFrom', PF.from, L('من', 'From'))}${dateInput('pfTo', PF.to, L('إلى', 'To'))}
      <span class="spacer"></span><button class="btn" id="pfPrint">${L('طباعة', 'Print')}</button></div>
    <div id="pfBody"><div class="empty">${L('جارٍ التحميل...', 'Loading...')}</div></div>`;
  const load = async () => {
    PF.from = $('#pfFrom').value || monthStart(); PF.to = $('#pfTo').value || isoDay();
    let rows, ov;
    try { [rows, ov] = await Promise.all([rpc('ship_performance', { p_from: PF.from, p_to: PF.to }), rpc('ship_overview', { p_from: PF.from, p_to: PF.to })]); }
    catch (e) { return fail(e); }
    rows = rows || [];
    const cl = ov.closed || [];
    const sumC = (f) => cl.filter(f).reduce((a, x) => a + +x.n, 0);
    const tDel = sumC(x => x.touched && x.outcome === 'delivered'), tAll = sumC(x => x.touched);
    const uDel = sumC(x => !x.touched && x.outcome === 'delivered'), uAll = sumC(x => !x.touched);
    const reasons = Object.entries(ov.reasons || {}).sort((a, b) => b[1] - a[1]);
    const maxR = Math.max(1, ...reasons.map(x => x[1]));
    const daily = ov.daily || [];
    const maxD = Math.max(1, ...daily.map(d => Math.max(d.failures, d.actions, d.delivered)));
    const opened = ov.opened || {};
    $('#pfBody').innerHTML = `<div id="pfPrintable">
      <div class="cards">
        ${fcard(L('إفادات فشل من QP', 'QP failure updates'), ov.failures, 'red', L(`على ${ov.failure_orders} أوردر`, `on ${ov.failure_orders} orders`))}
        ${fcard(L('حالات جديدة', 'New cases'), Object.values(opened).reduce((a, b) => a + +b, 0), 'indigo',
          Object.entries(opened).map(([k, n]) => `${SOURCE[k] || k}: ${n}`).join(' · '))}
        ${fcard(L('اتسلم بعد المتابعة', 'Delivered after follow-up'), rate(tDel, tAll), 'green', L(`${tDel} من ${tAll} حالة اتقفلت`, `${tDel} of ${tAll} closed cases`))}
        ${fcard(L('اتسلم من غير متابعة', 'Delivered without follow-up'), rate(uDel, uAll), '', L(`${uDel} من ${uAll} حالة محدش لمسها`, `${uDel} of ${uAll} untouched cases`))}
        ${fcard(L('مفتوحة دلوقتي', 'Open now'), ov.open_now.total, 'primary',
          `${L('محتاجة تصرف', 'Need action')}: ${ov.open_now.needs_action} · ${L('مراجعة', 'Review')}: ${ov.open_now.review ?? 0} · ${L('مع مندوب؟', 'Chase')}: ${ov.open_now.chase} · ${L('مستني QP', 'Waiting')}: ${ov.open_now.waiting_qp}`)}
        ${fcard(L('رفض/إلغاء طلع فيك واتسلم', 'Fake refusal/cancel delivered'), ov.recovered ?? 0, 'green', L('موظف اتصرف وQP سلّمه بعدها', 'Staff acted, then QP delivered'))}
        ${fcard(L('متأخرة عن المهلة', 'Past the deadline'), ov.open_now.late, ov.open_now.late ? 'red' : '', L(`محدش لمسها: ${ov.open_now.untouched}`, `Untouched: ${ov.open_now.untouched}`))}
      </div>
      <div class="section-title">${L('أداء الموظفين', 'Staff performance')}</div>
      <div class="panel"><div class="table-wrap"><table class="t"><thead><tr>
        <th>${L('الموظف', 'Staff')}</th><th>${L('حالات اشتغل عليها', 'Cases worked')}</th><th>${L('تصرفات', 'Actions')}</th>
        <th title="${L('متوسط ساعات العمل من ساعة ما الحالة بقت محتاجة تصرف لحد ما اتصرف', 'Average work hours from needing action to acting')}">${L('متوسط الرد', 'Avg reply')}</th>
        <th class="hide-sm">${L('الوسيط', 'Median')}</th><th title="${L('ردود بعد المهلة', 'Replies after the deadline')}">${L('متأخر', 'Late')}</th>
        <th title="${L('تصرفات جه بعدها من QP خلال يومين: نزل تسليمات / خرج مع المندوب / اتسلم', 'Actions followed within 2 days by QP re-dispatching, sending out or delivering')}">${L('QP نفّذ', 'QP acted')}</th>
        <th title="${L('اتسلم وهو آخر واحد اتصرف قبل التسليم', 'Delivered with this person as the last actor')}">${L('اتسلم (محسوب له)', 'Delivered (credited)')}</th>
        <th title="${L('أوردرات كانت رفض أو لاغي عند QP، واتصرف فيها، وQP سلّمها بعدها', 'Refused/cancelled at QP, acted on, then delivered')}">${L('رفض/إلغاء طلع فيك', 'Fake refusal/cancel')}</th>
        <th title="${L('من الحالات اللي اشتغل عليها واتقفلت: كام اتسلم', 'Of closed cases they worked on: how many delivered')}">${L('نسبة التسليم', 'Delivery rate')}</th>
        <th class="hide-sm">${L('رجع / رفض / اتلغى', 'Returned / refused / cancelled')}</th><th>${L('مستلم دلوقتي', 'Holding now')}</th>
        <th class="hide-sm">${L('فك تلقائي', 'Auto-released')}</th><th class="hide-sm">${L('مش مبعوت', 'Not sent')}</th></tr></thead>
        <tbody>${rows.map(r => `<tr><td><b class="notr">${esc(r.name)}</b></td><td class="num">${r.cases_worked}</td><td class="num">${r.actions}</td>
          <td class="num">${hrs(r.avg_response)}</td><td class="num hide-sm">${hrs(r.median_response)}</td>
          <td class="num ${r.late ? 'crm-late' : ''}">${r.late}<span class="small muted"> / ${r.responses}</span></td>
          <td class="num">${r.qp_exec} <span class="small muted">(${rate(r.qp_exec, r.actions)})</span></td>
          <td class="num"><b>${r.delivered_credited}</b></td><td class="num">${r.recovered ?? 0}</td>
          <td class="num">${rate(r.delivered_worked, r.closed_worked)}<div class="small muted">${r.delivered_worked} / ${r.closed_worked}</div></td>
          <td class="num hide-sm">${r.failed_worked}</td><td class="num">${r.open_claimed}</td>
          <td class="num hide-sm ${r.auto_released ? 'crm-late' : ''}">${r.auto_released}</td><td class="num hide-sm ${r.unsent ? 'crm-late' : ''}">${r.unsent}</td></tr>`).join('')
          || `<tr><td colspan="14" class="empty">${L('مفيش تصرفات في الفترة دي.', 'No actions in this period.')}</td></tr>`}</tbody></table></div></div>
      <div class="crm-two">
        <div><div class="section-title">${L('أسباب الإفادات', 'Update reasons')}</div>
          <div class="panel"><div class="panel-b">${reasons.map(([k, n]) => `<div class="crm-hbar"><span class="lbl">${REASON[k] ? REASON[k][0] : esc(k)}</span>
            <div class="bar"><i class="lost" style="width:${Math.round(n * 100 / maxR)}%"></i></div><span class="num small"><b>${n}</b></span></div>`).join('')
            || `<p class="muted small" style="margin:0">${L('مفيش إفادات في الفترة.', 'No updates in this period.')}</p>`}</div></div></div>
        <div><div class="section-title">${L('يوم بيوم', 'Day by day')}</div>
          <div class="panel"><div class="table-wrap"><table class="t"><thead><tr><th>${L('اليوم', 'Day')}</th><th>${L('إفادات', 'Updates')}</th><th>${L('تصرفات', 'Actions')}</th><th>${L('اتسلم', 'Delivered')}</th></tr></thead>
            <tbody>${daily.filter(d => d.failures || d.actions || d.delivered).reverse().map(d => `<tr><td class="num">${dt(d.d)}</td>
              <td><div class="ship-db"><i class="f" style="width:${d.failures * 100 / maxD}%"></i></div><span class="num small">${d.failures}</span></td>
              <td><div class="ship-db"><i class="a" style="width:${d.actions * 100 / maxD}%"></i></div><span class="num small">${d.actions}</span></td>
              <td><div class="ship-db"><i class="d" style="width:${d.delivered * 100 / maxD}%"></i></div><span class="num small">${d.delivered}</span></td></tr>`).join('')
              || `<tr><td colspan="4" class="empty">—</td></tr>`}</tbody></table></div></div></div>
      </div></div>`;
  };
  ['pfFrom', 'pfTo'].forEach(id => $('#' + id).onchange = load);
  $('#pfPrint').onclick = () => { const el = $('#pfPrintable'); if (!el) return;
    printHtml(reportHead(L('تقرير متابعة الشحن', 'Shipping follow-up report'), `<span class="num ltr">${PF.from} → ${PF.to}</span>`) + el.innerHTML); };
  await load();
}

// ---------------- الإعدادات (مدير النظام) ----------------
async function tabSettings() {
  const B = body(); const c = C.cfg || {};
  const days = [[6, 'السبت'], [7, 'الأحد'], [1, 'الاتنين'], [2, 'التلات'], [3, 'الأربع'], [4, 'الخميس'], [5, 'الجمعة']];
  B.innerHTML = `<div class="panel"><div class="panel-b"><form id="stF" class="grid g3">
      <label class="f"><span>${L('بداية يوم العمل', 'Workday start')}</span><input type="time" name="work_start" value="${esc(String(c.work_start || '10:00').slice(0, 5))}"></label>
      <label class="f"><span>${L('نهاية يوم العمل', 'Workday end')}</span><input type="time" name="work_end" value="${esc(String(c.work_end || '18:00').slice(0, 5))}"></label>
      <div class="span-all"><span class="hint">${L('أيام العمل', 'Work days')}</span><div class="ship-row">${days.map(([n, l]) => `<label class="chk"><input type="checkbox" name="wd" value="${n}" ${(c.work_days || []).includes(n) ? 'checked' : ''}> ${l}</label>`).join('')}</div></div>
      <label class="f"><span>${L('مهلة أول رد (ساعات عمل)', 'First-reply deadline (work hours)')}</span><input type="number" step="0.5" name="sla_hours" value="${esc(c.sla_hours)}"></label>
      <label class="f"><span>${L('مع المندوب من غير جديد → حالة (ساعات عمل)', 'Stuck with courier → case (work hours)')}</span><input type="number" step="0.5" name="stale_hours" value="${esc(c.stale_hours)}"></label>
      <label class="f"><span>${L('استلام من غير تصرف → يرجع للطابور (ساعات عمل)', 'Claim without action → released (work hours)')}</span><input type="number" step="0.5" name="release_hours" value="${esc(c.release_hours)}"></label>
      <label class="f"><span>${L('انتظار QP بعد التصرف (ساعات عمل)', 'Wait for QP after acting (work hours)')}</span><input type="number" step="0.5" name="wait_hours" value="${esc(c.wait_hours)}"></label>
      <label class="f"><span>${L('قفل «لم يتم التسليم» بعد (أيام)', 'Close “undelivered” after (days)')}</span><input type="number" name="close_undelivered_days" value="${esc(c.close_undelivered_days)}"></label>
      <div class="span-all row"><button class="btn primary" id="stSave">${L('حفظ', 'Save')}</button></div></form></div></div>
    <div class="section-title">${L('السحب من QP', 'Fetching from QP')}</div>
    <div class="panel"><div class="panel-b"><p class="small">${L('في الطابور مستني سحب', 'Waiting to be fetched')}: <b class="num">${C.queue}</b> ·
      ${L('آخر سحب', 'Last fetch')}: <b class="num">${C.last_fetch ? dtt(C.last_fetch) : '—'}</b></p>
      <p class="hint">${L('السيستم بيسحب سجل الأوردر من QP أوتوماتيك كل 10 دقايق لما حالته تتغير. «سحب بأثر رجعي» بيجيب إفادات آخر 35 يوم (للأرقام القديمة) — بيتسحب على دفعات خلال ساعة أو اتنين.', 'History is fetched automatically every 10 minutes when a status changes. “Backfill” pulls the last 35 days (in batches over an hour or two).')}</p>
      <button class="btn" id="stBack">${L('سحب بأثر رجعي (35 يوم)', 'Backfill (35 days)')}</button></div></div>`;
  $('#stF').onsubmit = ev => { ev.preventDefault(); busy($('#stSave'), async () => {
    const f = $('#stF'); const v = n => $(`[name=${n}]`, f).value;
    try {
      await rpc('ship_settings_save', { p: { work_start: v('work_start'), work_end: v('work_end'), sla_hours: +v('sla_hours'), stale_hours: +v('stale_hours'),
        release_hours: +v('release_hours'), wait_hours: +v('wait_hours'), close_undelivered_days: +v('close_undelivered_days'),
        work_days: $$('[name=wd]:checked', f).map(i => +i.value) } });
      toast(L('اتحفظ', 'Saved'), 'ok'); await boot(true);
    } catch (e) { fail(e); }
  }); };
  $('#stBack').onclick = e => busy(e.currentTarget, async () => {
    try { const n = await rpc('ship_backfill', { p_days: 35 }); toast(L(`اتحط ${n} أوردر في طابور السحب`, `${n} orders queued`), 'ok'); await boot(true); tabSettings(); }
    catch (er) { fail(er); }
  });
}

// ---------------- سجل متابعة الشحن في نافذة الطلب ----------------
async function orderBlock(el, orderId) {
  if (!el) return;
  let d; try { d = await rpc('ship_case_detail', { p_order: orderId }); } catch (e) { return; }
  if (!(d.events || []).length && !(d.actions || []).length) return;
  const open = (d.cases || []).find(c => !c.closed_at);
  el.innerHTML = `<div class="section-title">${L('متابعة الشحن', 'Shipping follow-up')} ${open ? reasonBadge(open.last_reason) : (d.cases || []).length ? outcomeBadge(d.cases[d.cases.length - 1].outcome) : ''}
    ${(d.cases || []).length ? `<span class="small muted">· ${L('إفادات فشل', 'failures')}: <b class="num">${(d.events || []).filter(e => e.failure).length}</b></span>` : ''}</div>
    <ul class="timeline ship-tl">${timelineHtml(d)}</ul>`;
}

window.OperativeShip = { view, orderBlock };
})();
