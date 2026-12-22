import { APP_NAME } from '@/shared';
import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME, short_name: APP_NAME, description: 'Sign documents and follow every step.', id: '/dashboard', start_url: '/dashboard', scope: '/', display: 'standalone', background_color: '#F2F2ED', theme_color: '#F2F2ED',
    icons: [{ src: '/icons/192.png', sizes: '192x192', type: 'image/png' }, { src: '/icons/512.png', sizes: '512x512', type: 'image/png' }, { src: '/icons/maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
    shortcuts: [{ name: 'To sign', url: '/inbox' }, { name: 'Agreements', url: '/envelopes' }],
  };
}
