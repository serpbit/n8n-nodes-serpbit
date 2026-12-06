import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class SerpbitApi implements ICredentialType {
	name = 'serpbitApi';

	displayName = 'Serpbit API';

	icon: Icon = { light: 'file:../icons/serpbit.svg', dark: 'file:../icons/serpbit.dark.svg' };

	documentationUrl = 'https://serpbit.com/docs/#start';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description: 'A key from https://app.serpbit.com/keys',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'X-API-Key': '={{$credentials.apiKey}}',
			},
		},
	};

	// A search with no query costs nothing and is refused either way: 401 "unauthorized" for a key that is not valid,
	// 400 "bad_request" for one that is. The API has no free call that answers 200, so the test reads the refusal.
	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.serpbit.com',
			url: '/v1/search',
			method: 'GET',
			ignoreHttpStatusErrors: true,
		},
		rules: [
			{
				type: 'responseSuccessBody',
				properties: {
					key: 'error',
					value: 'unauthorized',
					message: 'The API key is not valid. Copy it again from https://app.serpbit.com/keys.',
				},
			},
		],
	};
}
