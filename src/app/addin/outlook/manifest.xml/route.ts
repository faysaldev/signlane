import { outlookManifest } from '@/lib/manifests';
import { siteUrl } from '@/lib/site';
export const dynamic = 'force-dynamic';
export const GET = async () => new Response(outlookManifest(await siteUrl()), { headers: { 'content-type': 'application/xml; charset=utf-8', 'content-disposition': 'attachment; filename="signlane-outlook.xml"' } });
