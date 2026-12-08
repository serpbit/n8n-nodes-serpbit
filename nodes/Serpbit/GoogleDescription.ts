import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';
import { answer } from './output';

// The Google resource: one operation for each of the API's GET endpoints, its parameters named as the API names them
// (https://serpbit.com/docs/). An option the user does not add is not sent, so the API's own default applies.

type Field = INodeProperties;

const show = (operation: string[], more: Record<string, string[]> = {}) => ({
	show: { resource: ['google'], operation, ...more },
});

/** A query parameter sent as it is. */
const query = (property: string) => ({ send: { type: 'query' as const, property } });
/** A switch the API takes as 1 or 0. */
const flag = (property: string) => ({
	send: { type: 'query' as const, property, value: '={{ $value ? 1 : 0 }}' },
});
/** A choice whose empty value means "not asked": it is left out of the call. */
const unlessEmpty = (property: string) => ({
	send: { type: 'query' as const, property, value: '={{ $value === "" ? undefined : $value }}' },
});

const byName = (fields: Field[]) =>
	[...fields].sort((a, b) => a.displayName.localeCompare(b.displayName));

// The parameters of Search, News, Shopping, Images, Videos and Maps.
const gl: Field = {
	displayName: 'Country',
	name: 'gl',
	type: 'string',
	default: 'us',
	placeholder: 'e.g. de',
	description: "Two-letter country code of the results, 'gl': us, gb, de…",
	routing: query('gl'),
};
const hl: Field = {
	displayName: 'Language',
	name: 'hl',
	type: 'string',
	default: 'en',
	placeholder: 'e.g. de',
	description: "Google's interface language, 'hl': en, de, ja…",
	routing: query('hl'),
};
const location: Field = {
	displayName: 'Location',
	name: 'location',
	type: 'string',
	default: '',
	placeholder: 'e.g. Austin,Texas,United States',
	description:
		"A place by Google's canonical name, down to a ZIP code. A place Google does not list is refused.",
	routing: query('location'),
};
const device: Field = {
	displayName: 'Device',
	name: 'device',
	type: 'options',
	options: [
		{ name: 'Desktop', value: 'desktop' },
		{ name: 'iPad', value: 'ipad' },
		{ name: 'iPhone', value: 'iphone' },
		{ name: 'Mobile', value: 'mobile' },
	],
	default: 'desktop',
	description: 'The device the page is asked as',
	routing: query('device'),
};
const pages: Field = {
	displayName: 'Pages',
	name: 'pages',
	type: 'number',
	typeOptions: { minValue: 1, maxValue: 10 },
	default: 1,
	description:
		'Pages 1 to N in one call, up to 10. Each page is billed. The results come as one list, numbered across the pages.',
	routing: query('pages'),
};
const num: Field = {
	displayName: 'Number of Results',
	name: 'num',
	type: 'number',
	typeOptions: { minValue: 1, maxValue: 100 },
	default: 10,
	description:
		"Results wanted, up to 100: Google gives ten a page, so 30 reads pages 1 to 3. Not with 'Pages'.",
	routing: query('num'),
};
const start = (description: string): Field => ({
	displayName: 'Start',
	name: 'start',
	type: 'number',
	typeOptions: { minValue: 0, maxValue: 190 },
	default: 0,
	description,
	routing: query('start'),
});
const noCache: Field = {
	displayName: 'Skip Cache',
	name: 'no_cache',
	type: 'boolean',
	default: false,
	description:
		"Whether to ask Google again instead of answering from the hour's cache of your account's same calls",
	routing: query('no_cache'),
};
const safe: Field = {
	displayName: 'Safe Search',
	name: 'safe',
	type: 'options',
	options: [
		{ name: 'Active', value: 'active' },
		{ name: 'Off', value: 'off' },
	],
	default: 'off',
	description: 'Whether SafeSearch is on',
	routing: query('safe'),
};
const lr: Field = {
	displayName: 'Result Languages',
	name: 'lr',
	type: 'string',
	default: '',
	placeholder: 'e.g. lang_de',
	description: "Only results in these languages: lang_de, or up to five joined by '|'",
	routing: query('lr'),
};
const nfpr: Field = {
	displayName: 'Exact Query',
	name: 'nfpr',
	type: 'boolean',
	default: false,
	description: "Whether to search the query as typed, without Google's correction",
	routing: flag('nfpr'),
};
const filter: Field = {
	displayName: 'Filter Similar Results',
	name: 'filter',
	type: 'boolean',
	default: true,
	description: 'Whether Google leaves out results similar to others, as it does by default',
	routing: flag('filter'),
};
const tbs: Field = {
	displayName: 'Time Range',
	name: 'tbs',
	type: 'string',
	default: '',
	placeholder: 'e.g. qdr:w',
	description:
		'The past hour to the past year: qdr:h, qdr:d, qdr:w, qdr:m or qdr:y. Or dates: cdr:1,cd_min:1/1/2026,cd_max:1/31/2026.',
	routing: query('tbs'),
};
const common: Field[] = [gl, hl, location, device, pages, noCache, safe, lr, nfpr, filter, tbs];

const content = (list: string): Field => ({
	displayName: 'Content',
	name: 'content',
	type: 'number',
	typeOptions: { minValue: 0, maxValue: 10 },
	default: 0,
	description: `Also read the first N results' pages, 1 to 10, and give each one's main text as Markdown in '${list}[].content'. 1 credit a page read; one that could not be read is free.`,
	routing: query('content'),
});
const contentChars: Field = {
	displayName: 'Content Characters',
	name: 'content_chars',
	type: 'number',
	typeOptions: { minValue: 500, maxValue: 100000 },
	default: 20000,
	description:
		"The most characters of each page's text, with 'Content'. A longer one is cut at a paragraph and marked truncated.",
	routing: query('content_chars'),
};

const anyOf = (values: Array<[string, string]>): INodePropertyOptions[] => [
	{ name: 'Any', value: '' },
	...values.map(([name, value]) => ({ name, value })),
];

/** 'Split Into Items': each entry of the operation's list (organic, news, places...) as its own item. */
const split = (description: string): Field => ({
	displayName: 'Split Into Items',
	name: 'split',
	type: 'boolean',
	default: false,
	description,
});
const splitResults = split(
	'Whether to give each result its own item. Off: the whole answer is one item, with its other blocks (AI Overview, People also ask…). JSON output only.',
);

const searchOptions = byName([
	...common,
	splitResults,
	num,
	start('One later page by itself: 10 is page 2, up to 190. Not with more than one page.'),
	{
		displayName: 'AI Overview',
		name: 'ai_overview',
		type: 'options',
		options: [
			{
				name: 'As on the Page',
				value: '',
				description: 'The AI Overview the page has, at once',
			},
			{
				name: 'Also Load It',
				value: '1',
				description: 'Also one Google loads after the page, which takes a few seconds more',
			},
			{ name: 'None', value: '0' },
		],
		default: '',
		routing: unlessEmpty('ai_overview'),
	},
	content('organic'),
	contentChars,
	{
		displayName: 'Include HTML',
		name: 'html',
		type: 'boolean',
		default: false,
		description: "Whether to add each page's HTML as 'pages[].html'. JSON output only.",
		routing: flag('html'),
	},
]);

const newsOptions = byName([
	...common,
	splitResults,
	num,
	start('One later page by itself: 10 is page 2, up to 190. Not with more than one page.'),
	{
		displayName: 'Sort By',
		name: 'sort',
		type: 'options',
		options: [
			{ name: 'Date', value: 'date', description: 'The newest first' },
			{ name: 'Relevance', value: 'relevance' },
		],
		default: 'relevance',
		routing: query('sort'),
	},
	content('news'),
	contentChars,
]);

const tabStart = start('One later page by itself: 10 is page 2. Not with more than one page.');

const shoppingOptions = byName([
	...common,
	splitResults,
	tabStart,
	{
		displayName: 'Filter Token',
		name: 'shoprs',
		type: 'string',
		default: '',
		description:
			"A filter's token from an earlier answer's 'filters[]'. Send it with that option's 'q' as the query.",
		routing: query('shoprs'),
	},
]);

const imagesOptions = byName([
	...common,
	splitResults,
	tabStart,
	{
		displayName: 'Size',
		name: 'size',
		type: 'options',
		options: anyOf([
			['Icon', 'icon'],
			['Large', 'large'],
			['Medium', 'medium'],
		]),
		default: '',
		routing: unlessEmpty('size'),
	},
	{
		displayName: 'Color',
		name: 'color',
		type: 'options',
		options: anyOf([
			['Black', 'black'],
			['Blue', 'blue'],
			['Brown', 'brown'],
			['Color', 'color'],
			['Gray', 'gray'],
			['Green', 'green'],
			['Orange', 'orange'],
			['Pink', 'pink'],
			['Purple', 'purple'],
			['Red', 'red'],
			['Teal', 'teal'],
			['Transparent', 'transparent'],
			['White', 'white'],
			['Yellow', 'yellow'],
		]),
		default: '',
		routing: unlessEmpty('color'),
	},
	{
		displayName: 'Type',
		name: 'type',
		type: 'options',
		options: anyOf([
			['Animated', 'animated'],
			['Clipart', 'clipart'],
			['Face', 'face'],
			['Line Drawing', 'lineart'],
			['Photo', 'photo'],
		]),
		default: '',
		routing: unlessEmpty('type'),
	},
	{
		displayName: 'License',
		name: 'license',
		type: 'options',
		options: anyOf([
			['Commercial', 'commercial'],
			['Creative Commons', 'creative_commons'],
		]),
		default: '',
		routing: unlessEmpty('license'),
	},
	{
		displayName: 'Aspect Ratio',
		name: 'aspect',
		type: 'options',
		options: anyOf([
			['Panoramic', 'panoramic'],
			['Square', 'square'],
			['Tall', 'tall'],
			['Wide', 'wide'],
		]),
		default: '',
		routing: unlessEmpty('aspect'),
	},
]);

const videosOptions = byName([
	...common,
	splitResults,
	tabStart,
	{
		displayName: 'Duration',
		name: 'duration',
		type: 'options',
		options: anyOf([
			['Long (Over 20 Min)', 'long'],
			['Medium (4 to 20 Min)', 'medium'],
			['Short (Under 4 Min)', 'short'],
		]),
		default: '',
		routing: unlessEmpty('duration'),
	},
]);

const mapsOptions = byName([
	...common,
	splitResults,
	start('One later page by itself: 20 is page 2 on the desktop, 10 on a phone. Not with more than one page.'),
]);

const autocompleteOptions = byName([
	splitResults,
	{
		displayName: 'Client',
		name: 'client',
		type: 'options',
		options: [
			{
				name: 'Chrome',
				value: 'chrome',
				description: '15 suggestions, each with its relevance',
			},
			{
				name: 'Search Box',
				value: 'gws-wiz',
				description: "The search box's 10, with the things Google knows",
			},
		],
		default: 'chrome',
		routing: query('client'),
	},
	{
		displayName: 'Cursor Position',
		name: 'cp',
		type: 'number',
		typeOptions: { minValue: 0 },
		default: 0,
		description: 'Where the cursor is in the text, 0 to its length. Not added: at its end.',
		routing: query('cp'),
	},
	gl,
	hl,
]);

const aiModeOptions = byName([gl, hl, location]);

const productOptions = byName([
	split("Whether to give each store its own item. Off: the whole answer is one item, with the product. JSON output only."),
	{
		displayName: 'More Stores',
		name: 'more_stores',
		type: 'number',
		typeOptions: { minValue: 0, maxValue: 15 },
		default: 3,
		description: 'Presses of "More stores", 0 to 15. Each adds up to ten stores.',
		routing: query('more_stores'),
	},
]);

const customSearchOptions = byName([
	split("Whether to give each result of 'items' its own item. Off: the whole answer is one item."),
	{
		displayName: 'Number of Results',
		name: 'num',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 10 },
		default: 10,
		description: 'Results, 1 to 10',
		routing: query('num'),
	},
	{
		displayName: 'Start',
		name: 'start',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 100 },
		default: 1,
		description: 'The first result, up to 100 in all',
		routing: query('start'),
	},
	gl,
	hl,
	lr,
	safe,
	filter,
	{
		displayName: 'Date Restrict',
		name: 'dateRestrict',
		type: 'string',
		default: '',
		placeholder: 'e.g. w2',
		description: 'Only results from the past days, weeks, months or years: d7, w2, m1, y1',
		routing: query('dateRestrict'),
	},
	{
		displayName: 'Exact Terms',
		name: 'exactTerms',
		type: 'string',
		default: '',
		description: 'A phrase every result has',
		routing: query('exactTerms'),
	},
	{
		displayName: 'Exclude Terms',
		name: 'excludeTerms',
		type: 'string',
		default: '',
		description: 'Words no result has',
		routing: query('excludeTerms'),
	},
	{
		displayName: 'Or Terms',
		name: 'orTerms',
		type: 'string',
		default: '',
		description: 'Words of which each result has at least one',
		routing: query('orTerms'),
	},
	{
		displayName: 'Extra Query Terms',
		name: 'hq',
		type: 'string',
		default: '',
		description: 'Terms added to the query',
		routing: query('hq'),
	},
	{
		displayName: 'Site Search',
		name: 'siteSearch',
		type: 'string',
		default: '',
		placeholder: 'e.g. example.com',
		description: 'One site to search, or to leave out with the site search filter',
		routing: query('siteSearch'),
	},
	{
		displayName: 'Site Search Filter',
		name: 'siteSearchFilter',
		type: 'options',
		options: [
			{ name: 'Exclude', value: 'e' },
			{ name: 'Include', value: 'i' },
		],
		default: 'i',
		routing: query('siteSearchFilter'),
	},
	{
		displayName: 'File Type',
		name: 'fileType',
		type: 'string',
		default: '',
		placeholder: 'e.g. pdf',
		routing: query('fileType'),
	},
	{
		displayName: 'Search Type',
		name: 'searchType',
		type: 'options',
		options: [
			{ name: 'Image', value: 'image' },
			{ name: 'Web', value: '' },
		],
		default: '',
		routing: unlessEmpty('searchType'),
	},
	{
		displayName: 'Image Size',
		name: 'imgSize',
		type: 'options',
		options: [
			{ name: 'Icon', value: 'icon' },
			{ name: 'Large', value: 'large' },
			{ name: 'Medium', value: 'medium' },
		],
		default: 'large',
		description: 'With the image search type',
		routing: query('imgSize'),
	},
	{
		displayName: 'Image Type',
		name: 'imgType',
		type: 'options',
		options: [
			{ name: 'Animated', value: 'animated' },
			{ name: 'Clipart', value: 'clipart' },
			{ name: 'Face', value: 'face' },
			{ name: 'Line Drawing', value: 'lineart' },
			{ name: 'Photo', value: 'photo' },
		],
		default: 'photo',
		description: 'With the image search type',
		routing: query('imgType'),
	},
	{
		displayName: 'Image Color Type',
		name: 'imgColorType',
		type: 'options',
		options: [
			{ name: 'Color', value: 'color' },
			{ name: 'Gray', value: 'gray' },
			{ name: 'Transparent', value: 'trans' },
		],
		default: 'color',
		description: 'With the image search type',
		routing: query('imgColorType'),
	},
	{
		displayName: 'Image Dominant Color',
		name: 'imgDominantColor',
		type: 'options',
		options: [
			'black',
			'blue',
			'brown',
			'green',
			'orange',
			'pink',
			'purple',
			'red',
			'teal',
			'white',
			'yellow',
		].map((value) => ({ name: value[0].toUpperCase() + value.slice(1), value })),
		default: 'blue',
		description: 'With the image search type',
		routing: query('imgDominantColor'),
	},
	{
		displayName: 'Low Range',
		name: 'lowRange',
		type: 'string',
		default: '',
		placeholder: 'e.g. $50',
		description: "The low end of a range written into the query as 'low..high'",
		routing: query('lowRange'),
	},
	{
		displayName: 'High Range',
		name: 'highRange',
		type: 'string',
		default: '',
		placeholder: 'e.g. $100',
		description: "The high end of a range written into the query as 'low..high'",
		routing: query('highRange'),
	},
]);

const options = (name: string, operation: string, fields: Field[]): Field => ({
	displayName: 'Options',
	name,
	type: 'collection',
	placeholder: 'Add Option',
	default: {},
	displayOptions: show([operation]),
	options: fields,
});

// Where each operation's list of results is: 'Split Into Items' gives each entry its own item.
const lists: Record<string, string> = {
	search: 'organic',
	news: 'news',
	shopping: 'shopping',
	shoppingProduct: 'sellers',
	images: 'images',
	videos: 'videos',
	maps: 'places',
	autocomplete: 'suggestions',
	customSearch: 'items',
};

/** A GET operation; with a list, its Options collection holds 'Split Into Items'. */
const get = (url: string, list?: string, collection?: string) => ({
	request: { method: 'GET' as const, url },
	output: { postReceive: [answer(list, collection)] },
});

export const googleOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['google'] } },
		options: [
			{
				name: 'AI Mode',
				value: 'aiMode',
				action: 'Ask a question',
				description:
					"Google's AI Mode answer with its sources and the places it names. 2 credits. Usually 5 to 20 seconds.",
				routing: get('/v1/ai-mode'),
			},
			{
				name: 'Autocomplete',
				value: 'autocomplete',
				action: 'Get search suggestions',
				description: "Google's search-box suggestions for text as typed. 1 credit.",
				routing: get('/v1/autocomplete', lists.autocomplete, 'autocompleteOptions'),
			},
			{
				name: 'Custom Search',
				value: 'customSearch',
				action: 'Search with custom search parameters',
				description:
					"Google's Custom Search JSON API, drop-in: its parameters and its JSON. 1 credit a page, 2 for pictures.",
				routing: get('/customsearch/v1', lists.customSearch, 'customSearchOptions'),
			},
			{
				name: 'Images',
				value: 'images',
				action: 'Search images',
				description: "Google's Images tab, about 100 pictures a page. 2 credits a page.",
				routing: get('/v1/images', lists.images, 'imagesOptions'),
			},
			{
				name: 'Maps',
				value: 'maps',
				action: 'Search places',
				description: 'Places as Google Maps lists them, 20 a page. 1 credit a page.',
				routing: get('/v1/maps', lists.maps, 'mapsOptions'),
			},
			{
				name: 'News',
				value: 'news',
				action: 'Search news',
				description:
					"Google's News tab, and with 'Content' the articles' text. 1 credit a page, 1 more an article read.",
				routing: get('/v1/news', lists.news, 'newsOptions'),
			},
			{
				name: 'Search',
				value: 'search',
				action: 'Search the web',
				description:
					"Google's results page: organic results, AI Overview, knowledge panel, People also ask. 1 credit a page, 1 more a page read.",
				routing: get('/v1/search', lists.search, 'searchOptions'),
			},
			{
				name: 'Shopping',
				value: 'shopping',
				action: 'Search products',
				description: "Google's Shopping tab and its filters. 2 credits a page.",
				routing: get('/v1/shopping', lists.shopping, 'shoppingOptions'),
			},
			{
				name: 'Shopping Product',
				value: 'shoppingProduct',
				action: 'Get product offers',
				description:
					'A product and every store that sells it, for US buyers in English. 1 credit; an unknown product is free.',
				routing: get('/v1/shopping/product', lists.shoppingProduct, 'productOptions'),
			},
			{
				name: 'Videos',
				value: 'videos',
				action: 'Search videos',
				description: "Google's Videos tab, ten a page. 1 credit a page.",
				routing: get('/v1/videos', lists.videos, 'videosOptions'),
			},
		],
		default: 'search',
	},
];

const withOutput = ['search', 'news', 'shopping', 'images', 'videos', 'maps', 'autocomplete', 'aiMode', 'shoppingProduct'];

export const googleFields: INodeProperties[] = [
	{
		displayName: 'Query',
		name: 'q',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. running shoes',
		description: 'What to search for, up to 2,048 bytes',
		displayOptions: show(['search', 'news', 'shopping', 'images', 'videos', 'maps', 'customSearch']),
		routing: query('q'),
	},
	{
		displayName: 'Text',
		name: 'q',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. golden ret',
		description: 'The text as typed, spaces kept: "how to " asks what follows',
		displayOptions: show(['autocomplete']),
		routing: query('q'),
	},
	{
		displayName: 'Question',
		name: 'q',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. why is the sky blue',
		displayOptions: show(['aiMode']),
		routing: query('q'),
	},
	{
		displayName: 'Find Product By',
		name: 'productBy',
		type: 'options',
		options: [
			{ name: 'Product ID', value: 'productId' },
			{ name: 'Google Shopping Link', value: 'url' },
		],
		default: 'productId',
		displayOptions: show(['shoppingProduct']),
	},
	{
		displayName: 'Product ID',
		name: 'product_id',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 10573081257954387607',
		description: "A product's 'product_id', from the Shopping operation's answer",
		displayOptions: show(['shoppingProduct'], { productBy: ['productId'] }),
		routing: query('product_id'),
	},
	{
		displayName: 'Google Shopping Link',
		name: 'url',
		type: 'string',
		required: true,
		default: '',
		placeholder:
			'e.g. https://www.google.com/search?ibp=oshop&q=+&prds=catalogid%3A10573081257954387607&gl=us&hl=en',
		description: "A Google Shopping link to the product, such as a Shopping answer's 'product_link'",
		displayOptions: show(['shoppingProduct'], { productBy: ['url'] }),
		routing: query('url'),
	},
	{
		displayName: 'Output',
		name: 'output',
		type: 'options',
		options: [
			{ name: 'JSON', value: 'json', description: 'Every field, as the API reference lists them' },
			{
				name: 'Markdown',
				value: 'md',
				description: 'The same answer as Markdown, compact for a language model to read',
			},
		],
		default: 'json',
		displayOptions: show(withOutput),
		routing: query('output'),
	},
	options('searchOptions', 'search', searchOptions),
	options('newsOptions', 'news', newsOptions),
	options('shoppingOptions', 'shopping', shoppingOptions),
	options('imagesOptions', 'images', imagesOptions),
	options('videosOptions', 'videos', videosOptions),
	options('mapsOptions', 'maps', mapsOptions),
	options('autocompleteOptions', 'autocomplete', autocompleteOptions),
	options('aiModeOptions', 'aiMode', aiModeOptions),
	options('productOptions', 'shoppingProduct', productOptions),
	options('customSearchOptions', 'customSearch', customSearchOptions),
];
