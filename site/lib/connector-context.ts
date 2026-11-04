import { AsyncLocalStorage } from "node:async_hooks";
import type { ConnectorBinding } from "./connector-contract.mjs";

// Capture the trusted capability before Vinext derives its revalidation context,
// which does not retain custom execution-context props. Never share across requests.
type RequestContext = {
  binding: ConnectorBinding | undefined;
  diagnostics: { entrypointReached: true; executionContextPropsPresent: boolean; connectorBindingPresent: boolean };
};
const bindings = new AsyncLocalStorage<RequestContext>();

export function runWithConnectorBinding<T>(
  binding: ConnectorBinding | undefined,
  run: () => T,
  executionContextPropsPresent = false,
): T {
  return bindings.run({ binding, diagnostics: {
    entrypointReached: true,
    executionContextPropsPresent,
    connectorBindingPresent: !!binding,
  } }, run);
}

export function getConnectorBinding(): ConnectorBinding | undefined {
  return bindings.getStore()?.binding;
}

// Presence flags only: never expose runtime capabilities, tokens or headers.
export function connectorDiagnostics() {
  return bindings.getStore()?.diagnostics ?? {
    entrypointReached: false, executionContextPropsPresent: false, connectorBindingPresent: false,
  };
}
