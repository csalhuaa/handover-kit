# Acta de entrega y conformidad
# {{product.name}}

## 1. Partes

<!-- guía: Identifique a las organizaciones y representantes que suscriben la entrega. Los nombres, cargos y fecha de firma provienen de handover.yaml; complete allí los campos pendientes antes de pasar el acta a estado final. -->

Tabla: Datos de las partes intervinientes
| Dato | Detalle |
|---|---|
| Lugar y fecha de firma | <Ciudad, país> — {{dates.signature}} |
| Cliente | **{{client.organization}}** — <Identificador fiscal y domicilio legal>. Representante: {{client.representative.name}} ({{client.representative.role}}) |
| Equipo / proveedor | **{{provider.name}}** — <Unidad, razón social o referencia contractual; los integrantes se listan en la tabla de firmas> |
| Aprobador designado | {{approver.name}} ({{approver.role}}) |

## 2. Objeto de la entrega

<!-- guía: Describa con precisión qué producto, versión y commit se entregan, en qué fecha y en qué entornos. Evidencia necesaria: handover.yaml (product, source, dates, environments) y verificación de que el commit existe y coincide con lo desplegado. -->

Mediante la presente acta se deja constancia de que **{{provider.name}}** entrega a **{{client.organization}}** el sistema **{{product.name}}**, versión {{product.version}} (rama {{source.branch}}, commit {{source.commit}}), con fecha de entrega {{dates.delivery}}, junto con la documentación asociada detallada en la sección 3.

<Describa en una o dos oraciones el alcance funcional principal del sistema entregado (procesos clave y usuarios destinatarios).>

Tabla: Entornos incluidos en la entrega
| Entorno | Dirección (URL) | Estado y observaciones |
|---|---|---|
| <Nombre del entorno; copiar de delivery.environments en handover.yaml> | <URL pública o interna verificada> | <Provisional / Pruebas / Producción; indicar si se incluye servidor definitivo o queda a cargo del cliente> |

> **Importante:** Las contraseñas, llaves y accesos administrativos se entregan mediante un canal seguro independiente y **no** se consignan en esta acta.

## 3. Entregables

<!-- guía: La tabla se genera automáticamente desde delivery.technicalDeliverables y documents en handover.yaml. No liste entregables a mano: agregue o ajuste sus entradas y versiones en el manifiesto. -->

[[ENTREGABLES]]

## 4. Resumen de verificación

<!-- guía: Cite el informe de verificación por código y versión y refleje los resultados oficiales importados en results/. No copie conteos manualmente; una vez importadas las suites, puede añadir cifras puntuales mediante variables de resultado (total, passed, failed, skipped, commit, date). -->

La verificación previa a esta entrega se documenta en el **Informe de verificación funcional** ({{docs.informe-verificacion.code}}, versión {{docs.informe-verificacion.version}}), ejecutado sobre el commit {{source.commit}}.

[[PRUEBAS]]

<Opcional: resuma en una oración el resultado clave usando los nombres reales de suite importados en `results/`, por ejemplo: `{{results.<nombre>.passed}}` de `{{results.<nombre>.total}}` pruebas aprobadas (`{{results.<nombre>.failed}}` fallidas, `{{results.<nombre>.skipped}}` omitidas) sobre el commit `{{results.<nombre>.commit}}`.>

Estado consolidado de hallazgos registrados en `findings.yaml`: **{{findings.total}}** en total, **{{findings.fixed}}** corregido(s) y **{{findings.open}}** abierto(s).

## 5. Observaciones abiertas y manejo acordado

<!-- guía: [[HALLAZGOS estado=abierto]] refleja automáticamente los hallazgos pendientes. Registre en la segunda tabla el acuerdo de manejo, responsable y plazo para cada uno, sin repetir títulos ni inventar identificadores inexistentes en findings.yaml. -->

[[HALLAZGOS estado=abierto]]

Tabla: Manejo acordado de observaciones abiertas
| ID | Manejo acordado | Responsable | Plazo objetivo |
|---|---|---|---|
| <ID existente en findings.yaml con estado abierto; si no hay observaciones abiertas, escriba «Sin observaciones abiertas»> | <Corrección planificada, aceptación de riesgo o solución temporal> | <Equipo o rol responsable> | <Fecha o hito> |

<Opcional: si existen condiciones previas para pasar a producción (p. ej., aprovisionar servidor propio, rotar claves iniciales, cargar datos institucionales o completar pruebas pendientes), enumérelas aquí en una lista numerada.>

## 6. Garantía, soporte y mantenimiento

<!-- guía: Establezca los términos acordados de garantía, atención de incidentes y transferencia operativa una vez firmada el acta. Evidencia necesaria: contrato, propuesta aprobada o acuerdo escrito con el cliente. -->

Tabla: Condiciones de garantía y soporte
| Concepto | Condición acordada |
|---|---|
| Periodo de garantía | <Duración exacta desde la firma y fecha de vencimiento; si no aplica, indicarlo explícitamente> |
| Alcance cubierto | <Defectos atribuibles al software entregado respecto del alcance acordado> |
| Exclusiones | <Modificaciones de terceros, infraestructura no administrada, nuevos requisitos o uso indebido> |
| Horario y tiempos de respuesta (SLA) | <Días/horario de atención y tiempos objetivo según severidad> |
| Canal de reporte | <Correo, mesa de ayuda o sistema de tickets; alinear con la tabla de contactos> |
| Transferencia y mantenimiento posterior | <Quién asume la administración y operación una vez concluido el acompañamiento, según el manual de despliegue y operación entregado> |

[[CONTACTOS]]

## 7. Declaración de conformidad

<!-- guía: Deje una única casilla marcada al momento de firmar. Si se marca «Conforme con observaciones», las observaciones y sus plazos deben constar en la sección 5. -->

**{{client.organization}}** declara haber recibido los entregables listados en la sección 3 correspondientes a **{{product.name}}** v{{product.version}} (commit {{source.commit}}) y expresa su conformidad marcando una opción:

- ☐ **Conforme**, sin observaciones.
- ☐ **Conforme con observaciones**, según los acuerdos registrados en la sección 5.
- ☐ **No conforme**, por los motivos detallados en documento adjunto.

Observaciones adicionales al momento de la firma: <Dejar en blanco o consignar observaciones adicionales del cliente.>

## 8. Firmas

<!-- guía: La tabla de firmas se genera desde delivery.client.representative y delivery.provider en handover.yaml. Verifique que todos los firmantes estén completos antes de compilar la versión final. -->

En señal de conformidad con lo expresado en la presente acta, las partes suscriben:

[[PARTES]]

## Anexo A. Documentos y registros adjuntos

<!-- guía: Los documentos del paquete ya figuran en la sección 3 ([[ENTREGABLES]]); no los repita aquí. Liste solo las constancias complementarias que acompañan la firma (por ejemplo, acta de entrega de accesos por canal seguro o evidencia de respaldo/restauración). -->

Tabla: Relación de anexos de la entrega
| Anexo | Referencia / código | Versión o fecha | Observaciones |
|---|---|---|---|
| <Constancia de entrega de credenciales y accesos por canal seguro> | <Referencia interna> | <Fecha> | <No incluye contraseñas en texto plano> |
| <Otros anexos aplicables, p. ej., registro de ensayo de restauración o documentos adicionales> | <Código o archivo> | <Versión o fecha> | <Detalle breve> |
