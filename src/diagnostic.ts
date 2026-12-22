export interface Diagnostic {
  line: number;
  severity: "error" | "warning";
  code: string;
  message: string;
}

export function error(line: number, code: string, message: string): Diagnostic {
  return { line, severity: "error", code, message };
}

export function warning(line: number, code: string, message: string): Diagnostic {
  return { line, severity: "warning", code, message };
}
