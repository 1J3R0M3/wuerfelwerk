# Bauwerke importieren

Neben Tieren aus Vorlagen kann das Tool fertige Bauwerke und 3D-Modelle einlesen und dafür Ebenenplan,
Materialliste und Befehle erstellen. Bauwerke lädt man im Reiter „Bauwerke“, 3D-Modelle im
Reiter „Figuren“ über die Kachel „+“. Jede Datei lässt sich auch einfach auf die Seite ziehen.

| Format | Programm | Hinweise |
| --- | --- | --- |
| `.schem` | WorldEdit, FAWE, Sponge (Version 1 bis 3) | am weitesten verbreitet |
| `.litematic` | Litematica | mehrere Regionen werden zu einem Bauwerk zusammengesetzt |
| `.nbt` | Strukturblock in Minecraft | bei mehreren Varianten zählt die erste |
| `.vox` | MagicaVoxel | Farben werden den ähnlichsten Minecraft-Blöcken zugeordnet |

Nicht unterstützt: das alte `.schematic` aus der Zeit vor Minecraft 1.13 (Zahlen-IDs). Solche Dateien lassen sich
mit WorldEdit oder Amulet als `.schem` speichern.

## Was übernommen wird

- alle Blöcke mit ihrem Zustand, z. B. `oak_stairs[facing=north,half=bottom]`. Die Befehle setzen sie genau so.
- Name und Autor, wenn die Datei sie enthält.
- Leere Ränder werden abgeschnitten.

Nicht übernommen werden Inhalte von Kisten und Schildern sowie Tiere und andere Objekte (Entities).

## Was man einstellen kann

Bauwerke wählt und lädt man im Reiter „Bauwerke“, eingestellt werden sie im Reiter „Bauen“:

- **Drehung** in 90°-Schritten. Treppen, Türen, Zäune, Schienen, Schilder und Stämme drehen sich mit.
- **Materialien:** jede Blockart lässt sich durch einen Block aus dem Katalog ersetzen.
- **Innen hohl bauen** und **Grundfläche (Sockel)** wie bei den Tieren.

## Grenzen

- höchstens 1024 Blöcke je Seite und 400.000 Blöcke insgesamt, damit die Vorschau flüssig bleibt.
- Die Vorschau zeigt alle Blöcke als ganze Würfel. Farben unbekannter Blöcke werden aus dem Namen geschätzt.
- In der Materialliste zählen Türen, Betten und hohe Pflanzen einmal, obwohl sie zwei Blöcke belegen.
- Bauwerke bis 64 MB. Geladene Dateien bleiben im Browser gespeichert (IndexedDB); ältere Browser ohne IndexedDB
  behalten nur Dateien bis 2 MB.

## 3D-Modelle (.stl, .obj, .3mf, ZIP)

Figuren aus dem 3D-Druck (MakerWorld, Printables, Thingiverse, …) oder aus Blender werden in Blöcke umgerechnet.
Nach dem Laden öffnet sich das Modell gleich im Editor, wo man einzelne Blöcke nachbessern kann. Anders als
Bauwerke haben sie keine feste Größe. Sie gehören deshalb zu den Figuren: man lädt sie im Reiter „Figuren“ über die
Kachel „+“ und stellt dort die **Höhe in Blöcken** (4 bis 128), Breite und Länge ein; „Oben ist“ und „Dünne Teile“
stehen dort unter „Erweitert“. Die Drehung gehört zum Reiter „Bauen“.

| Format | Hinweise |
| --- | --- |
| `.stl` | binär und als Text |
| `.obj` | nur die Form (`v` und `f`), Farben und Texturen werden ignoriert |
| `.3mf` | aus Bambu Studio, PrusaSlicer, Orca, Cura usw.: alle Objekte und Teile mit ihrer Lage. Farben kommen aus den Materialien, aus den Filamenten (Extruder je Objekt oder Teil) und aus aufgemalten Farben (`paint_color`). Modifier-Teile werden übersprungen. |
| `.zip` | z. B. der Download von MakerWorld: alle `.stl`, `.obj` und `.3mf` darin werden zu einer Figur, jede Datei als eigenes Teil |

Dateien bis 500 MB und 4 Millionen Dreiecke. ZIP-Archive mit Passwort lassen sich nicht öffnen.

- **Oben ist:** STL-Dateien für den 3D-Druck haben meist z oben, OBJ-Dateien aus Blender und Spielen y oben.
  Das Tool wählt das passend vor. Liegt die Figur auf der Seite, hilft eine andere Achse.
- **Dünne Teile:** „Erhalten“ baut auch Teile, die dünner als ein Block sind (Schwänze, Ohren, Schwerter). Die Figur
  wird dafür etwas fülliger. „Weglassen“ hält sich genauer an die Form.
- **Blöcke:** STL hat keine Farben, die Figur besteht dann aus Glattem Stein. Bei `.3mf` bekommt jede Farbe den
  ähnlichsten Block aus Beton, Wolle oder Keramik (umschaltbar unter „Muster“), höchstens 24 Farben oder Teile. Unter
  „Materialien“ im Reiter „Bauen“ lässt sich jede Farbe bzw. jedes Teil durch einen anderen Block ersetzen.
- **Löcher im Modell** sind kein Problem: Das Tool füllt eingeschlossene Bereiche trotzdem. Mehrere Körper, die sich
  überlappen, werden zusammengefügt. Echte Hohlräume (z. B. das Innere einer Vase) bleiben hohl, wenn das Modell
  geschlossen ist.
- höchstens 256 Blöcke Breite und Länge und 500.000 Blöcke insgesamt. Geladene Modelle bleiben im Browser gespeichert.

## Lizenzen

Viele Bauwerke im Netz stehen unter einer Lizenz. Für den eigenen Gebrauch im Tool ist das meist kein Problem.
Wer fremde Bauwerke selbst weitergibt oder auf einer Seite anbietet, sollte die Bedingungen der Ersteller beachten.
