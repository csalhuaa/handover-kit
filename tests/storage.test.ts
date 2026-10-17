import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { HandoverStorage } from '../src/state/storage.js';
import { HandoverState } from '../src/schema/handover.schema.js';

describe('HandoverStorage (Atomic & Lockfile Persistence)', () => {
  let tempDir: string;
  let storage: HandoverStorage;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-storage-test-'));
    storage = new HandoverStorage(tempDir);
  });

  afterEach(async () => {
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignorar errores de cleanup en Windows
    }
  });

  it('crea todas las carpetas necesarias y el .gitignore de protección de auth', async () => {
    await storage.ensureDirectories();

    expect(await storage.exists()).toBe(false);

    const authExists = await fs.stat(storage.paths.authDir).then(s => s.isDirectory()).catch(() => false);
    const rawExists = await fs.stat(storage.paths.rawScreenshotsDir).then(s => s.isDirectory()).catch(() => false);
    const annotatedExists = await fs.stat(storage.paths.annotatedScreenshotsDir).then(s => s.isDirectory()).catch(() => false);
    const distExists = await fs.stat(storage.paths.distDir).then(s => s.isDirectory()).catch(() => false);

    expect(authExists).toBe(true);
    expect(rawExists).toBe(true);
    expect(annotatedExists).toBe(true);
    expect(distExists).toBe(true);

    const gitignorePath = path.join(storage.paths.rootDir, '.gitignore');
    const gitignoreContent = await fs.readFile(gitignorePath, 'utf-8');
    expect(gitignoreContent).toContain('auth/');
    expect(gitignoreContent).toContain('*.lock');
  });

  it('guarda y recupera el estado normalizando rutas a formato POSIX con /', async () => {
    const initialState: HandoverState = {
      project: {
        schemaVersion: '1.0.0',
        locale: 'es',
        name: 'App Multiplataforma',
        codeName: 'app-multiplataforma',
        version: '1.0.0',
        type: 'WEB',
        isoProfile: 'ISO_29110_SIMPLE',
        organizationOrClient: 'Cliente Test',
        summary: 'Aplicación para pruebas automatizadas de almacenamiento.',
        revisionHistory: [
          {
            version: '1.0.0',
            date: '2026-10-16',
            author: 'Tester',
            description: 'Versión de prueba'
          }
        ],
        glossary: []
      },
      roles: [
        {
          id: 'admin',
          name: 'Administrador',
          description: 'Control total de la aplicación',
          permissionsSummary: ['all']
        }
      ],
      workflows: [
        {
          id: 'wf-demo',
          roleId: 'admin',
          moduleName: 'General',
          title: 'Procedimiento Demo',
          objective: 'Probar almacenamiento y normalización de rutas',
          preconditions: ['Ninguna'],
          steps: [
            {
              stepId: 'step-1',
              order: 1,
              actionTitle: 'Acción 1',
              instruction: 'Ejecute la acción indicada.',
              route: '/',
              selector: '#app',
              callouts: [],
              rawScreenshotPath: 'screenshots\\raw\\wf-demo-step-1.png', // Ruta Windows con backslashes
              annotatedScreenshotPath: 'screenshots\\annotated\\wf-demo-step-1.png',
              screenshotPath: 'screenshots\\annotated\\wf-demo-step-1.png',
              capturePlaceholderHint: 'Pantalla principal de inicio'
            }
          ],
          expectedResult: 'Procedimiento completado.',
          troubleshooting: []
        }
      ]
    };

    await storage.saveState(initialState);
    expect(await storage.exists()).toBe(true);

    const loaded = await storage.loadState();
    expect(loaded.project.name).toBe('App Multiplataforma');

    // Comprobar normalización estricta a POSIX (/)
    const step = loaded.workflows[0].steps[0];
    expect(step.rawScreenshotPath).toBe('screenshots/raw/wf-demo-step-1.png');
    expect(step.annotatedScreenshotPath).toBe('screenshots/annotated/wf-demo-step-1.png');
    expect(step.screenshotPath).toBe('screenshots/annotated/wf-demo-step-1.png');
  });

  it('permite transacciones atómicas con mutateState sin colisiones', async () => {
    const initialState: HandoverState = {
      project: {
        schemaVersion: '1.0.0',
        locale: 'es',
        name: 'Transaccional Test',
        codeName: 'transaccional-test',
        version: '1.0.0',
        type: 'WEB',
        isoProfile: 'ISO_29110_SIMPLE',
        organizationOrClient: 'Cliente Demo',
        summary: 'Prueba de concurrencia y mutación segura.',
        revisionHistory: [
          {
            version: '1.0.0',
            date: '2026-10-16',
            author: 'Tester',
            description: 'Versión inicial de prueba transaccional'
          }
        ],
        glossary: []
      },
      roles: [
        {
          id: 'user',
          name: 'Usuario Regular',
          description: 'Acceso básico al sistema',
          permissionsSummary: ['read']
        }
      ],
      workflows: []
    };

    await storage.saveState(initialState);

    const result = await storage.mutateState((state) => {
      state.roles.push({
        id: 'editor',
        name: 'Editor de Contenidos',
        description: 'Capacidad de edición y publicación',
        permissionsSummary: ['edit', 'publish']
      });
      return { state, result: state.roles.length };
    });

    expect(result).toBe(2);

    const refreshed = await storage.loadState();
    expect(refreshed.roles.length).toBe(2);
    expect(refreshed.roles.map(r => r.id)).toContain('editor');
  });
});
