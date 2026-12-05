"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { Check, ChevronRight, Pause, Play } from "lucide-react";
import { motion, useInView } from "framer-motion";
import { sampleTaskSteps, sampleTaskTotal } from "../lib/sample-task";

function subscribeToMotionPreference(onChange: () => void) {
  const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
  preference.addEventListener("change", onChange);
  return () => preference.removeEventListener("change", onChange);
}

function getMotionPreference() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function TaskCostPreview() {
  const [selected, setSelected] = useState(0);
  const [interacted, setInteracted] = useState(false);
  const [paused, setPaused] = useState(false);
  const reducedMotion = useSyncExternalStore(subscribeToMotionPreference, getMotionPreference, () => true);
  const flowRef = useRef<HTMLDivElement>(null);
  const inView = useInView(flowRef);
  const total = sampleTaskSteps.reduce((sum, step) => sum + step.fraction, 0);
  const active = sampleTaskSteps[selected];
  const activePath = selected === 1 ? "M75 48 H396" : selected === 2 ? "M75 70 H185 Q204 70 220 48 H396" : "M75 26 H185 Q204 26 220 48 H396";
  const playing = inView && !reducedMotion && !paused;

  return (
    <div className="task-preview" aria-label="Illustrative task cost breakdown">
      <div className="task-preview-header">
        <span>Task-level cost view</span>
        <div className="task-preview-header-actions">
          <span className="task-preview-sample">Sample data</span>
          {!reducedMotion && <button
            type="button"
            className="task-preview-motion-toggle"
            onClick={() => setPaused((value) => !value)}
            aria-label={paused ? "Resume sample animation" : "Pause sample animation"}
          >
            {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
            <span>{paused ? "Resume" : "Pause"}</span>
          </button>}
        </div>
      </div>
      <div className="task-preview-content">
        <div className="task-preview-total">
          <div><span>Completed task</span><strong>{sampleTaskTotal}</strong></div>
          <span className="task-preview-complete"><Check size={14} strokeWidth={1.5} /> Completed</span>
        </div>
        <div className="task-preview-flow" ref={flowRef}>
          <span>Events grouped by task</span>
          <svg viewBox="0 0 480 96" aria-hidden="true">
            <path d="M75 26 H185 Q204 26 220 48 H396 M75 48 H396 M75 70 H185 Q204 70 220 48" className="task-flow-path" />
            <motion.path
              key={selected}
              d={activePath}
              className="task-flow-active"
              initial={interacted && reducedMotion === false ? { pathLength: 0 } : false}
              animate={{ pathLength: 1 }}
              transition={{ duration: reducedMotion ? 0 : 0.35, ease: "easeOut" }}
            />
            {playing && <motion.path
              key={`pulse-${selected}`}
              d={activePath}
              pathLength="100"
              className="task-flow-pulse"
              initial={{ opacity: 0 }}
              animate={{ strokeDashoffset: [100, 0], opacity: [0, 1, 1, 0] }}
              transition={{ duration: 3.2, ease: "linear", repeat: Infinity }}
            />}
            <circle cx="75" cy="26" r="4" className={selected === 0 || selected === 3 ? "task-flow-dot is-active" : "task-flow-dot"} />
            <circle cx="75" cy="48" r="4" className={selected === 1 ? "task-flow-dot is-active" : "task-flow-dot"} />
            <circle cx="75" cy="70" r="4" className={selected === 2 ? "task-flow-dot is-active" : "task-flow-dot"} />
            <circle cx="396" cy="48" r="5" className="task-flow-dot is-active" />
            {playing && <motion.circle
              cx="396"
              cy="48"
              r="9"
              className="task-flow-halo"
              initial={{ opacity: 0 }}
              animate={{ opacity: [0.1, 0.5, 0.1], scale: [0.85, 1.15, 0.85] }}
              transition={{ duration: 3.2, ease: "easeInOut", repeat: Infinity }}
            />}
            <text x="0" y="30">Model</text>
            <text x="0" y="52">Tool</text>
            <text x="0" y="74">Retry</text>
            <text x="410" y="52">Task</text>
          </svg>
        </div>
        <div className="task-preview-bar" aria-hidden="true">
          {sampleTaskSteps.map((step, index) => (
            <span key={step.detail} className={`task-preview-segment segment-${index}`} style={{ flexGrow: step.fraction }} />
          ))}
        </div>
        <div className="task-preview-list" aria-label="Select an event to inspect">
          {sampleTaskSteps.map(({ icon: Icon, name, detail, cost }, index) => (
            <button type="button" className="task-preview-row" aria-pressed={selected === index} onClick={() => { setInteracted(true); setSelected(index); }} key={detail}>
              <span className="task-preview-icon"><Icon size={16} strokeWidth={1.5} aria-hidden="true" /></span>
              <span className="task-preview-name">{name}<small>{detail}</small></span>
              <span className="task-preview-cost">{cost}</span>
              <ChevronRight className="task-preview-chevron" size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className="task-preview-detail" aria-live="polite">
          <span>{active.name} · {active.detail}</span>
          <strong>{Math.round(active.fraction / total * 100)}% of sample task cost</strong>
        </div>
      </div>
    </div>
  );
}
