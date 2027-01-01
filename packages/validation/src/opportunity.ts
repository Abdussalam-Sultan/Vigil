import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  OPPORTUNITY_CATEGORIES,
} from '@opportunity-agent/shared';
import { z } from 'zod';

export const opportunityQuerySchema = z.object({
  category: z.enum(OPPORTUNITY_CATEGORIES).optional(),
  search: z.string().trim().max(120).optional(),
  activeOnly: z.coerce.boolean().default(true),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});

export type OpportunityQueryInput = z.infer<typeof opportunityQuerySchema>;
