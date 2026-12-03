const express = require("express");
const pool = require("../db");
const requireRole = require("../middleware/roleMiddleware");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const router = express.Router();


// =========================================================
// UPLOAD CONFIGURATION
// =========================================================

const uploadDir = path.join(
    __dirname,
    "../../uploads"
);

if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, {
        recursive: true
    });
}


const storage = multer.diskStorage({

    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },

    filename: (req, file, cb) => {

        const extension =
            path.extname(file.originalname);

        const filename =
            `${Date.now()}-${Math.round(
                Math.random() * 1e9
            )}${extension}`;

        cb(null, filename);
    }

});


const upload = multer({

    storage,

    limits: {
        fileSize: 5 * 1024 * 1024
    }

});



// =========================================================
// CREATE REQUEST
// =========================================================
//
// REQUESTER
//      ↓
// DRAFT
//
// Supports multipart/form-data from App.jsx
//
// =========================================================

router.post(
    "/",
    requireRole("REQUESTER"),
    upload.single("supporting_document"),
    async (req, res) => {

        const connection =
            await pool.getConnection();

        try {

            let items = req.body.items;

            const request_reason =
                req.body.request_reason || "";


            // -------------------------------------------------
            // Parse items JSON
            // -------------------------------------------------

            if (typeof items === "string") {

                try {

                    items =
                        JSON.parse(items);

                } catch (error) {

                    return res.status(400).json({
                        message:
                            "Invalid items data"
                    });

                }

            }


            // -------------------------------------------------
            // Validate items
            // -------------------------------------------------

            if (
                !Array.isArray(items) ||
                items.length === 0
            ) {

                return res.status(400).json({
                    message:
                        "At least one item is required"
                });

            }


            // -------------------------------------------------
            // Validate every item
            // -------------------------------------------------

            for (const item of items) {

                if (
                    !item.item_id ||
                    !Number.isInteger(
                        Number(item.requested_qty)
                    ) ||
                    Number(item.requested_qty) <= 0
                ) {

                    return res.status(400).json({
                        message:
                            "Each item must have a valid quantity"
                    });

                }

            }


            // -------------------------------------------------
            // Validate reason
            // -------------------------------------------------

            if (
                !request_reason.trim()
            ) {

                return res.status(400).json({
                    message:
                        "Request reason is required"
                });

            }


            await connection.beginTransaction();


            // -------------------------------------------------
            // Supporting document
            // -------------------------------------------------

            let supportingDocumentPath =
                null;

            let supportingDocumentOriginalName =
                null;


            if (req.file) {

                supportingDocumentPath =
                    `/uploads/${req.file.filename}`;

                supportingDocumentOriginalName =
                    req.file.originalname;

            }


            // -------------------------------------------------
            // CREATE REQUEST
            // -------------------------------------------------

            const [requestResult] =
                await connection.query(
                    `INSERT INTO requests
                    (
                        requester_id,
                        request_reason,
                        supporting_document,
                        proof_original_name,
                        status
                    )
                    VALUES (?, ?, ?, ?, 'DRAFT')`,
                    [
                        req.user.userId,
                        request_reason.trim(),
                        supportingDocumentPath,
                        supportingDocumentOriginalName
                    ]
                );


            const requestId =
                requestResult.insertId;


            // -------------------------------------------------
            // CREATE REQUEST LINES
            // -------------------------------------------------

            for (const item of items) {

                await connection.query(
                    `INSERT INTO request_lines
                    (
                        request_id,
                        item_id,
                        requested_qty,
                        issued_qty
                    )
                    VALUES (?, ?, ?, 0)`,
                    [
                        requestId,
                        Number(item.item_id),
                        Number(item.requested_qty)
                    ]
                );

            }


            await connection.commit();


            return res.status(201).json({

                message:
                    "Request created successfully",

                requestId:
                    Number(requestId),

                status:
                    "DRAFT"

            });


        } catch (error) {

            await connection.rollback();

            console.error(
                "Create request error:",
                error
            );

            return res.status(500).json({
                message:
                    "Failed to create request"
            });

        } finally {

            connection.release();

        }

    }
);



// =========================================================
// GET REQUESTS
// =========================================================
//
// REQUESTER
//      → own requests
//
// SUPERVISOR
//      → all requests
//
// STOREKEEPER
//      → all requests
//
// ADMIN
//      → all requests
//
// =========================================================

router.get(
    "/",
    requireRole(
        "REQUESTER",
        "SUPERVISOR",
        "STOREKEEPER",
        "ADMIN"
    ),
    async (req, res) => {

        try {

            let query = `
                SELECT
                    r.id,
                    r.requester_id,

                    r.status,

                    r.decision_note,
                    r.supervisor_id,

                    r.request_reason,
                    r.purpose,
                    r.expected_return_date,
                    r.justification,

                    r.supporting_document,
                    r.proof_document,
                    r.proof_original_name,

                    r.priority,
                    r.clarification_note,

                    r.created_at,

                    rl.id AS line_id,
                    rl.item_id,

                    i.code AS item_code,
                    i.name AS item_name,
                    i.category,
                    i.unit,

                    rl.requested_qty,
                    rl.issued_qty,

                    requester.name AS requester_name,
                    requester.email AS requester_email,

                    supervisor.name AS supervisor_name,
                    supervisor.email AS supervisor_email

                FROM requests r

                INNER JOIN request_lines rl
                    ON r.id = rl.request_id

                INNER JOIN items i
                    ON rl.item_id = i.id

                LEFT JOIN users requester
                    ON r.requester_id = requester.id

                LEFT JOIN users supervisor
                    ON r.supervisor_id = supervisor.id
            `;


            const params = [];


            // -------------------------------------------------
            // REQUESTER → own requests only
            // -------------------------------------------------

            if (
                req.user.role === "REQUESTER"
            ) {

                query += `
                    WHERE r.requester_id = ?
                `;

                params.push(
                    req.user.userId
                );

            }


            query += `
                ORDER BY
                    r.id DESC,
                    rl.id ASC
            `;


            const [rows] =
                await pool.query(
                    query,
                    params
                );


            const formattedRows =
                rows.map(row => ({

                    ...row,

                    id:
                        Number(row.id),

                    requester_id:
                        Number(row.requester_id),

                    supervisor_id:
                        row.supervisor_id
                            ? Number(
                                row.supervisor_id
                            )
                            : null,

                    line_id:
                        Number(row.line_id),

                    item_id:
                        Number(row.item_id),

                    requested_qty:
                        Number(
                            row.requested_qty
                        ),

                    issued_qty:
                        Number(
                            row.issued_qty || 0
                        ),

                    requester_name:
                        row.requester_name ||
                        "Unknown Requester",

                    requester_email:
                        row.requester_email ||
                        "-",

                    supervisor_name:
                        row.supervisor_name ||
                        "-",

                    supervisor_email:
                        row.supervisor_email ||
                        "-",

                    request_reason:
                        row.request_reason ||
                        "",

                    purpose:
                        row.purpose ||
                        "",

                    justification:
                        row.justification ||
                        "",

                    priority:
                        row.priority ||
                        "MEDIUM",

                    decision_note:
                        row.decision_note ||
                        "",

                    clarification_note:
                        row.clarification_note ||
                        ""

                }));


            return res.json(
                formattedRows
            );


        } catch (error) {

            console.error(
                "Fetch requests error:",
                error
            );

            return res.status(500).json({
                message:
                    "Failed to fetch requests"
            });

        }

    }
);



// =========================================================
// SUBMIT REQUEST
// =========================================================
//
// DRAFT
//   ↓
// SUBMITTED
//
// =========================================================

router.post(
    "/:id/submit",
    requireRole("REQUESTER"),
    async (req, res) => {

        try {

            const { id } =
                req.params;


            const [requests] =
                await pool.query(
                    `SELECT
                        id,
                        status
                     FROM requests
                     WHERE id = ?
                     AND requester_id = ?`,
                    [
                        id,
                        req.user.userId
                    ]
                );


            if (
                requests.length === 0
            ) {

                return res.status(404).json({
                    message:
                        "Request not found"
                });

            }


            if (
                requests[0].status !== "DRAFT"
            ) {

                return res.status(409).json({
                    message:
                        "Only draft requests can be submitted"
                });

            }


            const [lines] =
                await pool.query(
                    `SELECT id
                     FROM request_lines
                     WHERE request_id = ?`,
                    [id]
                );


            if (
                lines.length === 0
            ) {

                return res.status(400).json({
                    message:
                        "Cannot submit an empty request"
                });

            }


            await pool.query(
                `UPDATE requests
                 SET status = 'SUBMITTED'
                 WHERE id = ?`,
                [id]
            );


            return res.json({

                message:
                    "Request submitted successfully",

                requestId:
                    Number(id),

                status:
                    "SUBMITTED"

            });


        } catch (error) {

            console.error(
                "Submit request error:",
                error
            );

            return res.status(500).json({
                message:
                    "Failed to submit request"
            });

        }

    }
);



// =========================================================
// APPROVE REQUEST
// =========================================================
//
// SUPERVISOR + ADMIN
//
// SUBMITTED
//     ↓
// APPROVED
//
// =========================================================

router.post(
    "/:id/approve",
    requireRole(
        "SUPERVISOR",
        "ADMIN"
    ),
    async (req, res) => {

        try {

            const { id } =
                req.params;


            const decisionNote =
                req.body?.decision_note ||
                "Approved";


            const [requests] =
                await pool.query(
                    `SELECT
                        id,
                        status
                     FROM requests
                     WHERE id = ?`,
                    [id]
                );


            if (
                requests.length === 0
            ) {

                return res.status(404).json({
                    message:
                        "Request not found"
                });

            }


            if (
                requests[0].status !== "SUBMITTED"
            ) {

                return res.status(409).json({
                    message:
                        `Only SUBMITTED requests can be approved. Current status: ${requests[0].status}`
                });

            }


            await pool.query(
                `UPDATE requests
                 SET
                    status = 'APPROVED',
                    supervisor_id = ?,
                    decision_note = ?
                 WHERE id = ?`,
                [
                    req.user.userId,
                    decisionNote,
                    id
                ]
            );


            return res.json({

                message:
                    "Request approved successfully",

                requestId:
                    Number(id),

                status:
                    "APPROVED"

            });


        } catch (error) {

            console.error(
                "Approve request error:",
                error
            );

            return res.status(500).json({
                message:
                    "Failed to approve request"
            });

        }

    }
);



// =========================================================
// REJECT REQUEST
// =========================================================
//
// SUPERVISOR + ADMIN
//
// SUBMITTED
//     ↓
// REJECTED
//
// =========================================================

router.post(
    "/:id/reject",
    requireRole(
        "SUPERVISOR",
        "ADMIN"
    ),
    async (req, res) => {

        try {

            const { id } =
                req.params;


            const decisionNote =
                req.body?.decision_note;


            if (
                !decisionNote ||
                !decisionNote.trim()
            ) {

                return res.status(400).json({
                    message:
                        "Rejection reason is required"
                });

            }


            const [requests] =
                await pool.query(
                    `SELECT
                        id,
                        status
                     FROM requests
                     WHERE id = ?`,
                    [id]
                );


            if (
                requests.length === 0
            ) {

                return res.status(404).json({
                    message:
                        "Request not found"
                });

            }


            if (
                requests[0].status !== "SUBMITTED"
            ) {

                return res.status(409).json({
                    message:
                        `Only SUBMITTED requests can be rejected. Current status: ${requests[0].status}`
                });

            }


            await pool.query(
                `UPDATE requests
                 SET
                    status = 'REJECTED',
                    supervisor_id = ?,
                    decision_note = ?
                 WHERE id = ?`,
                [
                    req.user.userId,
                    decisionNote.trim(),
                    id
                ]
            );


            return res.json({

                message:
                    "Request rejected successfully",

                requestId:
                    Number(id),

                status:
                    "REJECTED"

            });


        } catch (error) {

            console.error(
                "Reject request error:",
                error
            );

            return res.status(500).json({
                message:
                    "Failed to reject request"
            });

        }

    }
);



// =========================================================
// GET SINGLE REQUEST
// =========================================================

router.get(
    "/:id",
    requireRole(
        "REQUESTER",
        "SUPERVISOR",
        "STOREKEEPER",
        "ADMIN"
    ),
    async (req, res) => {

        try {

            const { id } =
                req.params;


            let query = `
                SELECT
                    r.id,
                    r.requester_id,
                    r.status,

                    r.decision_note,
                    r.supervisor_id,

                    r.request_reason,
                    r.purpose,
                    r.expected_return_date,
                    r.justification,

                    r.supporting_document,
                    r.proof_document,
                    r.proof_original_name,

                    r.priority,
                    r.clarification_note,

                    r.created_at,

                    requester.name AS requester_name,
                    requester.email AS requester_email,

                    supervisor.name AS supervisor_name,
                    supervisor.email AS supervisor_email

                FROM requests r

                LEFT JOIN users requester
                    ON r.requester_id = requester.id

                LEFT JOIN users supervisor
                    ON r.supervisor_id = supervisor.id

                WHERE r.id = ?
            `;


            const params = [
                id
            ];


            if (
                req.user.role === "REQUESTER"
            ) {

                query += `
                    AND r.requester_id = ?
                `;

                params.push(
                    req.user.userId
                );

            }


            const [requestRows] =
                await pool.query(
                    query,
                    params
                );


            if (
                requestRows.length === 0
            ) {

                return res.status(404).json({
                    message:
                        "Request not found"
                });

            }


            const [lines] =
                await pool.query(
                    `SELECT
                        rl.id AS line_id,
                        rl.item_id,

                        i.code AS item_code,
                        i.name AS item_name,
                        i.category,
                        i.unit,

                        rl.requested_qty,
                        rl.issued_qty

                     FROM request_lines rl

                     INNER JOIN items i
                        ON rl.item_id = i.id

                     WHERE rl.request_id = ?

                     ORDER BY rl.id ASC`,
                    [id]
                );


            const request =
                requestRows[0];


            return res.json({

                ...request,

                id:
                    Number(request.id),

                requester_id:
                    Number(
                        request.requester_id
                    ),

                supervisor_id:
                    request.supervisor_id
                        ? Number(
                            request.supervisor_id
                        )
                        : null,

                requester_name:
                    request.requester_name ||
                    "Unknown Requester",

                requester_email:
                    request.requester_email ||
                    "-",

                supervisor_name:
                    request.supervisor_name ||
                    "-",

                supervisor_email:
                    request.supervisor_email ||
                    "-",

                lines:
                    lines.map(line => ({

                        ...line,

                        line_id:
                            Number(
                                line.line_id
                            ),

                        item_id:
                            Number(
                                line.item_id
                            ),

                        requested_qty:
                            Number(
                                line.requested_qty
                            ),

                        issued_qty:
                            Number(
                                line.issued_qty ||
                                0
                            )

                    }))

            });


        } catch (error) {

            console.error(
                "Fetch request details error:",
                error
            );

            return res.status(500).json({
                message:
                    "Failed to fetch request details"
            });

        }

    }
);


module.exports = router;