import { NodeConnectionTypes, type INodeType, type INodeTypeDescription } from 'n8n-workflow';
import { batchFields, batchOperations } from './BatchDescription';
import { googleFields, googleOperations } from './GoogleDescription';

export class Serpbit implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Serpbit',
		name: 'serpbit',
		icon: { light: 'file:../../icons/serpbit.svg', dark: 'file:../../icons/serpbit.dark.svg' },
		group: ['input'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Google Search, News, Images, Videos, Shopping, Maps, Autocomplete and AI Mode as data, through Serpbit',
		defaults: {
			name: 'Serpbit',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'serpbitApi',
				required: true,
			},
		],
		requestDefaults: {
			baseURL: 'https://api.serpbit.com',
			headers: {
				Accept: 'application/json',
			},
			// A refusal's body says what to fix: output.ts throws it with the API's message.
			ignoreHttpStatusErrors: true,
		},
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Batch',
						value: 'batch',
						description: 'Up to 1,000 calls run in the background, with a webhook',
					},
					{
						name: 'Google',
						value: 'google',
						description: "Google's results pages, products, suggestions and AI Mode",
					},
				],
				default: 'google',
			},
			...googleOperations,
			...googleFields,
			...batchOperations,
			...batchFields,
		],
	};
}
