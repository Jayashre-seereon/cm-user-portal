import { BankOutlined, CheckCircleFilled, RightOutlined, UserOutlined } from "@ant-design/icons";
import { Alert, Modal, Spin } from "antd";
import { useState } from "react";
import { getApiErrorMessage, selectAccount } from "../../../api/authApi";

const accountName = (account) =>
  [account.firstName, account.lastName].filter(Boolean).join(" ") || account.username || "Account";

const accountKind = (account) =>
  account.type === "institute"
    ? `Student${account.instituteName ? ` · ${account.instituteName}` : ""}`
    : "Normal user";

/**
 * "Choose an account" popup.
 * - At login: one email / mobile belongs to several accounts. `choice` is the login response
 *   ({ accounts, selectionToken }) and picking calls /auth/select-account.
 * - From the navbar "Switch account": pass `onSelect(account)` (returns the login response of the
 *   chosen account). The account in use (`account.current`) is shown but can't be picked.
 * `onLoggedIn(response)` receives the normal login response of the chosen account.
 */
export function AccountPickerModal({
  choice,
  onLoggedIn,
  onCancel,
  onSelect,
  title = "Choose an account",
  description = "More than one account uses these details. Which account do you want to open?",
}) {
  const [loadingId, setLoadingId] = useState(null);
  const [error, setError] = useState("");

  async function pick(account) {
    try {
      setLoadingId(account.id);
      setError("");
      const response = onSelect
        ? await onSelect(account)
        : await selectAccount(choice.selectionToken, account.id);
      onLoggedIn(response);
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not open this account. Please log in again."));
    } finally {
      setLoadingId(null);
    }
  }

  function close() {
    setError("");
    onCancel?.();
  }

  return (
    <Modal
      open={Boolean(choice)}
      title={title}
      footer={null}
      onCancel={loadingId ? undefined : close}
      maskClosable={!loadingId}
      destroyOnHidden
      centered
    >
      <p style={{ color: "#666", fontSize: "13px", marginTop: 0 }}>{description}</p>

      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        {(choice?.accounts || []).map((account) => {
          const isInstitute = account.type === "institute";
          const isCurrent = Boolean(account.current);
          return (
            <button
              key={account.id}
              type="button"
              disabled={Boolean(loadingId) || isCurrent}
              onClick={() => pick(account)}
              title={isCurrent ? "You are using this account" : undefined}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                width: "100%",
                padding: "12px 14px",
                textAlign: "left",
                borderRadius: "12px",
                border: isCurrent ? "1.5px solid #9a2119" : "1px solid rgba(154,33,25,0.2)",
                background: isCurrent ? "#fff" : "#fdf5f4",
                cursor: loadingId || isCurrent ? "default" : "pointer",
                opacity: loadingId && loadingId !== account.id ? 0.6 : 1,
              }}
            >
              <span
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: "38px",
                  height: "38px",
                  borderRadius: "50%",
                  background: "#9a2119",
                  color: "#fff",
                  fontSize: "16px",
                  flexShrink: 0,
                }}
              >
                {isInstitute ? <BankOutlined /> : <UserOutlined />}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontWeight: 700, color: "#222" }}>{accountName(account)}</span>
                <span style={{ display: "block", fontSize: "12px", color: "#9a2119", fontWeight: 600 }}>
                  {accountKind(account)}
                </span>
                {account.email ? (
                  <span style={{ display: "block", fontSize: "12px", color: "#888", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {account.email}
                  </span>
                ) : null}
              </span>
              {isCurrent ? (
                <span style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "12px", fontWeight: 700, color: "#9a2119" }}>
                  <CheckCircleFilled /> Current
                </span>
              ) : loadingId === account.id ? (
                <Spin size="small" />
              ) : (
                <RightOutlined style={{ color: "#9a2119" }} />
              )}
            </button>
          );
        })}
      </div>

      {error ? <Alert type="error" title={error} style={{ marginTop: "12px", borderRadius: "10px" }} /> : null}
    </Modal>
  );
}
