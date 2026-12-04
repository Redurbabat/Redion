"use strict";
/*! ERZEUGT — NICHT VON HAND ÄNDERN. Quelle: src/start.ts (npm run bauen:ts). */
window.addEventListener('DOMContentLoaded', () => {
    if (window.__nurBote)
        return;
    if (typeof Ereignisse !== 'undefined')
        Ereignisse.melde(ARTEN.appStartet);
    Temperaturalarm.bindeDateien({ speichern: Austausch.laden, pdfOeffnen: PdfLeser.oeffne });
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
