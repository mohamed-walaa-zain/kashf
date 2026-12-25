import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'كشف: احجز وتابع دورك', short_name: 'كشف', lang: 'ar', dir: 'rtl', start_url: '/', display: 'standalone',
    background_color: '#e9eef2', theme_color: '#1d3f94', categories: ['medical', 'health'],
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-mask.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [{ name: 'احجز', url: '/book' }, { name: 'دوري', url: '/turn' }],
  };
}
