import { NotImplementedError } from '@opportunity-agent/shared';
import { applicantProfileFormSchema } from '@opportunity-agent/validation';
import { Router } from 'express';

export const profileRouter = Router();

profileRouter.get('/', (_req, _res, next) => {
  next(new NotImplementedError('Applicant profile retrieval endpoint'));
});

profileRouter.put('/', (req, _res, next) => {
  const parsed = applicantProfileFormSchema.safeParse(req.body);
  if (!parsed.success) {
    next(parsed.error);
    return;
  }

  next(new NotImplementedError('Applicant profile persistence endpoint'));
});
