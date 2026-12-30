import { toneOf } from "@/lib/recipes/search";

/** Flat drawings, chosen by what the recipe calls itself. The colour is its divider's. */
const ART: [RegExp, React.ReactNode][] = [
  [/bread|loaf|bun|roll|focaccia|toast/, <><path className="fill" d="M8 30c-4-12 8-18 24-18s28 6 24 18v20H8z" /><path d="M22 20l-5 10M34 20l-5 10M46 20l-5 10" /></>],
  [/soup|stew|broth|dal|curry|ramen|noodle/, <><path className="fill" d="M8 30h48c0 16-10 24-24 24S8 46 8 30z" /><path d="M22 22c-4-5 4-7 0-12M34 22c-4-5 4-7 0-12M46 22c-4-5 4-7 0-12" /></>],
  [/cake|tiramisu|dessert|sweet|tart|pie|pudding|cookie/, <><path className="fill" d="M8 34l42-14 6 12v20H8z" /><path d="M8 34h48M8 43h48" /><circle className="fill" cx="44" cy="15" r="6" /></>],
  [/salad|veg|green|herb|pesto/, <><path className="fill" d="M12 52C8 28 26 10 56 10c0 28-18 46-44 42z" /><path d="M12 52C24 38 34 30 46 20" /></>],
  [/fish|prawn|shrimp|seafood|salmon|tuna/, <><path className="fill" d="M6 32c12-18 32-18 42 0-10 18-30 18-42 0z" /><path className="fill" d="M48 32l12-12v24z" /><circle cx="18" cy="29" r="2" /></>],
  [/egg|omelet|breakfast|frittata/, <><path className="fill" d="M10 34c0-16 12-24 26-22s22 14 18 26-18 18-30 14S10 44 10 34z" /><circle cx="32" cy="32" r="9" /></>],
  [/drink|coffee|tea|juice|smoothie|cocktail|lassi/, <><path className="fill" d="M14 18h30v26a10 10 0 0 1-10 10H24a10 10 0 0 1-10-10z" /><path d="M44 24h5a8 8 0 0 1 0 16h-5M8 58h42" /></>],
];
const POT = <><path className="fill" d="M12 28h40v18a8 8 0 0 1-8 8H20a8 8 0 0 1-8-8z" /><path d="M6 28h52M25 20h14M32 20v8M6 36h6M52 36h6" /></>;

export function CardArt({ title, tags, className }: { title: string; tags: string[]; className?: string }) {
  const words = [title, ...tags].join(" ").toLowerCase();
  const drawing = ART.find(([pattern]) => pattern.test(words))?.[1] ?? POT;
  return (
    <svg className={`card-art ${className ?? ""}`} data-tone={toneOf(tags[0] ?? title)} viewBox="0 0 64 64" aria-hidden>
      {drawing}
    </svg>
  );
}
