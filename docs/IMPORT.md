# Bauwerke importieren

Neben Tieren aus Vorlagen kann das Tool fertige Bauwerke einlesen und dafür Ebenenplan, Materialliste und
Befehle erstellen. Datei unter **Vorlagen & Import → Datei laden …** wählen oder auf die Seite ziehen.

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

## Lizenzen

Viele Bauwerke im Netz stehen unter einer Lizenz. Für den eigenen Gebrauch im Tool ist das meist kein Problem.
Wer fremde Bauwerke selbst weitergibt oder auf einer Seite anbietet, sollte die Bedingungen der Ersteller beachten.
