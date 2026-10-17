import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { HandoverStorage } from '../state/storage.js';

const execFileAsync = promisify(execFile);

export interface AdbCaptureOptions {
  deviceId?: string;
  filterWorkflowId?: string;
}

export async function runAdbCaptureSession(storage: HandoverStorage, options: AdbCaptureOptions = {}) {
  const state = await storage.loadState();
  const pendingSteps = state.workflows
    .filter(wf => (!options.filterWorkflowId ? true : wf.id === options.filterWorkflowId))
    .flatMap(wf => wf.steps.filter(s => s.status === 'PENDING_CAPTURE'));

  const captured = [];
  const adbBaseArgs = options.deviceId ? ['-s', options.deviceId] : [];

  for (const step of pendingSteps) {
    const filename = `mobile-${step.stepId}.png`;
    const remoteTempPath = `/sdcard/${filename}`;
    const localRawPath = path.join(storage.paths.rawScreenshotsDir, filename);
    const localAnnotatedPath = path.join(storage.paths.annotatedScreenshotsDir, filename);

    // 1. Screencap en el dispositivo Android
    await execFileAsync('adb', [...adbBaseArgs, 'shell', 'screencap', '-p', remoteTempPath]);
    // 2. Extraer a la PC
    await execFileAsync('adb', [...adbBaseArgs, 'pull', remoteTempPath, localRawPath]);
    await execFileAsync('adb', [...adbBaseArgs, 'pull', remoteTempPath, localAnnotatedPath]);
    // 3. Limpiar temporal
    await execFileAsync('adb', [...adbBaseArgs, 'shell', 'rm', remoteTempPath]);

    step.status = 'CAPTURED';
    step.rawScreenshotPath = `screenshots/raw/${filename}`;
    step.annotatedScreenshotPath = `screenshots/annotated/${filename}`;
    step.screenshotPath = step.annotatedScreenshotPath;
    captured.push({ stepId: step.stepId, path: step.screenshotPath });
  }

  await storage.saveState(state);

  return {
    status: 'SUCCESS',
    mobileCapturedCount: captured.length,
    results: captured,
    message: 'Capturas móviles obtenidas correctamente vía ADB.'
  };
}
