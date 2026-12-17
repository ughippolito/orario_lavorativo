window.pad = n => String(n).padStart(2, '0');

window.toMin = s => {
    if (!s || !s.includes(':')) return null;
    const [h, m] = s.split(':').map(Number);
    return h * 60 + m;
};

window.fromMin = m => {
    const abs = Math.abs(m);
    return (m < 0 ? '-' : '') +
           pad(Math.floor(abs / 60)) +
           ':' +
           pad(abs % 60);
};

window.getPasqua = function(y) {
    const a = y % 19,
          b = Math.floor(y / 100),
          c = y % 100,
          d = Math.floor(b / 4),
          e = b % 4,
          f = Math.floor((b + 8) / 25),
          g = Math.floor((b - f + 1) / 3),
          h = (19 * a + b - d - g + 15) % 30,
          i = Math.floor(c / 4),
          k = c % 4,
          l = (32 + 2 * e + 2 * i - h - k) % 7,
          m = Math.floor((a + 11 * h + 22 * l) / 451);

    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;

    return new Date(y, month - 1, day);
};

window.FESTIVI_FISSI = {
    "01-01": "Capodanno",
    "01-06": "Epifania",
    "04-25": "Liberazione",
    "05-01": "Lavoro",
    "06-02": "Repubblica",
    "06-29": "SS. Pietro e Paolo",
    "08-15": "Ferragosto",
    "10-04": "S. Francesco D'Assisi",
    "11-01": "Ognissanti",
    "12-08": "Immacolata",
    "12-25": "Natale",
    "12-26": "S. Stefano"
};

window.getFestivitaInfo = function(giornoDate, dataISO) {
    const anno = giornoDate.getFullYear();
    const monthDay = dataISO
        ? dataISO.substring(5)
        : `${pad(giornoDate.getMonth() + 1)}-${pad(giornoDate.getDate())}`;

    if (window.FESTIVI_FISSI[monthDay]) {
        return { isFestivo: true, nome: window.FESTIVI_FISSI[monthDay] };
    }

    if (typeof window.getPasqua === 'function') {
        const pasqua = window.getPasqua(anno);
        const pasquetta = new Date(pasqua);
        pasquetta.setDate(pasqua.getDate() + 1);

        if (giornoDate.toDateString() === pasqua.toDateString()) {
            return { isFestivo: true, nome: 'Pasqua' };
        }
        if (giornoDate.toDateString() === pasquetta.toDateString()) {
            return { isFestivo: true, nome: 'Pasquetta' };
        }
    }

    return { isFestivo: false, nome: '' };
};

window.NOMI_MESI = [
    'Gennaio',
    'Febbraio',
    'Marzo',
    'Aprile',
    'Maggio',
    'Giugno',
    'Luglio',
    'Agosto',
    'Settembre',
    'Ottobre',
    'Novembre',
    'Dicembre'
];


