# Roadmap

## P45 — Clientes nuevos y lista vacía
- [x] Añadir etiqueta de los últimos siete días e invitación sin búsqueda ni archivados, reutilizando los controles existentes.
- [x] Cambiar solo los dos avisos «Sin correo» de Caja y Staff a text-warn-texto.
- [x] Añadir P45 sin modificar P15/P20: 720 pruebas pasan; compilación OK. Clientes (lista llena/vacía con código 200/404) y ficha sin correo: 16 escenarios a 360/1280 px en claro/oscuro, axe sin fallas, sin desbordamientos ni errores con respuestas controladas; búsqueda por teclado y Enter comprobadas en Caja.
- [x] Guardar mediante commit para sincronización de Lovable.
- [ ] Confirmar GitHub: no hay remoto directo configurado; la subida no se puede verificar desde aquí.
- [ ] Verificar sesión real: /api/auth/refrescar responde 404; revisión privada realizada con respuestas controladas.
- Archivos: src/routes/clientes.tsx, src/components/caja/paso-ficha.tsx, src/components/staff/plan-negocio.tsx, src/test/p45.test.tsx y roadmap.md. esClienteNuevo, P15/P20, API, estilos, dependencias y service worker intactos.


## P44 — Clientes e invitación en Panel y pasos del registro
- [x] Añadir conteos e invitación exclusiva del dueño con enlace de registro; explicar tres pasos solo en el formulario público.
- [x] 690 pruebas pasan; compilación OK. 312 estados con respuestas controladas a 360/1280 px en Claro, Oscuro y los diez fondos personalizados: axe sin fallas, sin desbordamientos ni errores. Conteos, cero sin aviso, copia, destino de Compartir, navegación a Clientes, formulario, pendiente, cuenta existente, corregir, login con teléfono, unión con sesión y código ausente revisados. Caja, API, dependencias y worker sin cambios.
- [x] Revisión final ampliada: 504 estados en las mismas 24 combinaciones, axe sin fallas. Ambos enlaces nuevos, QR/cierre, cartel/impresión/regreso, archivados/filtro, solicitudes pendientes y acceso restringido del empleado comprobados. Corregido contraste del texto de solicitudes (4.43:1 antes), conservando fondo, orden y comportamiento; corregida ruta de configuración en el mock P44. Las 690 pruebas siguen pasando; capturas de Panel/Registro revisadas en cada apariencia.
- [x] Guardar cambios mediante commit para sincronización de Lovable.
- [ ] Confirmar GitHub: no hay remoto GitHub configurado; no se puede verificar la subida desde aquí.
- [ ] Verificar sesión real: /api/auth/refrescar responde 404; los recorridos autenticados se revisaron con respuestas controladas.
- Archivos: src/routes/panel.tsx, src/routes/registro.tsx, src/test/p44.test.tsx y roadmap.md.

## P42 — Registro pendiente, aprobación y enlaces
- [x] Actualizar contratos permitidos y registro público con cumpleaños, correo y consentimiento; retomar tras iniciar sesión.
- [x] Reusar el resultado de alta en Caja para aprobar solicitudes y confirmar su rechazo.
- [x] Copiar enlaces en QR/cartel, renovar código con confirmación sin cambiar impresión.
- [x] 673 pruebas pasan (38 nuevas P42); compilación OK. 171 estados a 360/770/1280 px en Claro/Oscuro/Personalizado con respuestas controladas, axe sin fallas ni desbordamientos/errores. Registro, cumpleaños inválido/29 febrero, corregir, 429, cuenta existente, login y retorno real por UI, cierre de sesión, aprobación 201/202/404, rechazo, foco y copia/fallo, renovación comprobados. PDF carta de una hoja sin controles en las tres apariencias; corregido contraste del campo QR contra la regla global oscura. Atajos existentes conservados y pruebas P15/P30 pasan.
- [x] Cambios preparados para commit y sincronización de Lovable. API solo en contratos permitidos; backend, dependencias y worker sin cambios. P38 conserva sus pruebas con mock parcial para la nueva función compartida.
- [x] Revisión adicional contra P42: 243 estados a 360/770/1280 px en las tres apariencias, axe sin fallas ni errores/desbordamientos. Destinos Recuperar con teléfono y Activar, aviso desactualizado, límite del negocio, nacimiento rechazado, baja del cliente, cancelación y 429 de renovación comprobados. Corregido el campo de enlace del cartel para estar visible y actualizarse junto con el QR; impresión sigue en una hoja sin controles. 674 pruebas pasan; sesión real y GitHub mantienen los bloqueos indicados.
- [ ] Verificar sesión del servicio real: /api/auth/refrescar responde 404; recorridos privados probados con respuestas controladas.
- [ ] Confirmar subida a GitHub: no hay remoto GitHub directo; sincronización depende de la integración de Lovable.
- Archivos: src/lib/api/registro.ts, src/lib/api/caja.ts, src/routes/registro.tsx, src/routes/__root.tsx, src/routes/caja.tsx, src/routes/negocio.cartel.tsx, src/components/retomar-registro.tsx, src/components/copiar-enlace.tsx, src/components/qr-registro.tsx, src/components/caja/paso-buscar.tsx, src/components/AGENTS.md, src/test/p36.test.tsx, src/test/p38.test.tsx, src/test/p42.test.tsx y roadmap.md.

## P41 — Logo derecho y prueba de activación
- [x] Ampliar solo el logo derecho con negocio a 56×56; conservar alto, respaldo y truncado.
- [x] Acotar dígitos P36 al teclado abierto con nombres exactos y límite propio de 60 s; actualizar expectativas P40 de tamaño.
- [x] 643 pruebas pasan; 24 estados de barra revisados a 360/1280 px en claro/oscuro/personalizado con respuestas controladas: logos 56×56, alto intacto de 73 px, solicitudes, nombre largo truncado, recarga, navegación a solicitudes y respaldo sin desbordamientos ni errores. Sesión real redirige a Login.
- [x] Cambios preparados para commit y sincronización de Lovable.
- [x] Auditoría ampliada contra el pedido: 120 estados a 360/1280 px, Claro/Oscuro y los diez fondos personalizados; ambos logos, solicitudes, recarga, navegación posterior y respaldo comprobados sin desbordamientos ni errores. Caja conserva A/C/R, Enter, Esc y ayuda en las 24 combinaciones. 643 pruebas vuelven a pasar; no se requieren cambios adicionales de aplicación.
- [ ] Confirmar sincronización GitHub: no hay remoto GitHub directo y el estado de integración solo está disponible en la interfaz de Lovable.
- Archivos: src/components/app-shell.tsx, src/test/p36.test.tsx, src/test/p40.test.tsx y roadmap.md.

## P40 — Fondos y marca superior
- [x] Paletas fijas, preferencia del dispositivo y selector compartido en Cuenta y Marca; restauración y marca superior sin cambiar API, dependencias ni worker.
- [x] 643 pruebas pasan; compilación OK; 94 estados revisados a 360/1280 px, diez fondos, Claro/Oscuro, restauración en ambas pantallas, recargas, nombre largo, logo fallido, sin negocio y dos solicitudes. Sin desbordamientos, errores de navegador ni hallazgos axe; guardar Marca conserva exactamente los campos anteriores y no envía fondo. Revisión privada con respuestas controladas: la sesión real redirige a Login.
- [x] Cambios preparados para guardar y sincronizar mediante Lovable; publicación solicitada para https://mi-saldo1.lovable.app.
- [ ] Confirmar publicación y sincronización GitHub: no existe scripts/publicar-frontend.sh ni remoto GitHub directo; la solicitud de publicación no confirma que terminó. Sesión real sin verificar porque Cuenta redirige a Login.
- Archivos: AGENTS.md, src/components/AGENTS.md, src/lib/fondos.ts, src/components/selector-fondo.tsx, src/components/misaldo-provider.tsx, src/components/app-shell.tsx, src/routes/ajustes.tsx, src/routes/negocio.marca.tsx, src/test/p40.test.tsx, src/test/p29.test.tsx, src/test/p34.test.tsx, src/test/p39.test.tsx, src/test/p6-correcciones.test.tsx y roadmap.md.
- Expectativas existentes actualizadas solo por P40: src/test/p29.test.tsx:105 (leyenda → logo); src/test/p34.test.tsx:67–70 (leyenda desde 400 px → By MicroFix Cloud desde 640 px); src/test/p39.test.tsx:77 y src/test/p6-correcciones.test.tsx:55,59 (preferencias incluyen fondo). Ninguna API, dependencia, service worker ni código de Caja cambió.
- [x] Auditoría final contra el pedido: 250 estados sin hallazgos axe, desbordamientos ni errores de navegador; 40 capturas revisadas de los diez fondos en Cuenta/Marca a 360/1280 px, dimensiones 56×56, palomita y colores exactos. Navegación desde Negocio a Marca, cancelación, recarga, Staff sin negocio, recuperación sin sesión y Caja en todos los fondos con A/C/R, Enter, Esc y ayuda comprobados. 643 pruebas vuelven a pasar; no hicieron falta cambios de aplicación. La página pública de Entrada responde, pero eso no confirma P40 en pantallas autenticadas ni sincronización GitHub.

## P39 — Entrada, secretos y apariencia
- [x] Ampliar Entrada y confirmaciones; compartir ojos para PIN y casillas solo en las pantallas solicitadas.
- [x] Restaurar colores desde Apariencia en todos los temas.
- [x] 627 pruebas pasan y compilación OK; 204 estados a 360/1280 px en claro/oscuro/personalizado, sin desbordamientos, errores de navegador ni hallazgos axe al medir tras las animaciones. Ojos, foco, submit, restauración y recarga revisados con respuestas controladas; auditoría adicional de Baja y Mis códigos realizada antes del bloqueo de la fixture de Staff.
- [x] Guardar cambios para sincronización de la plataforma. Expectativas de logo actualizadas solo en src/test/p23.test.tsx:61–67 (128 → 176 y size-32 → size-44).
- [ ] Verificación real y publicación: la sesión real redirige a Login; la revisión visual de Staff no pudo completarse con la fixture controlada. No hay remoto GitHub ni scripts/publicar-frontend.sh; subida directa y publicación no verificadas. Los enlaces de prueba necesitaron conservar el fragmento durante la doble ejecución de efectos de desarrollo; no se modificó ese comportamiento previo.
- Archivos: src/components/campo-pin.tsx, casillas-digitos.tsx, enlace-ui.tsx, completar-activacion.tsx, mis-negocios.tsx, cuenta/secciones.tsx, cuenta/mis-codigos.tsx, staff/precio-membresia.tsx, ui/alert-dialog.tsx; src/routes/login.tsx, ajustes.tsx, baja.tsx, eliminar-cuenta.tsx, recuperar.tsx, restablecer-pin.tsx, negocio.pin-pos.tsx, invitacion.tsx, validaciones.tsx; src/test/p39.test.tsx, p23.test.tsx; src/components/AGENTS.md y roadmap.md. API, dependencias, worker, Caja, registro.tsx y activar.tsx sin modificaciones.

## P38 — Cartel e instalación
- [x] Compartir enlace QR, cartel imprimible y acceso del dueño; invitación de instalación del cliente sin modificar worker, API ni dependencias.
- [x] Corregir vencimientos y etiqueta ámbar.
- [x] 602 pruebas pasan; 66 pantallas/estados auditados con axe sin fallas a 360/1280 px en claro/oscuro/personalizado, sin errores del navegador; Panel, QR, cartel, logo fallido, Clientes, vencimientos, rechazo/aceptación/cierre de instalación e instrucciones iPhone comprobados con respuestas controladas, recarga y navegación posterior. PDF de una sola hoja carta en los tres temas, QR de 12 cm y solo el cartel visible; ayuda de Caja intacta.
- [x] Guardar cambios en commit para sincronización de la plataforma.
- [ ] Subida directa/publicación bloqueadas: no hay remoto GitHub ni scripts/publicar-frontend.sh; sesión real redirige el cartel a Login. Instalación nativa no verificada: pruebas del evento y dispositivo son controladas.
- Compatibilidad: P30/P25/P36 intactas y código QR previamente exitoso conservado según P36b, incluso durante recargas/error; sin éxito previo usa bienvenida. Además de las tres expectativas anunciadas por P38, fue necesario actualizar solo el tono duplicado en P24c y «Venció 0 sellos en Café» en P37 a «Venció una tarjeta en Café» para satisfacer el nuevo texto; ninguna llamada de API ni dependencia modificada.
- [x] Auditoría ampliada contra P38: 96 estados en seis combinaciones con axe sin fallas; logo válido/fallido, nombre largo/sin nombre, configuración cargando, captura del evento antes de Inicio y appinstalled con recarga. Detectado y corregido que avisos invisibles aún ocupaban espacio al imprimir: ahora se eliminan del flujo y el PDF vuelve a una sola hoja carta incluso con un aviso externo de 4000 px. 603 pruebas pasan; compilación OK. Ajuste limitado a styles.css, p38.test.tsx y roadmap.md.

## P37 — Mensajes de vencimiento
- [x] Mostrar saldo vencido, tarjeta, sellos y avance remanente; ampliar solo los tipos de respuesta sin alterar llamadas, dependencias ni worker.
- [x] 578 pruebas pasan (17 nuevas P37), sin modificar pruebas existentes; compilación OK. Historial, Movimientos y detalle de Reclamaciones revisados a 360/1280 px en claro/oscuro/personalizado con respuestas controladas, filtros y cierre posterior; sellos a la derecha intactos y sin $0.00 por remanente ausente.
- [x] Guardar commit con los tipos, mensajes, pruebas y roadmap.
- [x] Revisión final contra el pedido: los cuatro vencimientos, singular con avance, tarjeta ausente y saldo con/sin monto comprobados también en Reclamaciones en las seis combinaciones; Movimientos conserva mensajes al recargar y Reclamaciones al cerrar/reabrir. 578 pruebas vuelven a pasar; no se requieren correcciones de la aplicación.
- [ ] Subida directa a GitHub no disponible sin remoto GitHub; sincronización de la plataforma y sesión real sin verificar.

## P36b — Recargas y legibilidad
- [x] Conservar preferencias y código QR ya cargados durante recargas y errores posteriores; ajustar tamaños y contraste sin cambiar contratos ni dependencias.
- [x] 561 pruebas pasan; recargas pendientes y errores posteriores revisados con respuestas controladas a 360/1280 px en claro/oscuro/personalizado, sin cambios del QR abierto ni pérdida de preferencias. Contraste axe sin hallazgos en 42 estados centrales y 90 adicionales; Caja conserva sus atajos. Sin activar conserva la diferencia de 2 px entre filas (más 1 px de separador si la comparación incluye la última fila). Revisión final: ambos botones de Mis datos y sus formularios en los seis tamaños/temas, corregidos sus íconos grises; QR sin éxito previo revisado en carga/404/200 en doce casos, con cierre y foco.
- [x] Cambios guardados en commit. Pruebas previas: P24b/P24c actualizadas solo en clases afectadas; P36 actualizada para conservar registro durante la recarga, reemplazando el comportamiento anterior incompatible con este pedido.
- [ ] Subida directa a GitHub bloqueada: no hay remoto GitHub configurado; sesión real sigue sin verificar, la revisión privada usa respuestas controladas.

## P36 — Auto-registro por QR
- [x] API nueva, activación compartida, página pública y QR con bienvenida como respaldo; contratos existentes, dependencias y worker intactos.
- [x] 552 pruebas pasan, las existentes intactas; registro y activación revisados a 360/1280 px en claro/oscuro/personalizado con respuestas controladas: solicitud exacta, consentimiento, 429, reenvío, código inválido, vencimiento, cuenta existente, login y formulario original. Revisión ampliada: carga, 404/500, nombre como texto plano, 409 en solicitud y activación, cambiar número conservando datos/promociones, OTP, cuenta ya activa, selector y reinicio de sesión; admin muestra 404 sin llamadas de registro y vuelve a Entrada; Caja conserva A/C/R, Enter, Esc y ayuda. QR revisado en carga/404/200, Esc, atrás y foco; corregido respaldo durante una recarga con código anterior en caché. Servicio real muestra Registro no disponible y elimina el fragmento.
- [ ] Activación real pendiente del servicio futuro; GitHub/publicación sin verificar: no hay remoto GitHub ni scripts/publicar-frontend.sh, se guarda commit para sincronización automática de la plataforma.

## P35 — Preferencias de notificaciones
- [x] GET/PUT nuevos y sección opcional únicamente con push activado; carga/errores de consulta ocultos y guardados fallidos revertidos.
- [x] 523 pruebas pasan (8 nuevas P35), sin modificar las existentes; Cuenta revisada a 360/1280 px en claro/oscuro/personalizado con respuestas controladas: ambos campos guardan y revierten, bloqueo de ambos interruptores, valores conservados tras recargar, carga y 404/500 sin sección ni avisos, ausencia de GET con push desactivado; filas contrastadas con Promociones, ubicación y textos comprobados; compilación OK y sin errores del navegador.
- [ ] Sesión real y sincronización con GitHub sin verificar: Cuenta real redirige a Login y los remotos disponibles no son GitHub; cambios guardados en commit para sincronización automática de la plataforma.

## P34 — Contraste, tamaños y barra superior
- [x] Ajustes de presentación y contraste de los temas, sin cambios de API ni funcionamiento.
- [x] 515 pruebas pasan; revisión a 360/1280 px en los tres temas: entrada, recuperación, 404, Inicio, Cuenta, Reportes y Equipo; medidas de toque y contraste con axe. Revisión ampliada: 90 pantallas/estados sin hallazgos medidos de contraste o ARIA, incluyendo todos los empleados y estados de Referidos, Staff y tarjetas; Caja A/C/R, Enter/Esc y ayuda, activación y privacidad un paso después. Corregidas opacidades heredadas y texto sobre superficies teñidas.
- [ ] Sesión real: /ajustes redirige a /login; la revisión privada usó respuestas simuladas.
- [ ] GitHub/publicación: no hay acceso directo verificable a GitHub ni scripts/publicar-frontend.sh; commit disponible para sincronización automática de la plataforma.

## P33 — Separación de Staff por sitio
- [x] Clasificación compartida de sitios y filtros de perfiles, sin cambiar contratos de API.
- [x] Guarda de sesión, rutas ocultas con la 404 existente y etiqueta de entrada admin.
- [x] 490 pruebas pasan sin modificar las existentes; compilación OK. Revisión ampliada: 162 recorridos simulados a 360/1280 px en claro, oscuro y personalizado; perfiles, ausencia de perfiles, Cuenta, todas las rutas indicadas, cierre único, recuperación de PIN y navegación posterior comprobados sin errores del navegador.
- [ ] Verificación con sesión real: /ajustes redirige a /login; requiere acceso autenticado a la API existente.

## P31 — Intentos y recomendaciones en Cuenta
- [x] Mensajes compartidos de intentos con puntuación conservada.
- [x] Inicio y Cuenta comparten regla y consulta de recomendaciones.
- [x] 423 pruebas pasan; Login, PIN POS, Inicio y Cuenta verificados con respuestas simuladas a 360/1280 px, en claro/oscuro/personalizado, incluyendo carga, error y destinos de enlaces.
- [ ] Cuenta con sesión real: /ajustes redirige a /login; requiere acceso autenticado a la API existente.

## QR de registro y bienvenida pública
- [x] Enlace con nombre limpio en fragmento y página pública sin llamadas propias a la API.
- [x] QR en Buscar cliente y Panel; cierre, foco, historial y bloqueo de teclas sin perder el teléfono.
- [x] 406 pruebas pasan y compilación OK; bienvenida a 360 px y QR en claro/oscuro, Esc, atrás, foco y teléfono comprobados con sesión simulada.
- [ ] Recorrido de Caja con sesión real: /caja redirige a /login; requiere acceso autenticado a la API existente.

## P29 — Claridad y actualización del cliente y Caja
- [x] PIN POS y activación: etiquetas, confirmación y errores.
- [x] Caja: legibilidad, premios, scroll, foco y teclado decimal compartido.
- [x] Barra: solicitudes pendientes y logo del negocio por contexto.
- [x] Cliente: actualización visible cada 20 s, historial y reclamaciones.
- [x] Tarjetas: leyendas renovables, candado inicial y comprobante.
- [x] P29: 16 pruebas nuevas; 379 pruebas pasan y compilación OK. Caja verificada a 360/1280 px con respuestas simuladas, sin compras.
- [ ] Verificación con sesión real: /caja redirige a /login; requiere acceso autenticado de la API existente.

## P25b — Íconos de la app con el logo de Mi Saldo Vip (completo)
- [x] Guardadas las 2 imágenes adjuntas (512×512, sin modificar) en public/icons/mi-saldo-vip-512.png y mi-saldo-vip-maskable-512.png; borrados icon-512.png, favicon.png y favicon.ico del logo verde.
- [x] Manifest con los 2 íconos nuevos (purpose any y maskable); __root.tsx enlaza icon y apple-touch-icon nuevos; vista previa de Promociones usa el ícono nuevo; sin referencias al logo viejo en src/ ni public/.
- [x] Pruebas p25b añadidas: 334 pruebas en verde y compilación OK, sin tocar package.json ni service worker. Pendiente: cambiar el ícono de notificaciones en infra/pwa/sw.js (lado del servidor) y publicar.

## P25 — Notificaciones push y Promociones del dueño (completo)
- [x] API push (llave pública, suscripciones, resumen/historial/envío de promociones) y lógica del dispositivo con APIs del navegador; sin service worker propio ni librerías de push.
- [x] Cerrar sesión desactiva la suscripción del dispositivo (antes de logout, con límite de 3 s, sin bloquear la salida).
- [x] Bloque "Notificaciones" en Cuenta (cliente) según estado del dispositivo; nota fija de cierre de sesión.
- [x] Ruta /negocio/promociones: resumen, formulario con vista previa, confirmación con código TOTP (CasillasDigitos + NumericKeypad) e historial con sondeo mientras envía; tarjeta nueva en Mi negocio.
- [x] Mensajes de error limite/sin_destinatarios/totp_no_activado y pruebas p25: 330 pruebas en verde y compilación OK, sin tocar package.json. Pendiente: recorrido real (el backend de vista previa no responde /api/auth/refrescar).

## P24d — Detalles visuales de P24c (completo)
- [x] Token --esqueleto (#E2E8F0 claro / #334155 oscuro) y Skeleton con bg-esqueleto visible sobre tarjetas blancas.
- [x] Filas de Clientes en 2 renglones fijos: nombre truncado arriba; teléfono, «Sin activar», «Archivado» y fecha compactos abajo.
- [x] Tarjetas-enlace de Mi negocio y Panel con transition-[color,background-color,border-color,box-shadow,transform] duration-150; sin transition-colors + transition-transform juntas en src/.
- [x] Pruebas P24d añadidas: 305 pruebas en verde y compilación OK. Sin cambios de lógica, rutas, API, textos ni package.json.

## P24c — Aspecto de listas, títulos, íconos, cargas y vacíos (completo)
- [x] secondary-foreground legible, separador y warning-icono en ambos modos; anillo de casilla reforzado en oscuro y «Sí, cerrar caja» en variante primario.
- [x] Títulos h1 en negrita, filas con Iniciales y separador tras el círculo en Clientes/Empleados, IconoTono por grupo en Mi negocio y Panel, Cargando con esqueletos y EstadoVacio en listas vacías.
- [x] Pruebas P24c añadidas: 299 pruebas en verde y compilación OK; acceso revisado en vista previa. Sin cambios de lógica, API ni package.json.

## P24b — Teclado, casillas y botones desactivados (completo)
- [x] Aplicar tokens y aspecto de teclas sin cambiar entrada ni envío.
- [x] Compartir casillas entre PinPos y CampoDigitos, conservando límites y etiquetas.
- [x] Neutralizar solo botones default desactivados; 290 pruebas pasan y compilación OK. Revisión a 1280/400 px en claro/oscuro con sesión y API simuladas: puntos, siguiente casilla, borrar/limpiar y habilitación con seis dígitos; sin operaciones reales.

## P24a — Superficies elevadas (completo)
- [x] Sustituir neumorfismo por bordes finos y sombras verticales por modo; invertir fondo/tarjetas claros y reforzar campos sin cambiar la paleta restante.
- [x] Unificar sombras de elementos flotantes y barras; conservar el anillo de Caja mediante outline y actualizar la regla de AGENTS.md.
- [x] Pruebas P24a añadidas: 280 pruebas en verde y compilación OK. Entrada, campos y confirmación revisados en ambos modos a 1280/400 px; Caja y anillo verificados en Modo Diseño, no con una sesión real.

## P24 — Paleta oficial estricta (completo)
- [x] `--barra` #232E21 en ambos modos; primario #1E293B claro / #10B981 oscuro; turquesa #0F766E/#0b7a5e eliminado de src/ y public/.
- [x] "Ir a la caja" del Panel pasa a `btn-accion` naranja; WhatsApp vuelve al verde oficial #25D366; theme-color y manifest actualizados.
- [x] Tema personalizado vuelve a ajustar la letra con `readableForeground`; 270 pruebas en verde y compilación OK.

## P24 — Paleta Azul Cobalto + Coral + Amarillo (completo)
- [x] `:root`/`.dark`: primary #2563EB/#3B82F6, accent Coral #F43F5E, nuevas `--warning`/`--warning-foreground` (#EAB308/#FCD34D), chart-4 = warning, chart-5 ajustado; comentario del archivo actualizado.
- [x] Retirados #232E21/#F97316/#10B981 como primary: theme-color, manifest, PRESETS de Ajustes y DEFAULT_PRIMARY → #2563EB; #25D366 de WhatsApp intacto.
- [x] Resaltado de menús UI (dropdown, select, command, context-menu, menubar, navigation-menu, toggle, calendar) → `bg-secondary text-foreground`; Coral solo en botones de acción.
- [x] Sellos ganados y premios en `bg-warning`/`text-warning`; franja de la tarjeta de saldo `bg-accent/25` → `bg-white/5`.
- [x] Pruebas P23 actualizadas + nuevas (paleta, restos hex, btn-accion, menús, sellos, WhatsApp): 274 en verde, build OK, entrada verificada en claro y oscuro.

## P23 — Ajuste de paleta y tamaños de marca (completo)
- [x] Valores claro/oscuro, colores fijos y Canjear principal ajustados; personalización solo sobrescribe primary.
- [x] Caja inferior naranja y logos de encabezado/Entrada/Cuenta a 48/128/96 px, conservando respaldos.
- [x] 264 pruebas en verde; compilación OK; Entrada real y Cuenta con datos simulados revisadas a 1280/400/770 px, sin desbordamiento. La sesión real sigue bloqueada por 404 en /api/auth/refrescar.

## P22 — Marca "Mi Saldo Vip", paleta y navegación (completo)
- [x] Logos: PNG en Navbar (sin sesión/Staff), SVG circular en Login y avatar de perfil
- [x] Nombre visible "Mi Saldo Vip" (titles, og:title, manifest, textos) + componente `MarcaMiSaldo`
- [x] Paleta nueva en `src/styles.css` (claro/oscuro, `--success-fill`, `--barra`, `--barra-foreground`, charts, sombras neo claro)
- [x] `btn-accion` naranja en la variante `default` de Button; `btn-premium` solo navegación
- [x] AppBar: fondo `bg-barra`, subtítulo con MarcaMiSaldo, iniciales y botones en blanco
- [x] Menú inferior: Caja destacada al centro (dueño y empleado); `roleHome` con mapa fijo
- [x] `/negocio` en 3 secciones + reglas del asistente
- [x] Colores fijos (amber/emerald/red) → tokens `warn`/`success`/`success-fill`/`destructive`
- [x] Pruebas: p8 actualizada + nueva `src/test/p22.test.tsx` (253 pruebas en verde, build OK, revisión visual en claro y oscuro)

Pendiente fuera de alcance: publicar y verificar con sesiones reales (el backend de vista previa no responde `/api/auth/refrescar`).

## P32 — Bienvenida sin doble decodificación
- [x] `limpiarNombreNegocio` ya no decodifica: solo limpia controles/dirección, junta espacios, recorta y corta a 150
- [x] Pruebas p30 actualizadas: literales con `%`, ida y vuelta con `URLSearchParams`, botón QR con "Café 100% natural" y página con fragmento codificado (429 pruebas en verde, build OK)

## P43 · Compartir, QR desde Caja y login con teléfono
- [x] Compartir, botón de Caja, número grande, login con teléfono, prueba P20 más rápida, P43 (683 pruebas).

## Claude · Correcciones del comité al pre-registro por QR (2026-11-20, sin Lovable, opción C)
- [x] QR-A5: en Caja, Enter ya no aprueba una solicitud del QR; el botón dice "Aprobar a {nombre}" y pide confirmar que es la persona que está enfrente (`paso-buscar.tsx`).
- [x] QR-A8: el teléfono entre registro, login y "Olvidé mi PIN" viaja en `sessionStorage` (`src/lib/telefono-prellenado.ts`) y no en la URL; `/login` y `/recuperar` ya no leen `?telefono=`.
- [x] QR-A12: el encabezado del registro consulta `POST /api/registro/negocio` con el código en el cuerpo (antes `GET /api/registro/negocio/{codigo}`).
- [x] Pruebas: p36, p42, p43 y p44 actualizadas solo en lo que cambió; `claude-telefono-prellenado.test.ts` nueva.
- [x] H3 (comité, 2026-11-20): cerrar sesión da de baja las notificaciones de este navegador (servidor y `PushManager`) antes de `/auth/logout`; si falla, el cierre sigue (`src/lib/api/auth.ts`, `claude-logout-push.test.ts`).

## Claude · Beneficio de cumpleaños, primeras pantallas (2026-11-20, backend 0061)
- [x] Caja: franja "Cumpleaños de {nombre}" en la ficha con "Entregar beneficio de cumpleaños" (confirmación), "Ya recibió… (cajero)" y "Anular: no se entregó" solo para el dueño el mismo día (`components/caja/franja-cumpleanos.tsx`).
- [x] Promociones: sección "Beneficio de cumpleaños" (activar, qué le das, cuándo vale) en `/negocio/promociones` (`components/negocio/beneficio-cumpleanos.tsx`), sin ruta nueva.
- [x] API `src/lib/api/cumpleanos.ts`; prueba `claude-cumpleanos.test.tsx`.
- [ ] Pendiente: "Cambiar cumpleaños" en la ficha del cliente para el dueño, Excel conectado, notificación de cumpleaños.
- [x] Ficha del cliente (dueño, `/clientes`): "Cumpleaños: …" y "Cambiar cumpleaños" (día y mes, solo este negocio). El botón **solo aparece si el backend responde `cambio_disponible: true`**: hoy está apagado hasta que exista el aviso al cliente (`components/negocio/cumpleanos-cliente.tsx`).

## Claude · Errores de la Caja con explicación (2026-11-21, prueba de campo, opción C)
- [x] `avisarError` (`components/caja/caja-contexto.tsx`): si el mensaje no cabe en el título (más de 26 caracteres), el título queda "No se pudo completar" y el texto completo va en la descripción (antes se perdía). Se conservan las pistas de intentos y "Disponible".
- [x] `sin_configuracion` en Caja: título "Falta configurar" y "El dueño debe configurarlo en Negocio antes de usarlo en la Caja." (en la prueba, Nevería sin monedero configurado solo decía "No se pudo completar").
- [x] Prueba `claude-caja-errores.test.ts` (3 de 4 fallan con el código anterior).

## P46 · Tus PINes
- [x] Tarjeta "Tus PINes" en Inicio: consulta al tocar, PIN de acceso para ver canje, cambio del PIN de canje.
- [x] Secretos solo en memoria del componente; se borran a los 30 s, al ocultar la pestaña, al salir o cambiar de negocio.
- [x] Nombres de PIN de acceso/acumulación/canje unificados sin cambiar lógica ni campos de API.
- [x] Pruebas P46 y textos ajustados; axe sin fallas a 360/1280 px en claro y oscuro.
- [x] Claude (P46b, 2026-11-23): texto de `bienvenida.tsx` con "PIN de acceso (6 dígitos)" y "PIN de canje (4 dígitos)"; prueba `claude-nombres-pin.test.ts` (ningún texto de `src/` vuelve a decir "código de canje/acumulación").

## P47 · Promociones en Inicio, aviso de cumpleaños e "Incluirlos otra vez" (Claude, 2026-11-23)
- [x] Tarjeta "Promociones" en Inicio (`src/components/cliente/promociones-vigentes.tsx`): solo las del negocio actual, "Válida hasta el {d de mes}" sin convertir zona horaria, 3 visibles y "Ver todas (n)", enlace solo a rutas internas, texto plano; si la API falla o no hay, no se muestra.
- [x] Promociones del dueño: "Visible para tus clientes hasta" (hoy + 7, entre hoy y hoy + 60), `vigencia_invalida` en el campo, "Visible hasta el …" y "Vencida" en el historial.
- [x] 0070: con 0 dispositivos se puede publicar ("la verán en su Inicio"); sin `sin_destinatarios` en `errors.ts`.
- [x] "Beneficio de cumpleaños" en "¿De qué te avisamos?" (apagado por omisión, lo dice el servidor).
- [x] Excel de cumpleañeros: casilla "Incluir a los que ya salieron en otro Excel este año" (`incluir_exportados` en conteo y descarga) y aviso de omitidos.
- [x] Pruebas `p47.test.tsx` y `p47-pantallas.test.tsx`.

## Usabilidad U-11 y U-12 (Claude, aprobadas por el propietario el 2026-11-23)
- [x] U-11: sin el buscador "Buscar establecimiento" en Inicio; con 2 o más negocios de cliente, botones con sus negocios (`NegociosCliente` en `mis-negocios.tsx`); si el cambio pide PIN o 2FA, abre "Mis negocios".
- [x] U-12: la pestaña "Mis códigos" ahora es "Premios" (misma ruta `/canjear`): saldo para usar, premios listos y promociones. "Canjear" en Inicio baja a "Tus PINes" (`#tus-pines`). Crear o cambiar los PIN quedó en Cuenta (`/ajustes#mis-pines`).

## Usabilidad U-01, U-04 y U-05 (Claude, aprobadas por el propietario el 2026-11-23)
- [x] Inicio del cliente: sin la pastilla con el nombre del negocio junto a "Hola de nuevo" (lo repetían los botones de U-11; el nombre sigue en la tarjeta de saldo y en la barra).
- [x] U-01: en la ficha de Caja (`paso-ficha.tsx`) los botones Acumular / Canjear / Reclamación van primero en el DOM (en celular quedan justo debajo del nombre); luego cumpleaños, saldo en franja compacta y premios; tarjetas y correo al final. En computadora se ve igual que antes con `lg:order-*`.
- [x] U-04: franja "Para atender hoy" arriba del Panel, solo si hay algo (reclamaciones, solicitudes de alta y solicitudes por confirmar), en ámbar y con enlace a cada lista; se quitan las tarjetas "Reclamaciones pendientes" y "Solicitudes de alta" de las métricas.
- [x] U-05: globito con el número de pendientes (reclamaciones + solicitudes + PIN POS sin definir) en la pestaña Negocio, en la barra de abajo y en la lateral; solo para el dueño (`useConteosNegocio(activo)` con `staleTime` de 30 s).
- [x] Prueba `claude-u01-u04-u05.test.tsx`.

## Revisión en el celular del 2026-11-24 (Claude, aprobada por el propietario)
- [x] Tus PINes: si el servidor responde `sin_copia` o `sin_codigo`, un aviso explica por qué no se puede mostrar (el PIN viejo sigue sirviendo en caja) y ofrece "Crear PIN de canje nuevo"; ya no se cierra en silencio.
- [x] Cuenta → Notificaciones: "¿De qué te avisamos?" (incluido "Beneficio de cumpleaños") se ve aunque las notificaciones estén apagadas en ese celular; las preferencias son de la persona, no del dispositivo.
- [x] Reportes: "2. Descargar Excel" siempre visible, desactivado hasta que "1. Contar" dé 1 o más, con la explicación del paso; "Contar" con contorno de marca (ya no parece desactivado); descripción de la sección explica el Excel con botón de WhatsApp.
- [x] `CampoTexto`: 4 líneas, se puede estirar y al tocarlo se centra para que la barra de abajo no lo tape en celular.
- [x] Pruebas `claude-revision-celular.test.tsx`; p16, p35, p46 y p47-pantallas al día.
- [x] Segunda revisión (2026-11-24, noche): "1. Contar" con relleno azul de marca (`primario`) y "2. Descargar Excel" con relleno de acción; "Contar" se habilita solo cuando el dueño elige o mueve una fecha, con la explicación del paso.
- [x] Salto de scroll en Reportes: lo causaba el `scrollIntoView` con retraso que se añadió a `CampoTexto` (peleaba con el desplazamiento que hace el navegador al abrir el teclado). Quitado; el campo conserva 4 líneas, `scroll-mb-28` para la barra de abajo y ya no se puede estirar (`resize-none`).
- [x] Tercera revisión (2026-11-24, noche): "1. Contar" habilitado desde que entras con las fechas predeterminadas; solo se desactiva con una fecha vacía o un rango inválido.
- [x] Salto de scroll al deslizar en Reportes: con una fecha o el mensaje enfocados, el cambio de alto de la ventana al ocultarse/aparecer la barra del navegador regresaba la página a ese campo (207 y 539 px medidos). Nuevo gancho `useSoltarFocoAlDeslizar` (`src/lib/use-soltar-foco-al-deslizar.ts`): al empezar a deslizar fuera del campo enfocado se le quita el foco. Sin scroll anidado, alturas fijas, snap ni sticky propios de la vista.

## Usabilidad U-02, U-06, U-07 y U-08 (Claude, aprobadas por el propietario el 2026-11-23)
- [x] U-02: botón "Abrir en la Caja" en la ficha de Clientes; el teléfono viaja por sessionStorage (`src/lib/caja-abrir.ts`, no por la URL) y la Caja abre la ficha de ese cliente una sola vez.
- [x] U-06: "Enviar promoción" en el Panel junto a "Mostrar QR"; "Imprimir cartel" pasó a Negocio → Configuración ("Cartel para imprimir").
- [x] U-07: "Ventas de hoy" (o ventas con saldo / con sellos) y "Clientes atendidos" del Panel abren Movimientos, que ya filtra a hoy.
- [x] U-08: Negocio en "Del día" (Reclamaciones, Solicitudes, Promociones, Movimientos), "Configuración" (Empleados, PIN POS, Horarios, Monedero, Datos y marca, Recomienda y gana, Configuración inicial, Cartel) y "Administración" (Membresía, Reportes).
- [x] Pruebas en p16, p22, p29, p38 y `claude-u01-u04-u05.test.tsx`.

## Usabilidad U-09 y U-03 (Claude, aprobadas por el propietario el 2026-11-23)
- [x] U-09: el Panel ya no muestra "Clientes en total" ni "Clientes archivados" (pasan al encabezado de Clientes: "N activos en total · M archivados", del dashboard); "Sellos entregados" solo si el negocio tiene tarjetas de sellos (`tarjetas` no es null). Prueba: `claude-u09.test.tsx`, p16 y p44 ajustadas.
- [x] U-03: "Atendidos hace poco" debajo del teclado de la Caja (`src/components/caja/atendidos-recientes.tsx`): los últimos 5 clientes con acumulación o canje de la jornada, uno por teléfono; el empleado ve los suyos (`/api/historial/mi-jornada`) y el dueño los del negocio (`/api/historial/consulta`, hoy). Muestra nombre, "Termina en" con los últimos 4 dígitos y la hora; un toque busca al cliente. Sin cambios de backend. Prueba: `claude-u03.test.tsx`.

## QR-D3: pantalla de Staff para solicitudes de registro por QR (Claude, orden aprobado por el propietario para el 2026-11-25)
- [x] Pestaña "Registros QR" en /staff (`src/components/staff/solicitudes-qr.tsx`, API de staff.md §8e, migración 0072): negocios con pendientes (N / 200, ámbar arriba del 80 %), y por negocio las llegadas por hora (24 h) y la lista (teléfono completo, correo enmascarado, con "Cargar más"). Solo admin, con motivo y 2FA reciente: "Borrar seleccionadas", "Borrar todas" y "Borrar desde aquí" (por hora, `creadas_desde`). Soporte solo revisa. Prueba: `claude-staff-solicitudes-qr.test.tsx`.

## Notificaciones ligadas a la sesión (Claude, 0076, aprobado por el propietario el 2026-11-27)
- [x] `sincronizarPush()` en `src/lib/push-dispositivo.ts`: después de iniciar sesión, elegir negocio, validar 2FA, recuperar el PIN, activar la cuenta o terminar el enrolamiento de 2FA, si el navegador ya tenía notificaciones activas llama `POST /api/push/suscripciones/sincronizar` (cliente.md §9.6) para ligarlas a la sesión nueva. Si el servidor responde `sincronizada: false` (de otra persona en un celular compartido, revocada o inexistente), se da de baja en el navegador para que "Notificaciones activadas" no mienta. En silencio: si falla, no rompe la entrada. Prueba: `claude-push-sesion.test.ts`.

## PIN de canje con candados (Claude, backend 0078, comité C-01 y decisión D-1 del propietario, 2026-11-28)
- [x] Tus PINes: el servidor ya no entrega el PIN de canje en dos estados nuevos. `en_espera` (recuperó con un solo canal o cambió su PIN de acceso hace menos de 24 h): texto con la fecha y hora de `disponible_desde` y aviso de que el PIN sigue sirviendo en caja. `bloqueado`: se usan los textos de bloqueo y cambio obligatorio que ya existían, y la hora del bloqueo solo sale con ese estado (antes podía salir un bloqueo vencido). Tipo `PinCanjeConsultado` con `disponible_desde`. Prueba `claude-pin-canje-candados.test.tsx`.

## Hallazgos bajos del comité en el frontend (Claude, ronda del 2026-11-27; orden aprobado por el propietario el 2026-11-28)
- [x] C-07: textos rotos del reemplazo masivo del P46: "PIN de acceso actualizado" (antes "…actual (6 dígitos)izado"), "Guardar PIN de acceso nuevo" en Cuenta y en Recuperar, y "Recupera el acceso a tu cuenta".
- [x] C-15: "Abrir en la Caja" vence a los 5 minutos (`src/lib/caja-abrir.ts` guarda `{ telefono, hasta }`); un valor viejo o dañado se descarta.
- [x] C-17: cerrar sesión no espera más de 4 s la baja de las notificaciones (`LIMITE_BAJA_PUSH_MS` en `src/lib/api/auth.ts`).
- [x] D-7 (backend 0079): `PromocionVigente` ya no trae `enviada_en`.
- [x] Pruebas: `claude-comite-bajos.test.tsx`, `claude-logout-push.test.ts` (+1), p29 y p47 ajustadas.

## Paquete 4 del comité y decisiones D-2…D-8 (Claude, backend 0080; decisiones del propietario del 2026-11-28)
- [x] D-4: cambiar un correo confirmado pide también el código que llega al correo actual (`requiere_codigo_actual`): Cuenta → Mis datos muestra "Código del correo nuevo" y "Código de tu correo actual".
- [x] D-8: con 2FA activo, anular una entrega de cumpleaños (Caja) y guardar el beneficio (Negocio → Promociones) piden el código de la app: si el backend responde 403 `totp_requerido`, aparece el campo y se reintenta (`pideCodigoTotp` en `src/lib/api/cumpleanos.ts`).
- [x] C-16: Staff → Registros QR con "Ver más (N de total)".
- [x] Texto de los avisos de seguridad sin el "(6 dígitos)" anidado del P46.
- [x] Pruebas: `claude-paquete4-correo.test.tsx`, `claude-paquete4-cumpleanos.test.tsx`, `claude-paquete4-staff.test.tsx`.

## QR-D2: varias solicitudes del QR con el mismo celular (Claude, backend 0077; opción B + C aprobada por el propietario el 2026-11-27)
- [x] Caja → Buscar (`src/components/caja/paso-buscar.tsx`): si la búsqueda trae `solicitudes_registro` (hasta 3, la más reciente primero), se muestran todas, cada una con nombre en grande, cumpleaños, correo enmascarado, hora de registro y vencimiento, y su botón "Aprobar a {nombre}" (con la hora si todas traen el mismo nombre). Con `nombres_distintos`, el aviso "Se registraron nombres distintos con este número: confirma con una identificación". "Rechazar todos" pide confirmar y borra todas con una sola llamada. Con una sola solicitud, la tarjeta es la de siempre; sin `solicitudes_registro`, se usa `solicitud_registro` (`solicitudesDe` en `src/lib/api/caja.ts`). Enter sigue sin aprobar (QR-A5).
- [x] Prueba: p42 (+4).

## Invitaciones de Staff en admin. (Claude, panel de Staff aislado del backend; aprobado por el propietario el 2026-12-03)
- [x] `src/components/guarda-sitio.tsx`: `/invitacion` ya no se oculta en `admin.` (antes P33 la mostraba como 404). Con `STAFF_SOLO_ADMIN=si`, los enlaces de invitación de Staff llegan a `admin.<dominio>/invitacion` y el login de Staff solo funciona ahí; las invitaciones de dueños y empleados siguen en el sitio público.
- [x] Prueba: p33 (+1, "admin muestra /invitacion").

## R-3: menos código en cada visita (Claude; aprobado por el propietario el 2026-12-03, `docs/informes/rendimiento-carga-2026-12-03.md` del backend)
- [x] La raíz y la definición de las rutas (lo que se carga en cada visita, también en `/login`) ya no importan el menú completo, el selector de negocios, los diálogos de Radix, el asistente, el enrolamiento de TOTP ni push. Módulos ligeros nuevos: `src/lib/rol-inicio.ts` (`roleHome`), `src/lib/busqueda-asistente.ts` (`validarBusquedaAsistente`, para `validateSearch`), `src/lib/etiqueta-contexto.ts` (`etiquetaContexto`, `ROL_TEXTO`) y `src/lib/push-perezoso.ts` (mismas `sincronizarPush`/`desactivarPush`, con `import()`). Los módulos originales los reexportan: nada cambia para quien los importe desde ahí.
- [x] Diálogos que se cargan la primera vez que hacen falta (`React.lazy`): el de TOTP (`src/components/totp-dialogo.tsx`), el de CambioPorAviso (`src/components/cambio-por-aviso-dialogo.tsx`) y el enrolamiento de TOTP dentro de ContinuarSesion.
- [x] Regla para cambios futuros: lo que importen `__root.tsx`, sus proveedores y las opciones de las rutas (`validateSearch`, `head`…) se carga en cada visita; ahí solo van módulos ligeros. La prueba `claude-r3-carga.test.tsx` lo vigila.
- [x] Prueba: `claude-r3-carga.test.tsx`.

## Fecha del primer cargo de la membresía (Claude; aprobado por el propietario el 2026-12-04)
- [x] `src/routes/membresia.domiciliado.tsx`: "El primer cargo… será el…" se decide con la fecha local del dispositivo (`src/lib/fecha-local.ts`, `hoyLocal`), no con la UTC. Antes, entre las 18:00 y la medianoche (hora de México) del día anterior al cargo decía "Ya cobramos tu primer mes".
- [x] Regla: para "hoy" en pantalla, `hoyLocal()` (o `hoyLocal(zona)`); nunca `toISOString().slice(0, 10)`.
- [x] Pruebas: p21 (+2; la de las 7 PM falla sin el cambio) y p21 fija el reloj completo (`vi.useFakeTimers({ toFake: ["Date"] })`), no solo `Date.now`.

## Pruebas estables con la máquina cargada (Claude, 2026-12-05)
- [x] p46: tras el `PUT` del PIN de canje, espera con `waitFor` a que se cierre el diálogo (el cierre llega cuando resuelve la promesa; con reloj falso o carga fallaba a veces).
- [x] claude-u03: espera el título "Atendidos hace poco" por texto y busca los botones solo dentro de la sección; `findByRole` recorre toda la Caja (teclado incluido) en cada intento y con 2 CPU ocupadas no alcanzaba el límite.
- [x] Regla para pruebas nuevas de pantallas grandes: `findByText` o `within(sección)` en lugar de `findByRole` sobre toda la pantalla.

## Pruebas de lógica con riesgo (Claude, 2026-12-05; sin cambios de pantalla)
- [x] 55 pruebas nuevas (suite 883/883): ajuste manual del dueño (llave de idempotencia: misma en reintento, nueva tras 4xx o con datos distintos), cliente HTTP (un solo refresco compartido, HTML = `respuesta_invalida`, `auth: false` no refresca, nombre del Excel), eliminar cuenta (422 vs 401), enlace de activación (`#t=` se borra del historial; formato inválido se descarta), calculadora del monedero (respuesta vieja descartada), mensajes de error, recuperación, vencimiento en la zona del negocio y foco al deslizar.
- [x] Las de la llave y la respuesta vieja se comprobaron rompiendo el código a propósito.
- [x] Caja (18 pruebas más, suite 901/901): `ejecutar` (Caja cerrada a media operación → PIN POS y se repite la MISMA operación; cerrar el diálogo cancela; fuera de horario; membresía vencida), envío del canje de saldo y de premio (antes sin prueba; llave en reintento; saldo insuficiente ajusta el monto) y compra no registrada (fechas en la zona del negocio a las 23:30).
- [x] Más pruebas (suite 918/918): Mis PINes (ver con PIN de acceso, cambio de acumulación/canje, secuencias, PIN incorrecto oculta todo), restablecer PIN e invitación desde el enlace de WhatsApp, y Mi jornada (totales, signo, hora del negocio, Cargar más). Cobertura de líneas 56 % → 62 %.
- [x] Tarjetas de sellos del dueño (5 pruebas; suite 923/923): límites iguales al DTO, meses × 30 días, el tipo no cambia al editar, límite del plan.

## Sesión y respuestas viejas (Claude, 2026-12-06; aprobado por el propietario el 2026-12-05)
- [x] `auth-provider`: la caché de datos se borra cuando la sesión termina por cualquier camino (401, baja), no solo con "Cerrar sesión" (Caja compartida: el siguiente usuario veía un momento datos del anterior).
- [x] Contador de turno en Movimientos, Clientes, Staff → Ajustar, Reclamaciones, Staff → Auditoría y Alertas: solo la consulta más reciente pinta (Ajustar ya no muestra datos del negocio anterior). Suite 929/929.

## Cobertura de Staff, Movimientos, Reclamaciones y Referidos (Claude, 2026-12-06; sin cambios de pantalla)
- [x] 143 pruebas nuevas (suite 1072/1072): Movimientos (filtros, validaciones, Excel con TOTP, límites de ajustes), Reclamaciones (aprobar/rechazar/cancelar, cantidad solo si cambió, `ya_resuelta`), Recomienda y gana (cuerpo, límites = DTO, lista), Staff (pantalla, detalle y pago de membresía, alta de negocio con idempotencia, plan, equipo, portafolios, acciones de la ficha). Validadas rompiendo el código a propósito.

## Ficha de Staff, montos con coma y contraste (Claude, 2026-12-06; aprobado por el propietario)
- [x] A: Staff → Personas, la ficha se monta de nuevo al cambiar de persona (`key`): la rectificación ARCO abierta de una persona ya no se manda como cambios de otra.
- [x] C: `aCentavos`: la coma separa miles ("1,500" = $1,500.00); con 1–2 dígitos después es decimal ("250,5" = $250.50); otra coma = inválido.
- [x] D: Solicitudes de alta, "El titular dijo que no es él" con `text-destructive` (antes rojo fijo, contraste bajo).
- [x] Más pruebas: Staff (Ajustar, Alertas, Auditoría), baja del cliente, empleados, solicitudes de alta; claude-caja-canje espera la confirmación (intermitente con carga).
- [x] Solicitudes por confirmar del titular (PIN, 401, "No soy yo") y cashback del dueño (porcentaje → factor, meses × 30), enlace de confirmar alta y "Olvidé mi PIN de acceso" (dos canales, PIN simple, tiempo vencido). Suite 1167/1167.

## Panel sin ventas en la semana (Claude, aprobado por el propietario el 2026-11-29; publicado el 2026-12-08, después de la respuesta del comité)
- [x] Panel → gráfica de la semana: si todos los días están en cero, debajo del título dice "Aún no hay ventas con saldo esta semana." (o "Aún no se entregan sellos esta semana." en la vista de sellos). Sale del barrido de accesibilidad del 2026-11-29 (`docs/informes/accesibilidad-2026-11-29.md` del backend). Prueba: `claude-u09.test.tsx` (+2).

## Correcciones del careo del comité (Claude, 2026-12-08; aprobadas por el propietario el 2026-12-07)
- [x] `aCentavos` rechaza más de 2 decimales ("1.999" ya no se redondea a $2.00 sin avisar; el botón queda desactivado). Prueba: `claude-montos-coma`.
- [x] B-14 en las 2 pantallas con dinero: Staff → detalle del negocio (registrar pago) y detalle de una reclamación (aprobar) descartan la respuesta del detalle anterior que llega tarde, también su error. Prueba: `claude-b14-dinero-carrera` (3; fallan sin el cambio).
- [x] p15 estable: esperas de 5 s (solo la prueba).
- [x] Pruebas de acumular sellos en la Caja (`claude-caja-sellos`, 7; hueco de cobertura de `paso-operacion`): cantidad vs. monto en el cuerpo, llave de idempotencia, PIN de acumulación, comprobante con premio y módulo en retiro (recarga la configuración). Validadas rompiendo el código. Cobertura del frontend (1367 pruebas, antes de estas 7): líneas 90.5 %, ramas 81.5 %.
- [x] Pruebas de Promociones con el teclado físico (p25, +3): dígitos, Borrar, Enter solo con 6 dígitos y una sola vez, destino elegido, Cancelar limpia el código y el texto sin dispositivos. Validada rompiendo el código.
- [x] Pruebas del historial del cliente (`claude-historial-cliente`, 13): textos de acumulación, canje, ajuste y referido; filtro (la respuesta vieja no pinta), "Cargar más" con cursor y error. Validadas rompiendo el código.

## Careo del anexo del 09-dic (Claude, 2026-12-10; P2–P5 aprobadas por el propietario el 2026-12-09)
- [x] P2: la coma de miles ya no se borra en la calculadora del monedero, la tarjeta por monto, la compra mínima y el premio de referidos (Gemini Y-01).
- [x] P3: al registrar un pago de membresía, si el backend contesta `repetida` Staff ve "Este pago ya estaba registrado; no se aplicó otra vez"; texto propio para `idempotency_conflicto` (Claude Y-01).
- [x] P4: `avisoMonto` sugiere la coma solo cuando el número parece de miles y con el número escrito ("Si son miles, usa coma: 1,500.00"); si no, "Máximo 2 decimales, por ejemplo 250.50"; tope "Máximo $1,000,000,000" (`aCentavos` lo rechaza, igual que el backend); `AvisoMonto` deja la región viva siempre montada (Claude Y-07, Y-10, Y-11).
- [x] P5: la calculadora comprueba con reloj falso que un monto inválido no consulta (Claude Y-09).
- Pruebas: 26 que fallaban antes (24 de P2/P4/P5 y 2 de P3).

## Dependencia de build: Vite 8.1.7 (Claude, 2026-12-16; aprobado por el propietario)
- [x] `vite` 8.1.6 → 8.1.7 en `package.json` y `bun.lock` (solo cambia esa entrada; el override `rolldown` 1.2.1 sigue igual): GHSA-p4f5-76q4-ffq7 (crítica, RCE del servidor de **desarrollo** expuesto en red; no llega al navegador). Excepción a la regla 2 aprobada por el propietario para este cambio. Sin cambios de pantalla.

## Contraste del aviso de membresía, O-1 (Claude, 2026-12-17; aprobado por el propietario)
- [x] `--warn` en tema claro de `oklch(0.586 0.176 33)` a `oklch(0.57 0.176 33)`: el aviso "Tu membresía venció…" / "Caja bloqueada…" del panel (`bg-warn` + `text-warn-foreground`) pasa de 4.43:1 a 4.72:1 (mínimo 4.5:1; lo marcó axe el 2026-12-16). Mismo croma y matiz; tema oscuro sin cambios. Prueba: `claude-o1-contraste` (calcula el contraste desde `styles.css`; fallaba antes).

## Sesión que no se pierde por un error transitorio, P-9 (Claude, 2026-12-17; aprobado por el propietario)
- [x] `refrescar()`: solo un 401 termina la sesión. Con 503 `servicio_saturado` reintenta como `api()` (hasta 2 veces, `Retry-After` ≤ 5 s); con 429 (límite de renovaciones por IP, que comparte todo un Wi-Fi), 500 o una respuesta que no es JSON: si hay sesión en memoria la conserva y devuelve el error; al cargar la página muestra la pantalla de reintento ("Sin conexión") en vez de mandar a `/login`. El backend ya no borra la cookie con esos errores. Hallado en el barrido de axe a 768 px (429 de `/api/auth/refrescar` → `/login`). Pruebas: `claude-cliente-api` (+3 que fallaban antes; la de "500 devuelve null" cambia a propósito).

## Tope de la limpieza de solicitudes QR, O-2 (Claude, 2026-12-17; aprobado por el propietario)
- [x] Staff → Solicitudes QR: con más de 200 marcadas, "Borrar seleccionadas" se desactiva y avisa "Máximo 200 a la vez. Desmarca algunas o usa «Borrar todas»." (`MAX_IDS_LIMPIEZA` en `lib/api/staff.ts`, igual al backend). Antes, con ~230, el backend respondía 413 en inglés. Prueba: `claude-staff-solicitudes-qr` (+2).

## Pantalla de error con salida, O-4 (Claude, 2026-12-19; aprobado por el propietario)
- [x] "Esta página no cargó" (`errorComponent` de la raíz) se pinta en lugar de `RootComponent`, fuera de `AuthProvider`: "Ir al inicio" se quedaba deshabilitado como "Cargando…" para siempre e "Intentar de nuevo" no volvía a pedir un fragmento cuyo `import()` falló tras una publicación. Ahora "Intentar de nuevo" recarga la página e "Ir al inicio" es un enlace normal a `/` (cada rol llega a su inicio; sin sesión, al login). Prueba: `claude-o4-error-raiz` (2, fallaban antes).

## Foco dentro de los diálogos sin "Cancelar", O-5 (Claude, 2026-12-19; aprobado por el propietario)
- [x] `AlertDialogContent` de Radix enfoca su `AlertDialogCancel`; sin ese botón no enfocaba nada y el teclado recorría lo de detrás. `lib/enfocar-dialogo.ts` (`onOpenAutoFocus`) lleva el foco al diálogo en el aviso de privacidad pendiente y los 2 diálogos de "Tus PIN". Prueba: `claude-o5-foco-dialogos` (2, fallaban antes).

## Correo largo en Cuenta, O-3 (Claude, 2026-12-19; aprobado por el propietario)
- [x] El correo de "Mis datos" tenía `truncate` sin `min-w-0` dentro de un `flex`: un correo de ~26+ caracteres sacaba la pantalla de 320–360 px. Ahora `min-w-0 break-all text-right` (se parte en dos renglones). Prueba: `claude-cuenta-secciones` (+1, fallaba antes).

## Celular pegado con lada, O-7 (Claude, 2026-12-19; aprobado por el propietario)
- [x] WhatsApp y el autocompletado traen el celular como "+52 33 1234 5678" (o "+52 1 33…"). Login, registro y activar decían "Escribe los 10 dígitos"; recuperar PIN, alta de empleado, el filtro de Movimientos y en Staff alta de negocio y de miembro lo cortaban a los primeros 10 ("5233123456", que el backend rechaza con "Revisa los datos del formulario"). `lib/telefono-pegado.ts` (`celularTecleado`) quita la lada del país (la de Staff si es otra) en esos 8 campos; lo tecleado no cambia. La caja usa su teclado y no se tocó. Pruebas: `claude-o7-telefono-pegado` (7) y `claude-recuperar-pantalla` (+1, fallaba antes).
