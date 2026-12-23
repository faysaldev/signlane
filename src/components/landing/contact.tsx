'use client';
import { CONTACT_TOPICS, writeToUsBody } from '@/shared';
import { useId, useState } from 'react';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { api, json } from '@/lib/api';

const box = 'w-full rounded-lg border border-input bg-panel px-3 text-base shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm';
export function ContactForm() {
  const id = useId(), [sentTo, setSentTo] = useState('');
  const f = useZodForm(writeToUsBody, async (body) => { await api('/public/contact', json(body)); setSentTo(body.email); });
  if (sentTo) return <div role="status" className="space-y-4 rounded-card bg-white p-8 text-center shadow-soft"><h2 className="text-2xl">Message sent</h2><p className="text-muted-foreground">We will answer to <strong className="break-all font-medium text-foreground">{sentTo}</strong>.</p><Button variant="outline" onClick={() => setSentTo('')}>Write another message</Button></div>;
  return (
    <form onSubmit={f.onSubmit} noValidate className="space-y-5 rounded-card bg-white p-6 shadow-soft sm:p-8">
      <FormProblem>{f.problem?.message}</FormProblem>
      <FormField label="Name" name="name" autoComplete="name" error={f.errors.name} />
      <FormField label="Email" name="email" type="email" autoComplete="email" error={f.errors.email} />
      <div className="space-y-2"><Label htmlFor={`${id}-topic`}>What is it about?</Label><select id={`${id}-topic`} name="topic" className={`h-11 ${box}`}>{Object.entries(CONTACT_TOPICS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      <div className="space-y-2"><Label htmlFor={`${id}-message`}>Message</Label><textarea id={`${id}-message`} name="message" rows={6} maxLength={4000} aria-invalid={!!f.errors.message} aria-describedby={`${id}-note`} className={`py-2 ${box}`} /><p id={`${id}-note`} className={f.errors.message ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>{f.errors.message ?? 'Please do not send passwords or signing links.'}</p></div>
      <SubmitButton busy={f.busy}>Send message</SubmitButton>
    </form>
  );
}
