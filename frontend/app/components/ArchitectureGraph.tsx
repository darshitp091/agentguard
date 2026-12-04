"use client";

import { motion } from "framer-motion";

const nodes = [
  { id: "agent", x: 84, y: 82, label: "Agent", detail: "LangGraph", tone: "purple" },
  { id: "sdk", x: 238, y: 82, label: "SDK", detail: "Event stream", tone: "cyan" },
  { id: "api", x: 238, y: 224, label: "API", detail: "Validated", tone: "purple" },
  { id: "tasks", x: 84, y: 224, label: "Tasks", detail: "Correlated", tone: "lime" },
  { id: "cost", x: 396, y: 152, label: "Cost", detail: "$0.078", tone: "lime" },
];

const links = [
  ["agent", "sdk"],
  ["sdk", "api"],
  ["api", "tasks"],
  ["api", "cost"],
  ["tasks", "cost"],
];

export function ArchitectureGraph() {
  const position = (id: string) => nodes.find((node) => node.id === id)!;

  return (
    <motion.div
      className="architecture-board"
      initial={{ opacity: 1, scale: 1 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.55, ease: "easeOut" }}
      aria-label="AgentGuard execution architecture"
    >
      <div className="architecture-toolbar">
        <span><i /> Agent execution</span>
        <span className="architecture-live">Provider data</span>
      </div>
      <div className="architecture-meta">
        <span>WORKSPACE</span>
        <strong>Example week</strong>
        <span>7 days</span>
      </div>
      <svg viewBox="0 0 480 306" role="img" aria-label="Agent execution nodes connected to task attribution and cost">
        <defs>
          <filter id="node-glow" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        {links.map(([from, to], index) => {
          const start = position(from);
          const end = position(to);
          return (
            <motion.line
              key={`${from}-${to}`}
              x1={start.x}
              y1={start.y}
              x2={end.x}
              y2={end.y}
              className={`architecture-link architecture-link-${index}`}
              initial={{ pathLength: 1, opacity: 1 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.8, delay: index * 0.08, ease: "easeOut" }}
            />
          );
        })}
        {nodes.map((node, index) => (
          <motion.g
            key={node.id}
            className={`architecture-node architecture-node-${node.tone}`}
            initial={{ opacity: 1, scale: 1 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, delay: 0.15 + index * 0.08, ease: "easeOut" }}
            style={{ transformOrigin: `${node.x}px ${node.y}px` }}
          >
            <circle cx={node.x} cy={node.y} r="38" className="architecture-node-halo" />
            <circle cx={node.x} cy={node.y} r="31" className="architecture-node-core" />
            <text x={node.x} y={node.y - 3} textAnchor="middle" className="architecture-node-label">{node.label}</text>
            <text x={node.x} y={node.y + 13} textAnchor="middle" className="architecture-node-detail">{node.detail}</text>
          </motion.g>
        ))}
      </svg>
      <div className="architecture-caption">
        <span>Events</span><i /><span>Tasks</span><i /><span>Cost</span>
      </div>
    </motion.div>
  );
}
