import type { AiProvider } from '@opportunity-agent/ai';
import {
  NotImplementedError,
  type ApplicantProfile,
  type ApplicationDraft,
  type EligibilityAssessment,
  type Opportunity,
} from '@opportunity-agent/shared';
import type { DiscoveryQuery } from './contracts.js';

export interface OpportunityEngineDependencies {
  aiProvider: AiProvider;
}

/**
 * Core orchestration boundary for discovery, eligibility assessment,
 * and human-approved application draft preparation.
 */
export class OpportunityEngine {
  private readonly deps: OpportunityEngineDependencies;

  constructor(deps: OpportunityEngineDependencies) {
    this.deps = deps;
  }

  public getAiProviderName(): string {
    return this.deps.aiProvider.providerName;
  }

  public discoverOpportunities(_query: DiscoveryQuery): Promise<Opportunity[]> {
    return Promise.reject(new NotImplementedError('OpportunityEngine.discoverOpportunities'));
  }

  public assessEligibility(
    _profile: ApplicantProfile,
    _opportunity: Opportunity,
  ): Promise<EligibilityAssessment> {
    return Promise.reject(new NotImplementedError('OpportunityEngine.assessEligibility'));
  }

  public prepareDraft(
    _profile: ApplicantProfile,
    _opportunity: Opportunity,
    _applicationId: string,
  ): Promise<ApplicationDraft> {
    return Promise.reject(new NotImplementedError('OpportunityEngine.prepareDraft'));
  }
}
