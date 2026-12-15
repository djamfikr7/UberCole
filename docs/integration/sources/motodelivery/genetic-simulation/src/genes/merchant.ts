import type { GeneDefinition } from '../types/index.js';

export const merchantGenes: GeneDefinition[] = [
  {
    action: 'login',
    actor: 'merchant',
    parameterSchema: { valid: 'boolean', email: 'string', password: 'string' },
    defaultParameters: { valid: true, email: 'merchant@velocity.test', password: 'Test123!' },
    validValues: { valid: [true, false] },
  },
  {
    action: 'accept_order',
    actor: 'merchant',
    parameterSchema: { delay_ms: 'number' },
    defaultParameters: { delay_ms: 3000 },
  },
  {
    action: 'reject_order',
    actor: 'merchant',
    parameterSchema: { reason: 'string' },
    defaultParameters: { reason: 'out_of_stock' },
    validValues: { reason: ['out_of_stock', 'closing_soon', 'too_busy', 'other'] },
  },
  {
    action: 'mark_preparing',
    actor: 'merchant',
    parameterSchema: { delay_ms: 'number' },
    defaultParameters: { delay_ms: 5000 },
  },
  {
    action: 'mark_ready',
    actor: 'merchant',
    parameterSchema: { delay_ms: 'number' },
    defaultParameters: { delay_ms: 2000 },
  },
  {
    action: 'delay_preparation',
    actor: 'merchant',
    parameterSchema: { additional_minutes: 'number' },
    defaultParameters: { additional_minutes: 10 },
  },
  {
    action: 'update_menu_item',
    actor: 'merchant',
    parameterSchema: { item_id: 'string', field: 'string', value: 'string' },
    defaultParameters: { item_id: 'item_1', field: 'price', value: '500' },
    validValues: { field: ['price', 'availability', 'name'] },
  },
  {
    action: 'partial_fulfillment',
    actor: 'merchant',
    parameterSchema: { unavailable_items: 'array', reason: 'string' },
    defaultParameters: { unavailable_items: [], reason: 'out_of_stock' },
  },
  {
    action: 'invalid_api_call',
    actor: 'merchant',
    parameterSchema: { type: 'string' },
    defaultParameters: { type: 'random' },
    validValues: { type: ['random', 'bad_auth', 'missing_field', 'wrong_method'] },
  },
];
