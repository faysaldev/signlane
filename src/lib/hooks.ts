'use client';
import type { ContactDto, DocumentListDto, EnvelopeListDto, FolderDto, FolderKind, GroupDto, InboxItemDto, NotificationDto, ProposalListDto, ReviewDto, SalesSettingsDto, SignatureDto, TeamDto, UserDto } from '@/shared';
import useSWR, { mutate } from 'swr';
import { api } from './api';
export const useMe = () => useSWR<UserDto>('/me', api);
export const useSignatures = () => useSWR<{ items: SignatureDto[] }>('/signatures', api, { revalidateOnFocus: false });
export function useDocuments(params: Record<string, string | number | undefined>) {
  const q = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (v === undefined || v === '' ? [] : [[k, String(v)]])));
  return useSWR<DocumentListDto>(`/documents?${q}`, api, {
    keepPreviousData: true,
    refreshInterval: (d) => (d?.items.some((i) => i.status === 'PROCESSING') ? 1500 : 0),
  });
}
export const refreshDocuments = () => mutate((k) => typeof k === 'string' && k.startsWith('/documents?'));

export const useEnvelopes = (params: Record<string, string | number | undefined>) => useSWR<EnvelopeListDto>(`/envelopes?${new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (v === undefined || v === '' ? [] : [[k, String(v)]])))}`, api, { keepPreviousData: true });
export const refreshEnvelopes = () => { void refreshDocuments(); return mutate((k) => typeof k === 'string' && k.startsWith('/envelopes?')); };
export const useFolders = (kind: FolderKind) => useSWR<{ items: FolderDto[] }>(`/folders?kind=${kind}`, api);
export const useTags = () => useSWR<{ items: string[] }>('/tags', api);
export const useContacts = (on: boolean) => useSWR<{ items: ContactDto[]; total: number }>(on ? '/contacts?pageSize=100' : null, api, { revalidateOnFocus: false });
export const useGroups = (on: boolean) => useSWR<{ items: GroupDto[] }>(on ? '/groups' : null, api, { revalidateOnFocus: false });
export const useInbox = () => useSWR<{ items: InboxItemDto[] }>('/inbox', api, { refreshInterval: 30_000 });
export const useNotifications = () => useSWR<{ items: NotificationDto[] }>('/notifications', api, { refreshInterval: 15_000 });

export const useProposals = (params: Record<string, string | number | undefined>) => useSWR<ProposalListDto>(`/proposals?${new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (v === undefined || v === '' ? [] : [[k, String(v)]])))}`, api, { keepPreviousData: true, refreshInterval: 10_000 });
export const useReviews = (on: boolean) => useSWR<{ items: ReviewDto[] }>(on ? '/reviews' : null, api, { refreshInterval: 30_000 });
export const refreshProposals = () => { void mutate('/reviews'); return mutate((k) => typeof k === 'string' && k.startsWith('/proposals?')); };
export const useTeam = (on = true) => useSWR<TeamDto>(on ? '/team' : null, api, { revalidateOnFocus: false });
export const useSales = (on = true) => useSWR<SalesSettingsDto>(on ? '/sales/settings' : null, api, { revalidateOnFocus: false });
