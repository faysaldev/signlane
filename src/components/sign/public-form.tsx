'use client';
import { type PublicFormDto, startWebFormBody } from '@/shared';
import { useState } from 'react';
import useSWR from 'swr';
import { Folder, SignaturePaper } from '@/components/art/folder';
import { useBrandColor } from '@/components/brand';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { Button } from '@/components/ui/button';
import { api, ApiError, errorMessage, json } from '@/lib/api';
import { Card } from './sign-screen';

export function PublicForm({ slug }: { slug: string }) {
  const { data, error, mutate } = useSWR<PublicFormDto>(`/public/forms/${slug}`, api, { revalidateOnFocus: false, shouldRetryOnError: false });
  const [sentTo, setSentTo] = useState('');
  const f = useZodForm(startWebFormBody, async (body) => { await api(`/public/forms/${slug}`, json(body)); setSentTo(body.email); });
  useBrandColor(data?.brand);
  if (error && !data) { const gone = error instanceof ApiError && [400, 404, 409, 410].includes(error.status); return <Card art={<Folder tone="blue" />} title={gone ? 'This form is closed' : 'We could not open this form'}><p>{gone ? 'Ask the person who sent you here for a new link.' : errorMessage(error)}</p>{!gone && <Button onClick={() => void mutate()}>Try again</Button>}</Card>; }
  if (!data) return <main id="main" className="h-dvh animate-pulse bg-tile" aria-label="Loading" />;
  if (sentTo) return <Card brand={data.brand} art={<Folder tone="teal" />} title="Check your inbox"><p>We sent a private link to <strong className="break-all font-medium text-foreground">{sentTo}</strong>. Open it to fill in and sign {data.title}.</p><Button variant="ghost" onClick={() => setSentTo('')}>Use another email</Button></Card>;
  return (
    <Card brand={data.brand} art={<Folder tone="orange" papers={<SignaturePaper />} />} title={data.title}>
      <p className="whitespace-pre-line">{data.intro || `${data.sender} asks you to fill in and sign this.`}</p>
      <form onSubmit={f.onSubmit} noValidate className="w-full max-w-sm space-y-4 text-left text-foreground"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Your name" name="name" autoComplete="name" error={f.errors.name} /><FormField label="Your email" name="email" type="email" autoComplete="email" hint="We send your private link here" error={f.errors.email} /><SubmitButton busy={f.busy}>Email me the link</SubmitButton></form>
    </Card>
  );
}
