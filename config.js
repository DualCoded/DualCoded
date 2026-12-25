// dualcoded.supply site settings.
// Leave SUPABASE_URL / SUPABASE_ANON_KEY empty to run in DEMO mode
// (inventory comes from items.json, admin edits stay in this browser only).
// After you create the free Supabase project (see SETUP.md), paste its
// Project URL and "anon public" key here. The anon key is meant to be public;
// the database rules in schema.sql decide who may change anything.
window.DC_CONFIG = {
  SUPABASE_URL: "https://vmgogjfdmlchmpfarsjj.supabase.co",
  // public "anon" key: safe in the browser, writes are locked down by the rules in schema.sql
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZtZ29namZkbWxjaG1wZmFyc2pqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM5MDY5ODUsImV4cCI6MjEwOTQ4Mjk4NX0.-wA1kitDRthOPoOAWqyil-ymhhAbr53HtWeQEnuZKmI",

  SITE_NAME: "DUALCODED SUPPLY",
  INSTAGRAM: "dualcoded.supply",
  DEPOP_SHOP: "https://www.depop.com/harrisone20/",
  // shown until the live numbers load (the Depop sync keeps the live ones up to date)
  DEPOP_STATS: { rating: 5, reviews: 16, sold: 48 },
  // sales that aren't on Depop, added to the Depop count for the "sold" total (update these by hand)
  SOLD_ELSEWHERE: { vinted: 3, ebay: 2, in_person: 34 },
  // "Buy with card" through Square (the square-checkout Supabase function). Off until Square is connected;
  // a piece with its own square_url link always shows the button. Shipping must match square-checkout.ts.
  CARD_CHECKOUT: true,
  DEPOP_BUY: false,          // "Buy on Depop" button in the item popup (replaced by card checkout 12-07)
  SHIPPING: { small: 5.99, medium: 8.99, jacket: 12.99, shoes: 14.99, extra: 3.00, free_over: 150 },   // cart: per side, biggest fee + extra per added piece
  // free campus delivery to the buyer's dorm (both sides). name: the only school it's for, shown as "<name> only" on the option
  CAMPUS: { on: true, name: "Babson" },

  SIDES: {
    "508": {
      code: "508",
      owner: "Bao",
      place: "Brockton, MA",
      name: "Vintage / Y2K",
      tagline: "Vintage, Y2K and workwear, thrifted by hand. Flaws are always shown in the photos.",
      lat: 42.0834, lon: -71.0184,
      color: "#c8742a",
    },
    "732": {
      code: "732",
      owner: "Harrison",
      place: "Holmdel, NJ",
      name: "Streetwear",
      tagline: "Bape · Stüssy · Supreme · Cactus Jack · Chrome Hearts · Gallery Dept · concert tees. Authenticity guaranteed.",
      lat: 40.3451, lon: -74.1840,
      color: "#d9d9d9",
    },
  },

  CATEGORIES: ["Tees", "Hoodies", "Jackets", "Bottoms", "Shoes", "Accessories", "Other"],

  // Brand chips under each side's title. [name, words to look for in the item's brand + title, always show?]
  // "always" brands show even at 0 (dimmed, tapping one invites a DM); the rest only appear when you have one.
  BRANDS: {
    "732": [
      ["Bape", "bape|bathing ape", 1], ["Stüssy", "st[uü]ssy", 1], ["Supreme", "supreme", 1],
      ["Cactus Jack", "travis|cactus jack|astroworld|utopia|rodeo", 1], ["Chrome Hearts", "chrome hearts", 1],
      ["Gallery Dept", "gallery dept", 1], ["Concert tees", "tour|concert|merch", 1],
      ["Yeezy", "yeezy|yzy"], ["Opium", "carti|opium|ken carson|osamason|destroy lonely"], ["Off-White", "off-?white"],
      ["Denim Tears", "denim tears"], ["Nike", "nike|jordan"], ["Golf Wang", "golf wang|golf le fleur|tyler"],
      ["The Weeknd", "weeknd|weekend xo|\\bxoxo\\b"],
    ],
    "508": [
      ["Carhartt", "carhartt", 1], ["Reworked", "rework|upcycl"], ["Vintage", "vintage", 1], ["Y2K", "y2k|ed hardy", 1], ["Workwear", "carhartt|dickies|workwear|wilsons", 1],
      ["College", "university|college|yale|ucla|tufts|lehigh"], ["Harley-Davidson", "harley"], ["Ralph Lauren", "ralph lauren|polo"],
      ["Leather", "leather"], ["Champion", "champion"], ["Columbia", "columbia"],
    ],
  },
  // photos the shop never shows (part of the photo's address)
  HIDE_PHOTOS: ["5242542927_9631c1d4c3be4bbcb5ec205d654ee081"],   // Stüssy jacket: a screenshot with "Similar Listings"
  PROMISE: { "732": "Authenticity guaranteed", "508": "Flaws always shown" },
};
