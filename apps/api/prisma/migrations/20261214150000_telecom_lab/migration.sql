-- Phase 9: synthetic telecom lab. Scenario data is fictional, on a unitless grid, and has
-- no link to real devices, sessions, locations or numbers (owner is the only relation).

-- Remove any scenario rows that do not meet the lab rules (none exist before Phase 9; the
-- tables were created empty in the init migration and never written to).
DELETE FROM "simulation_scenarios"
WHERE NOT (
  char_length("name") BETWEEN 1 AND 40
  AND "name" ~ '^[A-Za-z0-9 ]+$'
  AND "seed" >= 0
  AND jsonb_typeof("configuration") = 'object'
  AND "configuration" ->> 'template' IN ('DENSE_URBAN', 'HIGHWAY_CORRIDOR', 'RURAL_SPARSE')
);

DROP INDEX "simulation_scenarios_ownerId_idx";
CREATE INDEX "simulation_scenarios_ownerId_createdAt_idx" ON "simulation_scenarios"("ownerId", "createdAt");

CREATE UNIQUE INDEX "simulated_devices_scenarioId_syntheticLabel_key" ON "simulated_devices"("scenarioId", "syntheticLabel");
CREATE UNIQUE INDEX "simulated_towers_scenarioId_syntheticLabel_key" ON "simulated_towers"("scenarioId", "syntheticLabel");

ALTER TABLE "simulation_scenarios"
  ADD CONSTRAINT "simulation_scenarios_name_chk"
    CHECK (char_length("name") BETWEEN 1 AND 40 AND "name" ~ '^[A-Za-z0-9 ]+$'),
  ADD CONSTRAINT "simulation_scenarios_seed_chk" CHECK ("seed" >= 0),
  ADD CONSTRAINT "simulation_scenarios_configuration_chk"
    CHECK (
      jsonb_typeof("configuration") = 'object'
      AND "configuration" ->> 'template' IN ('DENSE_URBAN', 'HIGHWAY_CORRIDOR', 'RURAL_SPARSE')
      AND jsonb_typeof("configuration" -> 'ticks') = 'number'
    );

-- Grid units only: a tower is {x, y} within the grid; no latitude/longitude keys anywhere.
ALTER TABLE "simulated_towers"
  ADD CONSTRAINT "simulated_towers_label_chk" CHECK ("syntheticLabel" ~ '^T-[0-9]{2}$'),
  ADD CONSTRAINT "simulated_towers_grid_chk"
    CHECK (
      jsonb_typeof("syntheticCoordinates") = 'object'
      AND jsonb_typeof("syntheticCoordinates" -> 'x') = 'number'
      AND jsonb_typeof("syntheticCoordinates" -> 'y') = 'number'
      AND ("syntheticCoordinates" ->> 'x')::float8 BETWEEN 0 AND 100
      AND ("syntheticCoordinates" ->> 'y')::float8 BETWEEN 0 AND 100
      AND NOT ("syntheticCoordinates" ?| ARRAY['lat', 'lng', 'lon', 'latitude', 'longitude'])
    ),
  ADD CONSTRAINT "simulated_towers_radius_max_chk" CHECK ("coverageRadius" <= 100);

ALTER TABLE "simulated_devices"
  ADD CONSTRAINT "simulated_devices_label_chk" CHECK ("syntheticLabel" ~ '^SIM-[A-Z]$'),
  ADD CONSTRAINT "simulated_devices_grid_chk"
    CHECK (
      jsonb_typeof("syntheticCoordinates") = 'object'
      AND jsonb_typeof("syntheticCoordinates" -> 'waypoints') = 'array'
      AND jsonb_array_length("syntheticCoordinates" -> 'waypoints') BETWEEN 1 AND 8
      AND NOT ("syntheticCoordinates" ?| ARRAY['lat', 'lng', 'lon', 'latitude', 'longitude'])
    );
