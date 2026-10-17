import sharp from 'sharp';
import fs from 'node:fs/promises';
import { CalloutAnnotation } from '../schema/handover.schema.js';

export async function stampCalloutsOnImage(
  imagePath: string,
  callouts: CalloutAnnotation[],
  scaleFactor = 2
): Promise<void> {
  const metadata = await sharp(imagePath).metadata();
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

    // Cuadro de destaque del campo
    svgElements.push(`
      <rect 
        x="${scaledX}" 
        y="${scaledY}" 
        width="${scaledW}" 
        height="${scaledH}" 
        fill="rgba(59, 130, 246, 0.08)" 
        stroke="#2563eb" 
        stroke-width="3" 
        stroke-dasharray="6,4" 
        rx="6" 
      />
    `);

    // Pin circular numerado
    const badgeRadius = 18;
    const badgeX = Math.max(badgeRadius + 4, scaledX);
    const badgeY = Math.max(badgeRadius + 4, scaledY);

    svgElements.push(`
      <g>
        <circle cx="${badgeX}" cy="${badgeY}" r="${badgeRadius}" fill="#2563eb" stroke="#ffffff" stroke-width="3" />
        <text x="${badgeX}" y="${badgeY + 5}" font-family="system-ui, sans-serif" font-size="16" font-weight="bold" fill="#ffffff" text-anchor="middle">${callout.badgeNumber}</text>
      </g>
    `);
  }

  if (svgElements.length === 0) return;

  const svgOverlay = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      ${svgElements.join('\n')}
    </svg>
  `;

  const updatedBuffer = await sharp(imagePath)
    .composite([{ input: Buffer.from(svgOverlay), top: 0, left: 0 }])
    .png()
    .toBuffer();

  await fs.writeFile(imagePath, updatedBuffer);
}
