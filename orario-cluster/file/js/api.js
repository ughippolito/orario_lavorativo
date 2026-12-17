async function apiLoadRecords() {
    return fetch('/records').then(r => r.json());
}

async function apiLoadBackups() {
    return fetch('/backups').then(r => r.json());
}

async function apiLoadArchives() {
    return fetch('/archives').then(r => r.json());
}

async function apiSaveRecord(record) {
    return fetch('/save', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(record)
    });
}

async function apiDeleteAll() {
    return fetch('/delete-all', {
        method: 'DELETE'
    });
}

async function apiDeleteRecord(date) {
    return fetch(`/delete/${encodeURIComponent(date)}`, {
        method: 'DELETE'
    }).then(r => r.json());
}

async function apiRestoreBackup(filename) {
    return fetch('/restore', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ filename })
    }).then(r => r.json());
}

async function apiLoadArchive(filename) {
    return fetch(`/archive/${encodeURIComponent(filename)}`)
        .then(r => r.json());
}

// ===================== SALVATAGGIO MULTIPLO =====================
async function apiSaveBulk(records) {

    const response = await fetch('/save-bulk', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ records })
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error(
            result.error || 'Errore durante il salvataggio multiplo'
        );
    }

    return result;
}
