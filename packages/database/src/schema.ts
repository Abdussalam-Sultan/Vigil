import type {
  ApplicationStatus,
  AutomationWorkflowMode,
  EligibilityVerdict,
  OpportunityCategory,
} from '@opportunity-agent/shared';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          user_id: string;
          full_name: string;
          email: string;
          phone: string | null;
          nationality: string | null;
          country_of_residence: string | null;
          institution: string | null;
          field_of_study: string | null;
          academic_level: string | null;
          gpa: string | null;
          graduation_year: number | null;
          summary: string | null;
          preferred_categories: OpportunityCategory[];
          preferred_regions: string[];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          full_name: string;
          email: string;
          phone?: string | null;
          nationality?: string | null;
          country_of_residence?: string | null;
          institution?: string | null;
          field_of_study?: string | null;
          academic_level?: string | null;
          gpa?: string | null;
          graduation_year?: number | null;
          summary?: string | null;
          preferred_categories?: OpportunityCategory[];
          preferred_regions?: string[];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          full_name?: string;
          email?: string;
          phone?: string | null;
          nationality?: string | null;
          country_of_residence?: string | null;
          institution?: string | null;
          field_of_study?: string | null;
          academic_level?: string | null;
          gpa?: string | null;
          graduation_year?: number | null;
          summary?: string | null;
          preferred_categories?: OpportunityCategory[];
          preferred_regions?: string[];
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      opportunities: {
        Row: {
          id: string;
          title: string;
          provider: string;
          category: OpportunityCategory;
          source_url: string;
          source_name: string;
          location: string | null;
          funding_summary: string | null;
          deadline_at: string | null;
          description: string | null;
          workflow_mode: AutomationWorkflowMode;
          is_active: boolean;
          discovered_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          provider: string;
          category: OpportunityCategory;
          source_url: string;
          source_name: string;
          location?: string | null;
          funding_summary?: string | null;
          deadline_at?: string | null;
          description?: string | null;
          workflow_mode?: AutomationWorkflowMode;
          is_active?: boolean;
          discovered_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          provider?: string;
          category?: OpportunityCategory;
          source_url?: string;
          source_name?: string;
          location?: string | null;
          funding_summary?: string | null;
          deadline_at?: string | null;
          description?: string | null;
          workflow_mode?: AutomationWorkflowMode;
          is_active?: boolean;
          discovered_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      eligibility_assessments: {
        Row: {
          id: string;
          profile_id: string;
          opportunity_id: string;
          verdict: EligibilityVerdict;
          fit_score: number;
          matched_criteria: string[];
          missing_criteria: string[];
          rationale: string;
          assessed_at: string;
        };
        Insert: {
          id?: string;
          profile_id: string;
          opportunity_id: string;
          verdict: EligibilityVerdict;
          fit_score: number;
          matched_criteria?: string[];
          missing_criteria?: string[];
          rationale: string;
          assessed_at?: string;
        };
        Update: {
          id?: string;
          profile_id?: string;
          opportunity_id?: string;
          verdict?: EligibilityVerdict;
          fit_score?: number;
          matched_criteria?: string[];
          missing_criteria?: string[];
          rationale?: string;
          assessed_at?: string;
        };
        Relationships: [];
      };
      applications: {
        Row: {
          id: string;
          profile_id: string;
          opportunity_id: string;
          status: ApplicationStatus;
          workflow_mode: AutomationWorkflowMode;
          draft_approved_at: string | null;
          submission_authorized_at: string | null;
          submitted_at: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          profile_id: string;
          opportunity_id: string;
          status?: ApplicationStatus;
          workflow_mode?: AutomationWorkflowMode;
          draft_approved_at?: string | null;
          submission_authorized_at?: string | null;
          submitted_at?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          profile_id?: string;
          opportunity_id?: string;
          status?: ApplicationStatus;
          workflow_mode?: AutomationWorkflowMode;
          draft_approved_at?: string | null;
          submission_authorized_at?: string | null;
          submitted_at?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: {
      opportunity_category: OpportunityCategory;
      application_status: ApplicationStatus;
      eligibility_verdict: EligibilityVerdict;
      automation_workflow_mode: AutomationWorkflowMode;
    };
    CompositeTypes: Record<string, never>;
  };
}
