// Colors of the Mystery Dungeon menus: deep blue windows with a light frame, cream text, gold for money.
export const C = {
  bg: "#101a33",
  panel: "#1b2a52",
  panelHi: "#24386b",
  edge: "#5b7fd1",
  text: "#f4f1e6",
  dim: "#a9b8dc",
  faint: "#6f80aa",
  gold: "#f6c945",
  green: "#6fd08c",
  red: "#ff6b6b",
  blue: "#5aaee6",
  orange: "#f39445",
};

export const TYPE_COLORS: Record<string, string> = {
  normal: "#a8a77a", fire: "#ee8130", water: "#6390f0", electric: "#e5bd1a", grass: "#6fb846", ice: "#79c9c5",
  fighting: "#c22e28", poison: "#a33ea1", ground: "#d4ac4f", flying: "#9a80ec", psychic: "#f95587", bug: "#a6b91a",
  rock: "#b6a136", ghost: "#735797", dragon: "#6f35fc", dark: "#705746", steel: "#9d9db8", fairy: "#d685ad",
};

export const DIFF_COLORS: Record<string, string> = {
  E: "#a7b0bb", D: "#74c577", C: "#5aaee6", B: "#e9c547", A: "#f39445", S: "#ef5a5f", STAR: "#bb7af2",
};

export const STATUS_COLORS: Record<string, string> = {
  POSTED: C.dim, PLANNED: C.gold, DEPARTED: C.green, COMPLETED: C.green, FAILED: C.red, CANCELLED: C.faint,
};

export const fmt = (n: number) => n.toLocaleString("en-US");
