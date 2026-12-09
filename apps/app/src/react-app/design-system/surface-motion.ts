/** The Home card rhythm; cap long lists at the original fifth-item delay. */
export const surfaceMotionGroup = { "data-surface-motion-group": "" };
export function surfaceMotionItem(index: number) {
  return { "data-surface-motion-item": "", style: { animationDelay: `${Math.min(index, 4) * 75}ms` } };
}
