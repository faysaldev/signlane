'use client';
import { type Block, headingDoc, plainDoc, type PriceItem, type PricingBlock, type ProductDto, type ProposalContent, proposalContent, type ProposalDetailDto, qty } from '@/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api, errorMessage } from '@/lib/api';

const id = () => crypto.randomUUID();
export const newItem = (more: Partial<PriceItem> = {}): PriceItem => ({ id: id(), productId: null, name: '', description: '', unit: '', price: 0, quantity: 100, listPrice: null, tiers: [], discount: 0, tax: 0, every: 'once', optional: false, choice: '', on: true, editable: false, min: 100, max: 10_000, ...more });
/** A bundle is one line at the bundle's price. Its parts are named in the description. */
export const itemFrom = (p: ProductDto, all: ProductDto[]): PriceItem => { const parts = p.parts.map((x) => `${qty(x.quantity)} × ${all.find((y) => y.id === x.productId)?.name ?? 'item'}`).join(', '); return newItem({ productId: p.id, name: p.name, description: [p.description, parts && `Includes ${parts}`].filter(Boolean).join('\n').slice(0, 1000), unit: p.unit, price: p.price, listPrice: p.price, tiers: p.tiers, tax: p.tax, every: p.every }); };
export const newBlock: Record<Exclude<Block['type'], 'image'>, () => Block> = {
  text: () => ({ id: id(), type: 'text', doc: plainDoc('') }), pricing: (): PricingBlock => ({ id: id(), type: 'pricing', title: 'Prices', items: [newItem()], discount: 0 }),
  table: () => ({ id: id(), type: 'table', header: true, rows: [['', '', ''], ['', '', ''], ['', '', '']] }), video: () => ({ id: id(), type: 'video', url: '', title: '' }), pagebreak: () => ({ id: id(), type: 'pagebreak' }), embed: () => ({ id: id(), type: 'embed', url: '', title: '' }),
  calculator: () => ({ id: id(), type: 'calculator', title: 'What this could save you', inputs: [{ id: id(), label: 'Hours spent on this each week', value: 500, max: 4000, unit: 'hours' }, { id: id(), label: 'Cost of one hour', value: 4000, max: 20_000, unit: '' }], results: [{ label: 'Cost in a year', formula: 'A * B * 52', show: 'money' }] }),
  columns: () => ({ id: id(), type: 'columns', columns: [[{ id: id(), type: 'text', doc: headingDoc(3, 'First', '') }], [{ id: id(), type: 'text', doc: headingDoc(3, 'Second', '') }]] }),
};
/** A copy needs its own ids, or two blocks would share comments and choices. */
export const freshBlock = (b: Block): Block => { const x = { ...structuredClone(b), id: id() } as Block; if (x.type === 'columns') x.columns = x.columns.map((c) => c.map((y) => ({ ...y, id: id() }))); if (x.type === 'calculator') x.inputs = x.inputs.map((i) => ({ ...i, id: id() })); if (x.type === 'pricing') x.items = x.items.map((i) => ({ ...i, id: id() })); return x; };

/** The content of a draft. Saved shortly after each change, once everything entered so far is valid. */
export function useProposalDraft(start: ProposalDetailDto, onSaved: (p: ProposalDetailDto) => void) {
  const [content, setContent] = useState<ProposalContent>(start.content), [shared, setShared] = useState(start.shared), [saving, setSaving] = useState(false), [problem, setProblem] = useState<{ message: string; conflict: boolean } | null>(null);
  const [epoch, setEpoch] = useState(0); // changes when the text was replaced from outside, so the text boxes start again
  const now = { content, shared }, state = useRef(now); if (state.current.content !== content || state.current.shared !== shared) state.current = now;
  const saved = useRef(state.current), revision = useRef(start.revision), running = useRef<Promise<void> | null>(null), done = useRef(onSaved); done.current = onSaved;
  const flush = useCallback((): Promise<void> => {
    if (running.current) return running.current;
    if (saved.current === state.current) return Promise.resolve();
    const run = (async () => {
      setSaving(true);
      try {
        while (saved.current !== state.current) {
          const sending = state.current, parsed = proposalContent.safeParse(sending.content);
          if (!parsed.success) throw new ApiError(422, 'NOT_VALID', 'Fix the marked parts first.');
          const next = await api<ProposalDetailDto>(`/proposals/${start.id}`, { method: 'PUT', body: { revision: revision.current, content: parsed.data, shared: sending.shared } });
          revision.current = next.revision; saved.current = sending; done.current(next);
        }
        setProblem(null);
      } catch (e) { if (!(e instanceof ApiError && e.code === 'NOT_VALID')) setProblem({ message: errorMessage(e), conflict: e instanceof ApiError && e.status === 409 }); throw e; }
      finally { setSaving(false); }
    })().finally(() => { running.current = null; });
    return (running.current = run);
  }, [start.id]);
  useEffect(() => { if (state.current === saved.current || problem?.conflict) return; const t = setTimeout(() => void flush().catch(() => {}), 700); return () => clearTimeout(t); }, [content, shared, flush, problem?.conflict]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (saved.current !== state.current) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('beforeunload', warn); void flush().catch(() => {}); };
  }, [flush]);
  /** Takes over a state that the server made, such as a restored version. */
  const replace = useCallback((p: ProposalDetailDto) => { revision.current = p.revision; const next = { content: p.content, shared: p.shared }; state.current = next; saved.current = next; setContent(p.content); setShared(p.shared); setProblem(null); setEpoch((e) => e + 1); done.current(p); }, []);
  const parsed = proposalContent.safeParse(content), errors: Record<string, string> = {};
  if (!parsed.success) for (const i of parsed.error.issues) errors[i.path.join('.')] ??= i.message;
  return {
    content, shared, setShared, revision, flush, replace, epoch, errors, problem, valid: parsed.success,
    set: useCallback((p: Partial<ProposalContent>) => setContent((c) => ({ ...c, ...p })), []), setBlocks: useCallback((f: (b: Block[]) => Block[]) => setContent((c) => ({ ...c, blocks: f(c.blocks) })), []),
    saveText: problem ? problem.message : !parsed.success ? 'Fix the marked parts to save' : saving ? 'Saving' : 'All changes saved',
  };
}
export type ProposalDraft = ReturnType<typeof useProposalDraft>;
