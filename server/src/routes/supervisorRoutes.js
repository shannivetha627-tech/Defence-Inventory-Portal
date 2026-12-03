const express = require("express");
const pool = require("../db");
const requireRole = require("../middleware/roleMiddleware");

const router = express.Router();


// ======================================================
// GET PENDING / ALL REQUESTS FOR SUPERVISOR
// ======================================================
router.get(
    "/pending",
    requireRole("SUPERVISOR"),
    async (req, res) => {
        try {
            const [rows] = await pool.query(`
                SELECT
                    r.id AS request_id,
                    r.requester_id,

                    u.name AS requester_name,
                    u.email AS requester_email,

                    r.status,
                    r.request_reason,
                    r.supporting_document,

                    r.created_at AS requested_at,

                    r.supervisor_id,
                    supervisor.name AS supervisor_name,

                    r.decision_note,

                    rl.id AS request_line_id,
                    rl.item_id,

                    i.code AS item_code,
                    i.name AS item_name,

                    rl.requested_qty,
                    rl.issued_qty

                FROM requests r

                INNER JOIN users u
                    ON r.requester_id = u.id

                INNER JOIN request_lines rl
                    ON r.id = rl.request_id

                INNER JOIN items i
                    ON rl.item_id = i.id

                LEFT JOIN users supervisor
                    ON r.supervisor_id = supervisor.id

                ORDER BY
                    CASE
                        WHEN r.status = 'SUBMITTED' THEN 1
                        WHEN r.status = 'CLARIFICATION' THEN 2
                        WHEN r.status = 'APPROVED' THEN 3
                        WHEN r.status = 'ISSUED' THEN 4
                        WHEN r.status = 'CLOSED' THEN 5
                        WHEN r.status = 'REJECTED' THEN 6
                        ELSE 7
                    END,
                    r.created_at DESC
            `);

            res.json(rows);

        } catch (error) {

            console.error(
                "Supervisor pending requests error:",
                error
            );

            res.status(500).json({
                message: "Failed to fetch supervisor requests"
            });
        }
    }
);


// ======================================================
// APPROVE / REJECT REQUEST
// ======================================================
router.post(
    "/:id/decision",
    requireRole("SUPERVISOR"),
    async (req, res) => {

        try {

            const requestId = Number(req.params.id);

            const {
                decision,
                decision_note
            } = req.body;

            if (
                !["APPROVE", "REJECT"].includes(decision)
            ) {
                return res.status(400).json({
                    message:
                        "Decision must be APPROVE or REJECT"
                });
            }

            if (
                decision === "REJECT" &&
                (!decision_note ||
                    !decision_note.trim())
            ) {
                return res.status(400).json({
                    message:
                        "Rejection reason is required"
                });
            }

            const [requests] = await pool.query(
                `
                SELECT id, status
                FROM requests
                WHERE id = ?
                `,
                [requestId]
            );

            if (requests.length === 0) {
                return res.status(404).json({
                    message: "Request not found"
                });
            }

            if (
                requests[0].status !== "SUBMITTED"
            ) {
                return res.status(409).json({
                    message:
                        "Only submitted requests can be decided"
                });
            }

            const newStatus =
                decision === "APPROVE"
                    ? "APPROVED"
                    : "REJECTED";

            const note =
                decision === "APPROVE"
                    ? (
                        decision_note?.trim() ||
                        "Approved by supervisor"
                    )
                    : decision_note.trim();

            await pool.query(
                `
                UPDATE requests
                SET
                    status = ?,
                    supervisor_id = ?,
                    decision_note = ?
                WHERE id = ?
                `,
                [
                    newStatus,
                    req.user.userId,
                    note,
                    requestId
                ]
            );

            res.json({
                message:
                    decision === "APPROVE"
                        ? "Request approved successfully"
                        : "Request rejected successfully",

                requestId,
                status: newStatus
            });

        } catch (error) {

            console.error(
                "Supervisor decision error:",
                error
            );

            res.status(500).json({
                message:
                    "Failed to process supervisor decision"
            });
        }
    }
);


// ======================================================
// GET COMPLETE REQUESTER HISTORY
// ======================================================
router.get(
    "/requesters/:requesterId/history",
    requireRole("SUPERVISOR"),
    async (req, res) => {

        try {

            const requesterId =
                Number(req.params.requesterId);

            const [requesterRows] = await pool.query(
                `
                SELECT
                    id,
                    name,
                    email
                FROM users
                WHERE id = ?
                  AND role = 'REQUESTER'
                `,
                [requesterId]
            );

            if (requesterRows.length === 0) {
                return res.status(404).json({
                    message:
                        "Requester not found"
                });
            }

            const requester =
                requesterRows[0];

            const [history] = await pool.query(`
                SELECT
                    r.id AS request_id,
                    r.requester_id,

                    u.name AS requester_name,
                    u.email AS requester_email,

                    r.status,
                    r.request_reason,
                    r.supporting_document,

                    r.decision_note,

                    r.supervisor_id,
                    supervisor.name AS supervisor_name,

                    r.created_at AS requested_at,

                    rl.id AS request_line_id,

                    i.code AS item_code,
                    i.name AS item_name,

                    rl.requested_qty,
                    rl.issued_qty,

                    COALESCE(
                        (
                            SELECT SUM(sm.quantity)
                            FROM stock_movements sm
                            WHERE sm.request_line_id = rl.id
                              AND sm.type = 'ISSUE'
                        ),
                        0
                    ) AS total_issued_qty,

                    COALESCE(
                        (
                            SELECT SUM(sm.quantity)
                            FROM stock_movements sm
                            WHERE sm.request_line_id = rl.id
                              AND sm.type = 'RETURN'
                        ),
                        0
                    ) AS total_returned_qty,

                    (
                        SELECT MIN(sm.created_at)
                        FROM stock_movements sm
                        WHERE sm.request_line_id = rl.id
                          AND sm.type = 'ISSUE'
                    ) AS issue_date,

                    (
                        SELECT MAX(sm.created_at)
                        FROM stock_movements sm
                        WHERE sm.request_line_id = rl.id
                          AND sm.type = 'RETURN'
                    ) AS return_date

                FROM requests r

                INNER JOIN users u
                    ON r.requester_id = u.id

                INNER JOIN request_lines rl
                    ON r.id = rl.request_id

                INNER JOIN items i
                    ON rl.item_id = i.id

                LEFT JOIN users supervisor
                    ON r.supervisor_id = supervisor.id

                WHERE r.requester_id = ?

                ORDER BY
                    r.created_at DESC,
                    r.id DESC,
                    rl.id ASC
            `, [requesterId]);

            res.json({
                requester,
                totalRequests:
                    new Set(
                        history.map(
                            row => row.request_id
                        )
                    ).size,
                history
            });

        } catch (error) {

            console.error(
                "Requester history error:",
                error
            );

            res.status(500).json({
                message:
                    "Failed to fetch requester history"
            });
        }
    }
);


module.exports = router;