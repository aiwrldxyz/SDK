/**
 * A small JSON Schema checker for tool inputs. It covers the subset the tools use (types, enums, ranges, lengths, patterns,
 * required and unknown properties, arrays), so a model's arguments are checked before any handler runs, with messages a model
 * can act on.
 *
 * @module
 */
import type { JsonSchema } from "./types.js";

export interface SchemaIssue {
  /** Where, as a JSON pointer-like path: `amountSol`, `chains[1]`. Empty for the top level. */
  path: string;
  message: string;
}

const typeOf = (v: unknown): string => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);

function check(schema: JsonSchema, value: unknown, path: string, out: SchemaIssue[]): void {
  const at = path || "input";
  if (schema.enum && !schema.enum.includes(value as never)) {
    out.push({ path, message: `${at} must be one of ${schema.enum.map((e) => JSON.stringify(e)).join(", ")}.` });
    return;
  }
  switch (schema.type) {
    case undefined:
      return;
    case "object": {
      if (typeOf(value) !== "object") {
        out.push({ path, message: `${at} must be an object.` });
        return;
      }
      const obj = value as Record<string, unknown>;
      for (const key of schema.required ?? []) if (obj[key] === undefined) out.push({ path: join(path, key), message: `${join(path, key)} is required.` });
      for (const [key, v] of Object.entries(obj)) {
        const sub = schema.properties?.[key];
        if (!sub) {
          if (schema.additionalProperties === false) out.push({ path: join(path, key), message: `${join(path, key)} isn't a known field.` });
          continue;
        }
        if (v !== undefined) check(sub, v, join(path, key), out);
      }
      return;
    }
    case "array": {
      if (!Array.isArray(value)) {
        out.push({ path, message: `${at} must be an array.` });
        return;
      }
      if (schema.minItems !== undefined && value.length < schema.minItems) out.push({ path, message: `${at} needs at least ${schema.minItems} items.` });
      if (schema.maxItems !== undefined && value.length > schema.maxItems) out.push({ path, message: `${at} takes at most ${schema.maxItems} items.` });
      if (schema.items) value.forEach((v, i) => check(schema.items!, v, `${path}[${i}]`, out));
      return;
    }
    case "string": {
      if (typeof value !== "string") {
        out.push({ path, message: `${at} must be a string.` });
        return;
      }
      if (schema.minLength !== undefined && value.length < schema.minLength) out.push({ path, message: `${at} needs at least ${schema.minLength} characters.` });
      if (schema.maxLength !== undefined && value.length > schema.maxLength) out.push({ path, message: `${at} takes at most ${schema.maxLength} characters.` });
      if (schema.pattern !== undefined && !new RegExp(schema.pattern).test(value)) out.push({ path, message: `${at} doesn't look right (${schema.description ?? schema.pattern}).` });
      return;
    }
    case "number":
    case "integer": {
      if (typeof value !== "number" || !Number.isFinite(value)) {
        out.push({ path, message: `${at} must be a number.` });
        return;
      }
      if (schema.type === "integer" && !Number.isInteger(value)) out.push({ path, message: `${at} must be a whole number.` });
      if (schema.minimum !== undefined && value < schema.minimum) out.push({ path, message: `${at} must be at least ${schema.minimum}.` });
      if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) out.push({ path, message: `${at} must be above ${schema.exclusiveMinimum}.` });
      if (schema.maximum !== undefined && value > schema.maximum) out.push({ path, message: `${at} must be at most ${schema.maximum}.` });
      return;
    }
    case "boolean":
      if (typeof value !== "boolean") out.push({ path, message: `${at} must be true or false.` });
      return;
    case "null":
      if (value !== null) out.push({ path, message: `${at} must be null.` });
      return;
  }
}

const join = (path: string, key: string) => (path ? `${path}.${key}` : key);

/** Every way `value` breaks `schema`. Empty when it fits. */
export function validateInput(schema: JsonSchema, value: unknown): SchemaIssue[] {
  const out: SchemaIssue[] = [];
  check(schema, value, "", out);
  return out;
}

/**
 * Whether a schema is one this package can hand to every provider: an object at the top, every property described, `required`
 * naming only known properties, and only the keywords above. Returns the problems, empty when it is fine.
 */
export function lintSchema(schema: JsonSchema, path = ""): string[] {
  const out: string[] = [];
  const known = new Set(["type", "description", "properties", "required", "additionalProperties", "items", "enum", "minimum", "maximum", "exclusiveMinimum", "minLength", "maxLength", "pattern", "minItems", "maxItems", "default"]);
  for (const k of Object.keys(schema)) if (!known.has(k)) out.push(`${path || "schema"}: unsupported keyword ${k}`);
  if (schema.type === "object") {
    for (const r of schema.required ?? []) if (!schema.properties?.[r]) out.push(`${path || "schema"}: required ${r} has no property`);
    for (const [k, sub] of Object.entries(schema.properties ?? {})) {
      if (!sub.description) out.push(`${join(path, k)}: no description`);
      out.push(...lintSchema(sub, join(path, k)));
    }
  }
  if (schema.type === "array" && schema.items) out.push(...lintSchema(schema.items, `${path}[]`));
  if (schema.pattern !== undefined) {
    try {
      new RegExp(schema.pattern);
    } catch {
      out.push(`${path || "schema"}: bad pattern`);
    }
  }
  return out;
}
