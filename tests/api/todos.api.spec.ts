import request from 'supertest';
import { InMemoryRepo } from '../../src/infra/inMemoryRepo';
import { createTodosRouter } from '../../src/api/todos.routes';
import express from 'express';

function createIsolatedApp() {
  // provide a fresh repo to the router so tests are isolated
  const repo = new InMemoryRepo();
  const router = createTodosRouter(repo);
  const app = express();
  app.use(express.json());
  app.use('/todos', router);
  app.locals = { repo };
  return app;
}

describe('Todos API - detailed per-method tests', () => {
  test('POST /todos - create success', async () => {
    const app = createIsolatedApp();
    const res = await request(app)
      .post('/todos')
      .send({ title: 'API A', date: '2025-11-05', deps: [] });
    expect(res.status).toBe(201);
    expect(res.body.id).toBeDefined();
    expect(res.body.title).toBe('API A');
  });

  test('POST /todos - create fails when dependency not found', async () => {
    const app = createIsolatedApp();
    const res = await request(app).post('/todos').send({ title: 'X', date: '2025-11-05', deps: ['nope'] });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Dependency not found/i);
  });

  test('GET /todos - get all returns created items', async () => {
    const app = createIsolatedApp();
    await request(app).post('/todos').send({ title: 'A', date: '2025-11-01', deps: [] });
    await request(app).post('/todos').send({ title: 'B', date: '2025-11-02', deps: [] });

    const res = await request(app).get('/todos');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(2);
  });

  test('GET /todos/:id - get by id success and 404 when not found', async () => {
    const app = createIsolatedApp();
    const create = await request(app).post('/todos').send({ title: 'A', date: '2025-11-01', deps: [] });
    const id = create.body.id;

    const res = await request(app).get(`/todos/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(id);

    const res404 = await request(app).get(`/todos/nonexistent`);
    expect(res404.status).toBe(404);
  });

  test('PATCH /todos/:id - update title/date and propagate date to dependents', async () => {
    const app = createIsolatedApp();
    const a = await request(app).post('/todos').send({ title: 'A', date: '2025-10-20', deps: [] });
    const aId = a.body.id;
    const b = await request(app).post('/todos').send({ title: 'B', date: '2025-10-21', deps: [aId] });
    const bId = b.body.id;

    const patch = await request(app).patch(`/todos/${aId}`).send({ title: 'A-updated', date: '2025-10-25' });
    expect(patch.status).toBe(200);
    expect(patch.body.title).toBe('A-updated');

    const bAfter = await request(app).get(`/todos/${bId}`);
    expect(bAfter.body.date).toBe('2025-10-26');
  });

  test('DELETE /todos/:id - success and conflict when has dependents', async () => {
    const app = createIsolatedApp();
    const a = await request(app).post('/todos').send({ title: 'A', date: '2025-10-20', deps: [] });
    const aId = a.body.id;
    const b = await request(app).post('/todos').send({ title: 'B', date: '2025-10-21', deps: [aId] });

    // attempt delete A -> should be 409
    const delConflict = await request(app).delete(`/todos/${aId}`);
    expect(delConflict.status).toBe(409);

    // delete dependent first
    const delB = await request(app).delete(`/todos/${b.body.id}`);
    expect(delB.status).toBe(204);

    const delA = await request(app).delete(`/todos/${aId}`);
    expect(delA.status).toBe(204);
  });
});
