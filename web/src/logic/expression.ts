import { cvFromSd, sdFromCv } from "./math.ts";

const FUNCTIONS: Record<string, (x: number) => number> = {
  get_sd_from_cv: sdFromCv,
  get_cv_from_sd: cvFromSd,
  exp: Math.exp,
  log: Math.log,
  sqrt: Math.sqrt,
};

/**
 * Evaluate an arithmetic expression from the model registry, e.g.
 * "13.7 * (renal_value/111.7)^0.725". Supports + - * / ^, parentheses, the
 * functions above and named variables, optionally written `biological$name`.
 * Precedence follows R. Anything else throws, so a typo cannot silently
 * produce a clearance.
 */
export function evaluateExpression(source: string, variables: Record<string, number>): number {
  const tokens = source.match(/\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|[A-Za-z_][\w$]*|\S/g) ?? [];
  let position = 0;

  const fail = (): never => {
    throw new Error(`Invalid model expression "${source}" near "${tokens[position] ?? "end"}".`);
  };
  const accept = (token: string): boolean => {
    if (tokens[position] !== token) return false;
    position++;
    return true;
  };
  const expect = (token: string): void => {
    if (!accept(token)) fail();
  };

  const sum = (): number => {
    let value = product();
    for (;;) {
      if (accept("+")) value += product();
      else if (accept("-")) value -= product();
      else return value;
    }
  };
  const product = (): number => {
    let value = unary();
    for (;;) {
      if (accept("*")) value *= unary();
      else if (accept("/")) value /= unary();
      else return value;
    }
  };
  const unary = (): number => {
    if (accept("-")) return -unary();
    if (accept("+")) return unary();
    return power();
  };
  // ^ binds tighter than unary minus on its left, and is right-associative.
  const power = (): number => {
    const base = atom();
    return accept("^") ? base ** unary() : base;
  };
  const atom = (): number => {
    const token = tokens[position] ?? fail();
    if (accept("(")) {
      const value = sum();
      expect(")");
      return value;
    }
    if (/^[\d.]/.test(token) && Number.isFinite(Number(token))) {
      position++;
      return Number(token);
    }
    if (Object.hasOwn(FUNCTIONS, token)) {
      position++;
      expect("(");
      const value = FUNCTIONS[token]!(sum());
      expect(")");
      return value;
    }
    const name = token.replace(/^biological\$/, "");
    if (Object.hasOwn(variables, name)) {
      position++;
      return variables[name]!;
    }
    return fail();
  };

  const result = sum();
  if (position < tokens.length) fail();
  return result;
}
