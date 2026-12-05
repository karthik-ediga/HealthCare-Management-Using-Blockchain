import React, { useState } from "react";
import { Layers3 } from "lucide-react";

function AccessBatchingPanel({ role, userId, patients = [], accessRequests = [] }) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [batches, setBatches] = useState([]);

  if (role !== "doctor" && role !== "patient") return null;

  const isDoctor = role === "doctor";
  const items = isDoctor
    ? patients.map((patient) => ({
        id: String(patient.id),
        title: patient.name,
        detail: patient.specialty || "Patient record access"
      }))
    : accessRequests
        .filter((request) =>
          Number(request.patientId) === Number(userId) && Number(request.status) === 0
        )
        .map((request) => ({
          id: String(request.id),
          title: request.doctorName || `Doctor #${request.doctorId}`,
          detail: request.reason || "Clinical evaluation"
        }));

  const selectedItems = items.filter((item) => selectedIds.includes(item.id));

  const toggleItem = (id) => {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((selectedId) => selectedId !== id) : [...current, id]
    );
  };

  const createBatch = () => {
    if (!selectedItems.length) return;

    setBatches((current) => [
      {
        id: current.length + 1,
        items: selectedItems,
        createdAt: new Date().toLocaleTimeString()
      },
      ...current
    ]);
    setSelectedIds([]);
  };

  return (
    <section className="panel batching-panel">
      <div className="panel-heading">
        <div>
          <span className="section-kicker">BATCH PROCESSING</span>
          <h2><Layers3 size={16} /> Batch access requests</h2>
        </div>
        <span className="batch-state-tag">BATCH QUEUE</span>
      </div>

      <div className="batching-content">
        <p className="batching-description">
          {isDoctor
            ? "Select patients to group into one access request batch."
            : "Select pending requests to group into one consent batch."}
          {" "}Grouped items appear together below; consent decisions remain under your control.
        </p>

        {items.length ? (
          <div className="batching-options">
            {items.map((item) => (
              <label
                className={`batching-option${selectedIds.includes(item.id) ? " selected" : ""}`}
                key={item.id}
              >
                <input
                  type="checkbox"
                  checked={selectedIds.includes(item.id)}
                  onChange={() => toggleItem(item.id)}
                />
                <span className="batching-option-copy">
                  <strong>{item.title}</strong>
                  <small>{item.detail}</small>
                </span>
              </label>
            ))}
          </div>
        ) : (
          <p className="batching-empty">
            {isDoctor ? "No patients are available to group." : "No pending requests to group."}
          </p>
        )}

        <div className="batching-actions">
          <span>{selectedItems.length} item{selectedItems.length === 1 ? "" : "s"} selected</span>
          <button
            type="button"
            className="primary-button"
            disabled={!selectedItems.length}
            onClick={createBatch}
          >
            Create batch
          </button>
        </div>

        {batches.length > 0 && (
          <div className="batching-results" aria-live="polite">
            <h3>Batch queue</h3>
            {batches.map((batch) => (
              <div className="batch-result" key={batch.id}>
                <div className="batch-result-heading">
                  <strong>Batch #{String(batch.id).padStart(3, "0")}</strong>
                  <span>{batch.items.length} grouped</span>
                  <span className="batch-status">Queued</span>
                </div>
                <p>{batch.items.map((item) => item.title).join(" · ")}</p>
                <small>Created at {batch.createdAt}</small>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default AccessBatchingPanel;
