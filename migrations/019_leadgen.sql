-- 019_leadgen.sql
-- Reusable multi-tenant lead-generation enquiry and local partner tables.

CREATE TABLE IF NOT EXISTS leadgen_partners (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  company_name TEXT NOT NULL,
  contact_name TEXT,
  email TEXT NOT NULL,
  phone TEXT,
  locations TEXT[] NOT NULL DEFAULT '{}',
  billing_model TEXT NOT NULL DEFAULT 'per_lead',
  price_gbp INTEGER NOT NULL DEFAULT 75,
  active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_leadgen_partners_tenant
  ON leadgen_partners (tenant_id, active);

CREATE TABLE IF NOT EXISTS leadgen_enquiries (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  location_slug TEXT NOT NULL,
  postcode TEXT NOT NULL,
  company_name TEXT,
  contact_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  timeframe TEXT NOT NULL,
  notes TEXT,
  calculator_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  estimate_low INTEGER NOT NULL DEFAULT 0,
  estimate_high INTEGER NOT NULL DEFAULT 0,
  lead_score INTEGER NOT NULL DEFAULT 0,
  score_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'new',
  partner_id TEXT REFERENCES leadgen_partners(id) ON DELETE SET NULL,
  forwarded_at TIMESTAMPTZ,
  forwarded_partners JSONB NOT NULL DEFAULT '[]'::jsonb,
  billed_amount_gbp INTEGER,
  consent_text TEXT NOT NULL,
  consent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  source_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_leadgen_enquiries_tenant_created
  ON leadgen_enquiries (tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_leadgen_enquiries_tenant_status
  ON leadgen_enquiries (tenant_id, status);
