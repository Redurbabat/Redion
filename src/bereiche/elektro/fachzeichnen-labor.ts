/*! ERZEUGT — NICHT VON HAND ÄNDERN. Quelle: src/bereiche/elektro/fachzeichnen-labor.ts (npm run bauen:ts). */
/* Lokales Fachzeichnen-Heft auf dem Elektro-Startbildschirm.
   Die Installation kennzeichnet den Skripteintrag erst nach dem Ablegen
   des privaten Heftes. Das Register versorgt Kacheln und Werkzeugmenü. */
(() => {
  if (!document.currentScript?.hasAttribute('data-fachzeichnen-heft')) return;

  const name = 'Fachzeichnen · Schaltungslabor';
  let fenster: HTMLDialogElement | null = null;

  const oeffnen = (): void => {
    if (fenster?.open) return;
    const vorher = document.activeElement;
    const dialog = document.createElement('dialog');
    fenster = dialog;
    dialog.id = 'fachzeichnen-labor-dialog';
    dialog.setAttribute('aria-labelledby', 'fachzeichnen-labor-titel');

    const stil = document.createElement('style');
    stil.textContent = `
      #fachzeichnen-labor-dialog {
        position: fixed; inset: 0; margin: auto; padding: 0;
        width: calc(100vw - 16px); height: calc(100dvh - 16px);
        max-width: none; max-height: none; box-sizing: border-box;
        overflow: hidden; border: 1px solid #435665; border-radius: 10px;
        background: #121e28; color: #f2f6f7;
      }
      #fachzeichnen-labor-dialog[open] { display: grid; grid-template-rows: auto minmax(0, 1fr); }
      #fachzeichnen-labor-dialog::backdrop { background: rgb(5 12 19 / 72%); }
      #fachzeichnen-labor-dialog > header {
        display: flex; align-items: center; justify-content: space-between;
        gap: 8px; padding: 5px 12px; border-bottom: 1px solid #344452;
        -webkit-app-region: no-drag;
      }
      #fachzeichnen-labor-dialog h2 { margin: 0; font: 600 14px/1.35 system-ui, sans-serif; color: inherit; }
      #fachzeichnen-labor-dialog button {
        min-height: 30px; padding: 3px 10px; border: 1px solid #50616f;
        border-radius: 6px; color: inherit; background: #223240; cursor: pointer;
        font: 600 13px/1.4 system-ui, sans-serif;
      }
      #fachzeichnen-labor-dialog button:focus-visible { outline: 2px solid #90cdff; }
      #fachzeichnen-labor-dialog iframe {
        width: 100%; height: 100%; min-width: 0; min-height: 0;
        display: block; border: 0; background: #101922;
      }
    `;
    const kopf = document.createElement('header');
    const titel = document.createElement('h2');
    titel.id = 'fachzeichnen-labor-titel';
    titel.textContent = name;
    const schliessen = document.createElement('button');
    schliessen.type = 'button';
    schliessen.textContent = 'Schliessen';
    schliessen.addEventListener('click', () => dialog.close());
    kopf.append(titel, schliessen);

    const heft = document.createElement('iframe');
    heft.title = 'Schaltungslabor mit allen Fachzeichnen-Aufgaben';
    heft.setAttribute('sandbox', 'allow-scripts');
    heft.setAttribute('allow', 'autoplay');
    heft.referrerPolicy = 'no-referrer';
    heft.src = 'lernen/fachzeichnen-schaltungslabor.html';

    dialog.append(stil, kopf, heft);
    dialog.addEventListener('close', () => {
      dialog.remove();
      fenster = null;
      if (vorher instanceof HTMLElement && vorher.isConnected) vorher.focus();
    }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
    schliessen.focus();
  };

  Register.menueband.melde({
    reiter: 'elektro',
    gruppe: 'Üben',
    id: 'e-fachzeichnen-schaltungslabor',
    name,
    zeichen: 'bolt',
    gross: true,
    hinweis: '22 Aufgaben und zwei Alarmprinzipien im Originalplan simulieren, verdrahten und prüfen',
    tun: oeffnen
  });
})();
