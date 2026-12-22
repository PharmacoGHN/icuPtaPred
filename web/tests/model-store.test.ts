import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createStore } from "../scripts/model-store.ts";
import type { ModelDocumentation } from "../src/logic/documentation.ts";
import type { ModelDefinition } from "../src/logic/model.ts";

const definition = (model: string, changes: Partial<ModelDefinition> = {}): ModelDefinition => ({
  drug: "Meropenem", model, is_default: false, is_not_available: false, availability_message: null, dose_increment: 0.5,
  max_dose: 20, toxicity_threshold: 45, fu: 0.98, renal_metric: "cg_tbw", renal_formula: "Cockcroft-Gault (TBW)",
  clearance_expr: "10 * renal_value / 100", eta_cl_expr: "0.3", ...changes,
});
const documentation = (d: ModelDefinition, Title = "Title"): ModelDocumentation => ({
  drug: d.drug, model: d.model, Title, Authors: "", Year: "", Journal: "", DOI: "", URL: "", Abstract_Introduction: "",
  Abstract_Methods: "", Abstract_Results: "", Abstract_Conclusions: "", Clearance_Formula: "", Model_Description: "",
  Population_Studied: "",
});

describe("model store", () => {
  let root: string;
  let folders: string[];
  const read = (folder: string): ModelDefinition[] => JSON.parse(readFileSync(join(folder, "model-registry.json"), "utf8"));
  const save = (d: ModelDefinition, original: string | null = null) => createStore(folders).save({
    original: original === null ? null : { drug: "Meropenem", model: original }, definition: d, documentation: documentation(d),
  });

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "model-store-"));
    folders = [join(root, "web"), join(root, "r-app"), join(root, "missing")];
    for (const folder of folders.slice(0, 2)) {
      mkdirSync(join(folder, "documentation"), { recursive: true });
      const text = JSON.stringify([definition("A_2020", { is_default: true }), definition("B_2021")], null, 2) + "\n";
      writeFileSync(join(folder, "model-registry.json"), text.replaceAll("\n", "\r\n"));
      writeFileSync(join(folder, "documentation", "Meropenem__a-2020.json"), JSON.stringify({ Abstract: "kept" }));
    }
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("edits a model in every existing copy, and keeps line endings and unknown fields", () => {
    save(definition("A_2020", { is_default: true, fu: 0.5 }), "A_2020");
    for (const folder of folders.slice(0, 2)) {
      expect(read(folder)[0]!.fu).toBe(0.5);
      expect(readFileSync(join(folder, "model-registry.json"), "utf8")).toMatch(/^\[\r\n/);
      const files = readdirSync(join(folder, "documentation"));
      expect(files).toEqual(["Meropenem__a-2020.json"]);
      expect(JSON.parse(readFileSync(join(folder, "documentation", files[0]!), "utf8"))).toMatchObject({ Abstract: "kept", Title: "Title" });
    }
    expect(existsSync(folders[2]!)).toBe(false);
  });
  it("adds models in order, with a single default", () => {
    save(definition("AB_2020", { is_default: true }));
    expect(read(folders[0]!).map((m) => [m.model, m.is_default])).toEqual([["A_2020", false], ["AB_2020", true], ["B_2021", false]]);
  });
  it("moves the default when it is unticked or deleted", () => {
    save(definition("A_2020"), "A_2020");
    expect(read(folders[0]!).map((m) => m.is_default)).toEqual([false, true]);
    createStore(folders).delete({ drug: "Meropenem", model: "B_2021" });
    expect(read(folders[0]!).map((m) => [m.model, m.is_default])).toEqual([["A_2020", true]]);
  });
  it("renames a model with its documentation", () => {
    save(definition("C_2022"), "A_2020");
    expect(read(folders[0]!).map((m) => m.model)).toEqual(["B_2021", "C_2022"]);
    expect(readdirSync(join(folders[0]!, "documentation"))).toEqual(["meropenem__c-2022.json"]);
  });
  it.each([
    ["a name already used", definition("B_2021"), null, "already has a model"],
    ["renaming onto another model", definition("B_2021"), "A_2020", "already has a model"],
    ["a formula with a typo", definition("D_2023", { clearance_expr: "10 * renal_valu" }), null, "Invalid model expression"],
    ["a name without letters or digits", definition("../"), null, "need letters or digits"],
    ["a model that no longer exists", definition("Z_1999"), "Z_1999", "no longer exists"],
  ])("refuses %s and changes nothing", (_, d, original, error) => {
    const before = readFileSync(join(folders[0]!, "model-registry.json"), "utf8");
    expect(() => save(d, original)).toThrow(error);
    expect(readFileSync(join(folders[0]!, "model-registry.json"), "utf8")).toBe(before);
    expect(readdirSync(join(folders[0]!, "documentation"))).toEqual(["Meropenem__a-2020.json"]);
  });
});
