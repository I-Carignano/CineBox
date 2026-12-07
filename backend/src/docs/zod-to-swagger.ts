// Pasa los schemas de Zod que ya validan la API a la forma de Swagger 2.0, así el body y los query params de la
// documentación salen de las mismas reglas que se aplican de verdad (largo, mínimos, enums, campos obligatorios).
// Zod 4 trae z.toJSONSchema(); Swagger 2.0 usa un subconjunto de JSON Schema draft-4, así que se ajustan tres cosas:
//   - "X o null" (anyOf con { type: "null" }) → X con x-nullable: true (Swagger 2.0 no tiene null ni anyOf).
//   - Se saca $schema y el tope 9007199254740991 que Zod pone a los enteros sin máximo.
//   - Las fechas AAAA-MM-DD quedan con format: date, sin el regex larguísimo que agrega Zod.
// Lo que Zod valida con .refine() (ej.: "pasos de 0,5") no tiene forma en JSON Schema: se aclara en la descripción.
import { z } from "zod";

export type SwaggerSchema = Record<string, unknown>;

function clean(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(clean);
  if (!node || typeof node !== "object") return node;

  const schema = { ...(node as SwaggerSchema) };
  delete schema.$schema;
  if (schema.maximum === Number.MAX_SAFE_INTEGER) delete schema.maximum;
  if (schema.minimum === Number.MIN_SAFE_INTEGER) delete schema.minimum;
  if (schema.format === "date") delete schema.pattern;

  // "X o null" → X con x-nullable.
  const options = schema.anyOf as SwaggerSchema[] | undefined;
  if (Array.isArray(options)) {
    const notNull = options.filter((option) => option.type !== "null");
    if (notNull.length === 1 && notNull.length < options.length) {
      delete schema.anyOf;
      return {
        ...(clean(notNull[0]) as SwaggerSchema),
        ...(clean(schema) as SwaggerSchema),
        "x-nullable": true,
      };
    }
  }

  for (const [key, value] of Object.entries(schema)) schema[key] = clean(value);
  return schema;
}

// io: "input" = lo que se manda (antes de los transform y coerce). unrepresentable: "any" = lo que JSON Schema
// no puede expresar queda abierto en vez de tirar error.
export function zodToSwagger(schema: z.ZodType): SwaggerSchema {
  return clean(
    z.toJSONSchema(schema, { target: "draft-4", io: "input", unrepresentable: "any" }),
  ) as SwaggerSchema;
}

// Los filtros de un listado (z.object de la query string) → un parámetro "in: query" por campo. Swagger 2.0 no
// acepta objetos ni arrays en query, y nuestros listados solo usan string, número, booleano ("true"/"false") y enum.
export function zodToQueryParams(
  schema: z.ZodType,
  descriptions: Record<string, string> = {},
): SwaggerSchema[] {
  const json = zodToSwagger(schema);
  const properties = (json.properties ?? {}) as Record<string, SwaggerSchema>;
  const required = (json.required ?? []) as string[];

  return Object.entries(properties).map(([name, property]) => {
    const { "x-nullable": _nullable, ...rest } = property;
    return {
      name,
      in: "query",
      required: required.includes(name) && property.default === undefined,
      ...(descriptions[name] ? { description: descriptions[name] } : {}),
      ...rest,
    };
  });
}
