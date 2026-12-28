export const PRIORITY1_ACCESSORIAL_CODES = [
  "LGDEL",
  "APPT",
  "LTDDEL",
  "RESDEL",
  "INDEL",
  "NOTIFY",
] as const;

export type Priority1AccessorialCode = (typeof PRIORITY1_ACCESSORIAL_CODES)[number];

export type DestinationAccessorials = {
  residential_delivery: boolean;
  limited_access: boolean;
  delivery_appointment: boolean;
  inside_delivery: boolean;
};

export const EMPTY_DESTINATION_ACCESSORIALS: DestinationAccessorials = {
  residential_delivery: false,
  limited_access: false,
  delivery_appointment: false,
  inside_delivery: false,
};

export const DESTINATION_ACCESSORIAL_FIELDS: Array<{
  key: keyof DestinationAccessorials;
  label: string;
  hint: string;
  code: Priority1AccessorialCode;
}> = [
  {
    key: "residential_delivery",
    label: "Residential delivery",
    hint: "The truck delivers to a home or farm address rather than a commercial dock.",
    code: "RESDEL",
  },
  {
    key: "limited_access",
    label: "Limited access",
    hint: "School, church, farm, construction site, or another location with restricted truck access.",
    code: "LTDDEL",
  },
  {
    key: "delivery_appointment",
    label: "Delivery appointment",
    hint: "The carrier must call ahead or arrive inside a scheduled receiving window.",
    code: "APPT",
  },
  {
    key: "inside_delivery",
    label: "Inside delivery",
    hint: "The driver moves the freight past the dock or threshold into the building.",
    code: "INDEL",
  },
];

function asBoolean(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "true" || normalized === "1" || normalized === "yes" || normalized === "on";
}

export function parseDestinationAccessorials(input: unknown): DestinationAccessorials {
  const row = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  return {
    residential_delivery: asBoolean(row.residential_delivery ?? row.residentialDelivery),
    limited_access: asBoolean(row.limited_access ?? row.limitedAccess),
    delivery_appointment: asBoolean(row.delivery_appointment ?? row.deliveryAppointment),
    inside_delivery: asBoolean(row.inside_delivery ?? row.insideDelivery),
  };
}

export function destinationAccessorialLabels(accessorials: DestinationAccessorials): string[] {
  return DESTINATION_ACCESSORIAL_FIELDS.filter((field) => accessorials[field.key]).map((field) => field.label);
}

export function formatDestinationAccessorialsNote(accessorials: DestinationAccessorials): string | null {
  const labels = destinationAccessorialLabels(accessorials);
  return labels.length ? `Delivery accessorials: ${labels.join(", ")}` : null;
}

export function priority1AccessorialsForDelivery(input: {
  receiving?: "commercial_dock" | "liftgate" | null;
  accessorials?: DestinationAccessorials | null;
  notify?: boolean;
}): Array<{ code: Priority1AccessorialCode }> {
  const codes: Priority1AccessorialCode[] = [];
  if (input.receiving === "liftgate") codes.push("LGDEL");
  const accessorials = input.accessorials ?? EMPTY_DESTINATION_ACCESSORIALS;
  for (const field of DESTINATION_ACCESSORIAL_FIELDS) {
    if (accessorials[field.key]) codes.push(field.code);
  }
  if (input.notify) codes.push("NOTIFY");
  return codes.map((code) => ({ code }));
}
