import {
	NodeApiError,
	NodeOperationError,
	type IDataObject,
	type IExecuteSingleFunctions,
	type IHttpRequestOptions,
	type IN8nHttpFullResponse,
	type INodeExecutionData,
	type JsonObject,
} from 'n8n-workflow';

type PostReceive = (
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
	response: IN8nHttpFullResponse,
) => Promise<INodeExecutionData[]>;

/**
 * A refusal, thrown with the API's own words. The node asks with ignoreHttpStatusErrors, so a refusal reaches here
 * with its body: { error, message, request_id }, or Custom Search's { error: { code, message } }. Left to n8n, the
 * message would be its generic "Bad request - please check your parameters" and the API's reason a line below it.
 */
function refuse(ctx: IExecuteSingleFunctions, response: IN8nHttpFullResponse): void {
	if (response.statusCode < 400) {
		return;
	}
	const body: JsonObject =
		typeof response.body === 'object' && response.body !== null ? (response.body as JsonObject) : {};
	const nested =
		typeof body.error === 'object' && body.error !== null ? (body.error as JsonObject) : undefined;
	// Custom Search names its refusal in errors[0].reason (quotaExceeded, keyInvalid), as Google's API does.
	const errors = nested?.errors;
	const first = Array.isArray(errors) ? (errors[0] as JsonObject | undefined) : undefined;
	const code =
		typeof body.error === 'string' ? body.error : String(first?.reason ?? nested?.status ?? response.statusCode);
	let message =
		(typeof body.message === 'string' && body.message) ||
		(typeof nested?.message === 'string' && nested.message) ||
		`Serpbit answered ${response.statusCode}`;
	if (response.statusCode === 401) {
		message = 'Serpbit did not accept the API key: check the Serpbit API credential';
	}
	const requestId = body.request_id ?? response.headers?.['x-request-id'];
	throw new NodeApiError(ctx.getNode(), body, {
		message,
		description: `Serpbit answered ${response.statusCode} ${code}${requestId ? `, request ID ${String(requestId)}` : ''}. Calls that fail are not billed.`,
		httpCode: String(response.statusCode),
		itemIndex: ctx.getItemIndex(),
	});
}

/**
 * A search Google has no results for: the API's 422 no_results, not billed. It is the node's answer, not its failure,
 * as an empty list is: no items with 'Split Into Items', { markdown: 'No results. …' } as the MCP server says it, else
 * one item, the API's body with the list empty, so that the next node's {{ $json.organic.length }} is 0.
 */
function noResults(
	ctx: IExecuteSingleFunctions,
	response: IN8nHttpFullResponse,
	list?: string,
	collection?: string,
): INodeExecutionData[] | undefined {
	const body = response.body as IDataObject | undefined;
	if (response.statusCode !== 422 || typeof body !== 'object' || body === null || body.error !== 'no_results') {
		return undefined;
	}
	if (ctx.getNodeParameter('output', 'json') === 'md') {
		return [{ json: { markdown: `No results. ${String(body.message ?? '')}`.trim() } }];
	}
	if (list && split(ctx, collection)) {
		return [];
	}
	return [{ json: list ? { [list]: [], ...body } : body }];
}

/** Whether 'Split Into Items' is on in the operation's Options collection. */
function split(ctx: IExecuteSingleFunctions, collection?: string): boolean {
	return collection !== undefined && (ctx.getNodeParameter(`${collection}.split`, false) as boolean);
}

/**
 * The answer as n8n items. A Markdown answer (output=md) is one item, { markdown }. A JSON answer is one item, or with
 * 'Split Into Items' one item for each entry of its list (organic, news, places...), none when the list is empty.
 */
export function answer(list?: string, collection?: string): PostReceive {
	return async function (this: IExecuteSingleFunctions, items, response) {
		const none = noResults(this, response, list, collection);
		if (none) {
			return none;
		}
		refuse(this, response);
		if (typeof response.body === 'string') {
			return [{ json: { markdown: response.body } }];
		}
		if (!list || !split(this, collection)) {
			return items;
		}
		const entries = (response.body as IDataObject | undefined)?.[list];
		return Array.isArray(entries) ? entries.map((json) => ({ json: json as IDataObject })) : [];
	};
}

/** A batch's answers, one item each: the API leaves out items when a page of results has none. */
export const batchItems: PostReceive = async function (this: IExecuteSingleFunctions, _items, response) {
	refuse(this, response);
	const entries = (response.body as IDataObject | undefined)?.items;
	return Array.isArray(entries) ? entries.map((json) => ({ json: json as IDataObject })) : [];
};

/** POST /v1/batches's body: the calls, from JSON text or from an expression that gives a list, and the webhook. */
export async function batchBody(
	this: IExecuteSingleFunctions,
	options: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	let requests = this.getNodeParameter('requests') as unknown;
	if (typeof requests === 'string') {
		try {
			requests = JSON.parse(requests);
		} catch {
			throw new NodeOperationError(this.getNode(), "'Requests' is not valid JSON", {
				itemIndex: this.getItemIndex(),
				description: 'Give a list of calls: [{"path": "/v1/search", "params": {"q": "running shoes"}, "id": "kw-1"}]',
			});
		}
	}
	if (!Array.isArray(requests)) {
		throw new NodeOperationError(this.getNode(), "'Requests' is not a list of calls", {
			itemIndex: this.getItemIndex(),
			description: 'Give a list of calls: [{"path": "/v1/search", "params": {"q": "running shoes"}, "id": "kw-1"}]',
		});
	}
	const body: IDataObject = { requests };
	const webhook = (this.getNodeParameter('additionalFields.webhook', '') as string).trim();
	if (webhook) {
		body.webhook = webhook;
	}
	options.body = body;
	return options;
}
