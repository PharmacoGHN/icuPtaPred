# Regenerates reference.json from the original R implementation in app/logic.
# Run from the repository root: Rscript --vanilla web/tests/reference/generate.R
# The committed reference.json is the record of what the R version computed.
options(box.path = getwd())

box::use(
  app/logic/fct_calc_biological[calc_biological],
  app/logic/fct_extract_eucast[mic_distribution, read_eucast_mic],
  app/logic/model_registry[get_model_parameters, load_model_registry],
  app/logic/pta_simulation[build_plot_mic_grid, calculate_cfr_mulitple_doses, sim_concentration],
  jsonlite[write_json]
)

patient <- function(sex, age, weight, height, creatinine, weight_unit, creat_unit, urine_creat, urine_output, manual = NA) {
  list(
    sex = sex, age = age, weight = weight, height = height, creatinine = creatinine,
    weight_unit = weight_unit, creat_unit = creat_unit,
    urine_creat = urine_creat, urine_output = urine_output, manual = manual
  )
}

patients <- list(
  patient("Male", 18, 70, 180, 60, "kg", "uM/L", 5, 1500),
  patient("Female", 45, 58, 163, 45, "kg", "uM/L", 6, 2200),
  patient("Male", 67, 95, 172, 180, "kg", "uM/L", 4, 900),
  patient("Female", 82, 49, 155, 240, "kg", "uM/L", 3.5, 600),
  patient("Male", 55, 160, 178, 88, "kg", "uM/L", 8, 1800),
  patient("Female", 34, 220, 168, 0.6, "lbs", "mg/dL", 0.7, 2000),
  patient("Male", 71, 175, 175, 2.4, "lbs", "mg/dL", 0.5, 1100),
  patient("Female", 60, 75, 148, 70, "kg", "uM/L", 5, 1500, 35),
  patient("Male", 40, 80, 185, 79.56, "kg", "uM/L", 9, 3000, 160)
)

biological_for <- function(p) {
  do.call(calc_biological, p[setdiff(names(p), "manual")])
}

registry <- load_model_registry(include_dev = FALSE)
eucast <- read_eucast_mic()
scenarios <- list()

for (row in seq_len(nrow(registry))) {
  drug <- registry$drug[[row]]
  model <- registry$model[[row]]
  # Species with the most observations, so that each drug uses a rich distribution.
  counts <- vapply(eucast[[drug]], function(e) {
    sum(vapply(e$mic_distribution, function(m) as.numeric(m$distribution), numeric(1)))
  }, numeric(1))
  species <- names(which.max(counts))
  distribution <- mic_distribution(drug, species, eucast)$mic_distribution

  for (index in seq_along(patients)) {
    p <- patients[[index]]
    param <- get_model_parameters(model, biological_for(p), drug, as.numeric(p$manual), include_dev = FALSE)
    dose <- param$dose_increment * (index + 2)
    percentile <- c(0.05, 0.5, 0.95)[(index %% 3) + 1]
    multiplier <- if (index %% 2) param$fu else 1

    # MIC = 0.01 keeps the 4-decimal rounding of sim_concentration negligible.
    curve <- sim_concentration(
      dose = dose * 1000, tvcl = param$cl, eta_cl = param$eta_cl, css_quantile = percentile,
      mic = 0.01, dose_increment = param$dose_increment * 1000,
      toxicity_threshold = param$toxicity_threshold, additional_threshold = 12,
      concentration_multiplier = multiplier
    )
    cfr <- calculate_cfr_mulitple_doses(
      param$dose_increment * 1000, param$max_dose * 1000, param$cl, param$eta_cl, distribution,
      toxicity_threshold = if (is.na(param$toxicity_threshold)) 1e9 else param$toxicity_threshold,
      concentration_multiplier = multiplier
    )

    scenarios[[length(scenarios) + 1]] <- list(
      drug = drug, model = model, patient = index - 1, species = species,
      dose = dose, percentile = percentile, multiplier = multiplier,
      cl = param$cl, eta_cl = param$eta_cl, renal_value = param$renal_value,
      used_manual_renal = param$used_manual_renal, toxicity_threshold = param$toxicity_threshold,
      curve = as.list(curve), cfr = cfr$cfr,
      toxicity = if (is.na(param$toxicity_threshold)) NULL else cfr$toxicity_proportion
    )
  }
}

z <- c(-6, -3.5, -1.96, -1, -0.1, 0, 0.3, 1.2, 2.5, 4, 7)
p <- c(0.0001, 0.01, 0.025, 0.05, 0.3, 0.5, 0.77, 0.95, 0.975, 0.999)

write_json(
  list(
    patients = patients,
    biological = lapply(patients, biological_for),
    scenarios = scenarios,
    grid = list(
      input = c(0.008, 0.06, 0.125, 2, 512),
      output = build_plot_mic_grid(c(0.008, 0.06, 0.125, 2, 512))
    ),
    pnorm = list(x = z, y = pnorm(z)),
    qnorm = list(x = p, y = qnorm(p)),
    round1 = list(x = c(0.15, 0.25, 0.35, 2.5, 1.45, 88.25, 100.05, -0.25), y = round(c(0.15, 0.25, 0.35, 2.5, 1.45, 88.25, 100.05, -0.25), 1))
  ),
  file.path("web", "tests", "reference", "reference.json"),
  auto_unbox = TRUE, digits = NA, na = "null", null = "null"
)
# The tests use this copy, so later corrections of the registry do not affect them.
file.copy("app/models/model-registry.json", "web/tests/reference/model-registry.json", overwrite = TRUE)
cat(length(scenarios), "scenarios written\n")
