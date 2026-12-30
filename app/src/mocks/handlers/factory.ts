/* Creates a project from a won opportunity or an approved readiness pack. */
import type { Db } from '../db';
import { DEMO_DATE, nextId } from './common';

const addDays = (days: number) => new Date(Date.parse(DEMO_DATE) + days * 86_400_000).toISOString().slice(0, 10);

interface Source { name: string; client: string; sector: string; province: string; value: number; gate: number; stage: string; milestones: string[]; contract: string }

export function createProject(db: Db, s: Source) {
  const fee = Math.round(s.value * 0.12);
  const project = {
    id: nextId('P-2026-', db.projects, 3), name: s.name, client: s.client, sector: s.sector, province: s.province, contract: s.contract,
    tier: 'B' as const, gate: s.gate, stage: s.stage, fee, burn: 0, earned: 0, forecast: fee, health: 'good' as const, managerName: 'Naledi Dlamini',
    start: DEMO_DATE, end: addDays(600),
    milestones: s.milestones.map((name, i) => ({ name, date: addDays(60 * (i + 1)), status: 'planned' as const })),
  };
  db.projects.push(project);
  return project;
}
