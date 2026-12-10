import { cnProviderDestination, cnProviderTemplate } from "./cn-provider-templates";

export function ProviderDestinationLabel({ providerId }: { providerId: string }) {
  const template = cnProviderTemplate(providerId);
  if (template) return <>{template.region ? cnProviderDestination(template) : new URL(template.baseUrl).host}</>;
  return providerId.startsWith("__") ? null : <>{providerId}</>;
}
