import { cnProviderDestination, cnProviderTemplate } from "./cn-provider-templates";

export function ProviderDestinationLabel({ providerId }: { providerId: string }) {
  const template = cnProviderTemplate(providerId);
  return <>{template ? cnProviderDestination(template) : providerId}</>;
}
