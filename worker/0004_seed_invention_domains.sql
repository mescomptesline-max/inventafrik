-- InventAfrik phase 14: seed the innovation domains.
--
-- Staging D1 invention_domains was empty (verified 2026-12-17), which
-- blocks invention submission (an active domain is mandatory) and leaves
-- the home page domain grid empty.
--
-- Source: the 11 domains already defined in scripts/seed.ts (Next.js
-- reference seed), reused as-is (FR/EN names and slugs), plus one
-- catch-all "other" domain so no inventor is forced into a wrong box.
-- Icons/positions from the reference seed have no D1 column and are
-- not carried over; the API orders by name_fr.
--
-- Additive and idempotent: INSERT OR IGNORE on the UNIQUE slug (and
-- deterministic ids), safe to re-run, touches no existing row and no
-- other table. Apply once on staging after Bonaventure validates the
-- list; record version '0004' in schema_migrations like 0002/0003.

INSERT OR IGNORE INTO invention_domains(id, name_fr, name_en, slug, parent_id, is_active) VALUES
  ('domain-agriculture',  'Agriculture & agro-industrie',     'Agriculture & agribusiness', 'agriculture',  NULL, 1),
  ('domain-health',       'Santé & biotechnologies',          'Health & biotechnology',     'health',       NULL, 1),
  ('domain-energy',       'Énergie & énergies renouvelables', 'Energy & renewables',        'energy',       NULL, 1),
  ('domain-ict',          'Numérique & IA',                   'Digital & AI',               'ict',          NULL, 1),
  ('domain-water',        'Eau & assainissement',             'Water & sanitation',         'water',        NULL, 1),
  ('domain-industry',     'Industrie & manufacture',          'Industry & manufacturing',   'industry',     NULL, 1),
  ('domain-environment',  'Environnement & recyclage',        'Environment & recycling',    'environment',  NULL, 1),
  ('domain-education',    'Éducation & formation',            'Education & training',       'education',    NULL, 1),
  ('domain-fintech',      'Finance & fintech',                'Finance & fintech',          'fintech',      NULL, 1),
  ('domain-transport',    'Transport & logistique',           'Transport & logistics',      'transport',    NULL, 1),
  ('domain-construction', 'Construction & habitat',           'Construction & housing',     'construction', NULL, 1),
  ('domain-other',        'Autre domaine',                    'Other domain',               'other',        NULL, 1);

INSERT OR IGNORE INTO schema_migrations(version, name)
VALUES ('0004', 'seed_invention_domains');
