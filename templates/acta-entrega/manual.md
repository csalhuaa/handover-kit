# Acta de entrega y conformidad
# {{product.name}}

## 1. Partes

<!-- guía: Identifique a las organizaciones y representantes que suscriben la entrega. Los nombres, cargos y fecha de firma provienen de handover.yaml; complete allí los campos pendientes antes de pasar el acta a estado final. -->

Tabla: Datos de las partes intervinientes
| Dato | Detalle |
|---|---|
| Lugar y fecha de firma | <Ciudad, país> — {{dates.signature}} |
| Cliente | **{{client.organization}}** — {{client.taxId}}, {{client.address}}. Representante: {{client.representative.name}} ({{client.representative.role}}) |
| Equipo / proveedor | **{{provider.name}}** — <Unidad, razón social o referencia contractual; los integrantes se listan en la tabla de firmas> |
| Aprobador designado | {{approver.name}} ({{approver.role}}) |

## 2. Objeto de la entrega

<!-- guía: Describa con precisión qué producto, versión y commit se entregan, en qué fecha y en qué entornos. Evidencia necesaria: handover.yaml (product, source, dates, environments) y verificación de que el commit existe y coincide con lo desplegado. -->

Mediante la presente acta se deja constancia de que **{{provider.name}}** entrega a **{{client.organization}}** el sistema **{{product.name}}**, versión {{product.version}} (rama {{source.branch}}, commit {{source.commit}}), con fecha de entrega {{dates.delivery}}, junto con la documentación asociada detallada en la sección 3.

<Describa en una o dos oraciones el alcance funcional principal del sistema entregado (procesos clave y usuarios destinatarios).>

[[ALCANCE_ENTREGA]]

[[DESTINO]]

[[ENTORNOS]]

> **Importante:** Las contraseñas, llaves y accesos administrativos se entregan mediante un canal seguro independiente y **no** se consignan en esta acta.

## 3. Entregables

<!-- guía: La tabla se genera automáticamente desde delivery.technicalDeliverables y documents en handover.yaml. No liste entregables a mano: agregue o ajuste sus entradas y versiones en el manifiesto. -->

[[ENTREGABLES]]

## 4. Resumen de verificación

<!-- guía: Cite el informe de verificación por código y versión y refleje los resultados oficiales importados en results/. No copie conteos manualmente; una vez importadas las suites, puede añadir cifras puntuales mediante variables de resultado (total, passed, failed, skipped, commit, date). Nota: las variables docs.informe-verificacion.* requieren que informe-verificacion exista en documents: en handover.yaml. -->

<!-- si-existe: informe-verificacion -->
La verificación previa a esta entrega se documenta en el **Informe de verificación funcional** ({{docs.informe-verificacion.code}}, versión {{docs.informe-verificacion.version}}), ejecutado sobre el commit {{source.commitShort}}.
<!-- si-no -->
El paquete de esta entrega no incluye un informe de verificación. La evidencia disponible son los resultados de pruebas registrados sobre el commit {{source.commitShort}}, que se muestran a continuación.
<!-- fin-si -->

[[PRUEBAS]]

<Opcional: resuma en una oración el resultado clave usando los nombres reales de suite importados en results/ y las variables results.<nombre>.passed, results.<nombre>.total, results.<nombre>.failed, results.<nombre>.skipped y results.<nombre>.commit (escritas entre llaves dobles, sin comillas invertidas).>

Estado consolidado de los hallazgos de la verificación: **{{findings.total}}** en total, **{{findings.fixed}}** corregido(s) y **{{findings.open}}** abierto(s).

## 5. Observaciones abiertas y manejo acordado

<!-- guía: Los dos bloques salen de findings.yaml y de las decisiones tomadas sobre cada hallazgo en la interfaz: no escriba la tabla a mano ni pregunte de nuevo lo ya decidido. -->

[[HALLAZGOS estado=abierto]]

[[ACUERDOS_HALLAZGOS]]

<Opcional: si existen condiciones previas para pasar a producción (p. ej., aprovisionar servidor propio, rotar claves iniciales, cargar datos institucionales o completar pruebas pendientes), enumérelas aquí en una lista numerada.>

## 6. Garantía, soporte y mantenimiento

<!-- guía: Las condiciones salen de «Decisiones» (delivery.plan y delivery.contacts): no las escriba a mano ni las complete por su cuenta. Agregue debajo solo lo que diga el contrato y no quepa en los bloques, y quién asume la operación según el manual de despliegue. -->

[[SOPORTE]]

[[CUENTAS]]

[[CONTACTOS]]

## 7. Declaración de conformidad

<!-- guía: Deje una única casilla marcada al momento de firmar. Si se marca «Conforme con observaciones», las observaciones y sus plazos deben constar en la sección 5. -->

**{{client.organization}}** declara haber recibido los entregables listados en la sección 3 correspondientes a **{{product.name}}** v{{product.version}} (commit {{source.commitShort}}) y expresa su conformidad marcando una opción:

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
