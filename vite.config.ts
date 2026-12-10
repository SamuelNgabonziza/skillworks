import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
import { loadEnv, type Plugin } from 'vite'

export function normalizePublicSiteUrl(value: string | undefined): string | undefined {
  if (!value) return undefined
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error('PUBLIC_SITE_URL must be an absolute HTTPS origin.')
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash)
    throw new Error('PUBLIC_SITE_URL must be an HTTPS origin without a path, query or fragment.')
  return url.origin
}

export function buildPublicSitemap(siteUrl: string): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    `  <url><loc>${siteUrl}/</loc></url>`,
    '</urlset>',
    '',
  ].join('\n')
}

function publicMetadataPlugin(siteUrl: string | undefined): Plugin {
  return {
    name: 'skillworks-public-metadata',
    apply: 'build',
    transformIndexHtml(html) {
      if (!siteUrl) return html
      const base = [
        `<link rel="canonical" href="${siteUrl}/" />`,
        `<meta property="og:url" content="${siteUrl}/" />`,
        `<meta property="og:image" content="${siteUrl}/images/furniture-workshop.webp" />`,
        '<meta property="og:image:alt" content="A furniture maker repairing a woven chair in a workshop" />',
        `<meta name="twitter:image" content="${siteUrl}/images/furniture-workshop.webp" />`,
      ].join('\n    ')
      return html.replace('</head>', `    ${base}\n  </head>`)
    },
    async closeBundle() {
      if (!siteUrl) return
      await writeFile(resolve(process.cwd(), 'dist', 'sitemap.xml'), buildPublicSitemap(siteUrl), 'utf8')
      const robotsPath = resolve(process.cwd(), 'dist', 'robots.txt')
      const robots = await readFile(robotsPath, 'utf8')
      const sitemapLine = `Sitemap: ${siteUrl}/sitemap.xml`
      if (!robots.split(/\r?\n/).some((line) => line.startsWith('Sitemap:')))
        await writeFile(robotsPath, `${robots.trimEnd()}\n${sitemapLine}\n`, 'utf8')
    },
  }
}

export default defineConfig(({ mode }) => {
  const publicEnv = loadEnv(mode, process.cwd(), 'PUBLIC_')
  const siteUrl = normalizePublicSiteUrl(publicEnv.PUBLIC_SITE_URL ?? process.env.PUBLIC_SITE_URL)
  return {
    plugins: [react(), tailwindcss(), publicMetadataPlugin(siteUrl)],
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'supabase', test: /node_modules[\\/]@supabase/ },
              { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|scheduler)/ },
            ],
          },
        },
      },
    },
    test: {
      include: ['tests/unit/**/*.test.ts'],
      environment: 'node',
    },
  }
})
