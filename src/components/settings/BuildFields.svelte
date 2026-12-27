<script lang="ts">
  /*
   * Reiter „Bauen“: wie das gewählte Bauwerk in der Welt steht (Drehung, Grundfläche, hohl oder massiv),
   * aus welchen Blöcken es gebaut wird und wo im Spiel.
   */
  import type { BuildResult, StructureDef } from '../../core/types';
  import { settings } from '../../lib/state.svelte';
  import { ui } from '../../lib/ui.svelte';
  import { FACING_OPTIONS, TURN_OPTIONS } from '../../lib/summary';
  import PedestalFields from '../PedestalFields.svelte';
  import Segmented from '../Segmented.svelte';
  import SwapPanel from '../SwapPanel.svelte';
  import CoordsField from '../CoordsField.svelte';
  import NameDialog from '../NameDialog.svelte';
  import { library } from '../../lib/templates.svelte';
  import { plan } from '../../lib/plan.svelte';
  import { activeVorhaben, closeVorhaben, openVorhaben, removeVorhaben, renameVorhaben, saveAsVorhaben, vorhaben } from '../../lib/vorhaben.svelte';

  let { R, def }: { R: BuildResult; def: StructureDef | null } = $props();
  const byPart = $derived(!!def?.parts && settings.swapBy === 'part');
  const active = $derived(activeVorhaben());

  let nameDlg = $state<{ open: boolean; title: string; value: string; action: string; onsave: (name: string) => void }>(
    { open: false, title: '', value: '', action: 'Umbenennen', onsave: () => {} },
  );

  function save() {
    const d = new Date().toLocaleDateString('de-DE');
    nameDlg = {
      open: true,
      title: 'Bauvorhaben speichern',
      value: `${def?.name ?? 'Bauwerk'} vom ${d}`,
      action: 'Speichern',
      onsave: saveAsVorhaben,
    };
  }
  function rename(id: string, old: string) {
    nameDlg = {
      open: true,
      title: 'Bauvorhaben umbenennen',
      value: old,
      action: 'Umbenennen',
      onsave: name => renameVorhaben(id, name),
    };
  }
  function remove(id: string, name: string) {
    if (confirm(`Bauvorhaben „${name}“ samt Haken löschen? Das Bauwerk bleibt.`)) removeVorhaben(id);
  }
  const rows = (id: string) => plan.done[id]?.length ?? 0;
</script>

{#if !def}
  <p class="hint">Noch kein Bauwerk gewählt. Gebaut wird immer ein Bauwerk:</p>
  <div class="tpl-actions">
    <button type="button" class="btn small primary" onclick={() => (ui.tab = 'figuren')}>Figur als Bauwerk speichern</button>
    <button type="button" class="btn small" onclick={() => (ui.tab = 'bauwerke')}>Bauwerk wählen oder laden</button>
  </div>
{/if}

<!-- Bauvorhaben: Bauwerk mit Einstellungen, Standort und eigenem Fortschritt -->
{#if vorhaben.list.length || def}
  <details class="grp fold" open={!!active || undefined}>
    <summary><span class="lbl">Bauvorhaben</span><span class="count">{active ? active.name : vorhaben.list.length ? `${vorhaben.list.length} gespeichert` : ''}</span></summary>
    {#if vorhaben.list.length}
      <ul class="tpl-list" aria-label="Bauvorhaben">
        {#each vorhaben.list as v (v.id)}
          {@const missing = library.all[v.bauwerk]?.kind !== 'structure'}
          <li class:current={active?.id === v.id}>
            <button type="button" class="tpl-pick" onclick={() => openVorhaben(v.id)} disabled={missing} aria-pressed={active?.id === v.id}>
              <b>{v.name}</b> <span class="muted">· {missing ? 'Bauwerk fehlt' : library.all[v.bauwerk].name}{rows(v.id) ? ` · ${rows(v.id)} Reihen fertig` : ''}</span>
            </button>
            <span class="tpl-actions row">
              <button type="button" class="btn small" onclick={() => rename(v.id, v.name)} aria-label="Bauvorhaben {v.name} umbenennen">Umbenennen</button>
              <button type="button" class="btn small" onclick={() => remove(v.id, v.name)} aria-label="Bauvorhaben {v.name} löschen">Löschen</button>
            </span>
          </li>
        {/each}
      </ul>
    {/if}
    {#if def}
      <div class="tpl-actions">
        <button type="button" class="btn small" onclick={save}
          title="Bauwerk, Einstellungen, Standort und Fortschritt unter einem Namen merken">Als Bauvorhaben speichern</button>
        {#if active}<button type="button" class="btn small" onclick={closeVorhaben}>Vorhaben schließen</button>{/if}
      </div>
      <p class="hint">{active ? `Offen: „${active.name}“. Änderungen und Haken werden darin gespeichert.`
        : 'So kannst du dasselbe Bauwerk mehrmals bauen oder später an einem halb fertigen Bau weitermachen.'}</p>
    {/if}
  </details>
{/if}

{#if def}
  <button type="button" class="btn primary" onclick={() => (ui.full = true)}
    title="Ebenenplan und 3D groß, zum Bauen im Spiel; mit Export">Bauansicht öffnen</button>
  <p class="hint">Du baust <b>{def.name}</b>{#if def.origin}{' '}(aus {def.origin.name}){/if}. Ein anderes Bauwerk wählst du im Reiter „Bauwerke“.</p>

  <div class="grp">
    {#if def.origin}
      <div class="lbl">Blickrichtung</div>
      <Segmented name="facing" label="Blickrichtung" options={FACING_OPTIONS} bind:value={settings.facing} />
    {:else}
      <div class="lbl">Drehung</div>
      <Segmented name="facing" label="Drehung" options={TURN_OPTIONS} bind:value={settings.facing} />
      <p class="hint">Treppen, Türen, Zäune und Schienen drehen sich mit.</p>
    {/if}
  </div>

  <PedestalFields ped={R.ped} />

  <div class="grp">
    <label class="check"><input type="checkbox" bind:checked={settings.hollow}> Innen hohl bauen</label>
    <p class="hint">Nur die sichtbare Hülle wird gebaut. Spart im Überlebensmodus viele Blöcke.</p>
  </div>

  {#if def.parts}
    <div class="grp">
      <div class="lbl">Materialien tauschen</div>
      <Segmented name="swapBy" label="Materialien tauschen" options={[['part', 'Nach Teilen'], ['block', 'Nach Blockart']]} bind:value={settings.swapBy} />
    </div>
  {/if}
  <SwapPanel roles={R.roles} by={byPart ? 'part' : 'block'} hint={byPart
    ? 'Für jeden Teil der Figur (Kopf, Augen, Flecken …) kannst du einen anderen Block nehmen. „Standard“ ist der Block aus der Figur.'
    : 'Jede Blockart lässt sich überall im Bauwerk durch einen anderen Block ersetzen.'} />

  <CoordsField />
{/if}

<NameDialog bind:open={nameDlg.open} title={nameDlg.title} label="Name" value={nameDlg.value} action={nameDlg.action} onsave={nameDlg.onsave} />

<style>
  .row { flex: none; flex-wrap: nowrap; }
</style>
