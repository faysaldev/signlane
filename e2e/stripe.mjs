// A small stand-in for Stripe Connect, only for browser tests. It has its own payment page, like the real one.
import { createServer } from 'node:http';
const sessions = new Map(), intents = new Map(), subs = new Map(), ready = new Set(), once = new Map(), checks = new Map(); let n = 0;
const HOST = 'http://localhost:12114', uid = (p) => `${p}_${Date.now()}_${++n}`;
createServer(async (req, res) => {
  let raw = ''; for await (const c of req) raw += c;
  const url = new URL(req.url, HOST), b = new URLSearchParams(raw), account = req.headers['stripe-account'], key = req.headers['idempotency-key'], [, , kind, id, act] = url.pathname.split('/');
  const send = (o, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); }, go = (to) => { res.writeHead(302, { location: to }); res.end(); }, none = () => send({ error: { message: 'none' } }, 404);
  const keep = (make) => { const k = `${account}:${key}`; if (!key) return make(); if (!once.has(k)) once.set(k, make()); return once.get(k); };
  if (url.pathname === '/up') return send({ ok: true });
  // ID checks: the page asks the tester who the ID belongs to.
  if (url.pathname.startsWith('/id-page/')) {
    const s = checks.get(url.pathname.split('/')[2]), name = url.searchParams.get('name');
    if (name !== null) { const [first_name, last_name] = name.split(' '); Object.assign(s, name ? { status: 'verified', verified_outputs: { first_name, last_name } } : { last_error: { code: 'document_expired' } }); return go(s.back); }
    res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<title>Test ID check</title><h1>Show your ID</h1><form><label>Name on the ID <input name="name"></label><button>Done</button></form>');
  }
  if (kind === 'identity') { const sid = url.pathname.split('/')[4]; if (sid) return checks.has(sid) ? send(checks.get(sid)) : none(); const s = { id: uid('vs'), status: 'requires_input', back: b.get('return_url') }; checks.set(s.id, s); return send({ ...s, url: `${HOST}/id-page/${s.id}` }); }
  if (url.pathname.startsWith('/connect/')) { ready.add(url.pathname.split('/')[2]); return go(url.searchParams.get('back')); }
  if (url.pathname.startsWith('/hosted/')) {
    const s = sessions.get(url.pathname.split('/')[2]);
    if (url.searchParams.has('pay')) { s.status = 'complete'; const i = { id: uid('pi'), account: s.account, amount: s.amount, currency: s.currency, refunded: 0 }; if (s.mode === 'subscription') { s.sub = uid('sub'); subs.set(s.sub, { id: s.sub, account: s.account, status: 'active', metadata: s.metadata }); } else { s.intent = i.id; intents.set(i.id, i); } return go(s.success); }
    res.writeHead(200, { 'content-type': 'text/html' }); return res.end(`<title>Test payment</title><h1>${s.amount} ${s.currency}</h1><a href="?pay">Pay</a> <a href="${s.cancel}">Go back</a>`);
  }
  if (kind === 'accounts') return send(id ? { id, charges_enabled: ready.has(id) } : keep(() => ({ id: uid('acct'), charges_enabled: false })));
  if (kind === 'account_links') return send({ url: `${HOST}/connect/${b.get('account')}?back=${encodeURIComponent(b.get('return_url'))}` });
  if (kind === 'checkout') {
    const [, , , , sid, op] = url.pathname.split('/');
    if (!sid) return send(keep(() => { const s = { id: uid('cs'), account, status: 'open', mode: b.get('mode'), amount: Number(b.get('line_items[0][price_data][unit_amount]')), currency: b.get('line_items[0][price_data][currency]'), intent: null, sub: null, metadata: { paymentId: b.get('metadata[paymentId]') }, success: b.get('success_url'), cancel: b.get('cancel_url') }; sessions.set(s.id, s); return { id: s.id, url: `${HOST}/hosted/${s.id}` }; }));
    const s = sessions.get(sid); if (!s || s.account !== account) return none();
    if (op === 'expire') s.status = 'expired';
    return send({ id: s.id, status: s.status, url: s.status === 'open' ? `${HOST}/hosted/${s.id}` : null, payment_intent: s.intent, subscription: s.sub });
  }
  if (kind === 'payment_intents') { const i = intents.get(id); return i?.account === account ? send({ id: i.id, status: 'succeeded', currency: i.currency, amount_received: i.amount, last_payment_error: null, latest_charge: { id: 'ch', amount_refunded: i.refunded } }) : none(); }
  if (kind === 'refunds') { const i = intents.get(b.get('payment_intent')); return send(keep(() => { i.refunded += Number(b.get('amount')); return { id: uid('re') }; })); }
  if (kind === 'subscriptions') { const x = subs.get(id); if (x?.account !== account) return none(); if (req.method === 'DELETE') x.status = 'canceled'; return send({ id: x.id, status: x.status, metadata: x.metadata }); }
  if (kind === 'invoices') return send({ object: 'list', data: [] });
  send({ error: { message: `unknown ${kind} ${act ?? ''}` } }, 404);
}).listen(12114, '127.0.0.1');
