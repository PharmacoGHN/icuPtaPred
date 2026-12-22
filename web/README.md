# ICU PTA Predictor, static version

TypeScript rewrite of the R/Shiny app. Everything runs in the browser: there is no server, and patient data never leave the page.

## Commands

Node.js 22.18 or later is required.

| Command | Purpose |
|---|---|
| `npm install` | Install the dependencies |
| `npm run dev` | Start a local version that reloads on changes |
| `npm run models` | Add, correct or delete a model |
| `npm test` | Check the calculations and the data files |
| `npm run build` | Create the static site in `dist/` |
| `npm run update-eucast` | Refresh the MIC distributions from EUCAST |

## Structure

- `src/logic/`: calculations, independent of the interface
- `src/ui/`: pages and charts
- `src/data/`: model registry, model documentation, EUCAST data and changelog (`changelog.ts`, which also sets the version number)
- `tests/reference/`: results computed by the original R code, and the script that produced them

## Add, correct or delete a model

Run `npm run models`. The Model library opens with **Add a model** and **Edit** buttons. The editor checks the formula, shows the clearance it gives next to the published formula, and saves the files. Then review the change in Git, run `npm test` and publish a new build.

- In a clearance formula, write the covariates by name, for example `1.35 * ((renal_value * 1.73 / bsa) / 87.6)^0.67`. Available: `renal_value` (renal function used by the model, mL/min), `weight` (kg), `height` (cm), `age` (years), `bsa` (m²), `bmi`, `ibw`, `ajbw` and `lbw` (kg).
- The editor only exists on your computer. The published site is static, so visitors cannot change anything.
- While the R app exists, the same change is written to `app/models/`.
- For a new drug, also run `npm run update-eucast`.

The comparison with R uses a copy of the registry in `tests/reference/`, so correcting a model does not affect it.

## Calculation

Under continuous infusion, `Css = (dose / 24) / CL`. Clearance is log-normal and is the only random term, so the percentiles and the probability of exceeding a MIC are computed exactly. The R version estimated them with 50,000 simulated patients, so its results differ by a small sampling error.

## Deploy to Hugging Face

Run `npm run build`, then upload the contents of `dist/` to the root of a Space. `dist/README.md` already declares `sdk: static`.
