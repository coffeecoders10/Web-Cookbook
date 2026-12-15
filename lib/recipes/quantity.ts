import type { Ingredient } from "./types";

/** Parsing, scaling and printing ingredient quantities. Pure; runs on both sides. */

// canonical unit -> [plural, ...other spellings]
const UNITS: Record<string, [string, ...string[]]> = {
  g: ["g", "gm", "gms", "gram", "grams"],
  kg: ["kg", "kgs", "kilo", "kilos", "kilogram", "kilograms"],
  mg: ["mg"],
  ml: ["ml", "millilitre", "millilitres", "milliliter", "milliliters"],
  l: ["l", "litre", "litres", "liter", "liters"],
  tsp: ["tsp", "tsps", "teaspoon", "teaspoons"],
  tbsp: ["tbsp", "tbsps", "tbs", "tablespoon", "tablespoons"],
  cup: ["cups"],
  oz: ["oz", "ounce", "ounces"],
  "fl oz": ["fl oz"],
  lb: ["lb", "lbs", "pound", "pounds"],
  cm: ["cm"],
  inch: ["inches"],
  pinch: ["pinches"],
  dash: ["dashes"],
  clove: ["cloves"],
  slice: ["slices"],
  can: ["cans", "tin", "tins"],
  sprig: ["sprigs"],
  handful: ["handfuls"],
  bunch: ["bunches"],
  piece: ["pieces"],
  stick: ["sticks"],
  packet: ["packets"],
};

const UNIT_LOOKUP = new Map<string, string>(
  Object.entries(UNITS).flatMap(([unit, spellings]) =>
    [unit, ...spellings].map((s): [string, string] => [s, unit]),
  ),
);

const DECIMAL_UNITS = new Set(["g", "mg", "ml", "cm", "kg", "l"]);

const VULGAR: Record<string, string> = {
  "¼": "1/4", "½": "1/2", "¾": "3/4", "⅓": "1/3", "⅔": "2/3",
  "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8",
};

const NUMBER = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?|[.,]\d+)`;
const QUANTITY = String.raw`(${NUMBER})(?:\s*(?:-|–|to)\s*(${NUMBER}))?`;
// A number glued to anything but a letter ("2%", "7-up") is part of the name.
const LEADING = new RegExp(String.raw`^${QUANTITY}(?=\s|[a-zA-Z]|$)\s*(.*)$`);
const TRAILING = new RegExp(String.raw`^(.+?)\s*(?:—|–|:|\s-\s)\s*${QUANTITY}\s*([a-zA-Z. ]*)$`);
const QUALIFIER =
  /^(.+?)(?:\s*[,—–:]\s*|\s+-\s+|\s+\(|\s+)(to taste|as needed|as required|to serve|for serving|for garnish|for dusting|optional)\)?$/i;

function toNumber(text: string): number | null {
  const [whole, fraction] = text.includes("/")
    ? text.includes(" ") ? text.split(/\s+/) : ["0", text]
    : [text, undefined];
  let value = Number(whole.replace(",", "."));
  if (fraction) {
    const [n, d] = fraction.split("/").map(Number);
    value += n / d;
  }
  return Number.isFinite(value) && value > 0 && value <= 100000 ? value : null;
}

function splitUnit(rest: string): { unit: string; name: string } {
  const words = rest.split(" ").filter(Boolean);
  for (const size of [2, 1]) {
    const candidate = words.slice(0, size).join(" ").toLowerCase().replace(/\./g, "");
    const unit = UNIT_LOOKUP.get(candidate);
    if (unit && words.length > size) {
      const name = words.slice(size).join(" ").replace(/^of\s+/i, "");
      return { unit, name };
    }
  }
  return { unit: "", name: rest };
}

export type ParsedLine = Pick<Ingredient, "name" | "amount" | "amountMax" | "unit" | "qualifier">;

/** "60 g mascarpone", "mascarpone — 60 g", "salt, to taste". Amounts are as typed. */
export function parseLine(input: string): ParsedLine {
  let line = input
    .replace(/[¼½¾⅓⅔⅛⅜⅝⅞]/g, (c) => ` ${VULGAR[c]}`)
    .replace(/^\s*(?:[-•*]|\d+[.)])\s+/, "")
    .replace(/\s+/g, " ")
    .trim();

  let qualifier = "";
  const q = QUALIFIER.exec(line);
  if (q) {
    line = q[1];
    qualifier = q[2].toLowerCase();
  }

  const plain = { name: line, amount: null, amountMax: null, unit: "", qualifier };

  const lead = LEADING.exec(line);
  if (lead) {
    const amount = toNumber(lead[1]);
    const { unit, name } = splitUnit(lead[3]);
    if (amount === null || !name) return plain;
    const max = lead[2] ? toNumber(lead[2]) : null;
    return { name, unit, qualifier, amount, amountMax: max && max > amount ? max : null };
  }

  const trail = TRAILING.exec(line);
  if (trail) {
    const amount = toNumber(trail[2]);
    const word = trail[4].trim().toLowerCase().replace(/\./g, "");
    const unit = word ? UNIT_LOOKUP.get(word) : "";
    if (amount !== null && unit !== undefined) {
      const max = trail[3] ? toNumber(trail[3]) : null;
      return { name: trail[1], unit, qualifier, amount, amountMax: max && max > amount ? max : null };
    }
  }

  return plain;
}

const FRACTIONS: [number, string][] = [
  [0, ""], [1 / 8, "⅛"], [1 / 4, "¼"], [1 / 3, "⅓"], [1 / 2, "½"],
  [2 / 3, "⅔"], [3 / 4, "¾"], [1, ""],
];

const trimNumber = (value: number, places: number) => String(Number(value.toFixed(places)));

/** A number a cook can act on: rounded grams, spoon fractions. */
export function formatNumber(value: number, unit: string): string {
  if (DECIMAL_UNITS.has(unit)) {
    if (unit === "kg" || unit === "l") return trimNumber(value, 2);
    if (value >= 10) return trimNumber(value, 0);
    return value >= 1 ? trimNumber(value, 1) : trimNumber(value, 2);
  }
  if (value >= 20) return trimNumber(value, 0);
  const whole = Math.floor(value);
  const rest = value - whole;
  const [near, glyph] = FRACTIONS.reduce((best, f) =>
    Math.abs(f[0] - rest) < Math.abs(best[0] - rest) ? f : best,
  );
  const total = whole + near;
  if (total === 0 || Math.abs(near - rest) > 0.05) return trimNumber(value, 2);
  if (!glyph) return String(total);
  return whole ? `${whole} ${glyph}` : glyph;
}

// The first spelling of each unit is its plural; abbreviations list themselves.
const unitLabel = (unit: string, value: number) => (value > 1 ? (UNITS[unit]?.[0] ?? unit) : unit);

/** The quantity column of a recipe, scaled to `servings`. */
export function formatQuantity(ingredient: Ingredient, servings: number): string {
  if (ingredient.amount === null) return "";
  const low = ingredient.amount * servings;
  const high = ingredient.amountMax === null ? null : ingredient.amountMax * servings;
  const number =
    formatNumber(low, ingredient.unit) +
    (high === null ? "" : `–${formatNumber(high, ingredient.unit)}`);
  return ingredient.unit ? `${number} ${unitLabel(ingredient.unit, high ?? low)}` : number;
}

/** Exact inverse of parseLine, so editing a recipe never drifts its quantities. */
export function toLine(ingredient: Ingredient, servings: number): string {
  const exact = (perServing: number) => {
    const value = perServing * servings;
    const whole = Math.floor(value + 1e-9);
    const rest = value - whole;
    for (const d of [2, 3, 4, 8]) {
      const n = Math.round(rest * d);
      if (n > 0 && n < d && Math.abs(rest - n / d) < 1e-6) {
        return whole ? `${whole} ${n}/${d}` : `${n}/${d}`;
      }
    }
    return trimNumber(value, 4);
  };

  const parts: string[] = [];
  if (ingredient.amount !== null) {
    const max = ingredient.amountMax;
    parts.push(exact(ingredient.amount) + (max === null ? "" : `-${exact(max)}`));
    if (ingredient.unit) {
      parts.push(unitLabel(ingredient.unit, (max ?? ingredient.amount) * servings));
    }
  }
  parts.push(ingredient.name);
  const line = parts.join(" ");
  return ingredient.qualifier ? `${line}, ${ingredient.qualifier}` : line;
}
