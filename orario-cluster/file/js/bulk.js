/* ==========================================
   WORKHOURS - INSERIMENTO MULTIPLO
   Step 2: interfaccia e anteprima
========================================== */

document.addEventListener('DOMContentLoaded', () => {

    const btnSingolo = document.getElementById('btn-mode-singolo');
    const btnPeriodo = document.getElementById('btn-mode-periodo');

    const moduloPeriodo = document.getElementById('inserimento-periodo');

    const dataInizio = document.getElementById('periodo-inizio');
    const dataFine = document.getElementById('periodo-fine');
    const sede = document.getElementById('periodo-sede');
    const note = document.getElementById('periodo-note');

    const escludiWeekend = document.getElementById('periodo-escludi-weekend');

    const btnAnteprima = document.getElementById('btn-anteprima-periodo');
    const btnAnnulla = document.getElementById('btn-annulla-periodo');

    const anteprima = document.getElementById('periodo-anteprima');

    // Individua il modulo singolo tramite il contenitore esistente.
    // Da verificare con l'HTML effettivo prima di collegare il selettore.
    const moduloSingolo = null;

    function mostraSingolo() {
        moduloPeriodo.style.display = 'none';

        if (moduloSingolo) {
            moduloSingolo.style.display = '';
        }

        btnSingolo.classList.add('btn-primary');
        btnSingolo.classList.remove('btn-secondary');

        btnPeriodo.classList.add('btn-secondary');
        btnPeriodo.classList.remove('btn-primary');
    }

    function mostraPeriodo() {
        moduloPeriodo.style.display = 'block';

        if (moduloSingolo) {
            moduloSingolo.style.display = 'none';
        }

        btnPeriodo.classList.add('btn-primary');
        btnPeriodo.classList.remove('btn-secondary');

        btnSingolo.classList.add('btn-secondary');
        btnSingolo.classList.remove('btn-primary');
    }

    function generaAnteprima() {

        anteprima.style.display = 'block';
        anteprima.replaceChildren();

        if (!dataInizio.value || !dataFine.value || !sede.value) {
            anteprima.textContent = 'Compila le date e seleziona la sede.';
            return;
        }

        if (dataFine.value < dataInizio.value) {
            anteprima.textContent = 'La data finale precede quella iniziale.';
            return;
        }

        const inizio = new Date(dataInizio.value + 'T12:00:00');
        const fine = new Date(dataFine.value + 'T12:00:00');

        const durata = Math.round((fine - inizio) / 86400000) + 1;

        if (durata > 366) {
            anteprima.textContent = 'Il periodo non può superare 366 giorni.';
            return;
        }

        const giornate = [];

        for (let i = 0; i < durata; i++) {

            const giorno = new Date(inizio);
            giorno.setDate(inizio.getDate() + i);

            const settimana = giorno.getDay();

            if (escludiWeekend.checked && (settimana === 0 || settimana === 6)) {
                continue;
            }

            giornate.push(giorno.toLocaleDateString('it-IT'));
        }

        const titolo = document.createElement('h4');
        titolo.textContent = `${giornate.length} giornate selezionate`;
        anteprima.appendChild(titolo);

        const riepilogo = document.createElement('p');
        riepilogo.textContent = `Sede: ${sede.value} | Note: ${note.value || 'Nessuna'}`;
        anteprima.appendChild(riepilogo);

        const elenco = document.createElement('ul');

        giornate.forEach(data => {
            const elemento = document.createElement('li');
            elemento.textContent = data;
            elenco.appendChild(elemento);
        });

        anteprima.appendChild(elenco);
    }

    btnSingolo.addEventListener('click', mostraSingolo);
    btnPeriodo.addEventListener('click', mostraPeriodo);
    btnAnteprima.addEventListener('click', generaAnteprima);

    btnAnnulla.addEventListener('click', () => {
        dataInizio.value = '';
        dataFine.value = '';
        sede.value = '';
        note.value = '';
        escludiWeekend.checked = true;

        anteprima.replaceChildren();
        anteprima.style.display = 'none';

        mostraSingolo();
    });

    mostraSingolo();
});
