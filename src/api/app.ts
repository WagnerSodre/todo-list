import express from 'express';
import bodyParser from 'body-parser';
import { createTodosRouter } from './todos.routes';

export const createApp = (repo?: any) => {
  const app = express();
  app.use(bodyParser.json());
  app.use('/todos', createTodosRouter(repo));
  return app;
};
