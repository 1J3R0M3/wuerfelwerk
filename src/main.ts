import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import { watchTheme } from './lib/state.svelte';

watchTheme();

export default mount(App, { target: document.getElementById('app')! });
