/**
 * O-5: AlertDialogContent de Radix cancela el autofoco y enfoca su AlertDialogCancel; sin ese
 * botón no enfoca nada y el teclado recorre lo de detrás. Esto lleva el foco al diálogo.
 */
export function enfocarDialogo(e: Event) {
  e.preventDefault();
  if (e.currentTarget instanceof HTMLElement) e.currentTarget.focus({ preventScroll: true });
}
