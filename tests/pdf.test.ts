import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  convertDocxToPdf,
  detectWordAvailable,
  DOCKER_PDF_SCRIPT,
  findSofficeBinary,
  locateUpdateScript,
  parseDockerPdfMode,
  runDockerConversion,
  runLibreOfficeUnoConversion,
  WORD_COM_SCRIPT,
} from '../src/pdf/convert.js';
import { getStrings } from '../src/i18n.js';

describe('PDF converter method selection', () => {
  let tmpDir: string;

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-pdf-unit-'));
  });

  afterAll(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('prefers Microsoft Word COM on Windows when available', async () => {
    const runWordCom = vi.fn().mockResolvedValue(undefined);
    const findSoffice = vi.fn().mockResolvedValue('/usr/bin/soffice');
    const runLibreOffice = vi.fn().mockResolvedValue(undefined);

    const result = await convertDocxToPdf(
      path.join(tmpDir, 'in.docx'),
      path.join(tmpDir, 'out.pdf'),
      {
        platform: 'win32',
        detectWord: vi.fn().mockResolvedValue(true),
        runWordCom,
        findSoffice,
        runLibreOffice,
        findLoPython: async () => null,
      },
    );

    expect(result.method).toBe('word');
    expect(result.fieldsUpdated).toBe(true);
    expect(runWordCom).toHaveBeenCalledTimes(1);
    expect(findSoffice).not.toHaveBeenCalled();
    expect(runLibreOffice).not.toHaveBeenCalled();
  });

  it('falls back to LibreOffice when Word is unavailable on Windows', async () => {
    const runWordCom = vi.fn().mockResolvedValue(undefined);
    const runLibreOffice = vi.fn().mockResolvedValue(undefined);

    const result = await convertDocxToPdf(
      path.join(tmpDir, 'in.docx'),
      path.join(tmpDir, 'out.pdf'),
      {
        platform: 'win32',
        detectWord: vi.fn().mockResolvedValue(false),
        runWordCom,
        findSoffice: vi.fn().mockResolvedValue('C:\\Program Files\\LibreOffice\\program\\soffice.exe'),
        runLibreOffice,
        findLoPython: async () => null,
      },
    );

    expect(result.method).toBe('libreoffice');
    expect(result.fieldsUpdated).toBe(false);
    expect(result.message.toLowerCase()).toContain('warning');
    expect(runWordCom).not.toHaveBeenCalled();
    expect(runLibreOffice).toHaveBeenCalledTimes(1);
  });

  it('skips Word check on non-Windows platforms and uses LibreOffice', async () => {
    const detectWord = vi.fn().mockResolvedValue(true);
    const runLibreOffice = vi.fn().mockResolvedValue(undefined);

    const result = await convertDocxToPdf(
      path.join(tmpDir, 'in.docx'),
      path.join(tmpDir, 'out.pdf'),
      {
        platform: 'linux',
        detectWord,
        findSoffice: vi.fn().mockResolvedValue('/usr/bin/soffice'),
        runLibreOffice,
        findLoPython: async () => null,
      },
    );

    expect(result.method).toBe('libreoffice');
    expect(result.fieldsUpdated).toBe(false);
    expect(detectWord).not.toHaveBeenCalled();
    expect(runLibreOffice).toHaveBeenCalledTimes(1);
  });

  it('returns method none with a helpful message when neither converter exists', async () => {
    const result = await convertDocxToPdf(
      path.join(tmpDir, 'in.docx'),
      path.join(tmpDir, 'out.pdf'),
      {
        platform: 'win32',
        detectWord: vi.fn().mockResolvedValue(false),
        findSoffice: vi.fn().mockResolvedValue(null),
      },
    );

    expect(result.method).toBe('none');
    expect(result.fieldsUpdated).toBe(false);
    expect(result.message.length).toBeGreaterThan(20);
  });

  it('exports PDF via Word COM with heading bookmarks, structure tags, and two field/TOC update passes', () => {
    expect(WORD_COM_SCRIPT).toContain(
      '$doc.ExportAsFixedFormat($pdfPath, 17, $false, 0, 0, 1, 1, 0, $true, $true, 1, $true)',
    );
    expect(WORD_COM_SCRIPT.match(/\$doc\.Fields\.Update\(\)/g)).toHaveLength(2);
    expect(WORD_COM_SCRIPT.match(/\$toc\.Update\(\)/g)).toHaveLength(2);
    expect(WORD_COM_SCRIPT.match(/\$tof\.Update\(\)/g)).toHaveLength(2);
  });
});

describe('PDF converter real integration', () => {
  it('converts a generated .docx to a valid %PDF when Word or LibreOffice is installed', async () => {
    const hasWord = await detectWordAvailable();
    const soffice = await findSofficeBinary();

    if (!hasWord && !soffice) {
      return;
    }

    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-pdf-int-'));
    try {
      const docxPath = path.join(tmpDir, 'sample.docx');
      const pdfPath = path.join(tmpDir, 'sample.pdf');

      const doc = new Document({
        sections: [
          {
            children: [
              new Paragraph({
                children: [new TextRun('Handover PDF conversion smoke test')],
              }),
            ],
          },
        ],
      });

      const buffer = await Packer.toBuffer(doc);
      await fs.writeFile(docxPath, buffer);

      const result = await convertDocxToPdf(docxPath, pdfPath);
      expect(['word', 'libreoffice']).toContain(result.method);
      if (hasWord) {
        expect(result.method).toBe('word');
        expect(result.fieldsUpdated).toBe(true);
      }

      const pdfBuffer = await fs.readFile(pdfPath);
      expect(pdfBuffer.subarray(0, 4).toString('ascii')).toBe('%PDF');
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  }, 60_000);
});

describe('PDF engine selection (pdf.engine)', () => {
  const base = { platform: 'linux' as NodeJS.Platform };
  const paths: [string, string] = [path.join(os.tmpdir(), 'x-in.docx'), path.join(os.tmpdir(), 'x-out.pdf')];

  it('auto never uses docker', async () => {
    const detectDocker = vi.fn().mockResolvedValue(true);
    const runDocker = vi.fn();
    const r = await convertDocxToPdf(...paths, {
      ...base,
      findSoffice: async () => null,
      detectDocker,
      runDocker,
    });
    expect(r.method).toBe('none');
    expect(detectDocker).not.toHaveBeenCalled();
    expect(runDocker).not.toHaveBeenCalled();
  });

  it('docker engine runs the injected runner with the configured image', async () => {
    const runDocker = vi.fn().mockResolvedValue(undefined);
    const findSoffice = vi.fn().mockResolvedValue('/usr/bin/soffice');
    const r = await convertDocxToPdf(...paths, {
      ...base,
      engine: 'docker',
      dockerImage: 'example/lo:1',
      findSoffice,
      detectDocker: async () => true,
      runDocker,
    });
    expect(r.method).toBe('docker');
    expect(runDocker).toHaveBeenCalledWith('example/lo:1', path.resolve(paths[0]), path.resolve(paths[1]), expect.any(Number));
    expect(findSoffice).not.toHaveBeenCalled();
  });

  it('docker engine without pdf.image does not run docker and explains why', async () => {
    const runDocker = vi.fn();
    const r = await convertDocxToPdf(...paths, { ...base, engine: 'docker', detectDocker: async () => true, runDocker });
    expect(r.method).toBe('none');
    expect(r.message).toContain('pdf.image');
    expect(runDocker).not.toHaveBeenCalled();
  });

  it('docker engine without docker degrades to none', async () => {
    const r = await convertDocxToPdf(...paths, {
      ...base,
      engine: 'docker',
      detectDocker: async () => false,
      runDocker: vi.fn(),
    });
    expect(r.method).toBe('none');
    expect(r.message).toContain('pdf.engine: docker');
  });

  it('libreoffice engine skips Word on Windows', async () => {
    const runWordCom = vi.fn();
    const r = await convertDocxToPdf(...paths, {
      platform: 'win32',
      engine: 'libreoffice',
      detectWord: async () => true,
      runWordCom,
      findSoffice: async () => 'soffice',
      runLibreOffice: vi.fn().mockResolvedValue(undefined),
      findLoPython: async () => null,
    });
    expect(r.method).toBe('libreoffice');
    expect(runWordCom).not.toHaveBeenCalled();
  });

  it('none engine converts nothing', async () => {
    const findSoffice = vi.fn();
    const r = await convertDocxToPdf(...paths, { ...base, engine: 'none', findSoffice });
    expect(r.method).toBe('none');
    expect(findSoffice).not.toHaveBeenCalled();
  });
});

describe('LibreOffice con actualización de índices (UNO)', () => {
  const paths: [string, string] = [path.join(os.tmpdir(), 'u-in.docx'), path.join(os.tmpdir(), 'u-out.pdf')];
  const base = { platform: 'linux' as NodeJS.Platform, findSoffice: async () => '/usr/bin/soffice' };

  it('usa el camino UNO cuando hay Python con uno', async () => {
    const runUno = vi.fn().mockResolvedValue(undefined);
    const runPlain = vi.fn();
    const r = await convertDocxToPdf(...paths, {
      ...base,
      findLoPython: async () => '/usr/bin/python3',
      runLibreOfficeUno: runUno,
      runLibreOffice: runPlain,
    });
    expect(r.method).toBe('libreoffice');
    expect(r.fieldsUpdated).toBe(true);
    expect(runUno).toHaveBeenCalledWith(
      '/usr/bin/soffice',
      '/usr/bin/python3',
      path.resolve(paths[0]),
      path.resolve(paths[1]),
      expect.any(Number),
    );
    expect(runPlain).not.toHaveBeenCalled();
  });

  it('sin Python con uno cae a la conversión simple con aviso', async () => {
    const runPlain = vi.fn().mockResolvedValue(undefined);
    const r = await convertDocxToPdf(...paths, {
      ...base,
      findLoPython: async () => null,
      runLibreOfficeUno: vi.fn(),
      runLibreOffice: runPlain,
    });
    expect(r.fieldsUpdated).toBe(false);
    expect(r.message).toContain('Warning');
    expect(r.message).toContain('python3-uno');
    expect(runPlain).toHaveBeenCalledTimes(1);
  });

  it('si el camino UNO falla cae a la conversión simple e indica el motivo', async () => {
    const runPlain = vi.fn().mockResolvedValue(undefined);
    const r = await convertDocxToPdf(...paths, {
      ...base,
      findLoPython: async () => 'python3',
      runLibreOfficeUno: vi.fn().mockRejectedValue(new Error('boom')),
      runLibreOffice: runPlain,
    });
    expect(r.fieldsUpdated).toBe(false);
    expect(r.message).toContain('boom');
    expect(runPlain).toHaveBeenCalledTimes(1);
  });

  it('termina el proceso soffice y borra el perfil temporal al agotar el tiempo', async () => {
    const kill = vi.fn().mockResolvedValue(undefined);
    let profileDir = '';
    const io = {
      spawnSoffice: vi.fn((_soffice: string, args: string[]) => {
        const env = args.find((a) => a.startsWith('-env:UserInstallation='))!;
        expect(args.some((a) => a.startsWith('--accept=pipe,name=handover_'))).toBe(true);
        profileDir = path.dirname(fileURLToPath(env.slice('-env:UserInstallation='.length)));
        return { kill };
      }),
      runPython: vi.fn().mockRejectedValue(new Error('timed out')),
    };
    await expect(
      runLibreOfficeUnoConversion('soffice', 'python3', paths[0], paths[1], 10, io, 'script.py'),
    ).rejects.toThrow('timed out');
    expect(kill).toHaveBeenCalledTimes(1);
    expect(profileDir).not.toBe('');
    await expect(fs.access(profileDir)).rejects.toThrow();
  });

  it('el script de actualización existe y se localiza desde el código', () => {
    const script = locateUpdateScript();
    expect(script).not.toBeNull();
    expect(script!.endsWith('lo_update_export.py')).toBe(true);
  });
});

describe('Docker PDF con actualización de índices (UNO)', () => {
  it('monta el directorio de scripts en solo lectura y ejecuta el script sh con UNO y fallback', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-docker-unit-'));
    try {
      const docxPath = path.join(tmpDir, 'in.docx');
      const pdfPath = path.join(tmpDir, 'out.pdf');
      await fs.writeFile(docxPath, 'fake-docx');

      const fakeScript = path.join(tmpDir, 'scripts', 'lo_update_export.py');
      const expectedMount = `${path.dirname(fakeScript)}:/handover-scripts:ro`;
      let capturedArgs: string[] = [];
      let mountedWorkDir = '';

      const exec = vi.fn(async (_file: string, args: string[]) => {
        capturedArgs = args;
        const dataMount = args[args.indexOf('-v') + 1];
        mountedWorkDir = dataMount.slice(0, dataMount.lastIndexOf(':/data'));
        await fs.writeFile(path.join(mountedWorkDir, 'input.pdf'), '%PDF-1.4\n');
        return { stdout: 'noise\r\nHANDOVER_PDF_MODE=uno\r\n' };
      });

      const result = await runDockerConversion('example/lo:1', docxPath, pdfPath, 15_000, exec, fakeScript);

      expect(result).toEqual({ fieldsUpdated: true });
      expect(exec).toHaveBeenCalledTimes(1);
      expect(exec).toHaveBeenCalledWith('docker', expect.any(Array), { timeout: 15_000, windowsHide: true });
      expect(capturedArgs).toContain('--rm');
      expect(capturedArgs).toContain('HOME=/tmp');
      expect(capturedArgs).toContain(expectedMount);
      expect(capturedArgs).toContain('--entrypoint');
      expect(capturedArgs[capturedArgs.indexOf('--entrypoint') + 1]).toBe('sh');
      expect(capturedArgs).toContain('example/lo:1');
      expect(capturedArgs).toContain('-c');
      expect(capturedArgs[capturedArgs.indexOf('-c') + 1]).toBe(DOCKER_PDF_SCRIPT);
      expect(capturedArgs[capturedArgs.length - 1]).toMatch(/^handover_[0-9a-f]{12}$/);
      expect(capturedArgs[capturedArgs.indexOf('--name') + 1]).toMatch(/^handover-pdf-[0-9a-f]{12}$/);
      expect(await fs.readFile(pdfPath, 'ascii')).toBe('%PDF-1.4\n');
      await expect(fs.access(mountedWorkDir)).rejects.toThrow();
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('el script sh usa LF, verifica python3/uno, inicia soffice por pipe y cae a conversión simple', () => {
    expect(DOCKER_PDF_SCRIPT).not.toContain('\r');
    expect(DOCKER_PDF_SCRIPT).toContain('command -v python3');
    expect(DOCKER_PDF_SCRIPT).toContain('python3 -c "import uno"');
    expect(DOCKER_PDF_SCRIPT).toContain('HANDOVER_PDF_MODE=uno');
    expect(DOCKER_PDF_SCRIPT).toContain('HANDOVER_PDF_MODE=plain');
    expect(DOCKER_PDF_SCRIPT).toContain('--accept=pipe,name=$1;urp;StarOffice.ComponentContext');
    expect(DOCKER_PDF_SCRIPT).toContain('-env:UserInstallation=file:///tmp/lo-profile');
    expect(DOCKER_PDF_SCRIPT).toContain('python3 /handover-scripts/lo_update_export.py "$1" /data/input.docx /data/input.pdf');
    expect(DOCKER_PDF_SCRIPT).toContain('kill "$SOFFICE_PID"');
    expect(DOCKER_PDF_SCRIPT).toContain('exit "$RC"');
    expect(DOCKER_PDF_SCRIPT).toContain('soffice --headless --convert-to pdf --outdir /data /data/input.docx');
  });

  it('parsea el marcador HANDOVER_PDF_MODE y cae a plain si falta', () => {
    expect(parseDockerPdfMode('HANDOVER_PDF_MODE=uno\n')).toBe('uno');
    expect(parseDockerPdfMode('log\r\nHANDOVER_PDF_MODE=uno\r\nmore\n')).toBe('uno');
    expect(parseDockerPdfMode('HANDOVER_PDF_MODE=plain\n')).toBe('plain');
    expect(parseDockerPdfMode('HANDOVER_PDF_MODE=uno extra\n')).toBe('plain');
    expect(parseDockerPdfMode('')).toBe('plain');
  });

  it('omite el montaje de scripts si scriptPath es null y devuelve fieldsUpdated: false para plain', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-docker-plain-'));
    try {
      const docxPath = path.join(tmpDir, 'in.docx');
      const pdfPath = path.join(tmpDir, 'out.pdf');
      await fs.writeFile(docxPath, 'fake-docx');

      let capturedArgs: string[] = [];
      const exec = vi.fn(async (_file: string, args: string[]) => {
        capturedArgs = args;
        const dataMount = args[args.indexOf('-v') + 1];
        const workDir = dataMount.slice(0, dataMount.lastIndexOf(':/data'));
        await fs.writeFile(path.join(workDir, 'input.pdf'), '%PDF-1.4\n');
        return { stdout: 'HANDOVER_PDF_MODE=plain\n' };
      });

      const result = await runDockerConversion('example/lo:1', docxPath, pdfPath, 10_000, exec, null);

      expect(result).toEqual({ fieldsUpdated: false });
      expect(capturedArgs.some((a) => a.endsWith(':/handover-scripts:ro'))).toBe(false);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('elimina el contenedor propio y el directorio temporal si docker run falla', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-docker-fail-'));
    try {
      const docxPath = path.join(tmpDir, 'in.docx');
      const pdfPath = path.join(tmpDir, 'out.pdf');
      await fs.writeFile(docxPath, 'fake-docx');

      let containerName = '';
      let mountedWorkDir = '';
      const exec = vi.fn(async (_file: string, args: string[]) => {
        if (args[0] === 'run') {
          containerName = args[args.indexOf('--name') + 1];
          const dataMount = args[args.indexOf('-v') + 1];
          mountedWorkDir = dataMount.slice(0, dataMount.lastIndexOf(':/data'));
          throw new Error('docker timed out');
        }
        return { stdout: '' };
      });

      await expect(
        runDockerConversion('example/lo:1', docxPath, pdfPath, 10, exec, path.join(tmpDir, 'lo_update_export.py')),
      ).rejects.toThrow('docker timed out');
      expect(exec).toHaveBeenNthCalledWith(2, 'docker', ['rm', '-f', containerName], expect.any(Object));
      await expect(fs.access(mountedWorkDir)).rejects.toThrow();
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('selecciona el mensaje de éxito o aviso según el modo devuelto por Docker', async () => {
    const paths: [string, string] = [path.join(os.tmpdir(), 'd-in.docx'), path.join(os.tmpdir(), 'd-out.pdf')];
    const unoResult = await convertDocxToPdf(...paths, {
      platform: 'linux',
      engine: 'docker',
      dockerImage: 'example/lo:uno',
      detectDocker: async () => true,
      runDocker: async () => ({ fieldsUpdated: true }),
    });
    expect(unoResult.method).toBe('docker');
    expect(unoResult.fieldsUpdated).toBe(true);
    expect(unoResult.message.toLowerCase()).not.toContain('may not be updated');
    expect(unoResult.message.toLowerCase()).not.toContain('warning');

    const plainResult = await convertDocxToPdf(...paths, {
      platform: 'linux',
      engine: 'docker',
      dockerImage: 'example/lo:plain',
      detectDocker: async () => true,
      runDocker: async () => ({ fieldsUpdated: false }),
    });
    expect(plainResult.method).toBe('docker');
    expect(plainResult.fieldsUpdated).toBe(false);
    expect(plainResult.message.toLowerCase()).toContain('may not be updated');
    expect(plainResult.message).toContain('python3-uno');
  });

  it('expone mensajes localizados es/en para Docker UNO y plain', () => {
    const esUno = getStrings('es').cli.pdfResult('docker', true);
    const esPlain = getStrings('es').cli.pdfResult('docker', false);
    const enUno = getStrings('en').cli.pdfResult('docker', true);
    const enPlain = getStrings('en').cli.pdfResult('docker', false);

    expect(esUno).toContain('[PDF:docker]');
    expect(esUno).not.toContain('Aviso:');
    expect(esPlain).toContain('Aviso:');
    expect(esPlain).toContain('python3-uno');

    expect(enUno).toContain('[PDF:docker]');
    expect(enUno).not.toContain('Warning:');
    expect(enPlain).toContain('Warning:');
    expect(enPlain).toContain('python3-uno');
  });
});
