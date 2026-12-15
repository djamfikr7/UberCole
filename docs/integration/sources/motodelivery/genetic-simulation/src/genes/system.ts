import type { GeneDefinition } from '../types/index.js';

export const systemGenes: GeneDefinition[] = [
  {
    action: 'network_delay',
    actor: 'system',
    parameterSchema: { target: 'string', delay_ms: 'number', duration_ms: 'number' },
    defaultParameters: { target: 'customer', delay_ms: 5000, duration_ms: 30000 },
    validValues: { target: ['customer', 'driver', 'merchant', 'admin', 'backend'] },
  },
  {
    action: 'network_disconnect',
    actor: 'system',
    parameterSchema: { target: 'string', duration_ms: 'number' },
    defaultParameters: { target: 'driver', duration_ms: 15000 },
    validValues: { target: ['customer', 'driver', 'merchant', 'admin', 'backend'] },
  },
  {
    action: 'payment_gateway_timeout',
    actor: 'system',
    parameterSchema: { duration_ms: 'number' },
    defaultParameters: { duration_ms: 30000 },
  },
  {
    action: 'payment_declined',
    actor: 'system',
    parameterSchema: { reason: 'string' },
    defaultParameters: { reason: 'insufficient_funds' },
    validValues: { reason: ['insufficient_funds', 'expired_card', 'fraud_alert', 'generic'] },
  },
  {
    action: 'websocket_disconnect',
    actor: 'system',
    parameterSchema: { target: 'string', duration_ms: 'number' },
    defaultParameters: { target: 'merchant', duration_ms: 10000 },
  },
  {
    action: 'gps_drift',
    actor: 'system',
    parameterSchema: { target: 'string', magnitude_meters: 'number', duration_ms: 'number' },
    defaultParameters: { target: 'driver', magnitude_meters: 500, duration_ms: 60000 },
  },
  {
    action: 'gps_jump',
    actor: 'system',
    parameterSchema: { target: 'string', jump_distance_km: 'number' },
    defaultParameters: { target: 'driver', jump_distance_km: 10 },
  },
  {
    action: 'database_slow_query',
    actor: 'system',
    parameterSchema: { duration_ms: 'number' },
    defaultParameters: { duration_ms: 10000 },
  },
  {
    action: 'concurrent_order_flood',
    actor: 'system',
    parameterSchema: { count: 'number', interval_ms: 'number' },
    defaultParameters: { count: 10, interval_ms: 100 },
  },
  {
    action: 'driver_location_stale',
    actor: 'system',
    parameterSchema: { duration_ms: 'number' },
    defaultParameters: { duration_ms: 120000 },
  },
  {
    action: 'session_expire',
    actor: 'system',
    parameterSchema: { target: 'string' },
    defaultParameters: { target: 'customer' },
    validValues: { target: ['customer', 'driver', 'merchant', 'admin'] },
  },
  {
    action: 'clock_skew',
    actor: 'system',
    parameterSchema: { offset_seconds: 'number', target: 'string' },
    defaultParameters: { offset_seconds: 3600, target: 'backend' },
  },
];
