'use client';
import { type Accounting, markPaidBody, money, parseMoney, PROVIDERS, type PaymentDto, type PaymentStatus, type ProposalDetailDto } from '@/shared';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { Confirm, useCan } from '@/components/app/parts';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { api, errorMessage, json } from '@/lib/api';
import { shortDate } from '@/lib/format';

export const PAY: Record<PaymentStatus, { label: string; dot: string }> = { DUE: { label: 'Due', dot: '#F39E0B' }, PROCESSING: { label: 'Processing', dot: '#F39E0B' }, PAID: { label: 'Paid', dot: '#20C45D' }, FAILED: { label: 'Failed', dot: '#C62F36' }, PART_REFUNDED: { label: 'Partly refunded', dot: '#895BF4' }, REFUNDED: { label: 'Refunded', dot: '#6B6B66' }, ACTIVE: { label: 'Running', dot: '#20C45D' }, PAST_DUE: { label: 'Payment missed', dot: '#C62F36' }, CANCELLED: { label: 'Stopped', dot: '#6B6B66' } };
export const PayPill = ({ s }: { s: PaymentStatus }) => <span key={s} className="inline-flex shrink-0 animate-enter items-center gap-1.5 rounded-full border bg-panel px-2.5 py-1 text-xs font-medium"><span aria-hidden className="size-1.5 rounded-full" style={{ background: PAY[s].dot }} />{PAY[s].label}</span>;
export const payLine = (x: PaymentDto) => x.paidAt ? `Paid ${shortDate(x.paidAt)}${x.method ? `, ${x.method}` : ''}` : x.interval ? `Every ${x.interval}` : Date.parse(x.dueAt) > Date.now() ? `Due ${shortDate(x.dueAt)}` : 'Due now';

export function Payments({ p, onChange }: { p: ProposalDetailDto; onChange: (p: ProposalDetailDto) => void }) {
  const [paying, setPaying] = useState<PaymentDto | null>(null), [refunding, setRefunding] = useState<PaymentDto | null>(null), [stopping, setStopping] = useState<PaymentDto | null>(null), sales = useCan('sales'), send = useCan('send') && p.mine;
  const done = (x: ProposalDetailDto, text: string) => { onChange(x); toast(text); };
  return <><ul className="space-y-3">{p.payments.map((x) => <li key={x.id} className="space-y-3 rounded-2xl border bg-panel p-4 text-sm"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-medium">{x.label}</p><p className="text-xs text-muted-foreground">{payLine(x)}</p></div><PayPill s={x.status} /></div><p className="text-xl font-medium tabular-nums">{money(x.amount, x.currency)}</p>{x.refunded > 0 && <p className="text-muted-foreground">{money(x.refunded, x.currency)} refunded</p>}{x.error && <p className="text-destructive">{x.error}</p>}
    <div className="flex flex-wrap gap-2 empty:hidden">{send && x.kind === 'ONE_OFF' && ['DUE', 'FAILED'].includes(x.status) && <Button size="sm" variant="outline" onClick={() => setPaying(x)}>Mark as paid</Button>}{sales && x.kind !== 'SUBSCRIPTION' && ['PAID', 'PART_REFUNDED'].includes(x.status) && x.refunded < x.amount && <Button size="sm" variant="outline" onClick={() => setRefunding(x)}>Refund</Button>}{sales && ['ACTIVE', 'PAST_DUE'].includes(x.status) && <Button size="sm" variant="outline" onClick={() => setStopping(x)}>Stop</Button>}</div></li>)}</ul>
    <Dialog open={!!paying} onOpenChange={(o) => !o && setPaying(null)}><DialogContent><DialogTitle>Mark as paid</DialogTitle><DialogDescription>For money you got outside this app, such as a bank transfer. The online payment is closed.</DialogDescription>{paying && <Paid path={`/proposals/${p.id}/payments/${paying.id}/paid`} done={(x) => { setPaying(null); done(x, 'Marked as paid.'); }} />}</DialogContent></Dialog>
    <Dialog open={!!refunding} onOpenChange={(o) => !o && setRefunding(null)}><DialogContent><DialogTitle>Refund</DialogTitle><DialogDescription>The money goes back the way it came. This cannot be undone.</DialogDescription>{refunding && <Refund x={refunding} path={`/proposals/${p.id}/payments/${refunding.id}/refund`} done={(y) => { setRefunding(null); done(y, 'The refund is on its way.'); }} />}</DialogContent></Dialog>
    <Confirm open={!!stopping} onClose={() => setStopping(null)} title={`Stop the ${stopping?.label.toLowerCase()}?`} text="No more money is taken. Payments made so far stay as they are." yes="Stop payments" act={async () => done(await api(`/proposals/${p.id}/payments/${stopping!.id}/stop`, json()), 'No more payments are taken.')} /></>;
}
/** What became of the accepted proposal in QuickBooks or Xero. The page asks again on its own while one is being made. */
export function Invoice({ p, may, onChange }: { p: ProposalDetailDto; may: boolean; onChange: (p: ProposalDetailDto) => void }) {
  const [busy, setBusy] = useState(false), x = p.invoice, name = x && PROVIDERS[x.provider].name;
  const make = async (provider: Accounting) => { setBusy(true); try { onChange(await api(`/proposals/${p.id}/invoice`, json({ provider }))); } catch (e) { toast.error(errorMessage(e)); } setBusy(false); };
  return <div className="space-y-3 rounded-2xl border bg-panel p-4 text-sm">{x?.status === 'DONE' ? <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-medium">{x.number ? `Invoice ${x.number}` : 'The invoice is ready'}</p><p className="text-xs text-muted-foreground">{x.provider === 'xero' ? 'A draft in Xero. Check it there before you send it.' : `Made in ${name}`}</p></div>{x.url && <Button size="sm" variant="outline" asChild><a href={x.url} target="_blank" rel="noopener noreferrer">Open in {name}</a></Button>}</div>
    : x?.status === 'WAITING' ? <p role="status">Making the invoice in {name}</p> : <><p className={x ? 'text-destructive' : 'text-muted-foreground'}>{x?.error ?? 'Turn what was accepted into an invoice. Prices that repeat are billed for their first period.'}</p>{may && <div className="flex flex-wrap gap-2">{p.canInvoice.map((a) => <Button key={a} size="sm" variant="outline" disabled={busy} onClick={() => void make(a)}>{x ? 'Try again with' : 'Make it in'} {PROVIDERS[a].name}</Button>)}</div>}</>}</div>;
}
function Paid({ path, done }: { path: string; done: (p: ProposalDetailDto) => void }) {
  const f = useZodForm(markPaidBody, async (body) => done(await api(path, json(body))));
  return <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="How it was paid" name="method" placeholder="Bank transfer" maxLength={100} autoFocus error={f.errors.method} /><SubmitButton busy={f.busy}>Mark as paid</SubmitButton></form>;
}
function Refund({ x, path, done }: { x: PaymentDto; path: string; done: (p: ProposalDetailDto) => void }) {
  const left = x.amount - x.refunded, [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const amount = parseMoney(String(new FormData(e.currentTarget).get('amount')), x.currency); if (!amount || amount > left) return setError(`Enter an amount up to ${money(left, x.currency)}`); setError(''); setBusy(true); try { done(await api(path, json({ amount }))); } catch (y) { setError(errorMessage(y)); } setBusy(false); };
  return <form onSubmit={submit} noValidate className="space-y-4"><FormField label={`Amount in ${x.currency}`} name="amount" inputMode="decimal" defaultValue={money(left, x.currency).replace(/[^\d.]/g, '')} autoFocus hint={`Up to ${money(left, x.currency)}`} error={error} /><SubmitButton busy={busy}>Refund</SubmitButton></form>;
}
