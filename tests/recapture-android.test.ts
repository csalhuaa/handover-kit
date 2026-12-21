import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PNG } from 'pngjs';
import { chromium } from 'playwright';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHandoverConfigSchema } from '../src/config.js';
import { runCli, type CliIo } from '../src/commands.js';
import {
  createAndroidSession,
  escapeAndroidInputText,
  formatUiNodes,
  findMatchingNodes,
  findUiNode,
  getAdbOrThrow,
  parseAdbDevices,
  parseBounds,
  parseUiDumpXml,
  probeAdb,
  processAndroidScreenshot,
  resolveAdb,
  tapBounds,
  tapCenter,
} from '../src/recapture/android.js';
import { listRecipeShots, runRecapture } from '../src/recapture/run.js';
import type { AdbExecOptions, AdbExecutor } from '../src/recapture/types.js';

const tempDirs: string[] = [];

async function makeManual(files: Record<string, string>): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-android-test-'));
  tempDirs.push(dir);
  await fs.mkdir(path.join(dir, 'captures'), { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    await fs.writeFile(path.join(dir, 'captures', name), content, 'utf8');
  }
  return dir;
}

function makeSolidPng(width: number, height: number, r = 255, g = 255, b = 255): Buffer {
  const png = new PNG({ width, height });
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = r;
    png.data[i + 1] = g;
    png.data[i + 2] = b;
    png.data[i + 3] = 255;
  }
  return PNG.sync.write(png);
}

function readPixel(buf: Buffer, x: number, y: number): [number, number, number, number] {
  const png = PNG.sync.read(buf);
  const idx = (png.width * y + x) << 2;
  return [png.data[idx], png.data[idx + 1], png.data[idx + 2], png.data[idx + 3]];
}

const SAMPLE_XML = `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0">
  <node index="0" text="" resource-id="root" class="android.widget.FrameLayout" content-desc="" clickable="false" bounds="[0,0][1080,1920]">
    <node index="1" text="Guardar" resource-id="btn_save_1" class="android.widget.Button" content-desc="" clickable="true" bounds="[100,200][300,280]" />
    <node index="2" text="Guardar como" resource-id="btn_save_as" class="android.widget.Button" content-desc="" clickable="true" bounds="[100,300][400,380]" />
    <node index="3" text="Guardar" resource-id="btn_save_2" class="android.widget.Button" content-desc="" clickable="true" bounds="[500,200][701,281]" />
    <node index="4" text="DNI: 12345678" resource-id="tv_dni" class="android.widget.TextView" content-desc="" clickable="false" bounds="[40,400][340,460]" />
    <node index="5" text="" resource-id="iv_help" class="android.widget.ImageButton" content-desc="Ayuda &amp; soporte &quot;24/7&quot;" clickable="true" bounds="[900,100][1000,200]" />
    <node index="6" text="Ticket #102" resource-id="tv_ticket" class="android.widget.TextView" content-desc="" clickable="false" bounds="[40,500][300,560]" />
    <node index="7" text="bad" resource-id="tv_bad" class="android.widget.TextView" bounds="invalid" />
  </node>
</hierarchy>UI hierchary dumped to: /dev/tty`;

afterEach(async () => {
  while (tempDirs.length > 0) {
    await fs.rm(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('android adb resolution & probe', () => {
  it('follows precedence: config > HANDOVER_ADB > ANDROID_HOME > ANDROID_SDK_ROOT > PATH', () => {
    const winEnv = {
      HANDOVER_ADB: 'C:\\custom\\adb.exe',
      ANDROID_HOME: 'D:\\sdk',
      ANDROID_SDK_ROOT: 'E:\\sdk-root',
      Path: 'F:\\bin;G:\\tools',
    };
    const allFiles = new Set([
      'C:\\cfg\\adb.exe',
      'C:\\custom\\adb.exe',
      path.join('D:\\sdk', 'platform-tools', 'adb.exe'),
      path.join('E:\\sdk-root', 'platform-tools', 'adb.exe'),
      path.join('G:\\tools', 'adb.exe'),
    ]);
    const existsSync = (p: string) => allFiles.has(p);

    expect(resolveAdb('C:\\cfg\\adb.exe', { env: winEnv, existsSync, platform: 'win32' })).toEqual({
      path: 'C:\\cfg\\adb.exe',
      source: 'config',
    });
    expect(resolveAdb(undefined, { env: winEnv, existsSync, platform: 'win32' })).toEqual({
      path: 'C:\\custom\\adb.exe',
      source: 'HANDOVER_ADB',
    });
    expect(
      resolveAdb(undefined, {
        env: { ...winEnv, HANDOVER_ADB: undefined },
        existsSync,
        platform: 'win32',
      }),
    ).toEqual({
      path: path.join('D:\\sdk', 'platform-tools', 'adb.exe'),
      source: 'ANDROID_HOME',
    });
    expect(
      resolveAdb(undefined, {
        env: { ...winEnv, HANDOVER_ADB: undefined, ANDROID_HOME: undefined },
        existsSync,
        platform: 'win32',
      }),
    ).toEqual({
      path: path.join('E:\\sdk-root', 'platform-tools', 'adb.exe'),
      source: 'ANDROID_SDK_ROOT',
    });
    expect(
      resolveAdb(undefined, {
        env: { Path: winEnv.Path },
        existsSync,
        platform: 'win32',
      }),
    ).toEqual({
      path: path.join('G:\\tools', 'adb.exe'),
      source: 'PATH',
    });
  });

  it('throws clear errors when adb or explicit path is missing', () => {
    const existsSync = () => false;
    expect(() => getAdbOrThrow('/missing/adb', { env: {}, existsSync, platform: 'linux' })).toThrow(
      /app\.android\.adb.*\/missing\/adb/,
    );
    expect(() =>
      getAdbOrThrow(undefined, { env: { HANDOVER_ADB: '/env/adb' }, existsSync, platform: 'linux' }),
    ).toThrow(/HANDOVER_ADB.*\/env\/adb/);
    expect(() => getAdbOrThrow(undefined, { env: {}, existsSync, platform: 'linux' })).toThrow(
      /platform-tools/,
    );
  });

  it('parses adb devices and probes online serials', async () => {
    const raw = `List of devices attached
emulator-5554\tdevice
0123456789\tunauthorized
emulator-5556\toffline
pixel-8\tdevice
`;
    expect(parseAdbDevices(raw)).toEqual([
      { serial: 'emulator-5554', state: 'device' },
      { serial: '0123456789', state: 'unauthorized' },
      { serial: 'emulator-5556', state: 'offline' },
      { serial: 'pixel-8', state: 'device' },
    ]);

    const probe = await probeAdb('/fake/adb', {
      existsSync: () => true,
      executor: async () => ({ stdout: Buffer.from(raw, 'utf8'), stderr: '' }),
    });
    expect(probe).toEqual({
      path: '/fake/adb',
      source: 'config',
      devices: ['emulator-5554', 'pixel-8'],
    });
  });
});

describe('uiautomator XML parsing, matching & escaping', () => {
  it('parses nodes, unescapes entities, skips invalid bounds, and computes tap center', () => {
    const nodes = parseUiDumpXml(SAMPLE_XML);
    expect(nodes).toHaveLength(7); // root + 6 valid children; invalid bounds skipped
    expect(nodes[1]).toEqual({
      text: 'Guardar',
      contentDesc: '',
      resourceId: 'btn_save_1',
      className: 'android.widget.Button',
      clickable: true,
      bounds: { x1: 100, y1: 200, x2: 300, y2: 280 },
    });
    expect(nodes[5].contentDesc).toBe('Ayuda & soporte "24/7"');
    expect(parseBounds('[500,200][701,281]')).toEqual({ x1: 500, y1: 200, x2: 701, y2: 281 });
    expect(tapCenter({ x1: 100, y1: 200, x2: 300, y2: 280 })).toEqual({ x: 200, y: 240 });
    expect(tapCenter({ x1: 500, y1: 200, x2: 701, y2: 281 })).toEqual({ x: 601, y: 241 });
  });

  it('matches exact > prefix > case-insensitive contains, #n (1-based), literal #digits, and regex', () => {
    const nodes = parseUiDumpXml(SAMPLE_XML);

    // Exact beats prefix ("Guardar como")
    expect(findMatchingNodes(nodes, 'Guardar').map((n) => n.resourceId)).toEqual([
      'btn_save_1',
      'btn_save_2',
    ]);
    // #n picks 1-based n-th match
    expect(findUiNode(nodes, 'Guardar#2')?.resourceId).toBe('btn_save_2');
    expect(findUiNode(nodes, 'Guardar#3')).toBeUndefined();
    // options.index is 0-based
    expect(findUiNode(nodes, 'Guardar', 1)?.resourceId).toBe('btn_save_2');

    // Prefix beats contains
    expect(findMatchingNodes(nodes, 'Guardar c').map((n) => n.resourceId)).toEqual(['btn_save_as']);

    // Case-insensitive contains fallback
    expect(findMatchingNodes(nodes, 'soporte').map((n) => n.resourceId)).toEqual(['iv_help']);

    // Literal "#102" still matches directly
    expect(findUiNode(nodes, 'Ticket #102')?.resourceId).toBe('tv_ticket');

    // RegExp works even with /g flag
    expect(findMatchingNodes(nodes, /DNI:\s*\d+/g).map((n) => n.resourceId)).toEqual(['tv_dni']);
  });

  it('escapes shell metacharacters and converts spaces to %s for input text', () => {
    expect(escapeAndroidInputText('hola mundo')).toBe('hola%smundo');
    expect(escapeAndroidInputText('a\\b')).toBe('a\\\\b');
    expect(escapeAndroidInputText(`p@ss$1! & (x) 'y' "z"`)).toBe(
      `p@ss\\$1\\!%s\\&%s\\(x\\)%s\\'y\\'%s\\"z\\"`,
    );
  });
});

describe('android PNG processing (crop & mask)', () => {
  it('masks by bounds string, text, and rect using maskColor, then crops by text+padding', () => {
    const base = makeSolidPng(400, 300, 255, 255, 255);
    const nodes = [
      {
        text: 'Tarjeta',
        contentDesc: '',
        resourceId: 'card',
        className: 'android.view.View',
        clickable: false,
        bounds: { x1: 50, y1: 50, x2: 200, y2: 150 },
      },
      {
        text: 'DNI: 1234',
        contentDesc: '',
        resourceId: 'dni',
        className: 'android.widget.TextView',
        clickable: false,
        bounds: { x1: 60, y1: 60, x2: 100, y2: 80 },
      },
    ];

    const processed = processAndroidScreenshot(base, {
      nodes,
      mask: ['DNI: 1234', '[120,60][140,80]', { x: 160, y: 60, width: 20, height: 20 }],
      maskColor: '#112233',
      crop: { text: 'Tarjeta', padding: 10 },
    });

    const out = PNG.sync.read(processed);
    expect(out.width).toBe(170); // (200-50) + 20
    expect(out.height).toBe(120); // (150-50) + 20

    // Inside unmasked area (local 5,5 = global 45,45) -> white
    expect(readPixel(processed, 5, 5)).toEqual([255, 255, 255, 255]);
    // Inside text mask (global 70,70 -> local 30,30) -> #112233
    expect(readPixel(processed, 30, 30)).toEqual([0x11, 0x22, 0x33, 255]);
    // Inside bounds mask (global 130,70 -> local 90,30) -> #112233
    expect(readPixel(processed, 90, 30)).toEqual([0x11, 0x22, 0x33, 255]);
    // Inside rect mask (global 170,70 -> local 130,30) -> #112233
    expect(readPixel(processed, 130, 30)).toEqual([0x11, 0x22, 0x33, 255]);
  });

  it('uses default #9ca3af mask color and returns raw PNG untouched when no crop/mask', () => {
    const base = makeSolidPng(100, 100, 10, 20, 30);
    expect(processAndroidScreenshot(base, {})).toBe(base);

    const masked = processAndroidScreenshot(base, {
      mask: [{ x: 10, y: 10, width: 20, height: 20 }],
    });
    expect(readPixel(masked, 15, 15)).toEqual([0x9c, 0xa3, 0xaf, 255]);
    expect(readPixel(masked, 5, 5)).toEqual([10, 20, 30, 255]);
  });

  it('rejects invalid PNG buffers (e.g. CRLF mangled or text output)', () => {
    expect(() => processAndroidScreenshot(Buffer.from('not a png'), {})).toThrow(/valid PNG/);
  });
});

describe('android session setup, teardown, launch & actions', () => {
  it('runs setup/teardown sequence, ignores timezone failure, and executes all device actions', async () => {
    const calls: Array<{ args: string[]; opts?: AdbExecOptions }> = [];
    let dumpCount = 0;
    const pngBytes = makeSolidPng(100, 100, 20, 40, 60);

    const executor: AdbExecutor = async (_bin, args, opts) => {
      calls.push({ args, opts });
      if (args[0] === 'devices') {
        return { stdout: Buffer.from('List of devices attached\nemulator-5554\tdevice\n'), stderr: '' };
      }
      if (args.includes('persist.sys.timezone')) {
        throw new Error('permission denied');
      }
      if (args.includes('wm') && args.includes('size')) {
        return { stdout: Buffer.from('Physical size: 1080x2400\n'), stderr: '' };
      }
      if (args.includes('uiautomator')) {
        dumpCount++;
        return { stdout: Buffer.from(dumpCount < 2 ? '<hierarchy></hierarchy>' : SAMPLE_XML), stderr: '' };
      }
      if (args.includes('screencap')) {
        return { stdout: pngBytes, stderr: '' };
      }
      return { stdout: Buffer.alloc(0), stderr: '' };
    };

    const session = createAndroidSession({
      adbPath: '/fake/adb',
      config: {
        package: 'com.demo.app',
        activity: '.MainActivity',
        serial: 'emulator-5554',
        reverse: [8090, 3000],
        timezone: 'America/Lima',
        demoMode: true,
      },
      executor,
      sleep: async () => {},
      pollIntervalMs: 1,
    });

    await session.setup();
    await session.device.launch();
    const tapped = await session.device.tap('Guardar#2');
    expect(tapped.resourceId).toBe('btn_save_2');
    await session.device.type('hola mundo');
    await session.device.back();
    await session.device.key(66);
    await session.device.scroll('down');
    await session.device.scroll('up');
    await session.device.draw([
      { x: 10, y: 20 },
      { x: 30, y: 40 },
      { x: 50, y: 60 },
    ]);
    const shot = await session.screenshot();
    expect(shot.equals(pngBytes)).toBe(true);
    await session.teardown();

    const joined = calls.map((c) => c.args.join(' '));
    expect(joined[0]).toBe('devices');
    expect(joined).toContain('-s emulator-5554 wait-for-device');
    expect(joined).toContain('-s emulator-5554 shell setprop persist.sys.timezone America/Lima');
    expect(joined).toContain('-s emulator-5554 reverse tcp:8090 tcp:8090');
    expect(joined).toContain('-s emulator-5554 reverse tcp:3000 tcp:3000');
    expect(joined).toContain('-s emulator-5554 shell settings put global sysui_demo_allowed 1');
    expect(joined).toContain('-s emulator-5554 shell am broadcast -a com.android.systemui.demo -e command enter');
    expect(joined).toContain('-s emulator-5554 shell am start -n com.demo.app/.MainActivity');
    expect(joined).toContain('-s emulator-5554 shell input tap 601 241');
    expect(joined).toContain('-s emulator-5554 shell input text hola%smundo');
    expect(joined).toContain('-s emulator-5554 shell input keyevent 4');
    expect(joined).toContain('-s emulator-5554 shell input keyevent 66');
    expect(joined).toContain('-s emulator-5554 shell input swipe 540 1800 540 600 300');
    expect(joined).toContain('-s emulator-5554 shell input swipe 540 600 540 1800 300');
    expect(joined).toContain('-s emulator-5554 shell input motionevent DOWN 10 20');
    expect(joined).toContain('-s emulator-5554 shell input motionevent MOVE 30 40');
    expect(joined).toContain('-s emulator-5554 shell input motionevent UP 50 60');
    expect(joined).toContain('-s emulator-5554 shell am broadcast -a com.android.systemui.demo -e command exit');
    expect(joined).toContain('-s emulator-5554 reverse --remove tcp:3000');
    expect(joined).toContain('-s emulator-5554 reverse --remove tcp:8090');
  });

  it('supports launchUrl and monkey fallback launch modes', async () => {
    const commands: string[] = [];
    const executor: AdbExecutor = async (_bin, args) => {
      commands.push(args.join(' '));
      return { stdout: Buffer.alloc(0), stderr: '' };
    };

    const withUrl = createAndroidSession({
      adbPath: 'adb',
      config: { package: 'host.exp.exponent', launchUrl: 'exp://localhost:8090' },
      executor,
    });
    await withUrl.device.launch();

    const withMonkey = createAndroidSession({
      adbPath: 'adb',
      config: { package: 'com.demo.app' },
      executor,
    });
    await withMonkey.device.launch();

    expect(commands).toEqual([
      'shell am start -a android.intent.action.VIEW -d exp://localhost:8090',
      'shell monkey -p com.demo.app 1',
    ]);
  });

  it('fails clearly when no device is ready or multiple devices lack serial', async () => {
    const emptyExec: AdbExecutor = async () => ({
      stdout: Buffer.from('List of devices attached\n\n'),
      stderr: '',
    });
    const s1 = createAndroidSession({ adbPath: 'adb', config: { package: 'com.demo' }, executor: emptyExec });
    await expect(s1.setup()).rejects.toThrow(/No ready Android device/);

    const multiExec: AdbExecutor = async () => ({
      stdout: Buffer.from('List of devices attached\nemulator-5554\tdevice\nemulator-5556\tdevice\n'),
      stderr: '',
    });
    const s2 = createAndroidSession({ adbPath: 'adb', config: { package: 'com.demo' }, executor: multiExec });
    await expect(s2.setup()).rejects.toThrow(/app\.android\.serial/);
  });
});

describe('runRecapture android integration', () => {
  it('validates app.android config schema', () => {
    const schema = createHandoverConfigSchema('en');
    const parsed = schema.parse({
      organization: 'Demo',
      app: {
        android: {
          package: 'com.demo.app',
          reverse: [8090],
        },
      },
    });
    expect(parsed.app.android).toEqual({
      package: 'com.demo.app',
      reverse: [8090],
      demoMode: true,
    });
    expect(parsed.app.baseUrl).toBeUndefined();
  });

  it('captures android shots without launching Chromium, masks/crops PNGs, runs teardown on failure, and hides credentials', async () => {
    const userEnv = 'HANDOVER_ANDROID_TEST_USER';
    const passEnv = 'HANDOVER_ANDROID_TEST_PASS';
    const secretPassword = 'ultra-secret-password-999';
    process.env[userEnv] = 'tec-demo';
    process.env[passEnv] = secretPassword;

    const dir = await makeManual({
      '_login.android.mjs': `export async function login(device, { user, password }) {
  await device.launch();
  await device.type(user);
  await device.type(password);
}`,
      'mobile.capture.mjs': `export default {
  platform: 'android',
  role: 'tecnico',
  timeout: 2000,
  maskColor: '#00ff00',
  shots: [
    {
      name: 'android-home',
      async steps(device) {
        await device.tap('Guardar');
      },
      waitMs: 10,
      crop: { x: 0, y: 0, width: 200, height: 150 },
      mask: [{ x: 10, y: 10, width: 20, height: 20 }],
    },
    {
      name: 'android-broken',
      async steps() {
        throw new Error('broken with ${secretPassword}');
      },
    },
  ],
};`,
    });

    const adbCalls: Array<{ args: string[]; redact?: boolean }> = [];
    const pngBuf = makeSolidPng(400, 300, 255, 255, 255);
    const adbExecutor: AdbExecutor = async (_bin, args, opts) => {
      adbCalls.push({ args, redact: opts?.redact });
      if (args[0] === 'devices') {
        return { stdout: Buffer.from('List of devices attached\nemulator-5554\tdevice\n'), stderr: '' };
      }
      if (args.includes('uiautomator')) {
        return { stdout: Buffer.from(SAMPLE_XML), stderr: '' };
      }
      if (args.includes('screencap')) {
        return { stdout: pngBuf, stderr: '' };
      }
      return { stdout: Buffer.alloc(0), stderr: '' };
    };

    const launchSpy = vi.spyOn(chromium, 'launch');
    try {
      expect(await listRecipeShots(dir)).toEqual(['android-home', 'android-broken']);

      const result = await runRecapture({
        manualDir: dir,
        app: {
          viewport: { width: 1280, height: 720 },
          roles: [{ id: 'tecnico', name: 'Técnico', userEnv, passwordEnv: passEnv }],
          android: {
            package: 'com.demo.app',
            reverse: [8090],
            adb: process.execPath, // guaranteed existing file for resolveAdb
          },
        },
        adbExecutor,
        sleep: async () => {},
      });

      expect(launchSpy).not.toHaveBeenCalled();
      expect(result.captured).toEqual(['android-home']);
      expect(result.failed).toHaveLength(1);
      expect(result.failed[0].name).toBe('android-broken');
      expect(result.failed[0].error).not.toContain(secretPassword);
      expect(result.failed[0].error).toContain('[REDACTED]');

      // Password input call was flagged redact: true; user input was not.
      const passCall = adbCalls.find((c) => c.args[2] === 'text' && c.args[3] === secretPassword);
      const userCall = adbCalls.find((c) => c.args[2] === 'text' && c.args[3] === 'tec-demo');
      expect(passCall?.redact).toBe(true);
      expect(userCall?.redact).toBeFalsy();

      // Teardown still ran even though android-broken failed.
      const cmds = adbCalls.map((c) => c.args.join(' '));
      expect(cmds).toContain('shell am broadcast -a com.android.systemui.demo -e command exit');
      expect(cmds).toContain('reverse --remove tcp:8090');

      const outPng = await fs.readFile(path.join(dir, 'assets', 'android-home.png'));
      const decoded = PNG.sync.read(outPng);
      expect(decoded.width).toBe(200);
      expect(decoded.height).toBe(150);
      expect(readPixel(outPng, 15, 15)).toEqual([0, 255, 0, 255]);
    } finally {
      launchSpy.mockRestore();
      delete process.env[userEnv];
      delete process.env[passEnv];
    }
  });

  it('validates android vs web recipe schemas distinctly', async () => {
    const badAndroid = await makeManual({
      'bad.capture.mjs': `export default { platform: 'android', shots: [{ name: 's1', path: '/nope' }] };`,
    });
    await expect(
      runRecapture({
        manualDir: badAndroid,
        app: { viewport: { width: 800, height: 600 }, roles: [], android: { package: 'com.demo' } },
      }),
    ).rejects.toThrow(/Invalid Android capture recipe/);

    const badPlatform = await makeManual({
      'ios.capture.mjs': `export default { platform: 'ios', shots: [{ name: 's1', path: '/' }] };`,
    });
    await expect(
      runRecapture({
        manualDir: badPlatform,
        app: { baseUrl: 'http://localhost:3000', viewport: { width: 800, height: 600 }, roles: [] },
      }),
    ).rejects.toThrow(/platform/);
  });

  it('allows CLI recapture without app.baseUrl when app.android is configured', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-cli-android-'));
    tempDirs.push(dir);
    await fs.writeFile(
      path.join(dir, 'handover.config.yaml'),
      'locale: en\norganization: "Demo"\napp:\n  android:\n    package: com.demo.app\n',
      'utf8',
    );
    const logs: string[] = [];
    const errors: string[] = [];
    const io: CliIo = {
      log: (m) => logs.push(m),
      warn: (m) => logs.push(m),
      error: (m) => errors.push(m),
    };
    const mockRecapture = vi.fn(async () => ({ captured: ['a1'], failed: [] }));
    const code = await runCli(['recapture', '--dir', dir], { io, recapture: mockRecapture });
    expect(code).toBe(0);
    expect(errors).toEqual([]);
    expect(mockRecapture).toHaveBeenCalledWith(
      expect.objectContaining({
        app: expect.objectContaining({
          android: expect.objectContaining({ package: 'com.demo.app', demoMode: true }),
        }),
      }),
    );
  });
});

const DEVICES_OUT = 'List of devices attached\nemulator-5554\tdevice\n';

interface FakeAdbOptions {
  power?: string[];
  dumps?: string[];
  inputMethod?: string[];
  png?: Buffer;
}

function makeFakeAdb(opts: FakeAdbOptions = {}): { executor: AdbExecutor; cmds: string[] } {
  const cmds: string[] = [];
  const power = [...(opts.power ?? [])];
  const dumps = [...(opts.dumps ?? [])];
  const ime = [...(opts.inputMethod ?? [])];
  const executor: AdbExecutor = async (_bin, args) => {
    cmds.push(args.join(' '));
    if (args[0] === 'devices') return { stdout: Buffer.from(DEVICES_OUT), stderr: '' };
    if (args.includes('power')) {
      const next = power.length > 1 ? power.shift()! : (power[0] ?? 'mWakefulness=Awake');
      return { stdout: Buffer.from(next), stderr: '' };
    }
    if (args.includes('input_method')) {
      const next = ime.length > 1 ? ime.shift()! : (ime[0] ?? 'mInputShown=false');
      return { stdout: Buffer.from(next), stderr: '' };
    }
    if (args.includes('uiautomator')) {
      const next = dumps.length > 1 ? dumps.shift()! : (dumps[0] ?? SAMPLE_XML);
      return { stdout: Buffer.from(next), stderr: '' };
    }
    if (args.includes('screencap')) return { stdout: opts.png ?? makeSolidPng(400, 300), stderr: '' };
    return { stdout: Buffer.alloc(0), stderr: '' };
  };
  return { executor, cmds };
}

function makeSession(fake: { executor: AdbExecutor }, config: Record<string, unknown> = {}) {
  return createAndroidSession({
    adbPath: 'adb',
    config: { package: 'com.demo.app', demoMode: false, ...config },
    executor: fake.executor,
    sleep: async () => {},
    pollIntervalMs: 1,
  });
}

describe('android robustness: wake, dump retries, fresh app, keyboard, text', () => {
  it('wakes the screen and dismisses the keyguard before anything else, retrying until Awake', async () => {
    const fake = makeFakeAdb({ power: ['mWakefulness=Asleep', 'mWakefulness=Awake'] });
    const session = makeSession(fake, { demoMode: true });
    await session.setup();
    const wake = fake.cmds.indexOf('shell input keyevent 224');
    expect(fake.cmds.slice(0, 2)).toEqual(['devices', 'wait-for-device']);
    expect(wake).toBe(2);
    expect(fake.cmds[wake + 1]).toBe('shell wm dismiss-keyguard');
    expect(fake.cmds.filter((c) => c === 'shell dumpsys power')).toHaveLength(2);
    expect(fake.cmds.filter((c) => c === 'shell input keyevent 224')).toHaveLength(2);
    expect(wake).toBeLessThan(fake.cmds.indexOf('shell settings put global sysui_demo_allowed 1'));
  });

  it('fails clearly when the screen never wakes', async () => {
    const fake = makeFakeAdb({ power: ['mWakefulness=Asleep'] });
    await expect(makeSession(fake).setup()).rejects.toThrow(/did not wake up.*Asleep/);
  });

  it('sends the extra demo-mode network commands for a consistent status bar', async () => {
    const fake = makeFakeAdb();
    await makeSession(fake, { demoMode: true }).setup();
    expect(fake.cmds).toContain(
      'shell am broadcast -a com.android.systemui.demo -e command network -e wifi show -e level 4 -e mobile show -e datatype none -e level 4',
    );
  });

  it('retries "null root node" and empty dumps, then throws a clear error', async () => {
    expect(() => parseUiDumpXml('ERROR: null root node returned by UiTestAutomationBridge.')).toThrow(
      /null root node/,
    );

    const flaky = makeFakeAdb({
      dumps: ['ERROR: null root node returned by UiTestAutomationBridge.', '<hierarchy></hierarchy>', SAMPLE_XML],
    });
    const nodes = await makeSession(flaky).device.dump();
    expect(nodes.length).toBe(7);
    expect(flaky.cmds.filter((c) => c.includes('uiautomator'))).toHaveLength(3);

    const dead = makeFakeAdb({ dumps: ['ERROR: null root node returned by UiTestAutomationBridge.'] });
    await expect(makeSession(dead).device.dump()).rejects.toThrow(/null root node/);
    expect(dead.cmds.filter((c) => c.includes('uiautomator'))).toHaveLength(4);

    const empty = makeFakeAdb({ dumps: ['<hierarchy></hierarchy>'] });
    await expect(makeSession(empty).device.dump()).rejects.toThrow(/empty UI dump/);
  });

  it('launch({ fresh }) and resetApp force-stop the package first and never clear data', async () => {
    const fake = makeFakeAdb();
    const session = makeSession(fake, { activity: '.MainActivity' });
    await session.device.launch();
    await session.device.launch({ fresh: true });
    await session.device.resetApp();
    expect(fake.cmds).toEqual([
      'shell am start -n com.demo.app/.MainActivity',
      'shell am force-stop com.demo.app',
      'shell am start -n com.demo.app/.MainActivity',
      'shell am force-stop com.demo.app',
      'shell am start -n com.demo.app/.MainActivity',
    ]);
    expect(fake.cmds.join('\n')).not.toContain('pm clear');
  });

  it('hideKeyboard acts only when the IME is shown: ESCAPE first, then back if still shown', async () => {
    const hidden = makeFakeAdb({ inputMethod: ['mInputShown=false'] });
    await makeSession(hidden).device.hideKeyboard();
    expect(hidden.cmds.some((c) => c.includes('keyevent'))).toBe(false);

    const escapes = makeFakeAdb({ inputMethod: ['mInputShown=true', 'mInputShown=false'] });
    await makeSession(escapes).device.hideKeyboard();
    expect(escapes.cmds.filter((c) => c.includes('keyevent'))).toEqual(['shell input keyevent 111']);

    const stubborn = makeFakeAdb({ inputMethod: ['mInputShown=true'] });
    await makeSession(stubborn).device.hideKeyboard();
    expect(stubborn.cmds.filter((c) => c.includes('keyevent'))).toEqual([
      'shell input keyevent 111',
      'shell input keyevent 4',
    ]);
  });

  it('clearText deletes as many characters as the focused field holds; type({ clear }) clears first', async () => {
    const xml = `<hierarchy><node text="" class="android.widget.FrameLayout" clickable="false" bounds="[0,0][1080,1920]">
      <node text="abc@demo.pe" class="android.widget.EditText" focused="true" clickable="true" bounds="[10,10][500,100]" />
    </node></hierarchy>`;
    const fake = makeFakeAdb({ dumps: [xml] });
    const session = makeSession(fake);
    await session.device.type('nuevo', { clear: true });
    const del = `shell input keyevent ${Array(13).fill('67').join(' ')}`; // 11 chars + 2 margin
    expect(fake.cmds.filter((c) => c.includes('keyevent') || c.includes('input text'))).toEqual([
      'shell input keyevent 123',
      del,
      'shell input text nuevo',
    ]);

    const noFocus = makeFakeAdb({ dumps: [SAMPLE_XML] });
    await makeSession(noFocus).device.clearText();
    const dels = noFocus.cmds.find((c) => c.startsWith('shell input keyevent 67'))!;
    expect(dels.split(' ').filter((t) => t === '67')).toHaveLength(40);
  });

  it('refuses non-ASCII text with the offending characters, without leaking sensitive values', async () => {
    const fake = makeFakeAdb();
    const session = makeSession(fake);
    await expect(session.device.type('Peña José')).rejects.toThrow(/"ñ", "é"/);
    await expect(session.device.type('clavé-secreta', { sensitive: true })).rejects.toThrow(
      /sensitive text contains others \(not listed\)/,
    );
    await expect(session.device.type('clavé-secreta', { sensitive: true })).rejects.not.toThrow(/é/);
    expect(fake.cmds.some((c) => c.includes('input text'))).toBe(false);
  });
});

describe('android matching: resource-id, clickable preference and ancestors', () => {
  const XML = `<hierarchy>
    <node text="" resource-id="com.app:id/root" class="android.widget.FrameLayout" clickable="false" bounds="[0,0][1080,1920]">
      <node text="" resource-id="com.app:id/card" class="android.view.ViewGroup" clickable="true" bounds="[40,300][1040,600]">
        <node text="Medidor 123" resource-id="com.app:id/title" class="android.widget.TextView" clickable="false" bounds="[60,320][500,380]" />
      </node>
      <node text="Medidor 123" resource-id="com.app:id/header" class="android.widget.TextView" clickable="false" bounds="[40,100][500,160]" />
      <node text="" content-desc="Nuevo" resource-id="com.app:id/fab" class="android.widget.ImageButton" clickable="true" bounds="[900,1700][1040,1840]" />
    </node>
  </hierarchy>`;

  it('matches id: targets by full or short resource id', () => {
    const nodes = parseUiDumpXml(XML);
    expect(findUiNode(nodes, 'id:com.app:id/fab')?.contentDesc).toBe('Nuevo');
    expect(findUiNode(nodes, 'id:fab')?.resourceId).toBe('com.app:id/fab');
    expect(findUiNode(nodes, 'id:nope')).toBeUndefined();
  });

  it('prefers a clickable node among several matches and exposes the nearest clickable ancestor', () => {
    const nodes = parseUiDumpXml(XML);
    // Both labels are non-clickable: first match wins, but its clickable ancestor is the card.
    const label = findUiNode(nodes, 'Medidor 123')!;
    expect(label.resourceId).toBe('com.app:id/title');
    expect(label.clickableAncestorBounds).toEqual({ x1: 40, y1: 300, x2: 1040, y2: 600 });
    expect(tapCenter(tapBounds(label))).toEqual({ x: 540, y: 450 });
    expect(tapBounds(nodes.find((n) => n.resourceId === 'com.app:id/header')!)).toEqual({
      x1: 40,
      y1: 100,
      x2: 500,
      y2: 160,
    });

    const withClickable = parseUiDumpXml(
      `<hierarchy><node text="Ok" clickable="false" bounds="[0,0][10,10]" /><node text="Ok" clickable="true" resource-id="b" bounds="[20,20][40,40]" /></hierarchy>`,
    );
    expect(findUiNode(withClickable, 'Ok')?.resourceId).toBe('b');
    expect(findUiNode(withClickable, 'Ok', 0)?.clickable).toBe(false);
  });

  it('crop.text with container crops the whole clickable card instead of the matched node', () => {
    const nodes = parseUiDumpXml(XML);
    const base = makeSolidPng(1080, 1920);
    const node = processAndroidScreenshot(base, { crop: { text: 'Medidor 123' }, nodes });
    expect(PNG.sync.read(node).width).toBe(440);
    const card = processAndroidScreenshot(base, { crop: { text: 'Medidor 123', container: true }, nodes });
    const decoded = PNG.sync.read(card);
    expect([decoded.width, decoded.height]).toEqual([1000, 300]);
  });

  it('taps the card center when the matched label is not clickable', async () => {
    const fake = makeFakeAdb({ dumps: [XML] });
    await makeSession(fake).device.tap('Medidor 123');
    expect(fake.cmds).toContain('shell input tap 540 450');
  });

  it('formats dump nodes for "recapture --dump"', () => {
    const lines = formatUiNodes(parseUiDumpXml(XML));
    expect(lines).toContain(
      'content-desc="Nuevo" resource-id="com.app:id/fab" clickable=true bounds=[900,1700][1040,1840]',
    );
    expect(lines.some((l) => l.startsWith('text="Medidor 123"'))).toBe(true);
    expect(lines.every((l) => /bounds=\[/.test(l))).toBe(true);
  });
});

describe('runRecapture android: fresh app between roles and recipe files, login timeout, --dump', () => {
  const baseApp = (roles: Array<Record<string, unknown>> = []) => ({
    viewport: { width: 800, height: 600 },
    roles: roles as never,
    android: { package: 'com.demo.app', demoMode: false, adb: process.execPath },
  });

  it('restarts the app per role and per recipe file unless fresh: false', async () => {
    const dir = await makeManual({
      'a.capture.mjs': `export default { platform: 'android', shots: [{ name: 'a1' }] };`,
      'b.capture.mjs': `export default { platform: 'android', shots: [{ name: 'b1' }] };`,
      'c.capture.mjs': `export default { platform: 'android', fresh: false, shots: [{ name: 'c1' }] };`,
      'd.capture.mjs': `export default { platform: 'android', role: 'x', shots: [{ name: 'd1' }] };`,
    });
    const fake = makeFakeAdb();
    const result = await runRecapture({
      manualDir: dir,
      app: baseApp([{ id: 'x', name: 'X' }]),
      adbExecutor: fake.executor,
      sleep: async () => {},
    });
    expect(result.failed).toEqual([]);
    expect(result.captured).toEqual(['a1', 'b1', 'c1', 'd1']);
    const timeline = fake.cmds.filter((c) => c.includes('force-stop') || c.includes('screencap'));
    expect(timeline).toEqual([
      'shell am force-stop com.demo.app', // start of the unauthenticated role
      'exec-out screencap -p', // a1
      'shell am force-stop com.demo.app', // before b.capture.mjs
      'exec-out screencap -p', // b1
      // c.capture.mjs has fresh: false -> no restart
      'exec-out screencap -p', // c1
      'shell am force-stop com.demo.app', // new role
      'exec-out screencap -p', // d1
    ]);
    expect(fake.cmds.join('\n')).not.toContain('pm clear');
  });

  it('applies the recipe timeout to the login step', async () => {
    process.env.HANDOVER_AT_USER = 'u';
    process.env.HANDOVER_AT_PASS = 'p';
    try {
      const dir = await makeManual({
        '_login.android.mjs': `export async function login(device) { await device.waitFor('Nunca existe'); }`,
        'a.capture.mjs': `export default { platform: 'android', role: 'x', timeout: 40, shots: [{ name: 'a1' }] };`,
      });
      const fake = makeFakeAdb();
      const started = Date.now();
      const result = await runRecapture({
        manualDir: dir,
        app: baseApp([{ id: 'x', name: 'X', userEnv: 'HANDOVER_AT_USER', passwordEnv: 'HANDOVER_AT_PASS' }]),
        adbExecutor: fake.executor,
        sleep: async () => {},
      });
      expect(result.failed[0].error).toMatch(/Timed out after 40ms/);
      expect(Date.now() - started).toBeLessThan(5000);
    } finally {
      delete process.env.HANDOVER_AT_USER;
      delete process.env.HANDOVER_AT_PASS;
    }
  });

  it('defaults the Android timeout to 20 s', async () => {
    const { DEFAULT_ANDROID_TIMEOUT_MS } = await import('../src/recapture/android.js');
    expect(DEFAULT_ANDROID_TIMEOUT_MS).toBe(20000);
  });

  it('prints the current screen nodes with recapture --dump and needs app.android', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-cli-dump-'));
    tempDirs.push(dir);
    await fs.writeFile(
      path.join(dir, 'handover.config.yaml'),
      'locale: en\norganization: "Demo"\napp:\n  android:\n    package: com.demo.app\n',
      'utf8',
    );
    const logs: string[] = [];
    const errors: string[] = [];
    const io: CliIo = { log: (m) => logs.push(m), warn: (m) => logs.push(m), error: (m) => errors.push(m) };
    const androidDump = vi.fn(async () => parseUiDumpXml(SAMPLE_XML));
    const recapture = vi.fn(async () => ({ captured: [], failed: [] }));
    const code = await runCli(['recapture', '--dump', '--dir', dir], { io, androidDump, recapture });
    expect(code).toBe(0);
    expect(recapture).not.toHaveBeenCalled();
    expect(logs.join('\n')).toContain('resource-id="btn_save_1" clickable=true bounds=[100,200][300,280]');

    const webDir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-cli-dump-web-'));
    tempDirs.push(webDir);
    await fs.writeFile(
      path.join(webDir, 'handover.config.yaml'),
      'locale: en\norganization: "Demo"\napp:\n  baseUrl: http://localhost:3000\n',
      'utf8',
    );
    expect(await runCli(['recapture', '--dump', '--dir', webDir], { io, androidDump })).toBe(1);
    expect(errors.join('\n')).toContain('--dump requires app.android');
  });
});
