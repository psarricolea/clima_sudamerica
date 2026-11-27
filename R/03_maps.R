# =============================================================================
# 03 · Mapas para la web (PNG con paleta Köppen, Web Mercator)
# -----------------------------------------------------------------------------
# Cada capa se recorta a Sudamérica, se enmascara con los límites, se agrega
# por moda (MAP_AGG_FACT) y se reproyecta a EPSG:3857 por vecino más cercano.
# Todas las imágenes comparten exactamente la misma grilla, de modo que el
# visor puede comparar píxel a píxel dos periodos y dibujar el mapa de cambio.
#
# Salidas:
#   docs/data/maps/<capa>.png
#   docs/data/maps/maps.json   (límites lat/lon de las imágenes)
# =============================================================================
suppressPackageStartupMessages({ library(terra); library(png); library(jsonlite) })
terraOptions(progress = 0)

layers <- discover_layers()
mdir <- file.path(DATA_DIR, "maps")
dir.create(mdir, showWarnings = FALSE, recursive = TRUE)

zone_r <- rast(file.path(CACHE_DIR, "zones_1km.tif"))
lut <- rbind(c(0, 0, 0, 0), cbind(as.matrix(KG_LEGEND[, c("r", "g", "b")]), 255))

prep <- function(f) {
  x <- crop(rast(f), zone_r)
  x <- mask(x, zone_r, maskvalues = c(NA, 0))
  aggregate(x, fact = MAP_AGG_FACT, fun = "modal", na.rm = TRUE)
}

tmpl3857 <- NULL
for (i in seq_len(nrow(layers))) {
  message("  mapa ", layers$id[i])
  a <- prep(layers$file[i])
  if (is.null(tmpl3857)) {
    tmpl3857 <- project(a, "EPSG:3857", method = "near")
  }
  m <- project(a, tmpl3857, method = "near")
  v <- as.matrix(m, wide = TRUE)
  v[is.na(v) | v < 1 | v > 30] <- 0
  v <- v + 1
  img <- array(0, dim = c(nrow(v), ncol(v), 4))
  for (ch in 1:4) img[, , ch] <- matrix(lut[v, ch], nrow(v), ncol(v)) / 255
  writePNG(img, file.path(mdir, paste0(layers$id[i], ".png")))
}

# Límites de la imagen en lon/lat (Leaflet imageOverlay)
e <- ext(tmpl3857)
corners <- vect(matrix(c(e$xmin, e$ymin, e$xmax, e$ymax), ncol = 2, byrow = TRUE),
                crs = "EPSG:3857")
ll <- crds(project(corners, "EPSG:4326"))
write_json(list(bounds = list(c(ll[1, 2], ll[1, 1]), c(ll[2, 2], ll[2, 1])),
                width = ncol(tmpl3857), height = nrow(tmpl3857)),
           file.path(mdir, "maps.json"), auto_unbox = TRUE, digits = 8)
message("Mapas escritos en ", mdir)
