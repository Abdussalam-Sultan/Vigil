import { NotImplementedError } from '@opportunity-agent/shared';
import {
  applicationFilterSchema,
  approveDraftSchema,
  authorizeSubmissionSchema,
} from '@opportunity-agent/validation';
import { Router } from 'express';

export const applicationsRouter = Router();

applicationsRouter.get('/', (req, _res, next) => {
  const parsed = applicationFilterSchema.safeParse(req.query);
  if (!parsed.success) {
    next(parsed.error);
    return;
  }

  next(new NotImplementedError('Applications tracker listing endpoint'));
});

applicationsRouter.post('/approve-draft', (req, _res, next) => {
  const parsed = approveDraftSchema.safeParse(req.body);
  if (!parsed.success) {
    next(parsed.error);
    return;
  }

  next(new NotImplementedError('Application draft approval endpoint'));
});

applicationsRouter.post('/authorize-submission', (req, _res, next) => {
  const parsed = authorizeSubmissionSchema.safeParse(req.body);
  if (!parsed.success) {
    next(parsed.error);
    return;
  }

  next(new NotImplementedError('Application submission authorisation endpoint'));
});
