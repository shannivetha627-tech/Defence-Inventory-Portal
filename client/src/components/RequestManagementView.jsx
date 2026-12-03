import React, { useState } from "react";
import { StatusBadge } from "./StatusBadge";
import { EmptyState } from "./EmptyState";
import {
  ClipboardListIcon,
  PlusIcon,
  TrashIcon,
  CheckCircleIcon
} from "./Icons";

export const RequestManagementView = ({
  userRole,
  items = [],
  requests = [],
  requestLines = [],
  onRequestLineChange,
  onAddRequestLine,
  onRemoveRequestLine,
  onCreateRequest,
  onSubmitRequest,
  onApproveRequest,
  onRejectRequest,
  requestReason = "",
  setRequestReason,
  supportingDocument = null,
  setSupportingDocument,
  requestLoading = false,
  requestMessage = "",
  requestError = "",
  defaultTab = "list"
}) => {

  // =====================================================
  // ACTIVE TAB
  // =====================================================

  const [activeTab, setActiveTab] = useState(
    userRole === "REQUESTER" && defaultTab === "create"
      ? "create"
      : "list"
  );


  // =====================================================
  // SUPERVISOR HISTORY VIEW
  // =====================================================

  const [selectedHistoryRequester, setSelectedHistoryRequester] =
    useState(null);

  const [selectedHistoryRequest, setSelectedHistoryRequest] =
    useState(null);

  const [requesterHistory, setRequesterHistory] =
    useState([]);

  const [historyLoading, setHistoryLoading] =
    useState(false);

  const [historyError, setHistoryError] =
    useState("");


  // =====================================================
  // SUPPORTED DOCUMENT TYPES
  // =====================================================

  const allowedDocumentTypes = [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "image/jpeg",
    "image/png",
    "image/webp"
  ];


  // =====================================================
  // DOCUMENT SELECTION
  // =====================================================

  const handleDocumentChange = (event) => {

    const file = event.target.files[0];

    if (!file) {
      setSupportingDocument(null);
      return;
    }


    // ---------------------------------------------------
    // CHECK FILE TYPE
    // ---------------------------------------------------

    if (!allowedDocumentTypes.includes(file.type)) {

      alert(
        "Invalid document type.\n\n" +
        "Allowed formats: PDF, DOC, DOCX, JPG, JPEG, PNG, WEBP."
      );

      event.target.value = "";

      setSupportingDocument(null);

      return;
    }


    // ---------------------------------------------------
    // CHECK FILE SIZE
    // ---------------------------------------------------

    if (file.size > 5 * 1024 * 1024) {

      alert(
        "Supporting document must be smaller than 5 MB."
      );

      event.target.value = "";

      setSupportingDocument(null);

      return;
    }


    // ---------------------------------------------------
    // STORE ACTUAL FILE OBJECT
    // ---------------------------------------------------

    setSupportingDocument(file);
  };


  // =====================================================
  // CREATE REQUISITION
  // =====================================================

  const handleCreateRequisition = () => {

    // ---------------------------------------------------
    // CHECK SUPPORTING DOCUMENT
    // ---------------------------------------------------

    if (!supportingDocument) {

      alert("Supporting document is required.");

      return;
    }


    // ---------------------------------------------------
    // CHECK REQUEST LINES
    // ---------------------------------------------------

    if (
      !requestLines ||
      requestLines.length === 0
    ) {

      alert("Please add at least one item.");

      return;
    }


    // ---------------------------------------------------
    // CHECK ITEM SELECTION
    // ---------------------------------------------------

    const invalidItem = requestLines.some(
      (line) =>
        !line.item_id ||
        String(line.item_id).trim() === ""
    );

    if (invalidItem) {

      alert(
        "Please select an item for every request line."
      );

      return;
    }


    // ---------------------------------------------------
    // CHECK QUANTITY
    // ---------------------------------------------------

    const invalidQuantity = requestLines.some(
      (line) =>
        !line.requested_qty ||
        Number(line.requested_qty) <= 0
    );

    if (invalidQuantity) {

      alert(
        "Please enter a valid quantity for every item."
      );

      return;
    }


    // ---------------------------------------------------
    // CHECK REASON
    // ---------------------------------------------------

    if (
      !requestReason ||
      requestReason.trim() === ""
    ) {

      alert("Please enter the reason for the request.");

      return;
    }


    // ---------------------------------------------------
    // PASS ACTUAL FILE TO PARENT
    // ---------------------------------------------------

    /*
     * IMPORTANT:
     *
     * supportingDocument is the actual File object.
     *
     * The parent function MUST receive it like:
     *
     * const handleCreateRequest = async (selectedDocument) => {
     *
     * and then create FormData.
     */

    onCreateRequest(supportingDocument);
  };


  // =====================================================
  // DOCUMENT URL
  // =====================================================

  const getDocumentUrl = (documentPath) => {

    if (!documentPath) {
      return "";
    }

    const cleanPath = String(documentPath)
      .replace(/^\/+/, "");

    return `http://localhost:3000/${cleanPath}`;
  };


  // =====================================================
  // REQUEST HISTORY COUNT
  // =====================================================

  const getPreviousRequestCount = (requesterId) => {

    if (!requesterId) {
      return 0;
    }

    const uniqueRequestIds = new Set(
      requests
        .filter(
          (request) =>
            Number(request.requester_id) ===
            Number(requesterId)
        )
        .map((request) => request.id)
    );

    return uniqueRequestIds.size;
  };


  // =====================================================
  // GET AUTH TOKEN
  // =====================================================

  const getAuthToken = () => {

    return (
      localStorage.getItem("token") ||
      localStorage.getItem("authToken") ||
      sessionStorage.getItem("token") ||
      sessionStorage.getItem("authToken") ||
      ""
    );

  };


  // =====================================================
  // OPEN COMPLETE REQUESTER HISTORY
  // =====================================================

  const handleViewRequesterHistory = async (request) => {

    if (
      !request ||
      !request.requester_id
    ) {
      return;
    }

    setSelectedHistoryRequest(request);

    setSelectedHistoryRequester({
      id: request.requester_id,
      name: request.requester_name,
      email: request.requester_email
    });

    setRequesterHistory([]);

    setHistoryError("");

    setHistoryLoading(true);

    try {

      const token = getAuthToken();

      const response = await fetch(
        `http://localhost:3000/api/supervisor/requesters/${request.requester_id}/history`,
        {
          method: "GET",

          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );


      const contentType =
        response.headers.get("content-type") || "";


      // ---------------------------------------------------
      // CHECK JSON RESPONSE
      // ---------------------------------------------------

      if (
        !contentType.includes("application/json")
      ) {

        const text =
          await response.text();

        console.error(
          "History API returned non-JSON response:",
          text
        );

        throw new Error(
          "History API did not return JSON. Please check the backend server and API route."
        );
      }


      const data =
        await response.json();


      if (!response.ok) {

        throw new Error(
          data.message ||
          "Failed to fetch requester history"
        );
      }


      // ---------------------------------------------------
      // SET REQUESTER
      // ---------------------------------------------------

      setSelectedHistoryRequester(
        data.requester || {
          id: request.requester_id,
          name: request.requester_name,
          email: request.requester_email
        }
      );


      // ---------------------------------------------------
      // SET HISTORY
      // ---------------------------------------------------

      setRequesterHistory(
        Array.isArray(data.history)
          ? data.history
          : []
      );

    } catch (error) {

      console.error(
        "Requester history error:",
        error
      );

      setHistoryError(
        error.message ||
        "Failed to load requester history."
      );

    } finally {

      setHistoryLoading(false);

    }

  };


  // =====================================================
  // CLOSE HISTORY
  // =====================================================

  const handleCloseRequesterHistory = () => {

    setSelectedHistoryRequester(null);

    setSelectedHistoryRequest(null);

    setRequesterHistory([]);

    setHistoryError("");

  };


  // =====================================================
  // LIFECYCLE CLASS
  // =====================================================

  const getLifecycleClass = (status) => {

    switch (status) {

      case "IN USE":
        return "lifecycle-active";

      case "RETURNED":
        return "lifecycle-returned";

      case "REJECTED":
        return "lifecycle-rejected";

      case "PENDING SUPERVISOR DECISION":
        return "lifecycle-pending";

      case "APPROVED - NOT ISSUED":
        return "lifecycle-approved";

      case "CLOSED":
        return "lifecycle-closed";

      default:
        return "lifecycle-default";

    }

  };


  // =====================================================
  // COMPLETE REQUESTER HISTORY VIEW
  // =====================================================

  if (
    userRole === "SUPERVISOR" &&
    selectedHistoryRequester
  ) {

    return (

      <div className="request-view-flow animate-fadeIn">

        {/* =================================================
            HEADER
        ================================================= */}

        <div className="view-header">

          <div>

            <h2 className="view-title">
              Complete Requester History
            </h2>

            <p className="view-subtitle">
              Complete lifecycle history for the selected requester.
            </p>

          </div>


          <button
            type="button"
            className="btn-secondary"
            onClick={handleCloseRequesterHistory}
          >
            ← Back to Requests
          </button>

        </div>


        {/* =================================================
            REQUESTER INFORMATION
        ================================================= */}

        <div className="panel-card">

          <div className="panel-header">

            <div>

              <h3 className="panel-title">
                {selectedHistoryRequester.name}
              </h3>

              <p className="panel-subtitle">
                {selectedHistoryRequester.email}
              </p>

            </div>

          </div>


          <div className="requester-history-summary">

            <div>

              <span className="summary-label">
                Requester
              </span>

              <strong>
                {selectedHistoryRequester.name}
              </strong>

            </div>


            <div>

              <span className="summary-label">
                Email
              </span>

              <strong>
                {selectedHistoryRequester.email}
              </strong>

            </div>


            <div>

              <span className="summary-label">
                Total Requests
              </span>

              <strong>
                {
                  new Set(
                    requesterHistory.map(
                      item => item.request_id
                    )
                  ).size
                }
              </strong>

            </div>

          </div>

        </div>


        {/* =================================================
            SELECTED REQUEST
        ================================================= */}

        {selectedHistoryRequest && (

          <div className="panel-card">

            <div className="panel-header">

              <div>

                <h3 className="panel-title">
                  Selected Request #
                  {selectedHistoryRequest.id}
                </h3>

                <p className="panel-subtitle">
                  This is the request from which the requester
                  history was opened.
                </p>

              </div>

              <StatusBadge
                status={selectedHistoryRequest.status}
              />

            </div>


            <div className="requester-history-summary">

              <div>

                <span className="summary-label">
                  Requester
                </span>

                <strong>
                  {selectedHistoryRequest.requester_name}
                </strong>

              </div>


              <div>

                <span className="summary-label">
                  Product
                </span>

                <strong>
                  {selectedHistoryRequest.item_code} -{" "}
                  {selectedHistoryRequest.item_name}
                </strong>

              </div>


              <div>

                <span className="summary-label">
                  Quantity
                </span>

                <strong>
                  {selectedHistoryRequest.requested_qty}
                  {" "}units
                </strong>

              </div>

            </div>

          </div>

        )}


        {/* =================================================
            ERROR
        ================================================= */}

        {historyError && (

          <div className="error-message">
            {historyError}
          </div>

        )}


        {/* =================================================
            LOADING
        ================================================= */}

        {historyLoading && (

          <div className="panel-card">

            <div className="empty-state">
              Loading complete requester history...
            </div>

          </div>

        )}


        {/* =================================================
            COMPLETE HISTORY TABLE
        ================================================= */}

        {!historyLoading &&
          !historyError &&
          requesterHistory.length > 0 && (

            <div className="panel-card table-responsive">

              <div className="panel-header">

                <div>

                  <h3 className="panel-title">
                    Request & Product Lifecycle History
                  </h3>

                  <p className="panel-subtitle">
                    Every request made by this requester,
                    including issue and return activity.
                  </p>

                </div>

              </div>


              <table className="portal-table">

                <thead>

                  <tr>

                    <th>
                      Request
                    </th>

                    <th>
                      Product
                    </th>

                    <th>
                      Requested
                    </th>

                    <th>
                      Reason
                    </th>

                    <th>
                      Supporting Document
                    </th>

                    <th>
                      Supervisor Decision
                    </th>

                    <th>
                      Issue Date
                    </th>

                    <th>
                      Issued
                    </th>

                    <th>
                      Returned
                    </th>

                    <th>
                      Return Date
                    </th>

                    <th>
                      Lifecycle
                    </th>

                  </tr>

                </thead>


                <tbody>

                  {requesterHistory.map((history) => (

                    <tr
                      key={`${history.request_id}-${history.request_line_id}`}
                    >

                      {/* REQUEST */}

                      <td>

                        <div className="font-mono font-medium">
                          #{history.request_id}
                        </div>

                        <div className="text-secondary text-sm">

                          {history.requested_at
                            ? new Date(
                              history.requested_at
                            ).toLocaleString()
                            : "-"}

                        </div>

                      </td>


                      {/* PRODUCT */}

                      <td>

                        <div className="font-medium">

                          {history.item_code} -{" "}
                          {history.item_name}

                        </div>

                      </td>


                      {/* REQUESTED */}

                      <td>
                        {history.requested_qty} units
                      </td>


                      {/* REASON */}

                      <td>

                        <div className="request-reason-cell">

                          {history.request_reason ||
                            "No reason provided"}

                        </div>

                      </td>


                      {/* DOCUMENT */}

                      <td>

                        {history.supporting_document ? (

                          <a
                            href={getDocumentUrl(
                              history.supporting_document
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="document-link"
                            title="Open supporting document"
                          >

                            📄 View Document

                          </a>

                        ) : (

                          <span className="text-secondary">
                            No document
                          </span>

                        )}

                      </td>


                      {/* SUPERVISOR DECISION */}

                      <td>

                        <StatusBadge
                          status={history.status}
                        />

                        {history.supervisor_name && (

                          <div className="text-secondary text-sm">
                            By: {history.supervisor_name}
                          </div>

                        )}

                        {history.decision_note && (

                          <div className="text-secondary text-sm">
                            {history.decision_note}
                          </div>

                        )}

                      </td>


                      {/* ISSUE DATE */}

                      <td>

                        {history.issue_date
                          ? new Date(
                            history.issue_date
                          ).toLocaleString()
                          : "-"}

                      </td>


                      {/* ISSUED */}

                      <td>

                        {history.total_issued_qty || 0}
                        {" "}units

                      </td>


                      {/* RETURNED */}

                      <td>

                        {history.total_returned_qty || 0}
                        {" "}units

                      </td>


                      {/* RETURN DATE */}

                      <td>

                        {history.return_date
                          ? new Date(
                            history.return_date
                          ).toLocaleString()
                          : "-"}

                      </td>


                      {/* LIFECYCLE */}

                      <td>

                        <span
                          className={`lifecycle-status ${getLifecycleClass(
                            history.lifecycle_status
                          )}`}
                        >

                          {history.lifecycle_status}

                        </span>

                      </td>

                    </tr>

                  ))}

                </tbody>

              </table>

            </div>

          )}


        {/* =================================================
            NO HISTORY
        ================================================= */}

        {!historyLoading &&
          !historyError &&
          requesterHistory.length === 0 && (

            <div className="panel-card">

              <EmptyState
                icon={
                  <ClipboardListIcon size={28} />
                }
                title="No request history"
                message="No complete request history was found for this requester."
              />

            </div>

          )}

      </div>

    );

  }


  // =====================================================
  // NORMAL REQUEST MANAGEMENT VIEW
  // =====================================================

  return (

    <div className="request-view-flow animate-fadeIn">

      {/* =================================================
          HEADER
      ================================================= */}

      <div className="view-header">

        <div>

          <h2 className="view-title">

            {userRole === "SUPERVISOR"
              ? "Requisition Approvals & Review"
              : "Support Requisition Management"}

          </h2>


          <p className="view-subtitle">

            {userRole === "SUPERVISOR"
              ? "Review staff requests, supporting documents and request history before authorization"
              : "Create support requisitions and track your complete request history"}

          </p>

        </div>


        {/* NEW REQUEST BUTTON */}

        {userRole === "REQUESTER" &&
          activeTab !== "create" && (

            <button
              type="button"
              className="btn-primary"
              onClick={() => setActiveTab("create")}
            >

              <PlusIcon size={16} />

              <span>
                + New Requisition
              </span>

            </button>

          )}

      </div>


      {/* =================================================
          REQUESTER TABS
      ================================================= */}

      {userRole === "REQUESTER" && (

        <div className="stock-tabs-nav">

          <button
            type="button"
            className={`stock-tab-btn ${activeTab === "list"
                ? "active"
                : ""
              }`}
            onClick={() => setActiveTab("list")}
          >

            <ClipboardListIcon size={17} />

            <span>
              My Requisitions
            </span>

            <span className="tab-count-pill">
              {requests.length}
            </span>

          </button>


          <button
            type="button"
            className={`stock-tab-btn ${activeTab === "create"
                ? "active"
                : ""
              }`}
            onClick={() => setActiveTab("create")}
          >

            <PlusIcon size={17} />

            <span>
              Create Requisition
            </span>

          </button>

        </div>

      )}


      {/* =================================================
          CREATE REQUEST
      ================================================= */}

      {activeTab === "create" &&
        userRole === "REQUESTER" && (

          <div className="panel-card form-panel-card animate-fadeIn">

            <div className="panel-header">

              <div>

                <h3 className="panel-title">
                  Create New Requisition
                </h3>

                <p className="panel-subtitle">
                  Provide the required items, quantity,
                  reason and supporting document.
                </p>

              </div>

            </div>


            {/* =================================================
                ITEM LINES
            ================================================= */}

            <div className="request-lines-container">

              {requestLines.map((line, index) => (

                <div
                  className="request-line-row"
                  key={index}
                >

                  <div className="form-group">

                    <label>
                      Item
                    </label>

                    <select
                      value={line.item_id}
                      onChange={(e) =>
                        onRequestLineChange(
                          index,
                          "item_id",
                          e.target.value
                        )
                      }
                    >

                      <option value="">
                        Select item
                      </option>

                      {items.map((item) => (

                        <option
                          key={item.id}
                          value={item.id}
                        >

                          {item.code} - {item.name}

                        </option>

                      ))}

                    </select>

                  </div>


                  <div className="form-group">

                    <label>
                      Quantity
                    </label>

                    <input
                      type="number"
                      min="1"
                      value={line.requested_qty}
                      onChange={(e) =>
                        onRequestLineChange(
                          index,
                          "requested_qty",
                          e.target.value
                        )
                      }
                      placeholder="Enter quantity"
                    />

                  </div>


                  {requestLines.length > 1 && (

                    <button
                      type="button"
                      className="btn-icon-danger"
                      onClick={() =>
                        onRemoveRequestLine(index)
                      }
                      title="Remove item"
                    >

                      <TrashIcon size={16} />

                    </button>

                  )}

                </div>

              ))}

            </div>


            {/* =================================================
                ADD ITEM
            ================================================= */}

            <div className="request-builder-actions">

              <button
                type="button"
                className="btn-secondary"
                onClick={onAddRequestLine}
              >

                <PlusIcon size={16} />

                Add Another Item

              </button>

            </div>


            {/* =================================================
                REASON
            ================================================= */}

            <div className="form-group">

              <label htmlFor="request-reason">
                Reason for Request
              </label>

              <textarea
                id="request-reason"
                value={requestReason}
                onChange={(e) =>
                  setRequestReason(e.target.value)
                }
                placeholder="Explain why this item is required..."
                rows={4}
                maxLength={1000}
              />

              <small className="text-secondary">
                {requestReason.length}/1000 characters
              </small>

            </div>


            {/* =================================================
                SUPPORTING DOCUMENT
            ================================================= */}

            <div className="form-group">

              <label htmlFor="supporting-document">
                Supporting Document
              </label>

              <input
                id="supporting-document"
                type="file"
                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                onChange={handleDocumentChange}
              />

              <small className="text-secondary">
                Accepted: PDF, DOC, DOCX, JPG, JPEG, PNG, WEBP.
                Maximum 5 MB.
              </small>


              {supportingDocument && (

                <div className="selected-document">

                  Selected document:{" "}

                  <strong>
                    {supportingDocument.name}
                  </strong>

                </div>

              )}

            </div>


            {/* =================================================
                CREATE REQUISITION
            ================================================= */}

            <div className="request-builder-actions">

              <button
                type="button"
                className="btn-primary"
                onClick={handleCreateRequisition}
                disabled={
                  requestLoading ||
                  !supportingDocument
                }
              >

                {requestLoading
                  ? "Creating..."
                  : "Create Requisition"}

              </button>

            </div>


            {/* =================================================
                SUCCESS MESSAGE
            ================================================= */}

            {requestMessage && (

              <div className="success-message">
                {requestMessage}
              </div>

            )}


            {/* =================================================
                ERROR MESSAGE
            ================================================= */}

            {requestError && (

              <div className="error-message">
                {requestError}
              </div>

            )}

          </div>

        )}


      {/* =================================================
          REQUEST HISTORY TABLE
      ================================================= */}

      {activeTab === "list" && (

        <div className="panel-card table-responsive animate-fadeIn">

          <div className="panel-header">

            <div>

              <h3 className="panel-title">

                {userRole === "SUPERVISOR"
                  ? "Requester Requisitions"
                  : "My Requisitions"}

              </h3>


              <p className="panel-subtitle">

                {userRole === "SUPERVISOR"
                  ? "Click View Full History to see the selected requester's complete lifecycle."
                  : "Track all requisitions created using your account."}

              </p>

            </div>

          </div>


          {/* =================================================
              TABLE
          ================================================= */}

          <table className="portal-table">

            <thead>

              <tr>

                <th>
                  Request ID
                </th>


                {userRole === "SUPERVISOR" && (
                  <>
                    <th>
                      Requester
                    </th>

                    <th>
                      Email
                    </th>

                    <th>
                      Previous Requests
                    </th>
                  </>
                )}


                <th>
                  Item
                </th>

                <th>
                  Quantity
                </th>

                <th>
                  Reason
                </th>

                <th>
                  Supporting Document
                </th>

                <th>
                  Status
                </th>

                <th>
                  Action
                </th>

              </tr>

            </thead>


            <tbody>

              {requests.length === 0 ? (

                <tr>

                  <td
                    colSpan={
                      userRole === "SUPERVISOR"
                        ? "10"
                        : "7"
                    }
                  >

                    <EmptyState
                      icon={
                        <ClipboardListIcon size={28} />
                      }
                      title="No requisitions found"
                      message={
                        userRole === "SUPERVISOR"
                          ? "There are no requester requisitions available for review."
                          : "You have not created any requisitions yet."
                      }
                    />

                  </td>

                </tr>

              ) : (

                requests.map((request) => (

                  <tr
                    key={`${request.id}-${request.line_id}`}
                  >

                    {/* REQUEST ID */}

                    <td className="font-mono font-medium">
                      #{request.id}
                    </td>


                    {/* REQUESTER */}

                    {userRole === "SUPERVISOR" && (

                      <td className="font-medium">

                        {request.requester_name ||
                          "Unknown"}

                      </td>

                    )}


                    {/* EMAIL */}

                    {userRole === "SUPERVISOR" && (

                      <td>

                        {request.requester_email ||
                          "-"}

                      </td>

                    )}


                    {/* PREVIOUS REQUESTS */}

                    {userRole === "SUPERVISOR" && (

                      <td>

                        <span className="tab-count-pill">

                          {getPreviousRequestCount(
                            request.requester_id
                          )}

                        </span>

                      </td>

                    )}


                    {/* ITEM */}

                    <td className="font-medium">

                      {request.item_code} -{" "}
                      {request.item_name}

                    </td>


                    {/* QUANTITY */}

                    <td>

                      {request.requested_qty} units

                    </td>


                    {/* REASON */}

                    <td>

                      <div className="request-reason-cell">

                        {request.request_reason
                          ? request.request_reason
                          : "No reason provided"}

                      </div>

                    </td>


                    {/* SUPPORTING DOCUMENT */}

                    <td>

                      {request.supporting_document ? (

                        <a
                          href={getDocumentUrl(
                            request.supporting_document
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="document-link"
                          title="Open supporting document"
                        >

                          📄 View Document

                        </a>

                      ) : (

                        <span className="text-secondary">
                          No document
                        </span>

                      )}

                    </td>


                    {/* STATUS */}

                    <td>

                      <StatusBadge
                        status={request.status}
                      />

                    </td>


                    {/* ACTION */}

                    <td>

                      {/* REQUESTER SUBMIT */}

                      {userRole === "REQUESTER" &&
                        request.status === "DRAFT" && (

                          <button
                            type="button"
                            className="btn-table-action action-submit"
                            onClick={() =>
                              onSubmitRequest(
                                request.id
                              )
                            }
                            title="Submit draft request"
                          >

                            Submit

                          </button>

                        )}


                      {/* SUPERVISOR VIEW FULL HISTORY */}

                      {userRole === "SUPERVISOR" && (

                        <div className="request-action-group">

                          <button
                            type="button"
                            className="btn-table-action"
                            onClick={() =>
                              handleViewRequesterHistory(
                                request
                              )
                            }
                            title="View complete requester history"
                          >

                            View Full History

                          </button>


                          {/* APPROVE */}

                          {request.status === "SUBMITTED" && (

                            <button
                              type="button"
                              className="btn-table-action action-approve"
                              onClick={() =>
                                onApproveRequest(
                                  request.id
                                )
                              }
                              title="Approve requisition"
                            >

                              <CheckCircleIcon
                                size={15}
                              />

                              Approve

                            </button>

                          )}


                          {/* REJECT */}

                          {request.status === "SUBMITTED" && (

                            <button
                              type="button"
                              className="btn-table-action action-reject"
                              onClick={() =>
                                onRejectRequest(
                                  request.id
                                )
                              }
                              title="Reject requisition"
                            >

                              Reject

                            </button>

                          )}

                        </div>

                      )}


                      {/* REQUESTER STATUS */}

                      {userRole === "REQUESTER" &&
                        request.status !== "DRAFT" && (

                          <span className="text-secondary text-sm">

                            {request.status === "SUBMITTED"
                              ? "Awaiting Review"

                              : request.status === "APPROVED"
                                ? "Ready for Issue"

                                : request.status === "REJECTED"
                                  ? `Rejected${request.decision_note
                                    ? `: ${request.decision_note}`
                                    : ""
                                  }`

                                  : request.status === "ISSUED"
                                    ? "Issued"

                                    : request.status === "CLOSED"
                                      ? "Closed"

                                      : request.status === "CLARIFICATION"
                                        ? "Clarification Required"

                                        : "Processed"}

                          </span>

                        )}

                    </td>

                  </tr>

                ))

              )}

            </tbody>

          </table>

        </div>

      )}

    </div>

  );

};