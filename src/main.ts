import { mount } from 'svelte';
import './fonts.css';
import './app.css';
import { restoreImports } from './lib/templates.svelte';
import { migrateOldData } from './lib/migrate';

// Gespeicherte Bauwerke zuerst einlesen, damit die gespeicherte Auswahl sie schon findet,
// dann einmalig Daten aus der Zeit vor dem Umbau übernehmen. Erst danach lesen die Stores.
await restoreImports();
await migrateOldData();
const [{ default: App }, { watchTheme }] = await Promise.all([import('./App.svelte'), import('./lib/state.svelte')]);
watchTheme();

export default mount(App, { target: document.getElementById('app')! });
