import { outlookManifest } from '@/lib/manifests';
export const dynamic = 'force-dynamic';
export const GET = () => new Response(outlookManifest(), { headers: { 'content-type': 'application/xml; charset=utf-8', 'content-disposition': 'attachment; filename="signlane-outlook.xml"' } });
