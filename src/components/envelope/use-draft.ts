'use client';
import { displayName, type EnvelopeDetailDto, type RecipientDto, type RecipientInput, saveEnvelopeBody } from '@/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api, errorMessage } from '@/lib/api';

export interface DraftPerson extends RecipientInput { key: string }
export interface Draft { title: string; message: string; expiryDays: number; reminderDays: number | null; people: DraftPerson[]; shared: boolean; folderId: string | null; tags: string[] }
export const newPerson = (step: number, more: Partial<DraftPerson> = {}): DraftPerson => ({ key: crypto.randomUUID(), id: null, name: '', email: '', role: 'SIGNER', step, emailCode: false, roleName: '', inPerson: false, groupId: null, delayHours: 0, condition: null, hiddenDocumentIds: [], language: 'en', phone: '', delivery: 'EMAIL', smsCode: false, idCheck: false, witness: false, ...more });
export const nameOfPerson = (p: DraftPerson) => displayName(p);
const fromDto = ({ id, name, email, role, step, emailCode, roleName, inPerson, groupId, delayHours, condition, hiddenDocumentIds, language, phone, delivery, smsCode, idCheck, witness }: RecipientDto): DraftPerson => ({ key: id, id, name: groupId ? '' : name, email, role, step, emailCode, roleName, inPerson, groupId, delayHours, condition, hiddenDocumentIds, language, phone, delivery, smsCode, idCheck, witness });
/** Witnesses are managed by the server, so they are not part of the draft. */
const listed = (all: RecipientDto[]) => all.filter((r) => !r.witnessForId);
const blank = (p: DraftPerson) => !p.name.trim() && !p.email.trim() && !p.roleName.trim() && !p.groupId;

/** The people and settings of an envelope. Saved shortly after each change, once everything entered so far is valid. */
export function useDraft(env: EnvelopeDetailDto, onSaved: (e: EnvelopeDetailDto) => void) {
  const [draft, setDraft] = useState<Draft>(() => ({ title: env.title, message: env.message, expiryDays: env.expiryDays, reminderDays: env.reminderDays, people: env.recipients.length ? listed(env.recipients).map(fromDto) : [newPerson(1, env.status === 'TEMPLATE' ? { roleName: 'Signer' } : {})], shared: env.shared, folderId: env.folderId, tags: env.tags }));
  const template = env.status === 'TEMPLATE';
  const [problem, setProblem] = useState<{ message: string; conflict: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const latest = useRef(draft); latest.current = draft;
  const saved = useRef(draft), revision = useRef(env.revision), ids = useRef(new Map<string, string>()), running = useRef<Promise<void> | null>(null), done = useRef(onSaved); done.current = onSaved;

  const parse = (d: Draft) => {
    const { people: all, ...settings } = d, people = all.filter((p) => !blank(p));
    const parsed = saveEnvelopeBody.safeParse({ ...settings, shared: template ? settings.shared : undefined, revision: revision.current, recipients: people.map(({ key, ...p }) => ({ ...p, id: p.id ?? ids.current.get(key) ?? null })) });
    const errors: Record<string, string> = {};
    if (!parsed.success) for (const i of parsed.error.issues) { const [a, n, f] = i.path; errors[a === 'recipients' && typeof n === 'number' ? `${people[n]!.key}.${String(f)}` : String(a)] ??= i.message; }
    return { body: parsed.data, errors, people };
  };
  const flush = useCallback((): Promise<void> => {
    if (running.current) return running.current;
    if (saved.current === latest.current) return Promise.resolve();
    const run = (async () => {
      setSaving(true);
      try {
        while (saved.current !== latest.current) {
          const sending = latest.current, { body, people } = parse(sending);
          if (!body) return;
          const next = await api<EnvelopeDetailDto>(`/envelopes/${env.id}`, { method: 'PUT', body });
          revision.current = next.revision; saved.current = sending;
          const now = listed(next.recipients); people.forEach((p, i) => ids.current.set(p.key, now[i]!.id));
          done.current(next);
        }
        setProblem(null);
      } catch (e) { setProblem({ message: errorMessage(e), conflict: e instanceof ApiError && e.status === 409 }); throw e; }
      finally { setSaving(false); }
    })().finally(() => { running.current = null; });
    running.current = run;
    return run;
  }, [env.id]);
  useEffect(() => {
    if (draft === saved.current || problem?.conflict) return;
    const t = setTimeout(() => void flush().catch(() => {}), 700);
    return () => clearTimeout(t);
  }, [draft, flush, problem?.conflict]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (saved.current !== latest.current) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('beforeunload', warn); void flush().catch(() => {}); };
  }, [flush]);
  const { errors } = parse(draft);
  // Allowed while drafting, but needed before sending.
  const gaps: Record<string, string> = {};
  if (!template) for (const p of draft.people) if (!blank(p) && !p.groupId) { if (!p.name.trim()) gaps[`${p.key}.name`] = 'Enter a name'; if (!p.email.trim() && !p.inPerson) gaps[`${p.key}.email`] = 'Enter an email address'; }
  return { draft, gaps, template, idOf: (key: string) => ids.current.get(key) ?? null, set: (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch })), errors, flush, problem, revision, saveText: problem ? problem.message : saving ? 'Saving' : Object.keys(errors).length ? 'Fix the marked fields to save' : 'All changes saved' };
}
export type DraftState = ReturnType<typeof useDraft>;
