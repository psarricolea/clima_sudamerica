# Transiciones climáticas Köppen-Geiger · Sudamérica

Visor web para explorar **cómo cambia la clasificación climática de Köppen-Geiger en Sudamérica entre 1901 y 2099**, por país y por región/provincia/estado, con diagramas de flujo (Sankey) que muestran **qué porcentaje del territorio pasa de un clima a otro**.

Los datos se procesan en **R** (`terra`, `sf`) a partir de los mapas de 1 km de Beck et al. (2023), y el resultado es un sitio estático que se publica gratis con **GitHub Pages** (carpeta `docs/`).

## Qué muestra

- **Diagrama de transiciones** entre dos periodos cualesquiera (1901–1930, 1931–1960, 1961–1990, 1991–2020, 2041–2070, 2071–2099) y, para los periodos futuros, siete escenarios SSP.
- **Porcentajes** respecto del área total del territorio, de la clase de origen y de la clase de destino (en el tooltip de cada flujo o nodo).
- **Todas las clases** (30) o **grupos principales** (A, B, C, D, E).
- **Indicadores**: % del territorio que cambia de clase, % que cambia de grupo principal y la clase con mayor expansión neta (puntos porcentuales).
- **Mapa de cambio**: superficie que cambia de clase, coloreada por la clase de destino. Al hacer clic en un nodo o flujo del diagrama (o en una fila de la tabla), el mapa muestra solo esa transición.
- **Tabla** de principales cambios y **descarga CSV** de la matriz de transición completa de la vista actual.
- Selección de **Sudamérica, 14 países/territorios y 245 regiones** (Natural Earth admin-1), desde los menús o haciendo clic en el mapa.
- **Enlaces compartibles**: la URL guarda territorio, periodos, escenario y nivel (p. ej. `#u=CHL&f=1991_2020&t=2071_2099&s=ssp585&n=all`).

## Estructura

```
koppen-sudamerica/
├── run_all.R              # ejecuta todo el procesamiento
├── R/
│   ├── 00_config.R        # rutas y parámetros (EDITAR AQUÍ)
│   ├── 01_boundaries.R    # límites país/región -> GeoJSON + índice
│   ├── 02_transitions.R   # matrices de transición ponderadas por área (km²)
│   └── 03_maps.R          # PNG de cada capa (Web Mercator) para el mapa
├── docs/                  # sitio web (GitHub Pages)
│   ├── index.html
│   ├── css/  js/  vendor/ # Leaflet, D3 y d3-sankey incluidos (sin CDN)
│   └── data/              # generado por R: meta, unidades, transiciones, mapas
└── cache/                 # intermedios (ignorado por git)
```

## Cómo regenerar los datos

1. Instale R (≥ 4.2) y los paquetes: `install.packages(c("terra", "sf", "jsonlite", "png"))`.
2. En `R/00_config.R`, verifique `KG_DIR` (por defecto `C:/Users/geogr/Desktop/koppen_geiger_tif`). Se espera la estructura original de Beck et al.:
   ```
   1901_1930/koppen_geiger_0p00833333.tif
   ...
   2041_2070/ssp126/koppen_geiger_0p00833333.tif
   ```
   Los periodos y escenarios se detectan automáticamente.
3. Desde la carpeta del repositorio: `Rscript run_all.R` (o `source("run_all.R")` en RStudio con el directorio de trabajo en la raíz del repo). Tarda unos 10 minutos y usa ~3 GB de RAM. La primera vez descarga los límites de Natural Earth (~40 MB) en `cache/`.

## Cómo calcular las transiciones

Para cada celda de 1 km dentro de una región se cruza la clase del periodo inicial con la del final y se suma el **área real de la celda** (km², que varía con la latitud). Se calculan 69 pares de capas (todas las combinaciones cronológicas; entre periodos futuros, solo dentro del mismo SSP). Las cifras de país y Sudamérica son la suma de sus regiones. El mapa web es una versión agregada (~4,6 km, moda) solo para visualizar; **las cifras provienen siempre de la grilla de 1 km**.

## Vista previa local

El visor necesita un servidor (no funciona abriendo `index.html` con doble clic):

```r
# en R
install.packages("servr"); servr::httd("docs")
```
o bien `python -m http.server 8000 -d docs` y abrir <http://localhost:8000>.

## Publicar en GitHub Pages

```bash
git init
git add .
git commit -m "Visor de transiciones Köppen-Geiger para Sudamérica"
git branch -M main
git remote add origin https://github.com/<usuario>/koppen-sudamerica.git
git push -u origin main
```
Luego, en GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / carpeta `/docs`**. El sitio queda en `https://<usuario>.github.io/koppen-sudamerica/`. El sitio pesa ~10 MB, bien dentro de los límites de GitHub Pages; los `.tif` originales **no** se suben.

## Personalizar

- **Otras unidades** (p. ej. comunas, cuencas, ecorregiones): reemplace en `01_boundaries.R` el GeoJSON de Natural Earth por su capa, manteniendo las columnas `region_id`, `region_name`, `iso3`.
- **Resolución del mapa**: `MAP_AGG_FACT` en `00_config.R` (3 = más detalle, PNG más pesados).
- **Textos** del visor: `docs/index.html`; colores y estilo: `docs/css/app.css`.

## Cita

Si usa estos mapas o el visor en una publicación, cite la fuente de datos:

> Beck, H. E., T. R. McVicar, N. Vergopolan, A. Berg, N. J. Lutsko, A. Dufour, Z. Zeng, X. Jiang, A. I. J. M. van Dijk, and D. G. Miralles (2023). High-resolution (1 km) Köppen-Geiger maps for 1901–2099 based on constrained CMIP6 projections. *Scientific Data* 10, 724. https://doi.org/10.1038/s41597-023-02549-6

Límites administrativos: [Natural Earth](https://www.naturalearthdata.com/) (dominio público). Mapa base: © OpenStreetMap, © CARTO.
