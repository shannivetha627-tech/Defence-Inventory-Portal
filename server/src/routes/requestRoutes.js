const express = require("express");
const path = require("path");
const fs = require("fs");
const multer = require("multer");

const pool = require("../db");
const requireRole = require("../middleware/roleMiddleware");

const router = express.Router();

// ======================================================
// SUPPORTING DOCUMENT UPLOAD CONFIGURATION
// ======================================================

const uploadDir = path.join(__dirname, "../../uploads/requests");

// Create upload directory if it does not exist
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Store uploaded files on the server
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },

  filename: (req, file, cb) => {
    const safeName = path
      .basename(file.originalname)
      .replace(/[^a-zA-Z0-9._-]/g, "_");

    cb(null, `${Date.now()}-${safeName}`);
  },
});

// ======================================================
// ALLOWED FILE TYPES
// ======================================================

const allowedMimeTypes = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/jpeg",
  "image/png",
  "image/webp",
];

// ======================================================
// MULTER CONFIGURATION
// ======================================================

const upload = multer({
  storage,

  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },

  fileFilter: (req, file, cb) => {
    if (allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(
        new Error(
          "Unsupported file type. Please upload PDF, DOC, DOCX, JPG, JPEG, PNG, or WEBP."
        )
      );
    }
  },
});

// ======================================================
// MULTER ERROR HANDLER
// ======================================================

const uploadSupportingDocument = (req, res, next) => {
  upload.single("supporting_document")(req, res, (error) => {
    if (error) {
      console.error("Document upload error:", error);

      return res.status(400).json({
        message:
          error.message || "Supporting document upload failed",
      });
    }

    next();
  });
};

// ======================================================
// CREATE REQUEST
// REQUESTER ONLY
// ======================================================

router.post(
  "/",
  requireRole("REQUESTER"),
  uploadSupportingDocument,
  async (req, res) => {
    const connection = await pool.getConnection();

    let transactionStarted = false;

    // --------------------------------------------------
    // Uploaded file cleanup helper
    // --------------------------------------------------

    const cleanupUploadedFile = () => {
      if (
        req.file &&
        req.file.path &&
        fs.existsSync(req.file.path)
      ) {
        try {
          fs.unlinkSync(req.file.path);
        } catch (cleanupError) {
          console.error(
            "Uploaded file cleanup error:",
            cleanupError
          );
        }
      }
    };

    try {
      let items = req.body.items;

      const requestReason = req.body.request_reason;

      // ==================================================
      // PARSE ITEMS
      // multipart/form-data sends JSON as a string
      // ==================================================

      if (typeof items === "string") {
        try {
          items = JSON.parse(items);
        } catch (parseError) {
          cleanupUploadedFile();

          return res.status(400).json({
            message: "Invalid request items data",
          });
        }
      }

      // ==================================================
      // VALIDATE REQUEST REASON
      // ==================================================

      if (
        !requestReason ||
        !requestReason.trim()
      ) {
        cleanupUploadedFile();

        return res.status(400).json({
          message: "Request reason is required",
        });
      }

      // ==================================================
      // VALIDATE SUPPORTING DOCUMENT
      // ==================================================

      if (!req.file) {
        return res.status(400).json({
          message: "Supporting document is required",
        });
      }

      // ==================================================
      // VALIDATE ITEMS
      // ==================================================

      if (
        !Array.isArray(items) ||
        items.length === 0
      ) {
        cleanupUploadedFile();

        return res.status(400).json({
          message: "At least one item is required",
        });
      }

      // ==================================================
      // VALIDATE EACH ITEM
      // ==================================================

      for (const item of items) {
        if (
          !item.item_id ||
          !Number.isInteger(
            Number(item.requested_qty)
          ) ||
          Number(item.requested_qty) <= 0
        ) {
          cleanupUploadedFile();

          return res.status(400).json({
            message:
              "Each item must have a valid quantity",
          });
        }
      }

      // ==================================================
      // PREVENT DUPLICATE ITEMS
      // ==================================================

      const itemIds = items.map((item) =>
        Number(item.item_id)
      );

      const uniqueItemIds = new Set(itemIds);

      if (
        uniqueItemIds.size !== itemIds.length
      ) {
        cleanupUploadedFile();

        return res.status(400).json({
          message:
            "The same item cannot be added more than once",
        });
      }

      // ==================================================
      // VALIDATE ITEMS EXIST
      // ==================================================

      const placeholders = itemIds
        .map(() => "?")
        .join(",");

      const [existingItems] =
        await connection.query(
          `SELECT id
           FROM items
           WHERE id IN (${placeholders})`,
          itemIds
        );

      const existingItemIds = new Set(
        existingItems.map((item) =>
          Number(item.id)
        )
      );

      for (const itemId of itemIds) {
        if (!existingItemIds.has(itemId)) {
          cleanupUploadedFile();

          return res.status(400).json({
            message:
              `Item with ID ${itemId} does not exist`,
          });
        }
      }

      // ==================================================
      // PREPARE DOCUMENT PATH
      // ==================================================

      const supportingDocument =
        `/uploads/requests/${req.file.filename}`;

      // ==================================================
      // START TRANSACTION
      // ==================================================

      await connection.beginTransaction();

      transactionStarted = true;

      // ==================================================
      // CREATE REQUEST
      // ==================================================

      const [requestResult] =
        await connection.query(
          `INSERT INTO requests
            (
              requester_id,
              request_reason,
              supporting_document,
              status
            )
           VALUES (?, ?, ?, 'DRAFT')`,
          [
            req.user.userId,
            requestReason.trim(),
            supportingDocument,
          ]
        );

      const requestId =
        requestResult.insertId;

      // ==================================================
      // CREATE REQUEST LINES
      // ==================================================

      for (const item of items) {
        await connection.query(
          `INSERT INTO request_lines
            (
              request_id,
              item_id,
              requested_qty
            )
           VALUES (?, ?, ?)`,
          [
            requestId,
            Number(item.item_id),
            Number(item.requested_qty),
          ]
        );
      }

      // ==================================================
      // COMMIT TRANSACTION
      // ==================================================

      await connection.commit();

      transactionStarted = false;

      // ==================================================
      // SUCCESS RESPONSE
      // ==================================================

      return res.status(201).json({
        message:
          "Request created successfully",

        requestId,

        status: "DRAFT",
      });
    } catch (error) {
      console.error(
        "Create request error:",
        error
      );

      // --------------------------------------------------
      // Rollback transaction
      // --------------------------------------------------

      if (transactionStarted) {
        try {
          await connection.rollback();
        } catch (rollbackError) {
          console.error(
            "Transaction rollback error:",
            rollbackError
          );
        }
      }

      // --------------------------------------------------
      // Remove uploaded file if DB operation failed
      // --------------------------------------------------

      cleanupUploadedFile();

      return res.status(500).json({
        message:
          "Failed to create request",
      });
    } finally {
      connection.release();
    }
  }
);

// ======================================================
// GET REQUESTS
// REQUESTER + SUPERVISOR + STOREKEEPER + ADMIN
// ======================================================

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

          u.name AS requester_name,
          u.email AS requester_email,

          r.request_reason,
          r.supporting_document,

          r.status,
          r.decision_note,

          r.supervisor_id,
          s.name AS supervisor_name,

          r.created_at,

          rl.id AS line_id,
          rl.item_id,

          i.code AS item_code,
          i.name AS item_name,

          rl.requested_qty,
          rl.issued_qty

        FROM requests r

        JOIN request_lines rl
          ON r.id = rl.request_id

        JOIN items i
          ON rl.item_id = i.id

        JOIN users u
          ON r.requester_id = u.id

        LEFT JOIN users s
          ON r.supervisor_id = s.id
      `;

      const params = [];

      // ==================================================
      // REQUESTER ONLY SEES OWN REQUESTS
      // ==================================================

      if (req.user.role === "REQUESTER") {
        query += `
          WHERE r.requester_id = ?
        `;

        params.push(req.user.userId);
      }

      // ==================================================
      // OTHER ROLES CAN SEE ALL REQUESTS
      // SUPERVISOR / STOREKEEPER / ADMIN
      // ==================================================

      query += `
        ORDER BY r.id DESC
      `;

      const [rows] =
        await pool.query(
          query,
          params
        );

      return res.json(rows);
    } catch (error) {
      console.error(
        "Fetch requests error:",
        error
      );

      return res.status(500).json({
        message:
          "Failed to fetch requests",
      });
    }
  }
);

// ======================================================
// SUBMIT REQUEST
// REQUESTER ONLY
// ======================================================

router.post(
  "/:id/submit",
  requireRole("REQUESTER"),
  async (req, res) => {
    try {
      const { id } = req.params;

      // --------------------------------------------------
      // Find request belonging to current requester
      // --------------------------------------------------

      const [requests] =
        await pool.query(
          `SELECT id, status
           FROM requests
           WHERE id = ?
           AND requester_id = ?`,
          [
            id,
            req.user.userId,
          ]
        );

      if (requests.length === 0) {
        return res.status(404).json({
          message:
            "Request not found",
        });
      }

      // --------------------------------------------------
      // Only DRAFT can be submitted
      // --------------------------------------------------

      if (
        requests[0].status !== "DRAFT"
      ) {
        return res.status(409).json({
          message:
            "Only draft requests can be submitted",
        });
      }

      // --------------------------------------------------
      // Check request lines
      // --------------------------------------------------

      const [lines] =
        await pool.query(
          `SELECT id
           FROM request_lines
           WHERE request_id = ?`,
          [id]
        );

      if (lines.length === 0) {
        return res.status(400).json({
          message:
            "Cannot submit an empty request",
        });
      }

      // --------------------------------------------------
      // Submit
      // --------------------------------------------------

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
          "SUBMITTED",
      });
    } catch (error) {
      console.error(
        "Submit request error:",
        error
      );

      return res.status(500).json({
        message:
          "Failed to submit request",
      });
    }
  }
);

// ======================================================
// APPROVE REQUEST
// SUPERVISOR + ADMIN
// ======================================================

router.post(
  "/:id/approve",
  requireRole(
    "SUPERVISOR",
    "ADMIN"
  ),
  async (req, res) => {
    try {
      const { id } = req.params;

      const {
        decision_note,
      } = req.body;

      // --------------------------------------------------
      // Find request
      // --------------------------------------------------

      const [requests] =
        await pool.query(
          `SELECT id, status
           FROM requests
           WHERE id = ?`,
          [id]
        );

      if (requests.length === 0) {
        return res.status(404).json({
          message:
            "Request not found",
        });
      }

      // --------------------------------------------------
      // Only SUBMITTED can be approved
      // --------------------------------------------------

      if (
        requests[0].status !==
        "SUBMITTED"
      ) {
        return res.status(409).json({
          message:
            "Only submitted requests can be approved",
        });
      }

      // --------------------------------------------------
      // Approve
      // Supervisor ID stores the person
      // who made the approval decision.
      // --------------------------------------------------

      await pool.query(
        `UPDATE requests
         SET
           status = 'APPROVED',
           supervisor_id = ?,
           decision_note = ?
         WHERE id = ?`,
        [
          req.user.userId,

          decision_note &&
            decision_note.trim()
            ? decision_note.trim()
            : "Approved",

          id,
        ]
      );

      return res.json({
        message:
          "Request approved successfully",

        requestId:
          Number(id),

        status:
          "APPROVED",
      });
    } catch (error) {
      console.error(
        "Approve request error:",
        error
      );

      return res.status(500).json({
        message:
          "Failed to approve request",
      });
    }
  }
);

// ======================================================
// REJECT REQUEST
// SUPERVISOR + ADMIN
// ======================================================

router.post(
  "/:id/reject",
  requireRole(
    "SUPERVISOR",
    "ADMIN"
  ),
  async (req, res) => {
    try {
      const { id } = req.params;

      const {
        decision_note,
      } = req.body;

      // --------------------------------------------------
      // Rejection reason is mandatory
      // --------------------------------------------------

      if (
        !decision_note ||
        !decision_note.trim()
      ) {
        return res.status(400).json({
          message:
            "Rejection reason is required",
        });
      }

      // --------------------------------------------------
      // Find request
      // --------------------------------------------------

      const [requests] =
        await pool.query(
          `SELECT id, status
           FROM requests
           WHERE id = ?`,
          [id]
        );

      if (requests.length === 0) {
        return res.status(404).json({
          message:
            "Request not found",
        });
      }

      // --------------------------------------------------
      // Only SUBMITTED can be rejected
      // --------------------------------------------------

      if (
        requests[0].status !==
        "SUBMITTED"
      ) {
        return res.status(409).json({
          message:
            "Only submitted requests can be rejected",
        });
      }

      // --------------------------------------------------
      // Reject
      // --------------------------------------------------

      await pool.query(
        `UPDATE requests
         SET
           status = 'REJECTED',
           supervisor_id = ?,
           decision_note = ?
         WHERE id = ?`,
        [
          req.user.userId,
          decision_note.trim(),
          id,
        ]
      );

      return res.json({
        message:
          "Request rejected successfully",

        requestId:
          Number(id),

        status:
          "REJECTED",
      });
    } catch (error) {
      console.error(
        "Reject request error:",
        error
      );

      return res.status(500).json({
        message:
          "Failed to reject request",
      });
    }
  }
);

// ======================================================
// EXPORT ROUTER
// ======================================================

module.exports = router;