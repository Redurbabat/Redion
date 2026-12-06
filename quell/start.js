"use strict";
/*! ERZEUGT — NICHT VON HAND ÄNDERN. Quelle: src/start.ts (npm run bauen:ts). */
window.addEventListener('DOMContentLoaded', () => {
    if (window.__nurBote)
        return;
    if (typeof Ereignisse !== 'undefined')
        Ereignisse.melde(ARTEN.appStartet);
    Temperaturalarm.bindeDateien({ speichern: Austausch.laden, pdfOeffnen: PdfLeser.oeffne });
    Planflaeche.bindeWerkstattAnsicht({
        ablegen: datei => Dateien.ablegen(datei, null),
        adresse: id => Dateien.adresse(id),
        aktuelleSeite: () => {
            const id = App.aktuelleSeite() || Store.getMeta('letzte', null);
            return typeof id === 'string' && Store.getBlock(id) ? id : null;
        },
        zeichneSeite: () => App.zeichneSeite(),
        meldung: text => UI.toast(text),
        oeffneProjekt: (id, ansicht) => Temperaturalarm.oeffneProjekt(id, ansicht),
    });
    Temperaturalarm.bindeSeite({ einfuegen: paket => Planflaeche.werkstattAnsichtEinfuegen(paket) });
    Planflaeche.bindeWerkstatt(plan => {
        if (plan)
            Temperaturalarm.schaltplanUebernehmen(plan, Schaltplan);
        else
            Temperaturalarm.oeffne();
    });
    void Promise.resolve(App.start()).then(() => RedionAutomation.start());
    RedionMotion.start();
    RedionPress.start();
    RedionDelete.start();
    if (typeof Ereignisse !== 'undefined')
        Ereignisse.melde(ARTEN.appSteht);
});
