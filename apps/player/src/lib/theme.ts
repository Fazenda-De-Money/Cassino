export type PlayerTheme = "dark" | "light";

export const THEME_STORAGE_KEY = "core_zero_player_theme";

export function normalizeTheme(value: string | null | undefined): PlayerTheme {
  return value === "light" ? "light" : "dark";
}
