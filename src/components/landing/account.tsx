'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import useSWR from 'swr';
import type { UserDto } from '@/shared';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '@/lib/api';
import { SEEN } from '@/lib/theme';

/** The way in. Only a browser that was logged in before asks who it is, so other visitors cause no extra request. */
export function HeaderAccount() {
  const [ask, setAsk] = useState(false);
  useEffect(() => { try { setAsk(!!localStorage.getItem(SEEN)); } catch { /* storage can be switched off */ } }, []);
  const { data, error } = useSWR<UserDto>(ask ? '/me' : null, api, { revalidateOnFocus: false, shouldRetryOnError: false });
  useEffect(() => { if (error instanceof ApiError && error.status === 401) try { localStorage.removeItem(SEEN); } catch { /* nothing was stored */ } }, [error]);
  return <Button asChild variant="dark">{data && !error ? <Link href="/dashboard">Open app</Link> : <Link href="/login">Log in</Link>}</Button>;
}
