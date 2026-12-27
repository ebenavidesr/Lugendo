# Lugendo — Backlog

> Actualizado automáticamente. Edita las columnas de **Prioridad**, **Área** y **Autor** según necesites.
> - Prioridad: 🔴 Alta · 🟡 Media · 🟢 Baja
> - Autor: **Tú** = sugerencia tuya · **Yo** = propuesta mía

---

## 📋 En cola (pendientes de ejecutar)

| # | Tarea | Prioridad | Área | Autor |
|---|-------|-----------|------|-------|
| #184 | Consultar el viaje y sus documentos sin conexión (web): Lugendo se abre sin red, el viaje se guarda solo en el móvil y los documentos con un botón; solo consulta. Deja hecha la base de la tarjeta de Notion "Habilitar instalación como PWA" (allí quedan las notificaciones push) | 🔴 Alta | Viajeros | Tú |
| #183 | Actualizar un itinerario o viaje ya creado subiendo un documento nuevo (la agencia suele mandar uno más completo días antes de salir): la IA lo compara con lo que hay, se muestran los cambios y se aplican solo los marcados — **Implementada el 2026-12-26**; pendiente de validar por Quique con un documento real | 🔴 Alta | Itinerarios · Viajes | Tú |
| #182 | Rediseño visual de Lugendo (web) — **Fases 1 y 2 publicadas el 2026-12-26.** Fase 1: base común (colores, tipografía, componentes) y pantallas del viajero y de acceso, sin cambios de servidor; pendiente la revisión visual de Quique con datos reales. Fase 2: back office. Siguen: funciones que necesitan servidor y, después, apps iOS/Android | 🔴 Alta | General | Tú |
| #179 | Bugs funcionales de la auditoría UX/UI — 7 de 7 resueltos (selector vacío en Configuración, estado duplicado en detalle de viaje back office, bloque "Vuelos" duplicado, checkbox "Tipo de viaje", logos de agencia ya correctos, y el "estado duplicado" en `/traveler/trips/:id` — que no era un duplicado real — diferenciado con un icono a petición de Quique) — pendiente de verificación visual en producción (sin credenciales locales) | 🔴 Alta | General | Yo |
| #176 | Sistema de color/badges unificado — implementado: `EstadoBadge` único en Itinerarios/Hoteles/Viajes/Equipo/Agencias/Actividades, `--background` a Arena exacto, chip "Playa" corregido; **2026-09-10: `--card` revertido de Duna a blanco** (la guía UX reserva Duna para "tarjetas destacadas", no el token global de tarjeta — ver `TESTING.md`); pendiente decisión sobre colisión de color rol Viajero/estado Activo y verificación visual en producción | 🟡 Media | General | Yo |
| #177 | Navegación unificada del front del viajero + componente `StatCard` único — implementado: `TravelerHeader` compartido en las 5 páginas, "Salir" con texto separado, `StatCard` con variantes default/compact en Dashboard/perfil/detalle de viaje; pendiente de verificación visual en producción (sin credenciales locales) | 🟡 Media | Viajeros | Yo |
| #178 | Filtros de Itinerarios/Viajes/Equipo + Región como desplegable — implementado: `ItineraryTripFilterBar` (Nombre/Agencia/Región + Limpiar), filtro de Agencia en Equipo con relación histórica vía `trip_shares`; hallazgo colateral sin resolver: `GET /users` apenas muestra viajeros a roles no-admin (agencyId casi nunca poblado); pendiente verificación visual en producción | 🟡 Media | Itinerarios | Yo |
| #180 | Explorar viajes: sección "viajes a tus destinos deseados" (cruza países "Quiero visitar" del perfil con itinerarios publicados) | 🟢 Baja | Viajeros | Yo |
| #181 | Renombrar "foto compartida" a "viaje compartido" en backend — tabla `trip_photo_shares`, rutas (`/foto/:code`, `/trip-photos/:code`), hook `useUseTripPhotoAsTemplate`, variables internas y OpenAPI; el copy visible ya se corrigió el 2026-09-10 (ver `TESTING.md`), esto es el resto de la capa de datos/backend | 🟡 Media | Viajes · Viajeros | Yo |
| #2 | País desde lista y defaults del día | 🟢 Baja | Itinerarios | — |
| #4 | Aplicar lógica misma ciudad al crear hotel nuevo — en curso | 🔴 Alta | Hoteles | — |
| #5 | Asignación bulk de hoteles en todos los días del viaje — en curso | 🔴 Alta | Hoteles | — |
| #6 | Mostrar bandera o nombre del país junto a cada día del itinerario | 🟢 Baja | Itinerarios | Tú |
| #7 | Pre-rellenar país del hotel/actividad desde el día al vincular | 🟡 Media | Hoteles · Actividades | Tú |
| #10 | Notificar al viajero por email cuando se cancela su viaje | 🟡 Media | Viajeros | Yo |
| #11 | Ver y gestionar los viajes compartidos con otros (viajero) | 🟢 Baja | Viajeros | Yo |
| #12 | Ventana de deshacer tras eliminar (reversión de borrados accidentales) | 🟡 Media | General | Yo |
| #21 | Mostrar descripciones IA en fichas de hotel e itinerario | 🟡 Media | Hoteles · Itinerarios | Yo |
| #22 | Mostrar descripción del viaje en la vista Passport del viajero | 🟡 Media | Viajeros | Yo |
| #23 | Permitir regenerar descripción IA tras editar campos clave | 🟢 Baja | General | Yo |
| #29 | Ficha del viajero: países visitados y perfil — en QA desde 2026-07-08, nunca validada; **su "Países visitados" auto-derivada queda superada por la #139** (listas manuales) | 🟡 Media | Viajeros | — |
| #30 | Añadir dirección de actividad desde la página del catálogo | 🟢 Baja | Actividades | Tú |
| #31 | Edición inline de actividad al vincular (sin paso extra) | 🟢 Baja | Actividades | Yo |
| #36 | Badge de hora al editar actividad | 🟢 Baja | Actividades | Yo |
| #48 | Agencia puede subir documentos al viaje del viajero — en curso | 🟡 Media | Documentos | — |
| #49 | Permisos de compartir en tiempo real en la ficha del viaje — en curso | 🟡 Media | General | — |
| #50 | Staff puede subir documentos visibles al viajero — en curso | 🟡 Media | Documentos | — |
| #52 | Viajero distingue documentos de agencia vs. propios — en curso | 🟡 Media | Documentos · Viajeros | — |
| #54 | Agentes pueden renombrar documentos que subieron — en curso | 🟡 Media | Documentos · Roles | — |
| #55 | Ver y aceptar invitación de viaje compartido desde la app | 🔴 Alta | Viajeros | Yo |
| #56 | Mostrar quién compartió el viaje en el pasaporte del viajero | 🟢 Baja | Viajeros | Yo |
| #57 | Notificación al viajero cuando la agencia sube un documento — en curso | 🟡 Media | Viajeros | — |
| #58 | Agentes pueden renombrar documentos que subieron (dup. de #54, ver nota) — en curso | 🟡 Media | Documentos · Roles | — |
| #59 | Vista previa de documentos inline en el back office | 🟡 Media | Documentos | Yo |
| #60 | Reabrir PDF en la misma página donde se dejó | 🟢 Baja | Documentos | Yo |
| #61 | Ver y editar fotos del viaje (portada por día) — viajero | 🟢 Baja | Viajeros | Yo |
| #62 | Aplicar plantilla de itinerario a un viaje existente (bulk) | 🔴 Alta | Itinerarios | Yo |
| #63 | Filtrar documentos por origen (agencia vs. personal) — Passport | 🟢 Baja | Documentos · Viajeros | Yo |
| #64 | Badges de documentos de agencia + nombre del subidor (back office) | 🟢 Baja | Documentos | Yo |
| #68 | Agentes pueden eliminar documentos que subieron | 🟡 Media | Documentos · Roles | Yo |
| #73 | Tickets y recuerdos por día de viaje | 🟡 Media | Viajeros | Tú |
| #74 | Duplicar viaje | 🔴 Alta | Viajes | Yo |
| #76 | Semáforo de cancelación en lista de viajes (rojo/amarillo/verde) | 🔴 Alta | Viajes | Yo |
| #77 | Estado "En preparación" para viajes sin invitaciones enviadas | 🟡 Media | Viajes | Yo |
| #78 | Lista de espera al alcanzar la capacidad máxima del viaje | 🟡 Media | Viajes · Viajeros | Yo |
| #79 | Aprobación de viajes por Manager antes de activar | 🟡 Media | Viajes · Roles | Yo |
| #80 | Valoración post-viaje (NPS automático al finalizar) | 🟢 Baja | Viajeros | Yo |
| #81 | Campos avanzados del itinerario (dificultad, meses, precio, etiquetas, vídeo) | 🟡 Media | Itinerarios | Yo |
| #82 | Mapa de ruta por día en itinerario y viaje | 🟢 Baja | Itinerarios · Viajeros | Yo |
| #83 | Campos avanzados de hoteles (valoración interna, comisiones, atributos…) | 🟡 Media | Hoteles | Yo |
| #84 | Campos avanzados de actividades (precio, reserva requerida, idiomas, etiquetas) | 🟡 Media | Actividades | Yo |
| #85 | Perfil completo del viajero con onboarding progresivo | 🟡 Media | Viajeros | Yo |
| #87 | Configuración de agencia (identidad visual, plantillas, semáforo, aprobación) | 🟡 Media | Agencia | Yo |
| #88 | Notificaciones de recordatorio para el viajero (30 días, 7 días, día de salida) | 🟡 Media | Viajeros | Yo |
| #89 | Dashboard avanzado: GANTT de viajes, alertas y carga por agente | 🟡 Media | Agencia | Yo |
| #90 | Log de auditoría de acciones (quién creó, editó, eliminó) | 🟡 Media | Agencia · Roles | Yo |
| #91 | Rol Guía local (solo lectura en itinerario y viajeros del viaje) | 🟡 Media | Roles | Yo |
| #92 | Módulo de facturación Lugendo (fees de agencias y suscripciones) — incluye ahora el email de aviso de pago/licencia descartado de #145 | 🟢 Baja | Agencia | Yo |
| #93 | CRM básico: segmentos, score e insignias de viajero | 🟢 Baja | Viajeros · Agencia | Yo |
| #94 | Seguimiento de documentación por viajero en el back office | 🔴 Alta | Documentos | Yo |
| #95 | Check-in digital en destino (viajero confirma llegada, agente lo ve) | 🟡 Media | Viajeros | Yo |
| #96 | Presupuesto personal del viajero (gastos por día y categoría) | 🟢 Baja | Viajeros | Yo |
| #97 | Foro privado del viaje (chat entre viajeros y agente) | 🟡 Media | Viajeros | Yo |
| #100 | Empty states para tabs Documentos y Notas | 🟢 Baja | General | Yo |
| #102 | Notificar cambios de "Viaja Seguro" por email y push | 🟢 Baja | Viajeros | Yo |
| #103 | Elegir qué ítems sugeridos/de plantilla incluir al crear la checklist — en QA, pendiente de validar en producción | 🟡 Media | Viajeros | — |
| #104 | Notificar al viajero cuando la agencia añade una plantilla de checklist | 🟢 Baja | Viajeros | Yo |
| #105 | Ver progreso de checklist de cada viajero (vista agencia) | 🟡 Media | Agencia · Viajeros | Yo |
| #107 | TripHeader: cuenta regresiva y ciudades clickables — en curso | 🟡 Media | Viajes | — |
| #109 | Toggle vista resumen/detalle en itinerario — en curso | 🟢 Baja | Itinerarios | — |
| #111 | Perfil de viajero: días de viaje, próximos y completados | 🟡 Media | Viajeros | Yo |
| #113 | Bloquear borrado de tareas de agencia en checklist — en curso | 🟡 Media | Viajeros | Yo |
| #118 | Toggle Incluida/Por libre al crear itinerario — en curso | — | Itinerarios | — |
| #128 | Editar día completo (destino, origen y país por ciudad) en itinerarios y viajes — en curso, pendiente de validar en producción | 🟡 Media | Itinerarios · Viajes | Tú |
| #136 | Costes de viaje asignados por viajero (hoteles, actividades, transporte) — arquitectura pendiente | — | Itinerarios · Viajes · Viajeros | — |
| #137 | Catálogo de agencia: soportar más de un hotel por día en el itinerario | — | Hoteles · Itinerarios | — |
| #143 | Foto del día: placeholder compacto y subida inline | 🟡 Media | Viajeros | Yo |
| #144 | Alta de cuentas de desarrollador: App Store Connect y Google Play Console | 🟢 Baja | Infraestructura | Tú |
| #146 | App móvil iOS/Android con React Native/Expo (renumerado desde un #143 duplicado en Notion) | 🟢 Baja | Infraestructura | Tú |
| #148 | Equipaje y Notas individuales por viajero (no compartidos en viajes de grupo) — planificada 2026-07-29: la investigación confirmó que el modelo ya es por (viaje, viajero), alcance reducido a tests de aislamiento + verificación (sin migración de schema) | 🔴 Alta | Viajes · Viajeros | Tú |
| #153 | Verificar el dominio `lugendo.io` en Resend (SPF/DKIM en Cloudflare DNS) — paso manual pendiente desde tarea #145; sin él, proveedores estrictos (iCloud confirmado el 2026-07-29) filtran o descartan en silencio los emails transaccionales aunque Resend los marque como enviados sin error | 🟡 Media | Infraestructura | Yo |
| #154 | Backfill de `trip_shares` con `member_type=guest` + `permission=full` (datos previos a la tarea #141, ej. immahgg en los viajes de China y Escocia) — la insignia muestra "Edición completa" pero al ser `guest` sigue sin poder crear actividades por libre; detectado investigando por qué no podía editar actividades en Sri Lanka | 🟢 Baja | Viajes · Viajeros | Yo |
| — | Actividades enriquecidas con más datos (sin número en Notion) | 🔴 Alta | — | — |
| — | Al subir un itinerario por PDF, el texto desborda el marco donde debería quedar contenido — en curso (sin número en Notion) | 🟡 Media | — | — |
| — | Arreglar la funcionalidad de búsqueda por mapa (sin número en Notion) | 🟢 Baja | — | — |
| — | Añadir el punto de origen y de destino en los vuelos y la hora de llegada (sin número en Notion) | 🔴 Alta | — | — |
| — | Añadir nombre de usuario y agencia (sin número en Notion) | 🟡 Media | — | — |
| — | Botón eliminar viaje demasiado expuesto en la tarjeta (sin número en Notion) | — | — | — |
| — | Cuando borro un viaje existente, da un error pero no muestra mensaje de cuál es el problema (sin número en Notion) | 🟡 Media | — | — |
| — | Cuando se crea un viaje, los ítems del checklist aparecen marcados como completados y deberían aparecer pendientes (sin número en Notion) | 🔴 Alta | Viajes | — |
| — | En la selección de hoteles, no mostrar el listado hasta que se haga una búsqueda (sin número en Notion) | 🔴 Alta | — | — |
| — | En los vuelos, ver qué pasa si hay vuelos combinados — en curso (sin número en Notion) | 🟡 Media | — | — |
| — | Enlaces de reserva pre-rellenados (hoteles y actividades) (sin número en Notion) | 🟡 Media | — | — |
| — | Gestión de permisos lectura/edición de viajeros — en curso (sin número en Notion) | 🔴 Alta | — | — |
| — | Las regiones tienen que ser un dropdown (sin número en Notion) | 🟡 Media | — | — |
| — | Los segmentos no se asignan al CRM de hoteles sino como campo en la ficha de itinerario de agencia — en curso (sin número en Notion) | 🔴 Alta | — | — |
| — | Mejorar la ingesta de hoteles y actividades al leer una guía (sin número en Notion) | 🟡 Media | — | — |
| — | Mejoras a la tarea #29 (sin número en Notion) | 🟡 Media | Viajeros | — |
| — | Mejoras en las Notas (II) (sin número en Notion) | 🟢 Baja | Viajes | — |
| — | Mejoras viajeros (sin número en Notion) | 🟡 Media | Viajeros | — |
| — | No funcionan los dashboards de conteo de viajes, itinerarios y viajeros (sin número en Notion) | 🟡 Media | — | — |
| — | Permitir registro usando Apple, Gmail, etc. (sin número en Notion) | 🟢 Baja | — | — |
| — | Poder editar el día de una actividad (sin número en Notion) | 🔴 Alta | Actividades | — |
| — | Revisar los T&C (sin número en Notion) | 🟡 Media | — | — |
| — | Seleccionar días para un hotel (sin número en Notion) | 🟡 Media | — | — |
| — | Sistema de notificaciones y recordatorios (sin número en Notion) | 🟡 Media | — | — |
| — | Travel Brief — resumen exportable del viaje (sin número en Notion) | 🟢 Baja | — | — |
| — | Vista de mapa del itinerario (sin número en Notion) | 🔴 Alta | — | — |
| — | Visualizador de viaje completado — en curso (sin número en Notion) | 🔴 Alta | — | — |
| — | Widget de clima en tiempo real por día de itinerario (sin número en Notion) | 🔴 Alta | — | — |
| — | Reconciliar la numeración de tareas entre `BACKLOG.md` y el board de Notion: quedó hecho un backfill completo el 2026-07-27 (106 tarjetas activas de Notion volcadas aquí), pero sigue pendiente: (1) confirmar con Quique si #29 debe pasar a Completed/Cancelled ya que #139 reemplaza su lista auto-derivada de países, (2) el #127 de este archivo históricamente apuntaba a la tarea de "cuenta OpenAI", que en Notion es en realidad **#130** (ya Completed) — no #127 (que en Notion es "Botón expandir/colapsar días", también Completed, no aparece ya en esta tabla, (3) los ~20 ítems "sin número en Notion" no tienen tarjeta formal y deberían numerarse si se van a trabajar, (4) la sección "Completadas" de abajo NO se auditó contra Notion en este pase — es posible que tenga huecos o desfases similares | 🟡 Media | General | Yo |

---

## ✅ Completadas

> Prioridad: solo se muestra cuando quedó registrada mientras la tarea estaba "En cola". Las que nunca tuvieron prioridad asignada quedan en blanco.

| # | Tarea | Prioridad | Área |
|---|-------|-----------|------|
| #142 | Unificar el alta de viaje de agencia/admin con el wizard de creación de viaje del viajero — extraídas las piezas duplicadas (Stepper, subida/parseo de PDF, asignación día-a-día de hotel/actividad) a `components/trip-itinerary-wizard/`; el wizard de agencia se redujo además de 7 a 4 pasos (Origen, Programa, Datos del viaje, Crear), igual que el del viajero — se quitó el paso de Vuelos (se añaden después desde la ficha del viaje, como ya hacía el viajero) y se fusionaron Fechas+Nombre e Itinerario+Invitaciones+resumen | 🟡 Media | Itinerarios · Viajes · Viajeros |
| #126 | Sistema de aprobación manual de nuevos registros (registro restringido a beta) | 🔴 Alta | Registro |
| #150 | Etiqueta "Incluída" en actividades del viaje | 🟡 Media | Itinerarios · Viajes · Viajeros |
| #151 | Mensaje de error de registro más específico — email duplicado y fallos de validación ahora muestran el motivo real devuelto por el backend, en vez del genérico "No se pudo crear la cuenta" | 🟢 Baja | Registro |
| #152 | Pantalla de aprobación de registros pendientes en el admin (fallback a los enlaces de email) + fix del 404 en el enlace del email (Cloudflare Worker no proxyaba `/api/*`, servía el fallback SPA) | 🔴 Alta | Registro |
| #145 | Sistema de emails transaccionales (Resend): verificación, notificaciones, invitaciones y alertas (6 de 7 tipos — aviso de pago movido a #92) | 🔴 Alta | Infraestructura |
| #1 | Hotel multi-día: sugerir misma ciudad al asignar | | Hoteles |
| #2 | País desde lista y defaults del día | | Itinerarios |
| #3 | Hotel: buscar antes de listar en el panel de día | | Hoteles |
| #4 | Aplicar lógica misma ciudad al crear hotel nuevo | | Hoteles |
| #5 | Asignación bulk de hoteles en todos los días del viaje | | Hoteles |
| #8 | Borrar viajes e itinerarios con flujo de cancelación | | General |
| #9 | Columnas de creador y viajeros en tabla de viajes | | General |
| #15 | Descripción del destino desde internet | | General |
| #16 | Copiar actividades al crear viaje desde itinerario | | Actividades |
| #19 | Rediseño UI: Vista Detalle de Viaje (viajero) | | Viajeros |
| #28 | Ficha y edición de actividades en viajes | | Actividades |
| #32 | Campos de actividad y actividades libres del viajero | | Actividades · Viajeros |
| #34 | Orden correcto de actividades cuando falta startTime | | Actividades |
| #37 | Edición inline de viajes e itinerarios (todos los roles) | | General |
| #38 | Pestañas de la ficha del viaje (Viajeros, Documentos, Notas) | | General |
| #39 | Migraciones versionadas de base de datos | | Infraestructura |
| #40 | Schema changes seguros para producción | | Infraestructura |
| #41 | Validación de datos antes de guardar en BD | | Infraestructura |
| #42 | Smoke-test del servidor tras desplegar | | Infraestructura |
| #47 | Viajeros pueden descargar sus documentos | | Documentos · Viajeros |
| #48 | Agencia puede subir documentos al viaje del viajero | | Documentos |
| #49 | Permisos de compartir en tiempo real en la ficha del viaje | | General |
| #50 | Staff puede subir documentos visibles al viajero | | Documentos |
| #51 | Vista previa de documentos inline | | Documentos |
| #52 | Viajero distingue documentos de agencia vs. propios | | Documentos · Viajeros |
| #53 | Viajeros descargan documentos de agencia sin paso extra | | Documentos · Viajeros |
| #54 | Agentes pueden renombrar documentos que subieron | | Documentos · Roles |
| #57 | Notificación al viajero cuando la agencia sube un documento | | Viajeros |
| #58 | Agentes pueden renombrar documentos que subieron | | Documentos · Roles |
| #71 | Fecha junto al número de día del viaje | | General |
| #72 | Detalles del hotel: dirección, teléfono y web | | Hoteles |
| #75 | Datos de vuelo en el viaje (aerolínea, aeropuerto, horario, código) | 🔴 Alta | Viajes |
| #29 | Ficha del viajero: países visitados y perfil | 🟡 Media | Viajeros |
| #99 | Checklist de viaje (Passport) + plantillas de agencia | | Viajeros · Agencia |
| #106 | Fila de KPIs en Pasaporte del viajero | | Viajeros |
| #103 | Elegir qué ítems sugeridos/de plantilla incluir al crear la checklist | 🟡 Media | Viajeros |
| #109 | Toggle vista resumen/detalle en itinerario | 🟢 Baja | Itinerarios |
| #107 | TripHeader: cuenta regresiva y ciudades clickables | 🟡 Media | Viajes |
| #110 | Wizard de viaje: de 7 pasos a 4 | 🟡 Media | Viajes |
| #98 | Lista de equipaje inteligente sugerida por destino y actividades | 🟢 Baja | Viajeros |
| #101 | Pestaña "Viaja Seguro" con recomendaciones oficiales | 🟡 Media | Viajeros |
| #113 | Bloquear borrado de tareas de agencia en checklist | 🟡 Media | Viajeros |
| #112 | Fix checklist de viaje: estado "completada" por defecto y persistencia del toggle | 🔴 Alta | Viajeros |
| #115 | Noche en transporte (toggle en panel de hotel) | 🟡 Media | Itinerarios · Viajes |
| #118 | Toggle Incluida/Por libre al crear itinerario | | Itinerarios |
| #116 | Verificar el toggle de noche en transporte con una cuenta de viajero real | 🟢 Baja | Viajeros |
| #20 | Mejorar extracción de vuelos, hoteles y actividades del PDF | 🔴 Alta | General |
| #119 | Noche en transporte en los wizards de creación (itinerario, viaje y viajero) | | Itinerarios · Viajes · Viajeros |
| #120 | Noche en transporte al editar viajes e itinerarios ya creados (formulario Editar día + vista del viajero) | | Viajes · Viajeros |
| #138 | Lector de itinerarios: soportar Excel (.xlsx) con datos repartidos en varias pestañas | 🟡 Media | Itinerarios · IA |
| #134 | Wizard de itinerario (PDF): buscar-o-crear automáticamente el hotel/actividad detectado por IA y pre-rellenar el día | 🟡 Media | Itinerarios · IA |
| #127 (Notion) | Botón "Expandir/Colapsar todos" en el acordeón de días — aplicado a detalle de viaje, detalle de itinerario y pasaporte del viajero | 🟡 Media | Itinerarios · Viajes · Viajeros |
| #140 | Reclasificar vista de viajes del viajero: Programados / Realizados / Compartidos (fix 2026-07-30: bug de clasificación pisada por "compartido" corregido) | 🟡 Media | Viajes · Viajeros |
| #141 | Compartir viaje: permisos vista/edición entre viajeros (ya existía) y "foto" de inspiración para contactos externos ("Invitada") — mejora 2026-07-30: elegir Miembro (edición, Programado/Realizado) vs Invitado (solo vista, Compartido) al compartir, reclasificable después | 🟡 Media | Viajes · Viajeros |
| #135 | Borrar itinerario (solo si no tiene viajes vinculados) y marcar como inactivo (si tiene viajes vinculados) | 🟡 Media | Itinerarios |
| #147 | Arreglar entorno de desarrollo local: binario nativo de Vite/Rollup, carga automática de `.env`, proxy de `/api` en el dev server — confirmado también en otra máquina | 🟡 Media | Infraestructura |
| #171 | Unificar vista de itinerario (back office) con el patrón de #159 — extraído `day-list-panel.tsx` (`DayListPanel`, prop `mode: "trip" | "itinerary"`), única implementación de la tarjeta de días para `trip-detail.tsx` e `itinerary-detail.tsx`; unificó también edición de día (inline en vez de modal) y alta de día. El front del viajero (`trip-day-card.tsx`) queda sin tocar, sigue siendo una implementación aparte — no unificado con el back office. Verificación visual en navegador pendiente (sin credenciales de rol agencia/admin funcionales en local) | 🟡 Media | Itinerarios · Viajes |
| #172 | Botón de estadísticas en la ficha de itinerario (KPIs + listado de viajes vinculados) — ingresos: fee de plataforma (10€/viajero) para admin, viajeros × precio "desde" del itinerario para manager/agent/advisor, hasta que exista facturación real (#92) | 🟡 Media | Itinerarios |
| #174 | Sección de estadísticas de itinerarios en el dashboard (ranking + totales agregados, incl. itinerarios activos) — reutiliza el cálculo de #172, sin duplicar lógica | 🟡 Media | Itinerarios |

---

## 🚫 Descartadas

| # | Tarea |
|---|-------|
| #13 | Truncar listas largas de viajeros en la tabla |
| #14 | Mostrar viajeros con invitación pendiente o rechazada |
| #17 | Copiar notas y horarios de actividades del itinerario al editar día de viaje |
| #18 | Actividades junto a hoteles en el panel del día |
| #24 | Viajero pulsa actividad para ver detalles completos |
| #25 | Viajero pulsa hotel para ver detalles y contacto |
| #26 | Staff sube foto por día del itinerario |
| #43 | Tests automáticos de validación 400 |
| #44 | Mensajes de error por campo en el formulario |
| #45 | Indicador de estado del servidor en el dashboard |
| #46 | Versión del build en deploys de producción |
| #65 | Abrir documentos sin salir de la app (Android) |
| #66 | Vista en tarjetas para documentos de agencia (viajero) |
| #67 | Descargar documentos del viaje desde Passport |
| #69 | Notificar al viajero cuando se renombra o elimina un documento |
| #70 | Opt-out de notificaciones por email (viajero) |
| #108 | Tocar una tarjeta KPI para ir directo a esa pestaña |
| #175 | Auditoría UX/UI: sistema de color/badges, navegación unificada del viajero, filtros y bugs (back office + front) — descompuesta en #176, #177, #178, #179 y #180 por volumen; el documento de auditoría adjunto sigue siendo la fuente de verdad |
