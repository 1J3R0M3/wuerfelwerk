# Tierstatue – Bauvorlagen für Minecraft

Browser-Tool, das Tierstatuen (Katze, Kuh) als Minecraft-Bauplan erzeugt: 3D-Vorschau auf Flachland, Ebenenplan,
Materialliste und `fill`/`setblock`-Befehle. Gebaut mit Vite, Svelte 5 und TypeScript.

Die Berechnung läuft in einem Web Worker, die Seite bleibt also auch bei großen Statuen bedienbar. Die 3D-Vorschau
zeichnet mit Three.js (WebGL) und zeigt auch importierte Bauwerke mit Hunderttausenden Blöcken flüssig. Three.js
wird erst nach dem Start nachgeladen. Ohne WebGL zeichnet die Seite wie früher auf einer Canvas.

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
  templates/     mitgelieferte Tiere als JSON-Vorlagen (Katze, Kuh)
  core/          reine Logik ohne Oberfläche, gut testbar
    template/      Vorlagenformat, Formel-Parser, Prüfung, Übersetzung
    import/        .schem, .litematic, .nbt und .vox einlesen
    nbt.ts         NBT lesen und schreiben
    export.ts      .schem, .litematic und .nbt schreiben
    blockinfo.ts   Name und Farbe für beliebige Blöcke
    blockstate.ts  Blockzustände (facing, axis, …) mitdrehen
    blocks.ts      Blockkatalog mit Namen und Farben
    shapes.ts      Grundformen (Ellipsoid, Röhre, …)
    voxelize.ts    Modell → Blockraster mit Sockel und Drehung
    commands.ts    Raster → Minecraft-Befehle
    materials.ts   Materialliste
    settings.ts    Standardwerte, Prüfen gespeicherter Werte
  worker/        Web Worker für die Rasterberechnung (handler.ts ist der testbare Kern)
  render/        Zeichnen: 3D mit Three.js (scene3d.ts, Netze in mesh.ts), Canvas-Ersatz (iso.ts), Ebenenplan
  components/    Svelte-Oberfläche
  lib/           gemeinsamer Zustand, Worker-Anbindung, Vorlagen-Bibliothek, Zwischenablage
tests/           Vitest
beispiele/       Beispielvorlage (Schwein)
docs/            Anleitung für eigene Vorlagen
legacy/          alte Einzeldatei, dient als Referenz für den Vergleichstest
```

## Bauwerke importieren

Fertige Bauwerke aus WorldEdit (`.schem`), Litematica (`.litematic`), Strukturblöcken (`.nbt`) und MagicaVoxel (`.vox`)
lassen sich laden, drehen und mit eigenen Blöcken versehen. Details: [docs/IMPORT.md](docs/IMPORT.md).

## Export

Der fertige Bauplan (mit Sockel, Drehung und eigenen Blöcken) lässt sich als Datei speichern:

| Datei | für | einfügen |
| --- | --- | --- |
| `.schem` | WorldEdit, FAWE, Axiom | `config/worldedit/schematics/`, dann `//schem load <name>` und `//paste` |
| `.litematic` | Litematica | `.minecraft/schematics/`, im Spiel mit `M` laden und platzieren |
| `.nbt` | Strukturblock (Vanilla) | `saves/<Welt>/generated/minecraft/structures/`, dann `/place template minecraft:<name>` |
| `.mcfunction` | Datapacks | `<Datapack>/data/<name>/function/`, dann `/function <name>:<datei>` |

Beim Einfügen mit WorldEdit liegt die Nordwest-Ecke wie bei den Befehlen bei `~1 ~ ~1`.
Die Dateien tragen die Datenversion von Minecraft 1.20.1, importierte Bauwerke behalten ihre eigene.
Neuere Minecraft-Versionen rechnen Blocknamen bei Bedarf selbst um.

## Eigene Tiere

Jedes Tier ist eine JSON-Vorlage. Im Tool lädt man sie unter „Vorlagen“ oder zieht die Datei auf die Seite.
Das Format ist in [docs/VORLAGEN.md](docs/VORLAGEN.md) beschrieben, ein Beispiel liegt in
[beispiele/schwein.tierstatue.json](beispiele/schwein.tierstatue.json).
Ein Tier fest mitliefern: JSON nach `src/templates/` legen und in `src/core/animals.ts` eintragen.
