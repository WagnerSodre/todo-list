import { Router } from 'express';
import { InMemoryRepo } from '../infra/inMemoryRepo';
import { TodoService } from '../domain/todoService';

export function createTodosRouter(repo?: InMemoryRepo) {
  const _repo = repo ?? new InMemoryRepo();
  const svc = new TodoService(_repo);
  const router = Router();

  router.post('/', async (req, res) => {
    try {
      const { title, date, deps } = req.body;
      const item = await svc.create({ title, date, deps });
      res.status(201).json(item);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  router.get('/', async (req, res) => {
    const all = await svc.list();
    res.json(all);
  });

  router.get('/:id', async (req, res) => {
    try {
      const it = await svc.get(req.params.id);
      res.json(it);
    } catch (err: any) {
      res.status(404).json({ error: err.message });
    }
  });

  router.patch('/:id', async (req, res) => {
    try {
      const updated = await svc.update(req.params.id, req.body);
      res.json(updated);
    } catch (err: any) {
      if (err.message === 'NotFound') return res.status(404).json({ error: 'NotFound' });
      if (err.message.includes('Dependency not found')) return res.status(400).json({ error: err.message });
      if (err.message.includes('Cycle')) return res.status(400).json({ error: 'Cycle detected' });
      res.status(500).json({ error: err.message });
    }
  });

  router.delete('/:id', async (req, res) => {
    try {
      await svc.delete(req.params.id);
      res.status(204).send();
    } catch (err: any) {
      if (err.message === 'HasDependents') return res.status(409).json({ error: 'HasDependents' });
      res.status(500).json({ error: err.message });
    }
  });

  // expose repo and service for tests/debugging (non-breaking)
  // @ts-ignore
  router.locals = { repo: _repo, svc };

  return router;
}
