# Diccionario de Datos — Plataforma SismoChocó (`v1.0.0-tesis`)

## 1. Catálogo Sísmico Consolidado (`sismicidad_choco_consolidado.geojson`)
- **Cobertura temporal:** 1993-06-03 a 2026-11-28 (corte de congelación `v1.0.0-tesis`).
- **Ventana geográfica:** Región Chocó y área tectónica circundante (aprox. `3.5°N – 9.0°N`, `-79.0°W – -75.0°W`).
- **Volumen:** 13.761 eventos consolidados (formato GeoJSON `FeatureCollection`, coordenadas `[lon, lat, z_m]` en WGS84; elevación negativa en metros).
- **Fuentes primarias:** Servicio Geológico Colombiano (SGC, catálogo histórico y boletines oficiales como `SGC2026pqqmro`), complementado en ventana móvil reciente con feeds FDSN (USGS / EMSC).
- **Filtro de alta precisión (`check-calidad`):** Conserva exclusivamente registros con `0 < gap <= 180°` y `0 < rms <= 1.0 s`, excluyendo registros con valores centinela `0` o ausentes.

| Campo (`properties`) | Tipo | Unidad | Descripción y criterio |
| --- | --- | --- | --- |
| `fecha` | string | ISO (`YYYY-MM-DD`) | Fecha de ocurrencia del evento sísmico. |
| `anio` | integer | año | Año calendario para filtrado temporal interactivo. |
| `magnitud` | float | escala mixta (ML/Mw/mb) | Magnitud reportada por la agencia de origen (en el evento `SGC2026pqqmro`: `Mw 7.4`). |
| `profundidad` | float | km | Profundidad hipocentral. Clasificación sismológica estándar: superficial (`0–70 km`, con subdivisión cortical `< 30 km`), intermedia (`70–300 km`), profunda (`> 300 km`). |
| `rms` | float | segundos (s) | Residual cuadrático medio del ajuste de tiempos de arribo; `<= 1.0 s` y `> 0` requerido para alta precisión. |
| `gap` | float | grados (°) | Brecha azimutal máxima de estaciones; `<= 180°` y `> 0` requerido para alta precisión. |
| `error_lat`, `error_lon`, `error_prof` | float | km | Incertidumbre de localización reportada por la agencia (`0.0` cuando no es suministrada en el boletín histórico). |
| `municipio` | string | texto | Cabecera o municipio de referencia más próximo al epicentro. |
| `evento_id` / `fuente` | string (opcional) | texto | Identificador oficial del boletín cuando aplica (p. ej. `SGC2026pqqmro`). |

## 2. Catálogo Municipal NSR-10 y Territorial (`data/municipios_choco_nsr10.json`)
- **Cobertura:** 67 cabeceras municipales (31 municipios del Chocó + 36 cabeceras de referencia regional en Antioquia, Valle del Cauca, Risaralda, Caldas y Quindío).
- **Auditoría normativa:** Los 31 municipios del Chocó y Buenaventura fueron auditados contra el **Apéndice A-4 del Reglamento NSR-10 (Decreto 926 de 2010)** e indexados con código **DANE DIVIPOLA** de 5 dígitos (`docs/auditoria_nsr10_31_municipios.csv`).

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `id`, `nombre`, `departamento` | string | Identificador interno, cabecera municipal y departamento. |
| `codigo_dane` | string | Código oficial DANE DIVIPOLA (5 dígitos; `27493` para Nuevo Belén de Bajirá). |
| `lat`, `lng` | float | Coordenadas WGS84 de la cabecera municipal. |
| `aa`, `av` | float | Coeficientes oficiales NSR-10 Apéndice A-4 (`Aa` en fracción de `g`; `Av` adimensional). |
| `zona` | string | Zona de amenaza sísmica oficial NSR-10 (`Alta` en 31/31 municipios del Chocó). |
| `suelo_defecto` | string | Perfil de suelo referencial orientador (`B` a `E`); no sustituye estudio geotécnico (Título H). |
| `categoria_ley617` | string | Categoría fiscal municipal (Ley 617 de 2000; Res. CGN 429 de 2024: Quibdó Cat. 4; 30 municipios Cat. 6). |
| `costero_pacifico`, `aislamiento_modal` | boolean | Indicadores de exposición al litoral Pacífico y ausencia de vía terrestre continua pavimentada. |

## 3. Fallas Geológicas (`data/fallas.geojson`) y Líneas Vitales (`data/vias_infraestructura.geojson`)
- `fallas.geojson`: 11 estructuras tectónicas mayores con atributos `nombre`, `tipo` (subducción, rumbo, inversa), `longitud_km`, `tasa_mm_ano` y `m_max`. La banda de `±5 km` es estrictamente exploratoria (sin valor de retiro legal).
- `vias_infraestructura.geojson`: 37 elementos multimodales (`vial`, `fluvial`, `maritimo`, `puerto`, `hospital`, `aeropuerto`) con atributos `nombre`, `tipo`, `subtipo`, `ciudad`, `importancia_nsr10`, `vulnerabilidad` y `nivel`.
