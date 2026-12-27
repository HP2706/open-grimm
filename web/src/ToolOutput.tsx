import { Check, Terminal, ChevronDown, CircleAlert } from "lucide-react";
interface Props {
  command: string;
  summary: string;
  action: string;
  output: { tokens: { text: string }[] }[];
  theme: "light" | "dark";
}
// Standalone renderer for the subset of CursorToolOutput used by the inspector.
export function CursorToolOutput({ command, summary, action, output }: Props) {
  return (
    <details className="terminal">
      <summary>
        <Terminal />
        <code>{summary}</code>
        {action === "Ran" ? (
          <Check />
        ) : action === "Failed" ? (
          <CircleAlert />
        ) : null}
        <ChevronDown />
      </summary>
      <pre>{command}</pre>
      <pre>
        {output.map((l) => l.tokens.map((t) => t.text).join("")).join("\n")}
      </pre>
    </details>
  );
}
