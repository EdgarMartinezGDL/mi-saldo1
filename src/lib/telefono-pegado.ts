/**
 * O-7 (2026-12-19): lo que se pega o autocompleta en un campo de celular de 10 dígitos.
 * WhatsApp y el autocompletado traen la lada de país ("+52 33 1234 5678", "+52 1 33 1234 5678"):
 * se quita para dejar el número nacional. Antes, unos campos lo rechazaban ("Escribe los 10
 * dígitos") y otros lo cortaban a los primeros 10 ("5233123456"). Lo tecleado no cambia.
 */
export function celularTecleado(valor: string, { espacios = false, lada = "52" }: { espacios?: boolean; lada?: string } = {}): string {
  const d = valor.replace(/\D/g, "");
  const pais = lada.replace(/\D/g, "");
  if (pais && d.length === pais.length + 10 && d.startsWith(pais)) return d.slice(pais.length);
  if (pais === "52" && d.length === 13 && d.startsWith("521")) return d.slice(3);
  return espacios ? valor.replace(/[^\d ]/g, "") : d.slice(0, 10);
}
