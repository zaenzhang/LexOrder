export type LexorderSandboxDefaults = {
  enabled: boolean;
  networkMode: "allow" | "block" | "approve";
};

export const lexorderFlags = {
  subscription: false,
  telemetry: false,
  // Release policy only; never overwrite a person's saved settings.
  sandboxDefaults: { enabled: false, networkMode: "allow" } satisfies LexorderSandboxDefaults,
};

