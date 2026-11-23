import { mount } from 'svelte';
import './fonts.css';
import './app.css';
import { restoreImports } from './lib/templates.svelte';

// Gespeicherte Bauwerke zuerst einlesen, damit die gespeicherte Auswahl sie schon findet
await restoreImports();
const [{ default: App }, { watchTheme }] = await Promise.all([import('./App.svelte'), import('./lib/state.svelte')]);
watchTheme();

export default mount(App, { target: document.getElementById('app')! });
