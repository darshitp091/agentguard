"use client";

import { ChangeEvent, useState } from "react";
import Link from "next/link";
import { Check, FileUp, FileWarning, ShieldCheck, Upload } from "lucide-react";
import type { IngestEvent } from "../api/schemas/ingest";
import type { Task } from "../api/schemas/tasks";
import { formatCost } from "./ApiPageState";
import { apiRequest } from "../lib/api";
import { usePrivateApiAccess } from "../lib/use-private-api-access";

interface IngestUploadResponse {
  accepted: number;
  skipped_duplicates: number;
  task_ids: string[];
  workflow_ids: string[];
  rejected: {
    entry_index: number;
    error_code: string;
    message: string;
    fingerprint: string;
    quarantine_id: string;
  }[];
}

const eventTypes = new Set(["llm_call", "tool_call", "retry", "model_switch"]);
const maxFileSize = 25 * 1024 * 1024;
const maxEvents = 1000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isIngestEventType(value: unknown): value is IngestEvent["event"] {
  return typeof value === "string" && eventTypes.has(value);
}

function readEvent(value: unknown, index: number): IngestEvent {
  if (!isRecord(value)) throw new Error(`Record ${index + 1} must be a JSON object.`);
  if (!isIngestEventType(value.event)) {
    throw new Error(`Record ${index + 1} has an unsupported event type.`);
  }
  if (typeof value.task_ref !== "string" || !value.task_ref.trim()) {
    throw new Error(`Record ${index + 1} needs a non-empty task_ref.`);
  }
  if (value.task_ref.length > 255) throw new Error(`Record ${index + 1} task_ref is too long.`);
  if (typeof value.workflow !== "string" || !value.workflow.trim()) {
    throw new Error(`Record ${index + 1} needs a non-empty workflow name.`);
  }
  if (value.workflow.length > 160) throw new Error(`Record ${index + 1} workflow name is too long.`);

  const parsed: IngestEvent = {
    event: value.event,
    task_ref: value.task_ref,
    workflow: value.workflow,
  };
  for (const key of [
    "task_name",
    "model",
    "agent_name",
    "tool_name",
    "span_id",
    "parent_span_id",
  ] as const) {
    if (key in value) {
      if (typeof value[key] !== "string") throw new Error(`Record ${index + 1} ${key} must be text.`);
      const maxLength = key === "task_name" ? 200 : key === "model" ? 120 : 255;
      if (value[key].length > maxLength) throw new Error(`Record ${index + 1} ${key} is too long.`);
      parsed[key] = value[key];
    }
  }
  for (const key of ["input_tokens", "output_tokens"] as const) {
    if (key in value) {
      if (typeof value[key] !== "number" || !Number.isInteger(value[key]) || value[key] < 0) {
        throw new Error(`Record ${index + 1} ${key} must be a non-negative integer.`);
      }
      parsed[key] = value[key];
    }
  }
  if ("cost" in value) {
    if (typeof value.cost !== "number" || !Number.isFinite(value.cost) || value.cost < 0) {
      throw new Error(`Record ${index + 1} cost must be a non-negative number.`);
    }
    parsed.cost = value.cost;
  }
  if ("occurred_at" in value) {
    if (typeof value.occurred_at !== "string" || Number.isNaN(Date.parse(value.occurred_at))) {
      throw new Error(`Record ${index + 1} occurred_at must be a valid date and time.`);
    }
    parsed.occurred_at = value.occurred_at;
  }
  return parsed;
}

function parseEvents(fileName: string, text: string): IngestEvent[] {
  let records: unknown[];
  if (/\.jsonl$/i.test(fileName)) {
    records = text.split(/\r?\n/).flatMap((line, index) => {
      if (!line.trim()) return [];
      try {
        return [JSON.parse(line) as unknown];
      } catch {
        throw new Error(`Line ${index + 1} is not valid JSON.`);
      }
    });
  } else {
    let payload: unknown;
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      throw new Error("The selected file is not valid JSON.");
    }
    records = Array.isArray(payload)
      ? payload
      : isRecord(payload) && Array.isArray(payload.events)
        ? payload.events
        : [payload];
  }
  if (records.length === 0) throw new Error("The file contains no event records.");
  if (records.length > maxEvents) {
    throw new Error(`Upload up to ${maxEvents.toLocaleString()} events at a time.`);
  }
  return records.map(readEvent);
}

export function OnboardingFlow({
  workspaceSlug,
  currency,
}: {
  workspaceSlug: string;
  currency: string;
}) {
  const { getToken } = usePrivateApiAccess();
  const [fileName, setFileName] = useState("");
  const [events, setEvents] = useState<IngestEvent[]>([]);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<IngestUploadResponse | null>(null);
  const [firstTask, setFirstTask] = useState<Task | null>(null);
  const [taskLoadError, setTaskLoadError] = useState("");

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    setResult(null);
    setFirstTask(null);
    setTaskLoadError("");
    setFileName("");
    setEvents([]);
    setReading(true);
    try {
      if (!/\.(json|jsonl)$/i.test(file.name)) {
        throw new Error("Choose a JSON or JSONL file using the AgentGuard event format.");
      }
      if (file.size > maxFileSize) throw new Error("Choose a file smaller than 25 MB.");
      const parsed = parseEvents(file.name, await file.text());
      setFileName(file.name);
      setEvents(parsed);
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : "The file could not be parsed.");
    } finally {
      setReading(false);
    }
  }

  async function uploadEvents() {
    setBusy(true);
    setError("");
    setResult(null);
    setFirstTask(null);
    setTaskLoadError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Sign in again.");
      const response = await apiRequest<IngestUploadResponse>(
        `/w/${encodeURIComponent(workspaceSlug)}/ingest/upload`,
        token,
        { method: "POST", body: JSON.stringify({ events }) },
      );
      setResult(response);
      const taskId = response.task_ids[0];
      if (taskId) {
        try {
          setFirstTask(await apiRequest<Task>(
            `/w/${encodeURIComponent(workspaceSlug)}/tasks/${encodeURIComponent(taskId)}`,
            token,
          ));
        } catch (taskError) {
          setTaskLoadError(
            taskError instanceof Error
              ? taskError.message
              : "The first task cost could not be loaded.",
          );
        }
      }
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "The upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="onboarding-layout">
      <div className="onboarding-main">
        <section className="onboarding-tab-panel">
          <h2>Upload supported execution events</h2>
          <p>Upload a JSON array, an object containing an events array, or one JSON event per line. AgentGuard validates the full file before sending it.</p>
          <label className="upload-dropzone">
            <input type="file" accept=".json,.jsonl" onChange={(event) => void handleFile(event)} />
            <span className="upload-icon"><FileUp size={21} /></span>
            <b>{fileName || "Choose a log file"}</b>
            <span>{fileName ? "Select another file" : "JSON or JSONL · up to 25 MB · 1,000 events"}</span>
          </label>
          {error && <p className="form-error" role="alert"><FileWarning size={15} />{error}</p>}
          {events.length > 0 && (
            <div className="file-preview" role="status">
              <span className="status-dot" />
              <span><b>{events.length.toLocaleString()} valid events</b><small>{fileName} · ready to upload</small></span>
              <Check size={16} />
            </div>
          )}
          <div className="sdk-note"><ShieldCheck size={16} /><p>Only documented event fields are transmitted. Unsupported fields, including prompt content, are discarded in your browser. Upload the full event set for each task together; incremental uploads currently replace earlier task totals with the latest batch.</p></div>
          {reading && <p className="billing-state" role="status">Validating file…</p>}
          <button className="button button-primary onboarding-submit" disabled={!events.length || busy || reading} onClick={() => void uploadEvents()} type="button">
            <Upload size={15} /> {busy ? "Uploading events…" : "Upload events"}
          </button>
          {result && (
            <div className="upload-result" role="status">
              <b>Upload processed</b>
              <p>{result.accepted} accepted · {result.skipped_duplicates} duplicates skipped · {result.task_ids.length} tasks updated.</p>
              {result.rejected.length > 0 && (
                <div role="alert">
                  <p>{result.rejected.length} entries were quarantined. Correct these records and upload them again:</p>
                  <ul>
                    {result.rejected.map((entry) => (
                      <li key={entry.quarantine_id}>Entry {entry.entry_index + 1}: {entry.message}</li>
                    ))}
                  </ul>
                </div>
              )}
              {firstTask?.status === "completed" && (
                <p>First task provider-reported cost: <b>{formatCost(Number(firstTask.total_cost), currency)}</b>. Costs omitted from an event are not estimated and leave the task marked incomplete.</p>
              )}
              {firstTask?.status === "needs_pricing" && (
                <p role="status">A model used by the first task has no configured price. Its displayed cost is incomplete and should not be relied on.</p>
              )}
              {taskLoadError && <p role="alert">Upload succeeded, but task cost could not be loaded: {taskLoadError}</p>}
              {result.task_ids.length === 0 && <p>No new task was returned; all submitted events may have been duplicates.</p>}
              <Link className="button button-quiet" href={`/w/${workspaceSlug}/dashboard`}>View dashboard</Link>
            </div>
          )}
        </section>
      </div>
      <aside className="onboarding-aside">
        <div className="aside-icon"><ShieldCheck size={18} /></div>
        <h3>Supported event fields</h3>
        <p>Required: <code>event</code>, <code>task_ref</code>, and <code>workflow</code>. Event types: <code>llm_call</code>, <code>tool_call</code>, <code>retry</code>, <code>model_switch</code>.</p>
        <div className="onboarding-checklist">
          <span><Check size={14} /> Upload is blocked until private access is configured</span>
          <span><Check size={14} /> Duplicate events are reported by the API</span>
          <span><Check size={14} /> Invalid records prevent the upload</span>
        </div>
      </aside>
    </div>
  );
}
