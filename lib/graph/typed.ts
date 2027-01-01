/**
 * Reading what a cook typed. A guess to fill in a step card, never saved on its
 * own: the cook sees the card and corrects it.
 */
import { ACTIONS } from "../library/actions.ts";
import type { Material, StepDraft } from "./form.ts";
import { UNIT_OPTIONS } from "./measure.ts";

const OTHER_WORDS: Record<string, string> = {
  put: "add", pour: "add", "stir fry": "fry", "stir-fry": "fry", "sautee": "saute", "sauté": "saute",
  cut: "chop", chill: "refrigerate", cover: "rest", beat: "beat",
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** "onions" and "tomatoes" mean the onion and the tomato. */
const singular = (s: string) => s.replace(/(o|ch|sh)es\b/g, "$1").replace(/(?<=[a-z]{2})s\b/g, "");
const has = (text: string, word: string) => new RegExp(`(?<![\\p{L}])${escape(word)}(?![\\p{L}])`, "u").test(text);

export function readStep(sentence: string, available: Material[]): StepDraft {
  let text = sentence.toLowerCase();
  const params: Record<string, string> = {};
  const take = (pattern: RegExp, key: string) => {
    const match = text.match(pattern);
    if (!match) return;
    params[key] = match[1].trim();
    text = text.replace(match[0], " ");
  };
  take(/\b(?:for )?(\d+(?:\.\d+)?(?:\s*(?:-|to)\s*\d+)?\s*(?:seconds?|secs?|minutes?|mins?|hours?|hrs?))\b/, "duration");
  take(/\b(?:on |over |at )?(medium-low|medium-high|low|medium|high) (?:heat|flame)\b/, "heat");
  take(/\bat (\d{2,3})\s*(?:°\s*c?|degrees(?: c)?|c\b)/, "temperature");
  take(/\b(?:until|till) ([^.,;]+)/, "until");

  // The verb said first is the step.
  const verbs: [string, string][] = [
    ...ACTIONS.map((a): [string, string] => [a.name.toLowerCase(), a.id]),
    ...Object.entries(OTHER_WORDS),
  ];
  const action = verbs
    .map(([word, id]) => ({ id, word, at: text.search(new RegExp(`(?<![\\p{L}])${escape(word)}(?![\\p{L}])`, "u")) }))
    .filter((v) => v.at >= 0)
    .sort((a, b) => a.at - b.at || b.word.length - a.word.length)[0]?.id ?? "";

  const said = singular(text);
  const names = available.map((m) => ({ id: m.id, name: singular(m.name.toLowerCase()) }));
  const words = (name: string) => name.split(/[\s-]+/).filter((w) => w.length > 2);
  const items = names
    .filter(({ name }) => has(said, name)
      // "oil" is enough for olive oil when nothing else answers to it.
      || words(name).some((w) => has(said, w) && names.filter((n) => words(n.name).includes(w)).length === 1))
    .map((m) => m.id);
  return { action, items, params };
}

const UNIT_WORDS: Record<string, string> = {
  gram: "g", grams: "g", gm: "g", kilo: "kg", kilos: "kg", litre: "l", litres: "l", liter: "l", liters: "l",
  teaspoon: "tsp", teaspoons: "tsp", tablespoon: "tbsp", tablespoons: "tbsp", cups: "cup", cloves: "clove",
  slices: "slice", pieces: "piece", sprigs: "sprig", handfuls: "handful", bunches: "bunch", cans: "can",
  pinches: "pinch", packets: "packet", sticks: "stick",
};

/** "2 cups rice" is two cups of rice. */
export function readIngredient(typed: string): { name: string; amount: number | null; unit: string } {
  const match = typed.trim().match(/^(\d+\/\d+|\d+(?:\.\d+)?)\s*(.*)$/);
  if (!match) return { name: typed.trim(), amount: null, unit: "" };
  const [top, bottom] = match[1].split("/").map(Number);
  const amount = bottom ? Math.round((top / bottom) * 100) / 100 : top;
  const [first = "", ...rest] = match[2].split(/\s+/);
  const unit = UNIT_WORDS[first.toLowerCase()] ?? (UNIT_OPTIONS.includes(first.toLowerCase()) ? first.toLowerCase() : "");
  const name = (unit ? rest.join(" ") : match[2]).replace(/^of /i, "");
  return { name, amount: amount > 0 ? amount : null, unit };
}
