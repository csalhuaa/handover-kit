import sharp from 'sharp';
import fs from 'node:fs/promises';
import { CalloutAnnotation } from '../schema/handover.schema.js';

export async function stampCalloutsOnImage(
  inputImagePath: string,
  callouts: CalloutAnnotation[],
  outputPathOrScale?: string | number,
  scale = 2
): Promise<void> {
  let outputPath = inputImagePath;
  let scaleFactor = scale;

  if (typeof outputPathOrScale === 'string') {
    outputPath = outputPathOrScale;
  } else if (typeof outputPathOrScale === 'number') {
    scaleFactor = outputPathOrScale;
  }

  const metadata = await sharp(inputImagePath).metadata();
  const width = metadata.width || 1280;
  const height = metadata.height || 800;

  const svgElements: string[] = [];

  for (const callout of callouts) {
    if (!callout.boundingBox) continue;

    const { x, y, width: boxW, height: boxH } = callout.boundingBox;
    const scaledX = Math.round(x * scaleFactor);
    const scaledY = Math.round(y * scaleFactor);
    const scaledW = Math.round(boxW * scaleFactor);
    const scaledH = Math.round(boxH * scaleFactor);

    // Bounding box sobrio de enfoque (Swiss style: deep navy con trazo fino)
    svgElements.push(`
      <rect 
        x="${scaledX}" 
        y="${scaledY}" 
        width="${scaledW}" 
        height="${scaledH}" 
        fill="rgba(30, 58, 138, 0.04)" 
        stroke="#1e3a8a" 
        stroke-width="2" 
        stroke-dasharray="4,4" 
        rx="4" 
      />
    `);

    // Pin circular numerado Swiss (#1e3a8a con tipografía nítida)
    const badgeRadius = 16;
    const badgeX = Math.max(badgeRadius + 4, scaledX);
    const badgeY = Math.max(badgeRadius + 4, scaledY);

    svgElements.push(`
      <g>
        <circle cx="${badgeX}" cy="${badgeY}" r="${badgeRadius}" fill="#1e3a8a" stroke="#ffffff" stroke-width="2" />
        <text x="${badgeX}" y="${badgeY + 5}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="14" font-weight="700" fill="#ffffff" text-anchor="middle">${callout.badgeNumber}</text>
      </g>
    `);
  }

  if (svgElements.length === 0) {
    if (outputPath !== inputImagePath) {
      await fs.copyFile(inputImagePath, outputPath);
    }
    return;
  }

  const svgOverlay = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      ${svgElements.join('\n')}
    </svg>
  `;

  const updatedBuffer = await sharp(inputImagePath)
    .composite([{ input: Buffer.from(svgOverlay), top: 0, left: 0 }])
    .png()
    .toBuffer();

  await fs.writeFile(outputPath, updatedBuffer);
}
