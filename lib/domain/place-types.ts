/** OpenStreetMap’s names for places worth going out for, with ours. Also read by scripts/osm-places.mts, so it imports nothing. */
export const PLACE_TYPES = {
  restaurant: ["eat", "Restaurant"], cafe: ["eat", "Café"], fast_food: ["eat", "Quick bite"], bakery: ["eat", "Bakery"], ice_cream: ["eat", "Ice cream"],
  confectionery: ["eat", "Sweets"], chocolate: ["eat", "Chocolate"], food_court: ["eat", "Food court"], coffee: ["eat", "Coffee shop"], pub: ["eat", "Pub"], bar: ["eat", "Bar"],
  cinema: ["fun", "Cinema"], theatre: ["fun", "Theatre"], museum: ["fun", "Museum"], gallery: ["fun", "Gallery"], arts_centre: ["fun", "Arts centre"],
  bowling_alley: ["fun", "Bowling"], escape_game: ["fun", "Escape room"], amusement_arcade: ["fun", "Arcade"], theme_park: ["fun", "Theme park"],
  sports_centre: ["sport", "Sports centre"], swimming_pool: ["sport", "Swimming pool"], badminton: ["sport", "Badminton"], tennis: ["sport", "Tennis"], basketball: ["sport", "Basketball"],
  cricket: ["sport", "Cricket"], football: ["sport", "Football"], volleyball: ["sport", "Volleyball"], table_tennis: ["sport", "Table tennis"], squash: ["sport", "Squash"], hockey: ["sport", "Hockey"],
  climbing: ["sport", "Climbing"], skating: ["sport", "Skating"], yoga: ["sport", "Yoga"], gym: ["sport", "Gym"], stadium: ["sport", "Stadium"], golf: ["sport", "Golf"],
  library: ["hobby", "Library"], books: ["hobby", "Bookshop"], art: ["hobby", "Art"], craft: ["hobby", "Craft"], music: ["hobby", "Music"], dance: ["hobby", "Dance"],
  makerspace: ["hobby", "Makerspace"], culture: ["hobby", "Cultural centre"],
  park: ["outdoors", "Park"], garden: ["outdoors", "Garden"], lake: ["outdoors", "Lake"], playground: ["outdoors", "Playground"], viewpoint: ["outdoors", "Viewpoint"], attraction: ["outdoors", "Sight"],
} as const satisfies Record<string, readonly ["eat" | "fun" | "sport" | "hobby" | "outdoors", string]>;
export type PlaceType = keyof typeof PLACE_TYPES;

/** The part of Bengaluru the list covers */
export const COVERED = { south: 12.885, west: 77.555, north: 13.005, east: 77.775 };
