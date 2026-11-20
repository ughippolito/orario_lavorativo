require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const pool = new Pool({
    host: process.env.PGHOST || '127.0.0.1',
    port: process.env.PGPORT || 5432,
    database: process.env.PGDATABASE || 'postgres',
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD
});

const DATA_FILE =
    process.argv[2] ||
    path.join(
        __dirname,
        '..',
        '..',
        'data',
        'workhours.json'
    );

console.log(`📄 File utilizzato: ${DATA_FILE}`);

async function importData() {

    try {
		
		console.log(`📄 File utilizzato: ${DATA_FILE}`);

        const content = fs.readFileSync(DATA_FILE, 'utf8');
        const records = JSON.parse(content);

        console.log(`📄 Record trovati: ${records.length}`);

        let inserted = 0;
        let updated = 0;

        for (const record of records) {

            const result = await pool.query(`
                INSERT INTO workhours (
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
                RETURNING xmax = 0 AS inserted
            `,
            [
                record.date,
                record.entrata,
                record.uscita,
                record.sede,
                record.note
            ]);

            if (result.rows[0].inserted) {
                inserted++;
            } else {
                updated++;
            }
        }

        console.log(`✅ Inseriti: ${inserted}`);
        console.log(`🔄 Aggiornati: ${updated}`);

    } catch (err) {

        console.error('❌ Errore importazione:', err);

    } finally {

        await pool.end();

    }
}

importData();
