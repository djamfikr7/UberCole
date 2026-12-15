import type { GeneDefinition } from '../types/index.js';

export const adminGenes: GeneDefinition[] = [
  {
    action: 'login',
    actor: 'admin',
    parameterSchema: { valid: 'boolean', phone: 'string', password: 'string' },
    defaultParameters: { valid: true, phone: '+984400001', password: 'Test123!' },
    validValues: { valid: [true, false] },
  },
  {
    action: 'view_dashboard',
    actor: 'admin',
    parameterSchema: { filter: 'string' },
    defaultParameters: { filter: 'all' },
    validValues: { filter: ['all', 'active', 'disputed', 'refunded'] },
  },
  {
    action: 'verify_order_status',
    actor: 'admin',
    parameterSchema: { order_id: 'string', expected_status: 'string' },
    defaultParameters: { order_id: 'latest', expected_status: 'any' },
  },
  {
    action: 'reassign_driver',
    actor: 'admin',
    parameterSchema: { order_id: 'string', driver_id: 'string' },
    defaultParameters: { order_id: 'latest', driver_id: 'nearest' },
  },
  {
    action: 'process_refund',
    actor: 'admin',
    parameterSchema: { order_id: 'string', amount: 'number', reason: 'string' },
    defaultParameters: { order_id: 'latest', amount: 0, reason: 'customer_request' },
  },
  {
    action: 'resolve_dispute',
    actor: 'admin',
    parameterSchema: { order_id: 'string', resolution: 'string' },
    defaultParameters: { order_id: 'latest', resolution: 'refund' },
    validValues: { resolution: ['refund', 'partial_refund', 'reject', 'escalate'] },
  },
  {
    action: 'adjust_surge_pricing',
    actor: 'admin',
    parameterSchema: { zone_id: 'string', multiplier: 'number' },
    defaultParameters: { zone_id: 'zone_1', multiplier: 1.0 },
  },
  {
    action: 'view_analytics',
    actor: 'admin',
    parameterSchema: { metric: 'string', period: 'string' },
    defaultParameters: { metric: 'orders', period: '24h' },
    validValues: {
      metric: ['orders', 'revenue', 'delivery_time', 'cancellation_rate'],
      period: ['1h', '24h', '7d', '30d'],
    },
  },
  {
    action: 'ban_user',
    actor: 'admin',
    parameterSchema: { user_id: 'string', reason: 'string', duration_days: 'number' },
    defaultParameters: { user_id: 'target', reason: 'fraud', duration_days: 7 },
  },
];
