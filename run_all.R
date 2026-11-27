# =============================================================================
# Köppen-Geiger Sudamérica · Explorador de transiciones climáticas
# Ejecutar desde la raíz del repositorio:
#   Rscript run_all.R
# o en RStudio: abrir el proyecto y source("run_all.R")
# =============================================================================
pkgs <- c("terra", "sf", "jsonlite", "png")
miss <- pkgs[!vapply(pkgs, requireNamespace, logical(1), quietly = TRUE)]
if (length(miss)) install.packages(miss)

source("R/00_config.R", encoding = "UTF-8")
t0 <- Sys.time()
message("== 1/3 Límites administrativos"); source("R/01_boundaries.R", encoding = "UTF-8")
message("== 2/3 Matrices de transición");  source("R/02_transitions.R", encoding = "UTF-8")
message("== 3/3 Mapas web");               source("R/03_maps.R", encoding = "UTF-8")
message(sprintf("Terminado en %.1f min. Vista previa local:", as.numeric(difftime(Sys.time(), t0, units = "mins"))))
message('  servr::httd("docs")   o   python -m http.server -d docs 8000')
