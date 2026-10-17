import { chromium } from 'playwright';
import handlebars from 'handlebars';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { HandoverDocument } from '../schema/handover.schema.js';
import { HandoverStorage } from '../state/storage.js';

// Registrar helpers útiles para Handlebars
handlebars.registerHelper('eq', (a, b) => a === b);
handlebars.registerHelper('inc', (value) => Number(value) + 1);

function escapeHtml(str: string): string {
  return str.replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m] || m);
}

export interface RenderOptions {
  isDraft?: boolean;
}

export async function renderAllPdfs(
  doc: HandoverDocument,
  storage: HandoverStorage,
  options: RenderOptions = {}
) {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  // Resolución de templates compatible con tsup y npx
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  let templatesDir = path.join(__dirname, 'templates');
  try {
    await fs.access(templatesDir);
  } catch {
    templatesDir = __dirname;
  }
  const stylesCss = await fs.readFile(path.join(templatesDir, 'styles.css'), 'utf-8');

  async function compileToPdf(templateName: string, data: any, outputFilename: string) {
    const templateHtml = await fs.readFile(path.join(templatesDir, `${templateName}.hbs`), 'utf-8');
    const template = handlebars.compile(templateHtml);
    const bodyContent = template({ ...data, isDraft: options.isDraft });

    const fullHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>${escapeHtml(data.project?.name || 'Documento')}</title>
          <style>${stylesCss}</style>
        </head>
        <body>
          ${options.isDraft ? '<div class="watermark-draft">BORRADOR</div>' : ''}
          ${bodyContent}
        </body>
      </html>
    `;

    await page.setContent(fullHtml, { waitUntil: 'domcontentloaded' });

    const outputPath = path.join(storage.paths.distDir, outputFilename);
    await page.pdf({
      path: outputPath,
      format: 'A4',
      printBackground: true,
      tagged: true,       // PDF accesible
      outline: true,      // Marcadores jerárquicos navegables
      preferCSSPageSize: true,
      margin: { top: '24mm', bottom: '24mm', left: '20mm', right: '20mm' },
      displayHeaderFooter: true,
      headerTemplate: `<div style="font-size: 8pt; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #64748b; width: 100%; display: flex; justify-content: space-between; align-items: center; padding: 0 20mm 4px 20mm; border-bottom: 1px solid #e2e8f0;">
        <span style="font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #334155;">${escapeHtml(doc.project.name)}</span>
        <span>v${escapeHtml(doc.project.version)} &bull; ${escapeHtml(doc.project.codeName)}</span>
      </div>`,
      footerTemplate: `<div style="font-size: 8pt; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #64748b; width: 100%; display: flex; justify-content: space-between; align-items: center; padding: 4px 20mm 0 20mm; border-top: 1px solid #e2e8f0;">
        <span>Documentación estructurada conforme a directrices ISO/IEC/IEEE 26514</span>
        <span style="font-weight: 700;">Página <span class="pageNumber"></span> de <span class="totalPages"></span></span>
      </div>`
    });

    return outputPath;
  }

  try {
    // 1. Renderizar Acta de Conformidad
    const actaPdf = await compileToPdf('acta-conformidad', doc, '01_Acta_Entrega_Conformidad.pdf');

    // 2. Renderizar Runbook de Despliegue
    const runbookPdf = await compileToPdf('runbook-deploy', doc, '02_Runbook_Despliegue_Operacion.pdf');

    // 3. Preparar capturas optimizadas y redimensionadas en Base64 para el Manual
    const workflowsWithImages = await Promise.all(
      doc.workflows.map(async (wf) => ({
        ...wf,
        steps: await Promise.all(
          wf.steps.map(async (s) => {
            let screenshotBase64 = null;
            if (s.screenshotPath) {
              const absPath = path.resolve(storage.paths.rootDir, s.screenshotPath);
              try {
                const buffer = await sharp(absPath)
                  .resize({ width: 1280, withoutEnlargement: true })
                  .png({ quality: 85, compressionLevel: 6 })
                  .toBuffer();
                screenshotBase64 = `data:image/png;base64,${buffer.toString('base64')}`;
              } catch {
                screenshotBase64 = null;
              }
            }
            return {
              ...s,
              screenshotBase64,
              isPending: s.status === 'PENDING_CAPTURE'
            };
          })
        )
      }))
    );

    const manualPdf = await compileToPdf('manual-iso26514', {
      ...doc,
      workflows: workflowsWithImages
    }, '03_Manual_Usuario_ISO26514.pdf');

    return {
      acceptancePdf: actaPdf,
      runbookPdf: runbookPdf,
      manualPdf: manualPdf
    };
  } finally {
    await browser.close();
  }
}
