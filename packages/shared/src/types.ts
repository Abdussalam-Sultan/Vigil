import type {
  ApplicationStatus,
  AutomationWorkflowMode,
  EligibilityVerdict,
  ErrorCode,
  OpportunityCategory,
} from './constants.js';

export interface ApplicantProfile {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  phone?: string;
  nationality?: string;
  countryOfResidence?: string;
  institution?: string;
  fieldOfStudy?: string;
  academicLevel?: string;
  gpa?: string;
  graduationYear?: number;
  summary?: string;
  preferredCategories: OpportunityCategory[];
  preferredRegions: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Opportunity {
  id: string;
  title: string;
  provider: string;
  category: OpportunityCategory;
  sourceUrl: string;
  sourceName: string;
  location?: string;
  fundingSummary?: string;
  deadlineAt?: string;
  description?: string;
  workflowMode: AutomationWorkflowMode;
  isActive: boolean;
  discoveredAt: string;
  updatedAt: string;
}

export interface EligibilityAssessment {
  id: string;
  profileId: string;
  opportunityId: string;
  verdict: EligibilityVerdict;
  fitScore: number;
  matchedCriteria: string[];
  missingCriteria: string[];
  rationale: string;
  assessedAt: string;
}

export interface ApplicationRecord {
  id: string;
  profileId: string;
  opportunityId: string;
  status: ApplicationStatus;
  workflowMode: AutomationWorkflowMode;
  draftApprovedAt?: string;
  submissionAuthorizedAt?: string;
  submittedAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationDraft {
  id: string;
  applicationId: string;
  version: number;
  statementOfPurpose?: string;
  fieldResponses: Record<string, string>;
  requiredDocuments: string[];
  userApproved: boolean;
  approvedAt?: string;
  createdAt: string;
}

export interface SubmissionApproval {
  id: string;
  applicationId: string;
  draftId: string;
  authorizedByUserId: string;
  authorizedAt: string;
  executionChannel: AutomationWorkflowMode;
}

export interface ApiErrorPayload {
  code: ErrorCode;
  message: string;
  details?: unknown;
  requestId?: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: ApiErrorPayload;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
