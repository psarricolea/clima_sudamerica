# =============================================================================
# Köppen-Geiger Sudamérica · Configuración general
# -----------------------------------------------------------------------------
# Edite SOLO este archivo para adaptar rutas y parámetros.
# =============================================================================

# Carpeta con las capas de Beck et al. (2023):
#   1901_1930/koppen_geiger_0p00833333.tif
#   2041_2070/ssp126/koppen_geiger_0p00833333.tif  ...
KG_DIR <- Sys.getenv("KG_DIR", "C:/Users/geogr/Desktop/koppen_geiger_tif")

# Nombre del archivo raster dentro de cada carpeta (1 km)
KG_FILE <- "koppen_geiger_0p00833333.tif"

# Carpeta raíz del repositorio (donde está run_all.R)
REPO_DIR <- Sys.getenv("REPO_DIR", normalizePath(".", winslash = "/"))

# Salidas
WEB_DIR   <- file.path(REPO_DIR, "docs")          # sitio para GitHub Pages
DATA_DIR  <- file.path(WEB_DIR, "data")
CACHE_DIR <- file.path(REPO_DIR, "cache")         # intermedios (no se suben a git)

# Extensión de trabajo (lon/lat). Incluye Galápagos, Rapa Nui y Malvinas.
SA_EXTENT <- c(xmin = -110, xmax = -26, ymin = -56.5, ymax = 13.5)

# Límites administrativos: Natural Earth 10m admin-1 (se descarga si no existe)
NE_ADMIN1_URL <- paste0(
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/",
  "master/geojson/ne_10m_admin_1_states_provinces.geojson")
NE_ADMIN1_FILE <- file.path(CACHE_DIR, "ne_10m_admin_1_states_provinces.geojson")

# Países (ISO3 de Natural Earth -> nombre en español)
SA_COUNTRIES <- c(
  ARG = "Argentina", BOL = "Bolivia", BRA = "Brasil", CHL = "Chile",
  COL = "Colombia", ECU = "Ecuador", GUY = "Guyana", PRY = "Paraguay",
  PER = "Perú", SUR = "Surinam", URY = "Uruguay", VEN = "Venezuela",
  GUF = "Guayana Francesa", FLK = "Islas Malvinas/Falkland"
)

# Mapas web: factor de agregación (moda) sobre la grilla de 1 km.
# 5 => ~4.6 km por píxel; suficiente para la vista continental.
MAP_AGG_FACT <- 5

# Simplificación de polígonos para la web (grados)
SIMPLIFY_TOL <- 0.01

# Leyenda (Beck et al. 2023)
KG_LEGEND <- data.frame(
  id = 1:30,
  code = c("Af","Am","Aw","BWh","BWk","BSh","BSk","Csa","Csb","Csc",
           "Cwa","Cwb","Cwc","Cfa","Cfb","Cfc","Dsa","Dsb","Dsc","Dsd",
           "Dwa","Dwb","Dwc","Dwd","Dfa","Dfb","Dfc","Dfd","ET","EF"),
  name_en = c("Tropical, rainforest","Tropical, monsoon","Tropical, savannah",
    "Arid, desert, hot","Arid, desert, cold","Arid, steppe, hot","Arid, steppe, cold",
    "Temperate, dry summer, hot summer","Temperate, dry summer, warm summer",
    "Temperate, dry summer, cold summer","Temperate, dry winter, hot summer",
    "Temperate, dry winter, warm summer","Temperate, dry winter, cold summer",
    "Temperate, no dry season, hot summer","Temperate, no dry season, warm summer",
    "Temperate, no dry season, cold summer","Cold, dry summer, hot summer",
    "Cold, dry summer, warm summer","Cold, dry summer, cold summer",
    "Cold, dry summer, very cold winter","Cold, dry winter, hot summer",
    "Cold, dry winter, warm summer","Cold, dry winter, cold summer",
    "Cold, dry winter, very cold winter","Cold, no dry season, hot summer",
    "Cold, no dry season, warm summer","Cold, no dry season, cold summer",
    "Cold, no dry season, very cold winter","Polar, tundra","Polar, frost"),
  name_es = c("Tropical, selva lluviosa","Tropical, monzónico","Tropical, sabana",
    "Árido, desierto cálido","Árido, desierto frío","Árido, estepa cálida","Árido, estepa fría",
    "Templado, verano seco y caluroso","Templado, verano seco y templado",
    "Templado, verano seco y fresco","Templado, invierno seco y verano caluroso",
    "Templado, invierno seco y verano templado","Templado, invierno seco y verano fresco",
    "Templado, sin estación seca, verano caluroso","Templado, sin estación seca, verano templado",
    "Templado, sin estación seca, verano fresco","Frío, verano seco y caluroso",
    "Frío, verano seco y templado","Frío, verano seco y fresco",
    "Frío, verano seco, invierno muy frío","Frío, invierno seco, verano caluroso",
    "Frío, invierno seco, verano templado","Frío, invierno seco, verano fresco",
    "Frío, invierno seco muy frío","Frío, sin estación seca, verano caluroso",
    "Frío, sin estación seca, verano templado","Frío, sin estación seca, verano fresco",
    "Frío, sin estación seca, invierno muy frío","Polar, tundra","Polar, hielo"),
  r = c(0,0,70,255,255,245,255,255,200,150,150,100,50,200,100,50,255,200,150,150,170,90,75,50,0,55,0,0,178,102),
  g = c(0,120,170,0,150,165,220,255,200,150,255,200,150,255,255,200,0,0,50,100,175,120,80,0,255,200,125,70,178,102),
  b = c(255,255,250,0,150,0,100,0,0,0,150,100,50,80,80,0,255,200,150,150,255,220,180,135,255,255,125,95,178,102),
  stringsAsFactors = FALSE
)
KG_LEGEND$hex <- grDevices::rgb(KG_LEGEND$r, KG_LEGEND$g, KG_LEGEND$b, maxColorValue = 255)

dir.create(DATA_DIR,  recursive = TRUE, showWarnings = FALSE)
dir.create(CACHE_DIR, recursive = TRUE, showWarnings = FALSE)

# -----------------------------------------------------------------------------
# Descubre periodos y escenarios a partir de la estructura de carpetas
# -----------------------------------------------------------------------------
discover_layers <- function(kg_dir = KG_DIR, kg_file = KG_FILE) {
  periods <- sort(list.dirs(kg_dir, recursive = FALSE, full.names = FALSE))
  periods <- periods[grepl("^\\d{4}_\\d{4}$", periods)]
  out <- list()
  for (p in periods) {
    f <- file.path(kg_dir, p, kg_file)
    if (file.exists(f)) {
      out[[length(out) + 1]] <- data.frame(id = p, period = p, ssp = NA_character_,
                                           file = f, future = FALSE)
    } else {
      ssps <- sort(list.dirs(file.path(kg_dir, p), recursive = FALSE, full.names = FALSE))
      for (s in ssps) {
        f <- file.path(kg_dir, p, s, kg_file)
        if (file.exists(f))
          out[[length(out) + 1]] <- data.frame(id = paste(p, s, sep = "_"), period = p,
                                               ssp = s, file = f, future = TRUE)
      }
    }
  }
  do.call(rbind, out)
}
