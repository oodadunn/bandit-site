import type { ReactNode, SVGProps } from "react";

export type BanditIconProps = SVGProps<SVGSVGElement> & {
  size?: number;
  title?: string;
};

function BanditIcon({
  size = 24,
  title,
  children,
  className,
  ...props
}: BanditIconProps & { children: ReactNode }) {
  const labelled = Boolean(title);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden={labelled ? undefined : true}
      role={labelled ? "img" : undefined}
      className={className}
      {...props}
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}

/** Upright downstroke baler: tall top cylinder, vertical piston, open chamber, and a bale under the platen. */
export function VerticalBalerIcon(props: BanditIconProps) {
  return (
    <BanditIcon {...props}>
      <rect x="8.75" y="1.5" width="6.5" height="6.25" />
      <path d="M12 7.75v3.25" />
      <path d="M5 9.25h14v13.25H5z" />
      <path d="M12 11.25v4.25" />
      <path d="M9.75 13.75 12 16.25 14.25 13.75" />
      <rect x="7.25" y="17.75" width="9.5" height="3.5" />
    </BanditIcon>
  );
}

/** Low horizontal chamber with a top hopper, side ram cue, and a solid closed end door. */
export function HorizontalManualBalerIcon(props: BanditIconProps) {
  return (
    <BanditIcon {...props}>
      <path d="M8 8.25 10.25 4.5h3.5L16 8.25" />
      <rect x="3.25" y="8.25" width="13.5" height="10.25" />
      <rect x="16.75" y="8.25" width="4" height="10.25" fill="currentColor" stroke="currentColor" />
      <path d="M5.5 13.4h7.25" />
      <path d="M10.75 11.4 13.25 13.4 10.75 15.4" />
    </BanditIcon>
  );
}

/** Open-end horizontal extrusion chamber with a tied bale leaving the tunnel and a wire-feed cue. */
export function HorizontalAutoTieBalerIcon(props: BanditIconProps) {
  return (
    <BanditIcon {...props}>
      <path d="M2.75 8.25h13.5v10.25H2.75z" />
      <path d="M16.25 8.25v10.25" />
      <rect x="16.25" y="10" width="5.25" height="6.75" />
      <path d="M17.7 10v6.75M19.85 10v6.75" />
      <circle cx="7.1" cy="13.4" r="2.15" />
      <path d="M9.25 13.4H16.25" />
    </BanditIcon>
  );
}

/** Bundled single-loop bale ties ending in a twisted teardrop loop. */
export function SingleLoopTieIcon(props: BanditIconProps) {
  return (
    <BanditIcon {...props}>
      <path d="M2.5 9.25h11.25" />
      <path d="M2.5 12h11.25" />
      <path d="M2.5 14.75h11.25" />
      <path d="M13.75 9.25 16 12 13.75 14.75" />
      <path d="M16 12c2.1-3.35 6.35-2.55 6.1.35-.3 3.15-3.7 3.7-6.1-.35Z" />
    </BanditIcon>
  );
}

/** Square corrugated dispenser with a continuous strand feeding out the top opening. */
export function BoxWireIcon(props: BanditIconProps) {
  return (
    <BanditIcon {...props}>
      <path d="M4.25 9.25h12.5v11H4.25z" />
      <path d="M4.25 9.25 7.5 6.5h12.5L16.75 9.25" />
      <path d="M16.75 9.25 20 6.5v11l-3.25 2.75" />
      <path d="M7.5 9.25v11M10.75 9.25v11M14 9.25v11" />
      <path d="M10.75 9.25c0-2.6 2.4-4.35 5.4-3.55" />
    </BanditIcon>
  );
}

/** Heavy industrial wire spool: wide flanges, stacked coil wraps, and a strand unwinding to the right. */
export function StumpWireIcon(props: BanditIconProps) {
  return (
    <BanditIcon {...props}>
      <path d="M4.25 4.75h12.5" />
      <path d="M4.25 6.5h12.5" />
      <path d="M6 6.5v11" />
      <path d="M15 6.5v11" />
      <path d="M6 9.25h9" />
      <path d="M6 12h9" />
      <path d="M6 14.75h9" />
      <path d="M4.25 17.5h12.5" />
      <path d="M4.25 19.25h12.5" />
      <path d="M15 12h6.25" />
    </BanditIcon>
  );
}

export type WireFormatKind = "single-loop" | "box" | "stump";

export function WireFormatIcon({
  format,
  ...props
}: BanditIconProps & { format: WireFormatKind }) {
  if (format === "box") return <BoxWireIcon {...props} />;
  if (format === "stump") return <StumpWireIcon {...props} />;
  return <SingleLoopTieIcon {...props} />;
}
