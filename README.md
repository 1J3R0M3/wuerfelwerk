# Tierstatue – Bauvorlagen für Minecraft

Browser-Tool, das Tierstatuen (Katze, Kuh) als Minecraft-Bauplan erzeugt: 3D-Vorschau auf Flachland, Ebenenplan,
Materialliste und `fill`/`setblock`-Befehle. Gebaut mit Vite, Svelte 5 und TypeScript.

## Befehle

```
npm install        # einmalig: Pakete installieren
npm run dev        # Entwicklungsserver auf http://127.0.0.1:8765
npm test           # Tests (u. a. Vergleich mit der alten Einzeldatei)
npm run check      # Typprüfung
npm run build      # fertige Seite nach dist/
```

## Auf den Webspace

`npm run build` ausführen und den **Inhalt** von `dist/` hochladen (`index.html` und den Ordner `assets/`).
Die Pfade sind relativ, die Seite läuft also auch in einem Unterordner. Einen Node-Server braucht der Webspace nicht.

## Aufbau

```
src/
  core/          reine Logik ohne Oberfläche, gut testbar
    blocks.ts      Blockkatalog mit Namen und Farben
    shapes.ts      Grundformen (Ellipsoid, Röhre, …)
    animals/       ein Modul je Tier: Form, Fellvarianten, Optionen
    voxelize.ts    Modell → Blockraster mit Sockel und Drehung
    commands.ts    Raster → Minecraft-Befehle
    materials.ts   Materialliste
    settings.ts    Standardwerte, Prüfen gespeicherter Werte
  render/        Zeichnen auf Canvas (3D-Ansicht, Ebenenplan)
  components/    Svelte-Oberfläche
  lib/           gemeinsamer Zustand, Zwischenablage
tests/           Vitest
legacy/          alte Einzeldatei, dient als Referenz für den Vergleichstest
```

Ein neues Tier: Datei in `src/core/animals/` nach dem Muster von `cat.ts` anlegen und in `animals/index.ts` eintragen.
