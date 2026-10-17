import fs from 'node:fs/promises';
import path from 'node:path';
import { HandoverDocument } from '../schema/handover.schema.js';
import { HandoverStorage } from '../state/storage.js';

export interface DriverTourStep {
  element: string;
  popover: {
    title: string;
    description: string;
    side?: 'top' | 'bottom' | 'left' | 'right';
  };
}

export async function exportDriverJsTours(doc: HandoverDocument, storage: HandoverStorage): Promise<string> {
  const toursMap: Record<string, { roleId: string; title: string; steps: DriverTourStep[] }> = {};

  for (const wf of doc.workflows) {
    const stepsList: DriverTourStep[] = [];

    for (const s of wf.steps) {
      if (s.selector) {
        stepsList.push({
          element: s.selector,
          popover: {
            title: s.actionTitle,
            description: s.instruction,
            side: 'bottom'
          }
        });
      }
      for (const callout of s.callouts) {
        if (callout.selector) {
          stepsList.push({
            element: callout.selector,
            popover: {
              title: `(${callout.badgeNumber}) ${callout.label}`,
              description: callout.instructionOrRule,
              side: 'top'
            }
          });
        }
      }
    }

    if (stepsList.length > 0) {
      toursMap[wf.id] = {
        roleId: wf.roleId,
        title: wf.title,
        steps: stepsList
      };
    }
  }

  const outputPath = path.join(storage.paths.distDir, 'tours.driver.json');
  await fs.writeFile(outputPath, JSON.stringify(toursMap, null, 2), 'utf-8');

  return outputPath;
}
