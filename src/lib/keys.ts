/*
 * Speicherschlüssel aus der Zeit nach dem Umbau. In einem eigenen Modul, damit die Übernahme alter Daten
 * (lib/migrate.ts) sie kennt, ohne die Stores vorher zu laden: die sollen erst danach lesen.
 */

/** gewählte Figur und Preset je Figur */
export const FIGURES_KEY = 'wuerfelwerk-figuren-v1';
/** gewähltes Bauwerk und Einstellungen fürs Bauen */
export const BUILD_KEY = 'wuerfelwerk-bauen-v1';
/** Merker: alte Daten sind übernommen (mit Hinweis, was daraus wurde) */
export const MIGRATION_KEY = 'wuerfelwerk-umbau';
