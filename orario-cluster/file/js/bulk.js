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
    const entrata = document.getElementById('periodo-entrata');
    const uscita = document.getElementById('periodo-uscita');

    const entrataRow = document.getElementById('periodo-entrata-row');
    const uscitaRow = document.getElementById('periodo-uscita-row');	

    const escludiWeekend = document.getElementById('periodo-escludi-weekend');

    const btnAnteprima = document.getElementById('btn-anteprima-periodo');
	const btnConferma = document.getElementById('btn-conferma-periodo');
    const btnAnnulla = document.getElementById('btn-annulla-periodo');

    const anteprima = document.getElementById('periodo-anteprima');

    // Individua il modulo singolo tramite il contenitore esistente.
    const moduloSingolo = document.getElementById('inserimento-singolo');
	
	let recordsDaInserire = [];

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

    function aggiornaCampiOrario() {

        const richiedeOrari =
            sede.value !== '' &&
            sede.value !== 'Assenza';
	    
        entrataRow.style.display = richiedeOrari ? '' : 'none';
        uscitaRow.style.display = richiedeOrari ? '' : 'none';
	    
        if (!richiedeOrari) {
            entrata.value = '';
            uscita.value = '';
        }
	    
        invalidaAnteprima();
    }	
	
	function invalidaAnteprima() {
        recordsDaInserire = [];
        btnConferma.disabled = true;
        anteprima.replaceChildren();
        anteprima.style.display = 'none';
    }

    async function generaAnteprima() {

        anteprima.style.display = 'block';
        anteprima.replaceChildren();
	    
		recordsDaInserire = [];
        btnConferma.disabled = true;
		
        if (!dataInizio.value || !dataFine.value || !sede.value) {
            anteprima.textContent = 'Compila le date e seleziona la sede.';
            return;
        }
	    
        if (sede.value !== 'Assenza' && (!entrata.value || !uscita.value)) {
            anteprima.textContent =
                'Per questa sede devi indicare Entrata e Uscita.';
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

    // Recupera le registrazioni già presenti
    let registrazioni;

    try {
        registrazioni = await apiLoadRecords();

        if (!Array.isArray(registrazioni)) {
            throw new Error('Formato dati non valido');
        }

    } catch (errore) {
        anteprima.textContent =
            'Impossibile verificare le giornate già registrate.';
        console.error('Errore caricamento registrazioni:', errore);
        return;
    }

    const dateEsistenti = new Set(
        registrazioni.map(record => record.date)
    );

    const nuove = [];
    const duplicate = [];

    for (let i = 0; i < durata; i++) {

        const giorno = new Date(inizio);
        giorno.setDate(inizio.getDate() + i);

        const dataISO = [
            giorno.getFullYear(),
            String(giorno.getMonth() + 1).padStart(2, '0'),
            String(giorno.getDate()).padStart(2, '0')
        ].join('-');

        const settimana = giorno.getDay();
        const isWeekend = (settimana === 0 || settimana === 6);
        const { isFestivo } = typeof getFestivitaInfo === 'function'
            ? getFestivitaInfo(giorno, dataISO)
            : { isFestivo: false };

        if (escludiWeekend.checked && (isWeekend || isFestivo)) {
            continue;
        }

        if (dateEsistenti.has(dataISO)) {
            duplicate.push(dataISO);
        } else {
            nuove.push(dataISO);
        }
    }

	recordsDaInserire = nuove.map(date => ({
        date,
        entrata: sede.value === 'Assenza' ? '-' : entrata.value,
        uscita: sede.value === 'Assenza' ? '-' : uscita.value,
        sede: sede.value,
        note: note.value || ''
    }));

    btnConferma.disabled = recordsDaInserire.length === 0;

    // Riepilogo
    const titolo = document.createElement('h4');

    titolo.textContent =
        `${nuove.length} giornate da inserire, ` +
        `${duplicate.length} già presenti`;

    anteprima.appendChild(titolo);

    const riepilogo = document.createElement('p');

    const entrataRecord = sede.value === 'Assenza' ? '-' : entrata.value;
    const uscitaRecord = sede.value === 'Assenza' ? '-' : uscita.value;

    riepilogo.textContent =
       `Sede: ${sede.value} | ` +
       `Entrata: ${entrataRecord} | ` +
       `Uscita: ${uscitaRecord} | ` +
       `Note: ${note.value || 'Nessuna'}`;	    

    anteprima.appendChild(riepilogo);

    function aggiungiElenco(titoloElenco, date, colore) {

        if (date.length === 0) return;

        const intestazione = document.createElement('h5');
        intestazione.textContent = titoloElenco;
        intestazione.style.color = colore;

        anteprima.appendChild(intestazione);

        const elenco = document.createElement('ul');

        date.forEach(data => {
            const elemento = document.createElement('li');

            const [anno, mese, giorno] = data.split('-');
            elemento.textContent = `${giorno}/${mese}/${anno}`;

            elenco.appendChild(elemento);
        });

        anteprima.appendChild(elenco);
    }

    aggiungiElenco('Nuove giornate', nuove, 'green');
    aggiungiElenco('Giornate già presenti (ignorate)', duplicate, 'orange');

    }	

    btnSingolo.addEventListener('click', mostraSingolo);
    btnPeriodo.addEventListener('click', mostraPeriodo);
    btnAnteprima.addEventListener('click', generaAnteprima);
	
	// ===================== CONFERMA INSERIMENTO MULTIPLO =====================
    btnConferma.addEventListener('click', async () => {
    
        if (btnConferma.disabled || recordsDaInserire.length === 0) {
            return;
        }
    
        const conferma = window.confirm(
            `Confermi l'inserimento di ${recordsDaInserire.length} giornate?\n\n` +
            `Le giornate già registrate non verranno sovrascritte.`
        );
    
        if (!conferma) {
            return;
        }
    
        btnConferma.disabled = true;
    
        try {
    
            const risultato = await apiSaveBulk(recordsDaInserire);
    
            alert(
                `Inserimento completato!\n\n` +
                `Giornate inserite: ${risultato.inserted}\n` +
                `Giornate ignorate: ${risultato.skipped}`
            );
    
            invalidaAnteprima();
    
            // Aggiorna la pagina per ricaricare
            // tabella, calendario e dashboard
            window.location.reload();
    
        } catch (errore) {
    
            console.error(
                'Errore inserimento multiplo:',
                errore
            );
    
            alert(
                `Errore durante l'inserimento multiplo:\n${errore.message}`
            );
    
            // In caso di errore, richiediamo una nuova anteprima
            invalidaAnteprima();
    
        }
    
    });
    
        btnAnnulla.addEventListener('click', () => {
            dataInizio.value = '';
            dataFine.value = '';
            sede.value = '';
            note.value = '';
    	    entrata.value = '';
            uscita.value = '';
            aggiornaCampiOrario();
        
            escludiWeekend.checked = true;
    
            invalidaAnteprima();
    
            mostraSingolo();
        });
    
        sede.addEventListener('change', aggiornaCampiOrario);	
    
        aggiornaCampiOrario();
    
        [
            dataInizio,
            dataFine,
            entrata,
            uscita,
            note
        ].forEach(elemento => {
            elemento.addEventListener('input', invalidaAnteprima);
        });
    
    escludiWeekend.addEventListener('change', invalidaAnteprima);
    	
    
        mostraSingolo();
    });
