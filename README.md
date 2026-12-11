# Würfelwerk – Bauvorlagen für Minecraft

Browser-Tool, das Statuen aus zehn mitgelieferten Figuren (Katze, Hund, Fuchs, Hase, Kuh, Schwein, Schaf, Huhn, Pinguin,
Schneemann), eigene Figuren und Bauwerke aus dem Editor und Figuren aus 3D-Modellen (`.stl`, `.obj`, `.3mf`, ZIP) als Minecraft-Bauplan erzeugt: 3D-Vorschau auf Flachland, Ebenenplan,
Materialliste und `fill`/`setblock`-Befehle. Gebaut mit Vite, Svelte 5 und TypeScript.

Die Berechnung läuft in einem Web Worker, die Seite bleibt also auch bei großen Statuen bedienbar. Die 3D-Vorschau
zeichnet mit Three.js (WebGL) und zeigt auch importierte Bauwerke mit Hunderttausenden Blöcken flüssig. Three.js
wird erst nach dem Start nachgeladen. Ohne WebGL zeichnet die Seite wie früher auf einer Canvas.
Die Blöcke tragen eigene, im Code erzeugte 16×16-Pixelmuster (Ziegel, Bretter, Wolle, Stein …), keine Texturen aus
Minecraft, die dürfen nicht mitgeliefert werden.

## Befehle

```
npm install        # einmalig: Pakete installieren
npm run dev        # Entwicklungsserver auf http://127.0.0.1:8765
npm test           # Tests (u. a. Vergleich mit der alten Einzeldatei)
npm run check      # Typprüfung
npm run build      # fertige Seite nach dist/
```

## Auf den Webspace

### Automatisch über GitHub und Plesk (empfohlen)

Das Projekt liegt im privaten GitHub-Repo `1J3R0M3/tierstatue` (der alte Arbeitsname). Das Vorlagenformat heißt
`wuerfelwerk-vorlage`; Dateien mit dem alten Namen `tierstatue-vorlage` laden weiter. Bei jedem Push auf `main` prüft und baut GitHub die
Seite (`.github/workflows/webspace.yml`) und legt das fertige `dist/` in den Zweig **`webspace`**. Der Zweig
enthält nur, was auf den Webspace gehört. Plesk holt ihn von dort, npm auf dem Server ist nicht nötig.

Einmalig in Plesk einrichten:

1. **Websites & Domains** → Domain → **Git** → **Repository hinzufügen**.
2. **Remote-Git-Hosting** wählen, **Repository-URL**: `git@github.com:1J3R0M3/tierstatue.git` (SSH, nicht https).
3. Plesk zeigt einen **öffentlichen SSH-Schlüssel**. Diesen in GitHub unter Repo → **Settings → Deploy keys →
   Add deploy key** eintragen (Titel z. B. „Plesk“, *ohne* Schreibzugriff). Danach in Plesk fortfahren.
4. **Zweig**: `webspace`. **Bereitstellungspfad**: der Ordner, unter dem die Seite erscheinen soll, z. B.
   `/httpdocs` für die ganze Domain oder `/httpdocs/minecraft` für einen Unterordner.
   **Bereitstellungsmodus**: *Automatisch* (oder *Manuell*, dann per Klick auf „Pull“).
5. Für *Automatisch*: Plesk zeigt eine **Webhook-URL**. In GitHub unter Repo → **Settings → Webhooks → Add webhook**
   als *Payload URL* eintragen (*Content type* `application/json`, „Just the push event“). Der Webhook meldet
   auch den Push des Bauschritts auf `webspace`, die Seite ist also ein bis zwei Minuten nach deinem Push aktuell.

Ob ein Lauf geklappt hat, zeigt GitHub unter **Actions**. Schlägt die Typprüfung oder ein Test fehl, bleibt der
Zweig `webspace` unverändert und die Seite zeigt weiter die letzte funktionierende Fassung.

Ohne Plesk: Auf GitHub den Zweig `webspace` wählen, **Code → Download ZIP**, entpacken und den Inhalt wie unten
beschrieben hochladen.

### Von Hand

1. `npm run build` ausführen.
2. Den **Inhalt** von `dist/` hochladen, also `index.html`, `.htaccess` und den Ordner `assets/`, z. B. per FTP
   (FileZilla) oder mit dem Dateimanager des Hosters. Die Pfade sind relativ, die Seite läuft also auch in einem
   Unterordner. Node.js, PHP oder eine Datenbank braucht der Webspace nicht.
3. Bei einem Update vorher den alten Ordner `assets/` auf dem Server löschen. Jeder Build erzeugt neue Dateinamen,
   alte Dateien würden sich sonst ansammeln.

`.htaccess` beginnt mit einem Punkt. Manche FTP-Programme blenden solche Dateien aus, in FileZilla zeigt sie
„Server → Anzeige versteckter Dateien erzwingen“. Die Datei setzt auf Apache-Webspaces die richtigen Dateitypen,
komprimiert die Übertragung und lässt Browser die Dateien aus `assets/` ein Jahr lang zwischenspeichern.
Erscheint danach „500 Internal Server Error“, erlaubt der Hoster eine der Einstellungen nicht: dann `.htaccess`
auf dem Server löschen, die Seite läuft auch ohne sie.

`dist/index.html` nicht per Doppelklick öffnen: Browser blockieren Module und Web Worker bei `file://`. Zum
lokalen Testen der fertigen Seite `npm run build` und danach `npm run preview` verwenden.

Die Seite lädt nichts von fremden Servern. Die Schriften liegen in `assets/` (Fontsource-Pakete, eingebunden über
`src/fonts.css`). Nach einem Update der Schriftpakete erzeugt `node scripts/fonts.mjs` die Datei neu.

## Aufbau

```
src/
  templates/     mitgelieferte Figuren als JSON-Vorlagen (Katze, Hund, Fuchs, Hase, Kuh, Schwein, Schaf, Huhn, Pinguin, Schneemann)
  core/          reine Logik ohne Oberfläche, gut testbar
    template/      Vorlagenformat, Formel-Parser, Prüfung, Übersetzung
    editor/        Editor: Vorlage bearbeiten, Anfasser, Rückgängig
    import/        .schem, .litematic, .nbt und .vox einlesen
    mesh/          3D-Modelle (.stl, .obj, .3mf, ZIP) einlesen und in Blöcke umrechnen
    textures.ts    eigene 16×16-Pixelmuster für die Blöcke in der Vorschau
    palette.ts     eigene Block-Palette (Liste prüfen, verschieben, blättern)
    zip.ts         ZIP-Archive lesen (für .3mf und MakerWorld-Downloads)
    nbt.ts         NBT lesen und schreiben
    export.ts      .schem, .litematic und .nbt schreiben
    blockinfo.ts   Name und Farbe für beliebige Blöcke
    blockstate.ts  Blockzustände (facing, axis, …) mitdrehen
    blocks.ts      Blockkatalog mit Namen und Farben
    shapes.ts      Grundformen (Ellipsoid, Röhre, …)
    voxelize.ts    Modell → Blockraster mit Sockel und Drehung
    brush.ts       Block-Pinsel: Änderungen am fertigen Raster, Strahl für die 3D-Ansicht
    commands.ts    Raster → Minecraft-Befehle
    materials.ts   Materialliste
    settings.ts    Standardwerte, Prüfen gespeicherter Werte
  worker/        Web Worker für die Rasterberechnung (handler.ts ist der testbare Kern)
  render/        Zeichnen: 3D mit Three.js (scene3d.ts, Netze in mesh.ts, Editor in editor3d.ts), Canvas-Ersatz (iso.ts), Ebenenplan
  components/    Svelte-Oberfläche
  lib/           gemeinsamer Zustand, Worker-Anbindung, Vorlagen-Bibliothek, Zwischenablage
tests/           Vitest
beispiele/       Beispielvorlage (Schwein)
docs/            Anleitung für eigene Vorlagen
legacy/          alte Einzeldatei, dient als Referenz für den Vergleichstest
```

## Bauwerke importieren

Fertige Bauwerke aus WorldEdit (`.schem`), Litematica (`.litematic`), Strukturblöcken (`.nbt`) und MagicaVoxel (`.vox`)
lassen sich laden, drehen und mit eigenen Blöcken versehen. 3D-Modelle (`.stl` und `.3mf` aus dem 3D-Druck, `.obj`,
ZIP-Archive wie die Downloads von MakerWorld) werden in einer wählbaren Höhe in Blöcke umgerechnet, mehrfarbige
`.3mf`-Dateien mit den passenden Farben. 3D-Modelle und Vorlagen lädt man im Reiter „Figuren“ über die Kachel **„+“**;
ein Modell öffnet sich danach gleich im Editor. Bauwerke lädt man im Reiter „Bauwerke“. Jede Datei lässt sich auch
einfach auf die Seite ziehen, sie landet dann im passenden Reiter. Während des Ladens zeigt eine Anzeige, was gerade
passiert. Geladene Dateien bleiben im Browser gespeichert
(IndexedDB, bis 500 MB je Modell). Details: [docs/IMPORT.md](docs/IMPORT.md).

## Ablauf: Figuren → Bauwerke → Bauen

- **Figuren** bestehen aus Formen (mitgelieferte Tiere, eigene Vorlagen) oder Dreiecken (3D-Modelle) und lassen sich
  in jeder Größe in Blöcke umrechnen. Jede Figur merkt sich ihre Einstellungen (Form, Fell, Augen, Blockart).
  **„Als Bauwerk speichern“** hält sie in diesen Einstellungen als festes Bauwerk fest.
- **Bauwerke** bestehen aus festen Blöcken: aus Figuren gespeichert, Block für Block gebaut oder als `.schem`,
  `.litematic`, `.nbt` oder `.vox` geladen. Man kann sie klonen, umbenennen und im Editor blockweise ändern.
- **Bauen** gilt für das gewählte Bauwerk: Drehung, Grundfläche, Hohlbau, Materialien und Koordinaten im Spiel.
  Bauwerke aus Figuren kennen ihre Teile (Kopf, Augen, Flecken …): Materialien lassen sich dann „nach Teilen“ oder
  „nach Blockart“ tauschen.
  **„Bauansicht öffnen“** zeigt Ebenenplan und 3D groß (`#/bauen/ansicht`), „Exportieren …“ öffnet ein Fenster mit
  `.schem`, `.litematic`, `.nbt` und Befehlen. Als **Bauvorhaben** merkt man sich Bauwerk, Einstellungen, Standort und
  Fortschritt unter einem Namen, etwa um dasselbe Bauwerk zweimal zu bauen.

Daten aus der Zeit vor dieser Aufteilung werden beim ersten Start übernommen: Figuren, die man von Hand geändert oder
schon teilweise gebaut hatte, werden Bauwerke mit diesen Änderungen und Haken. Die alten Speicherschlüssel bleiben stehen.

## Unterseiten

Die drei Schritte haben eigene Adressen (`#/figuren`, `#/bauwerke`, `#/bauen`, dazu `#/bauen/ansicht`); `#/` öffnet
den zuletzt gewählten. Der **Editor** liegt unter `#/editor` (eigene Figur im Entwurf) und `#/editor/<id>` (Blöcke eines
Bauwerks). Die Unterseiten hängen nur an der
Adresse hinter `#`: „Zurück“ im Browser schließt den Editor, Neuladen bleibt auf der Unterseite, und auf dem Webspace
ist keine Server-Einstellung nötig. Der Editor wird erst beim ersten Öffnen nachgeladen.

## Editor

Der Knopf **„Bearbeiten“** in der Modell-Karte öffnet den Editor im Vollbild: die 3D-Ansicht über das ganze Fenster,
links die Werkzeuge, rechts eine Leiste mit Reitern, unten Ansicht und Ebenen. Die Bedienung lehnt sich an
Voxel-Editoren wie MagicaVoxel und Goxel an (nur die Ideen, kein Code). Derselbe Editor dient für drei Dinge:

- **Eigene Bauwerke** von Grund auf (Knopf „Neues Bauwerk“ im Reiter „Bauwerke“): eine leere Fläche, auf die man Block
  für Block baut. Name und Blöcke werden sofort gespeichert.

- **Blöcke nachbessern** bei Bauwerken (auch bei denen, die aus Figuren gespeichert wurden): einzelne Blöcke setzen (`S`), übermalen
  (`M`), entfernen (`E`) oder mit der Pipette aufnehmen (`I`, auch `Alt`+Klick). Ziehen mit „Setzen“ legt mehrere Blöcke
  in einer Ebene. Der Ebenen-Regler (`Bild↑`/`Bild↓`) blendet obere Ebenen aus, so kommt man auch ins Innere.
- **Formen** für Setzen, Malen und Entfernen: Einzeln (`P`), Quader (`Q`: Grundfläche ziehen, loslassen, Höhe mit der
  Maus wählen, klicken), Kugel (`K`: von der Mitte aus ziehen) und Linie (`L`). `Esc` bricht ab. **Spiegeln** (`X`)
  baut links und rechts gleich. Den Block wählt man unten links aus Kacheln mit Pixelmuster, mit Suche.
- **Eigene Palette** wie in GIMP, links unter dem Pinselblock: die Blöcke, die man gerade verwendet. „+“ legt den
  Pinselblock hinein, in der Blockauswahl geht das per Rechtsklick, mit dem Stern oder indem man die Kachel nach links
  in die Palette zieht („alle in die Palette“ übernimmt die Blöcke der Figur). Ziehen ordnet um, Rechtsklick entfernt,
  `,` und `.` blättern durch. Die Palette bleibt im Browser gespeichert und gilt für alle Figuren.
- **Eigene Figuren bauen** aus Kugeln, Klötzen, Röhren und Spitzen (Knöpfe „Neue Figur“ oder „Klonen und bearbeiten“
  im Reiter „Figuren“). Hier gibt es zusätzlich das Werkzeug „Wählen“ (`V`); neue Teile kommen aus dem Reiter „Teile“.

`Strg+Z`/`Strg+Y` macht Formen bzw. Blöcke rückgängig. Ebenenplan, Materialliste, Befehle und Export zeigen das
Ergebnis. Die Block-Änderungen bleiben im Browser gespeichert und gehören zum Bauwerk: Blickrichtung, Sockel, Hohlbau
und Materialien lassen sie an ihrem Platz. Figuren selbst ändert man nur über ihre Formen.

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

Eigene Figuren baut man direkt auf der Seite im **Editor** (Knopf „Neue Figur“ oder „Klonen und bearbeiten“):
Formen in die 3D-Ansicht setzen, ziehen, an den Anfassern vergrößern, Farben und Varianten einstellen, dann „Übernehmen“.
Wie das geht, steht in [docs/VORLAGEN.md](docs/VORLAGEN.md#editor).

Jedes Tier ist eine JSON-Vorlage. Im Tool lädt man sie im Reiter „Figuren“ über „+“ oder zieht die Datei auf die Seite.
Das Format ist in [docs/VORLAGEN.md](docs/VORLAGEN.md) beschrieben, ein Beispiel liegt in
[beispiele/schwein.wuerfelwerk.json](beispiele/schwein.wuerfelwerk.json).
Ein Tier fest mitliefern: JSON nach `src/templates/` legen und in `src/core/animals.ts` eintragen.
