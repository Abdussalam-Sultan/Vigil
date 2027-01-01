import { APPLICATION_STATUSES, AUTOMATION_WORKFLOW_MODES } from '@opportunity-agent/shared';
import { z } from 'zod';

export const approveDraftSchema = z.object({
  applicationId: z.string().uuid(),
  draftId: z.string().uuid(),
  approved: z.literal(true, {
    errorMap: () => ({ message: 'Explicit user confirmation is required to approve a draft.' }),
  }),
});

export const authorizeSubmissionSchema = z.object({
  applicationId: z.string().uuid(),
  draftId: z.string().uuid(),
  executionChannel: z.enum(AUTOMATION_WORKFLOW_MODES),
  authorized: z.literal(true, {
    errorMap: () => ({
      message: 'Final submission requires explicit user authorisation.',
    }),
  }),
});

export const applicationFilterSchema = z.object({
  status: z.enum(APPLICATION_STATUSES).optional(),
});
