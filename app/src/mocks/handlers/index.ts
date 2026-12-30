/* Mock implementation of api/openapi.yaml. Business rules live here, never in the screens. */
import { commercialHandlers } from './commercial';
import { dashboardHandlers } from './dashboard';
import { designHandlers } from './design';
import { adminHandlers } from './admin';
import { documentHandlers } from './documents';
import { drawingHandlers } from './drawings';
import { hubHandlers } from './hub';
import { fieldHandlers } from './field';
import { portalHandlers } from './portal';
import { opportunityHandlers } from './opportunities';
import { readinessHandlers } from './readiness';
import { tenderHandlers } from './tenders';
import { projectHandlers } from './projects';
import { qualityHandlers } from './quality';
import { riskHandlers } from './risk';
import { sessionHandlers } from './session';
import { taskHandlers } from './tasks';

export const handlers = [...sessionHandlers, ...projectHandlers, ...designHandlers, ...documentHandlers, ...taskHandlers,
  ...qualityHandlers, ...riskHandlers, ...commercialHandlers, ...dashboardHandlers,
  ...tenderHandlers, ...readinessHandlers, ...opportunityHandlers, ...fieldHandlers, ...portalHandlers, ...drawingHandlers, ...hubHandlers, ...adminHandlers];
