const pool = require("./src/db");

async function checkUsers() {
    try {
        const [rows] = await pool.query(
            "SELECT id, name, email, role, active FROM users ORDER BY id"
        );

        console.table(rows);

    } catch (error) {
        console.error("ERROR:", error.message);

    } finally {
        await pool.end();
    }
}

checkUsers();