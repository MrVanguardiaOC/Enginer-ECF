export * from './restClient';
export * from './DgiiApiError';
export * from './retry';
export * from './logger';
import RestApi from './RestApi';
export { RestApi };
export type {
  RestApiOptions,
  UnauthorizedHandler,
  UrlsBaseDGII,
} from './RestApi';
export {
  ENDPOINTS,
  ENDPOINTS_SENDER_RECEIVER,
  buildXmlMultipart,
} from './RestApi';
export * from './types';
