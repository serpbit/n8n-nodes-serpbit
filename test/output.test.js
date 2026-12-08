// What the node does with an answer and a refusal (nodes/Serpbit/output.ts), on the build: npm run build, then
// node --test test/output.test.js. n8n calls these functions with the call's context as `this`.
const test = require('node:test');
const assert = require('node:assert/strict');
const { answer, batchBody, batchItems } = require('../dist/nodes/Serpbit/output.js');

const context = (params = {}) => ({
	getNodeParameter: (name, fallback) => (name in params ? params[name] : fallback),
	getNode: () => ({ id: '1', name: 'Serpbit', type: 'n8n-nodes-serpbit.serpbit', typeVersion: 1, position: [0, 0], parameters: {} }),
	getItemIndex: () => 0,
});
const ok = (body) => ({ statusCode: 200, headers: {}, body });

test('the answer is one item; Split Into Items gives one per result, none for no results', async () => {
	const body = { organic: [{ position: 1 }, { position: 2 }], related_questions: ['How do I choose one?'] };
	const items = [{ json: body }];
	assert.deepEqual(await answer('organic').call(context(), items, ok(body)), items);
	assert.deepEqual(await answer('organic', 'searchOptions').call(context({ 'searchOptions.split': true }), items, ok(body)), [
		{ json: { position: 1 } },
		{ json: { position: 2 } },
	]);
	assert.deepEqual(await answer('organic', 'searchOptions').call(context({ 'searchOptions.split': true }), [{ json: {} }], ok({})), []);
	// AI Mode has no list to split.
	assert.deepEqual(await answer().call(context({ 'searchOptions.split': true }), items, ok(body)), items);
});

test('a Markdown answer is one item, { markdown }', async () => {
	const md = '# Google AI Mode: "why is the sky blue"\n\nRayleigh scattering.';
	assert.deepEqual(await answer('organic', 'searchOptions').call(context({ 'searchOptions.split': true }), [{ json: md }], ok(md)), [
		{ json: { markdown: md } },
	]);
});

test('no results is an answer: the list empty, no items when split, No results in Markdown', async () => {
	const message = 'Google showed a results page with no results for this query (sessions asked: 2). Nothing was billed.';
	const body = { error: 'no_results', message, attempts: 2, request_id: 'r1' };
	const none = { statusCode: 422, headers: { 'x-request-id': 'r1' }, body };
	assert.deepEqual(await answer('organic').call(context(), [{ json: body }], none), [{ json: { organic: [], ...body } }]);
	assert.deepEqual(await answer('organic', 'searchOptions').call(context({ 'searchOptions.split': true }), [{ json: body }], none), []);
	assert.deepEqual(await answer('organic', 'searchOptions').call(context({ output: 'md', 'searchOptions.split': true }), [{ json: body }], none), [
		{ json: { markdown: `No results. ${message}` } },
	]);
	// Any other 422 is still a refusal.
	await assert.rejects(
		answer('organic').call(context(), [{ json: {} }], {
			statusCode: 422,
			headers: {},
			body: { error: 'unprocessable', message: 'no widget' },
		}),
		/no widget/,
	);
});

test("a refusal is thrown with the API's message, its code and request ID", async () => {
	const refused = async (response) => {
		try {
			await answer('organic').call(context(), [{ json: response.body }], response);
		} catch (error) {
			return error;
		}
		assert.fail('no refusal thrown');
	};
	const bad = await refused({
		statusCode: 400,
		headers: { 'x-request-id': 'r1' },
		body: { error: 'bad_request', message: 'lr is lang_ and a language code', request_id: 'r1' },
	});
	assert.equal(bad.message, 'lr is lang_ and a language code');
	assert.equal(bad.httpCode, '400');
	assert.match(bad.description, /400 bad_request, request ID r1/);
	const key = await refused({ statusCode: 401, headers: {}, body: { error: 'unauthorized', message: 'send a valid API key' } });
	assert.equal(key.message, 'Serpbit did not accept the API key: check the Serpbit API credential');
	// Custom Search answers in Google's shape.
	const quota = await refused({
		statusCode: 429,
		headers: { 'x-request-id': 'r2' },
		body: { error: { code: 429, message: 'this account has no credits left', status: 'RESOURCE_EXHAUSTED', errors: [{ reason: 'quotaExceeded' }] } },
	});
	assert.equal(quota.message, 'this account has no credits left');
	assert.match(quota.description, /429 quotaExceeded, request ID r2/);
});

test("a batch's results are one item per call, none when the page has none", async () => {
	const body = { id: 'bat_1', items: [{ index: 0, status: 200 }, { index: 1, status: 503 }] };
	assert.deepEqual(await batchItems.call(context(), [{ json: body }], ok(body)), [
		{ json: { index: 0, status: 200 } },
		{ json: { index: 1, status: 503 } },
	]);
	// The API leaves items out of a page past the end.
	assert.deepEqual(await batchItems.call(context(), [{ json: { id: 'bat_1' } }], ok({ id: 'bat_1' })), []);
});

test("a batch's body takes the calls as JSON text or as a list, and the webhook when given", async () => {
	const calls = [{ path: '/v1/search', params: { q: 'running shoes' }, id: 'kw-1' }];
	const fromText = await batchBody.call(context({ requests: JSON.stringify(calls), 'additionalFields.webhook': '' }), {});
	assert.deepEqual(fromText.body, { requests: calls });
	const fromList = await batchBody.call(context({ requests: calls, 'additionalFields.webhook': ' https://n8n.example.com/webhook/x ' }), {});
	assert.deepEqual(fromList.body, { requests: calls, webhook: 'https://n8n.example.com/webhook/x' });
	await assert.rejects(batchBody.call(context({ requests: '[{"path": ' }), {}), /'Requests' is not valid JSON/);
	await assert.rejects(batchBody.call(context({ requests: { path: '/v1/search' } }), {}), /'Requests' is not a list of calls/);
});
