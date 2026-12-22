import { toast } from 'sonner';
import { api, errorMessage, json } from '@/lib/api';
export async function openPdf(path: string) { try { window.location.assign((await api<{ url: string }>(path, json())).url); } catch (e) { toast.error(errorMessage(e)); } }
