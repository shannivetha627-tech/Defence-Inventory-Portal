const express = require("express");
const pool = require("../db");
const requireRole = require("../middleware/roleMiddleware");

const router = express.Router();


// =========================================================
// RECEIVE STOCK
// =========================================================
// ADMIN / STOREKEEPER
//
// Receives stock into a store.
// Creates/updates stock balance.
// Creates RECEIPT movement.
// =========================================================

router.post(
    "/receipts",
    requireRole("ADMIN", "STOREKEEPER"),
    async (req, res) => {

        const connection = await pool.getConnection();

        try {

            const {
                store_id,
                item_id,
                quantity
            } = req.body;


            // -----------------------------------------------------
            // Validate required fields
            // -----------------------------------------------------

            if (
                !store_id ||
                !item_id ||
                quantity === undefined
            ) {

                return res.status(400).json({
                    message:
                        "Store, item and quantity are required"
                });

            }


            // -----------------------------------------------------
            // Validate quantity
            // -----------------------------------------------------

            if (
                !Number.isInteger(Number(quantity)) ||
                Number(quantity) <= 0
            ) {

                return res.status(400).json({
                    message:
                        "Quantity must be greater than 0"
                });

            }


            await connection.beginTransaction();


            // -----------------------------------------------------
            // Check existing stock balance
            // -----------------------------------------------------

            const [stockRows] =
                await connection.query(
                    `SELECT
                        id,
                        quantity
                     FROM stock_balances
                     WHERE store_id = ?
                     AND item_id = ?
                     FOR UPDATE`,
                    [
                        store_id,
                        item_id
                    ]
                );


            // -----------------------------------------------------
            // Create or update stock
            // -----------------------------------------------------

            if (stockRows.length === 0) {

                await connection.query(
                    `INSERT INTO stock_balances
                     (
                        store_id,
                        item_id,
                        quantity
                     )
                     VALUES (?, ?, ?)`,
                    [
                        store_id,
                        item_id,
                        Number(quantity)
                    ]
                );

            } else {

                await connection.query(
                    `UPDATE stock_balances
                     SET quantity = quantity + ?
                     WHERE id = ?`,
                    [
                        Number(quantity),
                        stockRows[0].id
                    ]
                );

            }


            // -----------------------------------------------------
            // Create RECEIPT movement
            // -----------------------------------------------------

            await connection.query(
                `INSERT INTO stock_movements
                 (
                    store_id,
                    item_id,
                    type,
                    quantity,
                    actor_id
                 )
                 VALUES (?, ?, 'RECEIPT', ?, ?)`,
                [
                    store_id,
                    item_id,
                    Number(quantity),
                    req.user.userId
                ]
            );


            await connection.commit();


            res.status(201).json({

                message:
                    "Stock received successfully",

                quantity:
                    Number(quantity)

            });


        } catch (error) {

            await connection.rollback();

            console.error(
                "Stock receipt error:",
                error
            );

            res.status(500).json({
                message:
                    "Failed to receive stock"
            });

        } finally {

            connection.release();

        }

    }
);


// =========================================================
// GET STOCK MOVEMENT HISTORY
// =========================================================
//
// ADMIN
// STOREKEEPER
// SUPERVISOR
//
// IMPORTANT:
//
// RECEIPT
//   actor = person who received stock
//
// ISSUE
//   requester = original requester
//   actor     = Admin / Storekeeper who issued
//
// RETURN
//   requester  = original requester
//   returnedBy = actual person who returned
//   actor      = Admin / Storekeeper who processed return
//
// =========================================================

router.get(
    "/movements",
    requireRole(
        "ADMIN",
        "STOREKEEPER",
        "SUPERVISOR"
    ),
    async (req, res) => {

        try {

            const [rows] =
                await pool.query(`

                    SELECT

                        -- =================================================
                        -- MOVEMENT
                        -- =================================================

                        sm.id,
                        sm.type,
                        sm.quantity,
                        sm.created_at,


                        -- =================================================
                        -- STORE
                        -- =================================================

                        s.id AS store_id,
                        s.name AS store,


                        -- =================================================
                        -- ITEM
                        -- =================================================

                        i.id AS item_id,
                        i.code AS item_code,
                        i.name AS item_name,
                        i.unit,


                        -- =================================================
                        -- REQUEST
                        -- =================================================

                        r.id AS request_id,
                        r.status AS request_status,
                        r.request_reason,


                        -- =================================================
                        -- ORIGINAL REQUESTER
                        -- =================================================

                        requester.id AS requester_id,
                        requester.name AS requester_name,
                        requester.email AS requester_email,


                        -- =================================================
                        -- ACTUAL RETURNER
                        -- =================================================

                        returner.id AS returned_by_id,
                        returner.name AS returned_by_name,
                        returner.email AS returned_by_email,


                        -- =================================================
                        -- ACTOR
                        -- =================================================
                        -- Admin / Storekeeper who processed movement.
                        -- =================================================

                        actor.id AS actor_id,
                        actor.name AS actor_name,
                        actor.email AS actor_email,
                        actor.role AS actor_role


                    FROM stock_movements sm


                    -- Store
                    JOIN stores s
                        ON sm.store_id = s.id


                    -- Item
                    JOIN items i
                        ON sm.item_id = i.id


                    -- Person who processed movement
                    JOIN users actor
                        ON sm.actor_id = actor.id


                    -- Request line
                    LEFT JOIN request_lines rl
                        ON sm.request_line_id = rl.id


                    -- Request
                    LEFT JOIN requests r
                        ON rl.request_id = r.id


                    -- Original requester
                    LEFT JOIN users requester
                        ON r.requester_id = requester.id


                    -- Actual returner
                    LEFT JOIN users returner
                        ON sm.returned_by_id = returner.id


                    ORDER BY
                        sm.created_at DESC,
                        sm.id DESC

                `);


            // =========================================================
            // FORMAT RESPONSE
            // =========================================================

            const formattedRows =
                rows.map(row => ({

                    ...row,


                    // -------------------------------------------------
                    // IDs
                    // -------------------------------------------------

                    id:
                        Number(row.id),

                    store_id:
                        Number(row.store_id),

                    item_id:
                        Number(row.item_id),

                    quantity:
                        Number(row.quantity),


                    request_id:
                        row.request_id
                            ? Number(row.request_id)
                            : null,


                    requester_id:
                        row.requester_id
                            ? Number(row.requester_id)
                            : null,


                    returned_by_id:
                        row.returned_by_id
                            ? Number(row.returned_by_id)
                            : null,


                    actor_id:
                        row.actor_id
                            ? Number(row.actor_id)
                            : null,


                    // -------------------------------------------------
                    // Request
                    // -------------------------------------------------

                    request_status:
                        row.request_status ||
                        "-",

                    request_reason:
                        row.request_reason ||
                        "-",


                    // -------------------------------------------------
                    // Original requester
                    // -------------------------------------------------

                    requester_name:
                        row.requester_name ||
                        "-",

                    requester_email:
                        row.requester_email ||
                        "-",


                    // -------------------------------------------------
                    // Actual returner
                    // -------------------------------------------------

                    returned_by_name:
                        row.returned_by_name ||
                        "-",

                    returned_by_email:
                        row.returned_by_email ||
                        "-",


                    // -------------------------------------------------
                    // Actor
                    // -------------------------------------------------

                    actor_name:
                        row.actor_name ||
                        "-",

                    actor_email:
                        row.actor_email ||
                        "-",

                    actor_role:
                        row.actor_role ||
                        "-"

                }));


            res.json(formattedRows);


        } catch (error) {

            console.error(
                "Movement history error:",
                error
            );

            res.status(500).json({
                message:
                    "Failed to fetch stock movements"
            });

        }

    }
);


// =========================================================
// GET CURRENT STOCK BALANCES
// =========================================================

router.get(
    "/balances",
    requireRole(
        "ADMIN",
        "STOREKEEPER",
        "SUPERVISOR"
    ),
    async (req, res) => {

        try {

            const [rows] =
                await pool.query(`

                    SELECT

                        sb.id,

                        s.id AS store_id,
                        s.name AS store,

                        i.id AS item_id,
                        i.code AS item_code,
                        i.name AS item_name,
                        i.unit,

                        sb.quantity

                    FROM stock_balances sb

                    JOIN stores s
                        ON sb.store_id = s.id

                    JOIN items i
                        ON sb.item_id = i.id

                    ORDER BY
                        sb.id DESC

                `);


            const formattedRows =
                rows.map(row => ({

                    ...row,

                    id:
                        Number(row.id),

                    store_id:
                        Number(row.store_id),

                    item_id:
                        Number(row.item_id),

                    quantity:
                        Number(row.quantity)

                }));


            res.json(formattedRows);


        } catch (error) {

            console.error(
                "Stock balance error:",
                error
            );

            res.status(500).json({
                message:
                    "Failed to fetch stock balances"
            });

        }

    }
);


// =========================================================
// ISSUE APPROVED REQUEST
// =========================================================
//
// ADMIN
// STOREKEEPER
//
// Both can issue an APPROVED request.
//
// IMPORTANT:
//
// actor_id
//     = Admin / Storekeeper who physically processes issue
//
// request_line_id
//     = Connects ISSUE to original requester
//
// returned_by_id
//     = NULL for ISSUE
//
// =========================================================

router.post(
    "/issue/:requestId",
    requireRole(
        "ADMIN",
        "STOREKEEPER"
    ),
    async (req, res) => {

        const connection =
            await pool.getConnection();

        try {

            const {
                requestId
            } = req.params;

            const {
                store_id
            } = req.body;


            // =====================================================
            // 1. VALIDATE STORE
            // =====================================================

            if (!store_id) {

                return res.status(400).json({
                    message:
                        "Store is required"
                });

            }


            await connection.beginTransaction();


            // =====================================================
            // 2. CHECK REQUEST
            // =====================================================

            const [requestRows] =
                await connection.query(
                    `SELECT
                        id,
                        requester_id,
                        status
                     FROM requests
                     WHERE id = ?
                     FOR UPDATE`,
                    [requestId]
                );


            if (
                requestRows.length === 0
            ) {

                await connection.rollback();

                return res.status(404).json({
                    message:
                        "Request not found"
                });

            }


            const request =
                requestRows[0];


            // =====================================================
            // ONLY APPROVED REQUESTS CAN BE ISSUED
            // =====================================================

            if (
                request.status !== "APPROVED"
            ) {

                await connection.rollback();

                return res.status(409).json({
                    message:
                        "Only approved requests can be issued"
                });

            }


            // =====================================================
            // 3. GET REQUEST LINES
            // =====================================================

            const [lines] =
                await connection.query(
                    `SELECT

                        rl.id AS request_line_id,
                        rl.item_id,
                        rl.requested_qty,
                        rl.issued_qty,

                        i.name AS item_name

                     FROM request_lines rl

                     JOIN items i
                        ON rl.item_id = i.id

                     WHERE rl.request_id = ?`,
                    [requestId]
                );


            if (
                lines.length === 0
            ) {

                await connection.rollback();

                return res.status(400).json({
                    message:
                        "Request has no items"
                });

            }


            // =====================================================
            // 4. CHECK STOCK FOR ALL ITEMS
            // =====================================================

            for (const line of lines) {

                const [stockRows] =
                    await connection.query(
                        `SELECT
                            id,
                            quantity
                         FROM stock_balances
                         WHERE store_id = ?
                         AND item_id = ?
                         FOR UPDATE`,
                        [
                            store_id,
                            line.item_id
                        ]
                    );


                if (
                    stockRows.length === 0
                ) {

                    await connection.rollback();

                    return res.status(409).json({
                        message:
                            `No stock available for ${line.item_name}`
                    });

                }


                const availableStock =
                    Number(
                        stockRows[0].quantity
                    );


                const requestedQuantity =
                    Number(
                        line.requested_qty
                    );


                if (
                    availableStock <
                    requestedQuantity
                ) {

                    await connection.rollback();

                    return res.status(409).json({
                        message:
                            `Insufficient stock for ${line.item_name}. ` +
                            `Available: ${availableStock}, ` +
                            `Requested: ${requestedQuantity}`
                    });

                }

            }


            // =====================================================
            // 5. DEDUCT STOCK + CREATE ISSUE MOVEMENTS
            // =====================================================

            for (const line of lines) {

                const [stockRows] =
                    await connection.query(
                        `SELECT
                            id,
                            quantity
                         FROM stock_balances
                         WHERE store_id = ?
                         AND item_id = ?
                         FOR UPDATE`,
                        [
                            store_id,
                            line.item_id
                        ]
                    );


                const stockId =
                    stockRows[0].id;


                // -------------------------------------------------
                // Deduct stock
                // -------------------------------------------------

                await connection.query(
                    `UPDATE stock_balances
                     SET quantity = quantity - ?
                     WHERE id = ?`,
                    [
                        Number(
                            line.requested_qty
                        ),
                        stockId
                    ]
                );


                // -------------------------------------------------
                // Create ISSUE movement
                // -------------------------------------------------
                //
                // Original requester is obtained later through:
                //
                // stock_movements
                //       ↓
                // request_line_id
                //       ↓
                // request
                //       ↓
                // requester_id
                //
                // returned_by_id remains NULL.
                // -------------------------------------------------

                await connection.query(
                    `INSERT INTO stock_movements
                     (
                        store_id,
                        item_id,
                        request_line_id,
                        type,
                        quantity,
                        actor_id,
                        returned_by_id
                     )
                     VALUES (?, ?, ?, 'ISSUE', ?, ?, NULL)`,
                    [
                        store_id,
                        line.item_id,
                        line.request_line_id,
                        Number(
                            line.requested_qty
                        ),
                        req.user.userId
                    ]
                );


                // -------------------------------------------------
                // Update issued quantity
                // -------------------------------------------------

                await connection.query(
                    `UPDATE request_lines
                     SET issued_qty = ?
                     WHERE id = ?`,
                    [
                        Number(
                            line.requested_qty
                        ),
                        line.request_line_id
                    ]
                );

            }


            // =====================================================
            // 6. MARK REQUEST AS ISSUED
            // =====================================================

            await connection.query(
                `UPDATE requests
                 SET status = 'ISSUED'
                 WHERE id = ?`,
                [requestId]
            );


            // =====================================================
            // 7. COMMIT
            // =====================================================

            await connection.commit();


            // =====================================================
            // 8. RESPONSE
            // =====================================================

            res.json({

                message:
                    "Request issued successfully",

                requestId:
                    Number(requestId),

                requesterId:
                    Number(
                        request.requester_id
                    ),

                processedBy:
                    Number(
                        req.user.userId
                    ),

                status:
                    "ISSUED"

            });


        } catch (error) {

            await connection.rollback();

            console.error(
                "Stock issue error:",
                error
            );

            res.status(500).json({
                message:
                    "Failed to issue request"
            });

        } finally {

            connection.release();

        }

    }
);


// =========================================================
// RETURN ISSUED ITEM
// =========================================================
//
// ADMIN
// STOREKEEPER
//
// IMPORTANT:
//
// requester_id
//      ↓
// Original person who requested the item.
//
// returned_by_id
//      ↓
// Actual person who physically returned the item.
//
// actor_id
//      ↓
// Admin / Storekeeper who processed the return.
//
// =========================================================

router.post(
    "/returns",
    requireRole(
        "ADMIN",
        "STOREKEEPER"
    ),
    async (req, res) => {

        const connection =
            await pool.getConnection();

        try {

            const {
                store_id,
                request_line_id,
                quantity,
                returned_by_id
            } = req.body;


            // =====================================================
            // 1. VALIDATE REQUIRED FIELDS
            // =====================================================

            if (
                !store_id ||
                !request_line_id ||
                quantity === undefined ||
                !returned_by_id
            ) {

                return res.status(400).json({
                    message:
                        "Store, request line, quantity and returned by person are required"
                });

            }


            // =====================================================
            // 2. VALIDATE QUANTITY
            // =====================================================

            if (
                !Number.isInteger(
                    Number(quantity)
                ) ||
                Number(quantity) <= 0
            ) {

                return res.status(400).json({
                    message:
                        "Quantity must be greater than 0"
                });

            }


            // =====================================================
            // 3. VALIDATE RETURNER
            // =====================================================
            //
            // The selected person must be an active user.
            //
            // This person is NOT necessarily the original requester.
            //
            // =====================================================

            const [returnerRows] =
                await connection.query(
                    `SELECT
                        id,
                        name,
                        email,
                        role,
                        active
                     FROM users
                     WHERE id = ?
                     AND active = TRUE`,
                    [
                        returned_by_id
                    ]
                );


            if (
                returnerRows.length === 0
            ) {

                return res.status(404).json({
                    message:
                        "Selected returner was not found or is inactive"
                });

            }


            const returner =
                returnerRows[0];


            // =====================================================
            // 4. START TRANSACTION
            // =====================================================

            await connection.beginTransaction();


            // =====================================================
            // 5. GET REQUEST LINE
            // =====================================================

            const [lineRows] =
                await connection.query(
                    `SELECT

                        rl.id,
                        rl.item_id,
                        rl.issued_qty,

                        r.id AS request_id,
                        r.status,
                        r.requester_id,

                        i.name AS item_name

                     FROM request_lines rl

                     JOIN requests r
                        ON rl.request_id = r.id

                     JOIN items i
                        ON rl.item_id = i.id

                     WHERE rl.id = ?

                     FOR UPDATE`,
                    [
                        request_line_id
                    ]
                );


            if (
                lineRows.length === 0
            ) {

                await connection.rollback();

                return res.status(404).json({
                    message:
                        "Request line not found"
                });

            }


            const line =
                lineRows[0];


            // =====================================================
            // 6. ONLY ISSUED REQUESTS CAN BE RETURNED
            // =====================================================

            if (
                line.status !== "ISSUED"
            ) {

                await connection.rollback();

                return res.status(409).json({
                    message:
                        "Only issued requests can have returns"
                });

            }


            // =====================================================
            // 7. CALCULATE ALREADY RETURNED QUANTITY
            // =====================================================

            const [returnRows] =
                await connection.query(
                    `SELECT
                        COALESCE(
                            SUM(quantity),
                            0
                        ) AS returned_qty

                     FROM stock_movements

                     WHERE request_line_id = ?
                     AND type = 'RETURN'`,
                    [
                        request_line_id
                    ]
                );


            const alreadyReturned =
                Number(
                    returnRows[0].returned_qty
                );


            const issuedQuantity =
                Number(
                    line.issued_qty
                );


            const outstandingQuantity =
                issuedQuantity -
                alreadyReturned;


            // =====================================================
            // 8. VALIDATE RETURN QUANTITY
            // =====================================================

            if (
                outstandingQuantity <= 0
            ) {

                await connection.rollback();

                return res.status(409).json({
                    message:
                        "All issued quantity has already been returned"
                });

            }


            if (
                Number(quantity) >
                outstandingQuantity
            ) {

                await connection.rollback();

                return res.status(409).json({
                    message:
                        `Return quantity exceeds outstanding quantity. ` +
                        `Outstanding: ${outstandingQuantity}`
                });

            }


            // =====================================================
            // 9. LOCK STOCK BALANCE
            // =====================================================

            const [stockRows] =
                await connection.query(
                    `SELECT
                        id,
                        quantity
                     FROM stock_balances
                     WHERE store_id = ?
                     AND item_id = ?
                     FOR UPDATE`,
                    [
                        store_id,
                        line.item_id
                    ]
                );


            if (
                stockRows.length === 0
            ) {

                await connection.rollback();

                return res.status(409).json({
                    message:
                        "Stock balance not found"
                });

            }


            // =====================================================
            // 10. ADD RETURNED STOCK
            // =====================================================

            await connection.query(
                `UPDATE stock_balances
                 SET quantity = quantity + ?
                 WHERE id = ?`,
                [
                    Number(quantity),
                    stockRows[0].id
                ]
            );


            // =====================================================
            // 11. CREATE RETURN MOVEMENT
            // =====================================================
            //
            // actor_id
            //      = Admin / Storekeeper processing the return
            //
            // returned_by_id
            //      = Actual person who physically returned item
            //
            // request_line_id
            //      = Connects return to original requester
            //
            // =====================================================

            await connection.query(
                `INSERT INTO stock_movements
                 (
                    store_id,
                    item_id,
                    request_line_id,
                    type,
                    quantity,
                    actor_id,
                    returned_by_id
                 )
                 VALUES (?, ?, ?, 'RETURN', ?, ?, ?)`,
                [
                    store_id,
                    line.item_id,
                    request_line_id,
                    Number(quantity),
                    req.user.userId,
                    Number(returned_by_id)
                ]
            );


            // =====================================================
            // 12. CALCULATE NEW RETURNED TOTAL
            // =====================================================

            const newReturnedTotal =
                alreadyReturned +
                Number(quantity);


            // =====================================================
            // 13. CLOSE REQUEST IF FULLY RETURNED
            // =====================================================

            if (
                newReturnedTotal >=
                issuedQuantity
            ) {

                await connection.query(
                    `UPDATE requests
                     SET status = 'CLOSED'
                     WHERE id = ?`,
                    [
                        line.request_id
                    ]
                );

            }


            // =====================================================
            // 14. COMMIT
            // =====================================================

            await connection.commit();


            // =====================================================
            // 15. RESPONSE
            // =====================================================

            res.status(201).json({

                message:
                    "Item returned successfully",

                requestLineId:
                    Number(request_line_id),

                requestId:
                    Number(line.request_id),

                itemName:
                    line.item_name,

                quantity:
                    Number(quantity),


                // -------------------------------------------------
                // Original requester
                // -------------------------------------------------

                requester: {

                    id:
                        Number(
                            line.requester_id
                        )

                },


                // -------------------------------------------------
                // Actual returner
                // -------------------------------------------------

                returnedBy: {

                    id:
                        Number(
                            returner.id
                        ),

                    name:
                        returner.name,

                    email:
                        returner.email,

                    role:
                        returner.role

                },


                // -------------------------------------------------
                // Admin / Storekeeper who processed transaction
                // -------------------------------------------------

                processedBy: {

                    id:
                        Number(
                            req.user.userId
                        )

                },


                // -------------------------------------------------
                // Request status
                // -------------------------------------------------

                status:
                    newReturnedTotal >=
                        issuedQuantity
                        ? "CLOSED"
                        : "ISSUED"

            });


        } catch (error) {

            await connection.rollback();

            console.error(
                "Stock return error:",
                error
            );

            res.status(500).json({
                message:
                    "Failed to return item"
            });

        } finally {

            connection.release();

        }

    }
);


module.exports = router;