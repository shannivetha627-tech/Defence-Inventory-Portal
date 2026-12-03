import React, { useEffect, useState } from "react";
import { StatusBadge } from "./StatusBadge";
import { EmptyState } from "./EmptyState";
import { SkeletonTableRows } from "./Skeleton";
import {
  BoxesIcon,
  PackageIcon,
  HistoryIcon,
  SearchIcon,
  PlusIcon,
  CheckCircleIcon
} from "./Icons";

export const StockManagementView = ({
  stock = [],
  movements = [],
  items = [],
  stockLoading = false,

  receiptStore = "1",
  setReceiptStore,
  receiptItem = "1",
  setReceiptItem,
  receiptQuantity = "",
  setReceiptQuantity,
  receiptMessage = "",
  receiptError = "",
  onReceiveStock,

  issueStore = "1",
  setIssueStore,
  issueRequestId = "",
  setIssueRequestId,
  issueMessage = "",
  issueError = "",
  onIssueStock,

  returnStore = "1",
  setReturnStore,
  returnRequestLineId = "",
  setReturnRequestLineId,
  returnQuantity = "",
  setReturnQuantity,
  returnMessage = "",
  returnError = "",
  onReturnStock,

  // =========================================================
  // RETURNER SUPPORT
  // =========================================================

  returnedById = "",
  setReturnedById,
  requesters = [],

  requests = [],

  // =========================================================
  // REQUEST REFRESH SUPPORT
  // =========================================================

  onRefreshRequests,

  defaultTab = "overview"
}) => {

  const [activeTab, setActiveTab] = useState(defaultTab);

  const [stockSearch, setStockSearch] = useState("");

  const [storeFilter, setStoreFilter] =
    useState("ALL");


  // =========================================================
  // REFRESH REQUESTS WHEN ISSUE STOCK TAB IS OPENED
  // =========================================================

  useEffect(() => {

    if (
      activeTab === "issue" &&
      typeof onRefreshRequests === "function"
    ) {

      onRefreshRequests();

    }

  }, [activeTab, onRefreshRequests]);


  // =========================================================
  // HELPER FUNCTIONS
  // =========================================================

  const getRequesterName = (request) => {

    return (
      request?.requester_name ||
      request?.requester ||
      request?.requesterName ||
      request?.name ||
      "Unknown Requester"
    );

  };


  const getRequesterEmail = (request) => {

    return (
      request?.requester_email ||
      request?.requesterEmail ||
      request?.email ||
      "Email not available"
    );

  };


  // =========================================================
  // MOVEMENT PERSON
  // =========================================================

  const getMovementPersonName = (movement) => {

    if (movement?.type === "RETURN") {

      return (
        movement?.returned_by_name ||
        movement?.returnedByName ||
        "Unknown Returner"
      );

    }


    if (movement?.type === "ISSUE") {

      return (
        movement?.requester_name ||
        movement?.requester ||
        movement?.requesterName ||
        "Unknown Requester"
      );

    }


    return "—";

  };


  const getMovementPersonEmail = (movement) => {

    if (movement?.type === "RETURN") {

      return (
        movement?.returned_by_email ||
        movement?.returnedByEmail ||
        "Email not available"
      );

    }


    if (movement?.type === "ISSUE") {

      return (
        movement?.requester_email ||
        movement?.requesterEmail ||
        movement?.email ||
        "Email not available"
      );

    }


    return "—";

  };


  // =========================================================
  // ORIGINAL REQUESTER
  // =========================================================

  const getOriginalRequesterName = (movement) => {

    return (
      movement?.requester_name ||
      movement?.requester ||
      movement?.requesterName ||
      "Unknown Requester"
    );

  };


  const getOriginalRequesterEmail = (movement) => {

    return (
      movement?.requester_email ||
      movement?.requesterEmail ||
      "Email not available"
    );

  };


  // =========================================================
  // STORE
  // =========================================================

  const getStoreName = (record) => {

    return (
      record?.store ||
      record?.store_name ||
      "Unknown Store"
    );

  };


  // =========================================================
  // ITEM CODE
  // =========================================================

  const getItemCode = (record) => {

    return (
      record?.item_code ||
      record?.code ||
      "—"
    );

  };


  // =========================================================
  // ITEM NAME
  // =========================================================

  const getItemName = (record) => {

    return (
      record?.item_name ||
      record?.name ||
      "Unknown Item"
    );

  };


  // =========================================================
  // RETURNER
  // =========================================================

  const getReturnerName = (user) => {

    return (
      user?.name ||
      user?.full_name ||
      user?.username ||
      "Unknown User"
    );

  };


  const getReturnerEmail = (user) => {

    return (
      user?.email ||
      "Email not available"
    );

  };


  // =========================================================
  // FILTER STOCK
  // =========================================================

  const filteredStock = stock.filter((row) => {

    if (
      storeFilter !== "ALL" &&
      getStoreName(row) !== storeFilter
    ) {

      return false;

    }


    if (stockSearch.trim()) {

      const q =
        stockSearch.toLowerCase();


      const codeMatch =
        getItemCode(row)
          ?.toLowerCase()
          .includes(q);


      const nameMatch =
        getItemName(row)
          ?.toLowerCase()
          .includes(q);


      const storeMatch =
        getStoreName(row)
          ?.toLowerCase()
          .includes(q);


      if (
        !codeMatch &&
        !nameMatch &&
        !storeMatch
      ) {

        return false;

      }

    }


    return true;

  });


  // =========================================================
  // APPROVED REQUESTS
  // =========================================================
  //
  // One request may contain multiple request_lines.
  //
  // Backend issue endpoint:
  //     /issue/:requestId
  //
  // issues the COMPLETE request.
  //
  // Therefore we MUST show one option per request.
  //
  // =========================================================

  const approvedRequests = Array.from(

    new Map(

      requests

        .filter(
          (request) =>
            request.status === "APPROVED"
        )

        .map(
          (request) => [
            request.id,
            request
          ]
        )

    ).values()

  );


  // =========================================================
  // ISSUED REQUEST LINES
  // =========================================================

  const issuedRequests = Array.from(

    new Map(

      requests

        .filter(
          (request) =>
            request.status === "ISSUED" &&
            Number(request.issued_qty) > 0
        )

        .map(
          (request) => [
            request.line_id,
            request
          ]
        )

    ).values()

  );


  // =========================================================
  // SELECTED ISSUE REQUEST
  // =========================================================

  const selectedIssueRequest =
    approvedRequests.find(
      (request) =>
        String(request.id) ===
        String(issueRequestId)
    );


  // =========================================================
  // SELECTED RETURN REQUEST
  // =========================================================

  const selectedReturnRequest =
    issuedRequests.find(
      (request) =>
        String(request.line_id) ===
        String(returnRequestLineId)
    );


  // =========================================================
  // SELECTED RETURNER
  // =========================================================

  const selectedReturner =
    requesters.find(
      (user) =>
        String(user.id) ===
        String(returnedById)
    );


  return (

    <div className="stock-view-flow animate-fadeIn">


      {/* =====================================================
          HEADER
      ====================================================== */}

      <div className="view-header">

        <div>

          <h2 className="view-title">
            Stock Management & Ledger
          </h2>

          <p className="view-subtitle">

            Monitor real-time store balances, receive inbound
            shipments, issue approved requests, record returns,
            and audit inventory movement history.

          </p>

        </div>

      </div>


      {/* =====================================================
          TABS
      ====================================================== */}

      <div className="stock-tabs-nav">


        {/* STOCK OVERVIEW */}

        <button
          type="button"
          className={`stock-tab-btn ${activeTab === "overview"
              ? "active"
              : ""
            }`}
          onClick={() =>
            setActiveTab("overview")
          }
        >

          <BoxesIcon size={17} />

          <span>
            Stock Overview
          </span>

          <span className="tab-count-pill">
            {stock.length}
          </span>

        </button>


        {/* RECEIVE STOCK */}

        <button
          type="button"
          className={`stock-tab-btn ${activeTab === "receive"
              ? "active"
              : ""
            }`}
          onClick={() =>
            setActiveTab("receive")
          }
        >

          <PackageIcon size={17} />

          <span>
            Receive Stock
          </span>

        </button>


        {/* MOVEMENT LEDGER */}

        <button
          type="button"
          className={`stock-tab-btn ${activeTab === "movements"
              ? "active"
              : ""
            }`}
          onClick={() =>
            setActiveTab("movements")
          }
        >

          <HistoryIcon size={17} />

          <span>
            Movement Ledger
          </span>

          <span className="tab-count-pill">
            {movements.length}
          </span>

        </button>


        {/* ISSUE STOCK */}

        <button
          type="button"
          className={`stock-tab-btn ${activeTab === "issue"
              ? "active"
              : ""
            }`}
          onClick={() =>
            setActiveTab("issue")
          }
        >

          <CheckCircleIcon size={17} />

          <span>
            Issue Stock
          </span>

          <span className="tab-count-pill">
            {approvedRequests.length}
          </span>

        </button>


        {/* RETURN STOCK */}

        <button
          type="button"
          className={`stock-tab-btn ${activeTab === "return"
              ? "active"
              : ""
            }`}
          onClick={() =>
            setActiveTab("return")
          }
        >

          <PackageIcon size={17} />

          <span>
            Return Stock
          </span>

          <span className="tab-count-pill">
            {issuedRequests.length}
          </span>

        </button>

      </div>


      {/* =====================================================
          TAB 1: STOCK OVERVIEW
      ====================================================== */}

      {activeTab === "overview" && (

        <div className="stock-tab-content animate-fadeIn">

          <div className="filter-controls-card">

            <div className="search-bar-wrap">

              <SearchIcon
                size={18}
                className="search-input-icon"
              />

              <input
                type="text"
                className="catalogue-search-input"
                placeholder="Search stock balances by code, item or store..."
                value={stockSearch}
                onChange={(e) =>
                  setStockSearch(e.target.value)
                }
              />

            </div>


            <div className="filters-group">

              <div className="filter-select-wrap">

                <select
                  className="filter-select"
                  value={storeFilter}
                  onChange={(e) =>
                    setStoreFilter(e.target.value)
                  }
                >

                  <option value="ALL">
                    All Store Locations
                  </option>

                  <option value="Central Store">
                    Central Store
                  </option>

                  <option value="Workshop Store">
                    Workshop Store
                  </option>

                  <option value="Office Store">
                    Office Store
                  </option>

                </select>

              </div>

            </div>

          </div>


          <div className="panel-card table-responsive">

            <table className="portal-table">

              <thead>

                <tr>

                  <th>
                    Store
                  </th>

                  <th>
                    Item Code
                  </th>

                  <th>
                    Item Name
                  </th>

                  <th>
                    Unit
                  </th>

                  <th>
                    Available Quantity
                  </th>

                  <th>
                    Stock Health
                  </th>

                </tr>

              </thead>


              <tbody>

                {stockLoading &&
                  stock.length === 0 ? (

                  <SkeletonTableRows
                    rows={6}
                    cols={6}
                  />

                ) : filteredStock.length === 0 ? (

                  <tr>

                    <td colSpan="6">

                      <EmptyState
                        icon={
                          <BoxesIcon size={32} />
                        }
                        title="No stock records found"
                        description="Try adjusting your store filter or search keyword."
                      />

                    </td>

                  </tr>

                ) : (

                  filteredStock.map((row) => {

                    const qty =
                      Number(row.quantity) || 0;


                    let healthStatus =
                      "HEALTHY";


                    if (qty === 0) {

                      healthStatus =
                        "CRITICAL";

                    } else if (qty <= 5) {

                      healthStatus =
                        "LOW STOCK";

                    }


                    return (

                      <tr key={row.id}>

                        <td className="font-medium">
                          {getStoreName(row)}
                        </td>

                        <td className="font-mono">
                          {getItemCode(row)}
                        </td>

                        <td className="font-medium">
                          {getItemName(row)}
                        </td>

                        <td>
                          {row.unit || "—"}
                        </td>

                        <td>

                          <span
                            className={`font-semibold ${qty === 0
                                ? "text-danger"
                                : qty <= 5
                                  ? "text-warning"
                                  : "text-success"
                              }`}
                          >

                            {qty}{" "}
                            {row.unit || ""}

                          </span>

                        </td>

                        <td>

                          <StatusBadge
                            status={
                              healthStatus
                            }
                          />

                        </td>

                      </tr>

                    );

                  })

                )}

              </tbody>

            </table>

          </div>

        </div>

      )}


      {/* =====================================================
          TAB 2: RECEIVE STOCK
      ====================================================== */}

      {activeTab === "receive" && (

        <div className="stock-tab-content animate-fadeIn">

          <div className="panel-card form-panel-card">

            <div className="form-panel-header">

              <div className="form-panel-icon">

                <PackageIcon size={22} />

              </div>

              <div>

                <h3>
                  Receive Inbound Stock
                </h3>

                <p>

                  Register received inventory shipments directly
                  into target warehouse storage.

                </p>

              </div>

            </div>


            {receiptError && (

              <div className="alert alert-danger">

                <span className="alert-dot" />

                <span>
                  {receiptError}
                </span>

              </div>

            )}


            {receiptMessage && (

              <div className="alert alert-success">

                <CheckCircleIcon size={18} />

                <span>
                  {receiptMessage}
                </span>

              </div>

            )}


            <form
              onSubmit={(e) => {

                e.preventDefault();

                onReceiveStock();

              }}
              className="receive-stock-form"
            >

              <div className="form-grid-3">


                {/* STORE */}

                <div className="form-group">

                  <label
                    className="form-label"
                    htmlFor="receipt-store"
                  >
                    Target Store Location
                  </label>

                  <select
                    id="receipt-store"
                    className="form-input form-select"
                    value={receiptStore}
                    onChange={(e) =>
                      setReceiptStore(
                        e.target.value
                      )
                    }
                  >

                    <option value="1">
                      Central Store
                    </option>

                    <option value="2">
                      Workshop Store
                    </option>

                    <option value="3">
                      Office Store
                    </option>

                  </select>

                </div>


                {/* ITEM */}

                <div className="form-group">

                  <label
                    className="form-label"
                    htmlFor="receipt-item"
                  >
                    Catalogue Item
                  </label>

                  <select
                    id="receipt-item"
                    className="form-input form-select"
                    value={receiptItem}
                    onChange={(e) =>
                      setReceiptItem(
                        e.target.value
                      )
                    }
                  >

                    {items.map((item) => (

                      <option
                        key={item.id}
                        value={item.id}
                      >

                        {item.code} -{" "}
                        {item.name} (
                        {item.unit}
                        )

                      </option>

                    ))}

                  </select>

                </div>


                {/* QUANTITY */}

                <div className="form-group">

                  <label
                    className="form-label"
                    htmlFor="receipt-qty"
                  >
                    Received Quantity
                  </label>

                  <input
                    id="receipt-qty"
                    type="number"
                    min="1"
                    className="form-input"
                    placeholder="Enter quantity"
                    value={receiptQuantity}
                    onChange={(e) =>
                      setReceiptQuantity(
                        e.target.value
                      )
                    }
                  />

                </div>

              </div>


              <div className="form-actions-row">

                <button
                  type="submit"
                  className="btn-primary"
                  disabled={stockLoading}
                >

                  <PlusIcon size={16} />

                  <span>

                    {stockLoading
                      ? "Receiving..."
                      : "Receive Stock"}

                  </span>

                </button>

              </div>

            </form>

          </div>

        </div>

      )}


      {/* =====================================================
          TAB 3: ISSUE STOCK
      ====================================================== */}

      {activeTab === "issue" && (

        <div className="stock-tab-content animate-fadeIn">

          <div className="panel-card form-panel-card">

            <div className="form-panel-header">

              <div className="form-panel-icon">

                <CheckCircleIcon size={22} />

              </div>

              <div>

                <h3>
                  Issue Approved Request
                </h3>

                <p>

                  Issue approved inventory to the requester
                  and update stock automatically.

                </p>

              </div>

            </div>


            {/* =================================================
                REFRESH APPROVED REQUESTS
            ================================================== */}

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                marginBottom: "16px"
              }}
            >

              <button
                type="button"
                className="btn-secondary"
                onClick={() => {

                  if (
                    typeof onRefreshRequests ===
                    "function"
                  ) {

                    onRefreshRequests();

                  }

                }}
                disabled={stockLoading}
              >

                Refresh Requests

              </button>

            </div>


            {/* ERROR */}

            {issueError && (

              <div className="alert alert-danger">

                <span className="alert-dot" />

                <span>
                  {issueError}
                </span>

              </div>

            )}


            {/* SUCCESS */}

            {issueMessage && (

              <div className="alert alert-success">

                <CheckCircleIcon size={18} />

                <span>
                  {issueMessage}
                </span>

              </div>

            )}


            <form
              onSubmit={(e) => {

                e.preventDefault();

                onIssueStock();

              }}
              className="receive-stock-form"
            >

              <div className="form-grid-3">


                {/* ISSUE STORE */}

                <div className="form-group">

                  <label
                    className="form-label"
                    htmlFor="issue-store"
                  >
                    Issue From Store
                  </label>

                  <select
                    id="issue-store"
                    className="form-input form-select"
                    value={issueStore}
                    onChange={(e) =>
                      setIssueStore(
                        e.target.value
                      )
                    }
                  >

                    <option value="1">
                      Central Store
                    </option>

                    <option value="2">
                      Workshop Store
                    </option>

                    <option value="3">
                      Office Store
                    </option>

                  </select>

                </div>


                {/* APPROVED REQUEST */}

                <div className="form-group">

                  <label
                    className="form-label"
                    htmlFor="issue-request"
                  >
                    Approved Request
                  </label>

                  <select
                    id="issue-request"
                    className="form-input form-select"
                    value={issueRequestId}
                    onChange={(e) =>
                      setIssueRequestId(
                        e.target.value
                      )
                    }
                  >

                    <option value="">
                      Select approved request
                    </option>


                    {approvedRequests.map(
                      (request) => (

                        <option
                          key={request.id}
                          value={request.id}
                        >

                          #{request.id} -{" "}
                          {getItemCode(
                            request
                          )} -{" "}
                          {getItemName(
                            request
                          )} - Qty{" "}
                          {request.requested_qty} -{" "}
                          {getRequesterName(
                            request
                          )}

                        </option>

                      )
                    )}

                  </select>

                </div>

              </div>


              {/* NO APPROVED REQUESTS */}

              {approvedRequests.length === 0 && (

                <div
                  className="alert alert-info"
                  style={{
                    marginTop: "18px"
                  }}
                >

                  <span>

                    No approved requests are currently
                    available for issue.

                  </span>

                </div>

              )}


              {/* SELECTED REQUEST */}

              {selectedIssueRequest && (

                <div
                  className="requester-info-card"
                  style={{
                    marginTop: "20px",
                    padding: "20px",
                    borderRadius: "14px",
                    border:
                      "1px solid rgba(139, 92, 246, 0.35)",
                    background:
                      "rgba(139, 92, 246, 0.08)"
                  }}
                >

                  <div
                    style={{
                      display: "flex",
                      justifyContent:
                        "space-between",
                      alignItems:
                        "flex-start",
                      gap: "20px",
                      flexWrap: "wrap"
                    }}
                  >

                    {/* REQUESTER */}

                    <div>

                      <div
                        style={{
                          fontSize: "12px",
                          opacity: 0.7,
                          marginBottom: "5px"
                        }}
                      >
                        REQUESTER
                      </div>

                      <div
                        style={{
                          fontSize: "18px",
                          fontWeight: 700
                        }}
                      >

                        {getRequesterName(
                          selectedIssueRequest
                        )}

                      </div>

                      <div
                        style={{
                          fontSize: "13px",
                          opacity: 0.75,
                          marginTop: "4px"
                        }}
                      >

                        {getRequesterEmail(
                          selectedIssueRequest
                        )}

                      </div>

                    </div>


                    {/* REQUEST ID */}

                    <div>

                      <div
                        style={{
                          fontSize: "12px",
                          opacity: 0.7,
                          marginBottom: "5px"
                        }}
                      >
                        REQUEST ID
                      </div>

                      <div
                        style={{
                          fontWeight: 700
                        }}
                      >
                        #{selectedIssueRequest.id}
                      </div>

                    </div>


                    {/* ITEM */}

                    <div>

                      <div
                        style={{
                          fontSize: "12px",
                          opacity: 0.7,
                          marginBottom: "5px"
                        }}
                      >
                        PRODUCT
                      </div>

                      <div
                        style={{
                          fontWeight: 700
                        }}
                      >

                        {getItemName(
                          selectedIssueRequest
                        )}

                      </div>

                      <div
                        style={{
                          fontSize: "13px",
                          opacity: 0.75,
                          marginTop: "3px"
                        }}
                      >

                        {getItemCode(
                          selectedIssueRequest
                        )}

                      </div>

                    </div>


                    {/* QUANTITY */}

                    <div>

                      <div
                        style={{
                          fontSize: "12px",
                          opacity: 0.7,
                          marginBottom: "5px"
                        }}
                      >
                        QUANTITY
                      </div>

                      <div
                        style={{
                          fontWeight: 700
                        }}
                      >

                        {selectedIssueRequest.requested_qty}

                      </div>

                    </div>

                  </div>


                  {/* REQUEST REASON */}

                  {selectedIssueRequest.request_reason && (

                    <div
                      style={{
                        marginTop: "18px",
                        paddingTop: "15px",
                        borderTop:
                          "1px solid rgba(255,255,255,0.08)"
                      }}
                    >

                      <div
                        style={{
                          fontSize: "12px",
                          opacity: 0.7,
                          marginBottom: "5px"
                        }}
                      >
                        REQUEST REASON
                      </div>

                      <div>
                        {selectedIssueRequest.request_reason}
                      </div>

                    </div>

                  )}

                </div>

              )}


              {/* ISSUE BUTTON */}

              <div className="form-actions-row">

                <button
                  type="submit"
                  className="btn-primary"
                  disabled={
                    stockLoading ||
                    !issueRequestId ||
                    approvedRequests.length === 0
                  }
                >

                  <CheckCircleIcon size={16} />

                  <span>

                    {stockLoading
                      ? "Issuing..."
                      : "Issue Approved Request"}

                  </span>

                </button>

              </div>

            </form>

          </div>

        </div>

      )}


      {/* =====================================================
          TAB 4: RETURN STOCK
      ====================================================== */}

      {activeTab === "return" && (

        <div className="stock-tab-content animate-fadeIn">

          <div className="panel-card form-panel-card">

            <div className="form-panel-header">

              <div className="form-panel-icon">

                <PackageIcon size={22} />

              </div>

              <div>

                <h3>
                  Return Issued Item
                </h3>

                <p>

                  Record the actual person returning the item
                  and restore the quantity to the selected store.

                </p>

              </div>

            </div>


            {/* RETURN ERROR */}

            {returnError && (

              <div className="alert alert-danger">

                <span className="alert-dot" />

                <span>
                  {returnError}
                </span>

              </div>

            )}


            {/* RETURN SUCCESS */}

            {returnMessage && (

              <div className="alert alert-success">

                <CheckCircleIcon size={18} />

                <span>
                  {returnMessage}
                </span>

              </div>

            )}


            <form
              onSubmit={(e) => {

                e.preventDefault();

                onReturnStock();

              }}
              className="receive-stock-form"
            >

              <div className="form-grid-3">


                {/* RETURN STORE */}

                <div className="form-group">

                  <label
                    className="form-label"
                    htmlFor="return-store"
                  >
                    Return To Store
                  </label>

                  <select
                    id="return-store"
                    className="form-input form-select"
                    value={returnStore}
                    onChange={(e) =>
                      setReturnStore(
                        e.target.value
                      )
                    }
                  >

                    <option value="1">
                      Central Store
                    </option>

                    <option value="2">
                      Workshop Store
                    </option>

                    <option value="3">
                      Office Store
                    </option>

                  </select>

                </div>


                {/* ISSUED REQUEST LINE */}

                <div className="form-group">

                  <label
                    className="form-label"
                    htmlFor="return-line"
                  >
                    Issued Request Line
                  </label>

                  <select
                    id="return-line"
                    className="form-input form-select"
                    value={returnRequestLineId}
                    onChange={(e) =>
                      setReturnRequestLineId(
                        e.target.value
                      )
                    }
                  >

                    <option value="">
                      Select issued request line
                    </option>


                    {issuedRequests.map(
                      (request) => (

                        <option
                          key={request.line_id}
                          value={request.line_id}
                        >

                          #{request.id} -{" "}
                          {getItemCode(
                            request
                          )} -{" "}
                          {getItemName(
                            request
                          )} - Issued{" "}
                          {request.issued_qty} -{" "}
                          {getRequesterName(
                            request
                          )}

                        </option>

                      )
                    )}

                  </select>

                </div>


                {/* RETURN QUANTITY */}

                <div className="form-group">

                  <label
                    className="form-label"
                    htmlFor="return-qty"
                  >
                    Return Quantity
                  </label>

                  <input
                    id="return-qty"
                    type="number"
                    min="1"
                    className="form-input"
                    placeholder="Enter quantity"
                    value={returnQuantity}
                    onChange={(e) =>
                      setReturnQuantity(
                        e.target.value
                      )
                    }
                  />

                </div>

              </div>


              {/* ACTUAL RETURNER */}

              <div
                className="form-group"
                style={{
                  marginTop: "20px"
                }}
              >

                <label
                  className="form-label"
                  htmlFor="returned-by"
                >
                  Returned By
                </label>


                <select
                  id="returned-by"
                  className="form-input form-select"
                  value={returnedById}
                  onChange={(e) =>
                    setReturnedById(
                      e.target.value
                    )
                  }
                >

                  <option value="">
                    Select the person returning the item
                  </option>


                  {requesters.length > 0 ? (

                    requesters.map(
                      (user) => (

                        <option
                          key={user.id}
                          value={user.id}
                        >

                          {getReturnerName(
                            user
                          )}

                          {" - "}

                          {getReturnerEmail(
                            user
                          )}

                        </option>

                      )
                    )

                  ) : (

                    <option
                      value=""
                      disabled
                    >
                      No returners available
                    </option>

                  )}

                </select>


                <div
                  style={{
                    fontSize: "12px",
                    opacity: 0.65,
                    marginTop: "6px"
                  }}
                >

                  Select the actual person who physically
                  returned the item. This may be different
                  from the original requester.

                </div>

              </div>


              {/* NO ISSUED ITEMS */}

              {issuedRequests.length === 0 && (

                <div
                  className="alert alert-info"
                  style={{
                    marginTop: "18px"
                  }}
                >

                  <span>

                    No issued items are currently available
                    for return.

                  </span>

                </div>

              )}


              {/* SELECTED RETURN DETAILS */}

              {selectedReturnRequest && (

                <div
                  className="requester-info-card"
                  style={{
                    marginTop: "20px",
                    padding: "20px",
                    borderRadius: "14px",
                    border:
                      "1px solid rgba(139, 92, 246, 0.35)",
                    background:
                      "rgba(139, 92, 246, 0.08)"
                  }}
                >

                  <div
                    style={{
                      display: "flex",
                      justifyContent:
                        "space-between",
                      alignItems:
                        "flex-start",
                      gap: "20px",
                      flexWrap: "wrap"
                    }}
                  >


                    {/* ORIGINAL REQUESTER */}

                    <div>

                      <div
                        style={{
                          fontSize: "12px",
                          opacity: 0.7,
                          marginBottom: "5px"
                        }}
                      >
                        ORIGINAL REQUESTER
                      </div>

                      <div
                        style={{
                          fontSize: "18px",
                          fontWeight: 700
                        }}
                      >

                        {getRequesterName(
                          selectedReturnRequest
                        )}

                      </div>

                      <div
                        style={{
                          fontSize: "13px",
                          opacity: 0.75,
                          marginTop: "4px"
                        }}
                      >

                        {getRequesterEmail(
                          selectedReturnRequest
                        )}

                      </div>

                    </div>


                    {/* REQUEST ID */}

                    <div>

                      <div
                        style={{
                          fontSize: "12px",
                          opacity: 0.7,
                          marginBottom: "5px"
                        }}
                      >
                        REQUEST ID
                      </div>

                      <div
                        style={{
                          fontWeight: 700
                        }}
                      >
                        #{selectedReturnRequest.id}
                      </div>

                    </div>


                    {/* PRODUCT */}

                    <div>

                      <div
                        style={{
                          fontSize: "12px",
                          opacity: 0.7,
                          marginBottom: "5px"
                        }}
                      >
                        PRODUCT
                      </div>

                      <div
                        style={{
                          fontWeight: 700
                        }}
                      >

                        {getItemName(
                          selectedReturnRequest
                        )}

                      </div>

                      <div
                        style={{
                          fontSize: "13px",
                          opacity: 0.75,
                          marginTop: "3px"
                        }}
                      >

                        {getItemCode(
                          selectedReturnRequest
                        )}

                      </div>

                    </div>


                    {/* ISSUED QUANTITY */}

                    <div>

                      <div
                        style={{
                          fontSize: "12px",
                          opacity: 0.7,
                          marginBottom: "5px"
                        }}
                      >
                        ISSUED QUANTITY
                      </div>

                      <div
                        style={{
                          fontWeight: 700
                        }}
                      >

                        {selectedReturnRequest.issued_qty}

                      </div>

                    </div>

                  </div>


                  {/* SELECTED RETURNER */}

                  {selectedReturner && (

                    <div
                      style={{
                        marginTop: "18px",
                        paddingTop: "15px",
                        borderTop:
                          "1px solid rgba(255,255,255,0.08)"
                      }}
                    >

                      <div
                        style={{
                          fontSize: "12px",
                          opacity: 0.7,
                          marginBottom: "5px"
                        }}
                      >
                        RETURNING PERSON
                      </div>


                      <div
                        style={{
                          fontSize: "16px",
                          fontWeight: 700
                        }}
                      >

                        {getReturnerName(
                          selectedReturner
                        )}

                      </div>


                      <div
                        style={{
                          fontSize: "13px",
                          opacity: 0.75,
                          marginTop: "4px"
                        }}
                      >

                        {getReturnerEmail(
                          selectedReturner
                        )}

                      </div>

                    </div>

                  )}

                </div>

              )}


              {/* RETURN BUTTON */}

              <div className="form-actions-row">

                <button
                  type="submit"
                  className="btn-primary"
                  disabled={
                    stockLoading ||
                    !returnRequestLineId ||
                    !returnQuantity ||
                    !returnedById ||
                    issuedRequests.length === 0
                  }
                >

                  <PackageIcon size={16} />

                  <span>

                    {stockLoading
                      ? "Returning..."
                      : "Return Item"}

                  </span>

                </button>

              </div>

            </form>

          </div>

        </div>

      )}


      {/* =====================================================
          TAB 5: MOVEMENT LEDGER
      ====================================================== */}

      {activeTab === "movements" && (

        <div className="stock-tab-content animate-fadeIn">

          <div className="panel-card table-responsive">

            <div className="panel-header">

              <div className="panel-title-wrap">

                <span className="panel-indicator indicator-primary" />

                <h3>
                  Stock Movement Audit Ledger
                </h3>

              </div>

              <span className="badge-count-pill">
                {movements.length} Total
              </span>

            </div>


            <table className="portal-table">

              <thead>

                <tr>

                  <th>
                    Movement ID
                  </th>

                  <th>
                    Store
                  </th>

                  <th>
                    Item
                  </th>

                  <th>
                    Movement Type
                  </th>

                  <th>
                    Quantity
                  </th>

                  <th>
                    Request ID
                  </th>

                  <th>
                    Issued To / Returned By
                  </th>

                  <th>
                    Email
                  </th>

                  <th>
                    Original Requester
                  </th>

                  <th>
                    Processed By
                  </th>

                  <th>
                    Date & Time
                  </th>

                </tr>

              </thead>


              <tbody>

                {movements.length === 0 ? (

                  <tr>

                    <td colSpan="11">

                      <EmptyState
                        icon={
                          <HistoryIcon
                            size={32}
                          />
                        }
                        title="No stock movements found"
                        description="Warehouse transactions will automatically appear here once stock is processed."
                      />

                    </td>

                  </tr>

                ) : (

                  movements.map(
                    (movement) => (

                      <tr
                        key={movement.id}
                      >

                        <td className="font-mono font-medium">
                          #{movement.id}
                        </td>

                        <td className="font-medium">
                          {getStoreName(
                            movement
                          )}
                        </td>

                        <td>

                          {getItemCode(
                            movement
                          )}

                          {" - "}

                          {getItemName(
                            movement
                          )}

                        </td>

                        <td>

                          <StatusBadge
                            status={
                              movement.type
                            }
                          />

                        </td>

                        <td className="font-semibold">
                          {movement.quantity}
                        </td>

                        <td className="font-mono">

                          {movement.request_id &&
                            movement.request_id !== "-"
                            ? `#${movement.request_id}`
                            : "—"}

                        </td>

                        <td>

                          {movement.type ===
                            "ISSUE" ? (

                            <div>

                              <div className="font-medium">

                                {getMovementPersonName(
                                  movement
                                )}

                              </div>

                              <div className="text-secondary text-sm">

                                Issued To

                              </div>

                            </div>

                          ) : movement.type ===
                            "RETURN" ? (

                            <div>

                              <div className="font-medium">

                                {getMovementPersonName(
                                  movement
                                )}

                              </div>

                              <div className="text-secondary text-sm">

                                Returned By

                              </div>

                            </div>

                          ) : (

                            <div className="text-secondary text-sm">

                              Not Request Related

                            </div>

                          )}

                        </td>

                        <td className="text-secondary text-sm">

                          {movement.type ===
                            "ISSUE" ||
                            movement.type ===
                            "RETURN"
                            ? getMovementPersonEmail(
                              movement
                            )
                            : "—"}

                        </td>

                        <td>

                          {movement.type ===
                            "RETURN" ? (

                            <div>

                              <div className="font-medium">

                                {getOriginalRequesterName(
                                  movement
                                )}

                              </div>

                              <div className="text-secondary text-sm">

                                {getOriginalRequesterEmail(
                                  movement
                                )}

                              </div>

                            </div>

                          ) : movement.type ===
                            "ISSUE" ? (

                            <div className="text-secondary text-sm">

                              Same as Issued To

                            </div>

                          ) : (

                            "—"

                          )}

                        </td>

                        <td>

                          <div className="font-medium">

                            {movement.actor_name ||
                              movement.actor ||
                              "System"}

                          </div>


                          {movement.actor_role && (

                            <div className="text-secondary text-sm">

                              {movement.actor_role}

                            </div>

                          )}

                        </td>

                        <td className="text-secondary text-sm">

                          {movement.created_at
                            ? new Date(
                              movement.created_at
                            ).toLocaleString()
                            : "—"}

                        </td>

                      </tr>

                    )
                  )

                )}

              </tbody>

            </table>

          </div>

        </div>

      )}

    </div>

  );

};