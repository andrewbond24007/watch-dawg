import handler from '../netlify/functions/news-live.mjs';
import { adapt } from '../lib/adapt.mjs';
export const GET = adapt(handler);
