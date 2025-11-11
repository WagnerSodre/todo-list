import { Todo } from '../domain/todo';

export class InMemoryRepo {
    private items: Map<string, Todo> = new Map();

    async create(item: Todo): Promise<void> {
        this.items.set(item.id, item);
    }

    async get(id: string): Promise<Todo | null> {
        return this.items.get(id) ?? null;
    }

    async save(item: Todo): Promise<void> {
        this.items.set(item.id, item);
    }

    async delete(id: string): Promise<void> {
        this.items.delete(id);
    }

    async list(): Promise<Todo[]> {
        return Array.from(this.items.values());
    }

    // retorna items que DEPENDEN do id (ou seja, cuja deps inclui id)
    async getDependents(id: string): Promise<Todo[]> {
        const all = Array.from(this.items.values());
        return all.filter((t) => t.deps.includes(id));
    }

    // helper to check if exists
    async exists(id: string): Promise<boolean> {
        return this.items.has(id);
    }
}