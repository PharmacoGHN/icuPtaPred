# ICU PTA Predictor, static version

TypeScript rewrite of the R/Shiny app. Everything runs in the browser: there is no server, and patient data never leave the page.

## Commands

Node.js 22.18 or later is required.

| Command | Purpose |
|---|---|
| `npm install` | Install the dependencies |
| `npm run dev` | Start a local version that reloads on changes |
| `npm test` | Check the calculations and the data files |
| `npm run build` | Create the static site in `dist/` |
| `npm run update-eucast` | Refresh the MIC distributions from EUCAST |

## Structure

- `src/logic/`: calculations, independent of the interface
- `src/ui/`: pages and charts
- `src/data/`: model registry, model documentation, EUCAST data and changelog
- `tests/reference/`: results computed by the original R code, and the script that produced them

## Add or change a model

1. Edit `src/data/model-registry.json`. Clearance and variability are arithmetic expressions. They can use `renal_value`, any covariate of `src/logic/biological.ts` (such as `bsa`), and `get_sd_from_cv()`.
2. Add `src/data/documentation/<drug>__<model>.json`.
3. For a new drug, add it to `DRUGS` in `src/ui/pta.ts` and run `npm run update-eucast`.
4. Run `npm test`.

Some tests compare each model with the R version. While `app/` exists, make the same change in `app/models/model-registry.json`, then regenerate the reference from the repository root with `Rscript --vanilla web/tests/reference/generate.R`. Once the R app is gone, replace the reference values of a changed model with independently verified ones.

## Calculation

Under continuous infusion, `Css = (dose / 24) / CL`. Clearance is log-normal and is the only random term, so the percentiles and the probability of exceeding a MIC are computed exactly. The R version estimated them with 50,000 simulated patients, so its results differ by a small sampling error.

## Deploy to Hugging Face

Run `npm run build`, then upload the contents of `dist/` to the root of a Space. `dist/README.md` already declares `sdk: static`.
