# Umbau: Figuren → Bauwerke → Bauen

Stand: 15.12.2026. Der Umbau ist abgeschlossen, alle fünf Etappen sind in `main`. Das Dokument bleibt als Planungsnotiz stehen.

Noch nicht umgesetzt:
- Formen-Ansicht (schreibgeschützt) über dem Blockmodell im Reiter „Figuren“ (Etappe 3)
- Editor als Overlay mit schreibgeschütztem Modus, heute eine eigene Vollbild-Seite (Etappe 3)
- Klonen von 3D-Modellen
- Umbenennen im eigenen Dialog statt über die Browser-Abfrage
- Aufräumen der alten Speicherschlüssel `tierstatue-*` (nur nach Rückfrage)

## 1. Ziel in einem Satz

Aus „eine Auswahl, in der Tiere, 3D-Modelle und Bauwerke durcheinander liegen“ wird ein Ablauf in drei Schritten:
**Figur einstellen → als Bauwerk festhalten → Bauwerk bauen.**

| Begriff | Besteht aus | Skalierbar | Beispiele heute |
|---|---|---|---|
| **Figur** | Formen (bzw. Dreiecken), wird erst beim Bauen in Blöcke umgerechnet | ja, über Blockmaße | mitgelieferte Tiere, eigene Vorlagen (`.json`), 3D-Modelle (`.stl/.obj/.3mf/ZIP`) |
| **Bauwerk** | festen Blöcken | nein | „Neues Bauwerk“ aus dem Editor, `.schem/.litematic/.nbt/.vox`, **neu:** aus einer Figur gespeichert |
| **Bauvorhaben** (neu) | Bauwerk + Sockel + Drehung + Materialtausch + Standort + Fortschritt | – | heute implizit: die globalen Einstellungen plus `tierstatue-plan-v1` |

## 2. Was heute da ist (kurz)

- **Ein** Einstellungsobjekt `settings` (`tierstatue-v2`) für alles. `settings.animal` ist die gewählte Figur *oder* das gewählte Bauwerk.
  Größe, Breite, Länge, Kopf, Höhe (3D), Blockart, Drehung und Sockel sind **global**, nur Optionen, Fell, Augen und Blocktausch merkt sich jede Figur in `settings.per`.
- `library` (`lib/templates.svelte.ts`) hält vier Listen: `BUILTIN`, `custom` (JSON-Vorlagen, `tierstatue-vorlagen`),
  `structures` (Importe in IndexedDB `wuerfelwerk/dateien`, eigene Bauwerke `eigen-*` in `tierstatue-eigenbau`) und `meshes` (IndexedDB).
- Der Block-Pinsel (`tierstatue-pinsel-v1`) speichert Änderungen je Subjekt **und je Form** (`ShapeAt`). Damit lassen sich heute auch
  Tiere und 3D-Modelle blockweise ändern. Eigene Bauwerke sind ein leeres Raster plus Pinsel-Änderungen.
- Der Blocktausch (`settings.swaps`) läuft über „Rollen“: bei Tieren je **Körperzone** (Körper, Kopf, Bein …), bei 3D-Modellen je **Farbgruppe**,
  bei Bauwerken je **Blockart**. Das ist schon heute eine Mischung aus A und B (siehe Abschnitt 6).
- Fortschritt (`tierstatue-plan-v1`): `done[subjectId]` sind Reihen-Schlüssel, die vom **Inhalt** der Reihe abhängen, `layers[subjectId]` die
  zuletzt angesehene Ebene, `pos` der Standort (global).
- Unterseiten über den Hash: `#/` (Bauplan) und `#/editor`, `#/editor/<id>` (Vollbild-Editor).
- Der Editor (`editor/Editor.svelte`) kann zwei Dinge: Vorlage (Teile/Blöcke/Figur/Quelltext) oder Subjekt (nur Blöcke).

## 3. Zielbild

### 3.1 Reiter

Die drei Reiter bestimmen jetzt auch die Hauptansicht. Ich schlage vor, sie **aus der linken Spalte in die Kopfzeile** zu holen
(„① Figuren · ② Bauwerke · ③ Bauen“). Sie ersetzen dort die Links „Bauplan / Editor“. Die linke Spalte zeigt die Einstellungen des Reiters.

**① Figuren**
1. Figurenauswahl (bestehende `FigureGallery`), Tiere, eigene Vorlagen und 3D-Modelle gemeinsam. Letzte Kachel „+“: 3D-Modell **oder** `.json`-Vorlage laden.
2. Aktionen zur gewählten Figur: *Klonen*, *Formen bearbeiten* (öffnet Editor-Overlay), *Herunterladen* (`.wuerfelwerk.json`), *Entfernen* (nur eigene).
   Mitgelieferte Tiere: „Bearbeiten“ legt wie heute eine Kopie an.
3. Einstellungen der Figur wie bisher: Optionen, Größe, Breite, Länge, Kopfgröße. Bei 3D-Modellen nur die Maße (Höhe, Breite, Länge);
   „Oben ist“ und „dünne Teile“ in einem eingeklappten Abschnitt „Erweitert“ (Entscheidung 3).
4. Ausklappbare Abschnitte „Muster“: Fell (+ Flecken neu verteilen), Augenfarbe, Blockart (Beton/Wolle/Keramik).
5. Ganz unten: **„Als Bauwerk speichern“** → legt ein Bauwerk an, wählt es aus und springt nach ③ Bauen (Entscheidung 6).

Die Einstellungen merkt sich jede Figur selbst („Preset“ je Figur, im Browser). Es gibt keine globalen Maße mehr.

**② Bauwerke**
1. Liste nur mit Bauwerken (eigene, importierte, aus Figuren gespeicherte). Je Eintrag Name, Maße, Herkunft („aus Katze“, „.schem“).
2. Aktionen: *Neues Bauwerk*, *Klonen*, *Bearbeiten* (Editor-Overlay, Blöcke), *Umbenennen*, *Entfernen*.
3. Import nur noch für Block-Formate `.schem/.litematic/.nbt/.vox`. Kein 3D-Import, keine Figuren.

**③ Bauen**
1. Gewähltes Bauwerk (Kurzanzeige, Wechsel über ②).
2. Drehung, Innen hohl (Entscheidungen 1 und 2).
3. Grundfläche wie bisher, **neu bei „Eigene Maße“: Position** (Versatz Ost–West / Nord–Süd, begrenzt, sodass die Figur auf der Fläche bleibt; Knopf „Mittig“).
4. Materialien: Liste der Materialien des Bauwerks mit Beispielblock, je Eintrag tauschbar (Verfahren siehe Abschnitt 6). Materialliste mit Stückzahlen darunter.
5. Koordinaten im Spiel (zieht aus dem Ebenenplan hierher).
6. „Als Bauvorhaben speichern“ (optional) und **„Bauansicht öffnen“**.

**„Aussehen“ entfällt.** Fell/Augen/Blockart → ①, Blocktausch → ③.

### 3.2 Ansichten

| Reiter | Hauptansicht |
|---|---|
| ① Figuren | Eine 3D-Ansicht: Formen (durchsichtig, schreibgeschützt) über dem live umgerechneten Blockmodell, Umschalter „Formen / Blöcke / beides“. Dafür wird `EditorView` mit `readonly` wiederverwendet. |
| ② Bauwerke | Blockmodell (`ModelView`), ohne Sockel, unverändert ausgerichtet. |
| ③ Bauen | Blockmodell mit Sockel, Drehung und Tausch (`ModelView`), Kompass wie heute. |
| Bauansicht | Vollbild: Ebenenplan groß, daneben 3D, oben Name, Ebene, Fortschritt, „Exportieren …“, „Zurück“. Optional im 3D: Fertiges kräftig, Offenes blass. |
| Editor | **Eine** Komponente als Overlay über der Seite, Modus `figur` (Teile/Figur/Quelltext) oder `bauwerk` (Blöcke). `readonly` blendet Werkzeuge und Eingaben aus. |

Export: Knopf „Exportieren …“ öffnet einen Dialog mit `.schem`, `.litematic`, `.nbt`, Befehle (kopieren / `.mcfunction`) und dem Litematica-Ursprung.
`ExportCard` und `Commands` werden dessen Inhalt.

Adressen (Hash bleibt): `#/figuren`, `#/bauwerke`, `#/bauen`, `#/bauen/ansicht`, `#/figur/<id>/bearbeiten`, `#/bauwerk/<id>/bearbeiten`.
Alte Adressen leiten um: `#/` → `#/figuren` bzw. letzter Reiter, `#/editor` → Figuren-Editor mit Entwurf, `#/editor/<id>` → je nach Art Bauwerk-Editor oder Figuren-Reiter.

## 4. Komponenten und Stores: bleibt, zieht um, fällt weg

### Komponenten

| Heute | Künftig |
|---|---|
| `App.svelte` | bleibt, stark umgebaut: Layout je Reiter statt fester Karten, Overlay und Bauansicht |
| `SiteNav.svelte` | bleibt, trägt die drei Reiter statt „Bauplan / Editor“ |
| `SettingsPanel.svelte` | bleibt als Rahmen der linken Spalte; der gewählte Reiter wandert in einen Store (`lib/ui.svelte.ts`) |
| `settings/FigureFields.svelte` | wird `FigurenPanel`: Galerie + „+“, Figuren-Aktionen, Maße, Muster-Abschnitte, „Als Bauwerk speichern“. Die Startkarten „Neues Bauwerk“ / „3D-Modell laden“ verteilen sich auf ② und „+“ |
| `settings/LookFields.svelte` | **fällt weg**; Fell/Augen/Blockart → `FigurenPanel`, `SwapPanel` → `BauenPanel` |
| `settings/BuildFields.svelte` | wird `BauenPanel` (Sockel, Drehung, Hohl, Materialien, Koordinaten, Bauvorhaben, Bauansicht) |
| `TemplatePanel.svelte` | wird `BauwerkePanel`; die Figuren-Teile („Eigene Figuren“, Vorlage herunterladen) ziehen nach ① |
| `FigureGallery.svelte` | bleibt, bekommt die „+“-Kachel und Vorschaubilder für 3D-Modelle |
| `PedestalFields.svelte` | bleibt, + Position bei „Eigene Maße“ |
| `SwapPanel.svelte` | zieht nach ③, liest/schreibt das Bauvorhaben statt `settings.swaps` |
| `ModelView.svelte` | bleibt (② und ③, Bauansicht); „Bearbeiten“-Knopf darin fällt weg, optional Fortschritts-Darstellung |
| `LayerPlan.svelte` | bleibt für die Bauansicht; „Koordinaten im Spiel“ zieht als eigene Komponente nach ③ |
| `MaterialList.svelte` | bleibt (③ und Bauansicht) |
| `ExportCard.svelte`, `Commands.svelte` | werden Inhalt von `ExportDialog.svelte` (neu) |
| `Stats.svelte`, `LoadOverlay.svelte`, `CoatPicker`, `EyePicker`, `Segmented`, `RangeField`, `BlockOptions`, `PixelIcon` | bleiben |
| `editor/Editor.svelte` | bleibt, wird Overlay mit Props `mode: 'figur' \| 'bauwerk'`, `readonly` |
| `editor/EditorView.svelte` | bleibt, auch für die Figuren-Hauptansicht (readonly) |
| `editor/BlocksTab`, `ToolRail`, `BlockPicker` | bleiben, nur noch im Modus `bauwerk` |
| `editor/PartsTab`, `FigureTab`, `SourceTab`, `PartInspector`, `SpotInspector` | bleiben, nur im Modus `figur`; in `readonly` deaktiviert |
| neu | `BauansichtPage.svelte`, `ExportDialog.svelte`, `CoordsField.svelte`, `BauwerkList.svelte` |

### Stores (`src/lib`)

| Heute | Künftig |
|---|---|
| `state.svelte.ts` (`settings`, `subject`, `fileStatus`) | wird aufgeteilt: `figures.svelte.ts` (gewählte Figur + Preset je Figur), `bauwerke.svelte.ts` (gewähltes Bauwerk), `vorhaben.svelte.ts` (Bauen-Einstellungen, gespeicherte Vorhaben). `fileStatus` und `theme` bleiben. |
| `templates.svelte.ts` (`library`) | bleibt als Speicherschicht, bekommt getrennte Sichten `figures` / `bauwerke` und „aus Raster speichern“. `library.all` bleibt intern für Builder/Worker. |
| `builder.svelte.ts` | bleibt unverändert; es laufen je nach Ansicht bis zu zwei Builder (Figur, Vorhaben) |
| `brush.svelte.ts` | bleibt, aber **nur noch für Bauwerke** (`ShapeAt` ist dort immer `{}`) |
| `editor.svelte.ts` | bleibt; `openSubject` nur für Bauwerke, `loadFile` verteilt nach Art; Overlay-Zustand |
| `plan.svelte.ts` | bleibt, Schlüssel werden Vorhaben-IDs statt Subjekt-IDs; `pos` wandert ins Vorhaben |
| `route.svelte.ts` | neue Adressen + Umleitungen |
| `idb.ts` | bleibt; später Version 2 mit Store `vorhaben` (siehe 5.3) |
| `palette.svelte.ts`, `thumbs.ts`, `summary.ts` | bleiben (`lookSummary` geht in `figureSummary` auf) |

Im Kern (`src/core`) ändert sich wenig: `voxelize.ts` bekommt den Sockel-Versatz und optional Teil-Kennungen je Block,
`settings.ts` wird in Figur- und Bauen-Einstellungen geteilt, neu kommt `core/migrate.ts` (reine Funktionen, testbar).

## 5. Datenmodell und Migration

### 5.1 Neue Typen (Skizze)

```ts
/** je Figur gemerkt, ersetzt die globalen Maße + settings.per */
interface FigurePreset { opts; coat; eyes; family; seed; scale; width; length; head; meshH }

/** Bauwerk = StructureDef wie heute, plus Herkunft und optional Teil-Kennungen */
interface StructureDef { ...; format: 'schem' | … | 'own' | 'figur';
  origin?: { figure: string; preset: FigurePreset };     // „aus Katze“
  parts?: { names: string[]; data: Uint8Array };          // Körperzone je Block, für Tausch nach Teilen
}

/** Bauvorhaben */
interface Vorhaben { id; name; bauwerk: string;
  facing; hollow; pedestal; pedShape; pedSize; pedMargin; pedW; pedD; pedH; pedMat; pedX; pedZ;
  swaps: Record<string, string>;            // A: Material → Block
  regionSwaps?: { seed: V3; block: string }[];  // B, falls gewünscht
  pos: Pos | null; done: string[]; layer: number;
  frozen?: true;                            // fertige Ebenen liegen in IndexedDB
}
```

„Als Bauwerk speichern“ = `buildStatue(figur, preset, ohne Sockel, Norden, massiv, ohne Tausch)` → Raster → als `.schem` verpackt
(der Export existiert schon) → in IndexedDB `dateien` mit `kind: 'structure'`. Damit läuft Bauen **immer** über `StructureDef`;
der bestehende Pfad für Bauwerke (Drehung, Sockel, Hohlbau, Tausch, Pinsel) wird zum einzigen Pfad.

### 5.2 Grundregeln

1. **Alte Schlüssel werden nur gelesen, nie gelöscht oder überschrieben**, mindestens bis eine spätere, eigene Aufräum-Etappe.
   So bleibt ein Zurückrollen auf die alte Fassung möglich (sie sieht dann den Stand vor dem Umbau).
2. Migration läuft einmal beim Start, als reine Funktion `migrate(alteDaten) → neueDaten` in `core/migrate.ts`, mit Tests aus echten Speicherständen.
   Ein Merker `wuerfelwerk-migration` mit Versionsnummer verhindert doppeltes Ausführen.
3. Neue Schlüssel bekommen das Präfix `wuerfelwerk-` (IndexedDB heißt schon so). Die bestehenden `tierstatue-*`-Schlüssel, die unverändert
   weiterbenutzt werden (Vorlagen, Eigenbau, Pinsel, Palette, Werkstatt), behalten ihren Namen.

### 5.3 Was wohin wandert

| Daten heute | Schlüssel | Künftig |
|---|---|---|
| Eigene Vorlagen (JSON) | `tierstatue-vorlagen` | unverändert, sind Figuren |
| Entwurf im Editor | `tierstatue-werkstatt` | unverändert |
| 3D-Modelle | IDB `dateien`, `kind: 'mesh'` (+ Altbestand `tierstatue-modelle`) | unverändert, sind Figuren |
| Importierte Bauwerke | IDB `dateien`, `kind: 'structure'` (+ `tierstatue-importe`) | unverändert, sind Bauwerke |
| Eigene Bauwerke | `tierstatue-eigenbau` + Pinsel | unverändert |
| Aus Figur gespeicherte Bauwerke | – | **neu:** IDB `dateien`, `kind: 'structure'`, `.schem`-Bytes + Zusatzfelder `name`, `origin`, `parts`. Die alte Fassung würde sie beim Zurückrollen sogar als normale Importe zeigen. |
| Globale Maße + `settings.per` | `tierstatue-v2` (bzw. `katzenstatue-v1`) | `wuerfelwerk-figuren-v1`: Preset je Figur. Für jede Figur mit Eintrag in `per` und für die gewählte: deren Optionen/Fell/Augen + die bisher globalen Maße. |
| Sockel, Drehung, Hohl, `swaps` | `tierstatue-v2` | Startwerte für Bauen; für migrierte Vorhaben (unten) genau übernommen |
| Pinsel-Änderungen an **Bauwerken** | `tierstatue-pinsel-v1` | unverändert |
| Pinsel-Änderungen an **Tieren / 3D-Modellen** | `tierstatue-pinsel-v1` (Einträge mit `ShapeAt`) | je (Figur, Form) mit Änderungen **ein neues Bauwerk** „Katze (bearbeitet)“: Figur mit dieser Form und den gemerkten Mustern bauen, Änderungen anwenden, als Raster speichern. 3D-Modelle erst, wenn IndexedDB geladen ist. Ein Hinweis nennt, was umgewandelt wurde. |
| Fortschritt `done[id]`, `layers[id]` | `tierstatue-plan-v1` | je Subjekt mit Haken **ein Bauvorhaben** mit den damals gültigen Einstellungen. Weil die Reihen-Schlüssel am Inhalt hängen, bleiben die Haken erhalten, solange das Raster gleich herauskommt; geänderte Reihen verlieren nur ihren eigenen Haken (wie heute). Ist es eine Figur, entsteht zuerst das Bauwerk wie oben. |
| Standort `pos` | `tierstatue-plan-v1` | Standort jedes migrierten Vorhabens und Vorgabe für neue |
| Gewählter Reiter | `tierstatue-reiter` | `figure`/`look` → Figuren, `files` → Bauwerke, `build` → Bauen |
| Gespeicherte Bauvorhaben | – | Einstellungen in `wuerfelwerk-vorhaben-v1` (klein), fertige Ebenen in IDB-Store `vorhaben` (Version 2) |

**Vorsicht IndexedDB-Version:** Der heutige Code reagiert nicht auf `versionchange`. Ist noch ein alter Tab offen, blockiert er das Upgrade,
und `open()` gibt dann `null` zurück, als gäbe es keine IndexedDB. Deshalb: in Etappe 1 `onversionchange → close()` und „warten statt aufgeben“
bei `onblocked` einbauen (ohne Versionswechsel), den Wechsel auf Version 2 erst in Etappe 4.

### 5.4 Alte Vorlagendateien

`wuerfelwerk-vorlage` und `tierstatue-vorlage` laden weiter über `validateTemplate` (nichts ändert sich am Format). Sie landen als Figur in ①,
egal ob über „+“ oder per Ziehen auf die Seite. Neu: Tests mit je einer Datei beider Formatnamen (`beispiele/schwein.wuerfelwerk.json` plus eine Kopie mit altem Namen).
Ziehen auf die Seite erkennt die Art und springt in den passenden Reiter.

## 6. Offene Frage: Wie werden Materialien getauscht?

Heute ist es schon gemischt: Tiere tauschen je **Körperzone** (Kopf, Körper, Bein …), 3D-Modelle je **Farbgruppe**, Bauwerke je **Blockart**.
Mit dem Umbau ist alles beim Bauen ein Bauwerk. Wenn wir nichts tun, geht die Körperzonen-Wahl verloren.

**(A) je Materialtyp für das ganze Bauwerk** (Stone → Cobblestone)

- \+ einfach zu verstehen, die Liste ist kurz (so lang wie die Materialliste) und passt 1:1 zu ihr
- \+ robust: ändert man das Bauwerk, bleibt der Tausch gültig
- \+ für importierte Bauwerke heute schon genau so umgesetzt, wenig Arbeit
- − grob: weißer Beton in Bauch und Augen wird zusammen getauscht
- − Figuren verlieren die heutige Wahl je Körperteil

**(B) je zusammenhängendem Bereich, automatisch erkannt**

- \+ sehr genau: linkes und rechtes Auge getrennt, Flecken einzeln
- \+ braucht keine Zusatzinformation, klappt auch bei `.schem`-Importen
- − viele Bereiche: Fellflecken, Streifen und Rauschen ergeben schnell Hunderte; als Liste unbrauchbar, braucht Anklicken im 3D
- − instabil: ändert man das Bauwerk, verschmelzen oder zerfallen Bereiche, der Tausch passt nicht mehr (Speichern über einen Startblock, der kann danach falsch liegen)
- − „zusammenhängend“ ist nicht eindeutig (berühren sich Bereiche über Kanten? Gehört der Sockel dazu?)
- − Rechenaufwand gering (Flood-Fill), aber Oberfläche und Speichern sind aufwendig

**Mein Vorschlag:** A als Standard, dazu **„nach Teilen“** als Zwischenweg statt B:
Beim Speichern einer Figur als Bauwerk merken wir je Block die Körperzone bzw. Farbgruppe (`parts`). Hat ein Bauwerk solche Teile,
zeigt ③ eine Umschaltung „nach Material / nach Teilen“; „nach Teilen“ ist genau die heutige Wahl je Körperteil und die alten `swaps` lassen sich 1:1 übernehmen.
B kommt höchstens später als Werkzeug „Bereich anklicken und tauschen“ (Pipette-artig im 3D), nicht als Liste. Bis dahin gibt es dafür
den Bauwerk-Editor (Malen-Werkzeug), der genau das schon kann.

## 7. Etappen

Jede Etappe ist ein eigener Branch mit PR auf `main`, läuft für sich, besteht `check`, `test`, `build` und einen Browsertest, und wird erst nach deinem OK gemergt
(`main` geht direkt live). Commits je in sich geschlossener Änderung.

**Etappe 1: Reiter neu ordnen (nur Oberfläche, kein neues Datenmodell)**
- Reiter „Figuren“, „Bauwerke“, „Bauen“; „Aussehen“ aufgelöst (Muster → Figuren als ausklappbare Abschnitte, Blocktausch → Bauen).
- „+“-Kachel in der Galerie für 3D-Modelle und `.json`; Bauwerke-Reiter nur mit Bauwerk-Liste und Block-Import; „Koordinaten im Spiel“ nach Bauen.
- Sockel-Position bei „Eigene Maße“ (`pedX`, `pedZ` in `voxelize`, mit Tests).
- `idb.ts`: `onversionchange`/`onblocked` absichern.
- Noch gemeinsame Auswahl wie heute (Figur oder Bauwerk), Hauptansicht unverändert. Migration nur des Reiter-Schlüssels.
- Nutzen sofort sichtbar, Risiko klein.

**Etappe 2: Bauwerk als eigenständiges Ergebnis**
- Getrennte Auswahl: gewählte Figur (①) und gewähltes Bauwerk (②/③). Presets je Figur statt globaler Maße.
- „Als Bauwerk speichern“, „Klonen“ für Figuren und Bauwerke, Umbenennen.
- Bauen arbeitet immer auf einem Bauwerk; Drehung/Hohl/Sockel/Tausch gehören zu Bauen.
- Migration Einstellungen, Pinsel-Änderungen an Figuren, Fortschritt (Abschnitt 5.3). Block-Pinsel nur noch für Bauwerke.
- Teil-Kennungen beim Speichern („nach Teilen“-Tausch), falls du dem Vorschlag in Abschnitt 6 folgst.
- Die größte und riskanteste Etappe; deshalb zuerst `core/migrate.ts` mit Tests aus echten Speicherständen, dann die Oberfläche.

**Etappe 3: Ansichten und Editor-Overlay**
- Hauptansicht je Reiter (Tabelle in 3.2), Figuren-Ansicht mit `EditorView` readonly.
- Editor als Overlay mit `mode` und `readonly`; „Bauplan / Editor“ in der Kopfzeile fallen weg, Reiter wandern in die Kopfzeile.
- Neue Adressen, alte leiten um.

**Etappe 4: Bauvorhaben und Bauansicht**
- Bauansicht im Vollbild (Ebenenplan + 3D), Export-Dialog.
- „Als Bauvorhaben speichern“ mit fertigen Ebenen (IndexedDB Version 2, Store `vorhaben`); Fortschritt und Standort je Vorhaben.
- Hat sich das Bauwerk seit dem Speichern geändert: Hinweis „Bauwerk wurde geändert, Ebenen neu berechnen?“, sonst bleibt das Vorhaben wie gespeichert.

**Etappe 5 (optional): Feinschliff**
- Fortschritt im 3D, Vorschaubilder in der Bauwerk-Liste.
- Aufräumen alter Speicherschlüssel frühestens hier, nach Rückfrage.

## 8. Was ich für Feature-Creep halte

Weglassen oder verschieben:
- **Bereichstausch (B):** entfällt (Entscheidung 5); für Einzelfälle gibt es das Malen-Werkzeug im Bauwerk-Editor.
- **Formen-Bearbeitung von 3D-Modellen:** Dreiecke lassen sich nicht sinnvoll als Formen bearbeiten. „Klonen“ heißt dort nur: zweites Preset auf dieselbe Datei.
- **Bauwerk folgt der Figur automatisch** (ändert man die Katze, ändert sich das Bauwerk mit): nein. Ein Bauwerk ist ein Schnappschuss, die Herkunft steht nur dabei.
- **Mehrere benannte Presets je Figur:** zuerst ein Preset je Figur; wer zwei Varianten will, klont die Figur.
- **Zwei Ansichten nebeneinander** (Formen links, Blöcke rechts) in ①: eine Ansicht mit Umschalter reicht und ist auf kleinen Bildschirmen besser.
- **Fortschritt im 3D** und **Vorschaubilder für Bauwerke:** schön, aber Etappe 5.
- **Bauvorhaben als Datei teilen / Sicherung aller Browserdaten:** später, falls gewünscht.
- **Benannte Block-Paletten** (wie GIMP): bleibt wie besprochen zurückgestellt.

## 9. Entscheidungen (11.12.2026)

| # | Frage | Entscheidung |
|---|---|---|
| 1 | Drehung | **Bauen.** Bauwerke werden immer nach Norden gespeichert. |
| 2 | Hohlbau | **Bauen.** Bauwerke bleiben massiv gespeichert. |
| 3 | 3D-Modelle „nur Maße“ | „Oben ist“ und „dünne Teile“ bleiben, eingeklappt unter **„Erweitert“**. |
| 4 | Blockart (Beton/Wolle/Keramik) | **Figuren**, als Muster; bestimmt die Beispielmaterialien. |
| 5 | Materialtausch | **A + „nach Teilen“** (Abschnitt 6). Kein Bereichstausch (B). |
| 6 | Nach „Als Bauwerk speichern“ | **Direkt nach Bauen**, das neue Bauwerk ist gewählt. |
| 7 | Gleiche Figur erneut speichern | **Immer ein neues Bauwerk** („Katze 2“), nichts wird überschrieben. |
| 8 | Speichern vor dem Bauen | **Ja, immer.** Bauen arbeitet nur auf gespeicherten Bauwerken. |
| 9 | Block-Änderungen an Tieren / 3D-Modellen | **In Bauwerke umwandeln** wie in 5.3, mit Hinweis. |
| 10 | Bauvorhaben | **Einfache Liste:** Name, Bauwerk, Fortschritt; öffnen, umbenennen, löschen. |
| 11 | Reiter | **In die Kopfzeile** („① Figuren · ② Bauwerke · ③ Bauen“) statt „Bauplan / Editor“. |
| 12 | Branches | **Erst `fix/feedback-runde-1` nach `main`**, dann je Etappe ein eigener Branch mit PR; Merge erst nach OK. |

Folgen für den Plan:
- Etappe 5 enthält keinen Bereichstausch mehr.
- Da Speichern Pflicht ist, braucht ③ einen klaren leeren Zustand: „Noch kein Bauwerk gewählt“ mit Wegen zu ① („Figur als Bauwerk speichern“) und ② (Bauwerk wählen oder importieren).
- Die Reiter in die Kopfzeile zu holen, gehört zur Ansichts-Etappe (3). In Etappe 1 bleiben sie in der linken Spalte, nur mit neuer Aufteilung.
