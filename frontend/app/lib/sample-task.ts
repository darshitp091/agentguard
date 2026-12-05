import { GitBranch, Layers3, RotateCcw } from "lucide-react";

export const sampleTaskSteps = [
  { icon: Layers3, name: "Model call", detail: "Planning · 1,840 input / 420 output tokens", cost: "$0.1124", fraction: 1124 },
  { icon: GitBranch, name: "Tool call", detail: "Search index · completed", cost: "$0.0180", fraction: 180 },
  { icon: RotateCcw, name: "Retry", detail: "Validation failed · second attempt", cost: "$0.0180", fraction: 180 },
  { icon: Layers3, name: "Model call", detail: "Final response · completed", cost: "$0.1347", fraction: 1347 },
] as const;

export const sampleTaskTotal = "$0.2831";
