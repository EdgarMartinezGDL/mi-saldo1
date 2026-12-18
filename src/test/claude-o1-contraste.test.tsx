import { describe, expect, it } from "vitest";
import styles from "@/styles.css?raw";

// O-1 (axe, 2026-12-16): el aviso de membresía vencida del panel (`bg-warn` + `text-warn-foreground`)
// medía 4.43:1 en tema claro. Se calcula el contraste WCAG con los valores oklch del tema.
function bloque(selector: string) {
  return styles.match(new RegExp(`${selector.replace(".", "\\.")}\\s*\\{([^}]+)\\}`, "i"))?.[1] ?? "";
}

function oklch(block: string, nombre: string) {
  const m = block.match(new RegExp(`--${nombre}:\\s*oklch\\(([\\d.]+)\\s+([\\d.]+)\\s+([\\d.]+)\\)\\s*;`, "i"));
  if (!m) throw new Error(`--${nombre} no es oklch`);
  return m.slice(1).map(Number) as [number, number, number];
}

function luminancia([L, C, h]: [number, number, number]) {
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const [r, g, az] = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((x) => Math.min(1, Math.max(0, x))) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * az;
}

function contraste(x: [number, number, number], y: [number, number, number]) {
  const [lx, ly] = [luminancia(x), luminancia(y)];
  return (Math.max(lx, ly) + 0.05) / (Math.min(lx, ly) + 0.05);
}

describe("O-1 contraste del aviso de membresía", () => {
  it.each([":root", ".dark"])("bg-warn con text-warn-foreground pasa 4.5:1 en %s", (selector) => {
    const block = bloque(selector);
    expect(contraste(oklch(block, "warn"), oklch(block, "warn-foreground"))).toBeGreaterThanOrEqual(4.5);
  });

  it("solo se oscurece el tono claro: mismo croma y matiz, tema oscuro sin cambios", () => {
    const [, C, h] = oklch(bloque(":root"), "warn");
    expect([C, h]).toEqual([0.176, 33]);
    expect(oklch(bloque(".dark"), "warn")).toEqual([0.72, 0.15, 55]);
  });
});
