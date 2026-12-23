import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site';
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = await siteUrl();
  return ['', '/pricing', '/help', '/faq', '/security', '/about', '/contact', '/verify'].map((p) => ({ url: `${base}${p}` }));
}
