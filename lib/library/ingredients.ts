/**
 * The ingredient library. Data only: add a line to add an ingredient.
 * `Name|alias, alias`. A leading "~" marks a liquid (things get dipped or cooked in it).
 */

const DATA: Record<string, string> = {
  Vegetables: `Onion|pyaz, pyaaz;Red onion;Spring onion|scallion, green onion;Shallot;Garlic|lahsun, lehsun;Ginger|adrak;Tomato|tamatar;Cherry tomatoes;Potato|aloo, alu;Sweet potato|shakarkand;Carrot|gajar;Celery;Cucumber|kheera;Bell pepper|capsicum, shimla mirch;Green chilli|hari mirch, green chili;Red chilli;Eggplant|brinjal, aubergine, baingan;Okra|bhindi, ladies finger;Cauliflower|gobi, phool gobhi;Broccoli;Cabbage|patta gobhi;Spinach|palak;Kale;Lettuce;Zucchini|courgette;Pumpkin|kaddu;Bottle gourd|lauki, doodhi;Bitter gourd|karela;Ridge gourd|turai;Ash gourd;Green peas|matar, mutter;French beans|green beans;Mushrooms;Corn|sweetcorn, maize, bhutta;Beetroot|chukandar;Radish|mooli, daikon;Turnip|shalgam;Leek;Fennel bulb;Asparagus;Artichoke;Bok choy|pak choi;Bean sprouts;Drumstick|moringa;Raw banana|plantain;Yam|suran;Taro|arbi;Fenugreek leaves|methi;Mustard greens|sarson;Amaranth leaves`,
  Fruits: `Lemon|nimbu;Lime;Orange;Apple;Banana;Mango|aam;Raw mango|kairi;Strawberries;Blueberries;Raspberries;Blackberries;Pineapple;Grapes;Watermelon;Papaya;Pomegranate|anar;Guava|amrud;Coconut|nariyal;Avocado;Peach;Pear;Plum;Cherries;Fig|anjeer;Dates|khajoor;Raisins|kishmish, sultanas;Dried apricots;Cranberries;Kiwi;Passion fruit;Lychee;Jackfruit|kathal;Tamarind|imli;Kokum;Amla|gooseberry`,
  Herbs: `Coriander leaves|cilantro, dhania;Mint|pudina;Curry leaves|kadi patta;Basil;Thai basil;Parsley;Dill|suva;Rosemary;Thyme;Oregano;Sage;Chives;Tarragon;Bay leaf|tej patta;Lemongrass;Kaffir lime leaves;Marjoram`,
  Spices: `Salt|namak;Black salt|kala namak;Black pepper|kali mirch;White pepper;Turmeric|haldi;Cumin seeds|jeera;Cumin powder;Coriander powder|dhania powder;Coriander seeds;Red chilli powder|lal mirch, chili powder;Kashmiri chilli powder;Garam masala;Mustard seeds|rai;Fenugreek seeds|methi dana;Asafoetida|hing;Cardamom|elaichi;Black cardamom;Cinnamon|dalchini;Cloves|laung;Nutmeg|jaiphal;Mace|javitri;Star anise;Fennel seeds|saunf;Carom seeds|ajwain;Nigella seeds|kalonji;Saffron|kesar;Paprika;Smoked paprika;Chilli flakes|red pepper flakes;Sumac;Za'atar;Allspice;Chaat masala;Sambar powder;Rasam powder;Curry powder;Italian seasoning;Five spice powder;Amchur|dry mango powder;Sichuan peppercorns;Gochugaru`,
  Grains: `Rice|chawal;Basmati rice;Jasmine rice;Arborio rice|risotto rice;Brown rice;Flattened rice|poha;Puffed rice|murmura;Semolina|rava, sooji;Vermicelli|seviyan;Oats;Quinoa;Couscous;Bulgur|dalia, cracked wheat;Barley;Pearl millet|bajra;Sorghum|jowar;Finger millet|ragi;Pasta;Spaghetti;Noodles;Rice noodles;Bread;Breadcrumbs;Ladyfingers|savoiardi, sponge fingers;Tortillas;Pizza base;Tapioca pearls|sabudana;Polenta`,
  Flours: `All-purpose flour|maida, plain flour;Whole wheat flour|atta;Bread flour|strong flour;Cake flour;Gram flour|besan, chickpea flour;Rice flour;Cornflour|cornstarch, corn starch;Cornmeal|makki atta;Semolina flour;Rye flour;Almond flour|almond meal;Coconut flour;Ragi flour;Buckwheat flour|kuttu`,
  "Pulses and legumes": `Toor dal|arhar, pigeon peas;Moong dal|split mung;Whole moong|green gram;Masoor dal|red lentils;Urad dal|black gram;Chana dal;Chickpeas|chole, garbanzo, kabuli chana;Black chickpeas|kala chana;Kidney beans|rajma;Black beans;White beans|cannellini;Lentils;Black-eyed peas|lobia;Soybeans;Edamame;Tofu;Tempeh;Soya chunks`,
  Dairy: `~Milk|doodh;~Heavy cream|double cream, whipping cream;~Single cream|light cream;Butter|makkhan;Ghee|clarified butter;Yogurt|curd, dahi, yoghurt;Greek yogurt|hung curd;~Buttermilk|chaas;Paneer|cottage cheese;Mascarpone;Ricotta;Cream cheese;Mozzarella;Parmesan;Cheddar;Feta;Sour cream;Condensed milk;Evaporated milk;Khoya|mawa;Eggs|anda, egg;Egg yolks;Egg whites;~Coconut milk;Coconut cream`,
  "Meat and poultry": `Chicken|murgh;Chicken breast;Chicken thighs;Whole chicken;Minced chicken;Lamb;Mutton|goat;Minced lamb|keema;Beef;Minced beef|ground beef;Steak;Pork;Pork belly;Bacon;Sausages;Ham;Turkey;Duck`,
  Seafood: `Fish|machli;Salmon;Tuna;Cod;Pomfret|paplet;Kingfish|surmai;Mackerel|bangda;Sardines;Anchovies;Prawns|shrimp, jhinga;Crab;Lobster;Mussels;Clams;Squid|calamari;Scallops`,
  "Oils and fats": `~Olive oil;~Extra virgin olive oil;~Vegetable oil;~Sunflower oil;~Canola oil|rapeseed oil;~Mustard oil|sarson ka tel;~Coconut oil;~Groundnut oil|peanut oil;~Sesame oil|til oil, gingelly;Lard;Shortening|vanaspati;Margarine`,
  "Nuts and seeds": `Almonds|badam;Cashews|kaju;Walnuts|akhrot;Pistachios|pista;Peanuts|groundnuts, moongphali;Hazelnuts;Pecans;Pine nuts;Sesame seeds|til;Poppy seeds|khus khus;Pumpkin seeds;Sunflower seeds;Chia seeds;Flaxseeds|alsi;Melon seeds|magaz;Desiccated coconut;Peanut butter;Tahini`,
  "Sauces and condiments": `~Soy sauce;~Fish sauce;Oyster sauce;Tomato ketchup;Tomato paste|puree concentrate;~Tomato puree|passata;~White vinegar;~Balsamic vinegar;~Apple cider vinegar;~Rice vinegar;Mustard;Mayonnaise;Hot sauce;Chilli paste;Curry paste;Ginger garlic paste;Gochujang;Miso;Pesto;Harissa;Hoisin sauce;Worcestershire sauce;~Lemon juice;~Lime juice;~Vegetable stock|broth;~Chicken stock|broth;Green chutney;Tamarind chutney;Pickle|achar`,
  "Baking ingredients": `Baking powder;Baking soda|bicarbonate of soda;Yeast|instant yeast, dry yeast;Vanilla extract;Vanilla bean;Cocoa powder;Dark chocolate;Milk chocolate;White chocolate;Chocolate chips;Gelatin;Agar agar;Cream of tartar;Food colouring;Rose water;Kewra water;Fruit salt|eno;Custard powder`,
  Sweeteners: `Sugar|cheeni, shakkar;Caster sugar;Icing sugar|powdered sugar, confectioners sugar;Brown sugar;Jaggery|gur, gud;Honey|shahad;~Maple syrup;~Golden syrup;Molasses;~Sugar syrup|chashni;Stevia`,
  Beverages: `~Espresso;~Coffee;~Tea;~Water|paani;~Sparkling water;~Orange juice;~Apple juice;~Red wine;~White wine;~Marsala;~Rum;~Brandy;~Coffee liqueur;~Beer`,
  Miscellaneous: `Ice;Ice cream;Puff pastry;Filo pastry|phyllo;Pie crust;Biscuits|cookies;Papad;Nutritional yeast;Seaweed|nori;Rose petals;Silver leaf|vark`,
};

export type LibraryIngredient = {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  liquid: boolean;
};

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const INGREDIENTS: LibraryIngredient[] = Object.entries(DATA).flatMap(([category, list]) =>
  list.split(";").map((entry) => {
    const [raw, aliases = ""] = entry.split("|");
    const name = raw.replace(/^~/, "");
    return { id: slug(name), name, category, liquid: raw.startsWith("~"), aliases: aliases ? aliases.split(", ") : [] };
  }),
);

export const INGREDIENT_CATEGORIES = Object.keys(DATA);

export const INGREDIENT_BY_ID = new Map(INGREDIENTS.map((i) => [i.id, i]));

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Name matches first, then aliases, then anywhere. */
export function searchIngredients(query: string): LibraryIngredient[] {
  const q = fold(query);
  if (!q) return INGREDIENTS;
  const rank = (i: LibraryIngredient) => {
    const name = fold(i.name);
    if (name === q) return 0;
    if (name.startsWith(q)) return 1;
    if (i.aliases.some((a) => fold(a).startsWith(q))) return 2;
    if (name.includes(q) || i.aliases.some((a) => fold(a).includes(q))) return 3;
    return 9;
  };
  return INGREDIENTS.map((i) => [rank(i), i] as const)
    .filter(([r]) => r < 9)
    .sort((a, b) => a[0] - b[0])
    .map(([, i]) => i);
}
