# Clearance formulas to check

For each model, the app stores a formula **used in the calculations** (`model-registry.json`) and a published formula **displayed** in the Model Library (`documentation/*.json`). This review compares the two for all 18 models.

Reviewed on 2026-12-22. No value has been changed. The R app and the web version share the same formulas, so both are affected.

**Evidence levels**
- **Full text:** the article was read (Zahr 2022 and Buning 2021 only).
- **Abstract:** the abstract stored in the app settles the question.
- **To check:** the article must be opened. The other publisher pages could not be read automatically.

## 1. Calculation errors, confirmed or likely

| Done | Model | Used in the calculations | Published or displayed | Effect | Evidence |
|---|---|---|---|---|---|
| [ ] | **Meropenem, Fukumoto 2023** | **1.35** × (CLcr/87.6)^0.67 | **13.5** × (CLcr/87.6)^0.67 | If 13.5 is right, concentrations are shown **10 times too high**: an inadequate dose looks sufficient | To check. The other meropenem models have a typical clearance of 7 to 14 L/h, which supports 13.5 |
| [ ] | **Cefiderocol, Zahr 2022** (default) | 7.38 × (CKD-EPI/100)^**0.467** | 7.38 × (CKD-EPI/100)^**0.426** | Clearance 5% too low at 30 mL/min, identical at 100 | **Full text: 0.426 is right.** 0.467 is the between-patient variability, probably copied into the wrong place |
| [ ] | **Cefepime, Barreto 2023** (default) | Between-patient variability: SD **0.24** | The abstract gives "7.84 (0.24) L/h" as mean (**standard error**) | A standard error is not a between-patient variability. The probability interval, CFR and toxicity risk could all be wrong | To check: find the between-patient variability of clearance |
| [ ] | **Cefepime, An 2023** | **0.526 +** 2 × CLcr/54 | 2 × (CLcr/54)**^0.75** | Used clearance is 26% higher at 54 mL/min and 33% higher at 100 | To check: these are two different equations |

## 2. Display errors: the calculation looks right

| Done | Model | Used in the calculations | Displayed | Evidence |
|---|---|---|---|---|
| [ ] | Ceftazidime, Buning 2021 (default) | exponent 0.772 | exponent 0.72 | **Full text: 0.772 is right.** The 36% variability is also right. The trauma factor is 1.99, displayed as 2 |
| [ ] | Meropenem, Minichmayr 2018 | 7.71 × (1 + 0.00924 × (CLcr − 80)) | 9.25 × (1 + 0.00977 × (CLcr − 80)) | **Abstract: 7.71 L/h at 80 mL/min.** The displayed values are those of Ehrmann 2019. The slope 0.00924 is still to check |
| [ ] | Cefepime, Barreto 2023 (default) | eGFR / 120 | eGFR / 7.2 | Same thing in other units: 120 mL/min = 7.2 L/h. State the unit in the displayed formula |
| [ ] | Piperacillin, Sukarnjanaset 2019 | MAP term left out | … + (0.05 **+** (MAP − 68)) | Probably 0.05 **×** (MAP − 68). To check |
| [ ] | Meropenem, Huang 2025 | exponent 0.629 | `^0.629` displays as an exponent of 0 followed by ".629" | Write `^{0.629}` |

## 3. Assumptions to confirm

| Done | Model | Question |
|---|---|---|
| [ ] | **Piperacillin, Klastrup 2020** (default) | The abstract says the model was built on **unbound** concentrations. If its clearance is for unbound drug, applying the free fraction (0.81) corrects twice, and the total threshold (157 mg/L) is compared with a free concentration. The documentation also mentions a free fraction of 0.7 |
| [ ] | **Cefepime, An 2023** | The documentation gives the population as **"Pediatric intensive care patients"**. Is the model appropriate for adults, or is the description wrong? |
| [ ] | Meropenem, Huang 2025 | The factor for augmented renal clearance (e^0.305, or +36% clearance) is not applied. Concentrations are overestimated for these patients. The abstract gives a clearance of 9.69 L/h, the app uses 9.77 |
| [ ] | Cefepime, Barreto 2023 (default) | The abstract gives eGFR in mL/min. The app uses CKD-EPI in mL/min/1.73 m². Should it be adjusted to the patient's body surface area? |
| [ ] | Meropenem, Kees 2016 | The abstract found the best association with **measured** creatinine clearance. The app uses Cockcroft-Gault |
| [ ] | Ceftolozane, Chandorkar 2015 | The infection factor (1.215, displayed as 1.22) is always applied |
| [ ] | Ceftolozane, Zhang 2021 | The factors for urinary infection, intra-abdominal infection and end-stage renal disease are not applied |
| [ ] | Cefiderocol, Zahr 2022 (default) | The published clearance is for **free** drug, so a free fraction of 1 is right and results are always free concentrations. The article is inconsistent about the reference value: 100 in the equation, 90 in the abstract |

## 4. No difference found

The used and displayed formulas agree for Cojutti 2024, Launay 2024, Ehrmann 2019, Gijsen 2021, Lan 2022 and Udy 2015. Their variability, free fraction and toxicity threshold were not checked against the articles.

## 5. Not specific to a model

- [ ] **CKD-EPI 2021** uses 0.993^age and 1.018 for women. The published equation uses 0.9938 and 1.012. No model uses this formula today, so no result is affected.
- [ ] **`Zhar_2022`** should be spelled `Zahr_2022`.

## Articles

| Model | Link |
|---|---|
| An 2023 | <https://pubmed.ncbi.nlm.nih.gov/37071586/> |
| Barreto 2023 | <https://pubmed.ncbi.nlm.nih.gov/37882514/> |
| Buning 2021 | <https://www.mdpi.com/2079-6382/10/6/612> |
| Chandorkar 2015 | <https://pubmed.ncbi.nlm.nih.gov/25196976/> |
| Fukumoto 2023 | <https://pubmed.ncbi.nlm.nih.gov/36253888/> |
| Huang 2025 | <https://doi.org/10.1016/j.xphs.2024.09.011> |
| Kees 2016 | <https://doi.org/10.1002/jcph.600> |
| Klastrup 2020 | <https://journals.asm.org/doi/10.1128/aac.02556-19> |
| Minichmayr 2018 | <https://pubmed.ncbi.nlm.nih.gov/29425283/> |
| Sukarnjanaset 2019 | <https://pubmed.ncbi.nlm.nih.gov/30963365/> |
| Zahr 2022 | <https://www.mdpi.com/1999-4923/14/12/2786> |
| Zhang 2021 | <https://doi.org/10.1002/jcph.1733> |

## Correct a model

In the `web/` folder, run `npm run models`. Select the model, click **Edit**, and save. While the R app exists, the change is written to both versions.
