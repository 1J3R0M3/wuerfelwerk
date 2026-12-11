# Vorlagen für eigene Tiere

Jede Figur im Tool ist eine JSON-Datei. Die mitgelieferten liegen in `src/templates/`,
ein vollständiges Beispiel zum Ausprobieren in `beispiele/schwein.wuerfelwerk.json`.

Eine Vorlage lädst du im Tool im Reiter **Dateien → Datei laden …** oder ziehst die Datei einfach auf die Seite.
Sie bleibt im Browser gespeichert. Mit dem Knopf **„„Katze“ als Vorlage“** (bzw. dem Namen des gewählten Tiers) bekommst du die Vorlage des aktuellen Tiers als
Ausgangspunkt für ein eigenes.

Am schnellsten geht es so: Schwein-Vorlage herunterladen, `id` und `name` ändern, Formen anpassen, wieder laden.
Fehler zeigt das Tool mit der Stelle in der Datei an, z. B. `parts[3].radius: Text fehlt`.

Ohne Texteditor geht es im **Editor** auf der Seite, siehe unten. Sie schreibt genau dieses Format.

## Editor

Der Editor öffnet sich im Vollbild über **„Eigene Figur bauen“** (leere Startfigur), **„Als Vorlage nehmen“** (Kopie
eines mitgelieferten Tiers) oder **„Bearbeiten“** in der Modell-Karte (eigene Figuren werden direkt bearbeitet). Die
3D-Ansicht füllt das Fenster. Links steht die Werkzeugleiste: „Wählen“, die vier Formen und die Block-Werkzeuge
Setzen, Malen, Entfernen und Pipette mit dem Pinselblock darunter. Rechts stehen die Reiter, unten Ansicht, Varianten,
Größe der Vorschau und Ebenen. Die rechte Leiste lässt sich mit › einklappen.

- **Teile:** Ein Klick wählt ein Teil aus, in der Liste
  oder in der Ansicht. Darunter stehen Körperteil, Spiegelung, Form, Mitte und Maße. Unter „Details“ findest du
  flache Unterseite, Neigung, „Nur bei“ (Varianten) und Kennung. Augen und Nase haben eine eigene Liste.
- **Blöcke:** einzelne Blöcke des fertigen Rasters von Hand ändern, die Liste der Blöcke in der Figur dient als
  Palette. Die Änderungen gelten für genau diese Größe und Variante der Vorschau.
- **Figur:** Name, Beschreibung, Farben je Körperteil, Muster und Fellvarianten. Unter „Erweitert“ stehen Kennung,
  Überschrift, größte Größe und Lizenz.
- **Quelltext:** Die ganze Vorlage als JSON zum direkten Bearbeiten (`Strg+Enter` übernimmt). Alles, was die Reiter
  nicht anbieten, geht hier: Optionen, Rechenwerte, Unterzonen.

In der Ansicht:

| Tun | Wirkung |
| --- | --- |
| Teil ziehen | verschiebt es parallel zum Bildschirm; in „Vorne“, „Seite“ und „Oben“ genau in dieser Ebene |
| Quadrat ziehen | ändert Größe, Röhrenpunkte oder die Spitze einer Pyramide |
| `Umschalt` beim Ziehen | nur entlang einer Achse |
| `Alt` beim Ziehen | feiner (0,01 statt 0,05) |
| leere Fläche ziehen / mit rechter Maustaste oder `Umschalt` / Mausrad | drehen / verschieben / zoomen |
| `Pfeiltasten` | ausgewähltes Teil in der Bildebene schubsen (mit `Umschalt` zehnmal so weit) |
| `V`, `S`, `M`, `E`, `I` | Wählen, Setzen, Malen, Entfernen, Pipette |
| `P`, `Q`, `K`, `L` | Form: Einzeln, Quader, Kugel, Linie (`Esc` bricht ab) |
| `X` | Spiegeln ein und aus |
| `,` / `.` | voriger / nächster Block der eigenen Palette |
| `Alt`+Klick | Block aufnehmen |
| `Bild↑` / `Bild↓` | obere Ebenen aus- und einblenden (bei Blöcken) |
| `1`–`4`, `F`, `B` | 3D/Vorne/Seite/Oben, alles zeigen, Blöcke ↔ Formen |
| `Strg+Z` / `Strg+Y`, `Strg+D`, `Entf` | rückgängig / wiederholen (Formen und Blöcke), verdoppeln, löschen |
| `Alt+↑` / `Alt+↓` | Teil in der Liste nach oben / unten (oben gewinnt bei Überschneidung) |

**Formen** zeigt die Teile als glatte Körper, **Blöcke** das fertige Raster mit dem gewählten Teil hervorgehoben.
Die Auswahlfelder über der Ansicht schalten die Varianten der Figur um. Teile, die gerade nicht gelten, erscheinen in
der Liste blass.

Felder nehmen Zahlen (auch mit Komma) oder Formeln wie `headCy + 1.5*hs`. Beim Ziehen bleiben Formeln erhalten:
Aus `2.7*hs` wird z. B. `3.1*hs`, aus `neckY - 2` wird `neckY - 1.5`. So passen kopierte Figuren auch nach dem Umbau
noch zu allen Varianten.

Der Entwurf bleibt im Browser gespeichert, auch beim Schließen. **Übernehmen** legt die Figur in deine Bibliothek,
**Herunterladen** speichert sie als `.json` zum Teilen.

## Koordinaten

Die Figur schaut nach **Norden (−z)**. `x` zeigt nach rechts (Osten), `y` nach oben, `z` nach hinten (Süden).
Eine Einheit entspricht bei Größe 1,0 einem Block. Der Boden liegt bei `y = 0`, nur was darüber liegt, wird gebaut.
Erlaubt sind `|x| ≤ 16`, `y ≤ 32` und `|z| ≤ 24`.

## Aufbau

```json
{
  "format": "wuerfelwerk-vorlage",
  "version": 1,
  "id": "schwein",
  "name": "Schwein",
  "title": "Schweine",
  "author": "Dein Name",
  "license": "CC0",
  "description": "Kurze Beschreibung",
  "options": [ … ],
  "defaults": { "coat": "pink", "eyes": "black" },
  "vars": [ … ],
  "parts": [ … ],
  "eyes": { … },
  "nose": { … },
  "zoneLabels": { "muzzle": "Rüssel" },
  "coats": { … }
}
```

| Feld | Bedeutung |
| --- | --- |
| `id` | eindeutiger Name, Kleinbuchstaben, Ziffern, `_` und `-`. Die ids der mitgelieferten Figuren sind vergeben: `cat`, `dog`, `fox`, `rabbit`, `cow`, `pig`, `sheep`, `chicken`, `penguin`, `snowman`. |
| `name` | Name des Tiers, z. B. in „Schwein schaut nach Norden“ |
| `title` | Wortanfang der Überschrift: „Schweine“ + „statue“. Standard: `name` |
| `maxScale` | optional: größter Wert des Reglers „Größe“, 1 bis 4 (Standard 2,8). Kleine Tiere dürfen so genauso hoch werden wie große, die Kuh hat z. B. 4. |
| `options` | Knöpfe im Tool, z. B. Haltung oder Ohrenform |
| `defaults` | Startwerte für Fell (`coat`) und Augenfarbe (`eyes`) |
| `vars` | Rechenwerte für Formeln |
| `parts` | Körperteile aus Grundformen |
| `eyes`, `nose` | Augen und Nase, die auf die Vorderseite gemalt werden |
| `coats` | Fellvarianten |
| `zoneLabels` | eigene Namen für Zonen unter „Materialien“ im Reiter „Bauen“ |

## Formeln

Überall, wo eine Zahl steht, darf auch eine Formel als Text stehen: `"1.75*hs"`, `"headCy + 1.5*hs"`,
`"max(0.4*hs, step*0.55)"`. Erlaubt sind `+ - * /`, Klammern und `min`, `max`, `abs`, `sqrt`, `floor`, `ceil`, `round`.

Vorgegebene Werte:

- `hs`: Kopfgröße aus dem Tool (0,8 bis 1,4). Damit wächst der Kopf mit.
- `step`: Größe eines Blocks in Modelleinheiten (1 / Größe). Nützlich, damit dünne Teile nie dünner als ein Block
  werden: `"max(0.3*hs, step*0.55)"`.

## Optionen

```json
{ "key": "ears", "label": "Ohren", "choices": [["up", "Stehohren"], ["floppy", "Schlappohren"]], "default": "up",
  "hint": "Optionaler Hinweistext" }
```

Höchstens 8 Optionen mit je 8 Werten und zusammen 512 Kombinationen. Teile und Rechenwerte
reagieren mit `when` darauf: `"when": { "ears": "floppy" }` oder für mehrere Werte `"when": { "horns": ["short", "long"] }`.

## Rechenwerte (`vars`)

Eine Liste von Blöcken, die der Reihe nach gelten. Spätere Werte dürfen frühere benutzen.

```json
"vars": [
  { "when": { "pose": "sit" }, "set": { "neckY": 8.4 } },
  { "when": { "pose": "lie" }, "set": { "neckY": 4.2 } },
  { "set": { "headCy": "neckY + 2.2*hs" } }
]
```

`headCy` (Höhe der Kopfmitte) nutzt das Tool für Tigerstreifen auf dem Kopf.

## Körperteile (`parts`)

Die Reihenfolge zählt: Liegt ein Punkt in mehreren Teilen, gewinnt das erste. Kleine Teile wie Schnauze und Ohren
gehören deshalb nach oben, der Rumpf nach unten.

Gemeinsame Felder:

| Feld | Bedeutung |
| --- | --- |
| `zone` | Körperzone, bestimmt Farbe und Namen (siehe unten) |
| `shape` | `ellipsoid`, `superellipsoid`, `tube` oder `pyramid` |
| `when` | nur bei diesen Optionen |
| `mirror` | `true`: links und rechts gespiegelt (Beine, Ohren, Hörner). Die Form wird für die rechte Seite beschrieben. |
| `id` | Name für `unless` |
| `unless` | Liste von ids: das Teil gilt nicht, wo eines dieser Teile liegt. Damit verschwindet z. B. der Schwanz im Rumpf. |
| `subzones` | andere Zone in einem Teilbereich, z. B. Hufe: `[{ "zone": "hoof", "where": { "yMax": 1.0 } }]` |

In `where` sind `xMin`, `xMax`, `absXMin`, `absXMax`, `yMin`, `yMax`, `zMin`, `zMax` erlaubt. Minimum zählt dazu,
Maximum nicht.

### Formen

```json
{ "shape": "ellipsoid", "center": [0, 4.8, -4.4], "radius": [2.1, 1.9, 1.8], "flatBottom": 0.55 }
```
Ellipsoid. `flatBottom` (optional) macht die Unterseite breiter, damit die Figur gut steht: 1 = rund, kleiner = flacher.

```json
{ "shape": "superellipsoid", "center": [0, 4.2, 0.3], "radius": [2.6, 2.2, 4.4], "power": 2.4 }
```
Kantigere Form für Rümpfe. `power` 2 = Ellipsoid, größer = kastenförmiger.

```json
{ "shape": "tube", "points": [[0, 5, 4.5], [0, 4.6, 5.3], [0, 3.8, 5.6]], "radius": 0.4 }
```
Röhre entlang eines Linienzugs (2 bis 32 Punkte), für Beine, Hälse, Schwänze und Hörner.

```json
{ "shape": "pyramid", "base": [1.2, 6.1, -4.1], "height": 1.6, "halfWidth": 0.8, "halfDepth": 0.4, "tilt": 0.4, "pad": 0.2 }
```
Spitze Ohren: Grundfläche bei `base`, läuft nach oben spitz zu, `tilt` kippt die Spitze nach außen,
`pad` macht die Spitze etwas breiter, damit sie nicht verschwindet.

### Zonen

Bekannte Zonen mit festen Namen: `body`, `haunch`, `head`, `neck` (alle „Fell“), `face` (Gesicht), `leg` (Beine),
`tail` (Schwanz), `chest` (Brust), `muzzle` (Schnauze), `paw` (Pfoten), `ear` (Ohren), `horn` (Hörner), `hoof` (Hufe),
`udder` (Euter), `tailTip` (Schwanzspitze). Eigene Zonen wie `wing` sind erlaubt. Ihren Namen legst du in
`zoneLabels` fest.

Tigerstreifen gibt es auf `body`, `haunch`, `leg`, `head` und `tail`. Ohren bekommen Innenohren, wenn das Fell
`earInner` hat. Schwebende Teile verbindet das Tool automatisch mit dem Rest der Figur.

## Augen und Nase

```json
"eyes": { "on": ["head"], "spots": [{ "x": "0.9*hs", "y": "headCy + 0.45*hs", "rx": "0.3*hs", "ry": "0.3*hs", "mirror": true }] }
```

Die Flecken werden von vorne auf den vordersten Block gemalt, aber nur auf die Zonen in `on`.
Große Augen bekommen automatisch eine Pupille.

## Fellvarianten (`coats`)

```json
"spotted": {
  "name": "Bunt gefleckt",
  "fur": "pink",
  "patches": [["black", 0, 0.4]],
  "patchScale": 2.0,
  "patchSkip": ["muzzle", "hoof"],
  "nose": "brown",
  "earInner": "pink",
  "stripe": "brown",
  "map": { "hoof": "gray" }
}
```

| Feld | Bedeutung |
| --- | --- |
| `fur` | Grundfarbe |
| `nose` | Farbe von Nase bzw. Nasenlöchern |
| `map` | feste Farbe je Zone |
| `patches` | Flecken: `[Farbe, von, bis]` mit Werten zwischen 0 und 1. Je größer der Bereich, desto mehr Fläche |
| `patchScale` | Fleckengröße (Standard 2,2) |
| `patchSkip` | Zonen ohne Flecken |
| `stripe` | Farbe der Tigerstreifen |
| `earInner` | Farbe der Innenohren |

Farben: `white`, `light_gray`, `gray`, `black`, `brown`, `red`, `orange`, `yellow`, `lime`, `green`, `cyan`,
`light_blue`, `blue`, `purple`, `magenta`, `pink`. Daraus wird je nach Blockart Beton, Wolle oder Keramik.
Augenfarben (`defaults.eyes`): `lime`, `yellow`, `light_blue`, `orange`, `black`.
