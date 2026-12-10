import mark32 from "@/assets/lexorder-mark/32.png";
import mark40 from "@/assets/lexorder-mark/40.png";
import mark48 from "@/assets/lexorder-mark/48.png";
import mark56 from "@/assets/lexorder-mark/56.png";
import mark64 from "@/assets/lexorder-mark/64.png";
import mark96 from "@/assets/lexorder-mark/96.png";

/**
 * The default sidebar mark at 32 CSS px, drawn for each display scale
 * (scripts/lexorder/generate-icons.mjs) so its strokes stay sharp where the SVG blurs.
 */
export const LEXORDER_MARK_32_SRCSET = `${mark32} 1x, ${mark40} 1.25x, ${mark48} 1.5x, ${mark56} 1.75x, ${mark64} 2x, ${mark96} 3x`;
