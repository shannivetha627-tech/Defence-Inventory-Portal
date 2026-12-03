const bcrypt = require("bcryptjs");
const pool = require("./src/db");

const users = [
    { id: 16, name: "Arun Kumar", password: "Arun@123" },
    { id: 17, name: "Ravi Shankar", password: "Ravi@123" },
    { id: 18, name: "Karthik Raj", password: "Karthik@123" },
    { id: 19, name: "Suresh Kumar", password: "Suresh@123" },
    { id: 20, name: "Praveen Kumar", password: "Praveen@123" },
    { id: 21, name: "Ajay Kumar", password: "Ajay@123" },
    { id: 22, name: "Vignesh Raj", password: "Vignesh@123" },
    { id: 23, name: "Hari Prasad", password: "Hari@123" },
    { id: 24, name: "Sanjay Kumar", password: "Sanjay@123" },
    { id: 25, name: "Dinesh Kumar", password: "Dinesh@123" }
];

async function resetPasswords() {
    try {
        console.log("\n====================================");
        console.log("RESETTING REQUESTER PASSWORDS");
        console.log("====================================\n");

        for (const user of users) {
            const hash = await bcrypt.hash(user.password, 10);

            await pool.query(
                `UPDATE users
                 SET password_hash = ?,
                     active = TRUE
                 WHERE id = ?
                   AND role = 'REQUESTER'`,
                [hash, user.id]
            );

            console.log(
                `✓ ${user.name} → password set`
            );
        }

        console.log("\n====================================");
        console.log("PASSWORDS UPDATED SUCCESSFULLY");
        console.log("====================================");

    } catch (error) {
        console.error("\n❌ ERROR:", error.message);
    } finally {
        await pool.end();
    }
}

resetPasswords();