import type { APIRoute } from 'astro';
import { SEO_PAGE_LIST } from '../data/seoPages';
import { absoluteUrl } from '../lib/site';

export const GET: APIRoute = () => {
  const lastmod = new Date().toISOString().split('T')[0];

  const urls = [
    { loc: absoluteUrl('/'), priority: '1.0', changefreq: 'weekly' },
    ...SEO_PAGE_LIST.map((p) => ({
      loc: absoluteUrl(`/${p.slug}`),
      priority: '0.9',
      changefreq: 'monthly',
    })),
    { loc: absoluteUrl('/about'), priority: '0.5', changefreq: 'yearly' },
    { loc: absoluteUrl('/privacy'), priority: '0.4', changefreq: 'yearly' },
    { loc: absoluteUrl('/contact'), priority: '0.4', changefreq: 'yearly' },
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
};
