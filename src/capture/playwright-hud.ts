import { Browser, BrowserContext, Page } from 'playwright';
import path from 'node:path';
import fs from 'node:fs/promises';
import { HandoverStorage } from '../state/storage.js';
import { getAuthenticatedContext, saveRoleSession } from './auth-manager.js';
import { stampCalloutsOnImage } from './badge-stamper.js';

export interface CaptureHudOptions {
  filterRoleId?: string;
  filterWorkflowId?: string;
  forceRecapture?: boolean;
}

export async function runPlaywrightCaptureHud(storage: HandoverStorage, options: CaptureHudOptions) {
  const state = await storage.loadState();
  const baseUrl = state.project.baseUrl || 'http://localhost:3000';
  const viewport = state.project.viewport;

  // 1. Filtrar pasos pendientes (excluyendo estrictamente los pasos de tipo API o NOT_REQUIRED)
  const pendingSteps = state.workflows.flatMap(wf =>
    wf.steps
      .filter(s => (options.forceRecapture ? s.status !== 'NOT_REQUIRED' : s.status === 'PENDING_CAPTURE'))
      .filter(() => (!options.filterRoleId ? true : wf.roleId === options.filterRoleId))
      .filter(() => (!options.filterWorkflowId ? true : wf.id === options.filterWorkflowId))
      .map(s => ({
        workflowId: wf.id,
        roleId: wf.roleId,
        stepId: s.stepId,
        stepOrder: s.order,
        actionTitle: s.actionTitle,
        instruction: s.instruction,
        route: s.route || '/',
        hint: s.capturePlaceholderHint,
        selector: s.selector,
        blurSelectors: s.blurSelectors,
        callouts: s.callouts
      }))
  );

  if (pendingSteps.length === 0) {
    return {
      status: 'SUCCESS',
      message: 'No hay capturas pendientes con los filtros aplicados.'
    };
  }

  let browser: Browser | null = null;
  let context: BrowserContext | null = null;
  let page: Page | null = null;
  let currentRoleId = '';
  let currentActionResolver: ((action: 'CAPTURE' | 'SKIP') => void) | null = null;

  const capturedResults: Array<{ workflowId: string; stepId: string; path: string }> = [];

  try {
    for (let i = 0; i < pendingSteps.length; i++) {
      const step = pendingSteps[i];
      const progressText = `Paso ${i + 1} de ${pendingSteps.length}`;

      // Cambio de contexto al cambiar de rol
      if (step.roleId !== currentRoleId) {
        if (context) {
          await saveRoleSession(context, storage, currentRoleId);
          await context.close();
        }
        if (browser) {
          await browser.close();
        }

        const session = await getAuthenticatedContext(storage, step.roleId, baseUrl, viewport);
        browser = session.browser;
        context = session.context;
        page = session.page;
        currentRoleId = step.roleId;

        // Registrar funciones de comunicación una sola vez por contexto
        await context.exposeFunction('handoverLogRedact', (coords: { x: number; y: number; width: number; height: number }) => {
          console.error('[Handover HUD] Región sensible marcada:', coords);
        });

        await context.exposeFunction('__handoverResolveAction', (action: 'CAPTURE' | 'SKIP') => {
          if (currentActionResolver) {
            currentActionResolver(action);
          }
        });

        page.on('close', () => {
          if (currentActionResolver) {
            currentActionResolver('SKIP');
          }
        });
      }

      // Configurar datos para inyección de HUD persistente ante navegaciones SPA
      const hudData = {
        title: step.actionTitle,
        hint: step.hint,
        role: step.roleId,
        progress: progressText
      };

      await page!.addInitScript((data: any) => {
        (window as any).__HANDOVER_HUD_DATA__ = data;
        const renderHud = () => {
          let bar = document.getElementById('handover-hud-bar');
          if (!bar) {
            bar = document.createElement('div');
            bar.id = 'handover-hud-bar';
            bar.style.cssText = `
              position: fixed; top: 0; left: 0; right: 0; height: 50px;
              background: #0f172a; color: #f8fafc; z-index: 2147483647;
              display: flex; align-items: center; justify-content: space-between;
              padding: 0 16px; font-family: system-ui, sans-serif; font-size: 13px;
              box-shadow: 0 4px 6px -1px rgba(0,0,0,0.3); border-bottom: 2px solid #3b82f6;
            `;
            document.body.prepend(bar);
            document.body.style.paddingTop = '50px';
          }
          bar.innerHTML = `
            <div style="display: flex; align-items: center; gap: 10px;">
              <span style="background: #3b82f6; padding: 2px 8px; border-radius: 4px; font-weight: bold; font-size: 11px;">${data.progress}</span>
              <span style="background: #334155; padding: 2px 8px; border-radius: 4px; font-size: 11px;">Rol: ${data.role}</span>
              <strong>${data.title}</strong>: ${data.hint}
            </div>
            <div style="display: flex; gap: 8px;">
              <button id="handover-btn-skip" style="background: #64748b; color: white; border: none; padding: 5px 10px; border-radius: 4px; cursor: pointer;">Omitir</button>
              <button id="handover-btn-capture" style="background: #22c55e; color: white; border: none; padding: 5px 14px; border-radius: 4px; font-weight: bold; cursor: pointer;">Tomar Captura</button>
            </div>
          `;
        };
        if (document.readyState === 'loading') {
          window.addEventListener('DOMContentLoaded', renderHud);
        } else {
          renderHud();
        }
      }, hudData);

      // Navegar a la URL objetivo
      const targetUrl = new URL(step.route, baseUrl).toString();
      await page!.goto(targetUrl, { waitUntil: 'domcontentloaded' });

      // Esperar acción del usuario en el HUD (Captura u Omitir)
      const actionResult = await new Promise<'CAPTURE' | 'SKIP'>((resolve) => {
        currentActionResolver = resolve;

        page!.evaluate(() => {
          document.getElementById('handover-btn-capture')?.addEventListener('click', () => {
            (window as any).__handoverResolveAction('CAPTURE');
          });
          document.getElementById('handover-btn-skip')?.addEventListener('click', () => {
            (window as any).__handoverResolveAction('SKIP');
          });
        });
      });

      if (actionResult === 'SKIP') {
        continue;
      }

      // Ocultar la barra HUD antes de capturar
      await page!.evaluate(() => {
        const bar = document.getElementById('handover-hud-bar');
        if (bar) bar.style.display = 'none';
        document.body.style.paddingTop = '0px';
      });

      // Extraer coordenadas de callouts
      const wfIdx = state.workflows.findIndex(w => w.id === step.workflowId);
      const stIdx = state.workflows[wfIdx].steps.findIndex(s => s.stepId === step.stepId);

      for (const callout of state.workflows[wfIdx].steps[stIdx].callouts) {
        if (callout.selector) {
          const locator = page!.locator(callout.selector).first();
          if (await locator.count() > 0) {
            const box = await locator.boundingBox();
            if (box) callout.boundingBox = box;
          }
        }
      }

      // Rutas duales: raw y annotated
      const filename = `${step.workflowId}-${step.stepId}.png`;
      const rawAbsolutePath = path.join(storage.paths.rawScreenshotsDir, filename);
      const annotatedAbsolutePath = path.join(storage.paths.annotatedScreenshotsDir, filename);

      // 1. Guardar captura limpia original
      await page!.screenshot({
        path: rawAbsolutePath,
        fullPage: false,
        animations: 'disabled'
      });

      // 2. Copiar a annotated y estampar pines circulares
      await fs.copyFile(rawAbsolutePath, annotatedAbsolutePath);
      const calloutsToStamp = state.workflows[wfIdx].steps[stIdx].callouts.filter(c => c.boundingBox);
      if (calloutsToStamp.length > 0) {
        await stampCalloutsOnImage(annotatedAbsolutePath, calloutsToStamp, viewport.deviceScaleFactor);
      }

      // Actualizar estado del paso
      state.workflows[wfIdx].steps[stIdx].status = 'CAPTURED';
      state.workflows[wfIdx].steps[stIdx].rawScreenshotPath = `screenshots/raw/${filename}`;
      state.workflows[wfIdx].steps[stIdx].annotatedScreenshotPath = `screenshots/annotated/${filename}`;
      state.workflows[wfIdx].steps[stIdx].screenshotPath = `screenshots/annotated/${filename}`;

      await storage.saveState(state);
      capturedResults.push({
        workflowId: step.workflowId,
        stepId: step.stepId,
        path: state.workflows[wfIdx].steps[stIdx].screenshotPath!
      });
    }

    if (context && currentRoleId) {
      await saveRoleSession(context, storage, currentRoleId);
    }
  } finally {
    if (browser) {
      await browser.close();
    }
  }

  return {
    status: 'SUCCESS',
    capturedCount: capturedResults.length,
    results: capturedResults,
    message: 'Sesión de captura completada exitosamente.'
  };
}
