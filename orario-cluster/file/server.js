require('dotenv').config();

const express = require('express');
const fs = require('fs');
const path = require('path');
const bodyParser = require('body-parser');

const { Pool } = require('pg');

const STORAGE_MODE =
    process.env.STORAGE_MODE || 'json';

console.log(`📦 Modalità storage: ${STORAGE_MODE}`);

const pool = new Pool({
    host: process.env.PGHOST,
    port: parseInt(process.env.PGPORT || '5432'),
    database: process.env.PGDATABASE,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD
});

async function ensureDatabase() {

    await pool.query(`
        CREATE TABLE IF NOT EXISTS workhours (
            work_date DATE PRIMARY KEY,
            entrata VARCHAR(5),
            uscita VARCHAR(5),
            sede VARCHAR(50),
            note TEXT
        )
    `);

    console.log(
        '✅ Tabella workhours verificata'
    );
}

const app = express();
const PORT = 3000;

// Percorso file dati
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'workhours.json');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const ARCHIVE_DIR = path.join(DATA_DIR, 'archivio');
const MANUALE_DIR = path.join(__dirname, 'manuale');

// Assicura che la cartella backup esista
if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

async function backupPostgresToJson(throwOnError = false) {

    try {

        const result = await pool.query(`
            SELECT
                TO_CHAR(work_date, 'YYYY-MM-DD') AS date,
                entrata,
                uscita,
                sede,
                COALESCE(note, '') AS note
            FROM workhours
            ORDER BY work_date
        `);

        const now = new Date();

        const pad = n =>
            String(n).padStart(2, "0");

        const timestamp =
            `${now.getFullYear()}-` +
            `${pad(now.getMonth() + 1)}-` +
            `${pad(now.getDate())}T` +
            `${pad(now.getHours())}-` +
            `${pad(now.getMinutes())}-` +
            `${pad(now.getSeconds())}`;

        const backupFile = path.join(
            BACKUP_DIR,
            `workhours-${timestamp}.json`
        );

        fs.writeFileSync(
            backupFile,
            JSON.stringify(
                result.rows,
                null,
                2
            )
        );

        console.log(
            `📝 Backup PostgreSQL creato: ${backupFile}`
        );

        applyRetentionPolicy();

        } catch (err) {
    
        console.error(
            "❌ Errore backup PostgreSQL:",
            err
        );
    
        if (throwOnError) {
            throw err;
        }
    
    }

}

// Quanti backup mantenere
const MAX_BACKUPS = 10;

function applyRetentionPolicy() {
    try {
        if (!fs.existsSync(BACKUP_DIR)) return;

        let files = fs.readdirSync(BACKUP_DIR)
            .filter(f => f.startsWith("workhours-") && f.endsWith(".json"))
            .map(f => ({
                name: f,
                time: fs.statSync(path.join(BACKUP_DIR, f)).mtime.getTime()
            }))
            .sort((a, b) => b.time - a.time);

        if (files.length > MAX_BACKUPS) {
            const toDelete = files.slice(MAX_BACKUPS);
            toDelete.forEach(f => {
                const target = path.join(BACKUP_DIR, f.name);
                fs.unlinkSync(target);
                console.log("🗑️ Rimosso vecchio backup:", target);
            });
        }
    } catch (err) {
        console.error("❌ Errore retention policy:", err);
    }
}

// ✅ Rotazione annuale
function rotateYearIfNeeded() {
  if (!fs.existsSync(DATA_FILE)) return;
  const records = JSON.parse(fs.readFileSync(DATA_FILE));
  if (records.length === 0) return;

  const firstYear = new Date(records[0].date).getFullYear();
  const currentYear = new Date().getFullYear();
  if (firstYear < currentYear) {
    const archiveFile = path.join(ARCHIVE_DIR, `archivio-${firstYear}.json`);
    fs.renameSync(DATA_FILE, archiveFile);
    fs.writeFileSync(DATA_FILE, JSON.stringify([], null, 2));
    console.log(`📦 Archivio creato: ${archiveFile}`);
  }
}

// Middleware
app.use(bodyParser.json());
app.use(express.static(__dirname));

// ===================== FUNZIONE BACKUP GITHUB =====================
function pushDataToGitHub() {
    // Operando dentro la cartella 'data', il file da tracciare è direttamente 'workhours.json'
    const fileToTrack = 'workhours.json'; 
    
    const now = new Date();
    const timestamp = now.toLocaleString('it-IT');
    const commitMessage = `"Auto-backup dati: ${timestamp}"`;

    // Entriamo nella cartella mappata ed eseguiamo i comandi Git
    const command = `cd ${DATA_DIR} && git pull origin main --rebase && git add ${fileToTrack} && git commit -m ${commitMessage} && git push origin main`;

    console.log(`[Git Backup] Avvio sincronizzazione su GitHub dalla cartella mappata...`);

    exec(command, (error, stdout, stderr) => {
        if (error) {
            console.error(`[Git Backup] Errore esecuzione comandi Git: ${error.message}`);
            return;
        }
        if (stderr && stderr.toLowerCase().includes('error')) {
            console.error(`[Git Backup] Possibile errore: ${stderr}`);
        } else {
            console.log(`[Git Backup] Caricamento completato con successo su GitHub!`);
        }
    });
}

// ===================== SALVA / AGGIORNA RECORD =====================
app.post('/save', async (req, res) => {

    try {

        const record = req.body;

        if (STORAGE_MODE === 'postgres') {
			
			await backupPostgresToJson();

            await pool.query(`
                INSERT INTO workhours
                (
                    work_date,
                    entrata,
                    uscita,
                    sede,
                    note
                )
                VALUES ($1,$2,$3,$4,$5)

                ON CONFLICT (work_date)
                DO UPDATE SET
                    entrata = EXCLUDED.entrata,
                    uscita  = EXCLUDED.uscita,
                    sede    = EXCLUDED.sede,
                    note    = EXCLUDED.note
            `,
            [
                record.date,
                record.entrata,
                record.uscita,
                record.sede,
                record.note
            ]);

            return res.json({
                success: true
            });

        }

        // ======= modalità JSON =======

        rotateYearIfNeeded();

        let records = [];

        if (fs.existsSync(DATA_FILE)) {
            records = JSON.parse(fs.readFileSync(DATA_FILE));
        }

        const index =
            records.findIndex(r => r.date === record.date);

        if (index !== -1) {
            records[index] = record;
        } else {
            records.push(record);
        }

        fs.writeFileSync(
            DATA_FILE,
            JSON.stringify(records, null, 2)
        );

        backupDataFile();

        res.json({
            success: true
        });

    } catch (err) {

        console.error(err);

        res.status(500).json({
            success: false,
            error: err.message
        });

    }

});
// ===================== SALVATAGGIO MULTIPLO =====================
app.post('/save-bulk', async (req, res) => {

    // Validazione richiesta
    if (
        !req.body ||
        !Array.isArray(req.body.records) ||
        req.body.records.length > 366
    ) {
        return res.status(400).json({
            success: false,
            error: 'Richiesta non valida o limite di 366 giornate superato'
        });
    }
	
    const records = req.body.records;

    if (!Array.isArray(records) || records.length === 0) {
        return res.status(400).json({
            success: false,
            error: 'Nessuna giornata da inserire'
        });
    }
    
	    const sediValide = new Set([
        'Assenza',
        'In Sede',
        'Fuori Sede',
        'Smart Working'
    ]);

    const dateRicevute = new Set();

    for (const record of records) {

        if (
            !record ||
            typeof record !== 'object' ||
            Array.isArray(record)
        ) {
            return res.status(400).json({
                success: false,
                error: 'Record non valido'
            });
        }

        const { date, entrata, uscita, sede, note } = record;

        // Controllo formato data
        if (
            typeof date !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}$/.test(date)
        ) {
            return res.status(400).json({
                success: false,
                error: `Data non valida: ${date}`
            });
        }

        // Verifica che la data esista realmente
        const dataObj = new Date(`${date}T12:00:00`);

        if (
            Number.isNaN(dataObj.getTime()) ||
            [
                dataObj.getFullYear(),
                String(dataObj.getMonth() + 1).padStart(2, '0'),
                String(dataObj.getDate()).padStart(2, '0')
            ].join('-') !== date
        ) {
            return res.status(400).json({
                success: false,
                error: `Data inesistente: ${date}`
            });
        }

        if (dateRicevute.has(date)) {
            return res.status(400).json({
                success: false,
                error: `Data duplicata nella richiesta: ${date}`
            });
        }

        dateRicevute.add(date);

        if (!sediValide.has(sede)) {
            return res.status(400).json({
                success: false,
                error: `Sede non valida per ${date}`
            });
        }

        if (sede === 'Assenza') {

            if (entrata !== '***' || uscita !== '***') {
                return res.status(400).json({
                    success: false,
                    error: `Orari non validi per assenza del ${date}`
                });
            }

        } else {

            const formatoOra = /^([01]\d|2[0-3]):[0-5]\d$/;

            if (
                typeof entrata !== 'string' ||
                typeof uscita !== 'string' ||
                !formatoOra.test(entrata) ||
                !formatoOra.test(uscita)
            ) {
                return res.status(400).json({
                    success: false,
                    error: `Orari non validi per ${date}`
                });
            }
        }

        if (typeof note !== 'string' || note.length > 2000) {
            return res.status(400).json({
                success: false,
                error: `Note non valide per ${date}`
            });
        }
    }
	
    if (STORAGE_MODE !== 'postgres') {
        return res.status(400).json({
            success: false,
            error: 'Inserimento multiplo disponibile solo con PostgreSQL'
        });
    }

    let client;

    try {

        // Backup obbligatorio prima delle modifiche
        await backupPostgresToJson(true);

        client = await pool.connect();

        await client.query('BEGIN');

        let inserted = 0;
        let skipped = 0;

        for (const record of records) {

            const result = await client.query(`
                INSERT INTO workhours
                (
                    work_date,
                    entrata,
                    uscita,
                    sede,
                    note
                )
                VALUES ($1,$2,$3,$4,$5)

                ON CONFLICT (work_date)
                DO NOTHING
            `,
            [
                record.date,
                record.entrata,
                record.uscita,
                record.sede,
                record.note
            ]);

            if (result.rowCount === 1) {
                inserted++;
            } else {
                skipped++;
            }
        }

        await client.query('COMMIT');

        return res.json({
            success: true,
            inserted,
            skipped
        });

    } catch (err) {

        if (client) {
            await client.query('ROLLBACK');
        }

        console.error('Errore salvataggio multiplo:', err);

        return res.status(500).json({
            success: false,
            error: 'Errore durante il salvataggio multiplo'
        });

    } finally {

        if (client) {
            client.release();
        }

    }

});
// ===================== MOSTRA RECORD =====================
app.get('/records', async (req, res) => {

    try {

        if (STORAGE_MODE === 'postgres') {

            const result = await pool.query(`
                SELECT
                    TO_CHAR(work_date, 'YYYY-MM-DD') AS date,
                    entrata,
                    uscita,
                    sede,
                    COALESCE(note, '') AS note
                FROM workhours
                ORDER BY work_date
            `);

            return res.json(result.rows);

        }

        if (fs.existsSync(DATA_FILE)) {

            return res.send(fs.readFileSync(DATA_FILE));

        }

        res.send([]);

    } catch (err) {

        console.error('Errore lettura records:', err);

        res.status(500).json({
            success: false,
            error: err.message
        });

    }

});

// ===================== CANCELLA TUTTI I RECORD =====================
app.post('/clear', async (req, res) => {

    try {

        if (STORAGE_MODE === 'postgres') {

            await backupPostgresToJson();

            await pool.query(`
                TRUNCATE TABLE workhours
                RESTART IDENTITY
            `);

            return res.json({
                success: true
            });

        }

        backupDataFile();

        fs.writeFile(
            DATA_FILE,
            JSON.stringify([], null, 2),
            (err) => {

                if (err) {

                    return res.status(500).json({
                        success: false,
                        message: 'Errore nella cancellazione'
                    });

                }

                res.json({
                    success: true
                });

            }
        );

    } catch (err) {

        console.error(err);

        res.status(500).json({
            success: false,
            error: err.message
        });

    }

});

// ===================== CANCELLA RECORD =====================
app.delete('/delete/:date', async (req, res) => {

    try {

        const targetDate = req.params.date;

        // ======= MODALITÀ POSTGRESQL =======
        if (STORAGE_MODE === 'postgres') {
			
			await backupPostgresToJson();

            const result = await pool.query(`
                DELETE FROM workhours
                WHERE work_date = $1
            `, [targetDate]);

            if (result.rowCount === 0) {

                return res.status(404).json({
                    success: false,
                    message: 'Record non trovato'
                });

            }

            return res.json({
                success: true
            });

        }

        // ======= MODALITÀ JSON =======

        backupDataFile();

        if (!fs.existsSync(DATA_FILE)) {

            return res.status(404).json({
                success: false,
                message: 'Nessun record trovato'
            });

        }

        let records = JSON.parse(
            fs.readFileSync(DATA_FILE)
        );

        const newRecords =
            records.filter(r => r.date !== targetDate);

        if (newRecords.length === records.length) {

            return res.status(404).json({
                success: false,
                message: 'Record non trovato'
            });

        }

        fs.writeFileSync(
            DATA_FILE,
            JSON.stringify(newRecords, null, 2)
        );

        res.json({
            success: true
        });

    } catch (err) {

        console.error(
            'Errore cancellazione record:',
            err
        );

        res.status(500).json({
            success: false,
            error: err.message
        });

    }

});

// ========================= BACKUP RESTORE ===========================
app.get('/backups', (req, res) => {
    if (!fs.existsSync(BACKUP_DIR)) return res.json([]);

    const files = fs.readdirSync(BACKUP_DIR)
        .filter(f => f.endsWith(".json"))
        .sort();

    res.json(files);
});

app.post('/restore', async (req, res) => {

    try {

        const { filename } = req.body;

        if (!filename) {

            return res.status(400).json({
                success: false,
                message: 'Filename richiesto'
            });

        }

        const source = path.join(
            BACKUP_DIR,
            filename
        );

        if (!fs.existsSync(source)) {

            return res.status(404).json({
                success: false,
                message: 'Backup non trovato'
            });

        }

        // =============================
        // MODALITÀ POSTGRESQL
        // =============================

        if (STORAGE_MODE === 'postgres') {

            const content =
                fs.readFileSync(source, 'utf8');

            const records =
                JSON.parse(content);

            const client =
                await pool.connect();

            try {

                await client.query('BEGIN');

                await client.query(`
                    TRUNCATE TABLE workhours
                    RESTART IDENTITY
                `);

                for (const record of records) {

                    await client.query(`
                        INSERT INTO workhours
                        (
                            work_date,
                            entrata,
                            uscita,
                            sede,
                            note
                        )
                        VALUES ($1,$2,$3,$4,$5)
                    `,
                    [
                        record.date,
                        record.entrata,
                        record.uscita,
                        record.sede,
                        record.note
                    ]);

                }

                await client.query('COMMIT');

            } catch (err) {

                await client.query('ROLLBACK');

                throw err;

            } finally {

                client.release();

            }

            console.log(
                `♻️ Ripristinati ${records.length} record in PostgreSQL da ${filename}`
            );

            return res.json({
                success: true,
                restored: filename,
                records: records.length,
                target: 'postgres'
            });

        }

        // =============================
        // MODALITÀ JSON
        // =============================

        fs.copyFile(source, DATA_FILE, (err) => {

            if (err) {

                return res.status(500).json({
                    success: false,
                    message: 'Errore nel ripristino',
                    error: err
                });

            }

            console.log(
                '♻️ Ripristinato backup:',
                filename
            );

            res.json({
                success: true,
                restored: filename,
                target: 'json'
            });

        });

    } catch (err) {

        console.error(
            'Errore restore:',
            err
        );

        res.status(500).json({
            success: false,
            error: err.message
        });

    }

});

// ========================= GESTIONE ARCHIVI ===========================
app.get('/archives', async (req, res) => {

    try {

        if (STORAGE_MODE === 'postgres') {

            const result = await pool.query(`
                SELECT DISTINCT
                    EXTRACT(YEAR FROM work_date) AS year
                FROM workhours
                ORDER BY year
            `);

            const archives =
                result.rows.map(
                    r => `archivio-${r.year}`
                );

            return res.json(archives);

        }

        if (!fs.existsSync(ARCHIVE_DIR))
            return res.json([]);

        const files =
            fs.readdirSync(ARCHIVE_DIR)
            .filter(f => f.endsWith('.json'))
            .map(f => f.replace('.json', ''));

        res.json(files);

    } catch (err) {

        console.error(
            'Errore caricamento archivi:',
            err
        );

        res.status(500).json({
            success: false,
            error: err.message
        });

    }

});

app.get('/archive/:filename', async (req, res) => {

    try {

        const filename =
            req.params.filename;

        if (STORAGE_MODE === 'postgres') {

            const match =
                filename.match(/\d{4}/);

            if (!match) {

                return res.status(400).json({
                    success: false,
                    message: 'Anno non valido'
                });

            }

            const year = match[0];

            const result = await pool.query(`
                SELECT
                    TO_CHAR(
                        work_date,
                        'YYYY-MM-DD'
                    ) AS date,
                    entrata,
                    uscita,
                    sede,
                    COALESCE(note,'') AS note
                FROM workhours
                WHERE EXTRACT(YEAR FROM work_date) = $1
                ORDER BY work_date
            `, [year]);

            return res.json(
                result.rows
            );

        }

        const archiveFile =
            path.join(
                ARCHIVE_DIR,
                `${filename}.json`
            );

        if (!fs.existsSync(archiveFile)) {

            return res.status(404).json({
                success: false,
                message: 'Archivio non trovato'
            });

        }

        const data =
            fs.readFileSync(
                archiveFile
            );

        res.send(data);

    } catch (err) {

        console.error(
            'Errore lettura archivio:',
            err
        );

        res.status(500).json({
            success: false,
            error: err.message
        });

    }

});

// ===================== DOWNLOAD MANUALE =====================
app.get('/download-manuale', (req, res) => {
    const filePath = path.join(MANUALE_DIR, 'Manuale_Utente_Gestione_Ore_Lavoro_v3.pdf');
    
    if (fs.existsSync(filePath)) {
        res.download(filePath, 'Manual_Utente_v3.pdf');
    } else {
        console.error(`File manuale non trovato in: ${filePath}`);
        res.status(404).send("Errore: Il file del manuale non è disponibile sul server.");
    }
});

app.get('/dbtest', async (req, res) => {

    try {

        const result = await pool.query(
            'SELECT COUNT(*) FROM workhours'
        );

        res.json({
            database: 'ok',
            records: result.rows[0].count
        });

    } catch (err) {

        console.error(err);

        res.status(500).json({
            database: 'ko',
            error: err.message
        });

    }

});

(async () => {

    try {

        await ensureDatabase();

        app.listen(PORT, () => {

            console.log(
                `🚀 Server in esecuzione sulla porta ${PORT}`
            );

        });

    } catch (err) {

        console.error(
            '❌ Errore inizializzazione database:',
            err
        );

        process.exit(1);
    }

})();

