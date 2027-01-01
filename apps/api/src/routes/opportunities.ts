import { NotImplementedError } from '@opportunity-agent/shared';
import { opportunityQuerySchema } from '@opportunity-agent/validation';
import { Router } from 'express';

export const opportunitiesRouter = Router();

opportunitiesRouter.get('/', (req, _res, next) => {
  const parsed = opportunityQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    next(parsed.error);
    return;
  }

  next(new NotImplementedError('Opportunities listing endpoint'));
});
