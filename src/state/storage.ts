import fs from 'node:fs/promises';
import path from 'node:path';
import lockfile from 'proper-lockfile';
import writeFileAtomic from 'write-file-atomic';
import {
  HandoverState,
  HandoverStateSchema,
  HandoverDocument,
  HandoverStrictDocumentSchema
} from '../schema/handover.schema.js';

export interface HandoverPaths {
  projectRoot: string;
  rootDir: string;
  jsonFile: string;
  authDir: string;
  screenshotsDir: string;
  rawScreenshotsDir: string;
  annotatedScreenshotsDir: string;
  distDir: string;
}

export class HandoverStorage {
  public readonly paths: HandoverPaths;

  constructor(projectRoot: string) {
    const resolvedProjectRoot = path.resolve(projectRoot);
    const rootDir = path.join(resolvedProjectRoot, '.handover');
    const screenshotsDir = path.join(rootDir, 'screenshots');
    this.paths = {
      projectRoot: resolvedProjectRoot,
      rootDir,
      jsonFile: path.join(rootDir, 'handover.json'),
      authDir: path.join(rootDir, 'auth'),
      screenshotsDir,
      rawScreenshotsDir: path.join(screenshotsDir, 'raw'),
      annotatedScreenshotsDir: path.join(screenshotsDir, 'annotated'),
      distDir: path.join(rootDir, 'dist')
    };
  }

  /**
   * Asegura la creación de todas las carpetas necesarias y blinda los secretos con .gitignore
   */
  async ensureDirectories(): Promise<void> {
    await fs.mkdir(this.paths.rootDir, { recursive: true });
    await fs.mkdir(this.paths.authDir, { recursive: true });
    await fs.mkdir(this.paths.rawScreenshotsDir, { recursive: true });
    await fs.mkdir(this.paths.annotatedScreenshotsDir, { recursive: true });
    await fs.mkdir(this.paths.distDir, { recursive: true });

    // Blindaje de seguridad: .gitignore automático en .handover para auth/ y locks
    const gitignorePath = path.join(this.paths.rootDir, '.gitignore');
    try {
      await fs.access(gitignorePath);
    } catch {
      await fs.writeFile(gitignorePath, "auth/\n*.lock\n", 'utf-8');
    }
  }

  /**
   * Comprueba si el archivo handover.json ya existe en el proyecto
   */
  async exists(): Promise<boolean> {
    try {
      await fs.access(this.paths.jsonFile);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Carga el estado actual (permite estados en construcción entre llamadas MCP)
   */
  async loadState(): Promise<HandoverState> {
    const raw = await fs.readFile(this.paths.jsonFile, 'utf-8');
    return HandoverStateSchema.parse(JSON.parse(raw));
  }

  /**
   * Carga y valida bajo el contrato estricto final (para compilación de entregables)
   */
  async loadStrict(): Promise<HandoverDocument> {
    const raw = await fs.readFile(this.paths.jsonFile, 'utf-8');
    return HandoverStrictDocumentSchema.parse(JSON.parse(raw));
  }

  /**
   * Escritura física atómica y normalización de rutas a formato POSIX con '/'.
   */
  private async writeState(state: HandoverState): Promise<HandoverState> {
    const validated = HandoverStateSchema.parse(state);

    // Normalizar todas las rutas internas a formato POSIX con /
    for (const wf of validated.workflows) {
      for (const step of wf.steps) {
        if (step.rawScreenshotPath) step.rawScreenshotPath = step.rawScreenshotPath.replace(/\\/g, '/');
        if (step.annotatedScreenshotPath) step.annotatedScreenshotPath = step.annotatedScreenshotPath.replace(/\\/g, '/');
        if (step.screenshotPath) step.screenshotPath = step.screenshotPath.replace(/\\/g, '/');
      }
    }

    await writeFileAtomic(this.paths.jsonFile, JSON.stringify(validated, null, 2), 'utf-8');
    return validated;
  }

  /**
   * Guarda atómicamente el estado en .handover/handover.json usando proper-lockfile y write-file-atomic.
   */
  async saveState(state: HandoverState): Promise<HandoverState> {
    await this.ensureDirectories();

    let release: (() => Promise<void>) | null = null;
    try {
      if (await this.exists()) {
        release = await lockfile.lock(this.paths.jsonFile, { retries: 5, stale: 5000 });
      }
      return await this.writeState(state);
    } finally {
      if (release) await release();
    }
  }

  /**
   * Ejecuta una mutación atómica protegida con lockfile durante todo el ciclo leer-modificar-guardar.
   */
  async mutateState<T>(mutator: (state: HandoverState) => Promise<{ state: HandoverState; result: T }> | { state: HandoverState; result: T }): Promise<T> {
    await this.ensureDirectories();

    let release: (() => Promise<void>) | null = null;
    try {
      if (await this.exists()) {
        release = await lockfile.lock(this.paths.jsonFile, { retries: 5, stale: 5000 });
      }
      const current = await this.loadState();
      const { state: updated, result } = await mutator(current);
      await this.writeState(updated);
      return result;
    } finally {
      if (release) await release();
    }
  }
}
