# Inventario de dependencias y licencias
# {{product.name}}

[[TOC]]

## 1. Propósito y método

<!-- guía: Describa el alcance del inventario y confirme que corresponde al commit entregado. Los datos de paquetes y licencias provienen de data/dependencies.json (generado por el extractor); no copie conteos manualmente. -->

Este documento inventaría las dependencias de software de terceros utilizadas por **{{product.name}}** v{{product.version}} (rama {{source.branch}}, commit {{source.commit}}) y las licencias declaradas para cada paquete, con el fin de documentar las condiciones de uso, redistribución y uso comercial aplicables a **{{client.organization}}**.

El inventario se genera automáticamente mediante `handover extract dependencies` a partir del lockfile del repositorio y de los archivos `package.json` instalados en `node_modules`. El resultado estructurado se almacena en `data/dependencies.json`, vinculado al commit entregado y verificado por `handover check`. El propósito de cada dependencia directa y las justificaciones de licencia se mantienen en `notes/dependencies.yaml`.

> **Nota:** Este documento es un inventario técnico informativo y no constituye un dictamen legal. Si **{{client.organization}}** requiere certeza jurídica sobre una licencia o un escenario específico de distribución, debe consultarlo con su asesoría legal.

## 2. Resumen de licencias

<!-- guía: La tabla se genera automáticamente desde data/dependencies.json e incluye solo dependencias de producción. Si necesita incluir dependencias de desarrollo en otra vista, puede agregar una tabla con el argumento dev=si. -->

[[DEPENDENCIAS resumen]]

<Resuma en una o dos oraciones la proporción de licencias permisivas frente a copyleft o indeterminadas (NOASSERTION), y aclare cualquier alcance excluido del lockfile o de node_modules.>

## 3. Dependencias directas de producción

<!-- guía: Esta tabla lista las dependencias directas de producción junto con su propósito tomado de notes/dependencies.yaml. Complete allí las entradas faltantes antes de pasar el documento a estado final. -->

[[DEPENDENCIAS directas]]

## 4. Licencias que requieren atención

<!-- guía: La siguiente tabla filtra automáticamente las licencias de atención definidas por defecto (copyleft fuertes y SSPL-1.0, incluyendo las formas heredadas GPL-2.0, GPL-3.0 y AGPL-3.0) y muestra la justificación registrada en notes/dependencies.yaml. Si utiliza una lista personalizada en handover.yaml bajo dependencies.attention, actualice el filtro del bloque para reflejarla. -->

[[DEPENDENCIAS licencias=GPL-2.0-only,GPL-2.0-or-later,GPL-3.0-only,GPL-3.0-or-later,AGPL-3.0-only,AGPL-3.0-or-later,SSPL-1.0]]

<Opcional: describa cualquier componente de operación, imagen de contenedor o servicio externo que no provenga del lockfile (por ejemplo, base de datos, cola de mensajes o almacenamiento de objetos) y sus condiciones de licencia.>

## 5. Obligaciones y avisos de atribución

<!-- guía: Resuma las obligaciones derivadas de las licencias presentes en el inventario (por ejemplo, conservar avisos de copyright, textos de licencia o archivos NOTICE). -->

Tabla: Obligaciones principales según tipo de licencia
| Tipo de licencia | Ejemplos | Obligación principal |
|---|---|---|
| Permisivas | MIT, ISC, BSD-2-Clause, BSD-3-Clause, 0BSD | Conservar el aviso de copyright y el texto de licencia en copias o distribuciones del software. |
| Apache-2.0 | Apache-2.0 | Conservar avisos de copyright, licencia y el archivo `NOTICE` si existe; indicar modificaciones realizadas. |
| Copyleft débil | MPL-2.0, LGPL-2.1, LGPL-3.0 | Publicar modificaciones a los propios archivos bajo esa licencia; verificar condiciones de enlazado cuando aplique. |
| Copyleft fuerte o restringidas | GPL-2.0, GPL-3.0, AGPL-3.0, SSPL-1.0 | Revisar y documentar la excepción o el modelo de uso en `notes/dependencies.yaml` antes de redistribuir u ofrecer como servicio. |
| Indeterminadas | NOASSERTION | Revisar manualmente el archivo `LICENSE` o el repositorio del paquete para confirmar su licencia real. |

## 6. Regeneración y archivos entregados

<!-- guía: Indique los archivos SBOM estándar (SPDX 2.3 y CycloneDX 1.5) entregados junto con este documento y los comandos exactos para regenerarlos desde el commit entregado. -->

Para regenerar `data/dependencies.json` y los inventarios estándar en formato SBOM desde el commit entregado, instale las dependencias del repositorio y ejecute:

```bash
handover extract dependencies --spdx sbom.spdx.json --cyclonedx sbom.cdx.json
handover check
```

Tabla: Archivos de inventario entregados junto con este documento
| Archivo | Formato | Descripción |
|---|---|---|
| `data/dependencies.json` | JSON (`handover-kit`) | Inventario estructurado con metadatos de commit, estado del repositorio, dependencias y fuente de licencia. |
| `notes/dependencies.yaml` | YAML | Propósito de dependencias directas y justificaciones de licencias de atención. |
| `sbom.spdx.json` | SPDX 2.3 JSON | Lista de materiales de software (SBOM) en estándar SPDX. |
| `sbom.cdx.json` | CycloneDX 1.5 JSON | Lista de materiales de software (SBOM) en estándar CycloneDX. |

> **Importante:** Antes de generar la versión final, confirme que `handover check --final` no reporte errores de commit distinto, cambios sin confirmar ni licencias de atención sin justificación.
