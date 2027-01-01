export const APP_NAME = 'Opportunity Agent';

export const OPPORTUNITY_CATEGORIES = [
  'scholarship',
  'internship',
  'siwes_placement',
  'fellowship',
  'grant',
  'competition',
  'graduate_programme',
  'job',
] as const;

export type OpportunityCategory = (typeof OPPORTUNITY_CATEGORIES)[number];

export const OPPORTUNITY_CATEGORY_LABELS: Record<OpportunityCategory, string> = {
  scholarship: 'Scholarship',
  internship: 'Internship',
  siwes_placement: 'SIWES Placement',
  fellowship: 'Fellowship',
  grant: 'Grant',
  competition: 'Competition',
  graduate_programme: 'Graduate Programme',
  job: 'Job',
};

export const APPLICATION_STATUSES = [
  'discovered',
  'drafting',
  'awaiting_draft_approval',
  'draft_approved',
  'awaiting_submission_auth',
  'submitted',
  'rejected',
  'withdrawn',
  'archived',
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  discovered: 'Discovered',
  drafting: 'Drafting',
  awaiting_draft_approval: 'Awaiting Draft Approval',
  draft_approved: 'Draft Approved',
  awaiting_submission_auth: 'Awaiting Submission Authorisation',
  submitted: 'Submitted',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
  archived: 'Archived',
};

export const ELIGIBILITY_VERDICTS = [
  'eligible',
  'partially_eligible',
  'ineligible',
  'needs_review',
] as const;

export type EligibilityVerdict = (typeof ELIGIBILITY_VERDICTS)[number];

export const AUTOMATION_WORKFLOW_MODES = ['manual_guided', 'local_playwright'] as const;

export type AutomationWorkflowMode = (typeof AUTOMATION_WORKFLOW_MODES)[number];

export const APP_ROUTES = {
  dashboard: '/',
  opportunities: '/opportunities',
  eligibility: '/eligibility',
  applications: '/applications',
  localAgent: '/local-agent',
  profile: '/profile',
  settings: '/settings',
} as const;

export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  CONFLICT: 'CONFLICT',
  NOT_IMPLEMENTED: 'NOT_IMPLEMENTED',
  EXTERNAL_SERVICE_UNCONFIGURED: 'EXTERNAL_SERVICE_UNCONFIGURED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
