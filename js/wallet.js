/* =====================================================================
   المحفظة والفواتير
   - لكل طالب محفظة (رصيد لكل عملة). الإدارة بتضيف أو تخصم بسبب وبيان، والطالب
     بيدفع بيها الاشتراك كله أو جزء منه والباقي بطرق الدفع العادية.
   - كل اشتراك ليه فاتورة برقم مسلسل بتتحدث لوحدها مع كل دفعة أو استرداد.
   - النسخة الحقيقية: كل الحسابات والحماية في قاعدة البيانات
     (supabase/NEXIUM_DB_UPDATE_v6_wallet.sql). الملف ده بيعرض ويبعت الطلب بس.
   - لو ملف قاعدة البيانات لسه ماتشغّلش: القسم بيختفي من عند الطالب، والإدارة
     بيظهر لها رسالة بالخطوة المطلوبة، وباقي المنصة شغالة عادي.
   ===================================================================== */
Object.assign(IC, {
  purse: '<path d="M19 7.5V6a2 2 0 0 0-2-2H5.5a2.5 2.5 0 0 0 0 5H19a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2H5.5A2.5 2.5 0 0 1 3 18V6.5"/><path d="M21 12.5h-4a2 2 0 0 0 0 4h4"/>',
  print: '<path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M7 14h10v7H7z"/>',
  down: '<path d="M12 3v12M7 10.5l5 5 5-5M4 20h16"/>', minus: '<path d="M5 12h14"/>',
});
const WL = { missing: false, tab: 'balances', stu: null, q: '', iq: '', cat: 'all', st: 'all', max: 50, stab: 'wallet', busy: false, ch: null };
const WL_on = () => !IS_LIVE || !WL.missing;
const WL_CATS = {
  compensation: ['رصيد تعويضي', 'Compensation', 'info'], welcome: ['رصيد ترحيبي', 'Welcome bonus', 'ok'], trial: ['رصيد حصة تجريبية', 'Trial lesson credit', 'navy'],
  promo: ['رصيد ترويجي', 'Promotional credit', 'gold'], manual: ['تعديل يدوي', 'Manual adjustment', 'gray'],
  payment: ['دفع اشتراك', 'Package payment', 'navy'], refund: ['استرداد', 'Refund', 'warn'], reversal: ['رجوع مبلغ طلب', 'Request returned', 'warn'],
};
const WL_ADMIN_CATS = ['compensation', 'welcome', 'trial', 'promo', 'manual'];
const INV_ST = { paid: ['مدفوعة', 'Paid', 'ok'], partial: ['مدفوعة جزئياً', 'Partially paid', 'warn'], unpaid: ['غير مدفوعة', 'Unpaid', 'info'], refunded: ['مستردة', 'Refunded', 'bad'], void: ['ملغاة', 'Cancelled', 'gray'] };
const WL_pill = (T, k) => { const c = T[k] || [k, k, 'gray']; return `<span class="pill ${c[2]}">${esc(L(c[0], c[1]))}</span>`; };
const WL_cur = cur => D.countries.find(c => c.cur === cur) || countryBy('SA');
const wm = (v, cur) => money(v, WL_cur(cur), { frac: 2 });
const WL_txt = h => String(h).replace(/<[^>]+>/g, '');
const r3 = n => Math.round((+n || 0) * 1000) / 1000;
const WL_key = () => { const a = new Uint8Array(18); crypto.getRandomValues(a); return [...a].map(b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join(''); };
const WL_of = sid => (D.wallets || []).filter(w => w.studentId === sid);
const WL_bal = (sid, cur) => +(WL_of(sid).find(w => w.currency === cur) || {}).balance || 0;
const WL_stuCur = s => displayCountry(s).cur;
// محافظ الطالب للعرض: عملته الأساسية الأول، وأي عملة تانية فيها حركة
function WL_list(s) {
  const cur = WL_stuCur(s); const ws = WL_of(s.id);
  const main = ws.find(w => w.currency === cur) || { studentId: s.id, currency: cur, balance: 0, credited: 0, spent: 0, deducted: 0 };
  return [main, ...ws.filter(w => w.currency !== cur && (+w.credited > 0 || +w.balance > 0))];
}
const WL_method = m => m === 'wallet' ? L('المحفظة', 'Wallet') : m === 'cash' ? L('خارج المنصة', 'Outside the platform') : (x => x ? esc(L(x.ar, x.en)) : '—')(D.methods.find(x => x.id === m));
const WL_split = (e, C) => +e.walletUsed > 0 ? `<div class="tiny muted">${L('محفظة', 'Wallet')} ${money(e.walletUsed, C, { frac: 2 })}${r3(e.amount - e.walletUsed) > 0 ? ` · ${L('تحويل', 'Transfer')} ${money(e.amount - e.walletUsed, C, { frac: 2 })}` : ''}</div>` : '';
const INV_due = i => i.closed || i.status === 'void' || i.status === 'refunded' ? 0 : Math.max(0, r3(i.amount - i.walletUsed - i.cashPaid));
function WL_usedNote() {
  const v = D.enrollments.filter(e => e.status !== 'pending').reduce((a, e) => a + toSAR(+e.walletUsed || 0, e.currency), 0);
  return v > 0 ? `<div class="tiny muted">${L('غير', 'Plus')} ${rep(v)} ${L('اتدفعوا من رصيد المحافظ (مش محسوبين في التحصيل)', 'paid from wallet credit (not counted as collected)')}</div>` : '';
}

/* ---------- تحميل البيانات (النسخة الحقيقية) ---------- */
const WL_MAP = {
  wallets: r => ({ studentId: r.student_id, studentName: r.student_name, currency: r.currency, balance: +r.balance, credited: +r.credited, spent: +r.spent, deducted: +r.deducted, at: r.updated_at }),
  wallet_transactions: r => ({ id: r.id, at: r.at, studentId: r.student_id, studentName: r.student_name, currency: r.currency, type: r.type, amount: +r.amount, category: r.category, note: r.note, after: +r.balance_after, enrollmentId: r.enrollment_id, sessionId: r.session_id }),
  invoices: r => ({ id: r.id, number: r.number, enrollmentId: r.enrollment_id, studentId: r.student_id, studentName: r.student_name, parent: r.parent_name, ar: r.subject_ar, en: r.subject_en, stage: r.stage, sessions: r.sessions, currency: r.currency, amount: +r.amount, walletUsed: +r.wallet_used, cashPaid: +r.cash_paid, refunded: +r.refunded, closed: r.closed, method: r.method, status: r.status, at: r.created_at, paidAt: r.paid_at }),
  invoice_payments: r => ({ id: r.id, invoiceId: r.invoice_id, at: r.at, kind: r.kind, source: r.source, amount: +r.amount }),
  billing_audit: r => ({ ref: r.ref, name: r.actor_name, role: r.actor_role }),
};
async function WL_fetch(table, order) {
  const out = []; const ids = order.concat(table === 'wallets' ? ['currency'] : []);
  for (let p = 0; p < 20; p++) {      // السيرفر بيرجّع 1000 صف بالكتير في المرة
    let q = LIVE.sb.from(table).select('*'); ids.forEach(c => { q = q.order(c, { ascending: false }); });
    const { data, error } = await q.range(p * 1000, p * 1000 + 999); if (error) throw error;
    out.push(...data.map(WL_MAP[table])); if (data.length < 1000) break;
  }
  return out;
}
async function WL_load(N) {
  const staff = LIVE.profile && LIVE.profile.role !== 'student';
  try {
    const [w, t, i, p, a] = await Promise.all([WL_fetch('wallets', ['student_id']), WL_fetch('wallet_transactions', ['seq']), WL_fetch('invoices', ['created_at', 'number']), WL_fetch('invoice_payments', ['seq']), staff ? WL_fetch('billing_audit', ['at', 'ref']) : []]);
    N.wallets = w; N.walletTx = t; N.invoices = i; N.invPayments = p.reverse(); N.billAudit = Object.fromEntries(a.map(x => [x.ref, x])); WL.missing = false;
  } catch (e) {
    const gone = /PGRST205|42P01/.test(e.code || '') || /could not find the table|does not exist/i.test(e.message || '');
    if (gone) WL.missing = true; else console.warn('wallet', e.message || e);
    ['wallets', 'walletTx', 'invoices', 'invPayments'].forEach(k => { N[k] = gone ? [] : ((typeof D !== 'undefined' && D && D[k]) || []); }); N.billAudit = (!gone && D && D.billAudit) || {};
  }
}
async function WL_refresh() { if (IS_LIVE) await WL_load(D); else WL_demoSync(); }
function WL_realtime(bump) {
  if (WL.ch) { LIVE.sb.removeChannel(WL.ch); WL.ch = null; } if (WL.missing || LIVE.profile?.role === 'teacher') return;
  WL.ch = LIVE.sb.channel('nexium-wallet').on('postgres_changes', { event: '*', schema: 'public', table: 'wallets' }, bump).subscribe();
}
// بعد أي حفظ فوري من صفحة المدفوعات أو المحفظة: الفواتير والأرصدة تتحدث
const WL_commit = commit;
commit = async function () { const ok = await WL_commit(); if (!IS_LIVE) WL_demoSync(); if (['payments', 'wallet'].includes(APP.view)) { await WL_refresh(); if (APP.view === 'wallet') softRender(); } return ok; };

/* ---------- الطالب: الدفع من المحفظة ---------- */
function WL_checkoutInit(u) { const c = window.__ck; c.bal = WL_on() ? WL_bal(u.id, c.cur) : 0; c.wallet = Math.min(c.bal, c.amount); }
function WL_checkoutBox() {
  const c = window.__ck; if (!(c.bal > 0)) return '';
  return `<label class="ck-w"><span class="ic gold">${icon('purse')}</span><span class="ck-t"><b>${L('استخدم رصيد المحفظة', 'Use wallet balance')}</b><span class="small muted">${L('رصيدك المتاح:', 'Available:')} ${wm(c.bal, c.cur)}</span></span><span class="sw"><input type="checkbox" checked onchange="window.__ck.wallet=this.checked?Math.min(window.__ck.bal,window.__ck.amount):0;WL_checkoutPaint()"><span></span></span></label><div id="ck_sum"></div>`;
}
function WL_checkoutPaint() {
  const c = window.__ck; const s = $('#ck_sum'), x = $('#ck_ext'), b = $('#ck_go'); if (!b) return;
  const rest = r3(c.amount - c.wallet); const full = c.wallet > 0 && rest === 0;
  if (s) s.innerHTML = c.wallet > 0 ? `<div class="ck-sum"><div><span>${L('سعر الباقة', 'Package price')}</span><b>${wm(c.amount, c.cur)}</b></div><div class="pos"><span>${L('من المحفظة', 'From wallet')}</span><b>− ${wm(c.wallet, c.cur)}</b></div><div class="tot"><span>${L('المتبقي للدفع', 'Remaining to pay')}</span><b>${wm(rest, c.cur)}</b></div></div>
    ${full ? `<div class="notice ok">${icon('check')} <div>${L('رصيدك مغطي المبلغ كله. الباقة هتتفعّل على طول من غير تحويل ولا إيصال.', 'Your balance covers the full price. The package activates right away, no transfer or receipt needed.')}</div></div>` : `<div class="notice info">${icon('purse')} <div>${L('حوّل', 'Transfer')} <b>${wm(rest, c.cur)}</b> ${L('بس وارفع الإيصال. رصيد المحفظة بيتخصم دلوقتي، ولو الطلب ما اتقبلش بيرجع لك كله.', 'only, then upload the receipt. Wallet credit is deducted now and returned in full if the request is not accepted.')}</div></div>`}` : '';
  if (x) x.style.display = full ? 'none' : '';
  b.disabled = !full && !!b.dataset.nomethod;
  b.textContent = full ? L('ادفع من المحفظة', 'Pay from wallet') : L('إرسال طلب الدفع', 'Submit payment');
}
async function WL_payWallet(c) {
  if (c.busy) return; const u = currentUser(); const full = r3(c.amount - c.wallet) === 0;
  if (!full && !(IS_LIVE ? c.fileObj : c.file)) return toast(L('ارفع صورة الإيصال الأول', 'Please upload the receipt'), 'bad');
  c.busy = true; const b = $('#ck_go'); if (b) b.disabled = true;
  try {
    let e;
    if (IS_LIVE) {
      if (!full && !c.path) { toast(L('جاري رفع الإيصال…', 'Uploading receipt…')); c.path = await liveUpload('receipts', c.fileObj); if (!c.path) return; }
      const { data, error } = await LIVE.sb.rpc('checkout_package', { p_subject: c.sid, p_sessions: c.n, p_student: u.id, p_total: c.amount, p_wallet: c.wallet, p_key: c.key, p_method: full ? null : c.method, p_receipt: full ? null : c.path });
      if (error) { toast(liveErr(error.message), 'bad'); if (/WALLET_BALANCE|PRICE_CHANGED/.test(error.message)) { closeModal(); await liveReload(); } return; }
      e = data; await liveLoad();
    } else e = WL_demoCheckout(u, c, full);
    closeModal(); go(full ? 'wallet' : 'payments');
    if (!full) return toast(L('تم إرسال طلب الدفع – هنبلغك أول ما يتأكد', 'Payment submitted – we’ll notify you when approved'), 'ok');
    const inv = D.invoices.find(i => i.enrollmentId === e.id);
    modal(L('تم الدفع ✓', 'Paid ✓'), `<div style="text-align:center"><div style="font-size:48px">🎉</div><h3>${esc(subjName(subjById(c.sid)))}</h3><p class="muted">${L('الباقة اتفعّلت. رصيدك دلوقتي:', 'Your package is active. Balance now:')} <b>${wm(WL_bal(u.id, c.cur), c.cur)}</b></p></div>`,
      `${inv ? `<button class="btn ghost" onclick="INV_open('${inv.id}')">${L('عرض الفاتورة', 'View invoice')}</button>` : ''}<button class="btn gold" onclick="closeModal();go('book')">${L('احجز حصتك', 'Book a session')}</button>`);
  } finally { c.busy = false; if ($('#ck_go')) WL_checkoutPaint(); }
}

/* ---------- الطالب: صفحة المحفظة والفواتير ---------- */
function WL_homeStrip(u) {
  if (!WL_on()) return ''; const w = WL_list(u).filter(x => x.balance > 0); if (!w.length) return '';
  return `<div class="wl-strip" onclick="WL.stab='wallet';go('wallet')">${icon('purse')}<span>${L('رصيد المحفظة', 'Wallet balance')} <b>${w.map(x => wm(x.balance, x.currency)).join(' + ')}</b></span><button class="btn sm gold" onclick="event.stopPropagation();go('prices')">${L('استخدمه في اشتراك', 'Use it on a package')}</button></div>`;
}
const WL_tabs = (cur, list, set) => `<div class="tabs">${list.map(([k, l]) => `<button class="${cur === k ? 'on' : ''}" onclick="${set.replace('$', k)}">${l}</button>`).join('')}</div>`;
function WL_cards(s) {
  return WL_list(s).map(w => `<div class="wl-top"><div class="wl-card"><div class="small">${L('الرصيد المتاح', 'Available balance')}</div><div class="wl-bal">${wm(w.balance, w.currency)}</div><div class="small">${esc(s.name)}</div>${icon('purse')}</div>
    <div class="stat"><div class="ic ok">${icon('plus')}</div><div><div class="v">${wm(w.credited, w.currency)}</div><div class="l">${L('إجمالي اللي اتضاف', 'Total credited')}</div></div></div>
    <div class="stat"><div class="ic navy">${icon('book')}</div><div><div class="v">${wm(w.spent, w.currency)}</div><div class="l">${L('إجمالي اللي اتصرف', 'Total spent')}${+w.deducted > 0 ? `<div class="tiny">${L('خصم من الإدارة:', 'Deducted by admin:')} ${wm(w.deducted, w.currency)}</div>` : ''}</div></div></div></div>${WL_breakdown(s.id, w.currency)}`).join('');
}
// اتضاف كام من كل نوع رصيد
function WL_breakdown(sid, cur) {
  const m = {}; (D.walletTx || []).filter(t => t.studentId === sid && t.currency === cur && t.type === 'credit' && t.category !== 'reversal').forEach(t => { m[t.category] = (m[t.category] || 0) + t.amount; });
  const k = Object.keys(m); return k.length ? `<div class="chips wl-chips">${k.map(c => `<span class="pill ${WL_CATS[c][2]}">${esc(L(WL_CATS[c][0], WL_CATS[c][1]))}: ${wm(m[c], cur)}</span>`).join('')}</div>` : '';
}
function WL_txTable(list, o = {}) {
  const shown = list.slice(0, WL.max);
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${L('التاريخ', 'Date')}</th>${o.stu ? `<th>${L('الطالب', 'Student')}</th>` : ''}<th>${L('النوع', 'Type')}</th><th>${L('المبلغ', 'Amount')}</th><th>${L('البيان', 'Description')}</th><th>${L('الرصيد بعدها', 'Balance after')}</th>${o.admin ? `<th>${L('بواسطة', 'By')}</th>` : ''}</tr></thead><tbody>
  ${shown.map(t => { const inv = t.enrollmentId && D.invoices.find(i => i.enrollmentId === t.enrollmentId); const by = (D.billAudit || {})[t.id];
    return `<tr><td class="small wl-nw">${fmtDate(t.at)}<div class="tiny muted">${fmtTime(t.at)}</div></td>${o.stu ? `<td><button class="btn link" onclick="WL_openStudent('${esc(t.studentId)}')">${esc(t.studentName)}</button></td>` : ''}<td>${WL_pill(WL_CATS, t.category)}<div class="tiny muted">${t.type === 'credit' ? L('إضافة', 'Credit') : L('خصم', 'Debit')}</div></td><td class="wl-nw"><b class="${t.type === 'credit' ? 'pos' : 'neg'}">${t.type === 'credit' ? '+' : '−'} ${wm(t.amount, t.currency)}</b></td><td class="wl-note">${esc(t.note) || '—'}${inv ? `<div><button class="btn link tiny num" onclick="INV_open('${inv.id}')">${esc(inv.number)}</button></div>` : ''}</td><td class="wl-nw">${wm(t.after, t.currency)}</td>${o.admin ? `<td class="small">${by ? (by.role === 'system' ? L('تلقائي', 'Automatic') : `${esc(by.name)}<div class="tiny muted">${by.role === 'student' ? L('ولي أمر', 'Parent') : esc(roleName(by.role))}</div>`) : '—'}</td>` : ''}</tr>`; }).join('') || `<tr><td colspan="7">${emptyBox(L('مفيش حركات لسه', 'No transactions yet'), 'purse')}</td></tr>`}</tbody></table></div>${WL_more(list.length)}`;
}
const WL_more = n => n > WL.max ? `<div style="text-align:center;margin-top:12px"><button class="btn ghost sm" onclick="WL.max+=100;render()">${L('عرض المزيد', 'Show more')} <span class="num">(${n - WL.max})</span></button></div>` : '';
function INV_table(list, o = {}) {
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${L('رقم الفاتورة', 'Invoice no.')}</th><th>${L('التاريخ', 'Date')}</th>${o.stu ? `<th>${L('الطالب / ولي الأمر', 'Student / parent')}</th>` : ''}<th>${L('المادة', 'Subject')}</th><th>${L('الإجمالي', 'Total')}</th><th>${L('المحفظة', 'Wallet')}</th><th>${L('مدفوع', 'Paid')}</th><th>${L('المتبقي', 'Due')}</th><th>${L('الحالة', 'Status')}</th><th></th></tr></thead><tbody>
  ${list.slice(0, WL.max).map(i => `<tr><td><button class="btn link num" onclick="INV_open('${i.id}')">${esc(i.number)}</button></td><td class="small wl-nw">${fmtDate(i.at)}</td>${o.stu ? `<td><b>${esc(i.studentName)}</b><div class="tiny muted">${esc(i.parent)}</div></td>` : ''}<td>${esc(L(i.ar, i.en))}<div class="tiny muted"><span class="num">${i.sessions}</span> ${L('حصة', 'sessions')}</div></td><td class="wl-nw">${wm(i.amount, i.currency)}</td><td class="wl-nw">${i.walletUsed > 0 ? wm(i.walletUsed, i.currency) : '—'}</td><td class="wl-nw">${i.cashPaid > 0 ? wm(i.cashPaid, i.currency) : '—'}</td><td class="wl-nw">${INV_due(i) > 0 ? `<b class="neg">${wm(INV_due(i), i.currency)}</b>` : '—'}</td><td>${WL_pill(INV_ST, i.status)}</td>
    <td><div class="acts wl-acts"><button class="btn sm ghost" title="${L('عرض', 'View')}" aria-label="${L('عرض', 'View')}" onclick="INV_open('${i.id}')">${icon('eye')}</button><button class="btn sm ghost" title="${L('تحميل PDF', 'Download PDF')}" aria-label="${L('تحميل PDF', 'Download PDF')}" onclick="INV_pdf('${i.id}')">${icon('down')}</button><button class="btn sm ghost" title="${L('طباعة', 'Print')}" aria-label="${L('طباعة', 'Print')}" onclick="INV_print('${i.id}')">${icon('print')}</button></div></td></tr>`).join('') || `<tr><td colspan="10">${emptyBox(L('مفيش فواتير', 'No invoices'), 'file')}</td></tr>`}</tbody></table></div>${WL_more(list.length)}`;
}
function S_wallet(u) {
  WL_demoSync(); const tx = D.walletTx.filter(t => t.studentId === u.id), inv = D.invoices.filter(i => i.studentId === u.id);
  return `<div class="page-h"><div><div class="crumbs">${L('ولي الأمر › المحفظة والفواتير', 'Parent › Wallet & invoices')}</div><h1>${L('المحفظة والفواتير', 'Wallet & invoices')}</h1><p>${L('رصيدك بيتخصم تلقائياً من سعر أي اشتراك جديد', 'Your balance is applied automatically to any new package')}</p></div><button class="btn gold" onclick="go('prices')">${icon('plus')} ${L('اشتراك جديد', 'New package')}</button></div>
  ${WL_tabs(WL.stab, [['wallet', L('المحفظة', 'Wallet')], ['invoices', L('الفواتير', 'Invoices') + ` <span class="num">(${inv.length})</span>`]], "WL.stab='$';WL.max=50;render()")}
  ${WL.stab === 'wallet' ? `${WL_cards(u)}<h3 class="wl-h">${L('سجل الحركات', 'Transaction history')}</h3>${WL_txTable(tx)}` : INV_table(inv)}`;
}

/* ---------- الإدارة ---------- */
function WL_openStudent(id) { closeModal(); WL.stu = id; WL.tab = 'balances'; WL.max = 50; go('wallet'); }
const WL_search = (id, key, ph) => `<input class="input" id="${id}" style="max-width:340px" placeholder="${ph}" value="${esc(WL[key])}" oninput="WL.${key}=this.value;clearTimeout(window.__wq);window.__wq=setTimeout(softRender,250)">`;
const WL_hit = (q, ...f) => { q = q.trim().toLowerCase(); return !q || f.join(' ').toLowerCase().includes(q); };
function AD_wallet() {
  const head = (btn = '') => `<div class="page-h"><div><div class="crumbs">${L('المالية', 'Finance')}</div><h1>${L('المحفظة والفواتير', 'Wallets & invoices')}</h1><p>${L('أرصدة الطلاب، وكل حركة عليها، وفواتير الاشتراكات', 'Student balances, every movement on them, and package invoices')}</p></div>${btn}</div>`;
  if (!WL_on()) return head() + `<div class="notice warn">${icon('shield')} <div><b>${L('باقي خطوة واحدة.', 'One step left.')}</b> ${L('شغّل ملف', 'Run')} <b class="num">supabase/NEXIUM_DB_UPDATE_v6_wallet.sql</b> ${L('مرة واحدة في Supabase ← SQL Editor، وبعدين اعمل ريفريش للصفحة.', 'once in Supabase → SQL Editor, then refresh this page.')}</div></div>`;
  WL_demoSync(); const edit = can('fin.wallet');
  const s = WL.stu && WL.tab === 'balances' ? stuById(WL.stu) : null; if (s) return AD_walletStudent(s, edit);
  const tabs = [['balances', L('محافظ الطلاب', 'Student wallets')], ['tx', L('سجل الحركات', 'Transactions')], ['invoices', L('الفواتير', 'Invoices')], ...(APP.adminRole === 'ceo' ? [['cfg', L('الرصيد الترحيبي', 'Welcome bonus')]] : [])];
  const body = { balances: AD_walletBalances, tx: AD_walletTx, invoices: AD_walletInvoices, cfg: AD_walletCfg }[WL.tab] || AD_walletBalances;
  return head(edit ? `<button class="btn gold" onclick="WL_adjust('','credit')">${icon('plus')} ${L('إضافة رصيد', 'Add credit')}</button>` : '') + WL_tabs(WL.tab, tabs, "WL.tab='$';WL.stu=null;WL.max=50;render()") + body(edit);
}
function AD_walletBalances(edit) {
  const sum = f => D.wallets.reduce((a, w) => a + toSAR(+w[f] || 0, w.currency), 0);
  const month = D.walletTx.filter(t => t.type === 'credit' && WL_ADMIN_CATS.includes(t.category) && ymd(t.at).slice(0, 7) === ymd(new Date()).slice(0, 7)).reduce((a, t) => a + toSAR(t.amount, t.currency), 0);
  const list = D.students.filter(s => WL_hit(WL.q, s.name, s.parent, s.email, s.phone)).map(s => ({ s, ws: WL_list(s), t: D.walletTx.find(t => t.studentId === s.id) }))
    .sort((a, b) => (b.t ? b.t.at : '').localeCompare(a.t ? a.t.at : '') || String(a.s.name).localeCompare(String(b.s.name)));
  const cell = (ws, f) => ws.map(w => `<div>${wm(w[f], w.currency)}</div>`).join('');
  return `<div class="grid g3" style="margin-bottom:16px"><div class="stat"><div class="ic gold">${icon('purse')}</div><div><div class="v">${rep(sum('balance'))}</div><div class="l">${L('أرصدة متاحة عند الطلاب', 'Balances held by students')}</div></div></div>
    <div class="stat"><div class="ic ok">${icon('plus')}</div><div><div class="v">${rep(month)}</div><div class="l">${L('رصيد اتمنح الشهر ده', 'Credit granted this month')}</div></div></div><div class="stat"><div class="ic navy">${icon('book')}</div><div><div class="v">${rep(sum('spent'))}</div><div class="l">${L('اتصرف في اشتراكات', 'Spent on packages')}</div></div></div></div>
  <div class="row" style="margin-bottom:14px">${WL_search('wl_q', 'q', L('بحث بالاسم أو البريد أو الرقم…', 'Search name, email or number…'))}</div>
  <div class="tbl-wrap"><table class="tbl"><thead><tr><th>${L('الطالب / ولي الأمر', 'Student / parent')}</th><th>${L('الرصيد', 'Balance')}</th><th>${L('اتضاف', 'Credited')}</th><th>${L('اتصرف', 'Spent')}</th><th>${L('آخر حركة', 'Last movement')}</th><th>${L('إجراءات', 'Actions')}</th></tr></thead><tbody>
  ${list.slice(0, WL.max).map(({ s, ws, t }) => `<tr><td><button class="btn link" onclick="WL_openStudent('${s.id}')"><b>${esc(s.name)}</b></button><div class="tiny muted">${esc(s.parent)} · ${countryBy(s.country).flag}</div></td><td class="wl-nw"><b>${cell(ws, 'balance')}</b></td><td class="wl-nw">${cell(ws, 'credited')}</td><td class="wl-nw">${cell(ws, 'spent')}</td><td class="small wl-nw">${t ? fmtDate(t.at) : '—'}</td>
    <td><div class="acts wl-acts">${edit ? `<button class="btn sm ok" onclick="WL_adjust('${s.id}','credit')">${icon('plus')} ${L('إضافة', 'Add')}</button><button class="btn sm bad ghost" ${ws.some(w => w.balance > 0) ? '' : 'disabled'} onclick="WL_adjust('${s.id}','debit')">${icon('minus')} ${L('خصم', 'Deduct')}</button>` : ''}<button class="btn sm ghost" onclick="WL_openStudent('${s.id}')">${L('السجل', 'History')}</button></div></td></tr>`).join('') || `<tr><td colspan="6">${emptyBox(L('مفيش طالب بالبحث ده', 'No student matches'), 'users')}</td></tr>`}</tbody></table></div>${WL_more(list.length)}`;
}
function AD_walletStudent(s, edit) {
  const inv = D.invoices.filter(i => i.studentId === s.id);
  return `<div class="page-h"><div><div class="crumbs"><button class="btn link" onclick="WL.stu=null;render()">${L('المحفظة والفواتير', 'Wallets & invoices')}</button> › ${esc(s.name)}</div><h1>${L('محفظة', 'Wallet of')} ${esc(s.name)}</h1><p>${esc(s.parent)} · ${gradeName(s.grade)} · <span class="num">${esc(s.phone || '')}</span></p></div>
    ${edit ? `<div class="row"><button class="btn gold" onclick="WL_adjust('${s.id}','credit')">${icon('plus')} ${L('إضافة رصيد', 'Add credit')}</button><button class="btn bad ghost" ${WL_list(s).some(w => w.balance > 0) ? '' : 'disabled'} onclick="WL_adjust('${s.id}','debit')">${icon('minus')} ${L('خصم', 'Deduct')}</button></div>` : ''}</div>
  ${WL_cards(s)}<h3 class="wl-h">${L('سجل الحركات', 'Transaction history')}</h3>${WL_txTable(D.walletTx.filter(t => t.studentId === s.id), { admin: true })}
  <h3 class="wl-h">${L('الفواتير', 'Invoices')}</h3>${INV_table(inv)}`;
}
function AD_walletTx() {
  const list = D.walletTx.filter(t => (WL.cat === 'all' || t.category === WL.cat) && WL_hit(WL.q, t.studentName, t.note, (stuById(t.studentId) || {}).parent));
  return `<div class="row" style="margin-bottom:14px">${WL_search('wl_q', 'q', L('بحث باسم الطالب أو البيان…', 'Search student or description…'))}<select class="input" style="width:auto" aria-label="${L('النوع', 'Type')}" onchange="WL.cat=this.value;render()"><option value="all">${L('كل الأنواع', 'All types')}</option>${Object.entries(WL_CATS).map(([k, c]) => `<option value="${k}" ${WL.cat === k ? 'selected' : ''}>${L(c[0], c[1])}</option>`).join('')}</select></div>${WL_txTable(list, { stu: true, admin: true })}`;
}
function AD_walletInvoices() {
  const hit = D.invoices.filter(i => { const s = stuById(i.studentId) || {}; return WL_hit(WL.iq, i.number, i.studentName, i.parent, s.email || '', s.phone || '', i.ar, i.en); });
  const list = hit.filter(i => WL.st === 'all' || i.status === WL.st);
  return `<div class="row" style="margin-bottom:14px">${WL_search('wl_iq', 'iq', L('بحث برقم الفاتورة أو الطالب…', 'Search invoice no. or student…'))}</div>
  ${WL_tabs(WL.st, [['all', L('الكل', 'All')], ...Object.entries(INV_ST).map(([k, c]) => [k, L(c[0], c[1])])].map(([k, l]) => [k, `${l} <span class="num">(${k === 'all' ? hit.length : hit.filter(i => i.status === k).length})</span>`]), "WL.st='$';WL.max=50;render()")}${INV_table(list, { stu: true })}`;
}
function AD_walletCfg() {
  const c = D.walletCfg = D.walletCfg || { welcomeOn: false, welcomeSAR: 0, welcomeEGP: 0 }; const num = (k, l) => `<div class="field"><label for="wc_${k}">${l}</label><input class="input num" id="wc_${k}" type="number" min="0" value="${+c[k] || 0}" onchange="D.walletCfg.${k}=Math.max(0,+this.value||0);save()"></div>`;
  return `<div class="card" style="max-width:620px"><div class="row between"><div><h3>${L('رصيد ترحيبي للطلاب الجدد', 'Welcome bonus for new students')}</h3><div class="small muted">${L('بيتضاف تلقائياً مرة واحدة لكل حساب ولي أمر جديد بعد تأكيد البريد.', 'Added automatically, once per new parent account, after the email is confirmed.')}</div></div><label class="sw"><input type="checkbox" aria-label="${L('تفعيل', 'Enable')}" ${c.welcomeOn ? 'checked' : ''} onchange="D.walletCfg.welcomeOn=this.checked;save()"><span></span></label></div>
    <hr class="sep"><div class="form-grid">${num('welcomeSAR', L('المبلغ بالريال السعودي', 'Amount in SAR'))}${num('welcomeEGP', L('المبلغ بالجنيه المصري (لطلاب مصر)', 'Amount in EGP (students in Egypt)'))}</div>
    <div class="small muted">${L('باقي الدول بياخدوا مبلغ الريال محوّل لعملتهم بسعر الصرف اللي في "الأسعار والعملات". الحسابات الموجودة قبل التفعيل مش بتاخد الرصيد.', 'Other countries get the SAR amount converted at your exchange rates. Accounts created before you turn this on do not receive it.')}</div></div>`;
}

/* ---------- الإدارة: إضافة / خصم ---------- */
let WA = {};
function WL_adjust(sid, type) {
  if (!can('fin.wallet')) return toast(L('مش مسموح بالصلاحيات الحالية', 'Not allowed with current permissions'), 'bad');
  WA = { sid, type, key: WL_key(), busy: false }; const s = stuById(sid);
  modal(type === 'credit' ? L('إضافة رصيد', 'Add credit') : L('خصم من الرصيد', 'Deduct credit'), `
    ${s ? `<div class="wl-who"><span class="av">${esc(initials(s.name))}</span><div><b>${esc(s.name)}</b><div class="small muted">${esc(s.parent)}</div></div></div>` : `<div class="field"><label class="req" for="wa_s">${L('الطالب', 'Student')}</label><input class="input" id="wa_sq" placeholder="${L('اكتب جزء من الاسم للبحث…', 'Type part of the name…')}" oninput="WA_students(this.value)" style="margin-bottom:6px"><select class="input" id="wa_s" onchange="WA_pick(this.value)"></select></div>`}
    <div class="form-grid"><div class="field"><label class="req" for="wa_a">${L('المبلغ', 'Amount')}</label><input class="input num" id="wa_a" type="number" min="0" step="any" inputmode="decimal" oninput="WA_paint()"></div>
      <div class="field"><label for="wa_c">${L('العملة', 'Currency')}</label><select class="input" id="wa_c" onchange="WA_paint()"></select></div></div>
    <div class="field"><label class="req" for="wa_k">${L('السبب', 'Reason')}</label><select class="input" id="wa_k" onchange="WA_paint()">${(type === 'credit' ? WL_ADMIN_CATS : ['manual', 'compensation', 'welcome', 'trial', 'promo']).map(k => `<option value="${k}">${type === 'credit' || k === 'manual' ? '' : L('سحب ', 'Take back: ')}${L(WL_CATS[k][0], WL_CATS[k][1])}</option>`).join('')}</select></div>
    <div class="field" id="wa_ssf"><label for="wa_ss">${L('عن أنهي حصة؟ (اختياري – بيمنع التعويض عنها مرتين)', 'For which session? (optional – prevents compensating it twice)')}</label><select class="input" id="wa_ss"></select></div>
    <div class="field"><label for="wa_n" id="wa_nl">${L('البيان', 'Description')}</label><textarea class="input" id="wa_n" maxlength="300" style="min-height:60px"></textarea><div class="tiny muted">${L('بيظهر لولي الأمر في سجل المحفظة', 'Shown to the parent in the wallet history')}</div></div>
    ${type === 'credit' ? `<label class="row small" style="gap:8px;cursor:pointer"><input type="checkbox" id="wa_m" checked> ${L('ابعت إيميل لولي الأمر بالرصيد الجديد', 'Email the parent about the new balance')}</label>` : ''}
    <div class="ck-sum" id="wa_p" aria-live="polite"></div>`,
    `<button class="btn ghost" onclick="closeModal()">${L('إلغاء', 'Cancel')}</button><button class="btn ${type === 'credit' ? 'gold' : 'bad'}" id="wa_go" onclick="WA_save()"></button>`);
  if (s) WA_pick(sid); else WA_students('');
  setTimeout(() => $(s ? '#wa_a' : '#wa_sq')?.focus(), 50);
}
function WA_students(q) {
  const l = D.students.filter(s => WL_hit(q, s.name, s.parent, s.email, s.phone)).slice(0, 100); const el = $('#wa_s');
  el.innerHTML = l.map(s => `<option value="${s.id}">${esc(s.name)} – ${esc(s.parent)}</option>`).join('') || `<option value="">${L('مفيش نتيجة', 'No match')}</option>`; WA_pick(el.value);
}
function WA_pick(id) {
  WA.sid = id; const s = stuById(id); const cur = s ? WL_stuCur(s) : 'SAR'; const own = s ? WL_list(s).filter(w => w.balance > 0).map(w => w.currency) : [];
  const all = WA.type === 'debit' && own.length ? own : [...new Set([cur, ...D.countries.map(c => c.cur)])];
  $('#wa_c').innerHTML = all.map(c => `<option ${c === cur ? 'selected' : ''}>${esc(c)}</option>`).join('');
  const done = new Set(D.walletTx.filter(t => t.sessionId && t.category === 'compensation' && t.type === 'credit').map(t => t.sessionId));
  const ss = D.sessions.filter(x => x.studentId === id && ['cancelled', 'absent', 'booked'].includes(x.status) && new Date(x.start) < Date.now() + 7 * DAY && Date.now() - new Date(x.start) < 90 * DAY && !done.has(x.id)).sort((a, b) => String(b.start).localeCompare(String(a.start)));
  $('#wa_ss').innerHTML = `<option value="">${L('من غير تحديد حصة', 'No specific session')}</option>` + ss.map(x => `<option value="${x.id}">${esc(subjName(subjById(x.subjectId)))} · ${fmtDT(x.start)} · ${WL_txt(statusPill(x.status))}</option>`).join('');
  WA_paint();
}
function WA_paint() {
  const k = val('wa_k'), a = +val('wa_a') || 0, cur = val('wa_c'), cr = WA.type === 'credit'; const b = WL_bal(WA.sid, cur); const after = r3(b + (cr ? a : -a));
  $('#wa_ssf').style.display = cr && k === 'compensation' ? '' : 'none'; $('#wa_nl').className = !cr || k === 'manual' ? 'req' : '';
  $('#wa_p').innerHTML = `<div><span>${L('الرصيد الحالي', 'Current balance')}</span><b>${wm(b, cur)}</b></div><div class="tot"><span>${L('الرصيد بعد العملية', 'Balance after')}</span><b class="${after < 0 ? 'neg' : ''}">${after < 0 ? L('الرصيد مش كفاية', 'Not enough balance') : wm(after, cur)}</b></div>`;
  const g = $('#wa_go'); g.disabled = !WA.sid || !(a > 0) || after < 0 || WA.busy; g.innerHTML = `${cr ? L('إضافة', 'Add') : L('خصم', 'Deduct')} ${a > 0 ? wm(a, cur) : ''}`;
}
async function WA_save() {
  if (WA.busy) return; const cr = WA.type === 'credit', k = val('wa_k'), a = +val('wa_a'), cur = val('wa_c'); let n = val('wa_n'); const ses = cr && k === 'compensation' ? val('wa_ss') : '';
  if ((!cr || k === 'manual') && n.length < 3) return toast(L('اكتب بيان للحركة (3 أحرف على الأقل)', 'Write a note (3+ characters)'), 'bad');
  if (a !== r3(a)) return toast(L('المبلغ مش صحيح', 'Invalid amount'), 'bad');
  if (!n && ses) { const x = D.sessions.find(y => y.id === ses); n = L('تعويض عن حصة ', 'Compensation for session: ') + subjName(subjById(x.subjectId)) + ' – ' + fmtDate(x.start); }
  WA.busy = true; WA_paint();
  try {
    if (IS_LIVE) {
      const { error } = await LIVE.sb.rpc('wallet_adjust', { p_student: WA.sid, p_type: WA.type, p_amount: a, p_category: k, p_note: n, p_key: WA.key, p_currency: cur, p_session: ses || null, p_notify: !!$('#wa_m')?.checked });
      if (error) return toast(liveErr(error.message), 'bad');
      await WL_load(D);
    } else { try { WL_demoPost(WA.sid, cur, WA.type, a, k, n, { sessionId: ses || null }); persistRaw(); } catch (e) { return toast(liveErr(e.message), 'bad'); } }
    closeModal(); render(); toast(cr ? L('تمت إضافة الرصيد ✓', 'Credit added ✓') : L('تم الخصم ✓', 'Deducted ✓'), 'ok');
  } finally { WA.busy = false; if ($('#wa_go')) WA_paint(); }
}

/* ---------- الانسحاب: الفلوس ترجع فين ---------- */
function WL_refundFields(e) {
  const amt = `<div class="field"><label>${L('مبلغ مسترد', 'Refund amount')} (${e.currency})</label><input class="input" type="number" min="0" id="wd_f" value="0"></div>`; if (!WL_on()) return amt;
  return `<div class="form-grid">${amt}<div class="field"><label for="wd_to">${L('يرجع فين؟', 'Refund to')}</label><select class="input" id="wd_to"><option value="cash">${L('تحويل لولي الأمر', 'Transfer to the parent')}</option><option value="wallet">${L('رصيد في محفظة الطالب', 'Student wallet credit')}</option></select></div></div>
    <div class="small muted">${L('المدفوع:', 'Paid:')} ${wm(e.paid, e.currency)}${+e.walletUsed > 0 ? ` · ${L('منهم', 'of which')} ${wm(e.walletUsed, e.currency)} ${L('من المحفظة، ودول بيرجعوا للمحفظة بس', 'came from the wallet and can only go back there')}` : ''}</div>`;
}
function WL_refundProblem(e, amt, to) {
  if (!(amt > 0)) return amt < 0 ? L('المبلغ مش صحيح', 'Invalid amount') : '';
  if (amt > e.paid) return L('المبلغ المسترد أكبر من المدفوع', 'The refund is larger than what was paid');
  if (to !== 'wallet' && +e.walletUsed > 0 && amt > cashPaid(e)) return L('الجزء المدفوع من المحفظة بيرجع للمحفظة بس', 'The part paid from the wallet can only go back to the wallet');
  return '';
}

/* ---------- الفاتورة: عرض / طباعة / PDF ---------- */
const INV_by = id => D.invoices.find(i => i.id === id);
const INV_dt = iso => new Date(iso).toLocaleDateString(LANG === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
function INV_data(i) {
  const pays = D.invPayments.filter(p => p.invoiceId === i.id); const src = p => WL_txt(p.kind === 'refund' ? (p.source === 'wallet' ? L('استرداد للمحفظة', 'Refund to wallet') : L('استرداد لولي الأمر', 'Refund to parent')) : p.kind === 'adjust' ? L('تصحيح', 'Correction') : WL_method(p.source));
  const rows = [[L('الإجمالي', 'Total'), wm(i.amount, i.currency), 'b']];
  if (i.walletUsed > 0) rows.push([L('من رصيد المحفظة', 'Wallet credit used'), wm(i.walletUsed, i.currency)]);
  rows.push([L('المدفوع بطرق الدفع', 'Paid by other methods'), wm(i.cashPaid, i.currency)]);
  if (i.refunded > 0) rows.push([L('المسترد', 'Refunded'), wm(i.refunded, i.currency)]);
  rows.push([L('المتبقي', 'Remaining'), wm(INV_due(i), i.currency), 'b']);
  return { rows, pays: pays.map(p => [INV_dt(p.at), src(p), (p.kind === 'refund' ? '− ' : '') + wm(p.amount, i.currency)]), item: `${L(i.ar, i.en)}${i.stage ? ' – ' + stageName(i.stage) : ''}`, st: L(...INV_ST[i.status]), contact: [D.social.email, D.social.whatsapp].filter(Boolean) };
}
function INV_html(i) {
  const d = INV_data(i);
  return `<div class="inv"><div class="inv-h"><div><img src="${LOGO_LIGHT}" alt="NEXIUM FUTURA ACADEMY"><div class="small muted num">${d.contact.map(esc).join('<br>')}</div></div><div class="inv-n"><h2>${L('فاتورة', 'Invoice')}</h2><b class="num">${esc(i.number)}</b><div class="small">${INV_dt(i.at)}</div>${WL_pill(INV_ST, i.status)}</div></div>
    <div class="inv-to"><div><span>${L('ولي الأمر', 'Parent')}</span><b>${esc(i.parent)}</b></div><div><span>${L('الطالب', 'Student')}</span><b>${esc(i.studentName)}</b></div></div>
    <table class="inv-t"><thead><tr><th>${L('البيان', 'Item')}</th><th>${L('الحصص', 'Sessions')}</th><th>${L('المبلغ', 'Amount')}</th></tr></thead><tbody><tr><td>${esc(d.item)}</td><td><span class="num">${i.sessions}</span></td><td>${wm(i.amount, i.currency)}</td></tr></tbody></table>
    <div class="inv-s">${d.rows.map(([l, v, b]) => `<div class="${b || ''}"><span>${l}</span><b>${v}</b></div>`).join('')}</div>
    ${d.pays.length ? `<h4>${L('حركات الدفع', 'Payments')}</h4><table class="inv-t"><tbody>${d.pays.map(p => `<tr><td>${p[0]}</td><td>${esc(p[1])}</td><td>${p[2]}</td></tr>`).join('')}</tbody></table>` : ''}</div>`;
}
function INV_open(id) {
  const i = INV_by(id); if (!i) return;
  modal(L('فاتورة', 'Invoice') + ` <span class="num">${esc(i.number)}</span>`, INV_html(i), `<button class="btn ghost" onclick="INV_print('${id}')">${icon('print')} ${L('طباعة', 'Print')}</button><button class="btn gold" onclick="INV_pdf('${id}')">${icon('down')} ${L('تحميل PDF', 'Download PDF')}</button>`, { wide: true });
}
async function INV_print(id) {
  const i = INV_by(id); if (!i) return; document.getElementById('printbox')?.remove();
  const el = document.createElement('div'); el.id = 'printbox'; el.innerHTML = INV_html(i); document.body.appendChild(el);
  await Promise.all([...el.querySelectorAll('img')].map(m => m.decode ? m.decode().catch(() => {}) : 0));
  const t = document.title; document.title = i.number; window.addEventListener('afterprint', () => { el.remove(); document.title = t; }, { once: true }); window.print();
}
// رسم الفاتورة على صفحة A4 (المتصفح بيظبط الحروف العربي) وبعدين بتتحط في ملف PDF
async function INV_canvas(i) {
  const W = 1240, H = 1754, M = 90, rtl = LANG === 'ar'; const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'); const F = '"IBM Plex Sans Arabic","Segoe UI",Tahoma,sans-serif';
  try { await Promise.all([400, 600, 700].map(w => document.fonts.load(`${w} 28px "IBM Plex Sans Arabic"`, 'فاتورة Invoice ١٢٣'))); } catch (e) {}
  const d = INV_data(i); const S = rtl ? W - M : M, E = rtl ? M : W - M, dir = rtl ? -1 : 1;
  const T = (s, px, y, sz = 26, w = 400, c = '#14213D', al = 'start', max = 0) => { x.direction = rtl ? 'rtl' : 'ltr'; x.textAlign = al; x.fillStyle = c; x.font = `${w} ${sz}px ${F}`; s = WL_txt(s); if (max) while (s.length > 4 && x.measureText(s).width > max) s = s.slice(0, -2) + '…'; x.fillText(s, px, y); };
  const box = (y, h, c) => { x.fillStyle = c; x.fillRect(M, y, W - 2 * M, h); }; const line = y => box(y, 2, '#E3E7F0');
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#0B2463'; x.fillRect(0, 0, W, 16); x.fillStyle = '#D4A12A'; x.fillRect(0, 16, W, 5);
  try { const im = new Image(); im.src = LOGO_LIGHT; await im.decode(); const h = 190, w = im.width / im.height * h; x.drawImage(im, rtl ? S - w : S, 60, w, h); } catch (e) { T('NEXIUM FUTURA ACADEMY', S, 150, 34, 700, '#0B2463'); }
  T(L('فاتورة', 'Invoice'), E, 120, 52, 700, '#06173F', 'end'); T(i.number, E, 170, 30, 600, '#0B2463', 'end'); T(INV_dt(i.at), E, 212, 24, 400, '#66708A', 'end'); T(d.st, E, 254, 26, 700, { paid: '#1F9D6B', partial: '#B36F08', refunded: '#D64545', unpaid: '#2F6FDB', void: '#66708A' }[i.status], 'end');
  let y = 300; line(y); y += 50; T(L('ولي الأمر', 'Parent'), S, y, 22, 400, '#66708A'); T(L('الطالب', 'Student'), W / 2, y, 22, 400, '#66708A'); y += 40; T(i.parent || '—', S, y, 30, 600, '#14213D', 'start', 480); T(i.studentName, W / 2, y, 30, 600, '#14213D', 'start', 480);
  y += 60; box(y, 62, '#0B2463'); const P = S + dir * 24, Q = E - dir * 24, mid = W / 2 - dir * 0 + dir * 120; T(L('البيان', 'Item'), P, y + 41, 24, 600, '#fff'); T(L('الحصص', 'Sessions'), mid, y + 41, 24, 600, '#fff', 'center'); T(L('المبلغ', 'Amount'), Q, y + 41, 24, 600, '#fff', 'end');
  y += 62; T(d.item, P, y + 52, 27, 400, '#14213D', 'start', 540); T((+i.sessions).toLocaleString(rtl ? 'ar-EG' : 'en-US'), mid, y + 52, 27, 400, '#14213D', 'center'); T(wm(i.amount, i.currency), Q, y + 52, 27, 600, '#14213D', 'end'); y += 84; line(y); y += 30;
  d.rows.forEach(([l, v, b]) => { if (b) { x.fillStyle = '#F4F6FB'; x.fillRect(rtl ? M : W / 2, y, W / 2 - M, 56); } T(l, W / 2 + dir * 20, y + 38, 25, b ? 700 : 400); T(v, Q, y + 38, 26, b ? 700 : 600, '#14213D', 'end'); y += 58; });
  if (d.pays.length) { y += 44; T(L('حركات الدفع', 'Payments'), S, y, 28, 700, '#06173F'); y += 22; line(y); d.pays.slice(-10).forEach(p => { T(p[0], P, y + 42, 24, 400, '#66708A'); T(p[1], mid, y + 42, 24, 400, '#14213D', 'center'); T(p[2], Q, y + 42, 24, 600, '#14213D', 'end'); y += 62; line(y); }); }
  line(H - 110); T('NEXIUM FUTURA ACADEMY · ' + d.contact.join(' · '), W / 2, H - 66, 22, 400, '#66708A', 'center'); return cv;
}
function INV_pdfBytes(jpg, w, h) {
  const enc = new TextEncoder(); const parts = [], off = []; let n = 0; const add = b => { b = typeof b === 'string' ? enc.encode(b) : b; parts.push(b); n += b.length; };
  const obj = (k, s) => { off[k] = n; add(`${k} 0 obj\n${s}\nendobj\n`); }; const c = 'q 595.28 0 0 841.89 0 0 cm /I Do Q';
  add('%PDF-1.4\n'); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>'); obj(3, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</I 5 0 R>>>>/Contents 4 0 R>>'); obj(4, `<</Length ${c.length}>>\nstream\n${c}\nendstream`);
  off[5] = n; add(`5 0 obj\n<</Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`); add(jpg); add('\nendstream\nendobj\n');
  const at = n; add(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map(k => String(off[k]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${at}\n%%EOF`); return new Blob(parts, { type: 'application/pdf' });
}
async function INV_pdf(id) {
  const i = INV_by(id); if (!i) return;
  try {
    const cv = await INV_canvas(i); const jpg = Uint8Array.from(atob(cv.toDataURL('image/jpeg', 0.92).split(',')[1]), ch => ch.charCodeAt(0));
    const a = document.createElement('a'); a.href = URL.createObjectURL(INV_pdfBytes(jpg, cv.width, cv.height)); a.download = i.number + '.pdf'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  } catch (e) { console.error(e); toast(L('تعذّر تجهيز الملف – جرّب زرار الطباعة', 'Could not create the file – try Print'), 'bad'); }
}

/* ---------- النسخة التجريبية: نفس القواعد في المتصفح ---------- */
function WL_demoPost(sid, cur, type, amount, category, note, o = {}) {
  const s = stuById(sid); let w = D.wallets.find(x => x.studentId === sid && x.currency === cur);
  if (type === 'debit' && (!w || w.balance < amount)) throw new Error('WALLET_BALANCE');
  if (!w) { w = { studentId: sid, currency: cur, balance: 0, credited: 0, spent: 0, deducted: 0 }; D.wallets.push(w); }
  if (type === 'credit') { if (category === 'reversal') w.spent = r3(w.spent - amount); else w.credited = r3(w.credited + amount); } else if (category === 'payment') w.spent = r3(w.spent + amount); else w.deducted = r3(w.deducted + amount);
  w.balance = r3(w.credited - w.spent - w.deducted); const u = currentUser(); const id = uid('wt');
  D.walletTx.unshift({ id, at: new Date().toISOString(), studentId: sid, studentName: s ? s.name : '', currency: cur, type, amount, category, note, after: w.balance, enrollmentId: o.enrollmentId || null, sessionId: o.sessionId || null });
  D.billAudit[id] = u && !o.system ? { name: APP.portal === 'student' ? u.parent : u.name, role: APP.portal === 'student' ? 'student' : APP.adminRole } : { name: '', role: 'system' };
}
function WL_demoCheckout(u, c, full) {
  const t = new Date(); const e = { id: uid('e'), studentId: u.id, subjectId: c.sid, sessions: c.n, amount: c.amount, currency: c.cur, method: full ? 'wallet' : c.method, paid: c.wallet, walletUsed: c.wallet, status: full ? 'paid' : 'pending', created: t.toISOString(), from: ymd(t), to: ymd(new Date(t.getTime() + PKG_DAYS() * DAY)), receipt: full ? '' : c.file };
  WL_demoPost(u.id, c.cur, 'debit', c.wallet, 'payment', L('اشتراك ', 'Package: ') + subjName(subjById(c.sid)), { enrollmentId: e.id }); D.enrollments.push(e);
  feedLog('order', { studentId: u.id, subjectId: c.sid, data: { amount: c.amount, currency: c.cur, sessions: c.n, status: e.status } }); WL_demoSync(); save(); return e;
}
// الفواتير بتتحدث من الاشتراكات والانسحابات (في النسخة الحقيقية قاعدة البيانات بتعمل ده)
function WL_demoSync() {
  if (IS_LIVE) return; let ch = false; const first = !D.wallets;
  ['wallets', 'walletTx', 'invoices', 'invPayments'].forEach(k => { D[k] = D[k] || []; }); D.billAudit = D.billAudit || {};
  if (first && stuById('s1')) { WL_demoPost('s1', 'SAR', 'credit', 50, 'compensation', 'تعويض عن حصة اتلغت', { system: true }); ch = true; }
  const pay = (i, kind, source, amount, at) => { D.invPayments.push({ id: uid('ip'), invoiceId: i.id, at, kind, source, amount: r3(amount) }); ch = true; };
  D.enrollments.slice().sort((a, b) => a.created.localeCompare(b.created)).forEach(e => {
    let i = D.invoices.find(x => x.enrollmentId === e.id); const at = i ? new Date().toISOString() : e.created;
    if (!i) { const y = e.created.slice(0, 4), n = D.invoices.filter(x => x.number.startsWith('INV-' + y)).length + 1, s = stuById(e.studentId) || {}, sb = subjById(e.subjectId) || {};
      i = { id: uid('in'), number: `INV-${y}-${String(n).padStart(5, '0')}`, enrollmentId: e.id, studentId: e.studentId, studentName: s.name || '', parent: s.parent || '', ar: sb.ar || '', en: sb.en || '', stage: sb.stage, walletUsed: 0, cashPaid: 0, refunded: 0, at: e.created }; D.invoices.unshift(i); ch = true; }
    const w = +e.walletUsed || 0, c = cashPaid(e); if (w !== i.walletUsed) pay(i, 'payment', 'wallet', w - i.walletUsed, at); if (c !== i.cashPaid) pay(i, c > i.cashPaid ? 'payment' : 'adjust', e.method, c - i.cashPaid, at);
    Object.assign(i, { sessions: e.sessions, currency: e.currency, amount: e.amount, walletUsed: w, cashPaid: c, method: e.method, closed: e.status === 'withdrawn' });
    D.withdrawals.filter(x => x.enrollmentId === e.id && x.refund > 0 && !x._inv).forEach(x => { x._inv = true; const a = Math.min(x.refund, w + c - i.refunded); if (a <= 0) return; if (x.refundTo === 'wallet') WL_demoPost(e.studentId, e.currency, 'credit', a, 'refund', 'استرداد من اشتراك', { enrollmentId: e.id }); pay(i, 'refund', x.refundTo || 'cash', a, x.date); i.refunded = r3(i.refunded + a); });
    i.status = i.refunded > 0 ? 'refunded' : w + c >= e.amount ? 'paid' : w + c > 0 ? 'partial' : 'unpaid';
  });
  D.invoices.filter(i => i.status !== 'void' && !D.enrollments.some(e => e.id === i.enrollmentId)).forEach(i => { if (i.walletUsed > 0) { WL_demoPost(i.studentId, i.currency, 'credit', i.walletUsed, 'reversal', 'رجوع الرصيد – طلب الاشتراك ما اتقبلش', { enrollmentId: i.enrollmentId }); pay(i, 'refund', 'wallet', i.walletUsed, new Date().toISOString()); i.refunded = i.walletUsed; } i.status = 'void'; i.closed = true; ch = true; });
  D.invoices.sort((a, b) => b.at.localeCompare(a.at)); if (ch) persistRaw();
}
