# Bauwerke importieren

Neben Tieren aus Vorlagen kann das Tool fertige Bauwerke und 3D-Modelle einlesen und dafür Ebenenplan,
Materialliste und Befehle erstellen. Datei im Reiter **Dateien → Datei laden …** wählen oder auf die Seite ziehen.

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

- **Drehung** in 90°-Schritten. Treppen, Türen, Zäune, Schienen, Schilder und Stämme drehen sich mit.
- **Blöcke selbst wählen:** jede Blockart lässt sich durch einen Block aus dem Katalog ersetzen.
- **Innen hohl bauen** und **Grundfläche (Sockel)** wie bei den Tieren.

## Grenzen

- höchstens 1024 Blöcke je Seite und 400.000 Blöcke insgesamt, damit die Vorschau flüssig bleibt.
- Die Vorschau zeigt alle Blöcke als ganze Würfel. Farben unbekannter Blöcke werden aus dem Namen geschätzt.
- In der Materialliste zählen Türen, Betten und hohe Pflanzen einmal, obwohl sie zwei Blöcke belegen.
- Bauwerke bis 2 MB Dateigröße bleiben im Browser gespeichert. Größere muss man nach dem Neuladen der Seite erneut importieren.

## 3D-Modelle (.stl, .obj)

Figuren aus dem 3D-Druck (Printables, Thingiverse, …) oder aus Blender werden in Blöcke umgerechnet. Anders als
Bauwerke haben sie keine feste Größe: die **Höhe in Blöcken** (4 bis 128) stellt man im Reiter „Figur“ ein, dazu
Breite, Länge und Drehung.

| Format | Hinweise |
| --- | --- |
| `.stl` | binär und als Text, bis 64 MB und 2 Millionen Dreiecke |
| `.obj` | nur die Form (`v` und `f`), Farben und Texturen werden ignoriert |

- **Oben ist:** STL-Dateien für den 3D-Druck haben meist z oben, OBJ-Dateien aus Blender und Spielen y oben.
  Das Tool wählt das passend vor. Liegt die Figur auf der Seite, hilft eine andere Achse.
- **Dünne Teile:** „Erhalten“ baut auch Teile, die dünner als ein Block sind (Schwänze, Ohren, Schwerter). Die Figur
  wird dafür etwas fülliger. „Weglassen“ hält sich genauer an die Form.
- **Block:** STL hat keine Farben. Die Figur besteht aus Glattem Stein, im Reiter „Aussehen“ unter
  „Blöcke selbst wählen“ lässt sich jeder andere Block nehmen.
- **Löcher im Modell** sind kein Problem: Das Tool füllt eingeschlossene Bereiche trotzdem. Mehrere Körper, die sich
  überlappen, werden zusammengefügt. Echte Hohlräume (z. B. das Innere einer Vase) bleiben hohl, wenn das Modell
  geschlossen ist.
- höchstens 256 Blöcke Breite und Länge und 500.000 Blöcke insgesamt. Modelle bis 2 MB bleiben im Browser gespeichert.

## Lizenzen

Viele Bauwerke im Netz stehen unter einer Lizenz. Für den eigenen Gebrauch im Tool ist das meist kein Problem.
Wer fremde Bauwerke selbst weitergibt oder auf einer Seite anbietet, sollte die Bedingungen der Ersteller beachten.
