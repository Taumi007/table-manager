# Table Manager

Tischreservierungen in Home Assistant, gemacht für ein Tablet an der Theke.

**Beta.** Bitte vor Updates in den Einstellungen des Panels „Alles exportieren“.

- **Übersicht:** Zeitachse aller Tische über die nächsten Tage. Reservierungen lassen sich auf andere Tische und Zeiten ziehen.
- **Schnelle Erfassung am Telefon:** Tag, Uhrzeit, Personen über einen Nummernblock; der Monat wird ergänzt, der passende Tisch vorgeschlagen. Im Plan lassen sich mehrere Tische antippen, bis alle Gäste Platz haben.
- **Grundriss:** Räume, Bereiche und Tische mit Editor und Zeitregler.
- **Öffnungszeiten** aus einem Kalender oder als eigene Wochenzeiten, mit Warnung außerhalb.
- **Anrufererkennung:** Die Telefonanlage meldet die Nummer per Webhook.
- **Druck** der Reservierungen für Tag oder Woche, auf Wunsch als Bon für die nächste Schicht.

## Installation

1. In HACS unter „Benutzerdefinierte Repositories“ `https://github.com/Taumi007/table-manager` als Integration hinzufügen.
2. „Table Manager“ herunterladen (Vorabversion auswählen) und Home Assistant neu starten.
3. Einstellungen → Geräte & Dienste → Integration hinzufügen → Table Manager.

Tische, Bereiche und Öffnungszeiten werden danach im Panel eingerichtet. Reservierungen kann jeder Benutzer bearbeiten, die Konfiguration nur Administratoren.

## Anrufer

Die Adresse des Webhooks steht in den Einstellungen des Panels. Sie nimmt aus dem lokalen Netz JSON, Formulardaten oder URL-Parameter an, zum Beispiel:

```bash
curl -X POST -H "Content-Type: application/json" -d '{"caller_number": "+43 660 0000000"}' http://homeassistant.local:8123/api/webhook/DEINE_ID
```

Meldet die Telefonanlage auch das Ende eines Anrufs (z. B. `call_completed`), wird das erkannt. Bei UniFi Talk den Webhook mit POST anlegen. Damit interne Gespräche nicht stören, lassen sich die angerufenen Nummern (`dialed_number`) festlegen, bei denen reagiert wird. Hat der Anrufer eine offene Reservierung, erscheint im Panel eine Meldung, aus der sie sich direkt öffnen und ändern lässt. Mit dem Testanruf in den Einstellungen lässt sich alles ohne Telefon ausprobieren.

## Bondrucker

In den Einstellungen des Panels lässt sich ein Bondrucker im Netzwerk eintragen (ESC/POS über Port 9100, zum Beispiel Epson TM-T88V). Danach gibt es im Tab „Druck“ den Bon mit Vorschau. Auf Wunsch wird er vor jeder Schicht automatisch gedruckt. Telefonnummern stehen nur darauf, wenn das eingeschaltet ist.

Für Taster und Automationen gibt es die Aktion `table_manager.print_receipt` (`shift`: `next`, `all`, `noon`, `evening`; dazu `date` und `order`).

## Automationen

Bei jeder Statusänderung wird das Ereignis `table_manager_status_changed` ausgelöst (`status`: `res`, `here`, `done`, `noshow`, `cancel`; dazu `tables`, `table_ids`, `persons`). Bei jedem Anruf kommt `table_manager_call` (`status`: `started` oder `ended`, `has_reservation`: ob der Anrufer eine offene Reservierung hat). Beide enthalten weder Namen noch Telefonnummern. Sensoren: Reservierungen heute, Gäste heute, nächste Reservierung.

## Daten

Alles bleibt lokal in Home Assistant. Vergangene Reservierungen werden nach einer einstellbaren Frist (Standard 90 Tage) gelöscht.
