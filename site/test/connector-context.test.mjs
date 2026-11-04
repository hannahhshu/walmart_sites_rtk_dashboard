import assert from 'node:assert/strict';
import test from 'node:test';
import { runWithConnectorBinding, getConnectorBinding, connectorDiagnostics } from '../lib/connector-context.ts';

test('connector context survives async route dispatch and stays isolated across requests', async () => {
  const binding = { invoke: async () => ({ status: 'success', result: { content: [] } }) };
  await Promise.all([
    runWithConnectorBinding(binding, async () => {
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(getConnectorBinding(), binding);
      assert.deepEqual(connectorDiagnostics(), { entrypointReached: true, executionContextPropsPresent: true, connectorBindingPresent: true });
    }, true),
    runWithConnectorBinding(undefined, async () => {
      await Promise.resolve();
      assert.equal(getConnectorBinding(), undefined);
      assert.deepEqual(connectorDiagnostics(), { entrypointReached: true, executionContextPropsPresent: false, connectorBindingPresent: false });
    }),
  ]);
  assert.equal(getConnectorBinding(), undefined);
  assert.equal(connectorDiagnostics().entrypointReached, false);
});
