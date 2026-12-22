/**
 * Lets the model editor save its changes. Only exists in the local development
 * server (`npm run models`): the published site is static and has no editor.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { join } from "node:path";
import type { Plugin } from "vite";
import type { ModelDocumentation } from "../src/logic/documentation.ts";
import type { ModelDefinition } from "../src/logic/model.ts";
import { validateDefinition } from "../src/logic/validate.ts";

export interface ModelKey {
  drug: string;
  model: string;
}
export interface SaveRequest {
  /** The model being edited, or null for a new one */
  original: ModelKey | null;
  definition: ModelDefinition;
  documentation: ModelDocumentation;
}

const same = (a: ModelKey, b: ModelKey) => a.drug === b.drug && a.model === b.model;

/** Keep exactly one default model for a drug that still has models. */
function withOneDefault(models: ModelDefinition[], drug: string, preferred?: ModelDefinition): ModelDefinition[] {
  const siblings = models.filter((m) => m.drug === drug);
  const chosen = preferred?.is_default ? preferred : (siblings.find((m) => m.is_default) ?? siblings.find((m) => m !== preferred) ?? preferred);
  return models.map((m) => (m.drug === drug ? { ...m, is_default: m === chosen } : m));
}

export function saveDefinition(models: ModelDefinition[], original: ModelKey | null, definition: ModelDefinition): ModelDefinition[] {
  const error = Object.values(validateDefinition(definition))[0];
  if (error) throw new Error(error);
  if (original && !models.some((m) => same(m, original))) throw new Error("This model no longer exists: reload the page.");
  const others = models.filter((m) => !(original && same(m, original)));
  if (others.some((m) => same(m, definition))) throw new Error(`${definition.drug} already has a model named ${definition.model}.`);

  const all = [...others, definition].sort((a, b) => a.drug.localeCompare(b.drug, "en") || a.model.localeCompare(b.model, "en"));
  const updated = withOneDefault(all, definition.drug, definition);
  return original && original.drug !== definition.drug ? withOneDefault(updated, original.drug) : updated;
}

export function deleteDefinition(models: ModelDefinition[], key: ModelKey): ModelDefinition[] {
  if (!models.some((m) => same(m, key))) throw new Error("This model no longer exists: reload the page.");
  return withOneDefault(models.filter((m) => !same(m, key)), key.drug);
}

const slug = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const documentationName = (key: ModelKey) => `${slug(key.drug)}__${slug(key.model)}.json`;

/** One copy of the model files: a registry and a folder of documentation. */
class ModelFiles {
  readonly registry: string;
  readonly documentation: string;
  constructor(folder: string) {
    this.registry = join(folder, "model-registry.json");
    this.documentation = join(folder, "documentation");
  }
  read(): ModelDefinition[] {
    return JSON.parse(readFileSync(this.registry, "utf8"));
  }
  /** Keep the line endings of the file, for readable Git diffs. */
  private write(path: string, value: unknown): void {
    const text = JSON.stringify(value, null, 2) + "\n";
    const isCrlf = existsSync(path) && readFileSync(path, "utf8").includes("\r\n");
    writeFileSync(path, isCrlf ? text.replaceAll("\n", "\r\n") : text);
  }
  writeRegistry(models: ModelDefinition[]): void {
    this.write(this.registry, models);
  }
  /** Existing files may differ from the expected name by their case. */
  private documentationPath(key: ModelKey): string {
    const name = documentationName(key);
    const existing = existsSync(this.documentation) && readdirSync(this.documentation).find((file) => file.toLowerCase() === name);
    return join(this.documentation, existing || name);
  }
  saveDocumentation(original: ModelKey | null, documentation: ModelDocumentation): void {
    mkdirSync(this.documentation, { recursive: true });
    const source = this.documentationPath(original ?? documentation);
    const target = this.documentationPath(documentation);
    // Keep fields that the editor does not know, such as the R version's "Abstract".
    const previous = existsSync(source) ? JSON.parse(readFileSync(source, "utf8")) : {};
    this.write(target, { ...previous, ...documentation });
    if (source !== target) rmSync(source, { force: true });
  }
  deleteDocumentation(key: ModelKey): void {
    rmSync(this.documentationPath(key), { force: true });
  }
}

/** Save to every folder that has a registry: `web/`, and `app/` while the R version exists. */
export function createStore(folders: string[]) {
  const copies = folders.map((folder) => new ModelFiles(folder)).filter((files) => existsSync(files.registry));
  // Compute every result before writing, so that an error leaves all files unchanged.
  const update = (change: (models: ModelDefinition[]) => ModelDefinition[]) => {
    const results = copies.map((files) => change(files.read()));
    copies.forEach((files, index) => files.writeRegistry(results[index]!));
  };
  return {
    save({ original, definition, documentation }: SaveRequest): void {
      if (!slug(definition.drug) || !slug(definition.model)) throw new Error("The drug and model names need letters or digits.");
      if (!same(definition, documentation)) throw new Error("The model and its documentation have different names.");
      update((models) => saveDefinition(models, original, definition));
      for (const files of copies) files.saveDocumentation(original, documentation);
    },
    delete(key: ModelKey): void {
      update((models) => deleteDefinition(models, key));
      for (const files of copies) files.deleteDocumentation(key);
    },
  };
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  let body = "";
  for await (const chunk of request) body += chunk;
  return JSON.parse(body);
}

export function modelStore(folders: string[]): Plugin {
  return {
    name: "model-store",
    apply: "serve",
    // The editor reloads the page itself, once everything is saved.
    hotUpdate: {
      order: "post",
      handler: ({ file }) => (folders.some((folder) => file.startsWith(folder.replaceAll("\\", "/"))) ? [] : undefined),
    },
    configureServer(server) {
      const store = createStore(folders);
      server.middlewares.use("/__models", async (request, response) => {
        const reply = (status: number, body: object) => {
          response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
        };
        // Another website open in the same browser must not be able to edit the models.
        const { origin, host } = request.headers;
        const isSamePage = origin !== undefined && URL.canParse(origin) && new URL(origin).host === host;
        if (!isSamePage || !request.headers["content-type"]?.startsWith("application/json")) {
          return reply(403, { error: "Forbidden" });
        }
        try {
          if (request.method === "PUT") store.save((await readJson(request)) as SaveRequest);
          else if (request.method === "DELETE") store.delete((await readJson(request)) as ModelKey);
          else return reply(405, { error: "Method not allowed" });
          // Do not wait for the file watcher: the page reloads as soon as it gets the answer.
          server.moduleGraph.invalidateAll();
          reply(200, {});
        } catch (error) {
          reply(400, { error: error instanceof Error ? error.message : String(error) });
        }
      });
    },
  };
}
