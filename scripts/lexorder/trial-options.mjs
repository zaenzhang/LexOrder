import { createRequire } from "node:module";

const { valid } = createRequire(new URL("../../apps/desktop/package.json", import.meta.url))("semver");

export function trialOptions(args) {
  const options = { prepareOnly: false, reuseVerifiedUi: false, version: "" };
  const seen = new Set();
  for (let index = 0; index < args.length; index++) {
    const option = args[index];
    if (seen.has(option)) throw new Error(`Duplicate trial option: ${option}`);
    seen.add(option);
    if (option === "--prepare-only") options.prepareOnly = true;
    else if (option === "--reuse-verified-ui") options.reuseVerifiedUi = true;
    else if (option === "--version" && args[index + 1]) options.version = args[++index];
    else throw new Error(`Unknown or incomplete trial option: ${option}`);
  }
  if (!options.version || valid(options.version) !== options.version) {
    throw new Error("Pass --version X.Y.Z (or a prerelease such as 0.1.0-trial.3); existing deliveries are never overwritten.");
  }
  if (options.prepareOnly && options.reuseVerifiedUi) throw new Error("--prepare-only and --reuse-verified-ui cannot be combined.");
  return options;
}
