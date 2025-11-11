import { InMemoryRepo } from '../../src/infra/inMemoryRepo';
import { TodoService } from '../../src/domain/todoService';

describe('TodoService', () => {
  let repo: InMemoryRepo;
  let service: TodoService;

  beforeEach(() => {
    repo = new InMemoryRepo();
    service = new TodoService(repo);
  });

  test('create - success and list/get', async () => {
    const a = await service.create({ title: 'Task A', date: '2025-11-01', deps: [] });
    const all = await service.list();
    expect(all.length).toBe(1);
    const fetched = await service.get(a.id);
    expect(fetched.title).toBe('Task A');
    expect(fetched.date).toBe('2025-11-01');
  });

  test('create - fails when dependency missing', async () => {
    await expect(service.create({ title: 'X', date: '2025-11-01', deps: ['non-exist'] })).rejects.toThrow(
      /Dependency not found/i,
    );
  });

  test('addDependency - prevents cycle', async () => {
    const a = await service.create({ title: 'A', date: '2025-10-20', deps: [] });
    const b = await service.create({ title: 'B', date: '2025-10-21', deps: [a.id] });
    // attempt to add B as dependency of A -> cycle
    await expect(service.addDependency(a.id, b.id)).rejects.toThrow(/cycle/i);
  });

  test('update - propagate date to direct dependent (+1 day)', async () => {
    const a = await service.create({ title: 'A', date: '2025-10-20', deps: [] });
    const b = await service.create({ title: 'B', date: '2025-10-21', deps: [a.id] });

    await service.update(a.id, { date: '2025-10-25' });

    const bAfter = await service.get(b.id);
    expect(bAfter.date).toBe('2025-10-26');
  });

  test('update - propagate recursively A -> B -> C', async () => {
    const a = await service.create({ title: 'A', date: '2025-10-20', deps: [] });
    const b = await service.create({ title: 'B', date: '2025-10-21', deps: [a.id] });
    const c = await service.create({ title: 'C', date: '2025-10-22', deps: [b.id] });

    await service.update(a.id, { date: '2025-10-25' });

    const bAfter = await service.get(b.id);
    const cAfter = await service.get(c.id);
    expect(bAfter.date).toBe('2025-10-26');
    expect(cAfter.date).toBe('2025-10-27');
  });

  test('delete - blocked when has dependents', async () => {
    const a = await service.create({ title: 'A', date: '2025-10-20', deps: [] });
    const b = await service.create({ title: 'B', date: '2025-10-21', deps: [a.id] });
    await expect(service.delete(a.id)).rejects.toThrow(/HasDependents/);
    // can delete dependent first
    await service.delete(b.id);
    await expect(service.delete(a.id)).resolves.toBeUndefined();
  });

  test('update - changing deps (replace) validates and prevents cycles', async () => {
    const a = await service.create({ title: 'A', date: '2025-10-20', deps: [] });
    const b = await service.create({ title: 'B', date: '2025-10-21', deps: [] });
    // set B depends on A
    await service.update(b.id, { deps: [a.id] });
    const bAfter = await service.get(b.id);
    expect(bAfter.deps).toContain(a.id);
    // now try to set A depends on B -> cycle
    await expect(service.update(a.id, { deps: [b.id] })).rejects.toThrow(/Cycle detected/);
  });
});
