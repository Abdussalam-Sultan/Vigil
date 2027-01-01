-- Opportunity Agent — Initial PostgreSQL / Supabase Schema
-- Foundation Milestone

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Domain Enums
CREATE TYPE opportunity_category AS ENUM (
  'scholarship',
  'internship',
  'siwes_placement',
  'fellowship',
  'grant',
  'competition',
  'graduate_programme',
  'job'
);

CREATE TYPE application_status AS ENUM (
  'discovered',
  'drafting',
  'awaiting_draft_approval',
  'draft_approved',
  'awaiting_submission_auth',
  'submitted',
  'rejected',
  'withdrawn',
  'archived'
);

CREATE TYPE eligibility_verdict AS ENUM (
  'eligible',
  'partially_eligible',
  'ineligible',
  'needs_review'
);

CREATE TYPE automation_workflow_mode AS ENUM (
  'manual_guided',
  'local_playwright'
);

-- Updated-at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- Applicant Profiles
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  nationality TEXT,
  country_of_residence TEXT,
  institution TEXT,
  field_of_study TEXT,
  academic_level TEXT,
  gpa TEXT,
  graduation_year INTEGER,
  summary TEXT,
  preferred_categories opportunity_category[] NOT NULL DEFAULT ARRAY['scholarship']::opportunity_category[],
  preferred_regions TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Discovered Opportunities
CREATE TABLE public.opportunities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  provider TEXT NOT NULL,
  category opportunity_category NOT NULL,
  source_url TEXT NOT NULL UNIQUE,
  source_name TEXT NOT NULL,
  location TEXT,
  funding_summary TEXT,
  deadline_at TIMESTAMPTZ,
  description TEXT,
  workflow_mode automation_workflow_mode NOT NULL DEFAULT 'manual_guided',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  discovered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_opportunities_category_active ON public.opportunities (category, is_active);
CREATE INDEX idx_opportunities_deadline_at ON public.opportunities (deadline_at);

CREATE TRIGGER trg_opportunities_updated_at
  BEFORE UPDATE ON public.opportunities
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Eligibility Assessments
CREATE TABLE public.eligibility_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  opportunity_id UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  verdict eligibility_verdict NOT NULL,
  fit_score INTEGER NOT NULL CHECK (fit_score >= 0 AND fit_score <= 100),
  matched_criteria TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  missing_criteria TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  rationale TEXT NOT NULL,
  assessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, opportunity_id)
);

-- Application Tracker
CREATE TABLE public.applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  opportunity_id UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  status application_status NOT NULL DEFAULT 'discovered',
  workflow_mode automation_workflow_mode NOT NULL DEFAULT 'manual_guided',
  draft_approved_at TIMESTAMPTZ,
  submission_authorized_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, opportunity_id)
);

CREATE INDEX idx_applications_profile_status ON public.applications (profile_id, status);

CREATE TRIGGER trg_applications_updated_at
  BEFORE UPDATE ON public.applications
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Application Drafts (Requires User Approval)
CREATE TABLE public.application_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 1,
  statement_of_purpose TEXT,
  field_responses JSONB NOT NULL DEFAULT '{}'::JSONB,
  required_documents TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  user_approved BOOLEAN NOT NULL DEFAULT FALSE,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Explicit Submission Authorisations (Audit Trail)
CREATE TABLE public.submission_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  draft_id UUID NOT NULL REFERENCES public.application_drafts(id) ON DELETE RESTRICT,
  authorized_by_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  authorized_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  execution_channel automation_workflow_mode NOT NULL
);

-- Automation & Worker Run Audit Log
CREATE TABLE public.automation_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_name TEXT NOT NULL,
  status TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB
);

-- User Notifications
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Row Level Security
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.eligibility_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submission_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own profile"
  ON public.profiles
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Authenticated users can read active opportunities"
  ON public.opportunities
  FOR SELECT
  TO authenticated
  USING (is_active = TRUE);

CREATE POLICY "Users can view own eligibility assessments"
  ON public.eligibility_assessments
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = eligibility_assessments.profile_id AND p.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage own applications"
  ON public.applications
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = applications.profile_id AND p.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = applications.profile_id AND p.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage own application drafts"
  ON public.application_drafts
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.applications a
      JOIN public.profiles p ON p.id = a.profile_id
      WHERE a.id = application_drafts.application_id AND p.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.applications a
      JOIN public.profiles p ON p.id = a.profile_id
      WHERE a.id = application_drafts.application_id AND p.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage own submission approvals"
  ON public.submission_approvals
  FOR ALL
  USING (auth.uid() = authorized_by_user_id)
  WITH CHECK (auth.uid() = authorized_by_user_id);

CREATE POLICY "Users can manage own notifications"
  ON public.notifications
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = notifications.profile_id AND p.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = notifications.profile_id AND p.user_id = auth.uid()
    )
  );
