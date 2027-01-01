import { OPPORTUNITY_CATEGORIES } from '@opportunity-agent/shared';
import { z } from 'zod';

export const applicantProfileFormSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().trim().email('Enter a valid email address'),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  nationality: z.string().trim().max(80).optional().or(z.literal('')),
  countryOfResidence: z.string().trim().min(2, 'Country of residence is required').max(80),
  institution: z.string().trim().max(160).optional().or(z.literal('')),
  fieldOfStudy: z.string().trim().max(160).optional().or(z.literal('')),
  academicLevel: z.string().trim().max(80).optional().or(z.literal('')),
  gpa: z.string().trim().max(40).optional().or(z.literal('')),
  summary: z.string().trim().max(2000).optional().or(z.literal('')),
  preferredCategories: z
    .array(z.enum(OPPORTUNITY_CATEGORIES))
    .min(1, 'Select at least one opportunity type'),
});

export type ApplicantProfileFormValues = z.infer<typeof applicantProfileFormSchema>;
