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

  it('el enlace de un folio abre el expediente de ese documento', async () => {
    const { page, ctx } = await abrir(1440);
    await esperarMesa(page);
    await page.locator('.folios a', { hasText: 'Manual de usuario' }).click();
    await page.getByRole('heading', { level: 1, name: 'Manual de usuario' }).waitFor();
    expect(page.url()).toContain('#/expediente?doc=manual-usuario');
    expect(await page.locator('.folios a[aria-current="page"]').textContent()).toContain('Manual de usuario');
    await ctx.close();
  });

  it('la mesa dice cuántos errores impedirían la versión final', async () => {
    const { page, ctx } = await abrir(1440);
    await esperarMesa(page);
    await page.getByText('3 impedirían la versión final').waitFor();
    await ctx.close();
  });

  it('aceptación y acta: pendientes por defecto, marca con un clic y abre la observación al no conformar', async () => {
    const { page, ctx } = await abrir(1440, '#/acta');
    expect(await page.getByRole('heading', { level: 1 }).textContent()).toBe('Aceptación y acta');
    await page.getByText('4 de 8 ejecutados, 1 de 5 críticos conformes').waitFor();
    // Pendientes: PA-004 a PA-007 (los ya ejecutados no se listan).
    expect(await page.locator('.caso-cuerpo .id').allTextContents()).toEqual(['PA-004', 'PA-005', 'PA-006', 'PA-007']);
    await page.getByRole('group', { name: 'Resultado de PA-005' }).getByRole('button', { name: 'Conforme', exact: true }).click();
    await page.getByText('5 de 8 ejecutados, 2 de 5 críticos conformes').waitFor();
    await page.getByRole('group', { name: 'Resultado de PA-006' }).getByRole('button', { name: 'No conforme' }).click();
    await page.getByRole('form', { name: 'Observación de PA-006' }).waitFor();
    await page.getByLabel('Qué ocurrió').fill('Aparece la acción Aprobar');
    await page.getByRole('button', { name: 'Registrar observación' }).click();
    await page.getByText('OBS-002').waitFor();
    await page.getByRole('button', { name: 'Registrar como hallazgo' }).click();
    await page.getByText('Registrada como hallazgo H-007').waitFor();
    // El acta dice por qué no se cumple el criterio y lista lo que falta.
    await page.getByText(/No se cumple el criterio de aceptación/).waitFor();
    await page.getByText('Falta el domicilio del cliente').waitFor();
    await ctx.close();
  });

  it('trazabilidad: muestra características, ancla faltante e inconsistencia, y selecciona el caso en el registro', async () => {
    const { page, ctx } = await abrir(1440, '#/acta');
    const sec = page.locator('#trazabilidad');
    await sec.getByRole('heading', { name: /Trazabilidad/ }).waitFor();
    await sec.getByText('Acceso y sesión').waitFor();
    await sec.getByText('[por confirmar]').waitFor();
    await sec.getByText(/La característica CP-02 lista el caso "PA-009"/).waitFor();
    await sec.getByText(/Agrega PA-009 a la sección 5/).waitFor();
    await sec.getByRole('button', { name: 'PA-001' }).click();
    expect(await page.locator('[role="option"][data-id="PA-001"]').getAttribute('aria-selected')).toBe('true');
    await ctx.close();
  });
});

describe('interfaz web: hallazgos y pruebas', () => {
  it('ordena por gravedad, muestra la corrección y las pruebas con su procedencia', async () => {
    const { page, ctx } = await abrir(1440, '#/hallazgos');
    await page.locator('.fila[role="option"]').first().waitFor();
    const ids = await page.locator('[aria-label="Hallazgos"] .id').allTextContents();
    expect(ids).toEqual(['H-001', 'H-002', 'H-004', 'H-003', 'H-005', 'H-006']);
    await page.getByText('Corregido en 4f2a1c9, incluido en la entrega').waitFor();
    await page.getByText('Corregido en b7c3e19, no está en la entrega').waitFor();
    await page.getByText('1128 de 1128 pasaron').waitFor();
    await page.getByText('Ejecutada por el kit').waitFor();
    await page.getByText('Importada a mano').waitFor();
    await ctx.close();
  });

  it('edita un hallazgo con If-Match y el commit mal escrito muestra el mensaje del servidor', async () => {
    const { page, ctx } = await abrir(1440, '#/hallazgos');
    await page.locator('.fila[role="option"]').first().waitFor();
    await page.locator('[aria-label="Hallazgos"] .fila', { hasText: 'H-003' }).click();
    await page.getByLabel('Commit de la corrección').fill('zzz');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await page.getByText('no es un hash de commit válido').waitFor();
    expect(await page.getByLabel('Commit de la corrección').inputValue()).toBe('zzz');
    await page.getByLabel('Commit de la corrección').fill('abc1234');
    await page.getByLabel('Estado').selectOption('fixed');
    const peticion = page.waitForRequest((r) => r.method() === 'PATCH');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    const req = await peticion;
    expect(req.headers()['if-match']).toBeTruthy();
    expect(JSON.parse(req.postData() ?? '{}')).toEqual({ status: 'fixed', fixCommit: 'abc1234' });
    await page.getByText('Cambios guardados en findings.yaml.').waitFor();
    await ctx.close();
  });

  it('un 409 conserva lo escrito y ofrece cargar la versión actual', async () => {
    const { page, ctx } = await abrir(1440, '#/hallazgos');
    await page.locator('.fila[role="option"]').first().waitFor();
    await page.route('**/api/findings/*', (ruta) =>
      ruta.request().method() === 'PATCH' ? ruta.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'findings.yaml cambió', etag: 'otro' }) }) : ruta.continue(),
    );
    await page.getByLabel('Nota', { exact: true }).fill('Mi nota a medias');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await page.getByText('findings.yaml cambió mientras editabas.').waitFor();
    expect(await page.getByLabel('Nota', { exact: true }).inputValue()).toBe('Mi nota a medias');
    await page.getByRole('button', { name: 'Cargar la versión actual y descartar mis cambios' }).click();
    expect(await page.getByLabel('Nota', { exact: true }).inputValue()).toBe('');
    await ctx.close();
  });
});

describe('interfaz web: evidencia visual', () => {
  it('por defecto muestra solo lo que requiere atención y se puede ver todo', async () => {
    const { page, ctx } = await abrir(1440, '#/evidencia');
    await page.locator('.miniatura').first().waitFor();
    expect(await page.locator('.miniatura').count()).toBe(5);
    await page.getByRole('button', { name: /^Todas/ }).click();
    await page.waitForFunction(() => document.querySelectorAll('.miniatura').length === 10);
    await ctx.close();
  });

  it('un diagrama desactualizado ofrece «Regenerar diagramas» y una captura, el comando para copiar', async () => {
    const { page, ctx } = await abrir(1440, '#/evidencia');
    await page.locator('.miniatura').first().waitFor();
    await page.locator('.miniatura', { hasText: 'despliegue.svg' }).click();
    const boton = page.locator('.margen').getByRole('button', { name: 'Regenerar diagramas' });
    const peticion = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/api/actions'));
    await boton.click();
    expect(JSON.parse((await peticion).postData() ?? '{}')).toEqual({ name: 'diagrams', args: [] });
    await page.locator('.margen .log').filter({ hasText: 'Documento generado.' }).waitFor();
    await page.locator('.miniatura', { hasText: 'buscar-ruta.png' }).click();
    await page.locator('.margen').getByText('handover recapture --only buscar-ruta').waitFor();
    await ctx.close();
  });

  it('cuando nada requiere atención lo dice y ofrece ver todas', async () => {
    const { page, ctx } = await abrir(1440, '#/evidencia');
    await page.route('**/api/evidence', (ruta) => ruta.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{ kind: 'capture', document: 'manual-usuario', file: 'documents/manual-usuario/captures/a.png', url: '/api/asset?path=a.png', state: 'fresh', source: 'a', orphan: false, missingRecipe: false, width: 10, height: 10 }] }) }));
    await page.reload();
    await page.getByText('Ninguna imagen requiere atención').waitFor();
    await page.getByRole('button', { name: 'Ver las 1 imágenes' }).waitFor();
    await ctx.close();
  });
});

describe('interfaz web: datos y licencias', () => {
  it('muestra las tres secciones, filtra por atención y busca', async () => {
    const { page, ctx } = await abrir(1440, '#/datos');
    await page.locator('.fila-dato[role="option"]').first().waitFor();
    for (const t of ['Dependencias', 'Esquema', 'API']) await page.getByRole('heading', { level: 2, name: new RegExp(`^${t}`) }).waitFor();
    expect(await page.locator('[aria-label="Dependencias"] .fila').count()).toBe(4);
    await page.getByRole('button', { name: 'Todas', exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll('[aria-label="Dependencias"] .fila').length === 38);
    await page.getByLabel('Buscar por nombre').fill('fastify');
    await page.waitForFunction(() => document.querySelectorAll('[aria-label="Dependencias"] .fila').length === 1);
    await ctx.close();
  });

  it('una licencia NOASSERTION explica cómo registrarla y el propósito se guarda con If-Match', async () => {
    const { page, ctx } = await abrir(1440, '#/datos');
    await page.locator('.fila-dato[role="option"]').first().waitFor();
    await page.locator('[aria-label="Dependencias"] .fila', { hasText: '@arequipa/geoid' }).click();
    await page.getByText('bajo licenses', { exact: false }).waitFor();
    await page.locator('[aria-label="Dependencias"] .fila', { hasText: 'maplibre-gl' }).click();
    await page.getByLabel('Propósito').fill('Dibuja el mapa de rutas.');
    const peticion = page.waitForRequest((r) => r.method() === 'PATCH');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    const req = await peticion;
    expect(req.headers()['if-match']).toBeTruthy();
    expect(JSON.parse(req.postData() ?? '{}')).toEqual({ key: 'maplibre-gl@4.7.1', field: 'purpose', value: 'Dibuja el mapa de rutas.' });
    await page.getByText('Quedó en notes/dependencies.yaml').waitFor();
    await ctx.close();
  });
});

describe('interfaz web: expediente', () => {
  it('muestra el documento resuelto, el índice y el lint, y un aviso lleva al pasaje', async () => {
    const { page, ctx } = await abrir(1440, '#/expediente?doc=manual-usuario');
    await page.locator('.documento h2').first().waitFor();
    await page.getByRole('link', { name: 'Abrir el PDF' }).waitFor();
    expect(await page.locator('.margen .indice-doc button').count()).toBeGreaterThan(3);
    expect(await page.locator('.documento figure.table-block table').count()).toBe(1);
    await page.locator('.margen .avisos button', { hasText: 'marcador' }).click();
    await page.locator('.documento .resaltado').waitFor();
    expect(await page.locator('.documento .resaltado').textContent()).toContain('[por confirmar]');
    await page.locator('.margen .indice-doc button', { hasText: 'Rutas guardadas' }).click();
    expect(await page.locator('.documento .resaltado').textContent()).toBe('Rutas guardadas');
    await ctx.close();
  });
});

/** Elige con la selección del navegador desde `desde` (inicio) hasta `hasta` (fin incluido) dentro de la hoja y suelta el ratón. */
async function elegirTexto(page: Page, desde: string, hasta: string): Promise<void> {
  await page.evaluate(
    ([a, b]) => {
      const raiz = document.querySelector('.documento') as HTMLElement;
      const walker = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
      let ini: [Node, number] | null = null;
      let fin: [Node, number] | null = null;
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const t = n.textContent ?? '';
        if (!ini && t.includes(a)) ini = [n, t.indexOf(a)];
        if (ini && !fin) {
          const desdeIdx = n === ini[0] ? ini[1] : 0;
          const i = t.indexOf(b, desdeIdx);
          if (i >= 0) fin = [n, i + b.length];
        }
      }
      if (!ini || !fin) throw new Error('No se encontró el texto a elegir');
      const r = document.createRange();
      r.setStart(ini[0], ini[1]);
      r.setEnd(fin[0], fin[1]);
      const s = window.getSelection()!;
      s.removeAllRanges();
      s.addRange(r);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    },
    [desde, hasta],
  );
}

describe('interfaz web: comentarios anclados', () => {
  it('subraya los comentarios abiertos, marca el desactualizado y pliega los resueltos', async () => {
    const { page, ctx } = await abrir(1440, '#/expediente?doc=manual-usuario');
    await page.locator('.margen .comentarios button').first().waitFor();
    expect(await page.locator('.margen .comentarios').first().locator('button').count()).toBe(3);
    expect(await page.locator('.margen h2', { hasText: 'Comentarios' }).locator('.n-grupo').textContent()).toBe('3');
    await page.waitForFunction(() => (CSS as unknown as { highlights: Map<string, { size: number }> }).highlights.get('ancla')?.size === 2);
    const marcados = page.locator('.documento .ancla-marca');
    expect(await marcados.count()).toBe(1);
    expect(await marcados.getAttribute('data-src')).toMatch(/manual\.md:32$/);
    expect(await page.locator('.margen .comentario.cambio').textContent()).toContain('El texto cambió desde el comentario');
    // Los resueltos van plegados, con la nota del agente.
    const resueltos = page.locator('.margen details.resueltos');
    expect(await resueltos.locator('summary').textContent()).toBe('Resueltos (1)');
    expect(await resueltos.evaluate((d) => (d as HTMLDetailsElement).open)).toBe(false);
    await resueltos.locator('summary').click();
    expect(await resueltos.textContent()).toContain('el límite depende del tipo de cuenta');
    // Un comentario lleva al pasaje y lo deja con el foco.
    await page.locator('.margen .comentarios button', { hasText: 'diez caracteres' }).click();
    await page.locator('.documento .resaltado').waitFor();
    expect(await page.locator('.documento .resaltado').textContent()).toContain('una contraseña de al menos ocho caracteres');
    expect(await page.evaluate(() => (document.activeElement as HTMLElement).classList.contains('resaltado'))).toBe(true);
    expect(problemas.get(page)).toEqual([]);
    await ctx.close();
  });

  it('elegir un texto muestra «Comentar» sin mover la hoja y la tecla C abre el formulario en el margen', async () => {
    const { page, ctx } = await abrir(1440, '#/expediente?doc=manual-usuario');
    await page.locator('.documento h2').first().waitFor();
    const antes = await page.locator('.documento').boundingBox();
    await elegirTexto(page, 'se puede abrir sin conexión', 'se puede abrir sin conexión');
    const boton = page.getByRole('button', { name: 'Comentar', exact: true });
    await boton.waitFor();
    expect(await page.locator('.documento').boundingBox()).toEqual(antes);
    await page.keyboard.press('c');
    const form = page.locator('.margen form.comentar');
    await form.waitFor();
    expect(await form.locator('.cita').textContent()).toBe('se puede abrir sin conexión');
    await page.waitForFunction(() => document.activeElement?.id === 'comentario-texto');
    expect(await boton.count()).toBe(0);
    await page.keyboard.press('Escape');
    expect(await form.count()).toBe(0);
    await ctx.close();
  });

  it('guarda el comentario con el destino de la selección y aparece en la lista', async () => {
    const { page, ctx } = await abrir(1440, '#/expediente?doc=manual-usuario');
    await page.locator('.documento h2').first().waitFor();
    await elegirTexto(page, 'se puede abrir sin conexión', 'se puede abrir sin conexión');
    await page.getByRole('button', { name: 'Comentar', exact: true }).click();
    await page.getByLabel('Tu comentario').fill('Aclarar cómo se descargan las rutas.');
    const pedido = page.waitForRequest((r) => r.url().endsWith('/api/review') && r.method() === 'POST');
    await page.getByRole('button', { name: 'Guardar comentario' }).click();
    const cuerpo = (await pedido).postDataJSON() as NewReviewRequest;
    expect(cuerpo).toEqual({
      kind: 'comment',
      target: { document: 'manual-usuario', file: 'documents/manual-usuario/manual.md', line: 38, lineEnd: 38, sha256: null, quote: 'se puede abrir sin conexión' },
      prompt: 'Aclarar cómo se descargan las rutas.',
    });
    await page.locator('.margen .comentarios button', { hasText: 'Aclarar cómo se descargan' }).waitFor();
    expect(await page.locator('.margen form.comentar').count()).toBe(0);
    await page.waitForFunction(() => (CSS as unknown as { highlights: Map<string, { size: number }> }).highlights.get('ancla')?.size === 3);
    expect(problemas.get(page)).toEqual([]);
    await ctx.close();
  });

  it('una selección de varios bloques toma la línea del primero y la del último', async () => {
    const { page, ctx } = await abrir(1440, '#/expediente?doc=manual-usuario');
    await page.locator('.documento h2').first().waitFor();
    await elegirTexto(page, 'Este manual explica', 'escribe a ');
    await page.getByRole('button', { name: 'Comentar', exact: true }).click();
    await page.getByLabel('Tu comentario').fill('Revisar la apertura.');
    const pedido = page.waitForRequest((r) => r.url().endsWith('/api/review') && r.method() === 'POST');
    await page.getByRole('button', { name: 'Guardar comentario' }).click();
    const cuerpo = (await pedido).postDataJSON() as NewReviewRequest;
    expect(cuerpo.target.line).toBe(12);
    expect(cuerpo.target.lineEnd).toBe(14);
    expect(cuerpo.target.quote?.startsWith('Este manual explica')).toBe(true);
    expect(cuerpo.target.quote?.endsWith('escribe a')).toBe(true);
    await ctx.close();
  });

  it('una selección de más de 500 caracteres no se puede guardar', async () => {
    const { page, ctx } = await abrir(1440, '#/expediente?doc=manual-usuario');
    await page.locator('.documento h2').first().waitFor();
    await elegirTexto(page, 'Abre la aplicación', 'hora de Lima');
    await page.keyboard.press('c');
    const form = page.locator('.margen form.comentar');
    await form.waitFor();
    expect(await form.locator('[role="alert"]').textContent()).toContain('el máximo es 500');
    expect(await form.getByRole('button', { name: 'Guardar comentario' }).count()).toBe(0);
    expect((await form.locator('.cita').textContent())?.length).toBeGreaterThanOrEqual(500);
    await ctx.close();
  });
});

describe('interfaz web: pantallas nuevas en 1024 px', () => {
  it.each([['hallazgos'], ['datos'], ['evidencia'], ['expediente?doc=manual-usuario']])('%s no se desborda y la anotación va bajo la fila', async (vista) => {
    const { page, ctx } = await abrir(1024, `#/${vista}`, 800);
    await page.locator('.fila[role="option"], .miniatura, .documento h2').first().waitFor();
    await page.waitForTimeout(300);
    const { ancho, visible } = await sinDesborde(page);
    expect(ancho).toBeLessThanOrEqual(visible);
    expect(await page.locator('.margen').isVisible()).toBe(false);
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
