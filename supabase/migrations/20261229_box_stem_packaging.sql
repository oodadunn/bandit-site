-- Verified mill packaging for black annealed box wire and stand / stump / stem spools.
-- Single-loop families stay unverified until those mill specs are confirmed.

ALTER TABLE wire_packaging_specs DROP CONSTRAINT IF EXISTS wire_packaging_specs_family_check;
ALTER TABLE wire_packaging_specs
  ADD CONSTRAINT wire_packaging_specs_family_check
  CHECK (family IN (
    'single_loop_coiled_pallet',
    'single_loop_partial',
    'single_loop_straight',
    'double_loop_coiled_pallet',
    'box_wire_pallet',
    'box_wire_50_pallet',
    'stump_wire_pallet'
  ));

INSERT INTO wire_packaging_specs (
  family, pallet_length_in, pallet_width_in, pallet_height_in, pallet_tare_lb,
  units_per_pallet, packaging_type, freight_class, nmfc_item_code, nmfc_sub_code,
  is_stackable, verified, notes
) VALUES
  (
    'box_wire_pallet',
    48, 42, 48, 120, 36, 'Pallet', '50', '107480', NULL, false, true,
    '100 lb black annealed auto-tie box wire. 36 cartons per 48×42×48 in skid, 120 lb tare, 3,720 lb gross, Class 50, NMFC 107480.'
  ),
  (
    'box_wire_50_pallet',
    48, 42, 48, 120, 45, 'Pallet', '50', '107480', NULL, false, true,
    '50 lb black annealed auto-tie box wire. 45 cartons per 48×42×48 in skid, 120 lb tare, 2,370 lb gross, Class 50, NMFC 107480.'
  ),
  (
    'stump_wire_pallet',
    48, 42, 48, 0, 1, 'Pallet', '50', '107220', NULL, false, true,
    'Stand / stump / tall stem spools, about 1,800 lb. 48×42×48 in, Class 50, NMFC 107220. One spool per handling unit.'
  )
ON CONFLICT (family) DO UPDATE SET
  pallet_length_in = EXCLUDED.pallet_length_in,
  pallet_width_in = EXCLUDED.pallet_width_in,
  pallet_height_in = EXCLUDED.pallet_height_in,
  pallet_tare_lb = EXCLUDED.pallet_tare_lb,
  units_per_pallet = EXCLUDED.units_per_pallet,
  packaging_type = EXCLUDED.packaging_type,
  freight_class = EXCLUDED.freight_class,
  nmfc_item_code = EXCLUDED.nmfc_item_code,
  nmfc_sub_code = EXCLUDED.nmfc_sub_code,
  is_stackable = EXCLUDED.is_stackable,
  verified = EXCLUDED.verified,
  notes = EXCLUDED.notes,
  updated_at = now();
