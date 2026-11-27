# =============================================================================
# 02 · Matrices de transición ponderadas por área (km²)
# -----------------------------------------------------------------------------
# Para cada par de capas (periodo origen -> periodo destino, por escenario SSP)
# calcula el área (km², ponderada por el tamaño real de cada celda de 1 km)
# que pasa de la clase i a la clase j, en cada región admin-1. Luego agrega a
# país y a Sudamérica.
#
# Salidas:
#   docs/data/meta.json                 capas, pares y leyenda
#   docs/data/transitions/<unit>.json   flujos por par para cada unidad
# =============================================================================
suppressPackageStartupMessages({ library(terra); library(sf); library(jsonlite) })
terraOptions(progress = 0)

layers <- discover_layers()
stopifnot(nrow(layers) > 1)
message("Capas encontradas: ", nrow(layers))

adm1 <- st_read(file.path(CACHE_DIR, "units_admin1.gpkg"), quiet = TRUE)

# --- Grilla de trabajo y zonas -----------------------------------------------
r0 <- rast(layers$file[1])
tmpl <- crop(r0, ext(SA_EXTENT), snap = "out")
zone_r <- rasterize(vect(adm1), tmpl, field = "zone_id",
                    filename = file.path(CACHE_DIR, "zones_1km.tif"), overwrite = TRUE,
                    wopt = list(datatype = "INT2U", gdal = "COMPRESS=DEFLATE"))
zv <- values(zone_r, mat = FALSE)
idx <- which(!is.na(zv) & zv > 0)   # 0 = fondo al escribir como INT2U
zone <- as.integer(zv[idx])
rm(zv); invisible(gc())
message("Celdas terrestres en unidades: ", format(length(idx), big.mark = ","))

# Área de cada celda (km²): en lon/lat depende sólo de la fila
row_area <- values(cellSize(tmpl[[1]][, 1, drop = FALSE], unit = "km"), mat = FALSE)
area <- row_area[rowFromCell(tmpl, idx)]
rm(row_area)

# --- Lee cada capa sólo en las celdas terrestres (1 byte por celda) ----------
read_layer <- function(f) {
  v <- values(crop(rast(f), tmpl), mat = FALSE)[idx]
  v[is.na(v) | v < 1 | v > 30] <- 0L
  as.raw(v)
}
vals <- list()
for (i in seq_len(nrow(layers))) {
  message("  leyendo ", layers$id[i])
  vals[[layers$id[i]]] <- read_layer(layers$file[i])
  invisible(gc())
}

# --- Pares de transición -----------------------------------------------------
per_order <- match(layers$period, sort(unique(layers$period)))
pairs <- list()
for (i in seq_len(nrow(layers))) for (j in seq_len(nrow(layers))) {
  if (per_order[i] >= per_order[j]) next
  if (layers$future[i] && layers$future[j] && layers$ssp[i] != layers$ssp[j]) next
  pairs[[length(pairs) + 1]] <- c(from = layers$id[i], to = layers$id[j])
}
pairs <- as.data.frame(do.call(rbind, pairs), stringsAsFactors = FALSE)
pairs$key <- paste(pairs$from, pairs$to, sep = ">")
message("Pares a calcular: ", nrow(pairs))

# --- Cálculo -------------------------------------------------------------------
res <- vector("list", nrow(pairs))
t0 <- Sys.time()
for (k in seq_len(nrow(pairs))) {
  a <- as.integer(vals[[pairs$from[k]]])
  b <- as.integer(vals[[pairs$to[k]]])
  ok <- a > 0L & b > 0L
  key <- zone[ok] * 1024L + a[ok] * 32L + b[ok]
  s <- rowsum(area[ok], key, reorder = FALSE)
  kk <- as.integer(rownames(s))
  res[[k]] <- data.frame(pair = k, zone = kk %/% 1024L, from = (kk %% 1024L) %/% 32L,
                         to = kk %% 32L, area = as.numeric(s[, 1]))
  message(sprintf("  [%2d/%d] %-32s %5.1f s", k, nrow(pairs), pairs$key[k],
                  as.numeric(difftime(Sys.time(), t0, units = "secs"))))
}
flows <- do.call(rbind, res)
rm(res, vals); invisible(gc())

# --- Agregación a país y Sudamérica -------------------------------------------
zinfo <- st_drop_geometry(adm1)
flows$region_id <- zinfo$region_id[match(flows$zone, zinfo$zone_id)]
flows$iso3      <- zinfo$iso3[match(flows$zone, zinfo$zone_id)]

agg <- function(df, by) {
  out <- aggregate(df$area, by = c(list(unit = by), df[c("pair", "from", "to")]), FUN = sum)
  names(out)[ncol(out)] <- "area"
  out
}
all_flows <- rbind(
  agg(flows, flows$region_id),
  agg(flows, flows$iso3),
  agg(flows, rep("SA", nrow(flows)))
)
saveRDS(all_flows, file.path(CACHE_DIR, "flows_all.rds"))

# --- Escribe JSON por unidad -----------------------------------------------------
tdir <- file.path(DATA_DIR, "transitions")
dir.create(tdir, showWarnings = FALSE, recursive = TRUE)
unit_names <- c(SA = "Sudamérica", SA_COUNTRIES,
                setNames(zinfo$region_name, zinfo$region_id))

for (u in unique(all_flows$unit)) {
  d <- all_flows[all_flows$unit == u, ]
  d <- d[order(d$pair, -d$area), ]
  fl <- split(d, d$pair)
  out <- list(id = u, name = unname(unit_names[u]), flows = list())
  for (p in names(fl)) {
    x <- fl[[p]]
    out$flows[[pairs$key[as.integer(p)]]] <-
      unname(as.matrix(data.frame(x$from, x$to, round(x$area, 3))))
  }
  write_json(out, file.path(tdir, paste0(u, ".json")), auto_unbox = TRUE, digits = NA)
}

# --- Metadatos ----------------------------------------------------------------------
meta <- list(
  layers = lapply(seq_len(nrow(layers)), function(i) list(
    id = layers$id[i], period = layers$period[i],
    ssp = if (is.na(layers$ssp[i])) NULL else layers$ssp[i], future = layers$future[i])),
  periods = sort(unique(layers$period)),
  ssps = sort(unique(na.omit(layers$ssp))),
  pairs = pairs$key,
  legend = lapply(seq_len(nrow(KG_LEGEND)), function(i) as.list(KG_LEGEND[i, c("id","code","name_es","name_en","hex")])),
  source = "Beck et al. (2023) Scientific Data 10, 724. doi:10.1038/s41597-023-02549-6",
  generated = format(Sys.time(), "%Y-%m-%d")
)
write_json(meta, file.path(DATA_DIR, "meta.json"), auto_unbox = TRUE, pretty = TRUE)
message("Listo: ", length(unique(all_flows$unit)), " unidades escritas en ", tdir)
