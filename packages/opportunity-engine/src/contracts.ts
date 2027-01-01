import type {
  ApplicantProfile,
  ApplicationDraft,
  EligibilityAssessment,
  Opportunity,
  OpportunityCategory,
} from '@opportunity-agent/shared';

export interface DiscoveryQuery {
  categories: OpportunityCategory[];
  regions?: string[];
  keywords?: string[];
}

export interface DiscoverySourceAdapter {
  readonly sourceName: string;
  fetchOpportunities(query: DiscoveryQuery): Promise<Opportunity[]>;
}

export interface EligibilityEvaluator {
  assess(profile: ApplicantProfile, opportunity: Opportunity): Promise<EligibilityAssessment>;
}

export interface ApplicationPreparer {
  prepareDraft(
    profile: ApplicantProfile,
    opportunity: Opportunity,
    applicationId: string,
  ): Promise<ApplicationDraft>;
}
