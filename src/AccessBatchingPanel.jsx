import React, { useState } from "react";
import {
  connectAccessRequestContract,
  loadPendingOnChainAccessRequests,
  submitOnChainAccessRequestBatch,
  submitOnChainAccessResponseBatch
} from "./accessRequestBatching";

function AccessBatchingPanel({ role, walletAddress, patients = [], notify }) {
  const [selectedPatientIds, setSelectedPatientIds] = useState([]);
  const [onChainRequests, setOnChainRequests] = useState([]);
  const [selectedRequestIds, setSelectedRequestIds] = useState([]);
  const [decisions, setDecisions] = useState({});
  const [batchLimit, setBatchLimit] = useState(20);
  const [working, setWorking] = useState(false);

  const eligiblePatients = patients.filter((patient) => patient.wallet);

  const loadRequests = async () => {
    setWorking(true);
    try {
      const { contract } = await connectAccessRequestContract(walletAddress);
      const [requests, maximum] = await Promise.all([
        loadPendingOnChainAccessRequests(contract, walletAddress),
        contract.MAX_ACCESS_REQUEST_BATCH_SIZE()
      ]);
      setOnChainRequests(requests);
      setSelectedRequestIds([]);
      setBatchLimit(Number(maximum));
      notify("success", `Loaded ${requests.length} pending on-chain request(s).`);
    } catch (error) {
      notify("error", error.message || "Could not load on-chain access requests.");
    } finally {
      setWorking(false);
    }
  };

  const sendRequestBatch = async () => {
    setWorking(true);
    try {
      const selectedPatients = eligiblePatients.filter((patient) =>
        selectedPatientIds.includes(String(patient.id))
      );
      const { contract } = await connectAccessRequestContract(walletAddress);
      await submitOnChainAccessRequestBatch(
        contract,
        selectedPatients.map((patient) => patient.wallet)
      );
      setSelectedPatientIds([]);
      notify("success", `Submitted access requests to ${selectedPatients.length} patient(s) in one transaction.`);
    } catch (error) {
      notify("error", error.message || "Could not submit the on-chain request batch.");
    } finally {
      setWorking(false);
    }
  };

  const resolveRequestBatch = async () => {
    setWorking(true);
    try {
      const selected = onChainRequests
        .filter((request) => selectedRequestIds.includes(request.id))
        .map((request) => ({
          requestId: request.id,
          approve: decisions[request.id] === "approve"
        }));
      const { contract } = await connectAccessRequestContract(walletAddress);
      await submitOnChainAccessResponseBatch(contract, selected);
      setOnChainRequests((requests) => requests.filter((request) => !selectedRequestIds.includes(request.id)));
      setDecisions((current) => {
        const remaining = { ...current };
        selectedRequestIds.forEach((requestId) => delete remaining[requestId]);
        return remaining;
      });
      setSelectedRequestIds([]);
      notify("success", `Resolved ${selected.length} on-chain request(s) in one transaction.`);
    } catch (error) {
      notify("error", error.message || "Could not resolve the on-chain request batch.");
    } finally {
      setWorking(false);
    }
  };

  if (role === "doctor") {
    return (
      <section className="panel form-panel">
        <div className="panel-heading">
          <div>
            <span className="section-kicker">BLOCKCHAIN BATCHING</span>
            <h2>Batch on-chain access requests</h2>
          </div>
        </div>
        <p>
          Send one blockchain transaction to request access from multiple patients.
          The signed-in wallet must be an approved clinician wallet.
        </p>
        <p><strong>Privacy:</strong> requests and their purpose are public on-chain. Do not include medical or identifying details.</p>
        {eligiblePatients.length ? (
          <label className="field">
            Patients
            <select
              multiple
              size={Math.min(6, eligiblePatients.length)}
              value={selectedPatientIds}
              onChange={(event) => {
                const values = Array.from(event.target.selectedOptions, (option) => option.value);
                setSelectedPatientIds(values.slice(0, batchLimit));
              }}
              disabled={working}
            >
              {eligiblePatients.map((patient) => (
                <option
                  key={patient.id}
                  value={String(patient.id)}
                  disabled={
                    selectedPatientIds.length >= batchLimit &&
                    !selectedPatientIds.includes(String(patient.id))
                  }
                >
                  {patient.name}
                </option>
              ))}
            </select>
            <small>{selectedPatientIds.length} selected; maximum {batchLimit} per transaction.</small>
          </label>
        ) : (
          <p>No patients with linked wallet addresses are available.</p>
        )}
        <button
          type="button"
          className="primary-button"
          disabled={working || !walletAddress || selectedPatientIds.length === 0}
          onClick={sendRequestBatch}
        >
          {working ? "Waiting for wallet..." : "Submit request batch"}
        </button>
      </section>
    );
  }

  if (role !== "patient") return null;

  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <span className="section-kicker">BLOCKCHAIN BATCHING</span>
          <h2>On-chain consent requests</h2>
        </div>
        <button
          type="button"
          className="primary-button"
          disabled={working || !walletAddress}
          onClick={loadRequests}
        >
          {working ? "Working..." : "Connect wallet and load"}
        </button>
      </div>
      <p>
        This queue is separate from the database demo queue above. Your wallet must match
        the wallet linked to your signed-in account. Request purposes are public on-chain.
      </p>
      {onChainRequests.length > 0 && (
        <>
          <div style={{ padding: "8px 0" }}>
            {onChainRequests.map((request) => (
              <div key={request.id} className="request-card">
                <label className="request-card-info">
                  <span>
                    <input
                      type="checkbox"
                      checked={selectedRequestIds.includes(request.id)}
                      disabled={
                        working ||
                        (!selectedRequestIds.includes(request.id) && selectedRequestIds.length >= batchLimit)
                      }
                      onChange={(event) => {
                        setSelectedRequestIds((current) => event.target.checked
                          ? [...current, request.id]
                          : current.filter((id) => id !== request.id));
                      }}
                    />
                    {" "}Request #{request.id} from <code>{request.doctor}</code>
                  </span>
                  <span><strong>On-chain purpose:</strong> {request.reason || "Not specified"}</span>
                  <small>Requested {new Date(request.requestedAt * 1000).toLocaleString()}</small>
                </label>
                <label>
                  Decision
                  <select
                    value={decisions[request.id] || "approve"}
                    onChange={(event) => setDecisions((current) => ({
                      ...current,
                      [request.id]: event.target.value
                    }))}
                    disabled={working}
                  >
                    <option value="approve">Approve</option>
                    <option value="reject">Reject</option>
                  </select>
                </label>
              </div>
            ))}
          </div>
          <p>{selectedRequestIds.length} selected; maximum {batchLimit} per transaction.</p>
          <button
            type="button"
            className="primary-button"
            disabled={working || selectedRequestIds.length === 0}
            onClick={resolveRequestBatch}
          >
            {working ? "Waiting for wallet..." : "Resolve selected in one transaction"}
          </button>
        </>
      )}
      {!working && onChainRequests.length === 0 && (
        <p>No pending on-chain requests loaded. Use the button above to refresh the queue.</p>
      )}
    </section>
  );
}

export default AccessBatchingPanel;
