/**
 * The action library. The graph engine knows nothing about any particular action:
 * to add one, add an entry here.
 */

/** How the inputs are worded. */
export type Pattern =
  | "list" // Mix a, b and c
  | "in" // Sauté solids in the fat or liquid
  | "into" // Fold the first into the rest
  | "onto" // Dust the preparation with the raw ingredients
  | "add"; // Add the new things to what is already cooking

export type ParamDef = {
  id: string;
  label: string;
  type: "text" | "number" | "select";
  options?: string[];
  placeholder?: string;
  /** "{}" is replaced by the value. */
  phrase: string;
  /** Also shown in the minimalist recipe. */
  quick?: boolean;
};

export type ActionDef = {
  id: string;
  name: string;
  category: string;
  description: string;
  pattern: Pattern;
  /** Automatic name of what comes out. "{}" is the main input. */
  output: string;
  params: ParamDef[];
  /** Fewer inputs than this is flagged. */
  minInputs: number;
};

const P = {
  duration: { id: "duration", label: "Time", type: "text", placeholder: "10 minutes", phrase: "for {}", quick: true },
  temperature: { id: "temperature", label: "Temperature (°C)", type: "number", placeholder: "180", phrase: "at {} °C", quick: true },
  heat: { id: "heat", label: "Heat", type: "select", options: ["low", "medium-low", "medium", "medium-high", "high"], phrase: "over {} heat" },
  until: { id: "until", label: "Until", type: "text", placeholder: "golden", phrase: "until {}", quick: true },
  chop: { id: "style", label: "Size", type: "select", options: ["finely", "roughly", "into small pieces", "into large chunks"], phrase: "{}" },
  cut: { id: "style", label: "Style", type: "select", options: ["thinly", "thickly", "into rounds", "into strips", "on the diagonal"], phrase: "{}" },
  layers: { id: "layers", label: "Number of layers", type: "number", placeholder: "2", phrase: "in {} layers", quick: true },
  first: { id: "first", label: "Start with", type: "text", placeholder: "the ladyfingers", phrase: "starting with {}" },
} satisfies Record<string, ParamDef>;

type Row = [name: string, pattern: Pattern, output: string, params: ParamDef[], description: string, minInputs?: number];

const DATA: Record<string, Row[]> = {
  Preparation: [
    ["Wash", "list", "washed {}", [], "Rinse under water to clean."],
    ["Peel", "list", "peeled {}", [], "Remove the skin or outer layer."],
    ["Chop", "list", "chopped {}", [P.chop], "Cut into pieces."],
    ["Dice", "list", "diced {}", [P.chop], "Cut into small cubes."],
    ["Slice", "list", "sliced {}", [P.cut], "Cut into flat pieces."],
    ["Mince", "list", "minced {}", [], "Cut as finely as possible."],
    ["Grate", "list", "grated {}", [], "Shred on a grater."],
    ["Crush", "list", "crushed {}", [], "Press or smash to break down."],
    ["Grind", "list", "ground {}", [P.until], "Reduce to a powder or paste."],
    ["Mash", "list", "mashed {}", [P.until], "Press to a soft pulp."],
    ["Soak", "in", "soaked {}", [P.duration], "Leave covered in liquid."],
    ["Marinate", "in", "marinated {}", [P.duration], "Leave in a seasoned mixture to take on flavour."],
    ["Melt", "list", "melted {}", [P.heat], "Warm a solid until liquid."],
    ["Toast", "list", "toasted {}", [P.heat, P.duration, P.until], "Brown in a dry pan."],
  ],
  Combining: [
    ["Add", "add", "{} mixture", [P.heat, P.duration, P.until], "Put into what is already cooking."],
    ["Mix", "list", "{} mixture", [P.duration, P.until], "Stir together until even."],
    ["Stir in", "into", "{} mixture", [P.until], "Add to a preparation and stir.", 2],
    ["Whisk", "list", "whisked {}", [P.duration, P.until], "Beat briskly to blend and add air."],
    ["Whip", "list", "whipped {}", [P.duration, P.until], "Beat until thick and airy."],
    ["Beat", "list", "beaten {}", [P.duration, P.until], "Stir hard until smooth."],
    ["Fold", "into", "{} mixture", [P.until], "Combine gently, keeping the air in.", 2],
    ["Knead", "list", "{} dough", [P.duration, P.until], "Work a dough until elastic."],
    ["Blend", "list", "blended {}", [P.duration, P.until], "Purée in a blender."],
    ["Dip", "in", "dipped {}", [P.duration], "Put briefly into a liquid.", 2],
  ],
  "Heat-based cooking": [
    ["Sauté", "in", "sautéed {}", [P.heat, P.duration, P.until], "Cook quickly in a little fat."],
    ["Fry", "in", "fried {}", [P.temperature, P.heat, P.duration, P.until], "Cook in hot fat."],
    ["Deep fry", "in", "fried {}", [P.temperature, P.duration, P.until], "Cook submerged in hot oil."],
    ["Temper", "in", "tempering", [P.heat, P.until], "Bloom whole spices in hot fat."],
    ["Boil", "in", "boiled {}", [P.duration, P.until], "Cook in boiling liquid."],
    ["Simmer", "list", "simmered {}", [P.heat, P.duration, P.until], "Cook gently below a boil."],
    ["Pressure cook", "in", "cooked {}", [{ id: "whistles", label: "Whistles", type: "number", placeholder: "3", phrase: "for {} whistles", quick: true }, P.duration], "Cook under pressure."],
    ["Steam", "list", "steamed {}", [P.duration, P.until], "Cook over boiling water."],
    ["Grill", "list", "grilled {}", [P.heat, P.duration, P.until], "Cook over direct heat."],
    ["Reduce", "list", "reduced {}", [P.heat, P.duration, P.until], "Boil down to thicken."],
    ["Heat", "list", "hot {}", [P.heat, P.duration, P.until], "Warm through."],
  ],
  Baking: [
    ["Proof", "list", "proofed {}", [P.duration, P.until], "Leave a dough to rise."],
    ["Bake", "list", "baked {}", [P.temperature, P.duration, P.until], "Cook in the oven."],
    ["Roast", "list", "roasted {}", [P.temperature, P.duration, P.until], "Cook uncovered in dry heat."],
    ["Broil", "list", "broiled {}", [P.duration, P.until], "Brown under the top heat."],
  ],
  Separation: [
    ["Strain", "list", "strained {}", [], "Pour through a sieve."],
    ["Drain", "list", "drained {}", [], "Remove the liquid."],
    ["Sift", "list", "sifted {}", [], "Pass through a sieve to remove lumps."],
    ["Squeeze", "list", "squeezed {}", [], "Press out the juice or water."],
  ],
  Seasoning: [
    ["Season", "onto", "seasoned {}", [], "Add seasoning to taste."],
    ["Sweeten", "onto", "sweetened {}", [], "Add something sweet."],
    ["Rub", "onto", "rubbed {}", [P.duration], "Work a spice mix onto the surface."],
  ],
  "Cooling and resting": [
    ["Rest", "list", "rested {}", [P.duration], "Leave undisturbed."],
    ["Cool", "list", "cooled {}", [P.duration, P.until], "Let come down in temperature."],
    ["Refrigerate", "list", "chilled {}", [P.duration, P.until], "Chill in the fridge."],
    ["Freeze", "list", "frozen {}", [P.duration, P.until], "Put in the freezer."],
  ],
  Assembly: [
    ["Layer", "list", "assembled {}", [P.layers, P.first], "Stack in alternating layers.", 2],
    ["Assemble", "list", "assembled {}", [], "Put the parts together."],
    ["Fill", "onto", "filled {}", [], "Put a filling inside.", 2],
    ["Roll", "list", "rolled {}", [], "Roll out or roll up."],
    ["Shape", "list", "shaped {}", [], "Form by hand or mould."],
    ["Spread", "onto", "{}", [], "Cover a surface evenly."],
  ],
  Finishing: [
    ["Dust", "onto", "dusted {}", [], "Sieve a fine layer over the top."],
    ["Drizzle", "onto", "dressed {}", [], "Pour a thin stream over."],
    ["Garnish", "onto", "garnished {}", [], "Decorate just before serving."],
    ["Toss", "list", "tossed {}", [], "Turn over to coat."],
    ["Serve", "onto", "{}", [], "Bring to the table."],
  ],
};

const slug = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");

export const ACTIONS: ActionDef[] = Object.entries(DATA).flatMap(([category, rows]) =>
  rows.map(([name, pattern, output, params, description, minInputs = 1]) => ({
    id: slug(name), name, category, pattern, output, params, description, minInputs,
  })),
);

export const ACTION_CATEGORIES = Object.keys(DATA);

const BY_ID = new Map(ACTIONS.map((a) => [a.id, a]));

/** A recipe saved with an action that has since been removed still reads. */
export const actionDef = (id: string): ActionDef =>
  BY_ID.get(id) ?? {
    id, name: id.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()), category: "Other",
    description: "", pattern: "list", output: "{}", params: [], minInputs: 1,
  };

export function searchActions(query: string): ActionDef[] {
  const q = slug(query.trim());
  if (!q) return ACTIONS;
  return ACTIONS.filter((a) => a.id.includes(q) || a.description.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(!a.id.startsWith(q)) - Number(!b.id.startsWith(q)));
}
