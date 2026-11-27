# =============================================================================
# 01 · Límites administrativos (país y región/provincia/estado)
# -----------------------------------------------------------------------------
# Salidas:
#   cache/units_admin1.gpkg       polígonos admin-1 con zone_id (para rasterizar)
#   docs/data/units.json          índice de unidades (Sudamérica, países, regiones)
#   docs/data/boundaries/countries.geojson
#   docs/data/boundaries/<ISO3>.geojson   (regiones de cada país)
# =============================================================================
suppressPackageStartupMessages({ library(sf); library(jsonlite) })
sf_use_s2(FALSE)

if (!file.exists(NE_ADMIN1_FILE)) {
  message("Descargando Natural Earth admin-1 ...")
  options(timeout = 600)
  download.file(NE_ADMIN1_URL, NE_ADMIN1_FILE, mode = "wb")
}

adm <- st_read(NE_ADMIN1_FILE, quiet = TRUE)
adm$iso3 <- adm$adm0_a3
adm$iso3[adm$iso_3166_2 == "FR-GF"] <- "GUF"
adm <- adm[adm$iso3 %in% names(SA_COUNTRIES), ]
adm <- st_make_valid(adm)

# Identificadores estables y legibles
adm$region_id <- paste0(adm$iso3, "-", gsub("[^A-Za-z0-9]", "", adm$adm1_code))
adm$region_name <- enc2utf8(as.character(adm$name))
adm$country_name <- unname(SA_COUNTRIES[adm$iso3])
adm <- adm[order(adm$iso3, adm$region_name), ]
adm$zone_id <- seq_len(nrow(adm))

adm1 <- adm[, c("zone_id", "region_id", "region_name", "iso3", "country_name")]
st_write(adm1, file.path(CACHE_DIR, "units_admin1.gpkg"), delete_dsn = TRUE, quiet = TRUE)

# --- Geometrías simplificadas para la web -----------------------------------
dir.create(file.path(DATA_DIR, "boundaries"), showWarnings = FALSE, recursive = TRUE)
simp <- suppressWarnings(st_simplify(adm1, dTolerance = SIMPLIFY_TOL, preserveTopology = TRUE))
simp <- simp[!st_is_empty(simp), ]
simp <- st_cast(st_make_valid(simp), "MULTIPOLYGON")

# Un MULTIPOLYGON válido por fila (descarta líneas/puntos de colecciones)
to_mp <- function(g, crs) {
  p <- suppressWarnings(st_collection_extract(st_make_valid(st_sfc(g, crs = crs)), "POLYGON"))
  suppressMessages(st_cast(st_union(p), "MULTIPOLYGON"))[[1]]
}
write_geo <- function(x, path) {
  # Redondea a 4 decimales ANTES de escribir y repara: así el driver GeoJSON
  # no genera GeometryCollection al colapsar vértices.
  x <- st_set_precision(x, 1e4)
  crs <- st_crs(x)
  st_geometry(x) <- st_sfc(lapply(st_geometry(st_make_valid(x)), to_mp, crs = crs), crs = crs)
  if (file.exists(path)) file.remove(path)
  st_write(x, path, driver = "GeoJSON", quiet = TRUE,
           layer_options = c("COORDINATE_PRECISION=4", "WRITE_BBOX=NO"))
}

for (iso in unique(simp$iso3)) {
  x <- simp[simp$iso3 == iso, c("region_id", "region_name", "iso3")]
  names(x)[1:2] <- c("id", "name")
  write_geo(x, file.path(DATA_DIR, "boundaries", paste0(iso, ".geojson")))
}

countries <- aggregate(simp[, "zone_id"], by = list(iso3 = simp$iso3), FUN = length)
countries$name <- unname(SA_COUNTRIES[countries$iso3])
countries <- countries[, c("iso3", "name")]
names(countries)[1] <- "id"
countries <- suppressWarnings(st_simplify(st_make_valid(countries), dTolerance = SIMPLIFY_TOL, preserveTopology = TRUE))
write_geo(countries, file.path(DATA_DIR, "boundaries", "countries.geojson"))

# --- Índice de unidades ----------------------------------------------------
# bbox del "cuerpo principal" (ignora islas pequeñas lejanas, p. ej. Rapa Nui)
bb <- function(g) {
  p <- suppressWarnings(st_cast(st_geometry(g), "POLYGON"))
  a <- as.numeric(st_area(st_set_crs(p, NA)))
  keep <- a >= 0.02 * sum(a)
  if (!any(keep)) keep <- a == max(a)
  round(as.numeric(st_bbox(p[keep])), 3)
}
units <- list(
  list(id = "SA", name = "Sudamérica", level = "continent", bbox = bb(simp))
)
for (iso in sort(unique(adm1$iso3))) {
  sub <- simp[simp$iso3 == iso, ]
  units[[length(units) + 1]] <- list(
    id = iso, name = unname(SA_COUNTRIES[iso]), level = "country", bbox = bb(sub),
    regions = lapply(seq_len(nrow(sub)), function(i)
      list(id = sub$region_id[i], name = sub$region_name[i], bbox = bb(sub[i, ])))
  )
}
write_json(units, file.path(DATA_DIR, "units.json"), auto_unbox = TRUE, pretty = FALSE)
message("Unidades: ", nrow(adm1), " regiones en ", length(unique(adm1$iso3)), " países.")
