import { Route as IndexRoute } from './routes/index.tsx';

export interface FileRoutesByFullPath {
  '/': typeof IndexRoute;
}

export const routeTree = [IndexRoute];
