import { readFile, writeFile } from 'node:fs/promises';
const pages = JSON.parse(await readFile('src/pages.json', 'utf8'));
const base = 'https://birthday-museum-six.vercel.app';
const template = await readFile('dist/index.html', 'utf8');
const entries = Object.entries(pages);
const links = entries
  .map(
    ([code, page]) => `<link rel="alternate" hreflang="${code}" href="${base}${page.path}">`,
  )
  .join('\n');
const nav = entries
  .map(
    ([code, page]) =>
      `<a href="${page.path}" lang="${code}">${{ az: 'Azərbaycan dili', en: 'English', tr: 'Türkçe' }[code]}</a>`,
  )
  .join(' · ');
for (const [code, page] of entries) {
  const { title, name, description, locale, path, intro } = page;
  const url = base + path;
  const image = base + '/preview-' + code + '.jpg';
  const data = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name,
    description,
    url,
    inLanguage: code,
    applicationCategory: 'EntertainmentApplication',
    operatingSystem: 'Web',
    image,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
  };
  const head = `<title>${title}</title>
<meta name="description" content="${description}">
<meta name="theme-color" content="#321f26">
<link rel="canonical" href="${url}">
${links}
<link rel="alternate" hreflang="x-default" href="${base}/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${name}">
<meta property="og:locale" content="${locale}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${intro}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${image}">
<script type="application/ld+json">${JSON.stringify(data)}</script>`;
  const content = `<main class="setup entrance"><section><h1>${name}</h1><p class="intro">${intro}</p><nav>${nav}</nav></section></main>`;
  const html = template
    .replace('lang="az"', 'lang="' + code + '"')
    .replace(/<title>.*?<\/title>/, head)
    .replace('<div id="root"></div>', '<div id="root">' + content + '</div>');
  if (!html.includes(content) || !html.includes(head))
    throw Error('Missing metadata or introduction');
  await writeFile('dist/' + (code === 'az' ? 'index.html' : path.slice(1)), html);
}
await writeFile(
  'dist/sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map(([, page]) => '<url><loc>' + base + page.path + '</loc></url>').join('\n')}
</urlset>`,
);
