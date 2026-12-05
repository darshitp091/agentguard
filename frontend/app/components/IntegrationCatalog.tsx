"use client";

import { useState } from "react";
import { Braces, Code2, Search } from "lucide-react";
import { RevealSection } from "./PublicMotion";

const frameworks = [
  { name: "LangChain", status: "Python callback adapter" },
  { name: "LangGraph", status: "Python callback adapter" },
  { name: "CrewAI", status: "Python event listener" },
  { name: "AutoGen", status: "Python event handler" },
  { name: "OpenAI Agents SDK", status: "Python + TypeScript tracing" },
  { name: "Custom agent workflows", status: "Python + TypeScript SDKs" },
];

const providers = [
  { name: "OpenAI", status: "Usage metadata helper" },
  { name: "Azure OpenAI", status: "Usage metadata helper" },
  { name: "Anthropic", status: "Usage metadata helper" },
  { name: "Google Gemini / Vertex", status: "Usage metadata helper" },
  { name: "OpenAI-compatible APIs", status: "Usage metadata helper" },
];

function IntegrationList({ items }: { items: { name: string; status: string }[] }) {
  return (
    <ul className="integration-list">
      {items.map((item) => (
        <li key={item.name}>
          <span>{item.name}</span>
          <span className="integration-status">{item.status}</span>
        </li>
      ))}
    </ul>
  );
}

export function IntegrationCatalog() {
  const [query, setQuery] = useState("");
  const filter = (items: typeof frameworks) => items.filter((item) =>
    `${item.name} ${item.status}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const matchedFrameworks = filter(frameworks);
  const matchedProviders = filter(providers);
  const resultCount = matchedFrameworks.length + matchedProviders.length;

  return (
    <div className="integration-catalog">
      <label className="integration-search">
        <Search size={18} aria-hidden="true" />
        <span className="sr-only">Search integrations</span>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search integrations" />
      </label>
      <p className="integration-result-count" role="status">
        {resultCount} {resultCount === 1 ? "integration" : "integrations"}
      </p>
      <div className="integration-columns">
        <RevealSection className="integration-group">
          <div className="integration-group-heading">
            <div><p className="eyebrow">FRAMEWORKS</p><h2>Agent orchestration</h2></div>
            <Code2 size={17} aria-hidden="true" />
          </div>
          {matchedFrameworks.length ? <IntegrationList items={matchedFrameworks} /> : <p className="integration-no-results">No matching integrations.</p>}
        </RevealSection>
        <RevealSection className="integration-group">
          <div className="integration-group-heading">
            <div><p className="eyebrow">MODEL SOURCES</p><h2>Usage capture methods</h2></div>
            <Braces size={17} aria-hidden="true" />
          </div>
          {matchedProviders.length ? <IntegrationList items={matchedProviders} /> : <p className="integration-no-results">No matching integrations.</p>}
        </RevealSection>
      </div>
    </div>
  );
}
