## 4. Variables de configuración

<!-- guía: Liste todas las variables de entorno y ajustes de compilación necesarios para operar el sistema, indicando claramente cuáles son secretos y dónde se definen. Evidencia necesaria: archivos .env.example, esquemas de validación de entorno, docker-compose y configuración de CI/CD en el repositorio. -->

> **Atención:** Nunca registre secretos reales ni archivos `.env` en este documento, en el repositorio Git ni en canales de mensajería. Use exclusivamente valores ficticios como ejemplo y custodie los reales en un gestor de contraseñas.

### 4.1 Variables del servidor y servicios

<!-- guía: [[VARIABLES]] inserta la lista literal extraída de `.env.example`, docker-compose y (opcionalmente) del código; NO la transcriba a mano. Filtros: `[[VARIABLES servicio=api]]`, `[[VARIABLES requeridas]]`, `origen=si` (archivo:línea), `codigo=si` (variables leídas solo en código, heurístico). Con varios composes o `.env.example` (dev y prod) use `archivo=<ruta|glob>`, por ejemplo `[[VARIABLES archivo=infra/prod/docker-compose.yml]]`: solo cuentan esos archivos y la ambigüedad se recalcula sobre ellos. Las celdas con el marcador de ambigüedad son datos ambiguos: verifíquelos en el código y explíquelos o corríjalos en el texto. Después de la tabla, explique el SIGNIFICADO de las variables cuyo propósito no sea obvio por su nombre (el bloque no infiere significado). Los valores de variables que parecen secretos nunca se extraen. -->

[[VARIABLES]]

Tabla: Propósito y custodia de las variables no evidentes
| Variable | Propósito | Secreto | Quién la define |
|---|---|---|---|
| <Variable de la tabla anterior cuyo propósito no es evidente por su nombre; no repita las evidentes> | <Qué controla y qué ocurre si falta o es incorrecta> | <Sí / No> | <Panel de despliegue, equipo de infraestructura u otro responsable> |

### 4.2 Variables de clientes y scripts de operación

Tabla: Variables de compilación de clientes y mantenimiento
| Variable | Propósito | Ejemplo ficticio | Secreto | Dónde se usa |
|---|---|---|---|---|
| <Variables embebidas al compilar web/móvil o usadas por scripts de backup/usuarios; revisar `eas.json`, scripts y frontend> | <Qué configura y si cambiarla obliga a recompilar> | <Valor ficticio con formato exacto (con o sin barra final / sufijo)> | <Sí / No> | <Pipeline de web, perfil móvil o script específico> |

### 4.3 Generación de secretos

Documente cómo generar cada secreto requerido (por ejemplo, claves de firma de sesiones o contraseñas de base de datos) y su longitud mínima exigida por la aplicación:

```bash
<Comando para generar cada secreto con longitud mínima requerida; p. ej., openssl rand -hex 32>
```

> **Importante:** Utilice un valor único y aleatorio para cada entorno y cada variable secreta. No reutilice secretos del entorno de desarrollo o pruebas en producción.
