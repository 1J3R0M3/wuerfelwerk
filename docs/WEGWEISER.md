# Wegweiser: Problem → Datei

Hier zuerst nachsehen, wenn etwas kaputt ist oder geändert werden soll. Die Ordner erklärt
[TECHNIK.md](TECHNIK.md#aufbau). Wer eine genannte Datei verschiebt oder umbenennt, passt diese Tabelle mit an.

| Worum geht es? | Zuerst hier | Test |
| --- | --- | --- |
| Bauwerk-Datei lädt nicht oder falsch (`.schem`, `.litematic`, `.nbt`, `.vox`) | `src/core/import/` (eine Datei je Format), `src/core/nbt.ts` | `tests/import.test.ts` |
| 3D-Modell lädt nicht (`.stl`, `.obj`, `.3mf`, ZIP) | `src/core/mesh/parse.ts`, `src/core/mesh/archive.ts`, `src/core/zip.ts` | `tests/mesh.test.ts`, `tests/archive.test.ts` |
| 3D-Modell wird schlecht in Blöcke umgerechnet | `src/core/mesh/voxelize.ts` | `tests/mesh.test.ts` |
| Export oder Minecraft-Befehle falsch | `src/core/export.ts`, `src/core/commands.ts`, `src/components/ExportCard.svelte` | `tests/export.test.ts`, `tests/core.test.ts` |
| Treppen, Türen oder Zäune nach dem Drehen falsch | `src/core/blockstate.ts` | `tests/import.test.ts`, `tests/export.test.ts` |
| Figur, Sockel oder Drehung wird falsch gebaut | `src/core/voxelize.ts`, `src/core/shapes.ts` | `tests/core.test.ts`, `tests/parity.test.ts` |
| Mitgelieferte Figur ändern oder ergänzen | `src/templates/`, `src/core/animals.ts` | `tests/template.test.ts` |
| Vorlagenformat, Formeln, Fehlermeldungen beim Laden | `src/core/template/`, Beschreibung: `docs/VORLAGEN.md` | `tests/template.test.ts` |
| Figur als Bauwerk speichern oder klonen | `src/lib/actions.svelte.ts`, `src/core/bauwerk.ts` | `tests/bauwerk.test.ts` |
| Block fehlt, falscher Name, falsche Farbe | `src/core/blocks.ts`, für importierte Blöcke `src/core/blockinfo.ts` | `tests/palette.test.ts`, `tests/import.test.ts` |
| Pixelmuster der Blöcke | `src/core/textures.ts` | `tests/brush.test.ts` |
| Ebenenplan, Koordinaten, Abhaken | `src/core/plan.ts`, `src/lib/plan.svelte.ts`, `src/components/LayerPlan.svelte`, `src/render/plan.ts` | `tests/plan.test.ts` |
| Materialliste | `src/core/materials.ts`, `src/components/MaterialList.svelte` | `tests/core.test.ts` |
| Materialien tauschen | `src/components/SwapPanel.svelte` | – |
| Editor: Setzen, Malen, Formen, Spiegeln | `src/core/brush.ts`, `src/lib/brush.svelte.ts`, `src/components/editor/ToolRail.svelte` | `tests/brush.test.ts` |
| Editor: Teile einer Figur, Anfasser, Rückgängig | `src/core/editor/`, `src/lib/editor.svelte.ts` | `tests/editor.test.ts` |
| Editor: Maus und Ansicht | `src/core/editor/mouse.ts`, `src/components/editor/EditorView.svelte`, `src/render/editor3d.ts` | `tests/editor.test.ts` |
| Eigene Block-Palette | `src/core/palette.ts`, `src/lib/palette.svelte.ts` | `tests/palette.test.ts` |
| 3D-Vorschau, Kompass, Ersatz ohne WebGL | `src/render/scene3d.ts`, `src/render/mesh.ts`, `src/render/compass.ts`, `src/render/iso.ts` | `tests/view.test.ts`, `tests/worker.test.ts` |
| Seite hängt beim Rechnen, altes Ergebnis bleibt stehen | `src/worker/handler.ts`, `src/lib/builder.svelte.ts` | `tests/worker.test.ts` |
| Einstellungen in der linken Spalte | `src/components/settings/` (eine Datei je Reiter), Standardwerte: `src/core/settings.ts` | `tests/core.test.ts` |
| Reiter, Adressen hinter `#` | `src/lib/tabs.ts`, `src/lib/route.svelte.ts`, `src/components/SiteNav.svelte` | `tests/tabs.test.ts` |
| Gespeichertes ist weg, alte Daten | `src/lib/keys.ts`, `src/lib/idb.ts`, `src/lib/migrate.ts`, `src/core/migrate.ts` | `tests/bauwerk.test.ts` |
| Bauvorhaben | `src/lib/vorhaben.svelte.ts` | – |
| Symbole, Favicon, Schriften | `src/lib/icons.ts`, `scripts/favicon.mjs`, `scripts/fonts.mjs` | `tests/icons.test.ts` |
| Veröffentlichen auf dem Webspace | `.github/workflows/webspace.yml`, `public/.htaccess`, Anleitung: `docs/TECHNIK.md` | – |
