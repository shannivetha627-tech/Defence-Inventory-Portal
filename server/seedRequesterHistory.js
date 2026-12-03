const pool = require("./src/db");

const requesterIds = [16, 17, 18, 19, 20, 21, 22, 23, 24, 25];

async function seedHistory() {
    const connection = await pool.getConnection();

    try {
        console.log("\n====================================");
        console.log("SEEDING REQUESTER HISTORY");
        console.log("====================================\n");

        // Get supervisor
        const [supervisors] = await connection.query(`
            SELECT id, name
            FROM users
            WHERE role = 'SUPERVISOR'
              AND active = TRUE
            ORDER BY id
            LIMIT 1
        `);

        if (supervisors.length === 0) {
            throw new Error("No active supervisor found.");
        }

        const supervisorId = supervisors[0].id;

        // Get available items
        const [items] = await connection.query(`
            SELECT id, code, name
            FROM items
            ORDER BY id
            LIMIT 10
        `);

        if (items.length === 0) {
            throw new Error("No items found in items table.");
        }

        // Get store
        const [stores] = await connection.query(`
            SELECT id, name
            FROM stores
            ORDER BY id
            LIMIT 1
        `);

        if (stores.length === 0) {
            throw new Error("No store found in stores table.");
        }

        const storeId = stores[0].id;

        for (let index = 0; index < requesterIds.length; index++) {

            const requesterId = requesterIds[index];

            const [users] = await connection.query(`
                SELECT id, name, email
                FROM users
                WHERE id = ?
                  AND role = 'REQUESTER'
            `, [requesterId]);

            if (users.length === 0) {
                console.log(`⚠ Requester ID ${requesterId} not found`);
                continue;
            }

            const requester = users[0];

            // Prevent duplicate seeded history
            const [existing] = await connection.query(`
                SELECT COUNT(*) AS count
                FROM requests
                WHERE requester_id = ?
                  AND request_reason LIKE 'DEMO HISTORY%'
            `, [requesterId]);

            if (Number(existing[0].count) > 0) {
                console.log(
                    `↳ History already exists for ${requester.name}`
                );
                continue;
            }

            console.log(`\nCreating history for ${requester.name}...`);

            // ---------------------------------------------
            // HISTORY 1 — CLOSED
            // Full lifecycle:
            // Requested → Approved → Issued → Returned → Closed
            // ---------------------------------------------

            const item1 = items[index % items.length];

            const [closedRequest] = await connection.query(`
                INSERT INTO requests
                (
                    requester_id,
                    request_reason,
                    supporting_document,
                    status,
                    supervisor_id,
                    decision_note,
                    created_at
                )
                VALUES
                (
                    ?, ?, NULL, 'CLOSED', ?, ?,
                    DATE_SUB(NOW(), INTERVAL ? DAY)
                )
            `, [
                requesterId,
                `DEMO HISTORY - Previous ${item1.name} request`,
                supervisorId,
                "Approved. Item was issued and later returned successfully.",
                30 + index
            ]);

            const closedRequestId = closedRequest.insertId;

            const [closedLine] = await connection.query(`
                INSERT INTO request_lines
                (
                    request_id,
                    item_id,
                    requested_qty,
                    issued_qty
                )
                VALUES (?, ?, ?, ?)
            `, [
                closedRequestId,
                item1.id,
                2,
                2
            ]);

            const closedLineId = closedLine.insertId;

            // ISSUE
            await connection.query(`
                INSERT INTO stock_movements
                (
                    store_id,
                    item_id,
                    request_line_id,
                    type,
                    quantity,
                    actor_id,
                    created_at
                )
                VALUES
                (
                    ?, ?, ?, 'ISSUE', 2, ?,
                    DATE_SUB(NOW(), INTERVAL ? DAY)
                )
            `, [
                storeId,
                item1.id,
                closedLineId,
                supervisorId,
                29 + index
            ]);

            // RETURN
            await connection.query(`
                INSERT INTO stock_movements
                (
                    store_id,
                    item_id,
                    request_line_id,
                    type,
                    quantity,
                    actor_id,
                    created_at
                )
                VALUES
                (
                    ?, ?, ?, 'RETURN', 2, ?,
                    DATE_SUB(NOW(), INTERVAL ? DAY)
                )
            `, [
                storeId,
                item1.id,
                closedLineId,
                supervisorId,
                20 + index
            ]);

            console.log(
                `  ✓ CLOSED → ${item1.name}`
            );

            // ---------------------------------------------
            // HISTORY 2 — APPROVED
            // ---------------------------------------------

            const item2 = items[(index + 1) % items.length];

            const [approvedRequest] = await connection.query(`
                INSERT INTO requests
                (
                    requester_id,
                    request_reason,
                    supporting_document,
                    status,
                    supervisor_id,
                    decision_note,
                    created_at
                )
                VALUES
                (
                    ?, ?, NULL, 'APPROVED', ?, ?,
                    DATE_SUB(NOW(), INTERVAL ? DAY)
                )
            `, [
                requesterId,
                `DEMO HISTORY - Previous ${item2.name} request`,
                supervisorId,
                "Approved by supervisor. Waiting for store issue.",
                15 + index
            ]);

            const approvedRequestId = approvedRequest.insertId;

            await connection.query(`
                INSERT INTO request_lines
                (
                    request_id,
                    item_id,
                    requested_qty,
                    issued_qty
                )
                VALUES (?, ?, ?, 0)
            `, [
                approvedRequestId,
                item2.id,
                3
            ]);

            console.log(
                `  ✓ APPROVED → ${item2.name}`
            );

            // ---------------------------------------------
            // HISTORY 3 — REJECTED
            // ---------------------------------------------

            const item3 = items[(index + 2) % items.length];

            const [rejectedRequest] = await connection.query(`
                INSERT INTO requests
                (
                    requester_id,
                    request_reason,
                    supporting_document,
                    status,
                    supervisor_id,
                    decision_note,
                    created_at
                )
                VALUES
                (
                    ?, ?, NULL, 'REJECTED', ?, ?,
                    DATE_SUB(NOW(), INTERVAL ? DAY)
                )
            `, [
                requesterId,
                `DEMO HISTORY - Previous ${item3.name} request`,
                supervisorId,
                "Rejected by supervisor. Requested quantity was not justified.",
                8 + index
            ]);

            const rejectedRequestId = rejectedRequest.insertId;

            await connection.query(`
                INSERT INTO request_lines
                (
                    request_id,
                    item_id,
                    requested_qty,
                    issued_qty
                )
                VALUES (?, ?, ?, 0)
            `, [
                rejectedRequestId,
                item3.id,
                5
            ]);

            console.log(
                `  ✓ REJECTED → ${item3.name}`
            );

            // ---------------------------------------------
            // HISTORY 4 — SUBMITTED
            // ---------------------------------------------

            const item4 = items[(index + 3) % items.length];

            const [submittedRequest] = await connection.query(`
                INSERT INTO requests
                (
                    requester_id,
                    request_reason,
                    supporting_document,
                    status,
                    created_at
                )
                VALUES
                (
                    ?, ?, 'demo-history-document.pdf',
                    'SUBMITTED',
                    DATE_SUB(NOW(), INTERVAL ? DAY)
                )
            `, [
                requesterId,
                `DEMO HISTORY - Previous ${item4.name} request`,
                3 + index
            ]);

            const submittedRequestId = submittedRequest.insertId;

            await connection.query(`
                INSERT INTO request_lines
                (
                    request_id,
                    item_id,
                    requested_qty,
                    issued_qty
                )
                VALUES (?, ?, ?, 0)
            `, [
                submittedRequestId,
                item4.id,
                1
            ]);

            console.log(
                `  ✓ SUBMITTED → ${item4.name}`
            );
        }

        console.log("\n====================================");
        console.log("REQUESTER HISTORY CREATED");
        console.log("====================================");

        console.log("\n10 requester accounts:");
        console.log("16 Arun Kumar");
        console.log("17 Ravi Shankar");
        console.log("18 Karthik Raj");
        console.log("19 Suresh Kumar");
        console.log("20 Praveen Kumar");
        console.log("21 Ajay Kumar");
        console.log("22 Vignesh Raj");
        console.log("23 Hari Prasad");
        console.log("24 Sanjay Kumar");
        console.log("25 Dinesh Kumar");

        console.log("\nEach requester now has:");
        console.log("✓ CLOSED history");
        console.log("✓ APPROVED history");
        console.log("✓ REJECTED history");
        console.log("✓ SUBMITTED history");

        console.log("\nFull lifecycle example:");
        console.log("REQUEST → APPROVAL → ISSUE → RETURN → CLOSED");

    } catch (error) {

        console.error("\n❌ HISTORY SEED ERROR:");
        console.error(error);

    } finally {

        connection.release();
        await pool.end();

    }
}

seedHistory();