import type { INodeProperties } from 'n8n-workflow';
import { answer, batchBody, batchItems } from './output';

// Batches: up to 1,000 of the API's calls in one POST, run in the background; their answers go to a webhook as they
// come and stay readable for 24 hours after the batch ends (https://serpbit.com/docs/#batches).

const show = (operation: string[], more: Record<string, boolean[]> = {}) => ({
	show: { resource: ['batch'], operation, ...more },
});

const example =
	'[{"path": "/v1/search", "params": {"q": "running shoes", "gl": "de"}, "id": "kw-1"}, {"path": "/v1/news", "params": {"q": "trail running"}, "id": "kw-2"}]';

export const batchOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['batch'] } },
		options: [
			{
				name: 'Create',
				value: 'create',
				action: 'Create batch',
				description:
					'Start up to 1,000 calls that run in the background, each billed as it would be alone',
				routing: {
					request: { method: 'POST', url: '/v1/batches' },
					send: { preSend: [batchBody] },
					output: { postReceive: [answer()] },
				},
			},
			{
				name: 'Get',
				value: 'get',
				action: 'Get batch',
				description: "A batch's state and each call's status",
				routing: {
					request: { method: 'GET', url: '=/v1/batches/{{ encodeURIComponent($parameter.batchId) }}' },
					output: { postReceive: [answer()] },
				},
			},
			{
				name: 'Get Results',
				value: 'getResults',
				action: 'Get batch results',
				description: "A batch's answers, one item for each call",
				routing: {
					request: {
						method: 'GET',
						url: '=/v1/batches/{{ encodeURIComponent($parameter.batchId) }}/results',
					},
					output: { postReceive: [batchItems] },
				},
			},
		],
		default: 'create',
	},
];

export const batchFields: INodeProperties[] = [
	{
		displayName: 'Requests',
		name: 'requests',
		type: 'json',
		required: true,
		default: '[]',
		description: `The calls, as a JSON list: each a 'path' (/v1/search, /v1/news, /v1/shopping, /v1/shopping/product, /v1/images, /v1/videos, /v1/maps, /v1/autocomplete, /v1/ai-mode), its 'params' as that endpoint takes them, and an 'ID' of yours. For example: ${example}.`,
		displayOptions: show(['create']),
	},
	{
		displayName: 'Webhook URL',
		name: 'webhook',
		type: 'string',
		default: '',
		placeholder: 'e.g. https://n8n.example.com/webhook/serpbit',
		description:
			'An HTTPS address that gets each answer as it comes (batch.item), then the end of the batch (batch.completed)',
		displayOptions: show(['create']),
	},
	{
		displayName: 'Batch ID',
		name: 'batchId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. bat_5f0c2a9e1b7d4c3a8e6f1d20',
		description: "The 'ID' the Create operation answered",
		displayOptions: show(['get', 'getResults']),
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: show(['getResults']),
		routing: {
			send: { paginate: '={{ $value }}' },
			operations: {
				pagination: {
					type: 'offset',
					properties: {
						limitParameter: 'limit',
						offsetParameter: 'offset',
						pageSize: 100,
						type: 'query',
					},
				},
			},
		},
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 100 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: show(['getResults'], { returnAll: [false] }),
		routing: {
			send: { type: 'query', property: 'limit' },
			output: { maxResults: '={{ $value }}' },
		},
	},
	{
		displayName: 'Offset',
		name: 'offset',
		type: 'number',
		typeOptions: { minValue: 0 },
		default: 0,
		description: 'The first call to return, counted from 0 in the order of the batch',
		displayOptions: show(['getResults'], { returnAll: [false] }),
		routing: { send: { type: 'query', property: 'offset' } },
	},
];
