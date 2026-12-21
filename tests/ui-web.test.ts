import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { build, preview, type PreviewServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NewReviewRequest, StateResponse } from '../src/ui/contract';

// La interfaz web (ui/) compilada y servida con los datos de ui/fixtures, vista en un Chromium real.

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configFile = path.join(raiz, 'ui', 'vite.config.ts');
const capturas = process.env.HANDOVER_UI_SHOTS ? path.resolve(process.env.HANDOVER_UI_SHOTS) : null;

let salida: string;
let servidor: PreviewServer;
let base: string;
let browser: Browser;

beforeAll(async () => {
  salida = mkdtempSync(path.join(tmpdir(), 'handover-ui-'));
  await build({ configFile, logLevel: 'silent', build: { outDir: salida, emptyOutDir: true } });
  servidor = await preview({ configFile, logLevel: 'silent', build: { outDir: salida }, preview: { host: '127.0.0.1', port: 0, strictPort: false } });
  base = servidor.resolvedUrls?.local[0] ?? '';
  browser = await chromium.launch();
}, 120_000);

afterAll(async () => {
  await browser?.close();
  servidor?.httpServer.closeAllConnections?.();
  await servidor?.close();
  if (salida) rmSync(salida, { recursive: true, force: true });
}, 60_000);

const problemas = new WeakMap<Page, string[]>();

async function abrir(ancho: number, ruta = '#/mesa', alto = 900): Promise<{ page: Page; ctx: BrowserContext }> {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: alto }, locale: 'es-PE' });
  const page = await ctx.newPage();
  const lista: string[] = [];
  problemas.set(page, lista);
  page.on('pageerror', (e) => lista.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') lista.push(`console: ${m.text()}`);
  });
  await page.goto(`${base}${ruta}`);
  return { page, ctx };
}

async function esperarMesa(page: Page): Promise<void> {
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.locator('.fila[role="option"]').first().waitFor();
}

const sinDesborde = (page: Page) =>
  page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }));

describe('interfaz web: mesa de entrega', () => {
  it('estampa el sello con el commit, muestra el veredicto y los tres grupos con su cuenta', async () => {
    const { page, ctx } = await abrir(1440);
    await esperarMesa(page);

    const sello = page.getByRole('img', { name: /Sello de la entrega: con 25 observaciones, commit 55dc362/ });
    await sello.waitFor();
    expect(await sello.locator('textPath').textContent()).toContain('COMMIT 55DC362B70E0');
    expect(await sello.locator('textPath').textContent()).toContain('APPEXPLORER V2.0');
    expect(await sello.locator('.impresion.fantasma').count()).toBe(0);

    expect((await page.getByRole('heading', { level: 1 }).textContent())?.replace(/\u00a0/g, ' ')).toBe('Puedes entregar, pero quedan 25 observaciones por cerrar');
    expect(await page.locator('.anclaje').textContent()).toContain('55dc362');
    expect(await page.locator('.anclaje').textContent()).toContain('El código no cambió desde entonces');

    for (const [nombre, cuenta] of [['Te toca a ti', '10'], ['Le toca al agente', '9'], ['Lo resuelve el kit', '6']]) {
      const h = page.getByRole('heading', { level: 2, name: new RegExp(`^${nombre}`) });
      expect(await h.locator('.n-grupo').textContent()).toBe(cuenta);
    }
    expect(await page.locator('.actas tbody tr').count()).toBe(6);
    expect(await page.locator('.folios li').count()).toBe(6);
    expect(problemas.get(page)).toEqual([]);
    await ctx.close();
  });

  it('al elegir una fila, la anotación sigue a la fila y muestra el fragmento del archivo', async () => {
    const { page, ctx } = await abrir(1440);
    await esperarMesa(page);
    const nota = page.locator('.margen .nota');
    await page.locator('.margen .fragmento .linea.foco').waitFor();
    expect(await nota.locator('.ref').textContent()).toBe('pruebas-aceptacion/manual.md:53');
    expect(await nota.locator('.linea.foco').textContent()).toContain('Probador de flujos públicos');
    const arriba = await nota.evaluate((n) => n.getBoundingClientRect().top);

    await page.locator('.fila[role="option"]').nth(1).click();
    await page.locator('.margen .ref', { hasText: 'notas-version/manual.md:38' }).waitFor();
    expect(await nota.locator('.linea.foco').textContent()).toContain('token de Mapbox');
    expect(await nota.locator('mark').textContent()).toBe('[por confirmar]');
    const fila = await page.locator('.fila[role="option"]').nth(1).evaluate((f) => f.getBoundingClientRect().top);
    await expect.poll(async () => nota.evaluate((n) => n.getBoundingClientRect().top)).not.toBe(arriba);
    await expect.poll(async () => Math.abs((await nota.evaluate((n) => n.getBoundingClientRect().top)) - fila)).toBeLessThan(12);
    await ctx.close();
  });

  it('las flechas del teclado mueven la selección entre filas', async () => {
    const { page, ctx } = await abrir(1440);
    await esperarMesa(page);
    const filas = page.locator('.fila[role="option"]');
    await filas.first().focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    expect(await filas.nth(2).getAttribute('aria-selected')).toBe('true');
    expect(await filas.first().getAttribute('aria-selected')).toBe('false');
    await page.keyboard.press('ArrowUp');
    expect(await filas.nth(1).getAttribute('aria-selected')).toBe('true');
    expect(await page.evaluate(() => document.activeElement?.getAttribute('role'))).toBe('option');
    await ctx.close();
  });

  it('guardar una respuesta envía POST /api/review con el cuerpo esperado', async () => {
    const { page, ctx } = await abrir(1440);
    let cuerpo: NewReviewRequest | null = null;
    await page.route('**/api/review', async (route) => {
      cuerpo = route.request().postDataJSON() as NewReviewRequest;
      await route.continue();
    });
    await esperarMesa(page);
    await page.locator('.margen .fragmento .linea.foco').waitFor();
    const boton = page.getByRole('button', { name: 'Guardar respuesta' });
    expect(await boton.isDisabled()).toBe(true);
    await page.getByLabel('Tu respuesta').fill('Ana Pérez, analista de QA');
    await boton.click();
    await page.getByRole('status').filter({ hasText: 'Respuesta anotada como R-' }).waitFor();
    expect(cuerpo).toMatchObject({
      kind: 'answer',
      target: { document: 'pruebas-aceptacion', file: 'documents/pruebas-aceptacion/manual.md', line: 53 },
      prompt: 'Falta el nombre del probador de flujos públicos',
      reply: 'Ana Pérez, analista de QA',
    });
    expect((cuerpo as unknown as NewReviewRequest).target.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect((cuerpo as unknown as NewReviewRequest).inboxId).toMatch(/^human-placeholder-/);
    expect(await page.getByLabel('Tu respuesta').inputValue()).toBe('');
    await ctx.close();
  });

  it('un error al guardar dice qué pasó y no borra lo escrito', async () => {
    const { page, ctx } = await abrir(1440);
    await page.route('**/api/review', (route) => route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'review.yaml cambió mientras escribías.' }) }));
    await esperarMesa(page);
    await page.getByLabel('Tu respuesta').fill('Ana');
    await page.getByRole('button', { name: 'Guardar respuesta' }).click();
    const aviso = page.getByRole('status').filter({ hasText: 'review.yaml cambió' });
    await aviso.waitFor();
    expect(await aviso.textContent()).toContain('No se guardó tu respuesta');
    expect(await page.getByLabel('Tu respuesta').inputValue()).toBe('Ana');
    await ctx.close();
  });

  it('el botón del kit lanza la acción y muestra la salida en vivo', async () => {
    const { page, ctx } = await abrir(1440);
    let accion: unknown = null;
    await page.route('**/api/actions', async (route) => {
      accion = route.request().postDataJSON();
      await route.continue();
    });
    await esperarMesa(page);
    await page.getByRole('button', { name: 'Recompilar el documento' }).click();
    await page.locator('.log').filter({ hasText: 'Documento generado.' }).waitFor();
    expect(accion).toEqual({ name: 'build', args: ['dependencias-licencias'] });
    expect(await page.locator('.log').first().textContent()).toContain('$ handover build dependencias-licencias');
    await page.getByRole('status').filter({ hasText: 'Terminó bien' }).first().waitFor();
    await ctx.close();
  });

  it('segunda impresión desplazada cuando el código cambió, y lacre cuando está bloqueado', async () => {
    const ctx1 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p1 = await ctx1.newPage();
    await p1.route('**/api/state', async (route) => {
      const res = await route.fetch();
      const s = (await res.json()) as StateResponse;
      s.seal.sameCodeTree = false;
      s.seal.head = 'aaaaaaa1234567890';
      await route.fulfill({ response: res, json: s });
    });
    await p1.goto(`${base}#/mesa`);
    await p1.locator('.sello .impresion.fantasma').waitFor({ state: 'attached' });
    expect(await p1.locator('.anclaje').textContent()).toContain('El código cambió después del commit entregado');
    expect(await p1.getByRole('img', { name: /sello/i }).getAttribute('aria-label')).toContain('el código cambió');
    await ctx1.close();

    const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p2 = await ctx2.newPage();
    await p2.route('**/api/state', async (route) => {
      const res = await route.fetch();
      const s = (await res.json()) as StateResponse;
      s.seal.state = 'blocked';
      s.seal.errors = 2;
      s.seal.blocking = 2;
      await route.fulfill({ response: res, json: s });
    });
    await p2.goto(`${base}#/mesa`);
    expect((await p2.getByRole('heading', { level: 1 }).textContent())?.replace(/\u00a0/g, ' ')).toBe('No puedes entregar: 2 errores bloquean la entrega');
    expect(await p2.locator('.sello .impresion').first().getAttribute('stroke')).toBe('#9E1B32');
    await ctx2.close();
  });

  it('vuelve a pedir el estado cuando /api/events avisa de un cambio', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    let pedidos = 0;
    await page.route('**/api/state', async (route) => {
      pedidos++;
      await route.continue();
    });
    await page.route('**/api/events', (route) =>
      route.fulfill({ status: 200, contentType: 'text/event-stream', body: 'data: {"type":"changed","areas":["state","inbox"]}\n\n' }),
    );
    await page.goto(`${base}#/mesa`);
    await expect.poll(() => pedidos, { timeout: 10_000 }).toBeGreaterThanOrEqual(2);
    await ctx.close();
  });

  it('muestra un error claro con botón para reintentar cuando falla la API', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.route('**/api/state', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"x"}' }));
    await page.goto(`${base}#/mesa`);
    const alerta = page.getByRole('alert');
    await alerta.waitFor();
    expect(await alerta.textContent()).toContain('La sesión caducó');
    expect(await alerta.getByRole('button', { name: 'Reintentar' }).count()).toBe(1);
    await ctx.close();
  });
});

describe('interfaz web: bandeja y otras secciones', () => {
  it('filtra por responsable y por documento', async () => {
    const { page, ctx } = await abrir(1440, '#/bandeja');
    await esperarMesa(page);
    expect(await page.locator('.fila[role="option"]').count()).toBe(25);
    await page.getByRole('button', { name: /^Del kit/ }).click();
    expect(await page.locator('.fila[role="option"]').count()).toBe(6);
    await page.getByRole('button', { name: /^Todos/ }).click();
    await page.getByLabel('Documento').selectOption('pruebas-aceptacion');
    const n = await page.locator('.fila[role="option"]').count();
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(25);
    expect(await page.locator('.anclaje').textContent()).toBe(`Mostrando ${n} de 25 pendientes`);
    await page.getByRole('button', { name: /^Te tocan a ti/ }).click();
    await page.getByLabel('Documento').selectOption('dependencias-licencias');
    await page.locator('.fila[role="option"]').first().waitFor();
    // Filtros sin resultados: estado vacío con salida.
    await page.getByRole('button', { name: /^Del kit/ }).click();
    await page.getByLabel('Documento').selectOption('diccionario-datos');
    await page.getByText('Ningún pendiente coincide con estos filtros').waitFor();
    await page.getByRole('button', { name: 'Quitar los filtros' }).click();
    expect(await page.locator('.fila[role="option"]').count()).toBe(25);
    await ctx.close();
  });

  it('un pendiente del kit en la bandeja muestra su botón en el margen y su salida', async () => {
    const { page, ctx } = await abrir(1440, '#/bandeja?owner=kit');
    await esperarMesa(page);
    const boton = page.locator('.margen').getByRole('button', { name: 'Recompilar el documento' });
    await boton.waitFor();
    await boton.click();
    await page.locator('.margen .log').filter({ hasText: 'Documento generado.' }).waitFor();
    await ctx.close();
  });

  it('el enlace de un folio abre la bandeja filtrada', async () => {
    const { page, ctx } = await abrir(1440);
    await esperarMesa(page);
    await page.locator('.folios a', { hasText: 'Pruebas de aceptación' }).click();
    await page.getByLabel('Documento').waitFor();
    expect(await page.getByLabel('Documento').inputValue()).toBe('pruebas-aceptacion');
    expect(page.url()).toContain('#/bandeja?doc=pruebas-aceptacion');
    await ctx.close();
  });

  it('las secciones sin construir lo dicen con honestidad', async () => {
    const { page, ctx } = await abrir(1440, '#/evidencia');
    await page.getByText('Disponible en la siguiente versión.').waitFor();
    expect(await page.getByRole('heading', { level: 1 }).textContent()).toBe('Evidencia visual');
    expect(await page.locator('.nav-otros a[aria-current="page"]').textContent()).toContain('Evidencia visual');
    await ctx.close();
  });
});

describe('interfaz web: responsive y capturas', () => {
  it.each([['mesa'], ['bandeja']])('en móvil de 390 px la vista %s no se desborda horizontalmente', async (vista) => {
    const { page, ctx } = await abrir(390, `#/${vista}`, 844);
    await esperarMesa(page);
    const { ancho, visible } = await sinDesborde(page);
    expect(ancho).toBeLessThanOrEqual(visible);
    // Bajo la fila elegida aparece su anotación, no en una columna aparte.
    await page.locator('.fila[role="option"]').nth(1).click();
    await page.locator('.nota-en-fila').waitFor();
    expect(await page.locator('.margen').isVisible()).toBe(false);
    const despues = await sinDesborde(page);
    expect(despues.ancho).toBeLessThanOrEqual(despues.visible);
    await ctx.close();
  });

  it('la tablet de 1100 px lleva la anotación bajo la fila y no se desborda', async () => {
    const { page, ctx } = await abrir(1100);
    await esperarMesa(page);
    await page.locator('.nota-en-fila').waitFor();
    const { ancho, visible } = await sinDesborde(page);
    expect(ancho).toBeLessThanOrEqual(visible);
    await ctx.close();
  });

  it.runIf(capturas !== null)('toma capturas a 1440, 1100 y 390 px', async () => {
    mkdirSync(capturas!, { recursive: true });
    for (const [ancho, alto] of [[1440, 1100], [1100, 1000], [390, 1400]] as const) {
      for (const vista of ['mesa', 'bandeja']) {
        const { page, ctx } = await abrir(ancho, `#/${vista}`, alto);
        await esperarMesa(page);
        await page.locator('.margen .fragmento, .nota-en-fila .fragmento').first().waitFor();
        await page.waitForTimeout(900);
        await page.screenshot({ path: path.join(capturas!, `${vista}-${ancho}.png`) });
        await ctx.close();
      }
    }
  });
});
