import config from '@plone/volto/registry';
import { findBlocks } from '@plone/volto/helpers/Blocks/Blocks';
import { slugify } from '@plone/volto/helpers/Utils/Utils';

// Match Volto 18.7.0 Listing query conventions for the requested page.
// Does not mutate the saved Listing block data.
export function getListingSearchPayload(block, currentPage = 1) {
  const { settings } = config;
  const querystring = block.querystring || block;
  const b_size = querystring.b_size ?? settings.defaultPageSize;
  const fields = ['limit', 'query', 'sort_on', 'sort_order', 'depth'];

  const requestData = { b_size, metadata_fields: '_all' };
  fields.forEach((name) => {
    if (Object.prototype.hasOwnProperty.call(querystring, name)) {
      requestData[name] = querystring[name];
    }
  });

  const payload = JSON.parse(JSON.stringify(requestData));

  if (payload.depth != null) {
    const depth = payload.depth;
    delete payload.depth;
    payload.query?.forEach((criterion) => {
      if (criterion.i === 'path') {
        criterion.v += `::${depth}`;
      }
    });
  }

  if (typeof payload.sort_order === 'boolean') {
    payload.sort_order = payload.sort_order ? 'descending' : 'ascending';
  }

  if (currentPage != null) {
    payload.b_start = b_size * (currentPage - 1);
  }

  return payload;
}

export function getListingCurrentPage(content, blockId, search = '') {
  const blocks = content?.blocks || {};

  const paginationBlocks = findBlocks(blocks, ['listing', 'search']);

  const hasMultiplePaginations = paginationBlocks.length > 1;

  const key = hasMultiplePaginations ? slugify(`page-${blockId}`) : 'page';

  const params = new URLSearchParams(search);
  const rawPage = params.get(key);

  const page = Number.parseInt(rawPage, 10);

  return Number.isInteger(page) && page > 0 ? page : 1;
}

export function getListingReduxQuery(block) {
  const { settings } = config;
  const querystring = block.querystring || block;

  const b_size = querystring.b_size ?? settings.defaultPageSize;

  const fields = ['limit', 'query', 'sort_on', 'sort_order', 'depth'];

  const query = {
    b_size,
    metadata_fields: '_all',
  };

  fields.forEach((name) => {
    if (Object.prototype.hasOwnProperty.call(querystring, name)) {
      query[name] = querystring[name];
    }
  });

  return JSON.parse(JSON.stringify(query));
}
