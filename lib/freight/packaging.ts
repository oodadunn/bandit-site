import { getBoxWire, getStumpSpool, getWireSku } from "@/lib/wire-catalog";
import { resolveBanditSku } from "@/lib/bandit-sku";
import {
  DEFAULT_WIRE_PACKAGING_SPECS,
  STRAIGHT_BUNDLE_SKUS,
  specIsComplete,
  type PackagingFamily,
  type WirePackagingSpec,
} from "@/lib/freight/packaging-specs";

export const LIFTGATE_WEIGHT_LIMIT_LB = 2500;

export type FreightCartLine = {
  sku: string;
  quantity: number;
};

export type PackagingIssueLevel = "error" | "warning";

export type PackagingIssue = {
  level: PackagingIssueLevel;
  code: string;
  message: string;
  family?: PackagingFamily;
  sku?: string;
  handlingUnitIndex?: number;
};

export type HandlingUnitSku = {
  sku: string;
  quantity: number;
  unitWeightLb: number;
  weightLb: number;
};

export type HandlingUnit = {
  family: PackagingFamily;
  packagingType: string | null;
  units: number;
  pieces: number;
  wireWeightLb: number;
  tareLb: number | null;
  totalWeightLb: number;
  lengthIn: number | null;
  widthIn: number | null;
  heightIn: number | null;
  freightClass: string | null;
  nmfcItemCode: string | null;
  nmfcSubCode: string | null;
  isStackable: boolean;
  description: string;
  skus: HandlingUnitSku[];
  verified: boolean;
};

export type Priority1HandlingItem = {
  freightClass: string;
  packagingType: string;
  units: number;
  pieces: number;
  totalWeight: number;
  length: number;
  width: number;
  height: number;
  isStackable: boolean;
  isHazardous: false;
  isUsed: false;
  isMachinery: false;
  nmfcItemCode: string | null;
  nmfcSubCode: string | null;
  description: string;
};

export type CartPackagingResult = {
  handlingUnits: HandlingUnit[];
  items: Priority1HandlingItem[];
  issues: PackagingIssue[];
  readyToRate: boolean;
  liftgateOverLimit: boolean;
};

type ResolvedLine = {
  sku: string;
  quantity: number;
  unitWeightLb: number;
  name: string;
  family: PackagingFamily;
  bundlesPerGaylord: number | null;
};

const STRAIGHT_SKU_SET = new Set(STRAIGHT_BUNDLE_SKUS.map((sku) => sku.toLowerCase()));

export function isStraightBundleSku(sku: string, packaging?: string | null): boolean {
  const canonical = (resolveBanditSku(sku) ?? sku).trim().toLowerCase();
  if (STRAIGHT_SKU_SET.has(canonical) || STRAIGHT_SKU_SET.has(sku.trim().toLowerCase())) return true;
  return (packaging ?? "").trim().toLowerCase() === "straight bundle";
}

function roundLb(value: number): number {
  return Math.round(value * 10) / 10;
}

function resolveLine(line: FreightCartLine): ResolvedLine | { error: PackagingIssue } {
  const sku = line.sku.trim();
  const quantity = Math.floor(Number(line.quantity));
  if (!sku || !Number.isFinite(quantity) || quantity <= 0) {
    return {
      error: {
        level: "error",
        code: "INVALID_LINE",
        message: "Each cart line needs a SKU and a quantity of at least 1.",
        sku: sku || undefined,
      },
    };
  }

  const tie = getWireSku(sku);
  if (tie) {
    const straight = isStraightBundleSku(tie.sku, tie.packaging);
    return {
      sku: tie.sku,
      quantity,
      unitWeightLb: tie.weightLb,
      name: tie.name,
      family: straight ? "single_loop_straight" : "single_loop_coiled_pallet",
      bundlesPerGaylord: straight ? null : tie.bundlesPerGaylord,
    };
  }

  const box = getBoxWire(sku);
  if (box) {
    return {
      sku: box.id,
      quantity,
      unitWeightLb: box.weightLb,
      name: box.name,
      family: box.weightLb === 50 ? "box_wire_50_pallet" : "box_wire_pallet",
      bundlesPerGaylord: box.cartonsPerSkid,
    };
  }

  const spool = getStumpSpool(sku);
  if (spool) {
    return {
      sku: spool.id,
      quantity,
      unitWeightLb: spool.weightLb,
      name: spool.name,
      family: "stump_wire_pallet",
      bundlesPerGaylord: null,
    };
  }

  return {
    error: {
      level: "error",
      code: "UNKNOWN_SKU",
      message: `Unknown wire SKU ${sku}.`,
      sku,
    },
  };
}

function skuWeight(skus: HandlingUnitSku[]): number {
  return roundLb(skus.reduce((sum, row) => sum + row.weightLb, 0));
}

function describeSkus(skus: HandlingUnitSku[]): string {
  return skus.map((row) => `${row.quantity} x ${row.sku}`).join(", ");
}

function buildHandlingUnit(
  family: PackagingFamily,
  spec: WirePackagingSpec,
  skus: HandlingUnitSku[],
  description: string
): HandlingUnit {
  const wireWeightLb = skuWeight(skus);
  const tareLb = spec.pallet_tare_lb;
  const totalWeightLb = roundLb(wireWeightLb + (tareLb ?? 0));
  return {
    family,
    packagingType: spec.packaging_type,
    units: 1,
    pieces: skus.reduce((sum, row) => sum + row.quantity, 0),
    wireWeightLb,
    tareLb,
    totalWeightLb,
    lengthIn: spec.pallet_length_in,
    widthIn: spec.pallet_width_in,
    heightIn: spec.pallet_height_in,
    freightClass: spec.freight_class,
    nmfcItemCode: spec.nmfc_item_code,
    nmfcSubCode: spec.nmfc_sub_code,
    isStackable: spec.is_stackable,
    description,
    skus,
    verified: spec.verified,
  };
}

function pushSpecIssues(
  spec: WirePackagingSpec,
  issues: PackagingIssue[],
  handlingUnitIndex: number
): void {
  if (!spec.verified) {
    issues.push({
      level: "warning",
      code: "UNVERIFIED_SPEC",
      message: `${spec.family} packaging specs are unverified. Confirm mill pallet dimensions, tare, freight class, and NMFC before live rating.`,
      family: spec.family,
      handlingUnitIndex,
    });
  }
  if (spec.pallet_length_in == null || spec.pallet_width_in == null || spec.pallet_height_in == null) {
    issues.push({
      level: "error",
      code: "MISSING_DIMENSIONS",
      message: `${spec.family} is missing verified pallet length, width, or height.`,
      family: spec.family,
      handlingUnitIndex,
    });
  }
  if (spec.pallet_tare_lb == null) {
    issues.push({
      level: "error",
      code: "MISSING_TARE",
      message: `${spec.family} is missing verified pallet tare weight.`,
      family: spec.family,
      handlingUnitIndex,
    });
  }
  if (!spec.freight_class) {
    issues.push({
      level: "error",
      code: "MISSING_FREIGHT_CLASS",
      message: `${spec.family} is missing a verified freight class.`,
      family: spec.family,
      handlingUnitIndex,
    });
  }
  if (!spec.packaging_type) {
    issues.push({
      level: "error",
      code: "MISSING_PACKAGING_TYPE",
      message: `${spec.family} is missing a packaging type.`,
      family: spec.family,
      handlingUnitIndex,
    });
  }
}

function splitByUnitsPerPallet(
  line: ResolvedLine,
  spec: WirePackagingSpec,
  fallbackUnits: number | null
): HandlingUnitSku[][] {
  const perPallet = spec.units_per_pallet && spec.units_per_pallet > 0 ? spec.units_per_pallet : fallbackUnits;
  if (!perPallet) {
    return [
      [
        {
          sku: line.sku,
          quantity: line.quantity,
          unitWeightLb: line.unitWeightLb,
          weightLb: roundLb(line.quantity * line.unitWeightLb),
        },
      ],
    ];
  }
  const groups: HandlingUnitSku[][] = [];
  let remaining = line.quantity;
  while (remaining > 0) {
    const quantity = Math.min(perPallet, remaining);
    groups.push([
      {
        sku: line.sku,
        quantity,
        unitWeightLb: line.unitWeightLb,
        weightLb: roundLb(quantity * line.unitWeightLb),
      },
    ]);
    remaining -= quantity;
  }
  return groups;
}

export function toPriority1Items(handlingUnits: HandlingUnit[]): Priority1HandlingItem[] {
  return handlingUnits.flatMap((unit) => {
    if (
      !unit.freightClass ||
      !unit.packagingType ||
      unit.lengthIn == null ||
      unit.widthIn == null ||
      unit.heightIn == null
    ) {
      return [];
    }
    const nmfcReady = Boolean(unit.nmfcItemCode && unit.nmfcSubCode);
    return [
      {
        freightClass: unit.freightClass,
        packagingType: unit.packagingType,
        units: unit.units,
        pieces: unit.pieces,
        totalWeight: unit.totalWeightLb,
        length: unit.lengthIn,
        width: unit.widthIn,
        height: unit.heightIn,
        isStackable: unit.isStackable,
        isHazardous: false,
        isUsed: false,
        isMachinery: false,
        nmfcItemCode: nmfcReady ? unit.nmfcItemCode : null,
        nmfcSubCode: nmfcReady ? unit.nmfcSubCode : null,
        description: unit.description,
      },
    ];
  });
}

export function buildCartHandlingUnits(
  lines: FreightCartLine[],
  options: {
    specs?: Record<PackagingFamily, WirePackagingSpec>;
    liftgate?: boolean;
  } = {}
): CartPackagingResult {
  const specs = options.specs ?? DEFAULT_WIRE_PACKAGING_SPECS;
  const issues: PackagingIssue[] = [];
  const handlingUnits: HandlingUnit[] = [];
  const coiledRemainders: HandlingUnitSku[] = [];

  if (!lines.length) {
    issues.push({
      level: "error",
      code: "EMPTY_CART",
      message: "Add at least one wire SKU before building freight handling units.",
    });
  }

  for (const raw of lines) {
    const resolved = resolveLine(raw);
    if ("error" in resolved) {
      issues.push(resolved.error);
      continue;
    }

    if (resolved.family === "single_loop_coiled_pallet" && resolved.bundlesPerGaylord && resolved.bundlesPerGaylord > 0) {
      const fullPallets = Math.floor(resolved.quantity / resolved.bundlesPerGaylord);
      const remainder = resolved.quantity % resolved.bundlesPerGaylord;
      const spec = specs.single_loop_coiled_pallet;
      for (let i = 0; i < fullPallets; i += 1) {
        const skus: HandlingUnitSku[] = [
          {
            sku: resolved.sku,
            quantity: resolved.bundlesPerGaylord,
            unitWeightLb: resolved.unitWeightLb,
            weightLb: roundLb(resolved.bundlesPerGaylord * resolved.unitWeightLb),
          },
        ];
        handlingUnits.push(
          buildHandlingUnit(
            "single_loop_coiled_pallet",
            spec,
            skus,
            `Coiled single-loop pallet: ${describeSkus(skus)}`
          )
        );
      }
      if (remainder > 0) {
        coiledRemainders.push({
          sku: resolved.sku,
          quantity: remainder,
          unitWeightLb: resolved.unitWeightLb,
          weightLb: roundLb(remainder * resolved.unitWeightLb),
        });
      }
      continue;
    }

    if (resolved.family === "single_loop_coiled_pallet") {
      coiledRemainders.push({
        sku: resolved.sku,
        quantity: resolved.quantity,
        unitWeightLb: resolved.unitWeightLb,
        weightLb: roundLb(resolved.quantity * resolved.unitWeightLb),
      });
      continue;
    }

    const spec = specs[resolved.family];
    const fallbackUnits =
      resolved.family === "stump_wire_pallet"
        ? 1
        : resolved.family === "box_wire_pallet"
          ? 36
          : resolved.family === "box_wire_50_pallet"
            ? 45
            : null;
    if (fallbackUnits == null && spec.units_per_pallet == null) {
      issues.push({
        level: "warning",
        code: "UNVERIFIED_UNITS_PER_PALLET",
        message: `${resolved.family} units per pallet are unverified, so ${resolved.sku} is packed as one handling unit until mill specs arrive.`,
        family: resolved.family,
        sku: resolved.sku,
      });
    }
    for (const skus of splitByUnitsPerPallet(resolved, spec, fallbackUnits)) {
      handlingUnits.push(
        buildHandlingUnit(resolved.family, spec, skus, `${resolved.name}: ${describeSkus(skus)}`)
      );
    }
  }

  if (coiledRemainders.length) {
    const spec = specs.single_loop_partial;
    handlingUnits.push(
      buildHandlingUnit(
        "single_loop_partial",
        spec,
        coiledRemainders,
        `Partial coiled single-loop pallet: ${describeSkus(coiledRemainders)}`
      )
    );
  }

  handlingUnits.forEach((unit, index) => {
    pushSpecIssues(specs[unit.family], issues, index);
    if (options.liftgate && unit.totalWeightLb > LIFTGATE_WEIGHT_LIMIT_LB) {
      issues.push({
        level: "warning",
        code: "LIFTGATE_OVERWEIGHT",
        message: `Handling unit ${index + 1} weighs ${unit.totalWeightLb} lb, above the ${LIFTGATE_WEIGHT_LIMIT_LB.toLocaleString()} lb liftgate guardrail.`,
        family: unit.family,
        handlingUnitIndex: index,
      });
    }
  });

  const items = toPriority1Items(handlingUnits);
  const hasErrors = issues.some((issue) => issue.level === "error");
  const allVerified = handlingUnits.every((unit) => unit.verified && specIsComplete(specs[unit.family]));
  const liftgateOverLimit = issues.some((issue) => issue.code === "LIFTGATE_OVERWEIGHT");

  return {
    handlingUnits,
    items,
    issues,
    readyToRate: handlingUnits.length > 0 && !hasErrors && allVerified && items.length === handlingUnits.length,
    liftgateOverLimit,
  };
}
