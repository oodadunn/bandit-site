/** Correct inaccurate published blog copy at render time so crawlers and buyers see sourced specs. */
export const BLOG_CONTENT_OVERRIDES: Record<string, string> = {
  "how-to-choose-bale-wire": `# How to Choose the Right Bale Wire for Your Baler

Picking the wrong wire gauge or format causes jams, snapped ties, and lost bale value. Match the wire to the machine, then confirm against the baler manual or the label on your current bundle.

## Step 1: Know Your Baler Type

The baler type determines the wire format.

- Vertical balers usually use single-loop or double-loop bale ties that operators thread by hand.
- Horizontal auto-tie balers use continuous box wire or stem/stump/carrier wire.
- Two-ram balers typically use galvanized hi-tensile stand or stump wire.

## Step 2: Check the Wire Gauge

A lower gauge number means thicker wire. These are typical published ranges, not a substitute for the OEM spec:

| Baler type | Typical wire | Typical gauge |
| --- | --- | --- |
| Vertical manual-tie | Single-loop or double-loop ties | 12–14 ga overall; cardboard often 13–14 ga |
| Horizontal manual-tie | Single-loop or double-loop ties | 11–13 ga |
| Horizontal auto-tie | Box, stem, or stump wire | 10–12 ga |
| Two-ram | Galvanized hi-tensile stand/stump wire | 11–12 ga |

## Step 3: Finish

Galvanized wire has a zinc coating that resists rust and is common when bales or wire sit in damp storage. Black annealed wire is softer and is the usual finish for single-ram auto-tie. Hi-tensile galvanized wire is more rigid and is used mainly on two-ram and automatic tying machines.

## Step 4: Confirm Length and Wires Per Bale

For most vertical balers, tie length = 2 × bale height + 2 × bale depth + 12–18 inches. A standard 60 × 30 × 48 in or 72 × 30 × 48 in bale typically uses 14 ft ties. Follow the baler manual for wires per bale.
`,
  "how-to-calculate-bale-wire-cost-per-bale": `# How to Calculate Bale Wire Cost Per Bale

Divide total wire spend by bales produced, then refine the number from the actual wire format you buy.

## The Basic Formula

Cost per bale = total wire spend ÷ total bales produced.

## Pre-cut single-loop ties vs continuous wire

Single-loop bale ties are **pre-cut pieces sold by the bundle** (25, 62, 125, 250, or 500 ties per bundle in the Bandit Wire catalog). They are not 170–200 ft coils.

Continuous box, stem, or stump wire is sold as coils or spools. Footage per coil applies only to that continuous format.

### Single-loop ties

1. Count ties used per bale from the baler setup.
2. Divide by ties per bundle to get bundles per bale.
3. Multiply by delivered cost per bundle.

### Continuous auto-tie wire

1. Use the supplier's feet or pounds per coil/spool.
2. Multiply tie length by wires per bale.
3. Convert usage into coils or pounds, then into cost per bale.

## What drives cost per bale up

Over-tying, breakage, low bale density, and worn tying equipment all raise wire use. Track the number monthly and investigate sudden spikes.
`,
};

export function correctedBlogContent(slug: string, content: string): string {
  return BLOG_CONTENT_OVERRIDES[slug] ?? content;
}
