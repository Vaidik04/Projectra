export const colors = {
  bgCanvas: "#070D1A",
  bgSurface: "#0D1629",
  bgElevated: "#13203B",
  borderSubtle: "#1E2D4D",
  accentTeal: "#14B8A6",
  accentTealHover: "#2DD4BF",
  textPrimary: "#E2E8F0",
  textSecondary: "#94A3B8",
  statusVerified: "#10B981",
  statusInferred: "#F59E0B",
  statusError: "#F43F5E",
} as const;

export const lifecycleStages = [
  "idea",
  "planning",
  "building",
  "testing",
  "launch",
  "maintenance",
  "archived",
] as const;

export type LifecycleStage = (typeof lifecycleStages)[number];
