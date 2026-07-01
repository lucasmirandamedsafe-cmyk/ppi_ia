import { NextResponse } from 'next/server'
import { existsSync } from 'fs'
import puppeteer from 'puppeteer-core'

// Renderiza o HTML do relatório/revista em PDF A4 (usa o Chrome/Chromium do sistema).
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Resolve o executável do Chrome: env explícita → caminhos comuns por SO.
function resolveChrome(): string | undefined {
  const envPath = process.env.PUPPETEER_EXECUTABLE_PATH || process.env.CHROME_PATH
  if (envPath && existsSync(envPath)) return envPath
  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ]
  return candidates.find(p => existsSync(p))
}

export async function POST(req: Request) {
  try {
    const { html, filename } = (await req.json()) as { html?: string; filename?: string }
    if (!html) return NextResponse.json({ error: 'HTML ausente' }, { status: 400 })

    const executablePath = resolveChrome()
    if (!executablePath) {
      return NextResponse.json(
        { error: 'Chrome não encontrado no servidor. Defina PUPPETEER_EXECUTABLE_PATH.' },
        { status: 500 },
      )
    }

    // Base para resolver URLs relativas (ex.: /logo-pacto-colorida.png de /public).
    const origin = new URL(req.url).origin
    const htmlComBase = html.includes('<base ')
      ? html
      : html.replace('<head>', `<head><base href="${origin}/">`)

    const browser = await puppeteer.launch({
      executablePath,
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    })
    try {
      const page = await browser.newPage()
      await page.setContent(htmlComBase, { waitUntil: 'networkidle0' })
      // Garante que webfonts terminem de carregar antes de gerar o PDF.
      await page.evaluateHandle('document.fonts.ready')
      const pdf = await page.pdf({
        format: 'A4',
        printBackground: true,
        preferCSSPageSize: true,
        margin: { top: '0', right: '0', bottom: '0', left: '0' },
      })
      return new NextResponse(Buffer.from(pdf), {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${(filename || 'relatorio').replace(/[^\w.-]/g, '_')}.pdf"`,
          'Cache-Control': 'no-store',
        },
      })
    } finally {
      await browser.close()
    }
  } catch (err) {
    console.error('[/api/export-pdf]', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro ao gerar PDF' }, { status: 500 })
  }
}
