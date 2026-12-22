# Table Manager

Home-Assistant-Integration für Tischreservierungen (`custom_components/table_manager`), Oberfläche ohne Build-Schritt (ES-Module).

- Antworten auf Deutsch. Oberfläche deutsch, keine Emojis, nur SVG-Icons aus `frontend/util.js`.
- Das Repo ist öffentlich: keine Angaben zu einem konkreten Lokal (Namen, Tische, Telefonnummern, Entitäten). In Beispielen und Tests „Gast 1“ usw.
- Version steht in `manifest.json` und `const.py` (müssen gleich sein). Push auf `main` = Release; Versionen mit a/b/rc werden Vorabversionen. Vorerst nur Betas.
- Alles, was von außen kommt, wird in `engine.py` geprüft und im Frontend mit `esc()` ausgegeben.
- Doppelbuchungen verhindert der Server (`core.save_reservations`), das Frontend rechnet nur vor (`logic.js`).
- Keine Gästedaten in Entitäten, Events oder Logs.

Tests: `pytest tests` und `node --test tests/*.mjs`

## Geplant
- Einstellungen für den Desktop: Seitenleiste mit Tabs (0.1.0b2)
- Kombinationen im Grundriss zusammenstellen, je Bereich auswählbar
- Bondrucker (Epson, LAN) für die nächste Schicht
- Webreservierung
