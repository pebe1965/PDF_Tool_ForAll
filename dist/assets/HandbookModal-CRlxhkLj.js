import{c as P,r as k,j as n}from"./index-BCCH9vSJ.js";import{a1 as A,r as S,X as x}from"./App-D8EYz7uT.js";import"./pdfEngine-DLJjENAC.js";import"./projectStorage-D1QNEQ7u.js";/**
 * @license lucide-react v1.55.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const F={name:"menu",size:24,node:[["path",{d:"M4 5h16",key:"1tepv9"}],["path",{d:"M4 12h16",key:"1lakjw"}],["path",{d:"M4 19h16",key:"1djgab"}]]};F.node;const B=P(F),v=`# Handbuch: Toolbox – PDF, Bilder & mehr

**Version:** 1.53.0  
**Zielgruppe:** Einsteiger und neue Nutzer – Schritt für Schritt erklärt, ohne Vorkenntnisse  
**Adresse der Web- & Smartphone-Version:** [toolbox.pberthold.com](https://toolbox.pberthold.com) (Smartphone: \`toolbox.pberthold.com/mobil/\`)

---

## Inhaltsverzeichnis

1. [Willkommen: Was kann die Toolbox?](#1-willkommen-was-kann-die-toolbox)
2. [Datenschutz: Warum bleiben deine Daten bei dir?](#2-datenschutz-warum-bleiben-deine-daten-bei-dir)
3. [Installation, erster Start & Freischaltung](#3-installation-erster-start--freischaltung)
4. [Orientierung auf der Oberfläche](#4-orientierung-auf-der-oberfläche)
5. [Grundlagen: Speichern, Zwischenspeicher & \`.pdftool\`-Projekte](#5-grundlagen-speichern-zwischenspeicher--pdftool-projekte)
6. [Bereich PDF: Bearbeiten, Gestalten & Schreiben](#6-bereich-pdf-bearbeiten-gestalten--schreiben)
7. [Bereich PDF: Ausfüllen, Unterschreiben & Stempeln](#7-bereich-pdf-ausfüllen-unterschreiben--stempeln)
8. [Bereich PDF: Seiten organisieren](#8-bereich-pdf-seiten-organisieren)
9. [Bereich PDF: Schützen, Schwärzen & Bereinigen](#9-bereich-pdf-schützen-schwärzen--bereinigen)
10. [Bereich PDF: Optimieren, Texterkennung (OCR) & Export](#10-bereich-pdf-optimieren-texterkennung-ocr--export)
11. [Bereich PDF: Business (E-Rechnungen & Dokumentvergleich)](#11-bereich-pdf-business-e-rechnungen--dokumentvergleich)
12. [Bereich Bilder & Videos](#12-bereich-bilder--videos)
13. [Bereich E-Mail-Signaturen](#13-bereich-e-mail-signaturen)
14. [Der KI-Assistent (Gemini KI über NotionaryAtlas)](#14-der-ki-assistent-gemini-ki-über-notionaryatlas)
15. [Die Smartphone-App für unterwegs](#15-die-smartphone-app-für-unterwegs)
16. [Einstellungen, feste Arbeitsordner & Updates](#16-einstellungen-feste-arbeitsordner--updates)
17. [Praxis-Rezepte: Häufige Aufgaben Schritt für Schritt](#17-praxis-rezepte-häufige-aufgaben-schritt-für-schritt)
18. [Häufige Fragen (FAQ) & schnelle Hilfe](#18-häufige-fragen-faq--schnelle-hilfe)
19. [Tastenkürzel & kleines Glossar](#19-tastenkürzel--kleines-glossar)

---

## 1. Willkommen: Was kann die Toolbox?

Die **Toolbox – PDF, Bilder & mehr** ist dein digitales Schweizer Taschenmesser für alltägliche Dokumente, Fotos, Videos und E-Mail-Signaturen. Statt für jede Aufgabe eine andere Webseite oder ein teures Abo zu suchen, erledigst du hier alles an einem Ort:

- **PDFs bearbeiten & gestalten:** Text, Checklisten, Haftnotizen, Pfeile, Marker, Tabellen, WordArt, Hintergründe, Rahmen, Vorlagen sowie Kopf- und Fußzeilen einfügen.
- **Unterschreiben & ausfüllen:** Verträge unterschreiben, Stempel setzen (z. B. „BEZAHLT“, „FREIGEGEBEN“), fertige Formulare ausfüllen oder eigene Formularfelder anlegen.
- **PDFs ordnen & umbauen:** Mehrere PDFs und Bilder zusammenführen, Seiten drehen/löschen/sortieren, PDFs mit der Schere teilen, Ränder zuschneiden, auf DIN A4 bringen oder 2/4 Seiten auf ein Blatt setzen.
- **Daten schützen:** Sensible Stellen dauerhaft schwärzen, verpixeln oder weichzeichnen (auch per automatischer Suche nach IBAN, E-Mail oder Telefon), PDFs mit Passwort verschlüsseln und versteckte Metadaten mit 1 Klick löschen.
- **Scans & Exporte:** Gescannte PDFs per Texterkennung (OCR) durchsuchbar machen, PDFs in Word (\`.docx\`), Text oder Markdown umwandeln, Dateigrößen verkleinern und viele PDFs gleichzeitig (Stapelverarbeitung) bearbeiten.
- **Business-Helfer:** E-Rechnungen (ZUGFeRD / XRechnung) auslesen und nach Excel exportieren sowie zwei PDF-Versionen auf Unterschiede vergleichen.
- **Bilder & Videos:** Fotos verpixeln/schwärzen/zuschneiden, hunderte Urlaubsfotos automatisch nach Aufnahmedatum und GPS-Ort umbenennen sowie Bilder und Videos für Homepage oder WhatsApp verkleinern.
- **E-Mail-Signaturen:** Professionelle Signaturen mit Logo, Foto, Kontaktfeldern und Vorlagen erstellen und in Apple Mail, Outlook, Gmail, Thunderbird u. a. einbinden.
- **KI-Assistent (optional):** Dokumente zusammenfassen, übersetzen, Korrektur lesen, umschreiben, befragen, Rechnungsdaten nach Excel ziehen oder eigene Vorlagen erstellen lassen.
- **Smartphone-App:** Unterwegs Dokumente scannen, Fotos verpixeln, PDFs schwärzen, unterschreiben, zusammenführen und verkleinern.

> **Gut zu wissen:** Früher hieß das Programm „PDF Tool ForAll“. Deshalb findest du bei Paketnamen oder in Dateinamen noch Bezeichnungen wie \`PDF_Tool_ForAll.dmg\`, \`PDF_Tool_Windows.bat\` oder die Projektendung \`.pdftool\`.

---

## 2. Datenschutz: Warum bleiben deine Daten bei dir?

Im Gegensatz zu vielen Online-PDF-Seiten arbeitet die Toolbox **standardmäßig komplett lokal auf deinem Gerät**:

- Deine PDFs, Fotos und Videos werden **nicht** in eine fremde Cloud hochgeladen.
- Schwärzungen werden wirklich in die Seiten **eingebrannt** – niemand kann den geschwärzten Text später wieder herauskopieren.
- Bei gespeicherten Fotos entfernt die Toolbox auf Wunsch bzw. in der Smartphone-App automatisch GPS-Standortdaten und Kamerainformationen.
- **Einzige Ausnahme:** Wenn du **selbst** auf **„Gemini KI“** klickst, wird der jeweilige Text bzw. die PDF-Datei für genau diese Anfrage über dein NotionaryAtlas-Konto an die KI gesendet. Ohne Klick auf eine KI-Funktion verlässt kein Dokument deinen Computer.

---

## 3. Installation, erster Start & Freischaltung

### 3.1 Desktop-App installieren

#### Auf dem Mac (macOS 12 oder neuer)
1. Lade die Datei \`PDF_Tool_ForAll.dmg\` herunter.
2. Mache einen Doppelklick auf die \`.dmg\`-Datei.
3. Ziehe das Symbol **Toolbox** in den Ordner **Programme**.
4. Öffne die Toolbox über das Launchpad, Spotlight oder den Ordner **Programme**.
   - **Hinweis:** Die Toolbox öffnet sich als eigenes natives Mac-Fenster.
   - Falls macOS beim ersten Start eine Sicherheitsmeldung zeigt, öffne die **Systemeinstellungen → Datenschutz & Sicherheit** und wähle **„Trotzdem öffnen“** (oder Rechtsklick auf die App → **Öffnen**).

#### Auf Windows
1. Lade die Datei \`PDF_Tool_ForAll_Windows.zip\` herunter.
2. Entpacke die ZIP-Datei vollständig in einen Ordner (z. B. \`Dokumente\\Toolbox\`).
3. Mache einen Doppelklick auf **\`PDF_Tool_Windows.bat\`**.
4. Die Toolbox startet lokal und öffnet sich automatisch in deinem Standard-Browser.

> **Voraussetzung:** Auf deinem Computer sollte **Python 3** installiert sein. Unter macOS ist es meist vorhanden; unter Windows hilft der Hinweis im Starter-Fenster, falls Python fehlt.

### 3.2 Erster Start: Toolbox freischalten

Beim ersten Start erscheint der Bildschirm **„Toolbox freischalten“**. Das Programm gehört zu **NotionaryAtlas** (ab dem Basic-Tarif ohne Aufpreis, in der 14-tägigen Testphase kostenlos).

**So schaltest du die Toolbox frei:**
1. Klicke auf **„Marketplace öffnen“** (öffnet \`https://app.pberthold.com/marketplace\`).
2. Öffne dort die **Toolbox**.
3. Klicke auf **„Zugangscode erstellen“** und kopiere den angezeigten Code. Er beginnt immer mit **\`na_\`**.
4. Gehe zurück zur Toolbox, füge den Code in das Feld **„Zugangscode“** ein.
5. Klicke auf **„Freischalten“**.

> **Deine Arbeit ist auch nach Abo-Ende sicher:** Selbst auf dem Freischaltbildschirm findest du ganz unten den Knopf **„Eigenes Projekt (.pdftool) als PDF sichern“**. Damit kannst du jederzeit bereits begonnene Projekte als fertiges PDF retten.

> **Offline-Nutzung:** Nach der Freischaltung kannst du die Toolbox auch ohne Internetverbindung nutzen. In den Einstellungen unter **„Updates & Version“** siehst du, bis zu welchem Datum sie offline freigeschaltet ist.

---

## 4. Orientierung auf der Oberfläche

Die Toolbox ist bewusst übersichtlich aufgebaut. Oben findest du immer dieselbe **Kopfzeile**:

### 4.1 Die 4 Hauptbereiche (obere Navigation)

| Bereich | Farbe | Wofür nutzt du ihn? |
| :--- | :--- | :--- |
| **Start** | Grau | Startseite mit Schnellzugriff, intelligentem Datei-Upload und deinen Arbeitsordnern |
| **PDF & Werkzeuge** | Blau | Der große Arbeitsbereich für alle PDF-Funktionen (ein blauer Punkt zeigt an, dass gerade ein PDF geöffnet ist) |
| **Bilder & Videos** | Rot | Fotos unkenntlich machen, Stapel-Umbenennen sowie Bilder & Videos komprimieren |
| **Signaturen** | Gelb | E-Mail-Signaturen mit 3-Schritt-Assistent erstellen und exportieren |

Rechts in der Kopfzeile findest du zusätzlich:
- **„100% Lokal“**-Plakette (Datenschutz-Hinweis)
- **„Gemini KI“** (lila-blauer Button zum Öffnen des KI-Assistenten)
- **„Handbuch“** (Buch-Symbol zum direkten Öffnen dieses Schritt-für-Schritt-Handbuchs mit Kapitelübersicht und Suche – komplett lokal & offline)
- **Update-Hinweis** (erscheint nur, wenn eine neue Version verfügbar ist)
- **Zahnrad (Einstellungen & Updates)** mit der aktuellen Versionsnummer (z. B. \`v1.53.0\`)

### 4.2 Intelligente Dateierkennung auf der Startseite

Wenn du Dateien auf die Startseite ziehst oder auswählst, erkennt die Toolbox automatisch, was du vermutlich tun möchtest:
- **Mehrere Dateien gleichzeitig:** Wechselt direkt zu **Zusammenführen & Sortieren**.
- **Ein Bild** (PNG, JPG, WebP, GIF, BMP, HEIC): Öffnet es direkt in **Bilder & Videos → Unkenntlich machen & Bearbeiten**.
- **Eine \`.xml\`-Datei:** Öffnet sie direkt im Bereich **E-Rechnung (ZUGFeRD)**.
- **Eine PDF-Datei:** Öffnet sie direkt im **PDF-Editor**.

### 4.3 Das linke Panel „Alle Werkzeuge“ (im PDF-Bereich)

Sobald du in **PDF & Werkzeuge** bist, siehst du links das übersichtliche Panel **„Alle Werkzeuge“**:
- **Suchfeld „Werkzeug suchen…“:** Tippe einfach ein Stichwort ein (z. B. \`iban\`, \`word\`, \`passwort\`, \`a4\`, \`stempel\`) und die Liste filtert sofort.
- **6 Kategorien mit Farbpunkten:**
  1. *Bearbeiten & Zeichnen* (Blau)
  2. *Ausfüllen & Unterschreiben* (Grün)
  3. *Seiten organisieren* (Indigo)
  4. *Schützen & Schwärzen* (Rot)
  5. *Optimieren & Exportieren* (Türkis)
  6. *Design, KI & Business* (Violett)
- **Einklappen:** Mit dem kleinen Symbol oben rechts im Panel kannst du die Liste zu einer schmalen Icon-Leiste einklappen, um mehr Platz für dein Dokument zu haben.
- **Ausgegraute Werkzeuge:** Manche Werkzeuge (z. B. „Unterschreiben“ oder „Haftnotiz“) brauchen erst ein geöffnetes PDF. Werkzeuge wie *Zusammenführen*, *Teilen*, *OCR* oder *E-Rechnung* funktionieren auch ohne bereits geöffnetes Dokument.

### 4.4 Die schwebende Schnell-Leiste

Am Rand des PDF-Dokuments schwebt eine kompakte vertikale Werkzeugleiste für die häufigsten Klicks:
1. **Auswählen (Esc)** – Normaler Mauszeiger zum Anklicken, Verschieben und Auswählen
2. **Textfeld einfügen**
3. **Textmarker**
4. **Unterschreiben**
5. **Schwärzen / Verpixeln**
6. **Stift-Modus (Apple Pencil)**

---

## 5. Grundlagen: Speichern, Zwischenspeicher & \`.pdftool\`-Projekte

Wenn du ein PDF bearbeitest, hast du beim Klick auf **Speichern** drei Möglichkeiten. Es ist wichtig, den Unterschied zu kennen:

1. **Fertiges PDF speichern (\`.pdf\`):**
   - Alle deine Texte, Stempel, Unterschriften, Hintergründe und Schwärzungen werden fest in das Dokument eingebaut.
   - Perfekt zum Versenden per E-Mail, Hochladen oder Ausdrucken.
   - Danach lassen sich einzelne eingefügte Elemente nicht mehr verschieben.
2. **Bearbeitbares Projekt speichern (\`.pdftool\`):**
   - Speichert das Originaldokument **plus** alle deine eingefügten Elemente, Notizen und Hintergründe als eigene Toolbox-Projektdatei.
   - Perfekt, wenn du später noch einmal Namen, Beträge oder Positionen ändern möchtest.
   - Öffnen kannst du \`.pdftool\`-Dateien jederzeit wieder in der Toolbox.
3. **Nur im Zwischenspeicher sichern:**
   - Deine Arbeit wird ohnehin **laufend automatisch** im Programm-Zwischenspeicher gesichert.
   - Selbst wenn du das Fenster versehentlich schließt, kannst du beim nächsten Start einfach weiterarbeiten.

**Praktisch im Speichern-Dialog:**
- Du kannst mit einem Klick Anhängsel an den Dateinamen setzen (z. B. \`_bearbeitet\`, \`_freigegeben\`, \`_unterschrieben\`, \`_entwurf\` oder das heutige Datum).
- Wenn du in den Einstellungen **Arbeitsordner** eingerichtet hast, speichert ein Klick direkt in deinen Zielordner.
- Über **Drucken** kannst du das Dokument auch direkt ausgeben.

---

## 6. Bereich PDF: Bearbeiten, Gestalten & Schreiben

Öffne eine PDF-Datei oder lege ein neues leeres Dokument an. Alle Werkzeuge hier liegen links unter **Bearbeiten & Zeichnen** sowie **Design, KI & Business**.

### 6.1 Text, Listen & WordArt
Klicke links auf **Text, Listen & WordArt**. Das Panel öffnet die Unteroptionen:
- **Textfeld:** Klicke auf die Seite und schreibe direkt los. Schriftart, Größe, Farbe, Ausrichtung und Rahmen lassen sich anpassen.
- **Überschrift / Fließtext:** Schnell-Bausteine für strukturierte Dokumente.
- **Checkliste / Liste:** Ideal für To-do-Listen, Protokolle oder Handouts.
- **Datum:** Fügt das aktuelle Datum mit einem Klick ein.
- **WordArt / TextArt:** Dekorative Überschriften mit besonderen Schriftarten, Farben und Effekten (wie bei Einladungen, Gutscheinen oder Deckblättern).

**Tipp zum Arbeiten mit Elementen:**
- Du kannst ein Element anklicken und frei auf der Seite verschieben.
- **Mehrfachauswahl:** Ziehe mit dem Auswahl-Werkzeug einen Rahmen über mehrere Elemente auf, um sie gemeinsam zu verschieben oder zu **gruppieren**.
- **Ausrichtungshilfen:** Beim Verschieben erscheinen feine Hilfslinien, damit Texte und Bilder sauber bündig sitzen.

### 6.2 Formen, Marker & Tabellen
Klicke links auf **Formen, Marker & Tabellen**:
- **Formen & Symbole:** Rechtecke, Kreise, Linien, Pfeile, Häkchen (\`✓\`), Kreuze (\`✗\`) – ideal zum Markieren oder Erklären.
- **Textmarker (Highlight):** Hebe wichtige Sätze farbig hervor.
- **Unterstreichen & Durchstreichen:** Markiere Korrekturen in Entwürfen oder Verträgen.
- **Tabellen:** Füge strukturierte Tabellen direkt auf einer PDF-Seite ein und fülle sie aus.

### 6.3 Haftnotiz / Kommentar
- Wähle **Haftnotiz / Kommentar** und klicke auf die gewünschte Stelle.
- Es erscheint ein kleines Notiz-Symbol, das du jederzeit aufklappen und beschriften kannst – perfekt für Feedback, ohne das Layout zu verändern.

### 6.4 Stift-Modus (ideal für iPad & Apple Pencil)
- Wähle **Stift-Modus (Apple Pencil)** (auch in der schwebenden Schnell-Leiste).
- Die Seite öffnet sich im Vollbild-Zeichenmodus.
- Du hast Stifte, Marker, Radiergummi, Lineal und verschiedene Lineaturen (z. B. liniert, kariert, Punktraster) für handschriftliche Notizen oder Skizzen.

### 6.5 Bild / Foto einfügen
- Klicke auf **Bild / Foto einfügen**, wähle ein Foto, Logo oder einen Screenshot vom Gerät.
- Danach kannst du Größe und Position anpassen und auf Wunsch **Masken & Rahmen** verwenden.

### 6.6 Hintergrund, Vorlagen, Motive & Ebenen
Klicke links auf **Hintergrund & Vorlagen** (Kategorie *Design, KI & Business*). Rechts öffnet sich die **Design-Seitenleiste** mit 4 Reitern:
1. **Farbe & Papier:**
   - Wähle Farben (z. B. Weiß, Papiercreme, Sandgelb, Pastell-Mint, Schieferblau, Nachtschwarz) oder Farbverläufe.
   - **Lineatur:** Liniert eng/weit, Kariert 5 mm / 10 mm oder Punktraster.
   - **Papier-Textur:** Glatt, Kraftpapier, Leinen, Schiefer oder Aquarell.
   - **Form-Hintergründe (Backdrop):** Rundbogen, Spalte links, Kopfbogen, Wellen oder Diagonal.
   - **Seitenrahmen:** Fein, Doppel, Art-Déco, Eck-Sterne, Gekreuzt, Gala, Farbband oder Rund.
2. **Motive:** Dekorative Symbole und feine Linienzeichnungen (z. B. Eukalyptus, floral, Kaffee, Wein, Trennlinien) in Farben wie Gold, Schwarz, Tannengrün oder Terrakotta. Du kannst Motive frei auf der Seite verschieben und drehen.
3. **Vorlagen:** Fertige **Karten- & Planer-Vorlagen** für verschiedene Anlässe. Auf Wunsch kannst du hier auch mit der KI eine eigene, voll bearbeitbare Vorlage erstellen lassen und gezielt nachbessern.
4. **Ebenen:** Behalte den Überblick über alle Elemente auf deiner Seite, sperre Elemente gegen versehentliches Verschieben oder sortiere ihre Reihenfolge.

Mit **„Auf alle Seiten anwenden“** übernimmst du ein Design sofort für das ganze Dokument.

### 6.7 Kopf- & Fußzeilen-Studio und 1-Klick-Bausteine
Über **Seitenzahlen & Wasserzeichen** (und die Kopf-/Fußzeilen-Funktion) richtest du professionelle Kopf- und Fußzeilen ein:
- **Reiter Kopfzeile / Fußzeile / Design** mit Live-Vorschau.
- **Platzhalter per Klick:** \`{titel}\`, \`{datum}\`, \`{seite}\`, \`{gesamt}\` werden automatisch ersetzt.
- **Logo-Bibliothek:** Einmal hochgeladene Firmenlogos werden gespeichert und können immer wieder verwendet werden.
- **Vorlagen-Bibliothek:** Eigene Kopf-/Fußzeilen als Vorlage speichern, exportieren oder importieren.
- **Tipp:** Im Editor stehen außerdem 1-Klick-Bausteine bereit (z. B. Schritt-für-Schritt-Workflows, Kapitel-Kopf, Prompt-Box, Feature-Karte, Link-Zeile), mit denen du im Handumdrehen ansprechende Leitfäden oder Handouts gestaltest.

---

## 7. Bereich PDF: Ausfüllen, Unterschreiben & Stempeln

Alle Werkzeuge hier findest du links unter **Ausfüllen & Unterschreiben**.

### 7.1 Unterschreiben
1. Öffne dein PDF und klicke auf **Unterschreiben** (oder auf das Stift-Symbol in der Schnell-Leiste).
2. Wähle eine Methode:
   - **Zeichnen:** Mit Maus, Trackpad, Finger oder Apple Pencil.
   - **Tippen:** Namen eintippen und eine handschriftliche Schriftart wählen.
   - **Gespeicherte Unterschrift:** Einmal angelegte Unterschriften bleiben lokal gespeichert und sind beim nächsten Mal sofort per Klick griffbereit.
3. Klicke auf die gewünschte Stelle im Dokument, ziehe die Unterschrift auf die richtige Größe und platziere sie sauber auf der Linie.

### 7.2 Stempel setzen
1. Klicke auf **Stempel setzen**.
2. Wähle eine Vorlage wie **FREIGEGEBEN**, **BEZAHLT**, **GEPRÜFT** oder **VERTRAULICH** – oder erstelle deinen eigenen Stempel.
3. Optional kannst du automatisch das aktuelle Datum mit in den Stempel aufnehmen.
4. Platziere den Stempel per Klick auf der Seite.

### 7.3 Formulare ausfüllen & selbst anlegen
- **Formular ausfüllen:** Enthält ein geöffnetes PDF bereits interaktive Formularfelder (AcroForms), zeigt dir das Panel automatisch eine grüne Zahl mit der Anzahl der gefundenen Felder. Klicke auf **Formular ausfüllen**, trage alles bequem ein und speichere das fertige PDF.
- **Formularfelder anlegen:** Du möchtest selbst ein ausfüllbares PDF für Kunden oder Mitglieder erstellen? Platziere **Textfelder, Checkboxen, Dropdown-Listen oder Datumsfelder** frei auf der Seite.

---

## 8. Bereich PDF: Seiten organisieren

Diese Werkzeuge findest du links unter **Seiten organisieren**. Sie funktionieren auch, wenn noch kein PDF geöffnet ist.

### 8.1 Zusammenführen & Sortieren
Perfekt, wenn du aus mehreren Rechnungen, Scans oder Fotos **ein einziges PDF** machen möchtest.

1. Klicke auf **Zusammenführen & Sortieren**.
2. Lade mehrere PDF-Dateien **und/oder Bilder** (z. B. JPG, PNG) hoch – Bilder werden automatisch sauber auf DIN A4 umgewandelt.
3. **Ordnen:** Ziehe die Seitenkarten per **Drag & Drop** an die gewünschte Position oder nutze die Pfeil-Buttons.
4. **Drehen & Löschen:** Kippe schief eingescannte Seiten um 90° oder entferne leere/unnötige Seiten.
5. **Große Detail-Vorschau:** Klicke auf das **Auge-Symbol**, um eine Seite im Vorschau-Popup groß zu prüfen. Dort kannst du schnell navigieren:
   - \`←\` / \`→\` oder \`Bild↑\` / \`Bild↓\`: vorherige / nächste Seite
   - \`R\`: Seite drehen
   - \`+\` / \`-\`: zoomen, \`0\`: einpassen
   - \`Esc\`: Vorschau schließen
6. Exportiere das Ergebnis als PDF, drucke es direkt oder klicke auf **„Im Editor bearbeiten“**, um es sofort weiter zu beschriften.

### 8.2 PDF teilen
Du hast eine lange PDF-Datei und brauchst nur einzelne Kapitel oder Seiten?
1. Klicke auf **PDF teilen** und wähle eine Datei.
2. Wähle einen der drei Modi:
   - **Visuell per Schere:** Klicke zwischen zwei Seitenvorschauen einfach auf die Schere, um dort einen Schnitt zu setzen.
   - **Nach Bereichen:** Gib z. B. \`1-2, 3-5, 6\` ein.
   - **Alle N Seiten:** Teilt z. B. jede Seite einzeln (\`1\`) oder immer 2 Seiten zusammen (\`2\`).
3. Starte das Teilen und lade die entstandenen Einzel-PDFs herunter.

### 8.3 Zuschneiden, A4 & 2-auf-1
Ideal, wenn ein Dokument komische Ränder hat oder du Papier sparen möchtest:
- **Ränder beschneiden (Crop):** Entferne breite weiße oder gescannte Ränder.
- **Auf DIN A4 bringen:** Skaliert unterschiedliche Seitenformate (z. B. US Letter oder riesige Fotos) einheitlich auf DIN A4.
- **2-auf-1 / 4-auf-1 (Handout-Layout):** Setzt zwei oder vier Seiten übersichtlich auf ein Blatt – super für Skripte, Präsentationen oder Ausdrucke.

### 8.4 Lesezeichen & klickbare Links
- **Lesezeichen (Inhaltsverzeichnis / Bookmarks):** Lege ein klickbares Inhaltsverzeichnis für lange PDFs an, damit Leser sofort zu den Kapiteln springen können.
- **Klickbare Links:** Ergänze Web-Links (\`https://…\`) oder Sprungmarken zu anderen Seiten direkt im Dokument.

### 8.5 Seitenzahlen, Bates-Nummern & Wasserzeichen
- **Seitenzahlen:** Automatische Seitennummerierung (z. B. „Seite 1 von 12“).
- **Bates-Nummern:** Fortlaufende Akten-/Dokumentnummern (oft genutzt in Kanzleien, Buchhaltung oder Archiven).
- **Wasserzeichen:** Text wie „ENTWURF“, „KOPIE“ oder „VERTRAULICH“ dezent im Hintergrund über alle Seiten legen.

---

## 9. Bereich PDF: Schützen, Schwärzen & Bereinigen

Diese Werkzeuge findest du links unter **Schützen & Schwärzen**. Sie sind speziell für Datenschutz (DSGVO) und Sicherheit gemacht.

### 9.1 Schwärzen & Verpixeln (irreversibel!)
> **Wichtig:** Wenn du einen sensiblen Bereich einfach nur mit einem schwarzen Rechteck übermalst, liegt der Text darunter meist weiterhin im PDF und lässt sich kopieren. Die **Schwärzen-Funktion** der Toolbox brennt die Stelle beim Speichern **dauerhaft und unwiderruflich** ein!

1. Öffne das PDF und wähle **Schwärzen & Verpixeln** (oder das Schild-Symbol in der Schnell-Leiste).
2. Ziehe einen Rahmen über die zu schützende Stelle (z. B. Adresse, Kontonummer, Name, Preis).
3. Wähle die Methode:
   - **Schwärzen:** Fester schwarzer (oder farbiger) Balken – absolut sicher.
   - **Verpixeln / Weichzeichnen:** Macht Fotos, Gesichter oder Texte unkenntlich.
4. Speichere das Dokument als **fertiges PDF**. Erst beim Export wird der Inhalt darunter endgültig entfernt.

### 9.2 Text suchen & automatisch schwärzen
Perfekt für lange Verträge oder Kontoauszüge!
1. Klicke auf **Text suchen & schwärzen**.
2. Gib einen Begriff ein (z. B. deinen Nachnamen) **oder** lasse automatisch suchen nach:
   - **IBAN-Nummern**
   - **E-Mail-Adressen**
   - **Telefonnummern**
3. Prüfe die Trefferliste, wähle die gewünschten Stellen aus und schwärze alle auf einmal.

### 9.3 Passwortschutz & Entsperren
- **PDF verschlüsseln:** Vergib ein Passwort zum Öffnen und lege optional Berechtigungen fest (z. B. Drucken oder Kopieren sperren).
- **Passwort entfernen:** Du kennst das Passwort einer PDF-Datei und willst es nicht jedes Mal neu eingeben? Entsperre die Datei und speichere sie dauerhaft ohne Passwort.

### 9.4 Bereinigen & PDF-Anhänge
- **1-Klick-Datenschutz-Bereinigung:** Entfernt unsichtbare Hintergrunddaten (Metadaten, Autor, Bearbeitungsprogramm, XMP-Daten), bevor du eine Datei extern verschickst.
- **PDF-Anhänge verwalten:** Zeigt Dateien an, die versteckt in einem PDF eingebettet sind (z. B. Excel-Tabellen oder XML-Rechnungen), und lässt dich diese herunterladen, ergänzen oder entfernen.

---

## 10. Bereich PDF: Optimieren, Texterkennung (OCR) & Export

Diese Werkzeuge findest du links unter **Optimieren & Exportieren**.

### 10.1 OCR – Scans durchsuchbar machen
**Was ist OCR?** Ein gescannter Brief besteht für den Computer nur aus einem „Foto“. Du kannst darin keinen Text markieren, kopieren oder suchen. Mit **OCR** (Texterkennung) liest die Toolbox das Bild lokal auf deinem Computer und legt eine **unsichtbare Textebene** darunter.
1. Klicke auf **OCR – Scans durchsuchbar**.
2. Lade dein gescanntes PDF hoch.
3. Starte die Texterkennung. Alles läuft lokal – es wird nichts hochgeladen.
4. Speichere das neue PDF: Es sieht optisch genauso aus wie vorher, aber du kannst Text jetzt **suchen, markieren und kopieren** (oder es anschließend in Word umwandeln!).

### 10.2 PDF → Word (\`.docx\`) & Text
1. Klicke auf **PDF → Word (.docx) & Text**.
2. Wähle das PDF (falls es ein reiner Scan ist, nutze vorher den Button zum Wechseln auf **OCR**).
3. Wähle das gewünschte Ausgabeformat:
   - **Word (\`.docx\`)** zum bequemen Weiterbearbeiten
   - **Text (\`.txt\`)**
   - **Markdown (\`.md\`)**

### 10.3 PDF komprimieren
Ideal, wenn ein PDF zu groß für E-Mail-Anhänge oder Online-Bewerbungen ist:
1. Klicke auf **PDF komprimieren**.
2. Wähle eine der **3 Qualitätsstufen**:
   - **Kompakt:** kleinste Datei (ideal für Mail/Uploads)
   - **Ausgewogen:** bester Kompromiss aus Qualität und Größe (Empfehlung)
   - **Hoch:** maximale Schärfe bei leichter Verkleinerung
3. Starte die Komprimierung. Dir wird direkt angezeigt, wie viel MB/KB du gespart hast.

### 10.4 PDF-Stapel (Batch)
Du musst nicht 20 PDFs einzeln öffnen!
1. Klicke auf **PDF-Stapel (Batch)**.
2. Lade beliebig viele PDF-Dateien gleichzeitig hoch.
3. Wähle die gewünschte Aktion (z. B. komprimieren, auf DIN A4 bringen, bereinigen oder schützen).
4. Starte den Durchlauf – alle Dateien werden in einem Rutsch verarbeitet.

### 10.5 Als Bilder exportieren & Metadaten
- **Als Bilder (PNG/JPEG):** Wandelt jede PDF-Seite in eine einzelne Bilddatei um (z. B. für Präsentationen, Websites oder Social Media).
- **Metadaten bearbeiten/löschen:** Ändere oder leere Angaben wie *Titel*, *Autor*, *Betreff* und *Schlüsselwörter*.

---

## 11. Bereich PDF: Business (E-Rechnungen & Dokumentvergleich)

### 11.1 E-Rechnung (ZUGFeRD / XRechnung)
Seit 2025/2026 erhältst du im Geschäftsalltag häufig **E-Rechnungen**. Das sind PDF-Dateien mit unsichtbar eingebetteten XML-Daten (ZUGFeRD) oder reine \`.xml\`-Dateien (XRechnung), die man sonst kaum lesen kann.
1. Klicke auf **E-Rechnung (ZUGFeRD)** (oder ziehe die \`.xml\`/\`.pdf\`-Datei einfach auf die Startseite).
2. Die Toolbox liest sofort alle Rechnungsdaten strukturiert aus (Absender, Rechnungsnummer, Datum, Beträge, Positionen).
3. Mit einem Klick kannst du die Daten sauber **für Excel als CSV exportieren**.

### 11.2 Dokumente vergleichen (Diff)
Du hast Version 1 und Version 2 eines Vertrags und willst wissen, was geändert wurde?
1. Klicke auf **Dokumente vergleichen**.
2. Lade links **Dokument A** (alt) und rechts **Dokument B** (neu) hoch.
3. Die Toolbox vergleicht die Texte zeilenweise und markiert hinzugefügte sowie entfernte Stellen farbig.
4. Optional: Klicke auf den **KI-Vergleich**, um eine verständliche Zusammenfassung der wichtigsten inhaltlichen Änderungen zu erhalten.

---

## 12. Bereich Bilder & Videos

Klicke oben in der Navigation auf **Bilder & Videos**. Der Bereich hat drei eigene Unter-Reiter:

### 12.1 Unkenntlich machen & Bearbeiten
Perfekt für Fotos, Screenshots und Ausweiskopien, bevor du sie teilst:
1. Lade ein Foto hoch (oder ziehe es einfach auf die Startseite).
2. Wähle ein Werkzeug:
   - **Auswählen:** Vorhandene Bereiche verschieben, drehen oder vergrößern/verkleinern.
   - **Rechteck / Ellipse:** Für Kennzeichen, Adressen, Gesichter oder Bildschirmbereiche.
   - **Pinsel:** Frei über eine Stelle malen.
   - **Zuschneiden (Crop):** Unerwünschte Ränder abschneiden.
3. Wähle die Methode (z. B. Verpixeln, Weichzeichnen oder Balken).
4. Weitere Bildwerkzeuge: **Drehen (90°)**, **Spiegeln** (horizontal/vertikal) und **Größe ändern**.
5. Exportiere als Bild (mit wählbarem Format), **kopiere es in die Zwischenablage** oder sende es mit einem Klick direkt als **A4-PDF in den PDF-Editor**.

### 12.2 Stapel-Umbenennen (mit Datum & GPS-Ort!)
Schluss mit Dateinamen wie \`IMG_4821.JPG\`, \`IMG_4822.JPG\`! Mit diesem Werkzeug bringst du Ordnung in ganze Foto-Ordner:
1. Wähle einen Ordner oder lade mehrere Fotos hoch (in der Desktop-App auch inklusive Unterordner).
2. Die Toolbox liest automatisch **Aufnahmedatum, Kamera-Infos und GPS-Standort** aus den Fotos aus (EXIF-Daten).
3. **Klick-Schema-Baukasten:** Stelle deinen Wunsch-Dateinamen aus Bausteinen zusammen (z. B. \`2026-07-14_Muenchen_001.jpg\`) oder wähle eine fertige Vorlage.
   - Wähle Trennzeichen (z. B. \`_\` oder \`-\`), Sortierung und optional automatische Unterordner.
4. **Wenn-Dann-Regeln (optional):** Lege eigene Regeln fest (z. B. *„Wenn GPS-Ort gleich München, dann füge ‚Urlaub_Bayern‘ hinzu“*). Gespeicherte Regeln bleiben erhalten.
5. Prüfe die **Vorschau** (Originalname → neuer Name) – jedes Bild lässt sich auch groß in der Lightbox ansehen.
6. Wähle die **Ausgabeart:**
   - Direkt umbenennen (mit **Rückgängig-Funktion** in der Desktop-App!)
   - In einen Zielordner **kopieren** oder **verschieben**
   - Als **ZIP-Archiv** herunterladen

### 12.3 Komprimieren & Konvertieren (Bilder & Videos)
Ideal für schnelle Websites, E-Mail-Anhänge oder WhatsApp:
1. Lade beliebig viele **Bilder und/oder Videos** hoch.
2. Wähle eine **Schnell-Vorlage** (z. B. Homepage/Web, WhatsApp) oder stelle selbst ein:
   - **Bilder-Zielformate:** WebP, JPEG, PNG, AVIF
   - **Video-Zielformate:** WebM, MP4, GIF (auf Wunsch auch ohne Ton)
   - **Stärke:** Wähle, wie stark komprimiert werden soll.
   - *Hinweis:* Für bestimmte Videoformate wie MP4 nutzt die Desktop-App – sofern auf deinem Gerät vorhanden – automatisch FFmpeg; WebM funktioniert auch direkt im Browser.
3. Starte die Verarbeitung und vergleiche in der **Vorschau (Original vs. Komprimiert)** Qualität und eingesparte Dateigröße.
4. Speichere alles in deinem Zielordner oder als ZIP-Archiv.

---

## 13. Bereich E-Mail-Signaturen

Klicke oben in der Navigation auf **Signaturen**. Hier baust du in wenigen Minuten eine schicke E-Mail-Signatur – ganz ohne HTML-Kenntnisse.

### Schritt 1: Vorlage wählen
Wähle eine der **6 fertigen Vorlagen**:
- **Modern Business** (2 Spalten, Ozean-Blau, Symbole)
- **Executive Klassik** (Serifenschrift, Bernstein, edel)
- **Kreativ & Frisch** (Indigo, rundes Foto, Akzentbalken)
- **Minimalist** (1 Spalte, Smaragd, klar & luftig)
- **Privat & Herzlich** (Korall-Rose, persönlich)
- **Kompakt & Mobil** (schmal, ideal fürs Smartphone)

### Schritt 2: Daten & Bild/Logo anpassen
- Trage Name, Position, Firma, Telefon, E-Mail, Website, Adresse usw. ein.
- **Frei sortierbar:** Bestimme die Reihenfolge der Kontaktzeilen und Blöcke per Klick.
- **Logo / Profilbild:** Lade ein Bild hoch (oder wähle es direkt aus deinem Signaturen-Arbeitsordner) und platziere es **links, rechts, oben oder unten**. Form wählbar: eckig, abgerundet oder rund.
- **Feintuning:** Farben, Trennlinien, Abstände, Schriftart und optional **WordArt/TextArt** als auffälliges Motto.
- **Vorschau:** Schalte zwischen **Desktop- und Smartphone-Ansicht** um und zoome nach Bedarf.

### Schritt 3: In dein E-Mail-Programm übernehmen
- **Apple Mail (macOS):** Nutze den **1-Klick-Start für Apple Mail** – die Toolbox erzeugt die passende Signaturdatei direkt für dich.
- **Andere Programme:** Du findest fertige **Export-Optionen und Schritt-für-Schritt-Anleitungen** für **Outlook, Gmail, Thunderbird, IONOS, Strato, Hetzner und Dogado** sowie eine **Kopieren**-Funktion für die Zwischenablage.
- **Backup:** Du kannst deine Signatur jederzeit als Projektdatei speichern und später wieder laden.

---

## 14. Der KI-Assistent (Gemini KI über NotionaryAtlas)

Der KI-Assistent ist **optional** – du brauchst ihn nicht für die normalen Werkzeuge, er spart dir aber enorm viel Zeit bei komplexen Aufgaben.

### 14.1 Einrichtung
- Wenn du dich bereits mit deinem **NotionaryAtlas-Zugangscode (\`na_…\`)** angemeldet hast, funktioniert die KI über deine Konto-Credits – du brauchst **keinen** eigenen Google-API-Schlüssel.
- Du findest die Einstellungen unter **Zahnrad → Gemini KI**. Dort kannst du den Code prüfen und deinen aktuellen Credit-Stand sehen.
- *(Optional)* Profis können dort stattdessen ihren eigenen Gemini-API-Key hinterlegen; dieser bleibt ausschließlich lokal im Browser gespeichert.

### 14.2 Die 6 Funktionen im KI-Assistenten
Klicke oben rechts auf **„Gemini KI“** (oder links auf **KI-Assistent**). Du kannst wählen, ob sich die KI auf **alle Seiten** oder nur auf die **aktuelle Seite** bezieht.

1. **Zusammenfassen:** Erstellt wahlweise Stichpunkte, eine kurze oder eine ausführliche Zusammenfassung.
2. **Daten auslesen (Business & Datenschutz):**
   - *Rechnungsdaten → Excel (CSV)*
   - *Tabellen extrahieren → Excel (CSV)*
   - *Datenschutz-Check (DSGVO-Audit):* Prüft, welche personenbezogenen Daten im Dokument stehen.
3. **Rechtschreibung & Grammatik:** Prüft deinen Text auf Fehler und schlägt Verbesserungen vor.
4. **Übersetzen:** Übersetzt das Dokument oder die Seite in die gewünschte Zielsprache (z. B. Englisch, Französisch, Spanisch usw.).
5. **Umschreiben / Neu erstellen:** Formuliere Texte um oder erstelle neue Texte im gewünschten Ton (*Professionell*, *Einfach*, *Höflich*, *Kurz & knapp* oder *Vertragssprache*).
6. **Chat (Fragen ans Dokument):** Stelle beliebige Fragen in normaler Sprache, z. B. *„Wie lang ist die Kündigungsfrist?“* oder *„Welche Risiken hat dieser Vertrag?“*.

**Ergebnis weiterverwenden:** Jede KI-Antwort kannst du kopieren, als neues **Textfeld auf die aktuelle Seite** einfügen, als **neue Seite** anhängen oder den Seiteninhalt ersetzen.

> **Hinweis zur Dateigröße:** Über dein NotionaryAtlas-Konto können PDF-Anhänge bis **2,8 MB** je Anfrage verarbeitet werden (die API nimmt max. 4 MB je Anfrage an). Bei größeren Scans hilft es, das PDF vorher zu **komprimieren** oder nur die **aktuelle Seite** zu analysieren.

---

## 15. Die Smartphone-App für unterwegs

Die Smartphone-Version erreichst du jederzeit im Browser unter:  
👉 **\`https://toolbox.pberthold.com/mobil/\`**

Sie funktioniert **ohne Server, ohne KI-Aufrufe und 100 % offline auf deinem Gerät**.

### 15.1 Als App auf den Homescreen legen
- **iPhone / iPad (Safari):**
  1. Öffne \`toolbox.pberthold.com/mobil/\`.
  2. Tippe unten auf **Teilen**.
  3. Wähle **„Zum Home-Bildschirm“** → **„Hinzufügen“**.
- **Android (Chrome):** Menü öffnen → **„App installieren“** / **„Zum Startbildschirm hinzufügen“**.

### 15.2 Die 4 Bereiche auf dem Smartphone
1. **Bild:** Foto aus der Galerie wählen oder **direkt mit der Kamera aufnehmen** → Gesichter, Kennzeichen, Namen oder Adressen verpixeln, weichzeichnen oder abdecken. Gespeichert wird eine Kopie **ohne GPS-Ort und Kameradaten**.
2. **PDF:**
   - *Unkenntlich machen:* Mit automatischer Suche nach Begriffen, IBANs, E-Mail-Adressen und Telefonnummern.
   - *Unterschreiben:* Direkt mit dem Finger unterschreiben, Datum und Text einfügen.
   - *Seiten & Zusammenführen:* PDFs und Fotos verbinden, Seiten ordnen, drehen, löschen oder einzeln speichern.
   - *Verkleinern:* Für E-Mail-Anhänge und Upload-Formulare.
3. **Scannen:** Dokumente mit der Kamera abfotografieren, Ecken zurechtziehen und als PDF sichern – oder direkt an **„Unkenntlich machen“** übergeben, ohne dass dein Scan verloren geht.
4. **Info:** Versionsnummer und Anleitung zur Homescreen-Installation.

---

## 16. Einstellungen, feste Arbeitsordner & Updates

Klicke oben rechts auf das **Zahnrad-Symbol**. Es gibt 4 Reiter:

### 16.1 Updates & Version
- Zeigt deine installierte Version (z. B. \`v1.53.0\`) und bis wann die Offline-Lizenz gilt.
- **Nach Updates suchen:** Prüft sofort auf neue Versionen.
- **1-Klick-Update (Desktop-App):** Ist eine neue Version verfügbar, kannst du sie direkt im Tool herunterladen und installieren – die App lädt danach automatisch neu.
- **Automatische Prüfung:** Optional beim Start im Hintergrund nach Updates suchen.

### 16.2 Arbeitsordner *(nur Desktop-App)*
Wenn du oft mit denselben Ordnern arbeitest, spart dir dieser Reiter viel Klickerei:
1. Wähle einen **Hauptordner** (z. B. auf deiner Festplatte, in iCloud Drive oder OneDrive).
2. Klicke auf **„Alle 9 Unterordner im Hauptordner anlegen & zuweisen“**.
3. Die Toolbox legt automatisch strukturierte Quell- und Zielordner an für:
   - **Dokumente (PDF):** Quelle (Eingang) & Ziel (Fertig)
   - **Toolbox-Projekte (\`.pdftool\`):** Projekt-Ordner
   - **E-Mail-Signaturen:** Logos & Bilder (Quelle) & Export (Ziel)
   - **Bilder:** Quelle & Ziel
   - **Videos:** Quelle & Ziel
4. Jeder Ordner lässt sich natürlich auch einzeln wählen, öffnen oder wieder entfernen. Beim Speichern kannst du trotzdem jederzeit manuell einen anderen Ort auswählen.

### 16.3 Gemini KI
- Deinen NotionaryAtlas-Zugangscode (\`na_…\`) verwalten, anzeigen/verbergen und ohne Credit-Verbrauch prüfen (\`Speichern & prüfen\`).
- Optional: Eigenen Gemini-API-Schlüssel eintragen oder entfernen.

### 16.4 Über die App
- Informationen zu Datenschutz, Architektur und eingesetzter Software.

---

## 17. Praxis-Rezepte: Häufige Aufgaben Schritt für Schritt

### Rezept 1: Vertrag öffnen, ausfüllen, unterschreiben & versenden
1. Ziehe den Vertrag auf die **Startseite**.
2. Falls es ein ausfüllbares Formular ist, klicke links auf **Formular ausfüllen**; sonst setze mit **Textfeld** deine Angaben ein.
3. Klicke auf **Unterschreiben**, zeichne/wähle deine Unterschrift und platziere sie.
4. Setze mit **Datum** das heutige Datum daneben.
5. Klicke auf **Speichern**, hänge \`_unterschrieben\` an den Dateinamen an und speichere als **fertiges PDF**.

### Rezept 2: Kontoauszug sicher fürs Amt oder den Vermieter schwärzen
1. Öffne den Kontoauszug in **PDF & Werkzeuge**.
2. Klicke links auf **Text suchen & schwärzen**.
3. Lass automatisch nach **IBAN** oder eigenen Begriffen suchen und schwärze unerwünschte Buchungen.
4. Ziehe bei Bedarf mit **Schwärzen & Verpixeln** zusätzliche schwarze Balken über Beträge oder Namen.
5. Klicke auf **Bereinigen & PDF-Anhänge** → 1-Klick-Bereinigung (entfernt versteckte Metadaten).
6. Speichere als **fertiges PDF** – der geschwärzte Inhalt ist nun dauerhaft entfernt.

### Rezept 3: Gescannten Brief in ein bearbeitbares Word-Dokument umwandeln
1. Öffne **PDF & Werkzeuge** → **OCR – Scans durchsuchbar**.
2. Lade den Scan hoch und starte die Texterkennung.
3. Wechsle zu **PDF → Word (.docx) & Text**.
4. Exportiere die Datei als \`.docx\` und öffne sie in Word, Pages oder LibreOffice.

### Rezept 4: 50 Urlaubsfotos automatisch sortieren & umbenennen
1. Gehe zu **Bilder & Videos** → **Stapel-Umbenennen**.
2. Lade deinen Foto-Ordner hoch.
3. Baue im Schema-Baukasten z. B. \`Datum\` + \`_\` + \`Ort\` + \`_\` + \`Nummer\`.
4. Prüfe kurz die Vorschau und klicke auf **Umbenennen** (oder **Als ZIP herunterladen**).

### Rezept 5: Bilder für Website oder WhatsApp schrumpfen
1. Gehe zu **Bilder & Videos** → **Komprimieren & Konvertieren**.
2. Lade die Fotos/Videos hoch.
3. Wähle die Schnell-Vorlage **Homepage** (z. B. WebP) oder **WhatsApp**.
4. Prüfe in der Vorschau Qualität & Ersparnis und lade das Ergebnis herunter.

---

## 18. Häufige Fragen (FAQ) & schnelle Hilfe

**„Wo sind meine Unterschriften und Einstellungen gespeichert?“**  
Lokal auf deinem Computer (im Speicher der App bzw. des Browsers). Sie werden nicht an andere Nutzer oder Server übertragen.

**„Warum sind manche Werkzeuge links grau?“**  
Diese Werkzeuge (z. B. Text, Haftnotiz, Stempel, Unterschreiben) benötigen ein geöffnetes Dokument. Öffne erst ein PDF oder lege ein leeres Dokument an – dann werden sie sofort aktiv.

**„Kann ich ein versehentlich falsch gesetztes Element wieder zurückholen?“**  
Ja! Solange du noch im Editor bist, kannst du Aktionen rückgängig machen und wiederholen. Wenn du eine Arbeit später noch weiterbearbeiten willst, speichere sie zusätzlich als **\`.pdftool\`-Projektdatei**.

**„Der KI-Assistent meldet einen Fehler.“**  
Prüfe unter **Zahnrad → Gemini KI** mit **„Speichern & prüfen“**:
- *Code ungültig / widerrufen:* Erstelle im NotionaryAtlas-Marketplace einen neuen Zugangscode.
- *Keine Credits:* Im Konto sind aktuell keine KI-Credits mehr frei.
- *Zu viele Anfragen (429):* Es gibt ein Schutzlimit von 120 Anfragen pro Stunde – warte kurz.
- *Datei zu groß:* PDFs über die App dürfen max. 2,8 MB groß sein. Komprimiere die Datei zuerst oder prüfe nur die aktuelle Seite.

**„Unter macOS fehlt der Bereich Arbeitsordner nach einem 1-Klick-Update.“**  
Beende die Toolbox einmal komplett mit **\`Cmd + Q\`** und öffne sie erneut, damit das native Mac-Fenster alle neuen Funktionen lädt.

**„Muss ich die Toolbox auf dem Handy mit dem Zugangscode freischalten?“**  
Nein. Die Smartphone-Version (\`toolbox.pberthold.com/mobil/\`) läuft komplett ohne Server, ohne Login und ohne KI direkt auf dem Gerät.

---

## 19. Tastenkürzel & kleines Glossar

### Nützliche Tastenkürzel
| Tastenkürzel | Wirkung |
| :--- | :--- |
| \`Esc\` | Zurück zum normalen Auswahl-Werkzeug / Vorschau schließen |
| \`←\` / \`→\` oder \`Bild↑\` / \`Bild↓\` | In der Seiten-Vorschau blättern |
| \`R\` | Aktuelle Seite in der Vorschau drehen |
| \`+\` / \`-\` | In der Vorschau rein- / rauszoomen |
| \`0\` | Vorschau wieder auf Fenstergröße einpassen |
| \`Cmd + Q\` *(macOS)* | Desktop-App vollständig beenden |

### Kleines Glossar (Fachbegriffe einfach erklärt)
- **\`.pdftool\`:** Das eigene Projektformat der Toolbox. Anders als bei einer fertigen PDF bleiben hier alle Texte, Stempel, Notizen und Hintergründe später weiter bearbeitbar.
- **Bates-Nummerierung:** Fortlaufende Nummerierung über mehrere Dokumente hinweg (oft genutzt in Recht, Verwaltung und Buchhaltung).
- **DSGVO / Metadaten:** Versteckte Infos in Dateien (z. B. Autor, Erstellungsdatum, Software, bei Fotos oft auch GPS-Koordinaten). Die Toolbox kann sie gezielt entfernen.
- **E-Rechnung (ZUGFeRD / XRechnung):** Elektronische Rechnungsformate, die Rechnungsdaten maschinenlesbar als XML enthalten.
- **EXIF:** Versteckte Aufnahmedaten in Fotos (Datum, Uhrzeit, Kamera, oft GPS-Ort).
- **OCR (Texterkennung):** Wandelt „abfotografierten“ Text in Scans in echten, durchsuchbaren und kopierbaren Text um.
- **Schwärzen (irreversibel):** Entfernt den ursprünglichen Inhalt unter dem schwarzen Balken dauerhaft – im Gegensatz zum bloßen Übermalen.
- **WebP / AVIF / WebM:** Moderne, besonders sparsame Dateiformate für Bilder und Videos im Internet.
- **Zugangscode (\`na_…\`):** Dein persönlicher Schlüssel aus dem NotionaryAtlas-Marketplace, mit dem du die Toolbox freischaltest und optional die KI-Funktionen über deine Konto-Credits nutzt.

---

*Viel Spaß mit der **Toolbox – PDF, Bilder & mehr**!*
`;function K(h){return h.toLowerCase().replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue").replace(/ß/g,"ss").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"")}function E(h){const s=h.replace(/\r\n/g,`
`).split(`
`),t=[],o=[];let e=null;for(const d of s){const u=/^##\s+(.+)$/.exec(d);if(u){e&&o.push({id:e.id,title:e.title,content:e.lines.join(`
`).trim()});const m=u[1].trim();e={id:K(m),title:m,lines:[]}}else e?e.lines.push(d):t.push(d)}e&&o.push({id:e.id,title:e.title,content:e.lines.join(`
`).trim()});const c=o.filter(d=>d.title.toLowerCase()!=="inhaltsverzeichnis");return{intro:t.join(`
`).trim(),sections:c}}function f(h,s){const t=[],o=/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;let e=0,c,d=0;for(;(c=o.exec(h))!==null;){c.index>e&&t.push(h.slice(e,c.index));const u=c[0],m=`${s}-${d++}`;if(u.startsWith("[")){const p=/^\[([^\]]+)\]\(([^)]+)\)$/.exec(u);if(p){const[,b,r]=p;/^https?:\/\//i.test(r)?t.push(n.jsx("a",{href:r,target:"_blank",rel:"noreferrer",className:"text-sky-700 hover:text-sky-900 underline decoration-sky-300 underline-offset-2 font-medium",children:b},m)):t.push(n.jsx("span",{className:"font-medium text-sky-800",children:b},m))}else t.push(u)}else u.startsWith("**")?t.push(n.jsx("strong",{className:"font-semibold text-slate-900",children:u.slice(2,-2)},m)):u.startsWith("`")?t.push(n.jsx("code",{className:"px-1.5 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-[12px] font-mono text-slate-800",children:u.slice(1,-1)},m)):u.startsWith("*")&&t.push(n.jsx("em",{className:"italic text-slate-700",children:u.slice(1,-1)},m));e=c.index+u.length}return e<h.length&&t.push(h.slice(e)),t}function D(h){return h.trim().replace(/^\|/,"").replace(/\|$/,"").split("|").map(s=>s.trim())}function w(h,s){const t=h.split(`
`),o=[];let e=0;for(;e<t.length;){const d=t[e].trim();if(!d){e++;continue}if(/^---+$/.test(d)){o.push(n.jsx("hr",{className:"my-5 border-slate-200/80"},`${s}-hr-${e}`)),e++;continue}const u=/^#\s+(.+)$/.exec(d);if(u){o.push(n.jsx("h1",{className:"text-2xl font-bold text-slate-900 tracking-tight mb-2",children:f(u[1],`${s}-h1i-${e}`)},`${s}-h1-${e}`)),e++;continue}const m=/^###\s+(.+)$/.exec(d);if(m){o.push(n.jsx("h3",{className:"text-base font-bold text-slate-900 mt-5 mb-2 flex items-center gap-2",children:f(m[1],`${s}-h3i-${e}`)},`${s}-h3-${e}`)),e++;continue}const p=/^####\s+(.+)$/.exec(d);if(p){o.push(n.jsx("h4",{className:"text-sm font-bold text-slate-800 mt-4 mb-1.5",children:f(p[1],`${s}-h4i-${e}`)},`${s}-h4-${e}`)),e++;continue}if(d.startsWith(">")){const r=[];for(;e<t.length&&t[e].trim().startsWith(">");)r.push(t[e].trim().replace(/^>\s?/,"")),e++;o.push(n.jsx("div",{className:"my-3 px-4 py-3 rounded-xl bg-sky-50/80 border border-sky-200/80 text-sm text-sky-950 leading-relaxed space-y-1",children:r.map((l,i)=>n.jsx("p",{children:f(l,`${s}-bqi-${e}-${i}`)},i))},`${s}-bq-${e}`));continue}if(d.startsWith("|")&&e+1<t.length&&/^\|[\s:|-]+\|/.test(t[e+1].trim())){const r=D(d);e+=2;const l=[];for(;e<t.length&&t[e].trim().startsWith("|");)l.push(D(t[e])),e++;o.push(n.jsx("div",{className:"my-3 overflow-x-auto rounded-xl border border-slate-200",children:n.jsxs("table",{className:"w-full text-left text-sm border-collapse",children:[n.jsx("thead",{className:"bg-slate-50 border-b border-slate-200",children:n.jsx("tr",{children:r.map((i,a)=>n.jsx("th",{className:"px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-600",children:f(i,`${s}-th-${e}-${a}`)},a))})}),n.jsx("tbody",{className:"divide-y divide-slate-100 bg-white",children:l.map((i,a)=>n.jsx("tr",{className:"hover:bg-slate-50/60",children:i.map((g,z)=>n.jsx("td",{className:"px-3.5 py-2.5 text-slate-700 align-top",children:f(g,`${s}-td-${e}-${a}-${z}`)},z))},a))})]})},`${s}-tbl-${e}`));continue}if(/^[-*]\s+/.test(d)){const r=[];for(;e<t.length;){const l=t[e],i=l.trim(),a=/^[-*]\s+(.+)$/.exec(i);if(!a)break;const g=l.search(/\S/);r.push({text:a[1],nested:g>=2}),e++}o.push(n.jsx("ul",{className:"my-2.5 space-y-1.5 text-sm text-slate-700 leading-relaxed",children:r.map((l,i)=>n.jsxs("li",{className:`flex items-start gap-2 ${l.nested?"ml-6 text-[13px]":"ml-1"}`,children:[n.jsx("span",{className:`mt-2 rounded-full shrink-0 ${l.nested?"w-1.5 h-1.5 bg-slate-300":"w-1.5 h-1.5 bg-sky-500"}`}),n.jsx("span",{children:f(l.text,`${s}-uli-${e}-${i}`)})]},i))},`${s}-ul-${e}`));continue}if(/^\d+\.\s+/.test(d)){const r=[];for(;e<t.length;){const l=t[e],i=l.trim(),a=/^(\d+)\.\s+(.+)$/.exec(i);if(a)r.push({num:a[1],text:a[2],sublines:[]}),e++;else if(r.length>0&&/^[-*]\s+/.test(i)&&l.search(/\S/)>=2)r[r.length-1].sublines.push(i.replace(/^[-*]\s+/,"")),e++;else break}o.push(n.jsx("ol",{className:"my-2.5 space-y-2 text-sm text-slate-700 leading-relaxed",children:r.map((l,i)=>n.jsxs("li",{className:"flex items-start gap-2.5",children:[n.jsx("span",{className:"mt-0.5 w-5 h-5 rounded-full bg-sky-100 text-sky-800 text-[11px] font-bold flex items-center justify-center shrink-0",children:l.num}),n.jsxs("div",{className:"space-y-1",children:[n.jsx("div",{children:f(l.text,`${s}-oli-${e}-${i}`)}),l.sublines.length>0&&n.jsx("ul",{className:"space-y-1 text-[13px] text-slate-600 mt-1",children:l.sublines.map((a,g)=>n.jsxs("li",{className:"flex items-start gap-2",children:[n.jsx("span",{className:"mt-2 w-1.5 h-1.5 rounded-full bg-slate-300 shrink-0"}),n.jsx("span",{children:f(a,`${s}-ols-${e}-${i}-${g}`)})]},g))})]})]},i))},`${s}-ol-${e}`));continue}const b=[];for(;e<t.length;){const r=t[e].trim();if(!r||/^---+$/.test(r)||/^#{1,4}\s+/.test(r)||r.startsWith(">")||r.startsWith("|")||/^[-*]\s+/.test(r)||/^\d+\.\s+/.test(r))break;b.push(r),e++}o.push(n.jsx("p",{className:"my-2 text-sm text-slate-700 leading-relaxed",children:f(b.join(" "),`${s}-pi-${e}`)},`${s}-p-${e}`))}return o}const M=({isOpen:h,onClose:s})=>{const{intro:t,sections:o}=k.useMemo(()=>E(v),[]),[e,c]=k.useState(""),[d,u]=k.useState(()=>{var i;return((i=o[0])==null?void 0:i.id)||""}),[m,p]=k.useState(!1),b=k.useRef(null);k.useEffect(()=>{if(!h)return;const i=a=>{a.key==="Escape"&&s()};return window.addEventListener("keydown",i),()=>window.removeEventListener("keydown",i)},[h,s]);const r=k.useMemo(()=>{const i=e.trim().toLowerCase();return i?o.filter(a=>a.title.toLowerCase().includes(i)||a.content.toLowerCase().includes(i)):o},[o,e]);if(!h)return null;const l=i=>{var g;u(i),p(!1);const a=(g=b.current)==null?void 0:g.querySelector(`[data-section-id="${i}"]`);a&&a.scrollIntoView({behavior:"smooth",block:"start"})};return n.jsx("div",{className:"fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-2 sm:p-5",onClick:s,role:"dialog","aria-modal":"true","aria-label":"Handbuch Toolbox",children:n.jsxs("div",{className:"bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200/80 w-full max-w-6xl h-[92vh] flex flex-col overflow-hidden",onClick:i=>i.stopPropagation(),children:[n.jsxs("div",{className:"shrink-0 px-4 sm:px-6 py-3.5 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between gap-3",children:[n.jsxs("div",{className:"flex items-center gap-2.5 min-w-0",children:[n.jsx("button",{type:"button",onClick:()=>p(i=>!i),className:"lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-200/70 transition cursor-pointer",title:"Kapitelübersicht ein-/ausblenden",children:n.jsx(B,{size:18})}),n.jsx("div",{className:"w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-500 text-white flex items-center justify-center shadow-sm shrink-0",children:n.jsx(A,{size:18})}),n.jsxs("div",{className:"min-w-0",children:[n.jsx("h2",{className:"text-sm sm:text-base font-bold text-slate-900 truncate",children:"Handbuch – Toolbox"}),n.jsx("p",{className:"text-[11px] text-slate-500 truncate",children:"Schritt-für-Schritt-Anleitung • 100% lokal & offline verfügbar"})]})]}),n.jsxs("div",{className:"flex items-center gap-2 shrink-0",children:[n.jsxs("div",{className:"relative hidden sm:block w-56 md:w-64",children:[n.jsx(S,{size:14,className:"absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"}),n.jsx("input",{type:"text",value:e,onChange:i=>c(i.target.value),placeholder:"Im Handbuch suchen …",className:"w-full pl-9 pr-7 py-1.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-sky-500"}),e&&n.jsx("button",{type:"button",onClick:()=>c(""),className:"absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer",title:"Suche leeren",children:n.jsx(x,{size:13})})]}),n.jsx("button",{type:"button",onClick:s,className:"p-2 rounded-full text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition cursor-pointer",title:"Schließen (Esc)",children:n.jsx(x,{size:18})})]})]}),n.jsx("div",{className:"sm:hidden px-4 py-2 bg-slate-50/70 border-b border-slate-200/70",children:n.jsxs("div",{className:"relative",children:[n.jsx(S,{size:14,className:"absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"}),n.jsx("input",{type:"text",value:e,onChange:i=>c(i.target.value),placeholder:"Im Handbuch suchen …",className:"w-full pl-9 pr-7 py-1.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-sky-500"}),e&&n.jsx("button",{type:"button",onClick:()=>c(""),className:"absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer",title:"Suche leeren",children:n.jsx(x,{size:13})})]})}),n.jsxs("div",{className:"flex-1 min-h-0 flex relative overflow-hidden",children:[n.jsxs("aside",{className:`${m?"absolute inset-y-0 left-0 z-20 flex shadow-xl":"hidden"} lg:static lg:flex lg:shadow-none w-72 shrink-0 flex-col bg-slate-50/95 border-r border-slate-200/80 overflow-y-auto p-3 gap-0.5`,children:[n.jsxs("div",{className:"px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400",children:["Kapitel (",r.length,")"]}),r.map(i=>{const a=d===i.id;return n.jsx("button",{type:"button",onClick:()=>l(i.id),className:`w-full text-left px-2.5 py-2 rounded-xl text-xs transition cursor-pointer ${a?"bg-white text-sky-700 font-semibold shadow-sm ring-1 ring-sky-200":"text-slate-600 hover:text-slate-900 hover:bg-white/70 font-medium"}`,children:i.title},i.id)}),r.length===0&&n.jsxs("p",{className:"px-2.5 py-4 text-xs text-slate-400",children:["Keine Kapitel für „",e,"“ gefunden."]})]}),n.jsx("div",{ref:b,className:"flex-1 overflow-y-auto px-5 sm:px-8 py-6 bg-white",children:n.jsxs("div",{className:"max-w-3xl mx-auto",children:[!e.trim()&&n.jsx("div",{className:"mb-6 pb-4 border-b border-slate-200/80",children:w(t,"intro")}),r.length>0?n.jsx("div",{className:"space-y-8",children:r.map(i=>n.jsxs("section",{"data-section-id":i.id,className:"scroll-mt-4 pb-6 border-b border-slate-100 last:border-b-0",children:[n.jsxs("h2",{className:"text-xl font-bold text-slate-900 tracking-tight mb-3 flex items-center gap-2",children:[n.jsx("span",{className:"w-1.5 h-5 rounded-full bg-sky-500 shrink-0"}),n.jsx("span",{children:i.title})]}),n.jsx("div",{children:w(i.content,i.id)})]},i.id))}):n.jsxs("div",{className:"py-16 text-center space-y-2",children:[n.jsxs("p",{className:"text-sm font-semibold text-slate-700",children:["Keine Treffer für „",e,"“"]}),n.jsx("p",{className:"text-xs text-slate-500",children:"Versuche ein anderes Stichwort wie „Unterschreiben“, „OCR“, „GPS“ oder „E-Rechnung“."})]})]})})]})]})})};export{M as HandbookModal};
